import type { CSSProperties, ReactNode, RefObject } from 'react'

export type Knob = 'af' | 'fil' | 'pwr' | 'kyr' | 'pitch'

type Face = {
  freq: ReactNode
  rx: ReactNode // decoded text, when it's on
  bar: RefObject<HTMLDivElement | null>
  width: number
  rit: number | null
  utc: Date
  fullQsk: boolean
  knob: Knob | null // what the wheel is turning instead of the VFO
  shows: string | null // the same, as the KX2 writes it
  wheel: string // what the wheel does otherwise: its tuning step, or RIT
  watts: number
  wpm: number
  pitch: number
  expanded: boolean
  onKnob: (k: Knob) => void
  onText: () => void
}

const METER = 'S-meter, power while you send'
const lastZero = <span aria-hidden>o</span> // the small 1 Hz digit: the VFO moves in tens, so it's always 0. The LCD fonts keep it under "o"

/** The filter's shape: a flat top as wide as the passband, over the carrier. */
const Passband = ({ width }: { width: number }) => {
  const half = 3 + width / 50
  return (
    <svg className="passband" viewBox="0 0 48 16" aria-hidden>
      <path d={`M0 15.5H48M${19 - half} 15L${24 - half} 1.5H${24 + half}L${29 + half} 15M24 11V15`} />
    </svg>
  )
}

export const Ic7100 = ({ freq, rx, bar, width, rit, utc }: Face) => (
  <>
    <div className="line icons">
      <span className="tx-icon">TX</span>
      <span className="box">CW</span>
      <Passband width={width} />
      <span className="box">FIL2</span>
      <span className="end">{utc.toISOString().slice(11, 16)}</span>
    </div>
    <div className="big">
      {freq}
      {lastZero}
    </div>
    <div className="line">
      <span className="agc">AGC-F</span>
      <span className="end">{rit !== null && `RIT${rit < 0 ? '-' : '+'}${(Math.abs(rit) / 1000).toFixed(3)}`}</span>
    </div>
    <div className="line">
      <div className="meter" aria-label={METER}>
        <span>S</span>
        <span>1···3···5···7···9··20··40··60dB</span>
        <div className="dots">
          <div className="bar" ref={bar} />
        </div>
        <span>Po</span>
        <span>0······25······50··········100%</span>
      </div>
      <span className="end">VFOA</span>
    </div>
    <div className="line filter">
      <span>
        <b>BW</b> {width}
        <br />
        <b>SFT</b> 0
      </span>
      <Passband width={width} />
      <span className="end">CW-2</span>
    </div>
    {rx}
  </>
)

export const Ft891 = ({ freq, rx, bar, width, rit }: Face) => (
  <>
    <div className="vfo-a">
      <b>A</b>
      <span>CW</span>
    </div>
    <div className="big">
      {freq}
      {lastZero}
    </div>
    <div className="flags">
      <b>IPO</b>
      <b>NAR</b>
    </div>
    <b className="reads" />
    <div className="meter" aria-label={METER}>
      <span>1__3__5__7__9_20_40_60 dB</span>
      <div className="dots">
        <div className="bar" ref={bar} />
      </div>
    </div>
    <div className="line">
      {rx}
      {rit !== null && (
        <span className="end">
          {!rx && 'CLAR RX  '}
          {rit < 0 ? '' : '+'}
          {rit}Hz
        </span>
      )}
    </div>
    <div className="line keys">
      <span>SHIFT</span>
      <span className={width === 500 ? '' : 'on'}>WIDTH</span>
      <span>ZIN</span>
      <span className={rit === null ? '' : 'on'}>CLAR</span>
    </div>
  </>
)

const BAR = 19.6 // from one bar of the KX2's meter to the next
const ticks = (x: number, n: number, y: number, dir: 1 | -1, long: number[]) =>
  `M${x} ${y}h${(n - 1) * BAR}` + Array.from({ length: n }, (_, i) => `M${x + i * BAR} ${y}v${dir * (long.includes(i) ? 15 : 9)}`).join('')

