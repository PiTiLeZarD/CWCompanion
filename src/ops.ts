import { localHour, type LatLon } from './geo.ts'

export const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
export const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

type Place = [qth: string, lat: number, lon: number, area?: string] // area: the call-area digit for that city, if the country has them
type Region = { pfx: string[]; w: number; names: string; places: Place[] }

const EN = 'JOHN BOB MIKE TOM JIM DAVE BILL STEVE RON GARY ED AL JOE RAY PAUL CHUCK DON RICK SUE MARY'
// w: rough share of CW activity
const REGIONS: Region[] = [
  {
    pfx: ['K', 'W', 'N', 'AA', 'KD', 'KE', 'KB', 'WA', 'WB', 'AC'],
    w: 30,
    names: EN,
    places: [
      ['BOSTON', 42.4, -71.1, '1'], ['MAINE', 44.8, -69.2, '1'], ['BUFFALO', 42.9, -78.9, '2'], ['ALBANY', 42.7, -73.8, '2'],
      ['PITTSBURGH', 40.4, -80, '3'], ['BALTIMORE', 39.3, -76.6, '3'], ['ATLANTA', 33.7, -84.4, '4'], ['RALEIGH', 35.8, -78.6, '4'],
      ['TAMPA', 27.9, -82.5, '4'], ['TEXAS', 32.8, -96.8, '5'], ['OKLAHOMA', 35.5, -97.5, '5'], ['FRESNO', 36.7, -119.8, '6'],
      ['OAKLAND', 37.8, -122.3, '6'], ['SEATTLE', 47.6, -122.3, '7'], ['PHOENIX', 33.4, -112, '7'], ['OHIO', 40, -83, '8'],
      ['DETROIT', 42.3, -83, '8'], ['CHICAGO', 41.9, -87.6, '9'], ['INDIANA', 39.8, -86.2, '9'], ['DENVER', 39.7, -105, '0'], ['IOWA', 41.6, -93.6, '0'],
    ],
  },
  {
    pfx: ['VE', 'VA'],
    w: 4,
    names: 'JOHN BOB MIKE DAVE BILL GARY DOUG RON LUC PIERRE',
    places: [['MONTREAL', 45.5, -73.6, '2'], ['QUEBEC', 46.8, -71.2, '2'], ['OTTAWA', 45.4, -75.7, '3'], ['TORONTO', 43.7, -79.4, '3'], ['VANCOUVER', 49.3, -123.1, '7'], ['VICTORIA', 48.4, -123.4, '7']],
  },
  { pfx: ['XE'], w: 0.5, names: 'PACO JOSE LUIS JUAN MIGUEL', places: [['MEXICO CITY', 19.4, -99.1, '1'], ['GUADALAJARA', 20.7, -103.3, '1'], ['MONTERREY', 25.7, -100.3, '2']] },
  { pfx: ['G', 'M', '2E'], w: 3, names: 'GEOFF NIGEL IAN DAVE JOHN PETE COLIN STEVE ALAN TREVOR', places: [['LONDON', 51.5, -0.1], ['LEEDS', 53.8, -1.5], ['BRISTOL', 51.45, -2.6], ['YORK', 54, -1.1]] },
  { pfx: ['DL', 'DK', 'DJ', 'DF'], w: 7, names: 'HANS KLAUS PETER JUERGEN WOLF UWE DIETER FRANK THOMAS ANDY', places: [['BERLIN', 52.5, 13.4], ['MUNICH', 48.1, 11.6], ['HAMBURG', 53.6, 10], ['KOELN', 50.9, 7]] },
  { pfx: ['F'], w: 2, names: 'JEAN PIERRE MICHEL ALAIN PHIL LUC ERIC DIDIER', places: [['PARIS', 48.9, 2.35], ['LYON', 45.8, 4.8], ['NANTES', 47.2, -1.55]] },
  { pfx: ['EA'], w: 2, names: 'PACO JOSE TONI MANUEL JUAN PEPE CARLOS JAVI', places: [['MADRID', 40.4, -3.7, '4'], ['BARCELONA', 41.4, 2.2, '3'], ['VALENCIA', 39.5, -0.4, '5'], ['SEVILLA', 37.4, -6, '7']] },
  { pfx: ['I', 'IK', 'IZ'], w: 3, names: 'LUIGI MARCO GIANNI PAOLO FRANCO ROBERTO ENZO', places: [['ROMA', 41.9, 12.5, '0'], ['TORINO', 45.1, 7.7, '1'], ['MILANO', 45.5, 9.2, '2']] },
  { pfx: ['PA', 'PD'], w: 2, names: 'JAN PIET KEES HENK WIM JOOP', places: [['AMSTERDAM', 52.4, 4.9], ['UTRECHT', 52.1, 5.1]] },
  { pfx: ['OK', 'OL'], w: 2, names: 'JAN PETR KAREL PAVEL JIRI TOMAS', places: [['PRAHA', 50.1, 14.4], ['BRNO', 49.2, 16.6]] },
  { pfx: ['SP', 'SQ'], w: 2, names: 'JAN ADAM PIOTR MAREK TOMEK JUREK', places: [['WARSZAWA', 52.2, 21, '5'], ['KRAKOW', 50.1, 19.9, '9']] },
  { pfx: ['OH'], w: 1, names: 'JUHA PEKKA MATTI KARI TIMO', places: [['HELSINKI', 60.2, 24.9, '2'], ['OULU', 65, 25.5, '8']] },
  { pfx: ['SM', 'SA'], w: 1, names: 'LARS ANDERS OLLE BENGT MATS', places: [['STOCKHOLM', 59.3, 18.1, '0'], ['GOTEBORG', 57.7, 12, '6']] },
  { pfx: ['UA', 'RA', 'RU'], w: 4, names: 'IVAN OLEG SERGEI ALEX VLAD YURI DIMA IGOR', places: [['MOSCOW', 55.75, 37.6, '3'], ['KAZAN', 55.8, 49.1, '4'], ['SAMARA', 53.2, 50.1, '4']] },
  { pfx: ['UA', 'RA'], w: 1, names: 'IVAN OLEG SERGEI ALEX VLAD YURI', places: [['OMSK', 55, 73.4, '9'], ['NOVOSIBIRSK', 55, 82.9, '9']] },
  { pfx: ['JA', 'JH', 'JR', 'JE'], w: 6, names: 'TARO KEN HIRO TAKA YOSHI MASA AKI NOBU', places: [['TOKYO', 35.7, 139.7, '1'], ['NAGOYA', 35.2, 136.9, '2'], ['OSAKA', 34.7, 135.5, '3'], ['SAPPORO', 43.1, 141.4, '8']] },
  { pfx: ['HL', 'DS'], w: 1, names: 'KIM PARK LEE JIN SUNG', places: [['SEOUL', 37.6, 127, '1'], ['BUSAN', 35.2, 129.1, '5']] },
  { pfx: ['BV', 'BX'], w: 0.5, names: 'CHEN LIN WANG JACK TOM', places: [['TAIPEI', 25, 121.5, '2']] },
  { pfx: ['YB', 'YC'], w: 1, names: 'BUDI AGUS ADI DEDI JOKO', places: [['JAKARTA', -6.2, 106.8, '0'], ['BANDUNG', -6.9, 107.6, '1']] },
  { pfx: ['DU'], w: 0.5, names: 'JUN BOY RON JOJO EDDIE', places: [['MANILA', 14.6, 121, '1'], ['CEBU', 10.3, 123.9, '7']] },
  {
    pfx: ['VK'],
    w: 1.8,
    names: 'BRUCE GEOFF IAN PETER GRAHAM ROSS KEVIN DAVE MAL GREG',
    places: [['SYDNEY', -33.9, 151.2, '2'], ['MELBOURNE', -37.8, 145, '3'], ['BRISBANE', -27.5, 153, '4'], ['ADELAIDE', -34.9, 138.6, '5'], ['PERTH', -32, 115.9, '6']],
  },
  { pfx: ['ZL'], w: 0.7, names: 'BRUCE IAN PETER GRAHAM ROSS KEVIN MURRAY', places: [['AUCKLAND', -36.8, 174.8, '1'], ['WELLINGTON', -41.3, 174.8, '2'], ['CHRISTCHURCH', -43.5, 172.6, '3']] },
  { pfx: ['PY', 'PU'], w: 1.5, names: 'JOAO PAULO CARLOS ZE MARCOS LUIZ', places: [['RIO', -22.9, -43.2, '1'], ['SAO PAULO', -23.5, -46.6, '2'], ['CURITIBA', -25.4, -49.3, '5']] },
  { pfx: ['LU'], w: 0.8, names: 'JUAN CARLOS JORGE RUBEN HUGO', places: [['BUENOS AIRES', -34.6, -58.4], ['CORDOBA', -31.4, -64.2]] },
  { pfx: ['ZS'], w: 0.4, names: 'JOHAN PIET ANDRE JOHN DEON', places: [['CAPE TOWN', -33.9, 18.4, '1'], ['JOHANNESBURG', -26.2, 28, '6']] },
  { pfx: ['KH'], w: 0.3, names: 'KIMO JOHN BOB MIKE KEN', places: [['HONOLULU', 21.3, -157.8, '6']] },
]

