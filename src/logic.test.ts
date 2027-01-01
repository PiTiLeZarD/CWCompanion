import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recentAccuracy, score } from './score.ts'
import { MORSE, decode, gapUnitSec, showProsigns, timeline, unitSec } from './morse.ts'
import { nudge, RIGS } from './rigs.ts'
import { rate, runScale, SCALES } from './scales.ts'
import { filterGain, passCenter, sUnits, tuneReach } from './band.ts'

test('score: perfect, missing, wrong, extra', () => {
  assert.equal(score('cq de', 'CQ  DE ').accuracy, 1)
  const s = score('HELLO', 'HXLO')
  assert.deepEqual([s.ok, s.wrong, s.missed, s.extra], [3, 1, 1, 0])
  assert.deepEqual(s.worst.map(w => w[0]).sort(), ['E', 'L'])
  assert.equal(score('AB', 'ABC').extra, 1)
  assert.equal(score('AB', '').accuracy, 0)
})

test('morse: decode round-trips and Farnsworth equals standard at same speed', () => {
  for (const [c, s] of Object.entries(MORSE)) assert.equal(decode(s), c)
  assert.equal(decode('........'), '*')
  assert.equal(decode('-...-.-'), '#')
  assert.equal(['---...', '-.-.-.', '.----.', '.-..-.', '-.-.--'].map(decode).join(''), ':;\'"!')
  assert.equal(showProsigns('VK4ALE #'), 'VK4ALE B\u0305K\u0305')
  assert.ok(Math.abs(gapUnitSec(20, 20) - unitSec(20)) < 1e-9)
  assert.ok(gapUnitSec(20, 10) > unitSec(20))
})

test('timeline: PARIS is 50 units', () => {
  const { marks, length } = timeline('PARIS ', 20)
  assert.ok(Math.abs(length - 50 * unitSec(20)) < 1e-9)
  assert.equal(marks.length, 14)
  assert.ok(Math.abs(marks[0][1] - 0.06) < 1e-9)
  const { chars } = timeline('PARIS ', 20)
  assert.deepEqual(chars.map(c => c[0]).join(''), 'PARIS ')
  assert.ok(Math.abs(chars[0][2] - 11 * unitSec(20)) < 1e-9) // P: .--. is 11 units of key-down and gaps
})

test('receiver: S-units and filter', () => {
  assert.equal(sUnits(-73), 'S9')
  assert.equal(sUnits(-53), 'S9+20')
  assert.equal(sUnits(-97), 'S5')
  assert.equal(sUnits(-140), 'S0')
  const c = passCenter(600, 500)
  assert.equal(filterGain(600, c, 500), 1)
  assert.ok(filterGain(850, c, 500) === 1 && filterGain(851, c, 500) < 1) // passband edge
  assert.ok(filterGain(1100, c, 500) < 0.01) // 500 Hz off in a 500 Hz filter: inaudible
  assert.equal(filterGain(50, c, 500), 0)
  assert.equal(passCenter(600, 2400), 1500)
  // Auto Tune: a click 80 Hz off must still land with the 50 Hz filter, on either side; a wide filter reaches to its edge
  assert.ok(filterGain(480, passCenter(400, 50), 50) < 0.01)
  assert.ok(tuneReach(80, 400, 50) && tuneReach(-80, 400, 50) && !tuneReach(160, 400, 50))
  assert.ok(tuneReach(250, 600, 500) && !tuneReach(251, 600, 500))
})

test('geo: grid squares and distances', async () => {
  const { gridToLatLon, distanceKm, sunElevation } = await import('./geo.ts')
  const w1aw = gridToLatLon('fn31pr')!
  assert.ok(Math.abs(w1aw.lat - 41.73) < 0.05 && Math.abs(w1aw.lon + 72.71) < 0.05)
  assert.equal(gridToLatLon('ZZ99'), null)
  const berlin = gridToLatLon('JO62')!
  assert.ok(Math.abs(distanceKm(w1aw, berlin) - 6220) < 100)
  assert.ok(sunElevation({ lat: 0, lon: 0 }, new Date(Date.UTC(2026, 2, 20, 12))) > 85)
})

