import type { Station, World } from './band.ts'
import { distanceKm } from './geo.ts'
import { remember } from './friends.ts'
import { answeredName, cwtExchange, cwtNr, msg, nearCall, pick, rand, rst, type Op, type Over, type Qso } from './ops.ts'
import { cwtRange, type BandPlan } from './propagation.ts'
import { trace } from './trace.ts'

/** Ragchew vs quick bias per band: >1 chattier, <1 more DX-style. */
const CHAT: Record<string, number> = { '160m': 0.7, '80m': 1.25, '40m': 1.25, '20m': 0.8, '15m': 0.8, '10m': 0.8, '12m': 0.9 }

/** What the scripts need from the band. Everything async rejects when the band is switched off. */
type Deps = {
  plan: BandPlan
  world: World
  stations: Station[]
  newOp: () => Op // someone else on the band
  addStation: (op: Op, freq: number) => Station
  remove: (s: Station) => void
  sleep: (ms: number) => Promise<void>
  run: (p: Promise<unknown>) => void // in the background
  send: (s: Station, text: string) => Promise<void> // right away
  say: (s: Station, text: string) => Promise<void> // after a reaction time, and not over you
  waitUser: (s: Station, ms: number) => Promise<Over | null> // your next over, null on timeout
  yourWpm: () => number | undefined // how fast you key, once you've sent enough to tell
  myCall: () => string // your call while you activate a park or run in a CWT, '' otherwise
  onQso: (q: Qso) => void
}