const ANTS: [string, number][] = [['DIPOLE', 0], ['VERTICAL', -2], ['EFHW', -1], ['YAGI', 7], ['LOOP', 1], ['G5RV', 0], ['HEXBEAM', 5], ['WIRE', -3]]
const RIGS = ['IC7300', 'K3', 'FT991', 'TS590', 'FT710', 'K4', 'FTDX10', 'IC7610', 'TS890', 'HOMEBREW']
const QRP_RIGS = ['QMX', 'KX2', 'KX3', 'IC705', 'QCX', 'FT818']
const WX = ['SUNNY', 'CLOUDY', 'RAIN', 'WINDY', 'SNOW', 'FOG', 'CLEAR', 'OVERCAST']
const A_Z = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

export type Op = {
  call: string
  name: string
  qth: string
  loc: LatLon
  watts: number
  ant: string
  antGain: number
  rig: string
  wpm: number
  fist: number // timing jitter, 0 = machine sent
  lazyRst: boolean // sends 599 whatever your signal
  park: string // a POTA park near them, used if they go out activating
}

// POTA reference prefix by country (first callsign prefix of the region)
const PARK: Record<string, string> = {
  K: 'US', VE: 'CA', XE: 'MX', G: 'GB', DL: 'DE', F: 'FR', EA: 'ES', I: 'IT', PA: 'NL', OK: 'CZ', SP: 'PL', OH: 'FI', SM: 'SE',
  UA: 'RU', JA: 'JP', HL: 'KR', BV: 'TW', YB: 'ID', DU: 'PH', VK: 'AU', ZL: 'NZ', PY: 'BR', LU: 'AR', ZS: 'ZA', KH: 'US',
}