/** Drawn in the units of the LCD picture in the owner's manual, 1515 x 380. */
export const Kx2 = ({ freq, rx, bar, width, rit, utc, fullQsk, shows, onKnob, onText }: Face) => {
  const half = 34 + width * 0.17 // of the filter's base
  const shape = `M${268 - half} 318L${280 - half} 264H${256 + half}L${268 + half} 318Z`
  return (
    <>
      <svg viewBox="0 0 1515 380" aria-hidden>
        <g className="lines">
          <path d={ticks(67, 21, 121, -1, [0, 2, 4, 6, 8, 12, 16, 20])} />
          <path d={ticks(67, 8, 178, 1, [4, 6])} />
          <path d={ticks(243, 12, 178, 1, [4, 9])} />
          <path d="M562 302V287H640M738 287H806V302" />
          <path d={`M140 321H396${width === 500 ? 'M140 321L114 343M396 321L422 343' : ''}`} />
        </g>
        <path d={shape} />
        <clipPath id="kx2-passband">
          <path d={shape} />
        </clipPath>
        <path className="glass" clipPath="url(#kx2-passband)" d="M163 318L175 264M189 318L201 264M215 318L227 264L241 318L255 264L268 318L281 264L295 318L309 264L321 318M335 264L347 318M361 264L373 318" />
        <path d="M188 325l8 11h-16zM347 325l8 11h-16z" />
        {(
          [
            ['S1', 56, 101], ['3', 106, 101], ['5', 145, 101], ['7', 185, 101], ['9', 224, 101], ['+20', 298, 101], ['40', 381, 101], ['60', 460, 101],
            ['SWR', 71, 221], ['2', 145, 221], ['3', 185, 221], ['RF', 252, 221], ['5', 321, 221], ['10', 421, 221],
            ['VOX', 518, 216], [fullQsk ? 'QSK' : '', 600, 216], ['AGC-F', 535, 251], ['XFIL', 689, 298], ['FL1', 586, 331],
            ['A', 1350, 145], ['TX', 1350, 215], ['B', 1350, 298], ['CW', 1430, 145],
          ] as const
        ).map(([t, x, y]) => (
          <text key={`${x} ${y}`} x={x} y={y}>
            {t}
          </text>
        ))}
        <path d="M1350 165l12 17h-24z" />
        <rect x="1331" y="115" width="38" height="40" rx="9" />
        <rect x="1331" y="268" width="38" height="40" rx="9" />
        {rit !== null && (
          <>
            <text x="955" y="216">RIT</text>
            <rect x="920" y="186" width="70" height="40" rx="9" />
          </>
        )}
      </svg>
      <div className="meter" aria-label={METER}>
        <div className="bar" ref={bar} />
      </div>
      {freq}
      <div className="vfo-b">{shows ?? (rx || (rit === null ? utc.toISOString().slice(11, 16) : `${rit < 0 ? '' : '+'}${rit}`))}</div>
      <button className="touch fil" title="Filter width: click, then turn the wheel" aria-label="Turn filter width" onClick={() => onKnob('fil')} />
      <button className="touch pwr" title="Power: click, then turn the wheel" aria-label="Turn power" onClick={() => onKnob('pwr')} />
      <button className="touch kyr" title="Keyer speed: click, then turn the wheel" aria-label="Turn keyer speed" onClick={() => onKnob('kyr')} />
      <button className="touch text" title="Show decoded text on this line" aria-label="Decoded text" aria-pressed={!!rx} onClick={onText} />
    </>
  )
}

