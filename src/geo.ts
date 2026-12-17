export type LatLon = { lat: number; lon: number }

const RAD = Math.PI / 180

/** Maidenhead locator (4 or 6 chars) to the centre of that square. */
export function gridToLatLon(grid: string): LatLon | null {
  const g = grid.trim().toUpperCase()
  if (!/^[A-R]{2}\d{2}([A-X]{2})?$/.test(g)) return null
  let lon = (g.charCodeAt(0) - 65) * 20 - 180 + +g[2] * 2
  let lat = (g.charCodeAt(1) - 65) * 10 - 90 + +g[3]
  if (g.length === 6) {
    lon += ((g.charCodeAt(4) - 65) * 5 + 2.5) / 60
    lat += ((g.charCodeAt(5) - 65) * 2.5 + 1.25) / 60
  } else {
    lon += 1
    lat += 0.5
  }
  return { lat, lon }
}

/** Lat/lon to a 6-character Maidenhead locator. */
export function latLonToGrid({ lat, lon }: LatLon) {
  const x = lon + 180
  const y = lat + 90
  const A = (n: number) => String.fromCharCode(65 + Math.floor(n))
  return A(x / 20) + A(y / 10) + Math.floor((x % 20) / 2) + Math.floor(y % 10) + A((x % 2) * 12) + A((y % 1) * 24)
}

export function distanceKm(a: LatLon, b: LatLon) {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Point a fraction f of the way along the great circle from a to b. */
export function along(a: LatLon, b: LatLon, f: number): LatLon {
  const d = distanceKm(a, b) / 6371
  if (d < 1e-9) return a
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d)
  const [la1, lo1, la2, lo2] = [a.lat * RAD, a.lon * RAD, b.lat * RAD, b.lon * RAD]
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2)
  const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2)
  const z = A * Math.sin(la1) + B * Math.sin(la2)
  return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD }
}

/** Sun elevation in degrees (±1°, plenty for propagation). */
export function sunElevation(p: LatLon, d: Date) {
  const day = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10)) * RAD
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60
  const hourAngle = (hours + p.lon / 15 - 12) * 15 * RAD
  const s = Math.sin(p.lat * RAD) * Math.sin(decl) + Math.cos(p.lat * RAD) * Math.cos(decl) * Math.cos(hourAngle)
  return Math.asin(s) / RAD
}

/** Local solar hour 0..24 at a longitude: good enough for "is this op awake". */
export const localHour = (p: LatLon, d: Date) => (((d.getUTCHours() + d.getUTCMinutes() / 60 + p.lon / 15) % 24) + 24) % 24