function weightedRegion(d: Date) {
  // nobody's on at 3am local (well, almost nobody)
  const w = REGIONS.map(r => {
    const h = localHour({ lat: r.places[0][1], lon: r.places[0][2] }, d)
    return r.w * (h >= 7 && h < 23 ? 1 : h >= 5 && h < 7 ? 0.4 : 0.1)
  })
  let x = Math.random() * w.reduce((a, b) => a + b)
  return REGIONS.find((_, i) => (x -= w[i]) < 0) ?? REGIONS[0]
}

export function randomOp(d: Date): Op {
  const r = weightedRegion(d)
  const [qth, lat, lon, area] = pick(r.places)
  const call =
    pick(r.pfx) + (area ?? String(Math.floor(Math.random() * 10))) + Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => pick(A_Z)).join('')
  const watts = pick([5, 5, 10, 50, 100, 100, 100, 100, 100, 100, 500, 1000, 1500, 2000])
  const [ant, antGain] = pick(ANTS)
  return {
    call,
    name: pick(r.names.split(' ')),
    qth,
    loc: { lat: lat + rand(-1, 1), lon: lon + rand(-1, 1) },
    watts,
    ant,
    antGain,
    rig: pick(watts <= 10 ? QRP_RIGS : RIGS),
    wpm: Math.round(rand(14, 32)),
    fist: Math.random() < 0.3 ? 0 : rand(0.03, 0.12),
    lazyRst: Math.random() < 0.3,
    park: `${PARK[r.pfx[0]]}-${String(Math.floor(rand(1, 10000))).padStart(4, '0')}`,
  }
}

/** Report for a signal: R from SNR, S from the meter, T always 9. */
export function rst(op: Op, dbm: number, snr: number) {
  if (op.lazyRst) return '599'
  const r = snr > 10 ? 5 : snr > 5 ? 4 : 3
  const s = Math.min(9, Math.max(1, Math.round(9 + (dbm + 73) / 6)))
  return `${r}${s}9`
}

const greet = (op: Op, d: Date) => {
  const h = localHour(op.loc, d)
  return h < 12 ? 'GM' : h < 18 ? 'GA' : 'GE'
}
const wx = () => `WX ${pick(WX)} ${Math.round(rand(-5, 35))} C`

