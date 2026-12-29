import { timeline } from './morse.ts'

// CW Academy "Daily Morse Code 'Scales'" by Bob Carter WR7Q, Nov 2018. SK is '~' here; the sheet writes it as '*'.
const FOX = 'THE QUICK BROWN FOX JUMPED OVER THE LAZY DOGS BACK 7 0 3 6 4 5 1 2 8 9'
export const SCALES = {
  'Warm up': `EEEEE TTTTT IIIII MMMMM SSSSS OOOOO HHHHH 00000 55555
AAAAA NNNNN UUUUU DDDDD VVVVV BBBBB 44444 66666
ABCDEF GHIJK LMNOP QRSTU VWXYZ 12345 67890 / , . ?
${FOX}`,
  Exercise: `AAAAA BBBBB CCCCC DDDDD EEEEE FFFFF GGGGG HHHHH IIIII JJJJJ
KKKKK LLLLL MMMMM NNNNN OOOOO PPPPP QQQQQ RRRRR
SSSSS TTTTT UUUUU VVVVV WWWWW XXXXX YYYYY ZZZZZ
11111 22222 33333 44444 55555 66666 77777 88888 99999 00000`,
  Drill: `${FOX}
${FOX}
BENS BEST BENT WIRE/5 BENS BEST BENT WIRE/5 BENS BEST BENT WIRE/5
///// ,,,,, ..... ????? ~~~~~ +++++ =====`,
}
export type Scale = keyof typeof SCALES

/** A finished scale. at: when it ended (epoch ms). secs: from the first decoded character to the last. redos: slips in total. */
export type Run = { scale: Scale; at: number; secs: number; redos: number }

/** wpm: the scale's own length over the time you took, so redos and pauses slow it. accuracy: clean groups over attempts. 20 WPM without a slip scores 200. */
export function rate({ scale, secs, redos }: Run) {
  const text = SCALES[scale].replaceAll('\n', ' ')
  const groups = text.split(' ').length
  const wpm = timeline(text.slice(1), 1).length / secs // the clock starts once the first character is in
  const accuracy = groups / (groups + redos)
  return { wpm, accuracy, score: Math.round(10 * wpm * accuracy) }
}

/**
 * Where you are in a scale: `at` is the current group, `n` how many of its characters are sent, `redo` the slips per group index.
 * A wrong or extra character sends you back to the start of the group. The rest of that attempt is ignored until you pause (a space).
 * Other spaces don't matter, so you can take your time between letters.
 */
export function runScale(groups: string[], sent: string) {
  let at = 0, n = 0, bad = false, prev = ' '
  const redo: Record<number, number> = {}
  for (const c of sent) {
    if (at === groups.length) break
    if (c === ' ') bad = false
    else if (!bad) {
      if (c === groups[at][n]) {
        if (++n === groups[at].length) {
          at++
          n = 0
        }
      } else {
        if (n === 0 && at > 0 && prev !== ' ') at-- // one too many on the group just finished
        redo[at] = (redo[at] ?? 0) + 1
        n = 0
        bad = true
      }
    }
    prev = c
  }
  return { at, n, bad, redo }
}