test('propagation: day/night and MUF behave like the real bands', async () => {
  const { gridToLatLon } = await import('./geo.ts')
  const { pathDbm } = await import('./propagation.ts')
  const us = gridToLatLon('FN31')!, eu = gridToLatLon('JO62')!, near = gridToLatLon('FN42')!
  const solar = { sfi: 140, k: 2, source: 'test' }
  const at = (h: number) => new Date(Date.UTC(2026, 11, 8, h))
  const dbm = (f: number, h: number, a = us, b = eu) => pathDbm(50, a, b, f, at(h), solar).dbm // 100 W
  assert.ok(dbm(7, 4) > -105, '40 m to Europe is open at night')
  assert.ok(dbm(7, 4) > dbm(7, 15) + 10, '40 m DX is much weaker by day (absorption)')
  assert.ok(dbm(28, 4) < -150, '10 m is dead at night')
  assert.ok(dbm(14, 14) > -105, '20 m to Europe is open by day')
  assert.ok(dbm(7, 15, us, near) > -100, '40 m is fine for short hops by day')
  assert.ok(dbm(14, 15, us, near) < -130, '20 m skips over nearby stations')
})

test('propagation: grey line opens the long path on the low bands', async () => {
  const { gridToLatLon } = await import('./geo.ts')
  const { pathDbm } = await import('./propagation.ts')
  const vk = gridToLatLon('QF56')!, g = gridToLatLon('IO91')!
  const solar = { sfi: 140, k: 2, source: 'test' }
  const at = (h: number) => new Date(Date.UTC(2026, 11, 8, h)) // December: VK sunset ~09 UTC, G sunrise ~08 UTC
  const grey = pathDbm(50, vk, g, 3.5, at(9), solar)
  assert.ok(grey.long && grey.dbm > -120, '80 m VK-G goes long path along the grey line')
  assert.ok(pathDbm(50, vk, g, 3.5, at(3), solar).dbm < -150, '80 m VK-G is dead with the long path in daylight')
})

test('ops: callsigns and what a station copies from your over', async () => {
  const { isCall, parseOver } = await import('./ops.ts')
  for (const c of ['K1ABC', 'VK2XYZ', '2E0ABC', '9A1A', 'KH6XX', 'W1AW/P']) assert.ok(isCall(c), c)
  for (const c of ['599', '5NN', '100W', '25C', 'IC7300', 'QTH', 'TNX', 'K3']) assert.ok(!isCall(c), c)
  const o = parseOver('K1ABC DE VK2XYZ GM TNX FER CALL UR RST 579 579 NAME JON JON QTH SYDNEY HW? K1ABC DE VK2XYZ (')
  assert.equal(o.de, 'VK2XYZ')
  assert.deepEqual([...new Set(o.calls)], ['K1ABC', 'VK2XYZ'])
  assert.equal(o.rst, '579')
  assert.equal(o.name, 'JON')
  assert.ok(!o.bye && !o.cq)
  assert.ok(parseOver('CQ CQ DE VK2XYZ K').cq)
  assert.ok(parseOver('QRL?').qrl)
  assert.ok(parseOver('AGN').agn && parseOver('?').agn)
  assert.equal(parseOver('K1A?').partial, 'K1A')
  for (const t of ['QRZ?', 'AGN?', 'QRZ ?', 'PSE AGN?', 'TU 73 QRZ?']) assert.equal(parseOver(t).partial, undefined, t)
  assert.ok(parseOver('TNX FER QSO 73 ~').bye)
  const p = parseOver("GM! DE VK2XYZ; NAME: JON, 73!")
  assert.deepEqual([p.de, p.name, p.bye], ['VK2XYZ', 'JON', true])
  assert.equal(parseOver('UR 5NN').rst, '5NN')
  // a learner's fist: stray undecodable letters and a '?' after a word gap
  assert.equal(parseOver('KE ?').partial, 'KE')
  assert.deepEqual(parseOver('AE5I*I DE VK4ALE K').calls, ['AE5II', 'VK4ALE'])
  assert.deepEqual(parseOver('AE5II?').calls, ['AE5II'])
  assert.ok(parseOver('PSE AGN ?').agn)
  // read in context, like a person: a split report after RST/UR, a split name repeated cleanly
  assert.equal(parseOver('UR RST 5 79 5 7N NAME J ON JON = QTH BRISBANE').rst, '579')
  assert.equal(parseOver('UR RST 5 79 5 7N NAME J ON JON = QTH BRISBANE').name, 'JON')
  assert.equal(parseOver('NAME IS PETER PETER QTH X').name, 'PETER')
  assert.equal(parseOver('OP J ON').name, 'JON')
  assert.equal(parseOver('UR 5 NAME BOB').rst, undefined)
})

