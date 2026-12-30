import { along, distanceKm, sunElevation, type LatLon } from './geo.ts'

// shortcut: a hand-tuned toy ionosphere (one F2 layer, D-layer absorption), not VOACAP; good enough to feel right
export type BandPlan = { name: string; lo: number; hi: number; noise: number; slots: number }

/** CW segments. noise: daytime band noise in dBm/Hz at a quiet QTH. slots: how many ops are on, worldwide. */
export const BANDS: BandPlan[] = [
  { name: '160m', lo: 1_810_000, hi: 1_840_000, noise: -124, slots: 8 },
  { name: '80m', lo: 3_500_000, hi: 3_570_000, noise: -129, slots: 18 },
  { name: '40m', lo: 7_000_000, hi: 7_060_000, noise: -137, slots: 30 },
  { name: '30m', lo: 10_100_000, hi: 10_130_000, noise: -140, slots: 14 },
  { name: '20m', lo: 14_000_000, hi: 14_070_000, noise: -143, slots: 30 },
  { name: '17m', lo: 18_068_000, hi: 18_095_000, noise: -145, slots: 12 },
  { name: '15m', lo: 21_000_000, hi: 21_070_000, noise: -147, slots: 18 },
  { name: '12m', lo: 24_890_000, hi: 24_915_000, noise: -148, slots: 8 },
  { name: '10m', lo: 28_000_000, hi: 28_070_000, noise: -149, slots: 15 },
]

const CWT_HOURS = [[3, 13], [3, 19], [4, 3], [4, 7]] // UTC day of the week and hour: https://cwops.org/cwops-tests/

/** Where this band's CWT activity is, if one of the weekly one-hour CWops tests is on: 28 to 45 kHz up from the band edge, never on 30, 17 or 12 m. */
export function cwtRange({ name, lo, hi }: BandPlan, d: Date): [lo: number, hi: number] | undefined {
  if (['30m', '17m', '12m'].includes(name) || !CWT_HOURS.some(([day, h]) => d.getUTCDay() === day && d.getUTCHours() === h)) return undefined
  const edge = Math.floor(lo / 1e5) * 1e5 // our 160 m plan starts above the band edge
  return [edge + 28_000, Math.min(edge + 45_000, hi - 500)]
}

export type Solar = { sfi: number; k: number; source: string }
export const DEFAULT_SOLAR: Solar = { sfi: 120, k: 2, source: 'default' }

export async function fetchSolar(): Promise<Solar> {
  try {
    const [flux, kp] = await Promise.all(
      ['https://services.swpc.noaa.gov/json/f107_cm_flux.json', 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'].map(u =>
        fetch(u).then(r => (r.ok ? r.json() : Promise.reject(r.status))),
      ),
    )
    const sfi = Number(flux[0]?.flux) // newest first
    const k = Number(kp.at(-1)?.Kp) // newest last
    if (!(sfi > 0) || !(k >= 0)) throw new Error('unexpected format')
    return { sfi: Math.round(sfi), k: Math.round(k * 10) / 10, source: 'NOAA' }
  } catch {
    return DEFAULT_SOLAR
  }
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
/** 0 at night, 1 in full day, smooth through twilight. */
const dayness = (p: LatLon, d: Date) => clamp((sunElevation(p, d) + 6) / 24, 0, 1)

/** F2 critical frequency (MHz): ~0.75√SFI at noon, ~0.35√SFI at night, lowered by geomagnetic storms. */
function foF2(p: LatLon, d: Date, s: Solar) {
  const sq = Math.sqrt(s.sfi)
  return (0.35 + 0.4 * dayness(p, d)) * sq * (1 - 0.05 * Math.max(0, s.k - 2))
}

/** D layer: none until the sun is up, full by 20°. It lags the F2 layer, which is what opens the grey line. */
const dLayer = (p: LatLon, d: Date) => clamp(sunElevation(p, d) / 20, 0, 1)

/** Both ends near the terminator: low-band DX gets a lift along the grey line (F2 tilt, no D layer yet). */
const greyLine = (p: LatLon, d: Date) => Math.max(0, 1 - Math.abs(sunElevation(p, d)) / 8)

const EARTH_KM = 40030

/** Signal (dBm) received at b from txDbm EIRP at a, on f MHz: the stronger of the short and long path. */
export function pathDbm(txDbm: number, a: LatLon, b: LatLon, fMHz: number, d: Date, s: Solar) {
  const km = Math.max(distanceKm(a, b), 30)
  const short = oneWay(txDbm, km, f => along(a, b, f), fMHz, d, s)
  // along() past the ends keeps going round the same great circle: negative f heads away from b
  const long = oneWay(txDbm, EARTH_KM - km, f => along(a, b, (-f * (EARTH_KM - km)) / km), fMHz, d, s)
  const grey = km > 3500 ? 6 * greyLine(a, d) * greyLine(b, d) * (fMHz < 12 ? 1 : 0.3) : 0
  const best = long.dbm > short.dbm ? { ...long, long: true } : { ...short, long: false }
  return { ...best, dbm: best.dbm + grey }
}

function oneWay(txDbm: number, km: number, at: (f: number) => LatLon, fMHz: number, d: Date, s: Solar) {
  const hops = Math.ceil(km / 3500)
  const m = 1 + (2.5 * Math.min(km / hops, 3500)) / 3500 // MUF factor: short hops ~ vertical, long hops ~3.5×foF2
  let muf = Infinity
  let absorb = 0
  for (let i = 0; i < hops; i++) {
    const p = at((i + 0.5) / hops) // the worst control point limits the path
    muf = Math.min(muf, foF2(p, d, s) * m)
    absorb += ((400 + 1.5 * s.sfi) * dLayer(p, d)) / fMHz ** 2 // brutal on 160/80 by day
  }
  const spreading = 20 * Math.log10(km) + 20 * Math.log10(fMHz) + 32.45
  const aboveMuf = fMHz > muf ? 200 * (fMHz / muf - 1) : 0
  const storm = 2 * Math.max(0, s.k - 3)
  const dbm = txDbm - spreading - absorb - aboveMuf - 3 * (hops - 1) - 10 - storm
  return { dbm, muf, hops }
}

/** Band noise at a place (dBm/Hz): low bands get noisier at night (distant thunderstorms), storms add a bit. */
export function noiseDbmHz(band: BandPlan, p: LatLon, d: Date, s: Solar) {
  const f = band.lo / 1e6
  const night = 1 - dayness(p, d)
  return band.noise + night * (f < 5 ? 8 : f < 8 ? 4 : 0) + 0.5 * s.k
}
