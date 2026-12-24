import { onAir, pick, wxAt, type Op } from './ops.ts'

/** Someone who logged you: the call and name they have for you, and when (ms). */
export type Friend = { op: Op; you: string; name?: string; last: number }

const MAX = 300
const AWAY_MS = 12 * 3600e3 // once worked, you don't run into them again the same evening

/** They logged you. Newest last; the ones you haven't worked for longest are forgotten. */
export function remember(friends: Friend[], op: Op, you: string, name: string | undefined, now: number) {
  const i = friends.findIndex(f => f.op.call === op.call)
  const old = i < 0 ? undefined : friends.splice(i, 1)[0]
  friends.push({ op, you, name: name ?? (old?.you === you ? old.name : undefined), last: now })
  friends.splice(0, friends.length - MAX)
}

/** Maybe someone you've worked before. chance: per friend. taken: calls already on the band. */
export function recall(friends: Friend[], d: Date, taken: string[], chance: number): Op | undefined {
  const around = friends.filter(f => d.getTime() - f.last > AWAY_MS && !taken.includes(f.op.call) && Math.random() < onAir(f.op.loc, d))
  if (Math.random() >= Math.min(0.3, chance * around.length)) return undefined
  const { op } = pick(around)
  return { ...op, wx: wxAt(op.loc, d) }
}
