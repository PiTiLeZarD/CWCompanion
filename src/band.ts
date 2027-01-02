import { audio, keyMarks, now } from './audio.ts'
import { recall, type Friend } from './friends.ts'
import { localHour, type LatLon } from './geo.ts'
import { keyerBus } from './keyer.ts'
import { keyedWpm, timeline, type Mark } from './morse.ts'
import { copyThrough, handsOver, msg, nearCall, parseOver, pick, rand, randomOp, slip, type LogFields, type Op, type Over, type Qso } from './ops.ts'
import { cwtRange, noiseDbmHz, pathDbm, type BandPlan, type Solar } from './propagation.ts'
import { qsoScripts } from './qso.ts'
import { trace } from './trace.ts'

const RF_GAIN_DB = 30 // puts a quiet band's noise floor ~10 dB under the AGC threshold
const CW_BW_DB = 27 // 10·log10(500 Hz): what the other ops listen through
const HEARING_HZ = 300 // how far off their frequency an op still hears you
export const HANDOVER_MS = 1500 // after K, KN, BK, SK, AR, '?' or dit dit, this much silence hands the over to them
export const OVER_END_MS = 5000 // without one, they wait this long in case you're still going

const CWT_END_MS = 2500 // in a CWT nobody sends K: any pause this long hands over

/** Splits your keying into overs. inCwt: whether contest pace applies. onText gets the over so far on every letter, onEnd the whole over once you hand over or stop. Returns a cleanup. */
export function trackOvers(onText: (over: string) => void, onEnd: (over: string) => void, inCwt = () => false) {
  let over = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const done = over
      over = ''
      if (done.trim()) onEnd(done)
    }, handsOver(over) ? HANDOVER_MS : inCwt() ? CWT_END_MS : OVER_END_MS)
  }
  const onChar = (e: Event) => {
    const c = (e as CustomEvent<string>).detail
    if (!over && c === ' ') return // the word space after a letter keyed before this over
    onText((over += c))
    arm()
  }
  keyerBus.addEventListener('tx', arm)
  keyerBus.addEventListener('char', onChar)
  return () => {
    clearTimeout(timer)
    keyerBus.removeEventListener('tx', arm)
    keyerBus.removeEventListener('char', onChar)
  }
}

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

/** Can Auto Tune reach a signal this far (Hz) from where you listen? Anywhere in the filter, and at least ±150 Hz: a click on the waterfall is only good to ~100 Hz. */
export const tuneReach = (off: number, pitch: number, width: number) =>
  Math.abs(off) <= 150 || filterGain(pitch + off, passCenter(pitch, width), width) === 1

type Link = { dbm: number; hops: number; youDbm: number; youSnr: number }