/** What stations say and when: CQs, QSOs with you and each other, POTA, CWT. No audio or clock in here, so it runs in tests. */
export function qsoScripts({ plan, world, stations, newOp, addStation, remove, sleep, run, send, say, waitUser: nextOver, yourWpm, myCall, onQso }: Deps) {
  /** Your next over. Whoever hears you ask for QRS slows down, whatever they were doing. */
  async function waitUser(s: Station, ms: number) {
    const o = await nextOver(s, ms)
    if (o) slowDown(s, o)
    return o
  }

  /** Who's calling them: "THEM DE YOU K", "DE YOU", or just "YOU YOU". */
  const callerIn = (s: Station, o: Over) => o.de ?? o.calls.find(c => !nearCall(c, s.call))

  /** Every change to a QSO goes through here: the log only redraws when it's told. */
  const update = (q: Qso, changes: Partial<Qso>) => onQso(Object.assign(q, changes))

  /** They log you, and will know you next time. */
  function logged(s: Station, q: Qso, you: string, name?: string) {
    remember(world.friends, s.op, you, name, Date.now())
    update(q, { status: 'logged', you })
    trace(`${s.call} logged you as ${you}`)
  }

  /** What they call you if they've worked you before, OM if they never got your name. */
  const known = (s: Station, you: string) => {
    const f = world.friends.find(f => f.op.call === s.call && f.you === you)
    return f && { name: f.name, again: f.name ?? 'OM' }
  }

  /** You asked for something: they send just that. Returns what they sent. */
  async function answer(s: Station, q: Qso, o: Over) {
    const text = msg.asked(s, o.asks, q.rcvd, q.park)
    if (o.asks.includes('name')) update(q, { name: s.name })
    if (o.asks.includes('qth')) update(q, { qth: s.qth })
    await say(s, text)
    return text
  }

  /** Most ops come down to about your speed: they judge it by ear, so within 15%. Nobody speeds up for you. */
  function matchSpeed(s: Station) {
    const wpm = yourWpm()
    if (!wpm || wpm >= s.wpm || Math.random() > 0.85) return
    s.wpm = Math.min(s.wpm, Math.max(10, Math.round(wpm * rand(0.85, 1.15))))
    trace(`${s.call} comes down to about your speed: ${s.wpm} wpm (you: ${wpm.toFixed(1)})`)
  }

  /** A weak copy of your call: they send back the part they got ("VK4?"), and take the full one you repeat. False if you don't. */
  async function wholeCall(s: Station) {
    if (s.youSnr + rand(-3, 3) >= 6) return true
    trace(`${s.call} only got part of your call`)
    const part = s.you!.slice(0, Math.ceil(s.you!.length / 2))
    await say(s, `${part}?`)
    const o = await waitUser(s, 8000)
    // the full one may fix what they had
    const full = o && (o.de ?? o.calls.find(c => c.startsWith(part)))
    if (full) s.you = full
    return !!full
  }

  /** You got their call slightly wrong: they send it again before anything else. */
  const fixCall = (s: Station, o: Over) =>
    !o.calls.includes(s.call) && o.calls.some(c => c !== s.you && nearCall(c, s.call)) ? `DE ${s.call} ${s.call} ` : ''

  /** A QSO with you, open until the script marks it logged. If it ends any other way (they gave up, you left the band), it's abandoned. */
  async function withQso<T>(s: Station, fields: Pick<Qso, 'sent' | 'rcvd' | 'park'>, script: (q: Qso) => Promise<T>) {
    const q: Qso = { call: s.call, name: '', qth: '', status: 'open', wpm: s.wpm, ...fields }
    onQso(q)
    try {
      return await script(q)
    } finally {
      if (q.status === 'open') q.status = 'abandoned'
      onQso(q)
      s.you = undefined
    }
  }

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
          matchSpeed(s)
          if (!(await wholeCall(s))) {
            s.you = undefined
            continue
          }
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
        const b = addStation(newOp(), s.freq + rand(-40, 40))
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
      [b, msg.info(b, a.call, r(), d, { tnx: a.name })],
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

  /** QRS slows them by 6 wpm; "more spacing" stretches the gaps between letters and words. */
  function slowDown(s: Station, o: Over) {
    const spacing = /\bSPAC/.test(o.text)
    if (o.qrs) s.wpm = Math.max(10, s.wpm - 6)
    if (spacing) s.eff = Math.max(5, Math.min(s.eff, s.wpm) - 5)
    if (o.qrs || spacing) trace(`${s.call} slows to ${s.wpm} wpm${s.eff < s.wpm ? `, spaced to ${s.eff}` : ''}`)
  }

  /** "PSE AGN", or "QRS PSE" with no report, name or 73 in it: they send the same over again. */
  const wantsRepeat = (o: Over) => o.agn || ((o.qrs || /\bSPAC/.test(o.text)) && !o.rst && !o.name && !o.bye)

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
    const friend = known(s, you())
    let name = first.name ?? friend?.name
    const rcvd = rst(s, s.youDbm, s.youSnr)
    // name and QTH only count once they've actually sent them
    return withQso(s, { sent: first.rst ?? '', rcvd }, async q => {
      const how = { again: friend?.again, weak: s.youSnr < 6 } // barely hearing you, they send their own info an extra time
      const info = () => msg.info(s, you(), rcvd, new Date(), { ...how, tnx: youCalledThem ? undefined : name })
      const quick = () => msg.quick(s, you(), rcvd, new Date(), how)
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
      let last = fixCall(s, first) + sent()
      if (sent === info) update(q, { name: s.name, qth: s.qth })
      let next = 1
      await say(s, last)
      let silent = 0
      const lost = new Set(first.lost) // what they've missed so far, until you send it again
      let asked = '' // what they just asked you for: your next over answers it
      let asksLeft = 2
      let askedQrs = false
      while (true) {
        const had = you()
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
          await say(s, msg.missedAll())
          continue
        }
        if (wantsRepeat(o) && !o.asks.length) {
          await say(s, last)
          continue
        }
        // well over their own speed: some ask you to slow down, once, and wait for it again
        if (!askedQrs && !o.bye && (yourWpm() ?? 0) > s.op.wpm * 1.3 && Math.random() < 0.7) {
          askedQrs = true
          trace(`${s.call} finds you too fast: ${yourWpm()!.toFixed(1)} wpm, they do ${s.op.wpm}`)
          await say(s, msg.tooFast())
          continue
        }
        // you only corrected your call: they confirm it by sending the over again with the right one
        if (you() !== had && !o.rst && !o.name && !o.bye && !o.asks.length && !o.lost.length) {
          last = last.replaceAll(had, you())
          await say(s, last)
          continue
        }
        name ??= asked.includes('NAME') ? answeredName(o) : o.name
        update(q, { sent: q.sent || (o.rst ?? '') })
        if (o.qth) lost.delete('qth')
        o.lost.forEach(k => lost.add(k))
        if (o.asks.length && !o.bye) {
          last = await answer(s, q, o)
          continue
        }
        if (!asked) match(o) // a bare answer to their question says nothing about how chatty you are
        const missing: string[] = [lost.has('rst') && !q.sent ? ['RST'] : [], lost.has('name') && !name && style !== 'quick' ? ['NAME'] : []].flat()
        // the QTH on its own, so a bare "JONO JONO" or "BRISBANE BRISBANE" is clear
        if (!missing.length && lost.has('qth') && style !== 'quick') missing.push('QTH')
        asked = missing.length > 0 && !o.bye && asksLeft-- > 0 ? missing.join(' ES ') : ''
        if (asked) {
          if (asked === 'QTH') lost.delete('qth') // whatever you answer will do
          last = msg.missed(asked)
          await say(s, last)
          continue
        }
        const plan = plans[style]
        if (o.bye || next >= plan.length) {
          await say(s, sent === bye ? 'E E' : msg.lastBye(s, you(), name))
          logged(s, q, you(), name)
          return
        }
        sent = plan[next++]
        last = fixCall(s, o) + sent()
        if (sent === info) update(q, { name: s.name, qth: s.qth })
        await say(s, last)
      }
    })
  }

  /** Someone answering your CQ. s.you is set: the call they copied from it. */
  async function responder(s: Station) {
    matchSpeed(s)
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

  // ---- POTA ----
  const cut = (r: string) => r.replace(/9/g, 'N')

  /** An activator in a park, running a pile-up. You're one of the hunters, if you call. */
  async function activator(s: Station) {
    const pile: Station[] = []
    try {
      let quiet = 0
      let cq = true
      for (let worked = 0; quiet < 3 && worked < 25; ) {
        if (cq) await send(s, msg.potaCq(s))
        cq = false
        // other hunters on frequency call, on top of each other; more show up on a busy band
        if (Math.random() < 0.6) for (let i = Math.floor(rand(1, 3)); i > 0 && pile.length < 5; i--) pile.push(addStation(newOp(), s.freq + rand(-120, 120)))
        for (const h of pile) run(say(h, msg.potaCall(h)))
        const o = await waitUser(s, rand(3500, 6000))
        const you = o && callerIn(s, o)
        // you get picked out of the pile more often with a strong signal
        if (o && you && (!pile.length || Math.random() < Math.min(0.7, 0.25 + s.youSnr / 40))) {
          s.you = you
          matchSpeed(s)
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
    }
  }

  /** The activator works you: maybe a partial call first, your report, yours back, TU. s.you is set: the call they copied out of the pile. */
  async function workHunter(s: Station) {
    return withQso(s, { sent: '', rcvd: cut(rst(s, s.youDbm, s.youSnr)), park: s.park }, async q => {
      if (!(await wholeCall(s))) return false
      let report = msg.potaReport(s.you!, q.rcvd, known(s, s.you!)?.again)
      await say(s, report)
      for (let n = 0; n < 3; n++) {
        const had = s.you
        const o = await waitUser(s, 15_000)
        if (!o) return false
        if (o.asks.length && !o.rst) {
          await answer(s, q, o)
          continue
        }
        if (wantsRepeat(o) || s.you !== had) {
          if (s.you !== had) report = msg.potaReport(s.you!, q.rcvd) // you corrected your call: they confirm it
          await say(s, report)
          continue
        }
        update(q, { sent: q.sent || (o.rst ?? '') })
        if (!q.sent) {
          await say(s, 'RST?')
          continue
        }
        await say(s, msg.potaTu(s))
        logged(s, q, s.you!)
        return true
      }
      return false
    })
  }

  // an over that opens the frequency again: QRZ, CQ, CWT, 73, or TU with no call in it
  const opens = (o: Over) => /\b(QRZ|CQ|CWT)\b/.test(o.text) || o.bye || (/\bTU\b/.test(o.text) && !o.calls.some(c => c !== myCall())) || o.text === '?'

  /** A hunter calling you: calls until you work them, stands by while you work someone else, gives up after a few tries. */
  async function hunter(s: Station, cwt = false) {
    if (cwt) contestSpeed(s)
    matchSpeed(s)
    for (let n = 0, patience = Math.round(rand(3, 7)); n < patience; n++) {
      await sleep(rand(100, 1500)) // everyone jumps in at slightly different times
      await send(s, msg.potaCall(s))
      let o = await waitUser(s, 12_000)
      if (!o) return trace(`${s.call} stops calling you`)
      const others = o.calls.filter(c => c !== myCall())
      if (others.some(c => nearCall(c, s.call))) return cwt ? cwtCallerQso(s, o) : huntQso(s, o)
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
    return withQso(s, { sent: first.rst ?? '', rcvd: r }, async q => {
      let ask = first.calls.includes(s.call) ? '' : `DE ${s.call} ${s.call}`
      let o: Over | null = first
      for (let n = 0; (ask || !q.sent) && n < 3; n++) {
        if (o.asks.length) await answer(s, q, o)
        else await say(s, ask || (o.lost.includes('rst') ? 'RST AGN?' : 'R R'))
        o = await waitUser(s, 15_000)
        if (!o) return
        update(q, { sent: o.rst ?? q.sent })
        ask = ''
      }
      if (!q.sent) return trace(`${s.call} never got a report from you`)
      await lastOver(s, q, msg.potaHunterReply(r, known(s, myCall())?.again))
    })
  }

  /** They called you and have your side: they send theirs and log you. */
  async function lastOver(s: Station, q: Qso, reply: string, name?: string) {
    await say(s, reply)
    logged(s, q, myCall(), name)
    const o = await waitUser(s, 10_000) // done, unless you ask again
    if (o?.asks.length) await answer(s, q, o)
    else if (o && wantsRepeat(o)) await say(s, reply)
  }

  // ---- CWT ----
  /** Everyone's faster in a contest. They still come down to your speed. */
  const contestSpeed = (s: Station) => (s.wpm = s.eff = Math.max(s.wpm, Math.round(rand(24, 34))))

  /** Someone running in a CWT: works you, or whoever else calls, until it's quiet or the hour is up. */
  async function cwtRunner(s: Station) {
    contestSpeed(s)
    let cq = true
    for (let quiet = 0; quiet < 6 && cwtRange(plan, new Date()); ) {
      if (cq) await send(s, msg.cwtCq(s))
      cq = true
      const o = await waitUser(s, rand(2500, 5000))
      if (o) {
        quiet = 0
        const you = callerIn(s, o)
        if (o.qrl || o.cq) await say(s, msg.busy())
        else if (you && o.calls.every(c => nearCall(c, s.call) || c === you)) {
          s.you = you
          matchSpeed(s)
          cq = !(await cwtRunnerQso(s, o)) // their TU, with their call in it, is the next CQ
        }
        continue
      }
      if (Math.random() >= 0.6) {
        quiet++
        continue
      }
      quiet = 0
      const b = addStation(newOp(), s.freq + rand(-60, 60))
      try {
        contestSpeed(b)
        await say(b, b.call)
        await say(s, `${b.call} ${msg.cwtExchange(s)}`)
        await say(b, msg.cwtExchange(b))
        await say(s, msg.cwtTu(s))
        cq = false
      } finally {
        remove(b)
      }
    }
  }

  /** You called someone running: exchange, yours back, TU. s.you is set: the call they copied. True once they've logged you. */
  async function cwtRunnerQso(s: Station, first: Over) {
    return withQso(s, { sent: '', rcvd: cwtNr(s) }, async q => {
      if (!(await wholeCall(s))) return false
      const over = `${fixCall(s, first)}${s.you} ${msg.cwtExchange(s)}`
      update(q, { name: s.name })
      await say(s, over)
      const name = await yourExchange(s, q, over)
      if (!name) return false
      await say(s, msg.cwtTu(s))
      logged(s, q, s.you!, name)
      return true
    })
  }

  /** You're running and came back to them: they take your exchange and send theirs. */
  async function cwtCallerQso(s: Station, first: Over) {
    return withQso(s, { sent: '', rcvd: cwtNr(s) }, async q => {
      const name = await yourExchange(s, q, s.call, first)
      if (!name) return
      update(q, { name: s.name })
      await lastOver(s, q, `${fixCall(s, first)}${pick(['', 'TU ', 'R '])}${msg.cwtExchange(s)}`, name)
    })
  }

  /** Waits for your name and number, asking for whatever is missing. over: what they send again on AGN. Returns your name, or undefined if you never finish. */
  async function yourExchange(s: Station, q: Qso, over: string, o: Over | null = null) {
    let name: string | undefined
    let nr: string | undefined
    let misses = Math.random() < (10 - s.youSnr) / 16 // near the noise they lose your number the first time
    for (let n = 0, quiet = 0; n < 6; n++, o = null) {
      const had = s.you
      o ??= await waitUser(s, 12_000)
      if (!o) {
        if (quiet++) break
        await say(s, over)
        continue
      }
      if (o.asks.length) {
        await answer(s, q, o)
        continue
      }
      const x = cwtExchange(o.text, name)
      // AGN, or only a call: yours again because you missed them, or corrected
      if (wantsRepeat(o) || (x.name === name && !x.nr && o.calls.length)) {
        if (had && s.you) over = over.replaceAll(had, s.you)
        await say(s, over)
        continue
      }
      if (misses && x.nr) {
        misses = false
        x.nr = undefined
      }
      name = x.name
      nr = x.nr ?? nr
      if (name && nr) {
        update(q, { sent: nr })
        return name
      }
      await say(s, name ? 'NR?' : nr ? 'NAME?' : 'AGN?')
    }
    trace(`${s.call} never got your exchange`)
  }

  return { cqer, simQso, responder, activator, hunter, opens, cwtRunner }
}
