import { useState } from 'react'
import Prosigns from './Prosigns.tsx'
import { runScale, SCALES } from './scales.ts'

type Scale = keyof typeof SCALES

/** CW Academy scales: the whole sheet is on screen and you key your way through it, redoing any group you get wrong. */
export default function ScaleDrill({ typed, setTyped }: { typed: string; setTyped: (t: string) => void }) {
  const [scale, setScale] = useState<Scale>('Warm up')
  const lines = SCALES[scale].split('\n').map(l => l.split(' '))
  const groups = lines.flat()
  const { at, n, bad, redo } = runScale(groups, typed)

  return (
    <section>
      <p className="hint">
        Key every group without a mistake. If you slip, the group turns red: pause, then send it again from its start. Each yellow square is one redo. Scales by Bob Carter WR7Q,{' '}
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
          <b>{at === groups.length ? 'Done' : `${at}/${groups.length}`}</b> {at === groups.length ? `${groups.length} groups` : 'groups'}
        </div>
      </div>
    </section>
  )
}
