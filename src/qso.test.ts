import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type { Station } from './band.ts'
import type { Friend } from './friends.ts'
import { parseOver, type Over, type Qso } from './ops.ts'
import { qsoScripts } from './qso.ts'

/** The scripts, with you keying `overs` in turn. null, or none left: a timeout. An Error: the band is switched off. sent: all they keyed. */
function setup(t: TestContext, overs: (string | null | Error | Over)[], yourWpm?: number) {
  t.mock.method(Math, 'random', () => 0.6) // a standard QSO on 20 m: info, then bye. No other hunters, no other callers.
  const s = {
    call: 'W1ABC', name: 'BOB', qth: 'BOSTON', loc: { lat: 42, lon: -71 }, watts: 100, rig: 'K3', ant: 'YAGI', park: 'US-1234',
    wpm: 20, eff: 20, lazyRst: false, dbm: -73, youDbm: -73, youSnr: 20, freq: 14_030_000,
  } as Station
  const sent: string[] = []
  const friends: Friend[] = []
  const log: Qso[] = [] // one entry per QSO, however often it's updated
  const statuses: string[] = []
  let told: Qso | undefined // the QSO as last announced
  const allTold = () => assert.deepEqual(told, log.at(-1), 'a change to the QSO was not announced')
  const key = async (_: Station, text: string) => {
    allTold()
    sent.push(text)
  }
  const scripts = qsoScripts({
    plan: { name: '20m' } as Parameters<typeof qsoScripts>[0]['plan'],
    world: { me: { lat: 40, lon: -75 }, watts: 100, friends } as unknown as Parameters<typeof qsoScripts>[0]['world'],
    stations: [s],
    newOp: () => assert.fail('nobody else on the band'),
    addStation: () => assert.fail('nobody else on the band'),
    remove: () => {},
    sleep: async () => {},
    run: () => {},
    send: key,
    say: key,
    waitUser: async () => {
      allTold()
      const o = overs.shift()
      if (o instanceof Error) throw o
      const over = typeof o === 'string' ? parseOver(o) : (o ?? null)
      if (s.you && over?.de && over.de !== s.call) s.you = over.de // you corrected your call, as in band.ts
      return over
    },
    yourWpm: () => yourWpm,
    myCall: () => 'VK4ALE',
    onQso: q => {
      if (!log.includes(q)) log.push(q)
      if (statuses.at(-1) !== q.status) statuses.push(q.status)
      told = { ...q }
    },
  })
  s.op = { ...s }
  return { s, sent, friends, log, statuses, ...scripts }
}

const REPORT = 'W1ABC DE VK4ALE UR RST 579 579 NAME JONO JONO QTH BRISBANE W1ABC DE VK4ALE ('

test('qso: a normal contact, from their CQ to both logs', async t => {
  const { s, sent, log, statuses, cqer } = setup(t, ['W1ABC DE VK4ALE K', REPORT, 'TU 73 DE VK4ALE ~'])
  await cqer(s)
  assert.match(sent[0], /^CQ .*W1ABC/)
  assert.match(sent[1], /^VK4ALE DE W1ABC .* UR RST 599 599 NAME BOB BOB QTH BOSTON/)
  assert.match(sent[2], /TNX FER QSO JONO 73/)
  assert.equal(sent[3], 'E E')
  assert.match(sent[4], /^CQ /) // back to calling
  assert.deepEqual(log, [{ call: 'W1ABC', sent: '579', rcvd: '599', name: 'BOB', qth: 'BOSTON', status: 'logged', wpm: 20, you: 'VK4ALE' }])
  assert.deepEqual(statuses, ['open', 'logged'])
  assert.equal(s.you, undefined)
})

test('qso: retries, they repeat the same over on AGN and ask again when they copied nothing', async t => {
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', 'PSE AGN', 'E T', 'QRS PSE', REPORT, '73'])
  await cqer(s)
  const info = sent[1]
  assert.match(info, /NAME BOB/)
  assert.equal(sent[2], info)
  assert.match(sent[3], /AGN|RPT|\?/)
  assert.equal(sent[4], info)
  assert.equal(s.wpm, 14) // and slower, as asked
  assert.match(sent[5], /TNX FER QSO/)
  assert.equal(log[0].status, 'logged')
})

test('qso: VK4ALE QRS PSE slows them down while they call you, and mid-QSO', async t => {
  const { s, sent, log, responder } = setup(t, ['VK4ALE QRS PSE', REPORT, 'W1ABC DE VK4ALE QRS PSE K', 'E E'])
  s.you = 'VK4ALE'
  s.wpm = 26
  await responder(s)
  assert.match(sent[1], /DE W1ABC/) // their call again, slower
  assert.equal(sent[3], sent[2]) // the same over again
  assert.equal(s.wpm, 14) // twice, 6 wpm each
  assert.equal(log[0].status, 'logged')
})