test('ops: dit dit ends the over and the QSO', async () => {
  const { handsOver, parseOver } = await import('./ops.ts')
  for (const t of ['TU 73 EE', '73 E E ', 'EE', 'E E', '~ E E', 'E E K']) assert.ok(handsOver(t) && parseOver(t).bye, t)
  for (const t of ['NAME LEE', 'E E E E', 'EEE', 'UR 579 E', 'QTH']) assert.ok(!handsOver(t) && !parseOver(t).bye, t)
  for (const t of ['W1ABC DE VK4ALE K', 'HW?', 'BK ', 'UR 579 (']) assert.ok(handsOver(t) && !parseOver(t).bye, t)
})

test('ops: a call one letter off is still yours', async () => {
  const { nearCall } = await import('./ops.ts')
  for (const c of ['AE5II', 'AE5IL', 'AE5I', 'AE55II', 'XE5II', 'AE5IIX']) assert.ok(nearCall(c, 'AE5II'), c)
  for (const c of ['AE5', 'AE5LL', 'K1ABC', 'EA5II1']) assert.ok(!nearCall(c, 'AE5II'), c)
})

test('geo: grid from lat/lon round-trips', async () => {
  const { gridToLatLon, latLonToGrid } = await import('./geo.ts')
  for (const g of ['FN31PR', 'QG62LM', 'JO01AA', 'RE78XX', 'AA00AA']) assert.equal(latLonToGrid(gridToLatLon(g)!), g)
  assert.equal(latLonToGrid({ lat: -27.47, lon: 153.03 }).slice(0, 4), 'QG62') // Brisbane
})

test('ops: checking your log against what happened', async () => {
  const { checkQso } = await import('./ops.ts')
  const q = { call: 'AA5Y', sent: '5NN', rcvd: '339', name: 'IVAN', qth: 'DENVER', status: 'logged' as const }
  const ok = checkQso({ call: 'aa5y', sent: '599', rcvd: '339', name: 'IVIN', qth: '' }, [q]).check
  assert.ok(ok.valid)
  assert.deepEqual(ok.wrong, { name: 'IVAN', qth: 'DENVER' })
  const busted = checkQso({ call: 'AA5V', sent: '', rcvd: '', name: '', qth: '' }, [q]).check
  assert.ok(!busted.valid && busted.wrong.call === 'AA5Y')
  assert.ok(!checkQso({ ...q }, [{ ...q, status: 'abandoned' }]).check.valid)
  assert.ok(checkQso({ ...q }, [{ ...q, status: 'open' }]).check.note.includes('still going'))
  assert.ok(checkQso({ ...q }, [{ ...q, sent: '' }]).check.note.includes("didn't copy"))
  assert.ok(!checkQso({ ...q }, []).check.valid)
  assert.ok(checkQso({ ...q, sent: '339', rcvd: '599' }, [q]).check.note.includes('swapped'))
  assert.deepEqual(checkQso({ ...q, name: '', qth: '' }, [{ ...q, name: '', qth: '' }]).check.wrong, {}) // quick QSO: nothing to copy
  const retried = [{ ...q, status: 'abandoned' as const }, q] // gave up once, then worked them
  assert.ok(checkQso(q, retried).check.valid)
  assert.equal(checkQso({ ...q, call: 'AA5V' }, retried).q, q) // near call: the latest too
  const heBusted = { ...q, you: 'VK4AL' }
  assert.ok(!checkQso(q, [heBusted], 'vk4ale').check.valid) // they logged your call wrong
  assert.ok(checkQso(q, [{ ...q, you: 'VK4ALE' }], 'VK4ALE').check.valid)
  assert.ok(checkQso(q, [heBusted]).check.valid) // no call set: can't tell
})

