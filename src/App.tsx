import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { play, setFreq, stopPlayback } from './audio.ts'
import { OVER_END_MS, trackOvers } from './band.ts'
import { startKeyer, type KeyerMode } from './keyer.ts'
import { PickMenu } from './Menu.tsx'
import { randomText } from './morse.ts'
import Prosigns from './Prosigns.tsx'
import Radio from './Radio.tsx'
import ReadDrill from './ReadDrill.tsx'
import ScaleDrill from './ScaleDrill.tsx'
import { score, type Score } from './score.ts'

type Settings = { wpm: number; effWpm: number; freq: number; keyer: KeyerMode }
type Mode = 'Radio' | 'Keyer' | 'Scales' | 'Read & type' | 'Copy by ear'

const DEFAULTS: Settings = { wpm: 20, effWpm: 10, freq: 600, keyer: 'iambicB' }
const MODES: Mode[] = ['Radio', 'Keyer', 'Scales', 'Read & type', 'Copy by ear']
const WORDS_PER_DRILL = 10
const KEYERS: Record<KeyerMode, string> = { iambicB: 'Iambic B', iambicA: 'Iambic A', straight: 'Straight key' }

export default function App() {
  const [s, setS] = useState<Settings>(() => {
    const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('settings') ?? '{}') }
    return saved.keyer === 'iambic' ? { ...saved, keyer: 'iambicB' } : saved // setting saved before modes A/B existed
  })
  const [mode, setMode] = useState<Mode>('Radio')
  const [typed, setTyped] = useState('')
  const [overs, setOvers] = useState<string[]>([]) // what you sent in the Keyer tab, newest first; here so it survives a tab switch
  const sRef = useRef(s)

  useEffect(() => {
    sRef.current = s
    localStorage.setItem('settings', JSON.stringify(s))
    setFreq(s.freq)
  }, [s])

  useEffect(() => startKeyer(() => sRef.current, c => setTyped(t => (c === ' ' && (!t || t.endsWith(' ')) ? t : t + c))), [])

  const num = (k: 'wpm' | 'effWpm' | 'freq', label: string, min: number, max: number) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        defaultValue={s[k]}
        ref={el => {
          if (el && el !== document.activeElement) el.value = `${s[k]}` // the radio's knob can change it too
        }}
        onChange={e => {
          const v = +e.target.value // only commit valid values; WPM 0 would divide by zero
          if (v >= min && v <= max) setS({ ...s, [k]: v })
        }}
      />
    </label>
  )

  const settings = (
    <>
      {num('wpm', 'WPM', 5, 60)}
      {mode !== 'Radio' && num('effWpm', 'Farnsworth WPM', 5, 60)}
      {num('freq', 'Tone Hz', 300, 1200)}
      <label>
        Key
        <select value={s.keyer} onChange={e => setS({ ...s, keyer: e.target.value as KeyerMode })}>
          {Object.entries(KEYERS).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </>
  )

  return (
    <main>
      <header>
        <h1>CW Companion</h1>
        <span className="links">
          <a href="https://github.com/PiTiLeZarD/CWCompanion" target="_blank" rel="noreferrer">GitHub</a>
          <a href="https://ko-fi.com/pitilezard" target="_blank" rel="noreferrer">☕ Buy me a coffee</a>
        </span>
        <nav>
          <PickMenu label="View" value={mode} options={MODES} onPick={m => { stopPlayback(); setTyped(''); setMode(m) }} />
        </nav>
      </header>

      {mode !== 'Radio' && <section className="settings">{settings}</section>}

      {mode === 'Radio' ? (
        <Radio pitch={s.freq} wpm={s.wpm} turnWpm={n => setS(s => ({ ...s, wpm: Math.min(60, Math.max(5, s.wpm + n)) }))} turnPitch={n => setS(s => ({ ...s, freq: Math.min(900, Math.max(300, s.freq + n * 10)) }))} keyer={KEYERS[s.keyer]}>
          {settings}
        </Radio>
      ) : mode === 'Keyer' ? (
        <KeyerPad overs={overs} setOvers={setOvers} />
      ) : mode === 'Scales' ? (
        <ScaleDrill typed={typed} setTyped={setTyped} />
      ) : (
        mode === 'Read & type' ? (
          <ReadDrill wpm={s.wpm} typed={typed} setTyped={setTyped} />
        ) : (
          <CopyDrill s={s} typed={typed} setTyped={setTyped} />
        )
      )}
    </main>
  )
}