// '~' is the SK prosign, '(' is KN, '#' is BK (see morse.ts)
export const msg = {
  cq: (a: Op) => pick([`CQ CQ CQ DE ${a.call} ${a.call} K`, `CQ CQ DE ${a.call} ${a.call} ${a.call} K`, `CQ CQ CQ DE ${a.call} ${a.call} PSE K`]),
  answer: (b: Op, to: string) => pick([`${to} DE ${b.call} ${b.call} K`, `${to} DE ${b.call} K`, `DE ${b.call} ${b.call}`]),
  /** First full over: report, name, QTH. tnx = the name we copied from them, if any. */
  info: (a: Op, to: string, report: string, d: Date, tnx?: string) =>
    `${to} DE ${a.call} ${tnx ? `R TNX ${tnx}` : `${greet(a, d)} TNX FER CALL`} UR RST ${report} ${report} NAME ${a.name} ${a.name} QTH ${a.qth} ${a.qth} HW? ${to} DE ${a.call} (`,
  /** Report and out, the way most DX QSOs go. Half of them cut the nines. */
  quick: (a: Op, to: string, report: string, d: Date) => {
    const r = Math.random() < 0.5 ? report.replace(/9/g, 'N') : report
    return pick([`${to} DE ${a.call} ${greet(a, d)} UR ${r} ${r} BK`, `R ${to} UR ${r} ${r} TU BK`, `${to} DE ${a.call} TNX UR RST ${r} ${r} K`])
  },
  station: (a: Op, to: string, name?: string) =>
    `${to} DE ${a.call} R FB ${name ?? 'OM'} RIG ${a.rig} PWR ${a.watts} W ANT ${a.ant} ${wx()} ${to} DE ${a.call} (`,
  bye: (a: Op, to: string, name?: string) => `${to} DE ${a.call} R TNX FER QSO ${name ?? 'OM'} 73 ES GUD DX ${to} DE ${a.call} ~`,
  lastBye: (a: Op, to: string, name?: string) => `TU ${name ? `${name} ` : ''}73 ${to} DE ${a.call} ~ E E`,
  busy: () => pick(['QRL', 'C', 'YES', 'QRL PSE QSY', 'PSE QSY']),
  // POTA: short and fast. Activators rarely send their park; hunters read it off the spots.
  potaCq: (a: Op) => pick([`CQ POTA CQ POTA DE ${a.call} ${a.call} K`, `CQ POTA DE ${a.call} ${a.call} POTA K`, `CQ POTA CQ POTA DE ${a.call} K`]),
  potaCall: (h: Op) => pick([h.call, h.call, `${h.call} ${h.call}`, `DE ${h.call}`]),
  potaReport: (to: string, r: string) => pick([`${to} ${r} ${r} BK`, `${to} UR ${r} BK`, `${to} GM UR ${r} ${r} BK`, `${to} TU ${r} BK`]),
  potaHunterReply: (r: string) => pick([`BK TU UR ${r} ${r} 73 BK`, `R TU ${r} ${r} 73`, `BK TU ${r} 73 BK`, `RR UR ${r} TU 73 E E`]),
  potaTu: (a: Op) => pick(['TU 73 QRZ?', `TU 73 DE ${a.call}`, 'TU QRZ?', `E E TU ${a.call}`]),
}

const CALL = /^([A-Z]{1,2}|\d[A-Z]|[A-Z]\d)\d[A-Z]{1,4}(\/[A-Z0-9]+)?$/
export const isCall = (t: string) => CALL.test(t)

/** Same call, or one letter wrong, missing or extra: close enough for an op to know you mean them. */
export function nearCall(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return true
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y
}

const NAME_STOP = new Set(['QTH', 'RST', 'UR', 'WX', 'RIG', 'ANT', 'PWR', 'HW', 'HW?', 'ES', 'BK', 'K', '=', '#', '(', '~'])
/** The name after NAME/NM/OP, copied the way a person would: "J ON JON" is JON (the most repeated word or run-together pair, then the longest). */
function copyName(words: string[]) {
  const i = words.findIndex(w => w === 'NAME' || w === 'NM' || w === 'OP')
  if (i < 0) return undefined
  const near: string[] = []
  for (const w of words.slice(i + 1, i + 5)) {
    if (NAME_STOP.has(w)) break
    if (w !== 'IS' && w !== 'HR') near.push(w)
  }
  const cands = [...near, ...near.slice(1).map((w, j) => near[j] + w)].filter(w => /^[A-Z]{2,}$/.test(w))
  const n = (w: string) => cands.filter(c => c === w).length
  return cands.sort((a, b) => n(b) - n(a) || b.length - a.length)[0]
}

// the "dit dit" that ends a QSO, on its own or before a K. Not a longer run of E's: that's an error signal.
const DIT_DIT = /(?<!\bE )\bE ?E(?: K)?$/