test('ops: call area, city and name fit together', async () => {
  const { isCall, PARK, randomOp, REGIONS } = await import('./ops.ts')
  for (const { pfx, names, places } of REGIONS) {
    const n = names.split(' ')
    assert.match(PARK[pfx[0]] ?? '', /^[A-Z]{2}$/, `${pfx}: no POTA prefix`)
    for (const p of pfx) assert.ok(isCall(`${p}1ABC`), p)
    assert.equal(new Set(n).size, n.length, `${pfx}: same name twice`)
    for (const x of n) assert.match(x, /^[A-Z]{2,}$/)
    assert.equal(new Set(places.map(p => p[0])).size, places.length, `${pfx}: same city twice`)
    for (const [qth, lat, lon, area, sfx] of places) {
      assert.match(qth, /^[A-Z]+( [A-Z]+)*$/)
      assert.ok(Math.abs(lat) < 80 && Math.abs(lon) <= 180, qth)
      assert.match(area ?? '', /^\d*$/, qth)
      assert.match(sfx ?? 'A', /^[A-Z]+$/, qth)
      assert.ok(Math.abs(lat - places[0][1]) < 30 && Math.abs(lon - places[0][2]) < 60, `${qth} is far from ${places[0][0]}`)
    }
  }
  for (let i = 0; i < 3000; i++) {
    const o = randomOp(new Date(Date.UTC(2026, 0, 1, i % 24)))
    assert.ok(isCall(o.call), o.call)
    if (o.qth === 'BRISBANE') assert.match(o.call, /^VK4/)
    if (o.qth === 'SAPPORO') assert.match(o.call, /^J[AHRE]8/)
    if (o.qth === 'SEATTLE') assert.match(o.call, /^[KWNA][A-Z]?7/)
    if (o.qth === 'EDINBURGH') assert.match(o.call, /^[GM]M\d/)
    if (o.qth === 'PALERMO') assert.match(o.call, /^IT9/)
    if (o.qth === 'NOVOSIBIRSK') assert.match(o.call, /^[UR]A9O/)
    if (o.qth === 'MENDOZA') assert.match(o.call, /^LU\dM/)
    if (/^D[LKJF]/.test(o.call)) assert.ok(!['JOHN', 'BOB', 'TARO'].includes(o.name), `${o.call} ${o.name}`)
  }
})

test('band: static crashes follow band, season and time of day', async () => {
  const { qrnPerMin } = await import('./band.ts')
  const { BANDS } = await import('./propagation.ts')
  const band = (n: string) => BANDS.find(b => b.name === n)!
  const bne = { lat: -27.5, lon: 153 }
  const dec = new Date(Date.UTC(2026, 11, 15, 7)) // 17:00 in Brisbane, summer
  const jun = new Date(Date.UTC(2026, 5, 15, 7))
  assert.ok(qrnPerMin(band('80m'), bne, dec) > qrnPerMin(band('20m'), bne, dec))
  assert.ok(qrnPerMin(band('40m'), bne, dec) > qrnPerMin(band('40m'), bne, jun))
  assert.ok(qrnPerMin(band('40m'), { lat: 51, lon: 0 }, jun) > qrnPerMin(band('40m'), { lat: 51, lon: 0 }, dec)) // north: summer in June
})

test('pota: park references and checking the park you logged', async () => {
  const { randomOp, checkQso, msg } = await import('./ops.ts')
  for (let i = 0; i < 500; i++) {
    const o = randomOp(new Date())
    assert.match(o.park, /^[A-Z]{2}-\d{4}$/)
    if (o.call.startsWith('VK')) assert.match(o.park, /^AU-/)
    if (o.call.startsWith('KH6')) assert.match(o.park, /^US-/)
  }
  const q = { call: 'W1ABC', sent: '5NN', rcvd: '559', name: '', qth: '', park: 'US-1234', status: 'logged' as const }
  const e = { call: 'W1ABC', sent: '599', rcvd: '559', name: '', qth: '' }
  assert.deepEqual(checkQso({ ...e, park: 'us-1234' }, [q]).check.wrong, {})
  assert.equal(checkQso({ ...e, park: 'US-1243' }, [q]).check.wrong.park, 'US-1234')
  assert.equal(checkQso(e, [q]).check.wrong.park, 'US-1234') // forgot the park
  assert.ok(checkQso(e, [{ ...q, park: undefined }]).check.valid) // a plain QSO has no park to log
  assert.match(msg.potaCq(randomOp(new Date())), /^CQ POTA/)
})

