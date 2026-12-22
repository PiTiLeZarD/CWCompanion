import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type { Station } from './band.ts'
import { parseOver, type Qso } from './ops.ts'
import { qsoScripts } from './qso.ts'

/** The scripts, with you keying `overs` in turn. null, or none left: a timeout. An Error: the band is switched off. sent: all they keyed. */
function setup(t: TestContext, overs: (string | null | Error)[]) {
  t.mock.method(Math, 'random', () => 0.6) // a standard QSO on 20 m: info, then bye. No other hunters, no other callers.
  const s = {
    call: 'W1ABC', name: 'BOB', qth: 'BOSTON', loc: { lat: 42, lon: -71 }, watts: 100, rig: 'K3', ant: 'YAGI', park: 'US-1234',
    wpm: 20, eff: 20, lazyRst: false, dbm: -73, youDbm: -73, youSnr: 20, freq: 14_030_000,
  } as Station
  const sent: string[] = []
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
    world: { me: { lat: 40, lon: -75 }, watts: 100 } as Parameters<typeof qsoScripts>[0]['world'],
    stations: [s],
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
      return o ? parseOver(o) : null
    },
    myCall: () => 'VK4ALE',
    onQso: q => {
      if (!log.includes(q)) log.push(q)
      if (statuses.at(-1) !== q.status) statuses.push(q.status)
      told = { ...q }
    },
  })
  return { s, sent, log, statuses, ...scripts }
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
  assert.match(sent[3], /AGN|\?/)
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
