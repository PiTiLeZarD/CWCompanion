import { useEffect, useRef, useState } from 'react'
import Prosigns from './Prosigns.tsx'
import { rate, runScale, SCALES, type Run, type Scale } from './scales.ts'

const SHOWN = 50 // runs in the history
const loadRuns = (): Run[] => JSON.parse(localStorage.getItem('scaleruns') ?? '[]')

/** CW Academy scales: the whole sheet is on screen and you key your way through it, redoing any group you get wrong. */
export default function ScaleDrill({ typed, setTyped }: { typed: string; setTyped: (t: string) => void }) {
  const [scale, setScale] = useState<Scale>('Warm up')
  const lines = SCALES[scale].split('\n').map(l => l.split(' '))
  const groups = lines.flat()
  const { at, n, bad, redo } = runScale(groups, typed)
  const done = at === groups.length
  const redos = Object.values(redo).reduce((a, b) => a + b, 0)
  const [runs, setRuns] = useState(loadRuns)
  const startedAt = useRef(0)

  useEffect(() => {
    if (!typed) startedAt.current = 0
    else if (!startedAt.current) startedAt.current = performance.now()
  }, [typed])

  useEffect(() => {
    if (!done) return
    const run = { scale, at: Date.now(), secs: (performance.now() - startedAt.current) / 1000, redos }
    const all = [...loadRuns(), run] // read again: another tab may have added some
    localStorage.setItem('scaleruns', JSON.stringify(all))
    setRuns(all)
  }, [done, scale, redos])

  return (
    <section>
      <p className="hint">
        Key every group without a mistake. If you slip, the group turns red: pause, then send it again from its start. Each yellow square is one redo. Score = 10 × WPM × accuracy, so 20 WPM without a slip is 200. Scales by Bob Carter WR7Q,{' '}
        <a href="https://cwops.org/cw-academy/" target="_blank" rel="noreferrer">CW Academy</a>.
      </p>
      <div className="row">
        {(Object.keys(SCALES) as Scale[]).map(k => (
          <button key={k} className={k === scale ? 'active' : ''} aria-pressed={k === scale} onClick={() => { setScale(k); setTyped('') }}>
            {k}
          </button>
        ))}
        <button onClick={() => setTyped('')}>Restart</button>
      </div>
      <div className="sheet">
        {lines.map((line, l) => {
          const first = lines.slice(0, l).flat().length
          return (
            <p key={l}>
              {line.map((g, k) => {
                const i = first + k
                return (
                  <span key={k} className={i < at ? 'ok' : i === at && bad ? 'bad' : ''} aria-current={i === at ? 'step' : undefined}>
                    {[...g].map((c, j) => (
                      <span key={j} className={i === at && j < n ? 'ok' : ''}>
                        <Prosigns text={c} />
                      </span>
                    ))}
                    {redo[i] && (
                      <span className="redos" role="img" aria-label={`redone ×${redo[i]}`} title={`Redone ×${redo[i]}`}>
                        {Array.from({ length: redo[i] }, (_, r) => <i key={r} />)}
                      </span>
                    )}
                  </span>
                )
              })}
            </p>
          )
        })}
      </div>
      <div className="live">
        <div>
          <b>{done ? 'Done' : `${at}/${groups.length}`}</b> {done ? `${groups.length} groups` : 'groups'}
        </div>
      </div>
      <History runs={runs.filter(r => r.scale === scale)} />
    </section>
  )
}

const pct = (x: number) => `${Math.round(x * 100)}%`

/** How your runs of one scale went: the last one against your best, a column per run, and the same runs as a table. */
function History({ runs }: { runs: Run[] }) {
  if (!runs.length) return <p className="hint">Finish this scale to get a score and start its history.</p>
  const rated = runs.map(r => ({ ...r, ...rate(r) }))
  const last = rated[rated.length - 1]
  const before = Math.max(0, ...rated.slice(0, -1).map(r => r.score))
  const best = Math.max(before, last.score)
  const shown = rated.slice(-SHOWN)
  return (
    <div className="history">
      <div className="live">
        <div>
          <b>{last.score}</b> last run{before > 0 && last.score > before && ' · new best!'}
        </div>
        <div>
          <b>{best}</b> best
        </div>
        <div>
          {last.wpm.toFixed(1)} WPM · {pct(last.accuracy)} accuracy · {last.redos} redone
        </div>
      </div>
      <div className="columns" aria-hidden>
        {shown.map(r => (
          <span key={r.at} title={`${new Date(r.at).toLocaleString()}: ${r.score} (${r.wpm.toFixed(1)} WPM, ${pct(r.accuracy)})`}>
            <i style={{ height: `${(r.score / best) * 100}%` }} />
          </span>
        ))}
      </div>
      <p className="hint">Score per run, oldest to newest{runs.length > SHOWN && ` (last ${SHOWN} of ${runs.length})`}.</p>
      <details>
        <summary>Scores as a table</summary>
        <table>
          <thead>
            <tr><th>When</th><th>Score</th><th>WPM</th><th>Accuracy</th><th>Redone</th></tr>
          </thead>
          <tbody>
            {shown.toReversed().map(r => (
              <tr key={r.at}>
                <td>{new Date(r.at).toLocaleString()}</td><td>{r.score}</td><td>{r.wpm.toFixed(1)}</td><td>{pct(r.accuracy)}</td><td>{r.redos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