test('ops: asking for one thing', async () => {
  const { parseOver, msg, randomOp } = await import('./ops.ts')
  const asks = (t: string) => parseOver(t).asks
  for (const t of ['NAME?', 'UR NAME ?', 'PSE NAME AGN', 'NAME AGN PSE K', 'AGN NAME', 'PSE UR OP?', 'NM? NM?', 'NAME JONO UR NAME? (']) assert.deepEqual(asks(t), ['name'], t)
  assert.deepEqual(asks('PSE NAME ES QTH?'), ['name', 'qth'])
  assert.deepEqual(asks('RST? RIG? ANT? PWR? WX? CALL? PARK?'), ['rst', 'rig', 'ant', 'pwr', 'wx', 'call', 'park'])
  for (const t of ['UR RST 579 579 NAME JONO JONO QTH BRISBANE HW? K', 'W1ABC DE VK4ALE TNX FER CALL = UR 599 K', 'PSE AGN', 'RST AGN 579 579 K', 'QRZ?', 'K1A?']) assert.deepEqual(asks(t), [], t)
  assert.equal(parseOver('PSE NAME AGN').name, undefined)
  for (const t of ['NAME RPT', 'PSE RPT NAME', 'QRM PSE NAME RPT K']) assert.deepEqual([asks(t), parseOver(t).name], [['name'], undefined], t)
  for (const t of ['PSE RPT', 'RPT?', 'QRN PSE RPT']) assert.ok(parseOver(t).agn && parseOver(t).partial === undefined, t)
  for (const t of ['TNX FER RPT', 'R TNX RPT UR 579', 'UR RPT 579', 'UR RPT IS 579', 'RPT 579']) assert.ok(!parseOver(t).agn, t) // RPT as "report"
  assert.equal(parseOver('NAME JONO QTH BRISBANE K').qth, 'BRISBANE')
  for (const t of ['QTH?', 'PSE QTH AGN', 'QTH NAME?']) assert.equal(parseOver(t).qth, undefined, t)
  const op = { ...randomOp(new Date()), call: 'W1ABC', name: 'BOB', bt: true }
  assert.equal(msg.asked(op, ['name', 'rst'], '579'), 'NAME BOB BOB = UR RST 579 579 BK')
})

test('ops: a weak signal loses your report or name, less often when sent twice', async t => {
  const { copyThrough, parseOver } = await import('./ops.ts')
  const once = parseOver('UR RST 579 NAME JONO K'), twice = parseOver('UR RST 579 579 NAME JONO JONO K')
  t.mock.method(Math, 'random', () => 0.4)
  assert.deepEqual(copyThrough(once, 20), once)
  assert.deepEqual(copyThrough(once, 1).lost, ['name', 'rst'])
  assert.equal(copyThrough(once, 1).rst, undefined)
  assert.deepEqual(copyThrough(twice, 1).lost, [])
  assert.deepEqual(copyThrough(parseOver('CQ CQ DE VK4ALE K'), 1).lost, []) // nothing to lose
})

test('ops: weather fits the place, BT and slips read back cleanly', async () => {
  const { msg, parseOver, randomOp, slip, wxAt } = await import('./ops.ts')
  for (let i = 0; i < 3000; i++) {
    const d = new Date(Date.UTC(2026, i % 12, 15, i % 24))
    const [, sky, c] = /^(\w+) (-?\d+) C$/.exec(wxAt({ lat: (i % 140) - 60, lon: i % 180 }, d))!
    assert.ok(sky !== 'SNOW' || +c <= 1, `${sky} ${c}`)
    assert.ok(+c > -40 && +c < 45, c)
  }
  const bne = { lat: -27.5, lon: 153 }
  const avg = (m: number) => Array.from({ length: 200 }, () => parseInt(wxAt(bne, new Date(Date.UTC(2026, m, 15))).split(' ')[1])).reduce((a, b) => a + b) / 200
  assert.ok(avg(0) > avg(6) + 8) // January is summer down there
  const op = { ...randomOp(new Date()), name: 'BOB', bt: true }
  const info = msg.info(op, 'VK4ALE', '579', new Date())
  assert.match(info, / = UR RST 579 579 = NAME BOB BOB = QTH /)
  assert.deepEqual([parseOver(info).name, parseOver(info).rst], ['BOB', '579'])
  assert.equal(slip(info, 0), info)
  assert.equal(slip('BOSTON', 1).split(' EEE ')[1], 'BOSTON')
  assert.ok(!'BOSTON'.startsWith(slip('BOSTON', 1).split(' EEE ')[0]))
})