export type Station = Op &
  Link & {
    op: Op // as they were before you slowed them down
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

/** You transmit on vfo and listen on vfo + rit. */
export type Rx = { vfo: number; rit: number; width: number; pitch: number; af: number; hang: number } // hang: seconds the receiver stays muted after you key; 0 is full QSK
export type World = { me: LatLon; watts: number; solar: Solar; friends: Friend[] }
export type QsoLog = LogFields & { utc: string; date?: string; band: string; freq: number } // date: UTC, missing on entries from before it was kept

/** onQso: a QSO with you started, changed or ended. The same object is updated as it goes (what they copied, whether they logged it). */
/** onDecode: a character the decoder made of what's in your passband. */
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
  let mutedUntil = -Infinity // audio clock
  let keyDown = 0 // seconds your key has been down this over
  let yourWpm: number | undefined
  const listenHz = () => rx.vfo + rx.rit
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

  /** Someone on the band: usually a stranger, sometimes an op you've worked. */
  const newOp = (friendChance = 0.002) => recall(world.friends, new Date(), stations.map(s => s.call), friendChance) ?? randomOp(new Date())

  function freeFreq([lo, hi] = [plan.lo + 500, plan.hi - 500]) {
    let f = 0
    for (let i = 0; i < 20; i++) {
      f = Math.round(rand(lo, hi) / 10) * 10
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
      op,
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
  async function send(s: Station, clean: string) {
    const text = s.fist.jitter ? slip(clean, 0.01) : clean // machines don't slip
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
    const g = filterGain(rx.pitch + s.freq - listenHz(), passCenter(rx.pitch, rx.width), rx.width)
    return g ? s.dbm + qsbDb(s, t) + 20 * Math.log10(g) : -Infinity
  }

  /** Loudest QRM in your passband during [a, b], in dBm: carriers, static crashes and radar (at their peak). */
  function qrmDbm(a: number, b: number) {
    const c = passCenter(rx.pitch, rx.width)
    const floor = noiseHz + 10 * Math.log10(rx.width)
    const lv = [
      ...carriers.filter(k => k.from < b && k.to > a).map(k => k.dbm + 20 * Math.log10(filterGain(rx.pitch + k.freq - listenHz(), c, rx.width))),
      ...crashes.filter(([t0, t1]) => t0 < b && t1 > a).map(([, , db]) => floor + db),
    ]
    if (oth.on && listenHz() > oth.lo && listenHz() < oth.hi) lv.push(floor + oth.db)
    return Math.max(...lv)
  }

  /** The decoder copies like a rig's built-in one: only above the noise in your passband, worse near it, garbled by a second signal or QRM. */
  function decodeChar(s: Station, c: string, a: number, b: number) {
    if (a < mutedUntil) return // receiver muted while you send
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
          if (nearby(s)) trace(`${s.call} heard nothing from you for ${(ms / 1000).toFixed(0)}s`)
          done(null)
        }
      }
      let id = setTimeout(expire, ms)
      s.inbox = done
      signal.addEventListener('abort', stop, { once: true })
    })
  }

  /** How well this op copies you right now, in dB SNR: your power, their noise, the fading and a bit of luck. 0 or less: not at all. */
  const copySnr = (s: Station) => {
    if (Math.abs(s.freq - rx.vfo) >= HEARING_HZ) return -Infinity
    // shortcut: the fade as your over ends, halved because it averages out while you send. Sample it per word if it ever matters.
    const snr = s.youSnr + (qsbDb(s, now()) + s.fade / 2) / 2 + rand(-2, 2)
    trace(`  ${who(s)} ${snr > 0 ? 'copied' : 'missed'} it (this time ${snr.toFixed(1)} dB)${s.inbox ? ', was listening' : ', not listening'}`)
    return snr
  }

  const weekend = [0, 6].includes(new Date().getUTCDay()) ? 1.4 : 1

  // ---- scripts ----
  const { cqer, simQso, responder, activator, hunter, opens, cwtRunner } = qsoScripts({
    plan, world, stations, newOp, addStation, remove, sleep, run, send, say, waitUser, onQso,
    yourWpm: () => yourWpm,
    myCall: () => myCall,
  })

  const tooWeak = (op: Op) => link(op).dbm < noiseHz + CW_BW_DB - 12 // on the air, but not for you

  /** One op's life on this band: on, maybe audible, a CQ or a QSO, off again. */
  async function slot() {
    await sleep(rand(0, 4000))
    while (true) {
      const op = newOp()
      if (tooWeak(op)) {
        await sleep(rand(30_000, 120_000))
        continue
      }
      const s = addStation(op, freeFreq())
      try {
        if (Math.random() < 0.4) {
          // already mid-QSO when you tune by
          const b = addStation(newOp(), s.freq + rand(-40, 40))
          try {
            await simQso(s, b, Math.floor(rand(0, 4)))
          } finally {
            remove(b)
          }
        } else if (Math.random() < (weekend > 1 ? 0.35 : 0.2)) {
          activators.add(s)
          await activator(s)
        } else await cqer(s)
      } finally {
        activators.delete(s)
        remove(s)
      }
      await sleep(rand(5_000, 60_000))
    }
  }
  for (let i = 0; i < Math.round(plan.slots * weekend); i++) run(slot())

  /** One of the crowd that turns up when a CWT starts, on top of everyone else, and is gone when it ends. */
  async function cwtSlot() {
    while (true) {
      await sleep(rand(0, 30_000))
      const range = cwtRange(plan, new Date())
      if (!range) continue
      const op = newOp()
      if (tooWeak(op)) continue
      const s = addStation(op, freeFreq(range))
      try {
        await cwtRunner(s)
      } finally {
        remove(s)
      }
    }
  }
  for (let i = 0; i < plan.slots; i++) run(cwtSlot())

  // ---- POTA ----
  const activators = new Set<Station>() // on the band, for the spots list
  const hunters = new Set<Station>() // calling you while you activate or run
  let myCall = ''
  let myCwt = false // myCall is running in a CWT, not activating

  /** You called CQ POTA or CQ CWT: hunters who can hear you pile in. Called again on QRZ? for late arrivals, up to 8 at once. */
  function spawnHunters(n: number) {
    for (let i = 0; i < n && hunters.size < 8; i++) {
      const op = newOp(0.02) // people you know are quicker to call you
      if (Math.random() > 0.6 || link(op).youSnr + rand(-3, 3) < 3) continue // not hunting, or can't hear you
      const s = addStation(op, rx.vfo + rand(-150, 150))
      hunters.add(s)
      trace(`${who(s)} hunts you`)
      run(hunter(s, myCwt).finally(() => {
        hunters.delete(s)
        remove(s)
      }))
    }
  }

  function spawnResponders(you: string) {
    for (let i = 0; i < Math.round(plan.slots / 6); i++) {
      const op = newOp(0.02)
      if (Math.random() > 0.35 || link(op).youSnr + rand(-3, 3) < 3) continue
      const s = addStation(op, rx.vfo + rand(-80, 80))
      trace(`${who(s)} will answer your CQ`)
      s.you = you
      run(responder(s).finally(() => remove(s)))
    }
  }

  function userOver(text: string) {
    yourWpm = keyedWpm(text, keyDown) ?? yourWpm
    keyDown = 0
    const o = parseOver(text)
    if (!o.text) return
    const flags = Object.entries(o).filter(([k, v]) => k !== 'text' && v !== undefined && v !== false && !(Array.isArray(v) && !v.length))
    trace(`YOUR OVER: "${o.text}"  read as ${flags.map(([k, v]) => `${k}=${v}`).join(' ') || 'nothing'}`)
    const copies = new Map(stations.map(s => [s, copySnr(s)]))
    const near = stations.filter(s => copies.get(s)! > 0)
    const listening = near.filter(s => s.inbox)
    for (const s of listening) {
      const heard = copyThrough(o, copies.get(s)!)
      if (heard.lost.length) trace(`  ${s.call} missed your ${heard.lost.join(' and ')}`)
      s.inbox!(heard)
    }
    const pota = o.cq && /\bPOTA\b/.test(o.text)
    const cwtOn = !!cwtRange(plan, new Date())
    const cwt = o.cq && cwtOn && /\bCWT\b/.test(o.text)
    const you = o.de ?? (cwt ? o.calls[0] : undefined) // "CQ CWT VK4ALE": contesters leave out the DE
    if (o.cq && you) {
      myCall = pota || cwt ? you : '' // a plain CQ means you've stopped activating
      myCwt = cwt
    } else if (myCall && o.de) myCall = o.de // activating and you corrected your call
    // you're activating: a QRZ or another CQ POTA brings in late arrivals (you've been spotted)
    // in a CWT, so does the TU that ends each QSO
    if (myCall && (pota || cwt || (myCwt ? cwtOn && opens(o) : /\bQRZ\b/.test(o.text)))) spawnHunters(Math.round((plan.slots * weekend) / (hunters.size ? 10 : 3)))
    if (listening.length) return
    trace(`  nobody heard it while listening${near.length ? ' (the ones that copied it were not waiting for you)' : ''}`)
    const busy = near.filter(s => !hunters.has(s))
    if ((o.qrl || (o.cq && !hunters.size)) && busy.length) run(say(busy[0], msg.busy())) // frequency in use
    else if (o.cq && o.de && !pota && !cwt) spawnResponders(o.de)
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
      const tA = c.t0 + (listenHz() - rx.pitch - plan.lo) / c.rate // beat note at 0 Hz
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
      if (listenHz() > oth.lo && listenHz() < oth.hi) trace(`QRM: over-the-horizon radar on your frequency`)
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
      const tone = rx.pitch + s.freq - listenHz() // upper-sideband CW: zero beat is at the pitch
      s.osc.frequency.setTargetAtTime(Math.abs(tone), t, 0.005)
      s.level.gain.setTargetAtTime(Math.SQRT2 * rmsOf(s.dbm + qsbDb(s, t)) * filterGain(tone, c, rx.width), t, 0.02)
    }
    for (const k of carriers) {
      const tone = rx.pitch + k.freq - listenHz()
      k.osc.frequency.setTargetAtTime(Math.abs(tone), t, 0.005)
      const on = k.from <= t + 0.05 && t < k.to
      k.level.gain.setTargetAtTime(on ? Math.SQRT2 * rmsOf(k.dbm) * filterGain(tone, c, rx.width) : 0, Math.max(t, on ? k.from : t), 0.02)
    }
    const inOth = oth.on && listenHz() > oth.lo && listenHz() < oth.hi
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
    /** AUTO TUNE: the strongest signal within reach, keyed in the last 2 s and above the noise. */
    autoTune() {
      const t = now()
      const floor = noiseHz + 10 * Math.log10(rx.width)
      const heard = stations.filter(s => tuneReach(s.freq - listenHz(), rx.pitch, rx.width) && keyedBetween(s, t - 2, t) && s.dbm + qsbDb(s, t) > floor)
      return heard.sort((a, b) => b.dbm - a.dbm)[0]?.freq
    },
    set(p: Partial<Rx>) {
      rx = { ...rx, ...p }
      apply()
    },
    /** Everything on the band between t0 and t1 (audio clock), added to a waterfall row of power per pixel relative to the noise. */
    paint(pow: Float64Array, t0: number, t1: number, binDbm: number, view: { lo: number; span: number }) {
      const W = pow.length
      const hzPx = view.span / W
      const add = (f: number, dbm: number, marks?: Mark[]) => {
        const x = Math.round((f - view.lo) / hzPx)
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
        for (let f = f0; f <= f1; f += hzPx) add(f, c.dbm) // a slanted line as it sweeps through
      }
      if (oth.on)
        for (let x = Math.max(0, Math.round((oth.lo - view.lo) / hzPx)); x < W && x <= (oth.hi - view.lo) / hzPx; x++)
          pow[x] += 10 ** (oth.db / 10) * oth.duty * -Math.log(1 - Math.random())
      // a static crash lights up the whole row
      const crash = Math.max(...crashes.filter(([a, b]) => a < t1 && b > t0).map(c => c[2]))
      if (crash > -Infinity) for (let x = 0; x < W; x++) pow[x] += 10 ** (crash / 10) * -Math.log(1 - Math.random())
    },
    /** Signal + noise in the passband, in dBm. */
    level() {
      meter.getFloatTimeDomainData(samples)
      return dbmOf(Math.sqrt(samples.reduce((a, x) => a + x * x, 0) / samples.length) || 1e-12)
    },
    /** Watts going out: 0 between your key-downs, undefined once you've stopped sending. */
    txWatts() {
      const t = now()
      // at least 0.5 s, so with full QSK the meter doesn't flip back to receive between dits
      if (t > (userMarks.at(-1)?.[1] ?? -Infinity) + Math.max(rx.hang, 0.5)) return undefined
      return userMarks.some(([a, b]) => a <= t && b > t) ? world.watts : 0
    },
    /** You keyed the transmitter: mute the receiver until rx.hang after the key comes up. */
    txKey(t0: number, t1: number) {
      lastUserKey = performance.now()
      if (t1 - t0 < 30) keyDown += t1 - t0 // not the open-ended report of a straight key
      const m = userMarks.find(m => m[0] === t0) // a straight key reports its key-down twice: open-ended, then on release
      if (m) m[1] = t1
      else userMarks.push([t0, t1])
      userMarks.splice(0, userMarks.findIndex(m => m[1] > t0 - 2) >>> 0)
      mutedUntil = t1 + rx.hang
      const p = mute.gain
      p.cancelScheduledValues(t0)
      p.setTargetAtTime(0, t0, 0.002)
      p.setTargetAtTime(1, mutedUntil, 0.01)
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
