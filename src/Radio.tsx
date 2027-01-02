import { Fragment, memo, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { now } from './audio.ts'
import { OVER_END_MS, passCenter, sUnits, startBand, trackOvers, type Band, type QsoLog, type World } from './band.ts'
import { Ft891, Ic7100, Ic7300, Kx2, ScopeBar, ScopeKeys, type Knob } from './Faces.tsx'
import type { Friend } from './friends.ts'
import { checkQso, type Check, type LogFields, type Qso } from './ops.ts'
import { gridToLatLon, latLonToGrid } from './geo.ts'
import { keyerBus } from './keyer.ts'
import { Menu, PickMenu } from './Menu.tsx'
import Prosigns from './Prosigns.tsx'
import { BANDS, cwtRange, DEFAULT_SOLAR, fetchSolar, type BandPlan } from './propagation.ts'
import { nudge, RIGS } from './rigs.ts'
import { traceText } from './trace.ts'

const WF_W = 600 // canvas px across the scope: under the page width, so scaling never drops a signal's column
const WF_H = 160
const SCOPE_H = 160 // drawn at twice its CSS height, and twice WF_W across, for a sharp line
const ROW_SEC = 0.04 // one waterfall row every 40 ms
const STEP_AT: Record<number, number> = { 1: 10, 2: 100, 3: 500, 4: 1000 } // tuning step of each character of 7.012.34, counted from the right; the dot is 500 Hz, as on the QMX
const FILTERS = [50, 100, 200, 300, 400, 500]
const POWERS = [1, 5, 10, 20, 50, 100, 500]
const RIT_MAX = 500 // Hz either side
const FALLBACK_GRID = 'FN31PR'

// waterfall colours by dB above the noise floor: black, blue, cyan, yellow, red
const palette = (stops: number[][]) => Array.from({ length: 256 }, (_, i) => {
  const x = (i / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(x)), f = x - k
  return stops[k].map((a, j) => Math.round(a + (stops[k + 1][j] - a) * f))
})
const PALETTE = palette([[0, 0, 8], [20, 40, 140], [30, 160, 230], [250, 230, 60], [255, 60, 30]])
const ICOM_PALETTE = palette([[34, 66, 150], [52, 100, 186], [150, 215, 245], [195, 225, 60], [255, 70, 30]])
const SPANS = [2_500, 5_000, 10_000, 25_000, 50_000] // Hz either side of the VFO, on the IC-7300

const fmt = (f: number) => {
  const khz = f / 1000
  return `${Math.floor(khz / 1000)}.${(khz % 1000).toFixed(2).padStart(6, '0')}`
}
const clampRit = (hz: number) => Math.min(RIT_MAX, Math.max(-RIT_MAX, hz))
const clampVfo = (p: BandPlan, f: number) => Math.min(p.hi, Math.max(p.lo, Math.round(f / 10) * 10))
const signed = (hz: number) => `${hz > 0 ? '+' : ''}${hz} Hz`
const load = <T,>(key: string, fallback: T): T => ({ ...fallback, ...JSON.parse(localStorage.getItem(key) ?? '{}') })

type LogEntry = QsoLog & { check?: Check; truth?: Qso; myPark?: string; myCall: string }

// checked live against the QSO it matched, so logging mid-QSO updates once it ends
const checkOf = (q: LogEntry) => (q.truth ? checkQso(q, [q.truth], q.myCall).check : q.check)

/** Memoized: Radio redraws on every keyed letter and tuning step, the log only when it changes. */
const LogTable = memo(function LogTable({ log, setLog }: { log: LogEntry[]; setLog: Dispatch<SetStateAction<LogEntry[]>> }) {
  // your entry, and if it was wrong, what it should have been
  const cell = (q: LogEntry, k: keyof LogFields) => {
    const fix = checkOf(q)?.wrong[k]
    return fix === undefined ? q[k] : (
      <>
        <span className="bad">{q[k] || '—'}</span> <span className="fix">{fix}</span>
      </>
    )
  }
  return (
    <table className="log">
      <thead>
        <tr>
          <th>UTC</th>
          <th>Band</th>
          <th>Call</th>
          <th>Sent</th>
          <th>Rcvd</th>
          <th>WPM</th>
          <th />
        </tr>
      </thead>
      {log.map((q, i) => {
        const c = checkOf(q)
        // second line: only the fields that were logged or should have been
        const extra = (['name', 'qth', 'park'] as const).filter(k => q[k] || c?.wrong[k] !== undefined)
        return (
          <tbody key={i}>
            {(i === 0 || q.date !== log[i - 1].date) && (
              <tr className="date">
                <td colSpan={7}>{q.date ?? 'Earlier'}</td>
              </tr>
            )}
            <tr>
              <td>{q.utc}</td>
              <td>
                {q.band} {(q.freq / 1000).toFixed(1)}
              </td>
              <td className="call">{cell(q, 'call')}</td>
              <td>{cell(q, 'sent')}</td>
              <td>{cell(q, 'rcvd')}</td>
              <td>{q.truth?.wpm}</td>
              <td>
                <button className="del" title="Delete this entry" aria-label={`Delete ${q.call}`} onClick={() => setLog(l => l.filter(x => x !== q))}>
                  ×
                </button>
              </td>
            </tr>
            <tr className="more">
              <td />
              <td colSpan={6}>
                {extra.map(k => (
                  <span key={k} className="field">
                    {{ name: 'Name', qth: 'QTH', park: 'Park' }[k]} {cell(q, k)}
                  </span>
                ))}
                <span className={`field ${c?.valid ? 'fix' : c ? 'bad-note' : ''}`}>{c?.note}</span>
              </td>
            </tr>
          </tbody>
        )
      })}
    </table>
  )
})

/** `children`: the keyer's settings, shown in the CW menu with QSK and the decoder. */
export default function Radio({ pitch, wpm, turnWpm, turnPitch, keyer, children }: { pitch: number; wpm: number; turnWpm: (n: number) => void; turnPitch: (n: number) => void; keyer: string; children: ReactNode }) {
  const [cfg, setCfg] = useState(() => load('radio', { band: '40m', grid: '', watts: 5, width: 500, step: 10, decoder: false, park: '', call: '', qskMs: 700, rig: 'Standard', fixed: false, span: 25_000, expanded: true }))
  const rigName = cfg.rig in RIGS ? cfg.rig : 'Standard'
  const rig = RIGS[rigName]
  const plan = BANDS.find(b => b.name === cfg.band) ?? BANDS[2]
  const [vfo, setVfo] = useState(() => clampVfo(plan, plan.lo + (plan.hi - plan.lo) * 0.3))
  const [rit, setRit] = useState<number | null>(null) // null: off
  const [width, setWidth] = useState(cfg.width)
  const [step, setStep] = useState(cfg.step)
  const [af, setAf] = useState(1)
  const [knob, setKnob] = useState<Knob | null>(null) // what the wheel is turning instead of the VFO (KX2 and IC-7300)
  const knobs: Record<Knob, { shows: string; turn: (n: number) => void }> = {
    af: { shows: `AF  ${Math.round((af / 3) * 100)}`, turn: n => setAf(v => Math.min(3, Math.max(0, v + n * 0.06))) },
    fil: { shows: `BW ${(width / 1000).toFixed(2)}`, turn: n => setWidth(w => nudge(FILTERS, w, n)) },
    pwr: { shows: `PWR ${cfg.watts}`, turn: n => setCfg(c => ({ ...c, watts: nudge(POWERS, c.watts, n) })) },
    kyr: { shows: `WPM ${wpm}`, turn: turnWpm },
    pitch: { shows: `PIT ${pitch}`, turn: turnPitch },
  }
  const turn = knob && knobs[knob].turn
  /** For a key's menu: while it's open, the wheel turns that setting. */
  const hold = (k: Knob) => (open: boolean) => setKnob(now => (open ? (rigName === 'KX2' || rigName === 'IC-7300' ? k : null) : now === k ? null : now))
  const qsk = cfg.qskMs ? `QSK ${cfg.qskMs} ms` : 'Full QSK'
  const hang = cfg.qskMs / 1000
  const [solar, setSolar] = useState(DEFAULT_SOLAR)
  const [utc, setUtc] = useState(() => new Date())
  const cwt = cwtRange(plan, utc)
  const inCwt = !!cwt && vfo >= cwt[0] && vfo <= cwt[1]
  const [tx, setTx] = useState('')
  const [rxText, setRxText] = useState('')
  const [copied, setCopied] = useState(false)
  const [log, setLog] = useState<LogEntry[]>(() =>
    // a QSO still open when the page closed can never finish now
    JSON.parse(localStorage.getItem('qsolog') ?? '[]', (k, v) => (k === 'status' && v === 'open' ? 'abandoned' : v))
      // entries from before myCall was saved: keep the call they're judged by today
      .map((e: object) => ({ myCall: cfg.call, ...e })),
  )
  const blank: LogFields = { call: '', sent: '', rcvd: '', name: '', qth: '', park: '' }
  const [spots, setSpots] = useState<{ call: string; freq: number; park: string }[]>([])
  const [entry, setEntry] = useState(blank)
  const qsos = useRef<Qso[]>([]) // what really happened, kept from you until you log it
  const me = gridToLatLon(cfg.grid) ?? gridToLatLon(FALLBACK_GRID)!
  const [friends] = useState<Friend[]>(() => JSON.parse(localStorage.getItem('friends') ?? '[]')) // ops who logged you; the band adds to it
  const world = useRef<World>({ me, watts: cfg.watts, solar, friends })
  const band = useRef<Band>(null)
  const tuner = useRef<HTMLDivElement>(null)
  const gridInput = useRef<HTMLInputElement>(null)
  const [locating, setLocating] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const scope = useRef<HTMLCanvasElement>(null)
  const meterBar = useRef<HTMLDivElement>(null)
  const meterText = useRef<HTMLSpanElement>(null)
  // what the scope shows: the whole band, or on the IC-7300 a span around the VFO
  const centred = rigName === 'IC-7300' && !cfg.fixed
  const view = centred ? { lo: vfo - cfg.span, span: 2 * cfg.span } : { lo: plan.lo, span: plan.hi - plan.lo }
  const [frozen, setFrozen] = useState(false) // the IC-7300's HOLD
  const live = useRef({ step, plan, rit, decoder: cfg.decoder, inCwt, rig, turn, view, frozen: false })
  const vfoMemory = useRef<Record<string, number>>({})

  useEffect(() => {
    live.current = { step, plan, rit, decoder: cfg.decoder, inCwt, rig, turn, view, frozen: frozen && rigName === 'IC-7300' }
    world.current.watts = cfg.watts
    world.current.solar = solar
    localStorage.setItem('radio', JSON.stringify({ ...cfg, width, step }))
  })
  useEffect(() => localStorage.setItem('qsolog', JSON.stringify(log)), [log])
  useEffect(() => {
    fetchSolar().then(setSolar)
    const id = setInterval(() => setUtc(new Date()), 30_000)
    const spotTimer = setInterval(() => setSpots(band.current?.spots() ?? []), 3000)
    return () => {
      clearInterval(id)
      clearInterval(spotTimer)
    }
  }, [])

  // audio engine + waterfall + S-meter, restarted when you change band or QTH
  useEffect(() => {
    world.current.me = me
    const b = startBand(
      plan,
      world.current,
      { vfo, rit: rit ?? 0, width, pitch, af, hang },
      q => {
        if (q.status === 'logged') localStorage.setItem('friends', JSON.stringify(friends))
        if (!qsos.current.includes(q)) qsos.current.push(q)
        setLog(l => [...l]) // a QSO you already logged may have changed: recheck it
      },
      c => live.current.decoder && setRxText(t => (t + c).replace(/ +/g, ' ').slice(-80)),
    )
    band.current = b
    const g = canvas.current!.getContext('2d')!
    const row = g.createImageData(WF_W, 1)
    const pow = new Float64Array(WF_W)
    const sg = scope.current!.getContext('2d')!
    const css = getComputedStyle(scope.current!) // live: follows the rig without restarting the band
    sg.lineWidth = 2
    const trace = new Float64Array(WF_W) // 0..255, smoothed over time
    const peak = new Float64Array(WF_W) // its recent highs, for rigs that show them
    const colours = () => (live.current.rig.css === 'ic7300' ? ICOM_PALETTE : PALETTE)
    const blank = (x: number, w: number) => {
      g.fillStyle = `rgb(${colours()[0]})`
      g.fillRect(x, 0, w, WF_H)
    }
    blank(0, WF_W)
    let drawn = live.current.view
    /** Slide what's drawn so far along with the VFO, or start again when the span changes. */
    const follow = (to: typeof drawn) => {
      const dx = Math.round(((drawn.lo - to.lo) / to.span) * WF_W)
      if (to.span !== drawn.span || Math.abs(dx) >= WF_W) {
        blank(0, WF_W)
        trace.fill(0)
        peak.fill(0)
        drawn = to
      } else if (dx) {
        g.drawImage(g.canvas, dx, 0)
        blank(dx > 0 ? 0 : WF_W + dx, Math.abs(dx))
        for (const a of [trace, peak]) {
          a.copyWithin(Math.max(0, dx), Math.max(0, -dx), WF_W - Math.max(0, dx))
          a.fill(0, dx > 0 ? 0 : WF_W + dx, dx > 0 ? dx : WF_W)
        }
        drawn = { lo: drawn.lo - (dx * to.span) / WF_W, span: to.span } // whole pixels only: the rest waits for the next move
      }
    }
    const outline = (a: Float64Array) => {
      sg.beginPath()
      for (let x = 0; x < WF_W; x++) sg.lineTo(x * 2 + 1, (1 - a[x] / 255) * (SCOPE_H - 2) + 1)
    }
    const fillUnder = (colour: string) => {
      sg.lineTo(WF_W * 2, SCOPE_H)
      sg.lineTo(0, SCOPE_H)
      sg.fillStyle = colour
      sg.fill()
    }
    let raf = 0
    let lastRow = now()
    let shown = -130
    let po = 0 // power needle, 0..1
    let lastFrame = performance.now()
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop)
      const dt = (ms - lastFrame) / 1000
      lastFrame = ms
      // S-meter ballistics: instant attack, ~25 dB/s decay
      shown = Math.max(b.level(), shown - 25 * dt)
      // while you send, the same bar reads power out, and sags between key-downs
      const watts = b.txWatts()
      const sending = watts !== undefined
      po = Math.max(watts ? live.current.rig.poPos(watts) : 0, po - 1.2 * dt)
      meterBar.current!.classList.toggle('po', sending)
      meterBar.current!.style.setProperty('--level', `${sending ? po : live.current.rig.sPos(shown)}`)
      if (meterText.current) meterText.current.textContent = sending ? `${world.current.watts} W` : sUnits(shown)

      const t = now()
      if (t - lastRow < ROW_SEC) return
      if (live.current.frozen) {
        lastRow = t
        return
      }
      follow(live.current.view)
      const rowColours = colours()
      // same noise and signal levels the receiver hears: noise power per pixel fluctuates exponentially
      const binDbm = b.noiseDbmHz() + 10 * Math.log10(drawn.span / WF_W)
      for (let x = 0; x < WF_W; x++) pow[x] = -Math.log(1 - Math.random())
      b.paint(pow, lastRow, t, binDbm, drawn)
      for (let x = 0; x < WF_W; x++) {
        const v = Math.min(255, Math.max(0, Math.round(((10 * Math.log10(pow[x]) + 6) / 45) * 255)))
        row.data.set(rowColours[v], x * 4)
        row.data[x * 4 + 3] = 255
        trace[x] += (v - trace[x]) * (v > trace[x] ? 0.4 : 0.12) // quick up, slow down, so keying doesn't flicker
        peak[x] = Math.max(trace[x], peak[x] - 0.25)
      }
      sg.clearRect(0, 0, WF_W * 2, SCOPE_H)
      const peaks = css.getPropertyValue('--peaks')
      if (peaks) {
        outline(peak)
        fillUnder(peaks)
      }
      outline(trace)
      sg.strokeStyle = css.color
      sg.stroke()
      fillUnder(css.getPropertyValue('--fill'))
      g.drawImage(g.canvas, 0, 1)
      g.putImageData(row, 0, 0)
      lastRow = t
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      b.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only band/QTH restart the engine; the effect below pushes the rest
  }, [plan.name, me.lat, me.lon])

  useEffect(() => {
    band.current?.set({ vfo, rit: rit ?? 0, width, pitch, af, hang })
  }, [vfo, rit, width, pitch, af, hang])

  // your transmissions: mute the receiver while keyed, and hand each finished over to the band
  useEffect(() => {
    const onTx = (e: Event) => {
      const [t0, t1] = (e as CustomEvent<[number, number]>).detail
      band.current?.txKey(t0, t1)
    }
    keyerBus.addEventListener('tx', onTx)
    const untrack = trackOvers(setTx, over => band.current?.userOver(over), () => live.current.inCwt)
    return () => {
      keyerBus.removeEventListener('tx', onTx)
      untrack()
    }
  }, [])

  // the knob goes back to the VFO once you leave it alone, unless its menu is still open
  useEffect(() => {
    if (!knob) return
    const id = setTimeout(() => document.querySelector('.screen .menu:popover-open') || setKnob(null), 3000)
    return () => clearTimeout(id)
  }, [knob, af, width, cfg.watts, wpm, pitch])

  // tuning: mouse wheel / trackpad over the radio, and ←/→. With RIT on they move the RIT, in steps of 10 Hz at most.
  useEffect(() => {
    let acc = 0
    const tune = (clicks: number) => {
      const { step, plan, rit, turn } = live.current
      if (turn) turn(clicks)
      else if (rit === null) setVfo(f => clampVfo(plan, f + clicks * step))
      else setRit(r => clampRit((r ?? 0) + clicks * 10))
    }
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('[popover]')) return
      e.preventDefault()
      acc += e.deltaY
      const n = Math.trunc(acc / 40)
      acc -= n * 40
      if (n) tune(-n)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!dir) return
      e.preventDefault()
      tune(dir * (e.shiftKey ? 10 : 1))
    }
    const el = tuner.current!
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  /** Go somewhere else: the RIT offset was for whoever you were listening to. */
  function goTo(f: number) {
    setVfo(f)
    setRit(null)
  }

  function switchBand(p: BandPlan) {
    vfoMemory.current[plan.name] = vfo
    setCfg({ ...cfg, band: p.name })
    goTo(vfoMemory.current[p.name] ?? clampVfo(p, p.lo + (p.hi - p.lo) * 0.3))
  }

  function logIt() {
    const e = Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, v.trim().toUpperCase()])) as LogFields
    if (!e.call) return
    const { q, check } = checkQso(e, qsos.current, cfg.call)
    const iso = new Date().toISOString()
    setLog(l => [{ ...e, utc: iso.slice(11, 16), date: iso.slice(0, 10), band: plan.name, freq: vfo, truth: q, check, myPark: cfg.park || undefined, myCall: cfg.call }, ...l])
    setEntry(blank)
  }
  // POTA: 10 valid QSOs from the park in one UTC day; the same call twice on one band is a dupe
  const today = utc.toISOString().slice(0, 10)
  const activation = useMemo(() => {
    const n = new Set(log.filter(e => e.date === today && e.myPark === cfg.park && checkOf(e)?.valid).map(e => `${e.call}/${e.band}`)).size
    return n >= 10 ? `${cfg.park} activated: ${n} QSOs today` : `${cfg.park}: ${n}/10 QSOs today`
  }, [log, cfg.park, today])

  const pct = (f: number) => `${((f - view.lo) / view.span) * 100}%`
  const tickStep = centred ? cfg.span / 5 : view.span > 40_000 ? 10_000 : 5_000
  const ticks: [f: number, label: string][] = centred
    ? [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(k => [vfo + k * tickStep, `${k > 0 ? '+' : ''}${(k * tickStep) / 1000}`])
    : Array.from({ length: Math.floor(view.span / tickStep) + 1 }, (_, i) => plan.lo + i * tickStep).map(f => [f, fmt(f).slice(0, -3)])
  // where the passband sits on the band, relative to the VFO
  const passLo = vfo + (rit ?? 0) + passCenter(pitch, width) - width / 2 - pitch

  const freq = (
    <span className="freq" role="group" aria-label={`${fmt(vfo)} MHz`}>
      {[...fmt(vfo)].map((c, i, all) => {
        const hz = STEP_AT[all.length - i]
        if (!hz && rigName === 'IC-7300' && i < all.indexOf('.'))
          return (
            <button key={i} popoverTarget="band-menu" aria-label="Choose band" title="Choose band">
              {c}
            </button>
          )
        if (!hz) return <Fragment key={i}>{c}</Fragment>
        const name = `Tune in ${hz < 1000 ? `${hz} Hz` : `${hz / 1000} kHz`} steps`
        return (
          <button key={hz} className={hz === step ? 'active' : ''} aria-pressed={hz === step} aria-label={name} title={name} onClick={() => setStep(hz)}>
            {c}
          </button>
        )
      })}
    </span>
  )
  const rx = cfg.decoder && (
    <div className="tx rx">
      {rig.scope && 'RX '}
      <span><span>{rxText ? <Prosigns text={rxText} /> : '…'}</span></span>
    </div>
  )
  const Face = { 'IC-7100': Ic7100, 'FT-891': Ft891, KX2: Kx2, 'IC-7300': Ic7300 }[rigName] // the others share the plain layout below

  return (
    // a mouse click (detail > 0) lets go of the button, or its focus ring shows up once you tune with the arrows
    <section className="radio" onClick={e => { if (e.detail) (e.target as Element).closest('button')?.blur() }}>
      <div className="station-cfg">
        <label title="Checks your log: a QSO where they copied your call wrong isn't valid">
          My call
          <input value={cfg.call} placeholder="VK4ABC" size={8} onChange={e => setCfg({ ...cfg, call: e.target.value.trim().toUpperCase() })} />
        </label>
        <label>
          My grid
          <input
            ref={gridInput}
            defaultValue={cfg.grid}
            placeholder={FALLBACK_GRID}
            size={7}
            className={gridToLatLon(cfg.grid) ? '' : 'invalid'}
            onChange={e => {
              const g = e.target.value.trim()
              if (gridToLatLon(g)) setCfg({ ...cfg, grid: g.toUpperCase() })
            }}
          />
        </label>
        <button
          title="Set your grid from this computer's location (stays in this browser)"
          onClick={() => {
            setLocating('locating…')
            navigator.geolocation.getCurrentPosition(
              p => {
                const grid = latLonToGrid({ lat: p.coords.latitude, lon: p.coords.longitude })
                gridInput.current!.value = grid
                setCfg(c => ({ ...c, grid }))
                setLocating('')
              },
              e => setLocating(e.message || 'location unavailable'),
            )
          }}
        >
          Locate
        </button>
        {locating && <span className="hint">{locating}</span>}
        <Menu label={cfg.park ? activation : 'Park & spots'} value="POTA">
          <label title="Fill in while you activate a park; leave empty otherwise">
            My park
            <input value={cfg.park} placeholder="AU-1234" size={8} onChange={e => setCfg({ ...cfg, park: e.target.value.trim().toUpperCase() })} />
          </label>
          <div className="spots">
            {spots.length ? 'Spots: click to tune' : `No spots on ${plan.name} right now`}
            {spots.map(s => (
              <button
                key={s.call}
                className={s.freq === vfo ? 'active' : ''}
                onClick={e => {
                  e.currentTarget.closest<HTMLElement>('[popover]')!.hidePopover()
                  goTo(s.freq)
                }}
              >
                {s.call} {(s.freq / 1000).toFixed(1)} {s.park}
              </button>
            ))}
          </div>
        </Menu>
        <PickMenu label="Rig style" value={rigName} options={Object.keys(RIGS)} onPick={rig => setCfg({ ...cfg, rig })}>
          <p>Only Standard and IC-7300 have a waterfall. On the others you find stations by ear.</p>
        </PickMenu>
        <span className="solar">
          SFI {solar.sfi} · K {solar.k} ({solar.source}) · {utc.toISOString().slice(11, 16)} UTC
          {cwt && ` · CWT on now, ${cwt.map(f => (f / 1000).toFixed(0)).join('–')} kHz`}
          {!gridToLatLon(cfg.grid) && ` · set your grid (using ${FALLBACK_GRID})`}
        </span>
      </div>

      <div className={`screen ${rig.css}`} ref={tuner}>
        <div className="softkeys">
          <PickMenu id="band-menu" label={rig.band} value={plan.name} options={BANDS.map(b => b.name)} onPick={n => switchBand(BANDS.find(b => b.name === n)!)} />
          <PickMenu label={rig.filter} value={width} options={FILTERS} unit=" Hz" onPick={setWidth} onToggle={hold('fil')} />
          <PickMenu label={rig.power} value={cfg.watts} options={POWERS} unit=" W" onPick={watts => setCfg({ ...cfg, watts })} onToggle={hold('pwr')} />
          <Menu label={`${keyer} · ${qsk}`} value={`${wpm} WPM · ${pitch} Hz`} onToggle={hold('kyr')}>
            <div className="settings">
              {children}
              <label>
                {qsk}
                {/* 1 s at most: the quickest reply comes 1.9 s after you stop */}
                <input type="range" min={0} max={1000} step={50} value={cfg.qskMs} aria-label="QSK delay, ms" onChange={e => setCfg({ ...cfg, qskMs: +e.target.value })} />
              </label>
            </div>
            <button className={cfg.decoder ? 'active' : ''} onClick={() => setCfg({ ...cfg, decoder: !cfg.decoder })}>
              RX decoder {cfg.decoder ? 'on' : 'off'}
            </button>
          </Menu>
          <Menu label={rig.af} value={`${Math.round((af / 3) * 100)}%`} onToggle={hold('af')}>
            <input type="range" min={0} max={3} step={0.05} value={af} aria-label="AF gain" onChange={e => setAf(+e.target.value)} />
          </Menu>
          <button
            className="softkey"
            title={`Zero-beat the strongest signal inside your filter, or within 150 Hz. With ${rig.rit} on, your transmit frequency stays put`}
            onClick={() => {
              const f = band.current?.autoTune()
              if (f === undefined) return
              if (rit === null) setVfo(f)
              else setRit(clampRit(f - vfo))
            }}
          >
            <small>{rig.tune[0]}</small>
            {rig.tune[1]}
          </button>
          <button
            className={`softkey ${rit === null ? '' : 'on'}`}
            aria-pressed={rit !== null}
            title="Listen off your transmit frequency. While it's on, tuning moves only the receiver"
            onClick={() => setRit(rit === null ? 0 : null)}
          >
            <small>{rig.rit}</small>
            {rit === null ? 'Off' : signed(rit)}
          </button>
          <Menu label="Help" value="?">
            <h2>Tuning</h2>
            <p>Tune with the scroll wheel or ←/→ (Shift = ×10). Click a digit to choose the step, or the dot before the last two for 500 Hz; it stays marked.</p>
            <p>
              {rig.scope ? 'Click the waterfall to jump to a signal' : 'This rig has no waterfall: tune slowly until you hear someone'}, then {rig.tune.join(' ')} to land on it. It
              reaches as far as your filter, and at least 150 Hz either side: {rig.scope ? 'click' : 'tune'} closer or widen the filter if nothing happens.
            </p>
            <p>Someone answers off your frequency? Turn {rig.rit} on and tune to them: only your receiver moves. Press it again to clear it.</p>
            {rigName === 'KX2' && (
              <p>
                The wheel also turns AF, FIL, PWR and the keyer speed while their menu is open. Or click the filter graph, the RF scale or CW on the display, then turn: it goes back to tuning
                after 3 seconds. Click the lower line to show decoded text.
              </p>
            )}
            {rigName === 'IC-7300' && (
              <p>
                The display is a touch screen. The MHz digits choose the band and FIL2 the filter; the grey arrow opens the MULTI menu with power, speed and pitch. Turn the
                wheel to change what you picked: it goes back to tuning after 3 seconds. SPAN zooms the scope, HOLD freezes it, CENT/FIX centres it on you or shows the whole band, and EXPD/SET
                swaps the big digits for a bigger scope.
              </p>
            )}
            <h2>Your key</h2>
            <p>
              Plug your paddle or straight key into a VBand-style USB adapter. It works like a keyboard: Left Ctrl is dit, Right Ctrl is dah, and a straight key can use either. No
              adapter? Use the [ and ] keys. Keep this page in focus, or your keying won't reach it.
            </p>
            <p>You transmit on the VFO frequency. End your over with K, KN, SK or ?, or pause {OVER_END_MS / 1000}s.</p>
            <p>The QSK delay is how long the receiver stays quiet after you stop keying. If the band pops in between your words, raise it. At 0 (full QSK) you hear the band between your dits and dahs.</p>
            <h2>The band</h2>
            <p>
              Every station is simulated, and nothing you send goes on the air. What you hear, and who hears you, depends on your grid square, your power, the time of day and
              today's solar conditions from NOAA (SFI and K). So set your grid: {FALLBACK_GRID} is used until you do. If a band is quiet, try another one or come back later.
            </p>
            <p>
              Missed something? Ask for just that: NAME?, QTH?, RST?, RIG?, ANT?, PWR?, WX? or CALL?. AGN? or PSE RPT repeats the whole over. Most ops come down to your speed; QRS slows them
              further. When you're weak they miss things too, so send your report and name twice. They can ask you to slow down (PSE QRS) or repeat your call (VK4?) too.
            </p>
            <h2>CWT</h2>
            <p>
              The weekly CWops tests run for an hour from 1300 and 1900 UTC on Wednesday, and 0300 and 0700 UTC on Thursday, 28 to 45 kHz up from the band edge on 160, 80, 40, 20, 15
              and 10 m. Answer a CQ CWT with just your call, or call CQ CWT yourself. You swap names and CWops numbers (JONO 1234); not a member, send your state, province or country
              prefix instead. Log the numbers under Sent and Rcvd. No K needed there: a short pause hands over.
            </p>
            <h2>Something odd?</h2>
            <p>
              The session log shows what you keyed, how it was read, and why nearby stations did or didn't answer. Copy it to work out what happened, or paste it into a bug
              report on GitHub. It isn't your QSO log, and it starts fresh when you reload the page.
            </p>
            <button
              onClick={() =>
                navigator.clipboard.writeText(traceText()).then(() => {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                })
              }
            >
              {copied ? 'Copied' : 'Copy session log'}
            </button>
          </Menu>
        </div>
        <div className="lcd">
          {Face ? (
            <Face
              freq={freq}
              rx={rx}
              bar={meterBar}
              width={width}
              rit={rit}
              utc={utc}
              fullQsk={!cfg.qskMs}
              knob={knob}
              shows={knob && knobs[knob].shows}
              wheel={rit === null ? (step === 1000 ? 'kHz' : `${step}Hz`) : 'RIT'}
              watts={cfg.watts}
              wpm={wpm}
              pitch={pitch}
              expanded={cfg.expanded}
              onKnob={k => setKnob(now => (now === k ? null : k))}
              onText={() => setCfg({ ...cfg, decoder: !cfg.decoder })}
            />
          ) : (
            <div className="face">
              <div className="display">
                {freq}
                <span className="unit">MHz</span>
              </div>
              <div className="smeter" aria-label="S-meter, power while you send">
                <div className="scale">
                  {(
                    [['1', -121], ['3', -109], ['5', -97], ['7', -85], ['9', -73], ['+20', -53], ['+40', -33]] as const
                  ).map(([l, dbm]) => (
                    <span key={l} style={{ left: `${rig.sPos(dbm) * 100}%` }}>
                      {l}
                    </span>
                  ))}
                </div>
                <div className="meter-track">
                  <div className="bar" ref={meterBar} />
                </div>
                <div className="scale">
                  <span>Po</span>
                  {[1, 5, 20, 100, 500].map(w => (
                    <span key={w} style={{ left: `${rig.poPos(w) * 100}%` }}>
                      {w}
                    </span>
                  ))}
                </div>
                <span className="reading" ref={meterText} />
              </div>
            </div>
          )}

          {rigName === 'IC-7300' && <ScopeBar fixed={cfg.fixed} frozen={frozen} grid={tickStep} />}
          <div
            className="waterfall"
            hidden={!rig.scope}
            onClick={e => {
              const r = e.currentTarget.getBoundingClientRect()
              goTo(clampVfo(plan, view.lo + ((e.clientX - r.left) / r.width) * view.span))
            }}
          >
            <canvas ref={scope} className="scope" width={WF_W * 2} height={SCOPE_H} />
            <canvas ref={canvas} width={WF_W} height={WF_H} />
            <div className={`pass ${rit === null ? '' : 'rit'}`} style={{ left: pct(passLo), width: `${(width / view.span) * 100}%` }} />
            {rigName === 'IC-7300' && (
              <>
                {ticks.map(([f]) => (
                  <i key={f} style={{ left: pct(f) }} />
                ))}
                <span className="edge">{centred ? `-${cfg.span / 1000}k` : fmt(plan.lo).slice(0, -3)}</span>
                <span className="edge right">{centred ? `+${cfg.span / 1000}k` : fmt(plan.hi).slice(0, -3)}</span>
              </>
            )}
            <div className="vfo" style={{ left: pct(vfo) }} />
          </div>
          <div className={`ticks ${centred ? 'centred' : ''}`} hidden={!rig.scope}>
            {ticks.map(([f, label]) => (
              <span key={f} style={{ left: pct(f) }}>
                {label}
              </span>
            ))}
          </div>
          {(!Face || rig.scope) && rx}
          {rigName === 'IC-7300' && (
            <ScopeKeys
              fixed={cfg.fixed}
              frozen={frozen}
              onSpan={() => setCfg({ ...cfg, span: SPANS[(SPANS.indexOf(cfg.span) + 1) % SPANS.length] })}
              onHold={() => setFrozen(!frozen)}
              onFixed={() => setCfg({ ...cfg, fixed: !cfg.fixed })}
              onExpand={() => setCfg({ ...cfg, expanded: !cfg.expanded })}
            />
          )}
        </div>
        <div className="tx">
          TX <span><span>{tx ? <Prosigns text={tx} /> : '…'}</span></span>
        </div>
      </div>

      <form
        className="logform"
        onSubmit={e => {
          e.preventDefault()
          logIt()
        }}
      >
        {(['call', 'sent', 'rcvd', 'name', 'qth', 'park'] as const).map(k => (
          <label key={k}>
            {{ call: 'Call', sent: 'Sent', rcvd: 'Rcvd', name: 'Name', qth: 'QTH', park: 'Park' }[k]}
            <input
              value={entry[k] ?? ''}
              size={k === 'call' || k === 'qth' || k === 'park' ? 9 : k === 'name' ? 7 : 4}
              placeholder={k === 'sent' || k === 'rcvd' ? (inCwt ? 'NR' : '599') : ''}
              onChange={e => setEntry({ ...entry, [k]: e.target.value })}
            />
          </label>
        ))}
        <button type="submit" disabled={!entry.call.trim()}>
          Log
        </button>
      </form>

      {log.length > 0 && <LogTable log={log} setLog={setLog} />}
    </section>
  )
}