test('morse: a fist has its own dahs and gaps, and your speed is read from your key-down time', async () => {
  const { keyedWpm } = await import('./morse.ts')
  const u = unitSec(20)
  const heavy = timeline('TT', 20, 20, { dah: 4, gap: 0.8, jitter: 0 }).marks
  assert.ok(Math.abs(heavy[0][1] - 4 * u) < 1e-9)
  assert.ok(Math.abs(heavy[1][0] - heavy[0][1] - 2.4 * u) < 1e-9)
  const down = timeline('CQ CQ DE VK4ALE K', 13).marks.reduce((n, [a, b]) => n + b - a, 0)
  assert.ok(Math.abs(keyedWpm('CQ CQ DE VK4ALE K', down)! - 13) < 1e-6)
  assert.equal(keyedWpm('E E', 0.1), undefined)
})

test('friends: remembered once, back another day, never twice on the band', async t => {
  const { recall, remember } = await import('./friends.ts')
  const { randomOp } = await import('./ops.ts')
  const op = { ...randomOp(new Date()), call: 'VK2ABC', loc: { lat: -33, lon: 151 } }
  const friends: import('./friends.ts').Friend[] = []
  const t0 = Date.UTC(2026, 0, 10, 0)
  remember(friends, op, 'VK4ALE', 'JONO', t0)
  remember(friends, op, 'VK4ALE', undefined, t0) // a POTA contact: no name, they still have it
  assert.deepEqual(friends.map(f => [f.you, f.name]), [['VK4ALE', 'JONO']])
  t.mock.method(Math, 'random', () => 0.1)
  const nextDay = new Date(t0 + 24 * 3600e3)
  assert.equal(recall(friends, nextDay, [], 0.2)?.call, 'VK2ABC')
  assert.equal(recall(friends, nextDay, ['VK2ABC'], 0.2), undefined)
  assert.equal(recall(friends, new Date(t0 + 3600e3), [], 0.2), undefined)
  assert.equal(recall([], nextDay, [], 1), undefined)
  for (let i = 0; i < 400; i++) remember(friends, { ...op, call: `K1${i}` }, 'VK4ALE', undefined, t0)
  assert.equal(friends.length, 300)
})

test('keyer: iambic A vs B on a squeezed C', async () => {
  const { nextElement } = await import('./keyer.ts')
  // squeeze dah-first, hold for dah-dit-dah, release both during that second dah
  const squeeze = (modeB: boolean) => {
    let out = '-'
    out += nextElement('-', true, true, true, modeB) // both held: alternate
    out += nextElement('.', true, true, true, modeB)
    const tail = nextElement('-', false, false, true, modeB) // released during the dah
    return out + tail + (tail ? nextElement(tail, false, false, false, modeB) : '')
  }
  assert.equal(squeeze(true), '-.-.') // B: C
  assert.equal(squeeze(false), '-.-') // A: K, release earlier for C
  assert.equal(nextElement('', false, false, false, true), '') // nothing held, nothing sent
  assert.equal(nextElement('.', true, false, false, false), '.') // single paddle repeats
})

// audio.ts keeps the first AudioContext it makes, so the keyer tests share this one
const param = { setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {} }
const node = { gain: param, start() {}, connect: (n: unknown) => n }
const ctx = { currentTime: 0, createOscillator: () => node, createGain: () => node }
const win = new EventTarget()
const fakeBrowser = () => Object.assign(globalThis, { window: win, AudioContext: function () { return ctx } })

test('keyer: losing focus ends an open straight-key press', async () => {
  fakeBrowser()
  const { startKeyer, keyerBus } = await import('./keyer.ts')
  const sent: number[][] = []
  keyerBus.addEventListener('tx', e => sent.push((e as CustomEvent).detail))
  const key = (type: string) => win.dispatchEvent(Object.assign(new Event(type), { code: 'ControlLeft' }))
  const stop = startKeyer(() => ({ wpm: 20, keyer: 'straight' }), () => {})
  key('keydown')
  ctx.currentTime = 1
  win.dispatchEvent(new Event('blur'))
  ctx.currentTime = 2
  key('keyup') // released after coming back: already ended
  stop()
  assert.deepEqual(sent, [[0, 60], [0, 1]])
})

