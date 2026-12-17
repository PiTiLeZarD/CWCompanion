export type Op = { t: string; y: string } // target char, typed char; '' means none

const norm = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim()

/**
 * Levenshtein alignment of target vs typed, as a list of per-character ops.
 * openEnd: typed is still in progress, so target text after the best-matching point isn't counted as missed.
 */
export function align(target: string, typed: string, openEnd = false): Op[] {
  const a = [...target], b = [...typed]
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))

  const ops: Op[] = []
  let i = a.length, j = b.length
  if (openEnd) for (let k = a.length; k >= 0; k--) if (d[k][j] < d[i][j]) i = k // ties keep the longest target prefix
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) ops.push({ t: a[--i], y: b[--j] })
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) ops.push({ t: a[--i], y: '' })
    else ops.push({ t: '', y: b[--j] })
  }
  return ops.reverse()
}

export function score(target: string, typed: string, openEnd = false) {
  const ops = align(norm(target), norm(typed), openEnd)
  let ok = 0, wrong = 0, missed = 0, extra = 0
  const misses: Record<string, number> = {}
  for (const o of ops) {
    if (o.t === o.y) ok++
    else if (!o.y) missed++
    else if (!o.t) extra++
    else wrong++
    if (o.t && o.t !== ' ' && o.t !== o.y) misses[o.t] = (misses[o.t] ?? 0) + 1
  }
  const worst = Object.entries(misses).sort((x, y) => y[1] - x[1])
  return { ops, ok, wrong, missed, extra, total: openEnd ? ops.filter(o => o.t).length : norm(target).length, accuracy: ops.length ? ok / ops.length : 0, worst }
}

export type Score = ReturnType<typeof score>

/** Accuracy over the last n characters of an alignment. */
export function recentAccuracy(ops: Op[], n: number) {
  const tail = ops.slice(-n)
  return tail.length ? tail.filter(o => o.t === o.y).length / tail.length : 0
}
