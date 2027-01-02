/** Where a value sits on a meter, 0 to 1: straight lines between marks measured off the real scale, in LCD dots. */
const scale = (full: number, ...marks: [value: number, dot: number][]) => (v: number) => {
  const i = Math.max(1, marks.findIndex(([m]) => v <= m)), last = marks[marks.length - 1]
  if (v >= last[0]) return last[1] / full
  const [[v0, d0], [v1, d1]] = [marks[i - 1], marks[i]]
  return Math.max(0, d0 + ((v - v0) / (v1 - v0)) * (d1 - d0)) / full
}
const S = (n: number) => -73 + (n - 9) * 6 // dBm at S1 to S9

/** The value n places further along a list of choices, stopping at its ends. */
export const nudge = <T,>(list: T[], v: T, n: number) => list[Math.min(list.length - 1, Math.max(0, list.indexOf(v) + n))]

/** A rig's names for the same controls, and how its meter moves. How it looks is in index.css, under its class; its own screen, if it has one, in Faces.tsx. */
export type Rig = {
  css: string
  scope: boolean
  band: string
  filter: string
  power: string
  af: string
  tune: [string, string]
  rit: string
  sPos: (dbm: number) => number
  poPos: (watts: number) => number
}

const wide = {
  sPos: (dbm: number) => Math.min(1, Math.max(0, (dbm + 127) / 94)), // S0 .. S9+40
  poPos: (w: number) => Math.log10(w * 10) / Math.log10(5000), // 0.1 .. 500 W, log so QRP still moves the needle
}

export const RIGS: Record<string, Rig> = {
  Standard: { css: '', scope: true, band: 'CW band', filter: 'Filter', power: 'Power', af: 'AF', tune: ['Auto', 'Tune'], rit: 'RIT', ...wide },
  'IC-7300': {
    css: 'ic7300', scope: true, band: 'BAND', filter: 'FILTER', power: 'RF POWER', af: 'AF', tune: ['AUTO', 'TUNE'], rit: 'RIT',
    sPos: scale(100, [S(0), 0], [S(1), 4], [S(9), 53], [S(9) + 60, 100]),
    poPos: scale(100, [0, 0], [25, 26], [50, 54], [100, 98]),
  },
  'IC-7100': {
    css: 'mono ic7100', scope: false, band: 'BAND', filter: 'FILTER', power: 'RF PWR', af: 'AF', tune: ['AUTO', 'TUNE'], rit: 'RIT',
    sPos: scale(120, [S(0), 0], [S(1), 3], [S(9), 63], [S(9) + 20, 78], [S(9) + 60, 114]),
    poPos: scale(120, [0, 0], [25, 30], [50, 60], [100, 105]),
  },
  'FT-891': {
    css: 'mono ft891', scope: false, band: 'BAND', filter: 'WIDTH', power: 'POWER', af: 'AF', tune: ['Auto', 'ZIN'], rit: 'CLAR',
    sPos: scale(99, [S(0), 0], [S(1), 3], [S(9), 51], [S(9) + 60, 87]),
    poPos: scale(99, [0, 0], [100, 99]),
  },
  KX2: {
    css: 'mono kx2', scope: false, band: 'BAND', filter: 'FIL', power: 'PWR', af: 'AF', tune: ['Auto', 'SPOT'], rit: 'RIT',
    sPos: scale(21, [S(0), 0], [S(1), 1], [S(9), 9], [S(9) + 60, 21]), // in bars: one per S unit, then one per 5 dB
    poPos: scale(21, [0, 0], [12, 12]), // one bar per watt, starting at the tenth
  },
  QMX: { css: 'mono qmx', scope: false, band: 'Band', filter: 'CW passband', power: 'Power', af: 'Volume', tune: ['Auto', 'Tune'], rit: 'RIT', ...wide },
}