test('keyer: paddle bounce and early squeeze release add no elements (presses from a real trace)', async t => {
  fakeBrowser()
  const { startKeyer } = await import('./keyer.ts')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const send = (paddles: string) => {
    const events = new Map<number, [string, string][]>()
    for (const [, p, dir, ms] of paddles.matchAll(/([.-])([↓↑])(\d+)/g))
      events.set(+ms, [...(events.get(+ms) ?? []), [p, dir]])
    let out = ''
    const stop = startKeyer(() => ({ wpm: 20, keyer: 'iambicB' }), c => (out += c))
    const start = ctx.currentTime
    for (let ms = 0; ms < 2000; ms++) {
      ctx.currentTime = start + ms / 1000
      for (const [p, dir] of events.get(ms) ?? []) {
        const e = Object.assign(new Event(dir === '↓' ? 'keydown' : 'keyup'), { code: p === '.' ? 'BracketLeft' : 'BracketRight' })
        win.dispatchEvent(Object.defineProperty(e, 'timeStamp', { value: ms }))
      }
      t.mock.timers.tick(1)
    }
    stop()
    return out.trim()
  }
  assert.equal(send('.↓0 .↑299 -↓336 -↑341 -↓347 -↑373'), 'V') // was ...--
  assert.equal(send('-↓0 .↓171 -↑357 .↑368'), 'K') // was C
  assert.equal(send('-↓0 -↑5 -↓13 -↑100'), 'T') // was M
  assert.equal(send('-↓0 .↓171 -↑277 .↑299'), 'K') // mode B still finishes the K
  assert.equal(send('.↓0 .↑37 -↓37 .↓48 -↑48 .↑528'), 'L')
  assert.equal(send('-↓0 -↑80 -↓120 -↑200'), 'M') // a real second press still counts
})

test('score: open-ended, for text still scrolling in', () => {
  const s = score('CQ CQ DE K1ABC K1ABC K', 'CQ CQ DX', true)
  assert.equal(s.total, 8) // only what you've reached counts
  assert.deepEqual([s.ok, s.wrong, s.missed], [7, 1, 0])
  // skipped "CAT SAT " and carried on: counted as missed once you're past it
  const skipped = score('THE CAT SAT ON THE MAT AND THEN WENT HOME', 'THE ON THE MAT AND THEN WENT', true)
  assert.deepEqual([skipped.missed, skipped.wrong, skipped.extra], [8, 0, 0])
  assert.equal(score('ABC', '', true).total, 0)
  assert.equal(recentAccuracy(s.ops, 3), 2 / 3)
})

test('overs: split on a handover or a long pause, without a leading space', async t => {
  const { trackOvers } = await import('./band.ts')
  const { keyerBus } = await import('./keyer.ts')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const send = (s: string) => [...s].forEach(c => keyerBus.dispatchEvent(new CustomEvent('char', { detail: c })))
  const done: string[] = []
  let live = ''
  const stop = trackOvers(o => (live = o), o => done.push(o))
  send(' CQ K')
  assert.equal(live, 'CQ K')
  t.mock.timers.tick(1500)
  assert.deepEqual(done, ['CQ K'])
  send('TEST ')
  t.mock.timers.tick(4000)
  keyerBus.dispatchEvent(new CustomEvent('tx', { detail: [0, 1] })) // still keying
  t.mock.timers.tick(4000)
  assert.equal(done.length, 1)
  t.mock.timers.tick(1000)
  assert.deepEqual(done, ['CQ K', 'TEST '])
  send('E')
  stop()
  t.mock.timers.tick(5000)
  assert.equal(done.length, 2)
})

test('scales: a slip sends you back to the start of the group', () => {
  for (const c of Object.values(SCALES).join('')) assert.ok(c === ' ' || c === '\n' || MORSE[c], c)
  const g = ['EEE', 'THE', 'FOX']
  assert.deepEqual(runScale(g, 'EE E THE F'), { at: 2, n: 1, bad: false, redo: {} }) // slow letters are fine
  assert.deepEqual(runScale(g, 'EEE TI'), { at: 1, n: 0, bad: true, redo: { 1: 1 } })
  assert.deepEqual(runScale(g, 'EEE TIE THE '), { at: 2, n: 0, bad: false, redo: { 1: 1 } }) // the rest of the bad attempt is ignored
  assert.deepEqual(runScale(g, 'EEEE'), { at: 0, n: 0, bad: true, redo: { 0: 1 } }) // one too many
  assert.equal(runScale(g, 'EEE THE FOX K').at, 3)
})

