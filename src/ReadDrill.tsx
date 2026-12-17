import { useEffect, useMemo, useRef, useState } from 'react'
import { randomText } from './morse.ts'
import { recentAccuracy, score } from './score.ts'

const RUNNING = 50 // characters in the running accuracy
const pct = (x: number) => `${Math.round(x * 100)}%`

/**
 * Endless ticker: text enters from the right at your WPM, letters turn green/red as you type or key them,
 * and the stats update live.
 */
export default function ReadDrill({ wpm, typed, setTyped }: { wpm: number; typed: string; setTyped: (t: string) => void }) {
  const [target, setTarget] = useState('')
  const [session, setSession] = useState(0) // bumps on (re)start
  const [running, setRunning] = useState(false)
  const [final, setFinal] = useState<string | null>(null) // what you'd typed when you stopped
  const text = useRef('')
  const [elapsed, setElapsed] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!running) return
    const W = track.current!.clientWidth
    const cw = probe.current!.getBoundingClientRect().width / 10 // monospace: every char is this wide
    const cps = (wpm * 5) / 60
    strip.current!.style.transform = `translateX(${W}px)`
    const t0 = performance.now()
    let raf = 0
    let lastSec = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const t = (performance.now() - t0) / 1000
      const x = W - t * cps * cw // where the first character is now
      strip.current!.style.transform = `translateX(${x}px)`
      if (text.current.length * cw + x < W + 20 * cw) setTarget((text.current += ' ' + randomText(5))) // keep words coming
      if (t - lastSec >= 0.5) setElapsed((lastSec = t))
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running, session, wpm])

  // shortcut: re-aligns the whole session on every keystroke; fine for ~20 min, window it if sessions get longer
  const answer = final ?? typed
  const r = useMemo(() => score(target, answer, true), [target, answer])
  const status = useMemo(() => {
    const st: string[] = []
    for (const o of r.ops) if (o.t) st.push(o.t === o.y ? 'ok' : 'bad')
    return st
  }, [r])

  function start() {
    setTarget((text.current = randomText(6)))
    setTyped('')
    setFinal(null)
    setElapsed(0)
    setSession(n => n + 1)
    setRunning(true)
    setTimeout(() => input.current?.focus())
  }

  function stop() {
    setFinal(typed)
    setRunning(false)
  }

  return (
    <section>
      <p className="hint">Type (or key) the text as it scrolls past. It keeps coming until you stop (Enter).</p>
      <div className="track" ref={track}>
        <span className="probe" ref={probe} aria-hidden>
          0000000000
        </span>
        <div className="strip" ref={strip}>
          {[...target].map((c, i) => (
            <span key={i} className={status[i]}>
              {c}
            </span>
          ))}
        </div>
      </div>
      <textarea
        ref={input}
        rows={2}
        value={answer}
        disabled={!running}
        placeholder={running ? '' : 'Press Start'}
        onChange={e => setTyped(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            stop()
          }
        }}
      />
      <div className="row">
        <button onClick={start}>{target ? 'Restart' : 'Start'}</button>
        {running && <button onClick={stop}>Stop</button>}
      </div>
      {r.ops.length > 0 && (
        <div className="live">
          <div>
            <b>{pct(r.accuracy)}</b> overall
          </div>
          <div>
            <b>{pct(recentAccuracy(r.ops, RUNNING))}</b> last {RUNNING}
          </div>
          <div>
            <b>{(r.ok / 5 / Math.max(elapsed / 60, 1 / 60)).toFixed(1)}</b> WPM
          </div>
          <div>
            {r.ok}/{r.total} correct · {r.wrong} wrong · {r.missed} missed · {r.extra} extra
          </div>
          {r.worst.length > 0 && <div>Trouble: {r.worst.slice(0, 6).map(([c, n]) => `${c}×${n}`).join('  ')}</div>}
        </div>
      )}
    </section>
  )
}