/** Free sending: each over folds into the history once you hand over or stop, like on the radio. */
function KeyerPad({ overs, setOvers }: { overs: string[]; setOvers: Dispatch<SetStateAction<string[]>> }) {
  const [over, setOver] = useState('')
  const [session, setSession] = useState(0) // bumps on Clear, to drop the over in progress

  useEffect(
    () =>
      trackOvers(setOver, done => {
        setOvers(o => [done, ...o])
        setOver('')
      }),
    [session, setOvers],
  )

  return (
    <section>
      <p className="hint">
        Send with your paddle (Left Ctrl or [ = dit, Right Ctrl or ] = dah). End with K, KN, SK or ?, or pause {OVER_END_MS / 1000}s, to start a new line.
      </p>
      <div className="decoded">{over ? <Prosigns text={over} /> : '…'}</div>
      <button
        onClick={() => {
          setOver('')
          setOvers([])
          setSession(n => n + 1)
        }}
      >
        Clear
      </button>
      <ul className="overs">
        {overs.map((o, i) => (
          <li key={overs.length - i}>
            <Prosigns text={o} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Copy by ear: random words in Morse, type what you hear, scored at the end. */
function CopyDrill({ s, typed, setTyped }: { s: Settings; typed: string; setTyped: (t: string) => void }) {
  const [target, setTarget] = useState('')
  const [result, setResult] = useState<{ score: Score; secs: number } | null>(null)
  const startedAt = useRef(0)
  const input = useRef<HTMLTextAreaElement>(null)

  function start() {
    const t = randomText(WORDS_PER_DRILL)
    setTarget(t)
    setTyped('')
    setResult(null)
    startedAt.current = performance.now()
    play(t, s.wpm, s.effWpm)
    setTimeout(() => input.current?.focus())
  }

  function check() {
    stopPlayback()
    setResult({ score: score(target, typed), secs: (performance.now() - startedAt.current) / 1000 })
  }

  useEffect(() => stopPlayback, [])

  return (
    <section>
      <p className="hint">Type (or key) what you hear. Enter to check.</p>
      <textarea
        ref={input}
        rows={3}
        value={typed}
        disabled={!target || !!result}
        placeholder={target ? '' : 'Press Start'}
        onChange={e => setTyped(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            check()
          }
        }}
      />
      <div className="row">
        <button onClick={start}>{target ? 'New' : 'Start'}</button>
        {target && <button onClick={() => play(target, s.wpm, s.effWpm)}>Replay</button>}
        {target && !result && <button onClick={check}>Check</button>}
      </div>
      {result && <Results r={result.score} secs={result.secs} />}
    </section>
  )
}

const show = (c: string) => (c === ' ' ? '\u00a0' : c || '·')

function Results({ r, secs }: { r: Score; secs: number }) {
  return (
    <div className="results">
      <div className="stats">
        <b>{Math.round(r.accuracy * 100)}%</b> accuracy · {r.ok}/{r.total} correct · {r.wrong} wrong · {r.missed} missed · {r.extra} extra ·{' '}
        {secs.toFixed(1)}s · {((r.ok / 5) / (secs / 60)).toFixed(1)} WPM
      </div>
      {r.worst.length > 0 && <div>Trouble: {r.worst.slice(0, 6).map(([c, n]) => `${c}×${n}`).join('  ')}</div>}
      <div className="diff">
        {r.ops.map((o, i) => (
          <span key={i} className={o.t === o.y ? 'ok' : 'bad'}>
            <span>{show(o.t)}</span>
            <span>{show(o.y)}</span>
          </span>
        ))}
      </div>
      <p className="hint">Top row: sent. Bottom row: yours.</p>
    </div>
  )
}