/** Does this end the way an op hands over (K, KN, BK, SK, AR, '?' or dit dit)? */
export const handsOver = (over: string) => /(^|\s)(K|BK|KN)$|[(~#+?]$/.test(over.trim()) || DIT_DIT.test(over.trim())

/** What a station copies from your over. */
export function parseOver(text: string) {
  // forgive a learner's fist: drop undecodable letters, and a '?' sent after a word gap still belongs to the word
  const t = text.toUpperCase().replace(/\*/g, '').replace(/\s+\?/g, '?').replace(/\s+/g, ' ').trim()
  const words = t.split(' ')
  const calls = words.map(w => w.replace(/\?+$/, '')).filter(isCall)
  const de = /\bDE ([A-Z0-9/]+)/.exec(t)?.[1]
  return {
    text: t,
    calls,
    de: de && isCall(de) ? de : undefined,
    cq: words.includes('CQ'),
    qrl: words.some(w => w.startsWith('QRL')),
    agn: /^(AGN|PSE AGN|\?+)\??$/.test(t) || words.includes('AGN'),
    qrs: words.includes('QRS'),
    bye: words.some(w => w === '73' || w === '~' || w === 'SK' || w === 'GB') || t.endsWith('TU') || DIT_DIT.test(t),
    name: copyName(words),
    // right after RST/UR a person expects a report, so "5 79" still reads as 579
    rst: /\b(?:RST|UR)(?: IS)? ([1-5]) ?([1-9N]) ?([1-9N])\b/.exec(t)?.slice(1).join('') ?? /\b([345][1-9N][9N])\b/.exec(t)?.[1],
    /** Partial call with '?', e.g. "K1A?" or "?" alone. QRZ? and AGN? ask everyone to call again. */
    partial: /(^|\s)(?!(?:QRZ|AGN)\?)([A-Z0-9/]*)\?$/.exec(t)?.[2],
  }
}

export type Over = ReturnType<typeof parseOver>

export type LogFields = { call: string; sent: string; rcvd: string; name: string; qth: string; park?: string } // park: theirs, when you hunt them
/** What really happened: what they sent you (rcvd), what they copied from you (sent), and whether they logged you. */
export type Qso = LogFields & { status: 'open' | 'logged' | 'abandoned'; wpm?: number; you?: string } // wpm: their speed when the QSO started; you: your call as they logged it
/** wrong: the true value of every field you got wrong ('—' when there was none). */
export type Check = { valid: boolean; note: string; wrong: Partial<LogFields> }

const FIELDS = ['call', 'sent', 'rcvd', 'name', 'qth', 'park'] as const
// cut numbers: 5NN is 599, T is 0
const norm = (k: keyof LogFields, v = '') => {
  const t = v.trim().toUpperCase()
  return k === 'sent' || k === 'rcvd' ? t.replace(/N/g, '9').replace(/T/g, '0') : t
}

/** Your log entry against the QSO it most likely is: the latest with the same call, a near call, or any call. me: your call, if you set it. */
export function checkQso(e: LogFields, qsos: Qso[], me = ''): { q?: Qso; check: Check } {
  const q = qsos.findLast(q => q.call === norm('call', e.call)) ?? qsos.findLast(q => nearCall(norm('call', e.call), q.call)) ?? qsos.at(-1)
  if (!q) return { check: { valid: false, note: 'not valid: nobody worked you', wrong: {} } }
  const wrong: Partial<LogFields> = {}
  for (const k of FIELDS) if (norm(k, e[k]) !== norm(k, q[k])) wrong[k] = q[k] || '—'
  const theyBusted = !!me && !!q.you && q.you !== me.toUpperCase() // they logged your call wrong
  const valid = q.status === 'logged' && !wrong.call && !theyBusted
  const note = wrong.call
    ? `not valid: busted call, you're not in ${q.call}'s log`
    : theyBusted
      ? `not valid: ${q.call} logged you as ${q.you}`
    : q.status === 'open'
      ? 'QSO still going: checked again when it ends'
      : q.status === 'abandoned'
        ? `not valid: ${q.call} never logged you, the QSO didn't finish`
        : !q.sent
          ? `valid, but ${q.call} didn't copy your report`
          : 'valid'
  const swapped = wrong.sent && wrong.rcvd && norm('sent', e.sent) === norm('sent', q.rcvd) && norm('rcvd', e.rcvd) === norm('rcvd', q.sent)
  return { q, check: { valid, note: swapped ? `${note} (Sent and Rcvd swapped)` : note, wrong } }
}
