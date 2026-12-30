import type { ReactNode, RefObject } from 'react'

type Face = { freq: ReactNode; rx: ReactNode; bar: RefObject<HTMLDivElement | null>; width: number; rit: number | null; utc: Date }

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