/** The IC-7300's touch screen above its scope: small digits over a tall scope, or (not expanded) the other way round. */
export const Ic7300 = ({ freq, bar, width, rit, utc, fullQsk, knob, wheel, watts, wpm, pitch, expanded, onKnob }: Face) => {
  const multi: [Knob, string, string, number][] = [
    ['pwr', 'RF POWER', `${watts} W`, watts / 100],
    ['kyr', 'KEY SPEED', `${wpm} WPM`, (wpm - 5) / 55],
    ['pitch', 'CW PITCH', `${pitch} Hz`, (pitch - 300) / 600],
  ]
  return (
    <div className={`top ${expanded ? '' : 'normal'}`}>
      <span className="tx-icon">TX</span>
      <span className="touch mode">CW</span>
      <Passband width={width} />
      {knob === 'fil' && <span className="bw">BW {width}</span>}
      <button className="touch fil" title="Filter width: click, then turn the wheel" aria-label="FIL2: turn filter width" onClick={() => onKnob('fil')}>
        FIL2
      </button>
      <span className="clock">{utc.toISOString().slice(11, 16)}</span>
      <button className="wheel" title="What the wheel turns. Click for the MULTI menu" aria-label={`MULTI menu, wheel turns ${wheel}`} onClick={() => onKnob('pwr')}>
        {wheel}
      </button>
      <span className="vfo-name">VFO A</span>
      {rit !== null && <span className="rit-value">{`RIT ${rit < 0 ? '-' : '+'}${(Math.abs(rit) / 1000).toFixed(2)}`}</span>}
      {freq}
      <span className="agc">{fullQsk ? 'F-BKIN' : 'BKIN'} AGC-F</span>
      <div className="meter" aria-label={METER}>
        <span className="name">{expanded ? 'S/Po' : 'S'}</span>
        {(
          [['1', 4], ['3', 16.25], ['5', 28.5], ['7', 40.75], ['9', 53], ['+20', 68.7], ['+40', 84.3], ['+60dB', 100]] as const
        ).map(([l, x]) => (
          <span key={l} className={x > 53 ? 'over' : ''} style={{ left: `${x}%` }}>
            {expanded && !['1', '5', '9'].includes(l) ? '·' : l}
          </span>
        ))}
        <div className="rail">
          <div className="bar" ref={bar} />
        </div>
        {!expanded && (
          <>
            <span className="name po-row">Po</span>
            {(
              [['0', 0], ['25', 26], ['50', 54], ['100%', 98]] as const
            ).map(([l, x]) => (
              <span key={l} className="po-row" style={{ left: `${x}%` }}>
                {l}
              </span>
            ))}
          </>
        )}
      </div>
      {multi.some(([k]) => k === knob) && (
        <div className="multi">
          {multi.map(([k, name, value, level]) => (
            <button key={k} className={k === knob ? 'active' : ''} aria-pressed={k === knob} onClick={() => k !== knob && onKnob(k)}>
              {name}
              <i style={{ '--fill': `${Math.min(1, level) * 100}%` } as CSSProperties} />
              {value}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const ScopeBar = ({ fixed, frozen, grid }: { fixed: boolean; frozen: boolean; grid: number }) => (
  <div className="scope-bar">
    <span className={frozen ? 'held' : ''}>HOLD</span>
    <span className="speed">▸▸▸</span>
    <span className="title">SPECTRUM SCOPE</span>
    <span className="mode-icon">{fixed ? 'FIX' : 'CENTER'}</span>
    <span>Grid</span>
    <span>{grid / 1000}k/10dB</span>
  </div>
)

export const ScopeKeys = ({ fixed, frozen, onSpan, onHold, onFixed, onExpand }: { fixed: boolean; frozen: boolean; onSpan: () => void; onHold: () => void; onFixed: () => void; onExpand: () => void }) => (
  <div className="scope-keys">
    <button onClick={onSpan} disabled={fixed} title={fixed ? 'Only in CENTER mode' : 'How much of the band the scope shows'}>
      SPAN
    </button>
    <button onClick={onHold} aria-pressed={frozen} title="Freeze the scope">
      HOLD
    </button>
    <button onClick={onFixed} title="Centred on your frequency, or the whole band">
      CENT/FIX
    </button>
    <button onClick={onExpand} title="Bigger scope or bigger digits">
      EXPD/SET
    </button>
  </div>
)