test('qso: timeout, they answer your CQ, prompt you once, then give up', async t => {
  const { s, sent, log, statuses, responder } = setup(t, [REPORT, null, null])
  s.you = 'VK4ALE'
  await responder(s)
  assert.equal(sent.length, 3)
  assert.match(sent[0], /DE W1ABC/) // their call
  assert.match(sent[1], /NAME BOB/)
  assert.equal(sent[2], 'VK4ALE ?')
  assert.equal(log.length, 1)
  assert.deepEqual(statuses, ['open', 'abandoned'])
  assert.equal(s.you, undefined)
})

test('qso: switching the band off mid-QSO abandons it', async t => {
  const { s, statuses, cqer } = setup(t, ['W1ABC DE VK4ALE K', new Error('off')])
  await assert.rejects(cqer(s), /off/)
  assert.deepEqual(statuses, ['open', 'abandoned'])
})

test('qso: POTA, you hunt an activator', async t => {
  const { s, sent, log, activator } = setup(t, ['VK4ALE', 'BK TU UR 559 559 73 BK'])
  await activator(s)
  assert.match(sent[0], /^CQ POTA/)
  assert.match(sent[1], /^VK4ALE .*5NN/)
  assert.match(sent[2], /TU/)
  assert.deepEqual(log, [{ call: 'W1ABC', sent: '559', rcvd: '5NN', name: '', qth: '', park: 'US-1234', status: 'logged', wpm: 20, you: 'VK4ALE' }])
})

test('qso: POTA, a hunter works you', async t => {
  const { s, sent, log, hunter } = setup(t, ['W1ABC UR 559 559 BK'])
  await hunter(s)
  assert.match(sent[0], /W1ABC/)
  assert.match(sent[1], /5NN/)
  assert.deepEqual(log, [{ call: 'W1ABC', sent: '559', rcvd: '5NN', name: '', qth: '', status: 'logged', wpm: 20, you: 'VK4ALE' }])
})

test('qso: you ask for one thing, they send just that and wait', async t => {
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', 'NAME?', 'PSE QTH AGN', 'RIG?', REPORT, '73'])
  await cqer(s)
  assert.deepEqual(sent.slice(2, 5), ['NAME BOB BOB BK', 'QTH BOSTON BOSTON BK', 'RIG K3 K3 BK'])
  assert.match(sent[5], /TNX FER QSO JONO/)
  assert.equal(log[0].status, 'logged')
})

test('qso: they missed your report and name, ask for them, and take a bare answer', async t => {
  const o = { ...parseOver(REPORT), rst: undefined, name: undefined, lost: ['rst', 'name'] as Over['lost'] }
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', o, 'R 579 579 JONO JONO BK', '73'])
  await cqer(s)
  assert.match(sent[2], /RST ES NAME/)
  assert.match(sent[3], /TNX FER QSO JONO 73/)
  assert.deepEqual([log[0].sent, log[0].status], ['579', 'logged'])
})

test('qso: they come down to your speed, not up to it', async t => {
  const slow = setup(t, ['W1ABC DE VK4ALE K', REPORT, '73'], 13)
  await slow.cqer(slow.s)
  assert.deepEqual([slow.s.wpm, slow.log[0].wpm, slow.friends[0].op.wpm], [13, 13, 20]) // remembered at their own speed
  // a guess, not a readout: it depends on the op
  for (const [luck, wpm] of [[0, 14], [0.84, 18]]) {
    const guess = setup(t, [null, null], 16)
    t.mock.method(Math, 'random', () => luck)
    guess.s.you = 'VK4ALE'
    await guess.responder(guess.s)
    assert.equal(guess.s.wpm, wpm)
  }
  const fast = setup(t, ['W1ABC DE VK4ALE K', REPORT, '73'], 30)
  await fast.cqer(fast.s)
  assert.equal(fast.s.wpm, 20)
})

test('qso: they know you the second time, under the same call only', async t => {
  const { s, sent, friends, responder } = setup(t, [REPORT, '73', 'W1ABC DE VK4ALE UR 579 579 QTH BRISBANE K', '73', REPORT.replaceAll('VK4ALE', 'VK2XYZ'), '73'])
  s.you = 'VK4ALE'
  await responder(s)
  assert.deepEqual(friends.map(f => [f.op.call, f.you, f.name]), [['W1ABC', 'VK4ALE', 'JONO']])
  const again = sent.length
  s.you = 'VK4ALE'
  await responder(s)
  assert.match(sent[again + 1], /G[MAE] JONO TNX AGN UR RST 599 599 NAME BOB QTH BOSTON HW/)
  assert.match(sent[again + 2], /^TU JONO 73/) // your name, though you didn't send it
  const other = sent.length
  s.you = 'VK2XYZ'
  await responder(s)
  assert.doesNotMatch(sent[other + 1], /TNX AGN/)
})

