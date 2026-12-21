import { audio, keyMarks, now } from './audio.ts'
import { distanceKm, localHour, type LatLon } from './geo.ts'
import { timeline, type Mark } from './morse.ts'
import { msg, nearCall, parseOver, pick, rand, randomOp, rst, type LogFields, type Op, type Over, type Qso } from './ops.ts'
import { noiseDbmHz, pathDbm, type BandPlan, type Solar } from './propagation.ts'
import { trace } from './trace.ts'

const RF_GAIN_DB = 30 // puts a quiet band's noise floor ~10 dB under the AGC threshold
const CW_BW_DB = 27 // 10·log10(500 Hz): what the other ops listen through
const HEARING_HZ = 300 // how far off their frequency an op still hears you
export const HANDOVER_MS = 1500 // after K, KN, BK, SK, AR or '?', this much silence hands the over to them
export const OVER_END_MS = 5000 // without one, they wait this long in case you're still going

// Receiver levels are in "dBm scale": an rms of 1 is -30 dBm. S9 = -73 dBm, 6 dB per S-unit.
const rmsOf = (dbm: number) => 10 ** ((dbm + 30) / 20)
export const dbmOf = (rms: number) => 20 * Math.log10(rms) - 30
const wattsToDbm = (w: number) => 10 * Math.log10(w * 1000)

export function sUnits(dbm: number) {
  if (dbm >= -73 + 5) return `S9+${Math.round((dbm + 73) / 10) * 10}`
  return `S${Math.min(9, Math.max(0, Math.round(9 + (dbm + 73) / 6)))}`
}

/** Centre of the audio passband: CW filters sit on the pitch; wide ones can't go below ~300 Hz. */
export const passCenter = (pitch: number, width: number) => Math.max(pitch, 300 + width / 2)

/** Gain of the receiver filter for an audio tone: flat passband, ~60 dB skirt over 0.4×width+50 Hz. */
export function filterGain(tone: number, center: number, width: number) {
  if (tone < 150 || tone > 3500) return 0
  const off = Math.abs(tone - center) - width / 2
  if (off <= 0) return 1
  const db = (-60 * off) / (0.4 * width + 50)
  return db < -80 ? 0 : 10 ** (db / 20)
}

type Link = { dbm: number; hops: number; youDbm: number; youSnr: number }

export type Station = Op &
  Link & {
    freq: number
    fade: number // QSB depth in dB
    p1: number // QSB periods (s) and phase
    p2: number
    ph: number
    eff: number // Farnsworth speed: below wpm once you ask for more spacing
    marks: Mark[] // key-down times on the audio clock, for the waterfall
    busyUntil: number
    inbox: ((o: Over | null) => void) | null // set while listening for you
    you?: string // your call as they copied it, while they're working you
    osc: OscillatorNode
    key: GainNode
    level: GainNode
  }

/** Slow fading: two incommensurate sines so it never sounds periodic. */
export const qsbDb = (s: Station, t: number) =>
  -s.fade * (0.5 + 0.25 * Math.sin((2 * Math.PI * t) / s.p1 + s.ph) + 0.25 * Math.sin((2 * Math.PI * t) / s.p2))

export const keyedBetween = (s: Station, t0: number, t1: number) => s.marks.some(([a, b]) => a < t1 && b > t0)

/** Static crashes per minute: thunderstorms are worse on low bands, in local summer and in the afternoon and evening. */
export function qrnPerMin(plan: BandPlan, me: LatLon, d: Date) {
  const m = d.getUTCMonth()
  const summer = me.lat >= 0 ? m >= 4 && m <= 8 : m >= 10 || m <= 2
  const h = localHour(me, d)
  return 40 * (1.8e6 / plan.lo) ** 1.5 * (summer ? 2 : 0.5) * (h >= 13 && h < 23 ? 1.5 : 1)
}

export type Rx = { vfo: number; width: number; pitch: number; af: number }
export type World = { me: LatLon; watts: number; solar: Solar }
export type QsoLog = LogFields & { utc: string; date?: string; band: string; freq: number } // date: UTC, missing on entries from before it was kept

/** onQso: a QSO with you started or ended. The same object is updated as it goes (what they copied, whether they logged it). */
/** onDecode: a character the decoder made of what's in your passband. */
/** Ragchew vs quick bias per band: >1 chattier, <1 more DX-style. */
const CHAT: Record<string, number> = { '160m': 0.7, '80m': 1.25, '40m': 1.25, '20m': 0.8, '15m': 0.8, '10m': 0.8, '12m': 0.9 }