test('scales: score is 10 × WPM × accuracy', () => {
  const text = SCALES.Drill.replaceAll('\n', ' ')
  const { chars } = timeline(text, 20)
  const run = { scale: 'Drill' as const, at: 0, secs: chars[chars.length - 1][2] - chars[0][2], redos: 0 }
  assert.ok(Math.abs(rate(run).wpm - 20) < 1e-9)
  assert.equal(rate(run).score, 200)
  assert.equal(rate({ ...run, redos: text.split(' ').length }).score, 100) // every group sent twice
  assert.equal(rate({ ...run, secs: run.secs * 2 }).score, 100)
})

test('cwt: on at the right hours and bands only', async () => {
  const { BANDS, cwtRange } = await import('./propagation.ts')
  const band = (n: string) => BANDS.find(b => b.name === n)!
  const on: string[] = []
  for (let h = 0; h < 7 * 24; h++) {
    const d = new Date(Date.UTC(2026, 11, 27, h, 59)) // from a Sunday
    if (cwtRange(band('40m'), d)) on.push(d.toISOString().slice(8, 13))
    for (const n of ['30m', '17m', '12m']) assert.equal(cwtRange(band(n), d), undefined)
  }
  assert.deepEqual(on, ['30T13', '30T19', '31T03', '31T07'])
  const d = new Date(Date.UTC(2026, 11, 30, 13))
  assert.deepEqual(cwtRange(band('40m'), d), [7_028_000, 7_045_000])
  assert.deepEqual(cwtRange(band('160m'), d), [1_828_000, 1_839_500])
})

test('cwt: your exchange', async () => {
  const { cwtExchange, parseOver } = await import('./ops.ts')
  const read = (t: string, name?: string) => Object.values(cwtExchange(parseOver(t).text, name))
  for (const [t, name, nr] of [
    ['JONO 1234', 'JONO', '1234'], ['W1ABC TU JONO VK4 K', 'JONO', 'VK4'], ['GM JONO JONO 12T4 12T4', 'JONO', '12T4'], ['BOB GA', 'BOB', 'GA'],
    ['R W1ABC DE VK4ALE AL CWA', 'AL', 'CWA'], ['BOB DE K', 'BOB', 'DE'], ['JONO', 'JONO', undefined], ['1234 1234', undefined, '1234'], ['DE VK4ALE VK4ALE', undefined, undefined],
  ]) assert.deepEqual(read(t!), [name, nr], t)
  assert.deepEqual(read('MA MA', 'BOB'), ['BOB', 'MA'])
  assert.deepEqual(parseOver('NR?').asks, ['nr'])
})

test('overs: contest pace needs no K', async t => {
  const { trackOvers } = await import('./band.ts')
  const { keyerBus } = await import('./keyer.ts')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const done: string[] = []
  const stop = trackOvers(() => {}, o => done.push(o), () => true)
  for (const c of 'VK4ALE') keyerBus.dispatchEvent(new CustomEvent('char', { detail: c }))
  t.mock.timers.tick(2500)
  stop()
  assert.deepEqual(done, ['VK4ALE'])
})

test('rig meters: every scale starts at 0, only goes up, and stays on the meter', () => {
  for (const [name, { sPos, poPos }] of Object.entries(RIGS)) {
    assert.equal(sPos(-140), 0, name)
    for (let dbm = -140; dbm < 20; dbm++) assert.ok(sPos(dbm) <= sPos(dbm + 1) && sPos(dbm + 1) <= 1, `${name} ${dbm} dBm`)
    for (const [a, b] of [[1, 5], [5, 20], [20, 100], [100, 500]]) assert.ok(poPos(a) >= 0 && poPos(a) <= poPos(b) && poPos(b) <= 1, `${name} ${b} W`)
  }
  // on the marks printed on the scale, in dots
  assert.equal(RIGS['IC-7100'].sPos(-73) * 120, 63)
  assert.equal(RIGS['FT-891'].sPos(-73) * 99, 51)
  assert.equal(RIGS['FT-891'].sPos(-121) * 99, 3)
  assert.equal(RIGS.KX2.sPos(-73) * 21, 9)
  assert.equal(RIGS.KX2.poPos(5) * 21, 5)
})

test('nudge: along the list, stopping at the ends', () => {
  assert.deepEqual([nudge([1, 5, 10], 5, 1), nudge([1, 5, 10], 5, -4), nudge([1, 5, 10], 10, 1)], [10, 1, 10])
})