test('qso: RPT asks for a repeat, whatever the conditions', async t => {
  for (const x of ['PSE RPT', 'RPT?', 'QRM PSE RPT', 'QSB QSB PSE RPT K']) {
    const { s, sent, cqer } = setup(t, ['W1ABC DE VK4ALE K', x, REPORT, '73'])
    await cqer(s)
    assert.equal(sent[2], sent[1], x)
  }
  const pota = setup(t, ['VK4ALE', 'PSE RPT', 'UR 559 559 BK'])
  await pota.activator(pota.s)
  assert.equal(pota.sent[2], pota.sent[1])
})

test('qso: a weak copy of your call, they send back the part they got', async t => {
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', 'DE VK4ALE VK4ALE', REPORT, '73', 'W1ABC DE VK4ALE K', null])
  s.youSnr = 2
  await cqer(s)
  assert.equal(sent[1], 'VK4?')
  assert.match(sent[2], /VK4ALE UR 399/) // then the QSO goes on
  assert.equal(log.length, 1) // the second time you never repeated it: no QSO
  assert.equal(log[0].status, 'logged')
  assert.equal(s.you, undefined)
})

test('qso: a busted call is corrected, theirs and yours', async t => {
  const theirs = setup(t, ['W1ABD DE VK4ALE K', REPORT, '73'])
  await theirs.cqer(theirs.s)
  assert.match(theirs.sent[1], /^DE W1ABC W1ABC VK4ALE DE W1ABC/)
  assert.doesNotMatch(theirs.sent[2], /^DE/) // you got it right this time

  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALF K', 'DE VK4ALE VK4ALE', REPORT, '73'])
  await cqer(s)
  assert.match(sent[1], /^VK4ALF DE W1ABC/)
  assert.equal(sent[2], sent[1].replaceAll('VK4ALF', 'VK4ALE'))
  assert.equal(log[0].you, 'VK4ALE')
})

test('qso: too fast for them, they ask for QRS once', async t => {
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', REPORT, REPORT, '73'], 30)
  await cqer(s)
  assert.match(sent[2], /QRS/)
  assert.match(sent[3], /TNX FER QSO JONO/)
  assert.equal(log[0].status, 'logged')
})

test('qso: they missed your QTH, and a bare answer is not taken for your name', async t => {
  const o = { ...parseOver('W1ABC DE VK4ALE UR 579 579 QTH BRISBANE K'), qth: undefined, lost: ['qth'] as Over['lost'] }
  const { s, sent, log, cqer } = setup(t, ['W1ABC DE VK4ALE K', o, 'BRISBANE BRISBANE BK', '73'])
  await cqer(s)
  assert.match(sent[2], /QTH/)
  assert.match(sent[3], /TNX FER QSO OM/)
  assert.equal(log[0].status, 'logged')
})

const CWT = Date.UTC(2026, 11, 30, 13, 30) // a Wednesday

test('cwt: you answer a CQ, with no DE, report or K', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: CWT })
  const { s, sent, log, friends, cwtRunner } = setup(t, ['VK4ALE', 'NR?', 'JONO', 'VK4 VK4'])
  await cwtRunner(s)
  const nr = log[0].rcvd
  assert.match(nr, /^\d+$/)
  assert.match(sent[0], /CWT.* W1ABC/)
  assert.deepEqual(sent.slice(1, 4), [`VK4ALE BOB ${nr}`, `NR ${nr} ${nr} BK`, 'NR?'])
  assert.match(sent[4], /TU.* W1ABC/)
  assert.deepEqual(log, [{ call: 'W1ABC', sent: 'VK4', rcvd: nr, name: 'BOB', qth: '', status: 'logged', wpm: 30, you: 'VK4ALE' }])
  assert.deepEqual([friends[0].name, friends[0].op.wpm], ['JONO', 20]) // remembered at their everyday speed
})

test('cwt: you run, they call you', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: CWT })
  const { s, sent, log, hunter } = setup(t, ['W1ABC JONO 1234', 'AGN?'])
  await hunter(s, true)
  assert.match(sent[0], /W1ABC/)
  assert.match(sent[1], new RegExp(`BOB ${log[0].rcvd}$`))
  assert.equal(sent[2], sent[1])
  assert.deepEqual([log[0].sent, log[0].name, log[0].status], ['1234', 'BOB', 'logged'])
})

test('cwt: a corrected call, silence, and the end of the hour', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: CWT })
  const fixed = setup(t, ['VK4ALF', 'DE VK4ALE', 'JONO 1234'])
  await fixed.cwtRunner(fixed.s)
  assert.equal(fixed.sent[2], fixed.sent[1].replace('VK4ALF', 'VK4ALE'))
  assert.equal(fixed.log[0].you, 'VK4ALE')
  const gone = setup(t, ['VK4ALE', null, null])
  await gone.cwtRunner(gone.s)
  assert.equal(gone.log[0].status, 'abandoned')
  t.mock.timers.setTime(CWT + 1800e3)
  const over = setup(t, [])
  await over.cwtRunner(over.s)
  assert.deepEqual(over.sent, [])
})