export function startBand(plan: BandPlan, world: World, rx: Rx, onQso: (q: Qso) => void, onDecode: (c: string) => void) {
  const ctx = audio()
  const fMHz = (plan.lo + plan.hi) / 2e6
  const abort = new AbortController()
  const { signal } = abort

  // signals and noise sum here at true level; the S-meter reads it before AGC
  const mix = new GainNode(ctx)
  const meter = new AnalyserNode(ctx, { fftSize: 2048 })
  const rf = new GainNode(ctx, { gain: 10 ** (RF_GAIN_DB / 20) })
  // AGC: strong signals get pulled down to the same loudness, and duck the noise like a real receiver
  const agc = new DynamicsCompressorNode(ctx, { threshold: -40, knee: 0, ratio: 20, attack: 0.002, release: 0.25 })
  const mute = new GainNode(ctx) // receiver muted while you transmit
  const af = new GainNode(ctx)
  mix.connect(meter)
  mix.connect(rf).connect(agc).connect(mute).connect(af).connect(ctx.destination)

  // band noise: looped white noise scaled to the band's noise density, shaped by the IF filter
  const buf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const noise = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true })
  const rawDensity = 1 / 3 / (ctx.sampleRate / 2) // variance of uniform noise, spread to Nyquist
  const noiseGain = new GainNode(ctx)
  // atmospherics: distant lightning, a constant fine crackle under the hiss. Most ticks sit at the noise, a few well above.
  // Its own loop length, so the two loops never line up into an audible repeat.
  const crackBuf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 17.3), ctx.sampleRate)
  const cd = crackBuf.getChannelData(0)
  for (let i = 0; i < 30 * 17.3; i++) cd[Math.floor(Math.random() * cd.length)] = (Math.random() < 0.5 ? -1 : 1) * 10 ** rand(0.5, 1.8)
  const crackle = new AudioBufferSourceNode(ctx, { buffer: crackBuf, loop: true })
  const crackleGain = new GainNode(ctx)
  let noiseHz = 0
  const setNoise = () => {
    noiseHz = noiseDbmHz(plan, world.me, new Date(), world.solar)
    noiseGain.gain.value = Math.sqrt(10 ** ((noiseHz + 30) / 10) / rawDensity)
    // same storms as the crashes: loud on 160 m in summer, a faint fizz on 20 m, next to nothing on 10 m
    crackleGain.gain.value = noiseGain.gain.value * Math.sqrt(qrnPerMin(plan, world.me, new Date()) / 40)
  }
  setNoise()
  const bp = [1, 2].map(() => new BiquadFilterNode(ctx, { type: 'bandpass' }))
  const wander = new GainNode(ctx) // band noise drifts a dB or two over seconds; set in apply()
  noise.connect(noiseGain).connect(wander).connect(bp[0]).connect(bp[1]).connect(mix)
  crackle.connect(crackleGain).connect(wander)
  noise.start()
  crackle.start()
  // the rig's own audio hiss, after the filter and AGC: it doesn't move when you change the pitch or width
  const hiss = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true, playbackRate: 0.93 }) // offset rate: not a copy of the band noise
  hiss.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2500 })).connect(new GainNode(ctx, { gain: 0.0015 })).connect(mute)
  hiss.start()

  // ---- stations ----
  const stations: Station[] = []
  let lastUserKey = -Infinity
  trace(`band ${plan.name}, ${world.watts} W, noise ${Math.round(noiseHz)} dBm/Hz`)
  const nearby = (s: Station) => Math.abs(s.freq - rx.vfo) < 1000 // only stations you could tune to make the trace
  const who = (s: Station) => `${s.call} (${s.freq - rx.vfo >= 0 ? '+' : ''}${s.freq - rx.vfo} Hz, ${sUnits(s.dbm)}, hears you at ${s.youSnr.toFixed(1)} dB SNR)`

  function link(op: Op): Link {
    const d = new Date()
    const toMe = pathDbm(wattsToDbm(op.watts) + op.antGain, op.loc, world.me, fMHz, d, world.solar)
    const toThem = pathDbm(wattsToDbm(world.watts) + op.antGain, world.me, op.loc, fMHz, d, world.solar)
    const theirFloor = noiseDbmHz(plan, op.loc, d, world.solar) + CW_BW_DB
    return { dbm: toMe.dbm, hops: toMe.hops, youDbm: toThem.dbm, youSnr: toThem.dbm - theirFloor }
  }

  function freeFreq() {
    let f = 0
    for (let i = 0; i < 20; i++) {
      f = Math.round(rand(plan.lo + 500, plan.hi - 500) / 10) * 10
      if (stations.every(s => Math.abs(s.freq - f) > 400)) break
    }
    return f
  }

  function addStation(op: Op, freq: number): Station {
    const osc = new OscillatorNode(ctx)
    const key = new GainNode(ctx, { gain: 0 })
    const level = new GainNode(ctx, { gain: 0 })
    osc.connect(key).connect(level).connect(mix)
    osc.start()
    const l = link(op)
    const s: Station = {
      ...op,
      ...l,
      freq: Math.round(freq / 10) * 10,
      fade: Math.min(25, rand(3, 8) + 5 * l.hops), // multi-hop DX fades deeper
      p1: rand(4, 15),
      p2: rand(9, 31),
      ph: rand(0, 2 * Math.PI),
      eff: op.wpm,
      marks: [],
      busyUntil: 0,
      inbox: null,
      osc,
      key,
      level,
    }
    stations.push(s)
    return s
  }

  function remove(s: Station) {
    const i = stations.indexOf(s)
    if (i < 0) return
    stations.splice(i, 1)
    s.osc.stop()
    s.level.disconnect()
  }

  // ---- async helpers: everything rejects when the band is switched off ----
  const sleep = async (ms: number) => {
    await ctx.resume() // pending until the first click or key: nobody sends while the audio clock is stopped
    return new Promise<void>((res, rej) => {
      signal.throwIfAborted()
      const stop = () => {
        clearTimeout(id)
        rej(signal.reason)
      }
      const id = setTimeout(() => {
        signal.removeEventListener('abort', stop)
        res()
      }, ms)
      signal.addEventListener('abort', stop, { once: true })
    })
  }

  const run = (p: Promise<unknown>) =>
    p.catch(e => {
      if (!signal.aborted) console.error(e)
    })

  /** Key a message on the station's frequency (after anything it's already sending). */
  async function send(s: Station, text: string) {
    const t = now()
    const t0 = Math.max(t + 0.05, s.busyUntil)
    const { marks, chars, length } = timeline(text, s.wpm, s.eff, s.fist)
    for (const [c, a, b] of chars) setTimeout(() => signal.aborted || decodeChar(s, c, t0 + a, t0 + b), (t0 + b - t) * 1000)
    if (nearby(s)) trace(`${who(s)} sends at ${s.wpm} wpm${s.eff < s.wpm ? ` spaced to ${s.eff}` : ''}${t0 > t + 0.06 ? ` (queued ${(t0 - t).toFixed(1)}s)` : ''}: ${text}`)
    s.marks = s.marks.filter(m => m[1] > t).concat(marks.map(([a, b]): Mark => [t0 + a, t0 + b]))
    keyMarks(s.key.gain, marks, t0)
    s.busyUntil = t0 + length
    await sleep((s.busyUntil - t) * 1000)
  }

  /** A station's level after your filter, in dBm (-Infinity outside it). */
  function passDbm(s: Station, t: number) {
    const g = filterGain(rx.pitch + s.freq - rx.vfo, passCenter(rx.pitch, rx.width), rx.width)
    return g ? s.dbm + qsbDb(s, t) + 20 * Math.log10(g) : -Infinity
  }

  /** Loudest QRM in your passband during [a, b], in dBm: carriers, static crashes and radar (at their peak). */
  function qrmDbm(a: number, b: number) {
    const c = passCenter(rx.pitch, rx.width)
    const floor = noiseHz + 10 * Math.log10(rx.width)
    const lv = [
      ...carriers.filter(k => k.from < b && k.to > a).map(k => k.dbm + 20 * Math.log10(filterGain(rx.pitch + k.freq - rx.vfo, c, rx.width))),
      ...crashes.filter(([t0, t1]) => t0 < b && t1 > a).map(([, , db]) => floor + db),
    ]
    if (oth.on && rx.vfo > oth.lo && rx.vfo < oth.hi) lv.push(floor + oth.db)
    return Math.max(...lv)
  }

  /** The decoder copies like a rig's built-in one: only above the noise in your passband, worse near it, garbled by a second signal or QRM. */
  function decodeChar(s: Station, c: string, a: number, b: number) {
    if (performance.now() - lastUserKey < 300) return // receiver muted while you send
    const level = passDbm(s, b)
    const snr = level - (noiseHz + 10 * Math.log10(rx.width))
    if (snr < 0) return
    if (c === ' ') return onDecode(' ')
    const rival = qrmDbm(a, b) > level - 10 || stations.some(o => o !== s && keyedBetween(o, a, b) && passDbm(o, b) > level - 10)
    const p = rival ? 0.2 : Math.min(0.98, 0.3 + snr / 15)
    if (Math.random() < p) onDecode(c)
    else if (Math.random() < 0.5) onDecode(pick([...'ETIANMS'])) // noise reads as short letters
  }

  const say = async (s: Station, text: string) => {
    await sleep(rand(400, 1500)) // reaction time
    // don't talk over you: anyone near your frequency waits until you've stopped keying
    while (Math.abs(s.freq - rx.vfo) < HEARING_HZ && performance.now() - lastUserKey < 1000) await sleep(250)
    await send(s, text)
  }

  /** Listen for your next over; null on timeout. Keeps waiting while you're still sending. */
  function waitUser(s: Station, ms: number) {
    return new Promise<Over | null>((res, rej) => {
      signal.throwIfAborted()
      const stop = () => {
        clearTimeout(id)
        s.inbox = null
        rej(signal.reason)
      }
      const done = (o: Over | null) => {
        // "DE <call>" while they're working you: they take your corrected call from then on
        if (s.you && o?.de && o.de !== s.you && !nearCall(o.de, s.call)) {
          trace(`${s.call} corrects your call: ${s.you} → ${o.de}`)
          s.you = o.de
        }
        clearTimeout(id)
        s.inbox = null
        signal.removeEventListener('abort', stop)
        res(o)
      }
      const expire = () => {
        if (performance.now() - lastUserKey < OVER_END_MS + 1000) id = setTimeout(expire, 1000)
        else {
          trace(`${s.call} heard nothing from you for ${(ms / 1000).toFixed(0)}s`)
          done(null)
        }
      }
      let id = setTimeout(expire, ms)
      s.inbox = done
      signal.addEventListener('abort', stop, { once: true })
    })
  }

  /** Who's calling them: "THEM DE YOU K", "DE YOU", or just "YOU YOU". */
  const callerIn = (s: Station, o: Over) => o.de ?? o.calls.find(c => !nearCall(c, s.call))

  /** Can this op copy you right now? Your power, their noise, a bit of luck (QSB). */
  const hears = (s: Station) => {
    if (Math.abs(s.freq - rx.vfo) >= HEARING_HZ) return false
    const snr = s.youSnr + rand(-3, 3)
    trace(`  ${who(s)} ${snr > 0 ? 'copied' : 'missed'} it (this time ${snr.toFixed(1)} dB)${s.inbox ? ', was listening' : ', not listening'}`)
    return snr > 0
  }

  const weekend = [0, 6].includes(new Date().getUTCDay()) ? 1.4 : 1

  // ---- scripts ----
  async function cqer(s: Station) {
    const patience = Math.round(rand(3, 10))
    let qrz = false
    for (let n = 0; n < patience; n++) {
      // after a QSO they stay on frequency: a QRZ first, then back to CQ
      await send(s, qrz ? pick([`QRZ? DE ${s.call} K`, `QRZ DE ${s.call}`, `QRZ?`]) : msg.cq(s))
      qrz = false
      const o = await waitUser(s, rand(3500, 7000))
      if (o) {
        if (o.qrl || o.cq) {
          await say(s, msg.busy())
          continue
        }
        const you = callerIn(s, o)
        if (you && o.calls.every(c => nearCall(c, s.call) || c === you)) {
          s.you = you
          await qsoWithUser(s, o, true)
          if (Math.random() < 0.25) return // done for now
          await sleep(rand(1000, 3000))
          qrz = Math.random() < 0.6
          n = 0
          continue
        }
        trace(`${s.call} couldn't tell who called`)
        await say(s, 'QRZ?')
        continue
      }
      if (Math.random() < 0.15) {
        // someone else answers
        const b = addStation(randomOp(new Date()), s.freq + rand(-40, 40))
        try {
          await say(b, msg.answer(b, s.call))
          await simQso(s, b)
        } finally {
          remove(b)
        }
        if (Math.random() < 0.4) return
        await sleep(rand(1000, 3000))
        qrz = Math.random() < 0.6
        n = 0
      }
    }
  }

  async function simQso(a: Station, b: Station, from = 0) {
    const d = new Date()
    const r = () => pick(['599', '579', '589', '559', '569', '449', '339'])
    const overs: [Station, string][] = [
      [a, msg.info(a, b.call, r(), d)],
      [b, msg.info(b, a.call, r(), d, a.name)],
      ...(Math.random() < 0.6
        ? ([
            [a, msg.station(a, b.call, b.name)],
            [b, msg.station(b, a.call, a.name)],
          ] as [Station, string][])
        : []),
      [a, msg.bye(a, b.call, b.name)],
      [b, msg.lastBye(b, a.call, a.name)],
    ]
    for (const [s, text] of overs.slice(from)) await say(s, text)
  }

  /** QRS slows them by 6 wpm; "more spacing" stretches the gaps between letters and words. True if you asked for either. */
  function slowDown(s: Station, o: Over) {
    const spacing = /\bSPAC/.test(o.text)
    if (o.qrs) s.wpm = Math.max(10, s.wpm - 6)
    if (spacing) s.eff = Math.max(5, Math.min(s.eff, s.wpm) - 5)
    if (o.qrs || spacing) trace(`${s.call} slows to ${s.wpm} wpm${s.eff < s.wpm ? `, spaced to ${s.eff}` : ''}`)
    return o.qrs || spacing
  }

  /** How much they want to say: DX and weak signals keep it short. Roughly 40% quick, 40% standard, 20% ragchew overall.
   *  The band nudges it: 80/40 m chattier, 20/15/10 m and 160 m more DX-style. Mild on purpose, every band gets every style. */
  function pickStyle(s: Station): 'quick' | 'standard' | 'ragchew' {
    const dx = distanceKm(s.loc, world.me) > 8000 || s.youSnr < 6
    const w = CHAT[plan.name] ?? 1
    const quick = (dx ? 0.6 : 0.3) / w
    const r = Math.random()
    return r < quick ? 'quick' : r < quick + (dx ? 0.1 : 0.25) * w ? 'ragchew' : 'standard'
  }

  /** s.you is set: the call they copied. */
  async function qsoWithUser(s: Station, first: Over, youCalledThem: boolean) {
    const you = () => s.you!
    slowDown(s, first)
    let name = first.name
    const rcvd = rst(s, s.youDbm, s.youSnr)
    // name and QTH only count once they've actually sent them
    const q: Qso = { call: s.call, sent: first.rst ?? '', rcvd, name: '', qth: '', status: 'open', wpm: s.wpm }
    onQso(q)
    try {
      const info = () => msg.info(s, you(), rcvd, new Date(), youCalledThem ? undefined : name)
      const quick = () => msg.quick(s, you(), rcvd, new Date())
      const station = () => msg.station(s, you(), name)
      const bye = () => msg.bye(s, you(), name)
      const plans = { quick: [quick], standard: [info, bye], ragchew: [info, station, bye] }
      let style = pickStyle(s)
      trace(`${s.call} goes for a ${style} QSO`)
      // they match you: a chatty over keeps a quick op for one more over, a bare report makes a standard op wrap up
      const match = (o: Over) => {
        const chatty = !!o.name || /\b(QTH|RIG|ANT|PWR|WX)\b/.test(o.text)
        const was = style
        if (style === 'quick' && chatty) style = 'standard'
        else if (style !== 'quick' && !chatty && o.rst) style = 'quick' // a report with no chat: they wrap up
        if (style !== was) trace(`${s.call} switches to a ${style} QSO to match you`)
      }
      if (!youCalledThem) match(first) // you answered with your report already
      let sent = plans[style][0]
      let last = sent()
      if (sent === info) Object.assign(q, { name: s.name, qth: s.qth })
      let next = 1
      await say(s, last)
      let silent = 0
      while (true) {
        const o = await waitUser(s, 40_000)
        if (!o) {
          if (++silent > 1) return trace(`${s.call} gave up on you`)
          await say(s, `${you()} ?`)
          continue
        }
        silent = 0
        // nothing but stray letters: ask again rather than guess
        if (!o.bye && !o.agn && !o.text.split(' ').some(w => w.length > 1 && w !== 'BK')) {
          trace(`${s.call} couldn't copy that`)
          await say(s, pick(['AGN?', 'PSE AGN', '?']))
          continue
        }
        const slower = slowDown(s, o)
        // "PSE AGN", or "QRS PSE" with nothing else in it: the same over again (slower if asked)
        if (o.agn || (slower && !o.rst && !o.name && !o.bye && !o.calls.length)) {
          await say(s, last)
          continue
        }
        name ??= o.name
        q.sent ||= o.rst ?? ''
        match(o)
        const plan = plans[style]
        if (o.bye || next >= plan.length) {
          await say(s, sent === bye ? 'E E' : msg.lastBye(s, you(), name))
          trace(`${s.call} logged the QSO with ${s.you}`)
          Object.assign(q, { status: 'logged', you: s.you })
          return
        }
        sent = plan[next++]
        last = sent()
        if (sent === info) Object.assign(q, { name: s.name, qth: s.qth })
        await say(s, last)
      }
    } finally {
      if (q.status === 'open') q.status = 'abandoned' // gave up on you, or you left the band
      onQso(q)
      s.you = undefined
    }
  }

  /** Someone answering your CQ. s.you is set: the call they copied from it. */
  async function responder(s: Station) {
    let text = msg.answer(s, s.you!)
    let quiet = 0
    for (let n = 0; n < 5; n++) {
      if (text) await say(s, text)
      const o = await waitUser(s, 12_000)
      if (!o) {
        if (quiet++) return trace(`${s.call} leaves: no reply`)
        text = msg.answer(s, s.you!)
        continue
      }
      if (o.calls.some(c => nearCall(c, s.call))) return qsoWithUser(s, o, false)
      const other = o.calls.find(c => stations.some(x => x !== s && nearCall(c, x.call)))
      if (other) return trace(`${s.call} leaves: you answered ${other}`)
      // a partial that isn't theirs: stand by. Anything else unclear (?, AGN, QRZ, a busted call): call again.
      text = !o.partial ? msg.answer(s, s.you!) : s.call.includes(o.partial) ? `${s.call} ${s.call}` : ''
    }
    trace(`${s.call} leaves: gave up calling you`)
  }

  /** One op's life on this band: on, maybe audible, a CQ or a QSO, off again. */
  async function slot() {
    await sleep(rand(0, 4000))
    while (true) {
      const op = randomOp(new Date())
      if (link(op).dbm < noiseHz + CW_BW_DB - 12) {
        await sleep(rand(30_000, 120_000)) // on the air, but not for you
        continue
      }
      const s = addStation(op, freeFreq())
      try {
        if (Math.random() < 0.4) {
          // already mid-QSO when you tune by
          const b = addStation(randomOp(new Date()), s.freq + rand(-40, 40))
          try {
            await simQso(s, b, Math.floor(rand(0, 4)))
          } finally {
            remove(b)
          }
        } else if (Math.random() < (weekend > 1 ? 0.35 : 0.2)) await activator(s)
        else await cqer(s)
      } finally {
        remove(s)
      }
      await sleep(rand(5_000, 60_000))
    }
  }
  for (let i = 0; i < Math.round(plan.slots * weekend); i++) run(slot())

  // ---- POTA ----
  const cut = (r: string) => r.replace(/9/g, 'N')
  const activators = new Set<Station>() // on the band, for the spots list
  const hunters = new Set<Station>() // calling you while you activate
  let myCall = ''

  /** An activator in a park, running a pile-up. You're one of the hunters, if you call. */
  async function activator(s: Station) {
    activators.add(s)
    const pile: Station[] = []
    try {
      let quiet = 0
      let cq = true
      for (let worked = 0; quiet < 3 && worked < 25; ) {
        if (cq) await send(s, msg.potaCq(s))
        cq = false
        // other hunters on frequency call, on top of each other; more show up on a busy band
        if (Math.random() < 0.6) for (let i = Math.floor(rand(1, 3)); i > 0 && pile.length < 5; i--) pile.push(addStation(randomOp(new Date()), s.freq + rand(-120, 120)))
        for (const h of pile) run(say(h, msg.potaCall(h)))
        const o = await waitUser(s, rand(3500, 6000))
        const you = o && callerIn(s, o)
        // you get picked out of the pile more often with a strong signal
        if (o && you && (!pile.length || Math.random() < Math.min(0.7, 0.25 + s.youSnr / 40))) {
          s.you = you
          if (await workHunter(s)) worked++
          continue
        }
        const h = pile.shift()
        if (!h) {
          quiet++
          cq = true
          continue
        }
        quiet = 0
        await say(s, msg.potaReport(h.call, cut(rst(s, h.dbm, 20))))
        await say(h, msg.potaHunterReply(cut(rst(h, s.dbm, 20))))
        await say(s, msg.potaTu(s))
        remove(h)
        worked++
      }
      if (Math.random() < 0.5) await say(s, `QRT TU ALL 73 DE ${s.call}`)
    } finally {
      pile.forEach(remove)
      activators.delete(s)
    }
  }

  /** The activator works you: maybe a partial call first, your report, yours back, TU. s.you is set: the call they copied out of the pile. */
  async function workHunter(s: Station) {
    const q: Qso = { call: s.call, sent: '', rcvd: cut(rst(s, s.youDbm, s.youSnr)), name: '', qth: '', park: s.park, status: 'open', wpm: s.wpm }
    onQso(q)
    try {
      // a weak copy of your call: they send back what they got
      if (s.youSnr + rand(-3, 3) < 6) {
        trace(`${s.call} only got part of your call`)
        const part = s.you!.slice(0, Math.ceil(s.you!.length / 2))
        await say(s, `${part}?`)
        const o = await waitUser(s, 8000)
        // you repeat your call: the full one, which may fix what they had
        const full = o && (o.de ?? o.calls.find(c => c.startsWith(part)))
        if (!full) return false
        s.you = full
      }
      let report = msg.potaReport(s.you!, q.rcvd)
      await say(s, report)
      for (let n = 0; n < 3; n++) {
        const had = s.you
        const o = await waitUser(s, 15_000)
        if (!o) return false
        if (o.agn || s.you !== had) {
          if (s.you !== had) report = msg.potaReport(s.you!, q.rcvd) // you corrected your call: they confirm it
          await say(s, report)
          continue
        }
        q.sent ||= o.rst ?? ''
        if (!q.sent) {
          await say(s, 'RST?')
          continue
        }
        await say(s, msg.potaTu(s))
        Object.assign(q, { status: 'logged', you: s.you })
        trace(`${s.call} logged you as ${s.you}`)
        return true
      }
      return false
    } finally {
      if (q.status === 'open') q.status = 'abandoned'
      onQso(q)
      s.you = undefined
    }
  }

  /** You called CQ POTA: hunters who can hear you pile in. Called again on QRZ? for late arrivals, up to 8 at once. */
  function spawnHunters(n: number) {
    for (let i = 0; i < n && hunters.size < 8; i++) {
      const op = randomOp(new Date())
      if (Math.random() > 0.6 || link(op).youSnr + rand(-3, 3) < 3) continue // not hunting, or can't hear you
      const s = addStation(op, rx.vfo + rand(-150, 150))
      hunters.add(s)
      trace(`${who(s)} hunts you`)
      run(hunter(s).finally(() => {
        hunters.delete(s)
        remove(s)
      }))
    }
  }

  // an over that opens the frequency again: QRZ, CQ, 73, or TU with no call in it
  const opens = (o: Over) => /\b(QRZ|CQ)\b/.test(o.text) || o.bye || (/\bTU\b/.test(o.text) && !o.calls.some(c => c !== myCall)) || o.text === '?'

  /** A hunter calling you: calls until you work them, stands by while you work someone else, gives up after a few tries. */
  async function hunter(s: Station) {
    for (let n = 0, patience = Math.round(rand(3, 7)); n < patience; n++) {
      await sleep(rand(100, 1500)) // everyone jumps in at slightly different times
      await send(s, msg.potaCall(s))
      let o = await waitUser(s, 12_000)
      if (!o) return trace(`${s.call} stops calling you`)
      const others = o.calls.filter(c => c !== myCall)
      if (others.some(c => nearCall(c, s.call))) return huntQso(s, o)
      // a partial that isn't them, or you're working someone else: stand by until you open up again
      const notMe = o.partial ? !s.call.includes(o.partial) : others.length > 0
      while (notMe && o && !opens(o)) o = await waitUser(s, 30_000)
      if (!o) return trace(`${s.call} stops calling you`)
    }
    trace(`${s.call} gives up on you`)
  }

  /** You work a hunter: they correct a busted call, wait for your report, send theirs. */
  async function huntQso(s: Station, first: Over) {
    const r = cut(rst(s, s.youDbm, s.youSnr))
    const q: Qso = { call: s.call, sent: first.rst ?? '', rcvd: r, name: '', qth: '', status: 'open', wpm: s.wpm }
    onQso(q)
    try {
      let ask = first.calls.includes(s.call) ? '' : `DE ${s.call} ${s.call}`
      for (let n = 0; (ask || !q.sent) && n < 3; n++) {
        await say(s, ask || 'R R')
        const o = await waitUser(s, 15_000)
        if (!o) return
        q.sent = o.rst ?? q.sent
        ask = ''
      }
      if (!q.sent) return trace(`${s.call} never got a report from you`)
      const reply = msg.potaHunterReply(r)
      await say(s, reply)
      Object.assign(q, { status: 'logged', you: myCall })
      trace(`${s.call} logged you as ${myCall}`)
      const o = await waitUser(s, 10_000) // done, unless you ask again
      if (o?.agn) await say(s, reply)
    } finally {
      if (q.status === 'open') q.status = 'abandoned'
      onQso(q)
    }
  }

  function spawnResponders(you: string) {
    for (let i = 0; i < Math.round(plan.slots / 6); i++) {
      const op = randomOp(new Date())
      if (Math.random() > 0.35 || link(op).youSnr + rand(-3, 3) < 3) continue
      const s = addStation(op, rx.vfo + rand(-80, 80))
      trace(`${who(s)} will answer your CQ`)
      s.you = you
      run(responder(s).finally(() => remove(s)))
    }
  }

  function userOver(text: string) {
    const o = parseOver(text)
    if (!o.text) return
    const flags = Object.entries(o).filter(([k, v]) => k !== 'text' && v !== undefined && v !== false && !(Array.isArray(v) && !v.length))
    trace(`YOUR OVER: "${o.text}"  read as ${flags.map(([k, v]) => `${k}=${v}`).join(' ') || 'nothing'}`)
    const near = stations.filter(hears)
    const listening = near.filter(s => s.inbox)
    listening.forEach(s => s.inbox!(o))
    const pota = o.cq && /\bPOTA\b/.test(o.text)
    if (o.cq && o.de) myCall = pota ? o.de : '' // a plain CQ means you've stopped activating
    else if (myCall && o.de) myCall = o.de // activating and you corrected your call
    // you're activating: a QRZ or another CQ POTA brings in late arrivals (you've been spotted)
    if (myCall && (pota || /\bQRZ\b/.test(o.text))) spawnHunters(Math.round((plan.slots * weekend) / (hunters.size ? 10 : 3)))
    if (listening.length) return
    trace(`  nobody heard it while listening${near.length ? ' (the ones that copied it were not waiting for you)' : ''}`)
    const busy = near.filter(s => !hunters.has(s))
    if ((o.qrl || (o.cq && !hunters.size)) && busy.length) run(say(busy[0], msg.busy())) // frequency in use
    else if (o.cq && o.de && !pota) spawnResponders(o.de)
  }

  // ---- QRN and QRM: everything on the band that isn't a station ----
  const span = plan.hi - plan.lo
  const userMarks: Mark[] = [] // your own key-downs, for the waterfall

  // static crashes: bursts of the band noise itself, so they go through the same filter
  const crashGain = new GainNode(ctx, { gain: 0 })
  noise.connect(crashGain).connect(bp[0])
  let crashes: [t0: number, t1: number, db: number][] = []
  async function qrn() {
    while (true) {
      await sleep((-Math.log(1 - Math.random()) * 60_000) / qrnPerMin(plan, world.me, new Date()))
      const t0 = now() + 0.05
      crashes = crashes.filter(c => c[1] > t0 - 2)
      // a crash is a few crackles in quick succession, stronger on the low bands
      for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) {
        const t = t0 + rand(0, 0.3)
        const decay = rand(0.02, 0.15)
        const db = rand(5, 20) + 10 * Math.log10(14e6 / plan.lo)
        crashGain.gain.setTargetAtTime(noiseGain.gain.value * 10 ** (db / 20), t, 0.001)
        crashGain.gain.setTargetAtTime(0, t + 0.003, decay / 3)
        crashes.push([t, t + decay, db])
      }
    }
  }

  // ionosonde: a carrier sweeping all of HF at ~100 kHz/s. You hear a quick "zwip" as its beat note crosses your audio.
  const chirpOsc = new OscillatorNode(ctx)
  const chirpGain = new GainNode(ctx, { gain: 0 })
  chirpOsc.connect(chirpGain).connect(bp[0])
  chirpOsc.start()
  let chirp: { t0: number; rate: number; dbm: number } | null = null
  async function sounder() {
    while (true) {
      await sleep(rand(60_000, 240_000))
      const c = { t0: now() + 0.1, rate: rand(80e3, 120e3), dbm: rand(-105, -75) }
      chirp = c
      const tA = c.t0 + (rx.vfo - rx.pitch - plan.lo) / c.rate // beat note at 0 Hz
      const tB = tA + 4000 / c.rate // and at 4 kHz, past any filter
      if (tA > c.t0) {
        chirpOsc.frequency.setValueAtTime(0, tA)
        chirpOsc.frequency.linearRampToValueAtTime(4000, tB)
        chirpGain.gain.setValueAtTime(Math.SQRT2 * rmsOf(c.dbm), tA)
        chirpGain.gain.setValueAtTime(0, tB)
      }
      await sleep((span / c.rate) * 1000 + 100)
      chirp = null
    }
  }

  // over-the-horizon radar: a pulsed buzz 8–20 kHz wide, on for a few minutes at a time
  const oth = { on: false, lo: 0, hi: 0, db: 0, duty: 0 }
  const prf = pick([10, 16.7, 20, 33.3, 50])
  const pulse = ctx.createBuffer(1, Math.round(ctx.sampleRate / prf), ctx.sampleRate)
  const pd = pulse.getChannelData(0)
  for (let i = 0; i < ctx.sampleRate * 0.003; i++) pd[i] = Math.random() * 2 - 1 // 3 ms of noise per pulse
  const othSrc = new AudioBufferSourceNode(ctx, { buffer: pulse, loop: true })
  const othGain = new GainNode(ctx, { gain: 0 })
  othSrc.connect(othGain).connect(bp[0])
  othSrc.start()
  async function radar() {
    while (true) {
      await sleep(rand(120_000, 600_000))
      const bw = rand(8e3, 20e3)
      const fc = rand(plan.lo, plan.hi)
      Object.assign(oth, { on: true, lo: fc - bw / 2, hi: fc + bw / 2, db: rand(10, 30), duty: 0.003 * prf })
      if (rx.vfo > oth.lo && rx.vfo < oth.hi) trace(`QRM: over-the-horizon radar on your frequency`)
      apply()
      await sleep(rand(60_000, 300_000))
      oth.on = false
      apply()
    }
  }

  // steady carriers: a birdie (a spur from the receiver itself, on a round frequency, always there) and people tuning up
  type Carrier = { freq: number; dbm: number; from: number; to: number; osc: OscillatorNode; level: GainNode }
  const carriers: Carrier[] = []
  function addCarrier(freq: number, dbm: number, from: number, to: number) {
    const osc = new OscillatorNode(ctx)
    const level = new GainNode(ctx, { gain: 0 })
    osc.connect(level).connect(mix)
    osc.start()
    const c = { freq: Math.round(freq / 10) * 10, dbm, from, to, osc, level }
    carriers.push(c)
    return c
  }
  addCarrier(Math.round(rand(plan.lo, plan.hi) / 1000) * 1000, rand(-122, -112), 0, Infinity)
  async function tuneUps() {
    while (true) {
      await sleep(rand(120_000, 480_000))
      const f = Math.random() < 0.3 ? rx.vfo + rand(-200, 200) : rand(plan.lo, plan.hi) // sometimes right on top of you
      const t0 = now() + 0.05
      const c = addCarrier(f, rand(-100, -65), t0, t0 + rand(2, 10))
      if (Math.abs(c.freq - rx.vfo) < 1000) trace(`QRM: someone tuning up at ${c.freq - rx.vfo >= 0 ? '+' : ''}${c.freq - rx.vfo} Hz`)
      apply()
      try {
        await sleep((c.to - now()) * 1000 + 300)
      } finally {
        c.osc.stop()
        c.level.disconnect()
        carriers.splice(carriers.indexOf(c), 1)
      }
    }
  }
  run(qrn())
  run(sounder())
  run(radar())
  run(tuneUps())

  // ---- receiver ----
  function apply() {
    const t = now()
    const c = passCenter(rx.pitch, rx.width)
    for (const f of bp) {
      f.frequency.setTargetAtTime(c, t, 0.01)
      f.Q.setTargetAtTime((0.64 * c) / rx.width, t, 0.01) // two cascaded sections are 0.64× as wide as one
    }
    af.gain.setTargetAtTime(rx.af, t, 0.01)
    wander.gain.setTargetAtTime(10 ** ((0.75 * (Math.sin(t / 1.6) + Math.sin(t / 0.7 + 2))) / 20), t, 0.3) // ±1.5 dB
    for (const s of stations) {
      const tone = rx.pitch + s.freq - rx.vfo // upper-sideband CW: zero beat is at the pitch
      s.osc.frequency.setTargetAtTime(Math.abs(tone), t, 0.005)
      s.level.gain.setTargetAtTime(Math.SQRT2 * rmsOf(s.dbm + qsbDb(s, t)) * filterGain(tone, c, rx.width), t, 0.02)
    }
    for (const k of carriers) {
      const tone = rx.pitch + k.freq - rx.vfo
      k.osc.frequency.setTargetAtTime(Math.abs(tone), t, 0.005)
      const on = k.from <= t + 0.05 && t < k.to
      k.level.gain.setTargetAtTime(on ? Math.SQRT2 * rmsOf(k.dbm) * filterGain(tone, c, rx.width) : 0, Math.max(t, on ? k.from : t), 0.02)
    }
    const inOth = oth.on && rx.vfo > oth.lo && rx.vfo < oth.hi
    othGain.gain.setTargetAtTime(inOth ? noiseGain.gain.value * 10 ** (oth.db / 20) : 0, t, 0.05)
  }
  apply()
  const tick = setInterval(apply, 50)
  // the sun moves: recompute paths and noise every minute
  const slow = setInterval(() => {
    setNoise()
    for (const s of stations) Object.assign(s, link(s))
  }, 60_000)

  const samples = new Float32Array(meter.fftSize)
  return {
    stations,
    noiseDbmHz: () => noiseHz,
    /** POTA activators on the band, like the spots page. */
    spots: () => [...activators].map(s => ({ call: s.call, freq: s.freq, park: s.park })),
    /** AUTO TUNE, like an Icom: the strongest signal keyed in the last 2 s within ±500 Hz of the VFO and above the noise. */
    autoTune() {
      const t = now()
      const floor = noiseHz + 10 * Math.log10(rx.width)
      const heard = stations.filter(s => Math.abs(s.freq - rx.vfo) <= 500 && keyedBetween(s, t - 2, t) && s.dbm + qsbDb(s, t) > floor)
      return heard.sort((a, b) => b.dbm - a.dbm)[0]?.freq
    },
    set(p: Partial<Rx>) {
      rx = { ...rx, ...p }
      apply()
    },
    /** Everything on the band between t0 and t1 (audio clock), added to a waterfall row of power per pixel relative to the noise. */
    paint(pow: Float64Array, t0: number, t1: number, binDbm: number) {
      const W = pow.length
      const hzPx = span / W
      const add = (f: number, dbm: number, marks?: Mark[]) => {
        const x = Math.round(((f - plan.lo) / span) * W)
        if (x < 0 || x >= W) return
        const p = 10 ** ((dbm - binDbm) / 10)
        pow[x] += p
        if (!marks) return
        // keying sidebands: ~20 dB down 100 Hz out, falling 12 dB per octave, so only strong signals splatter.
        // Rows with a key-down or key-up in them splatter 10 dB more: key clicks.
        const click = marks.some(([a, b]) => (a >= t0 && a < t1) || (b >= t0 && b < t1)) ? 10 : 0
        for (let k = 1; ; k++) {
          const side = p * 10 ** ((click - 20 - 40 * Math.log10(Math.max(1, (k * hzPx) / 100))) / 10)
          if (side < 0.05) break
          if (x - k >= 0) pow[x - k] += side
          if (x + k < W) pow[x + k] += side
        }
      }
      for (const s of stations) if (keyedBetween(s, t0, t1)) add(s.freq, s.dbm + qsbDb(s, t1), s.marks)
      if (userMarks.some(([a, b]) => a < t1 && b > t0)) add(rx.vfo, binDbm + 60, userMarks) // your own signal: off the scale
      for (const k of carriers) if (k.from < t1 && k.to > t0) add(k.freq, k.dbm)
      if (chirp) {
        const c = chirp
        const f0 = Math.max(plan.lo, plan.lo + c.rate * (t0 - c.t0))
        const f1 = Math.min(plan.hi, plan.lo + c.rate * (t1 - c.t0))
        for (let f = f0; f <= f1; f += span / W) add(f, c.dbm) // a slanted line as it sweeps through
      }
      if (oth.on)
        for (let x = Math.round(((oth.lo - plan.lo) / span) * W); x <= ((oth.hi - plan.lo) / span) * W; x++)
          if (x >= 0 && x < W) pow[x] += 10 ** (oth.db / 10) * oth.duty * -Math.log(1 - Math.random())
      // a static crash lights up the whole row
      const crash = Math.max(...crashes.filter(([a, b]) => a < t1 && b > t0).map(c => c[2]))
      if (crash > -Infinity) for (let x = 0; x < W; x++) pow[x] += 10 ** (crash / 10) * -Math.log(1 - Math.random())
    },
    /** Signal + noise in the passband, in dBm. */
    level() {
      meter.getFloatTimeDomainData(samples)
      return dbmOf(Math.sqrt(samples.reduce((a, x) => a + x * x, 0) / samples.length) || 1e-12)
    },
    /** You keyed the transmitter: mute the receiver (semi break-in, 200 ms hang). */
    txKey(t0: number, t1: number) {
      lastUserKey = performance.now()
      const m = userMarks.find(m => m[0] === t0) // a straight key reports its key-down twice: open-ended, then on release
      if (m) m[1] = t1
      else userMarks.push([t0, t1])
      userMarks.splice(0, userMarks.findIndex(m => m[1] > t0 - 2) >>> 0)
      const p = mute.gain
      p.cancelScheduledValues(t0)
      p.setTargetAtTime(0, t0, 0.002)
      p.setTargetAtTime(1, t1 + 0.2, 0.01)
    },
    userOver,
    stop() {
      abort.abort()
      clearInterval(tick)
      clearInterval(slow)
      noise.stop()
      crackle.stop()
      hiss.stop()
      chirpOsc.stop()
      othSrc.stop()
      carriers.forEach(k => k.osc.stop())
      ;[...stations].forEach(remove)
      af.disconnect()
    },
  }
}

export type Band = ReturnType<typeof startBand>
