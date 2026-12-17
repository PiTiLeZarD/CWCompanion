export const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-',
  5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '=': '-...-', '+': '.-.-.',
  // prosigns, one placeholder character each (= and + double as BT and AR)
  '~': '...-.-', '(': '-.--.', '#': '-...-.-', '&': '.-...', '%': '-.-..-..', '{': '-.-.-', '}': '...-.',
}
export const PROSIGNS: Record<string, string> = { '~': 'SK', '(': 'KN', '=': 'BT', '+': 'AR', '#': 'BK', '&': 'AS', '%': 'CL', '{': 'KA', '}': 'VE' }

const DECODE = Object.fromEntries(Object.entries(MORSE).map(([c, s]) => [s, c]))
export const decode = (sym: string) => DECODE[sym] ?? '*'

/** Show prosigns the way operators write them: letters with a bar over them. */
export const showProsigns = (t: string) => t.replace(/[~(=+#&%{}]/g, c => [...PROSIGNS[c]].map(l => l + '\u0305').join(''))

/** Length of one dit in seconds (PARIS standard). */
export const unitSec = (wpm: number) => 1.2 / wpm

/** Farnsworth spacing unit (ARRL formula): characters at wpm, gaps stretched to reach effWpm overall. */
export function gapUnitSec(wpm: number, effWpm: number) {
  const e = Math.min(effWpm, wpm)
  return (60 * wpm - 37.2 * e) / (wpm * e) / 19
}

export type Mark = [start: number, end: number]

/** Key-down intervals (seconds from 0) for text, and when each character starts and ends. jitter randomly stretches elements and spaces, like a human fist. */
export function timeline(text: string, wpm: number, effWpm = wpm, jitter = 0) {
  const u = unitSec(wpm)
  const g = gapUnitSec(wpm, effWpm)
  const j = () => 1 + (Math.random() * 2 - 1) * jitter
  const marks: Mark[] = []
  const chars: [ch: string, start: number, end: number][] = []
  let t = 0
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') {
      chars.push([ch, t, t + 4 * g])
      t += 4 * g // 3 already added after the letter, 7 in total
      continue
    }
    const start = t
    for (const el of MORSE[ch] ?? '') {
      const d = (el === '.' ? u : 3 * u) * j()
      marks.push([t, t + d])
      t += d + u * j()
    }
    chars.push([ch, start, t - u])
    t += 3 * g - u
  }
  return { marks, chars, length: t }
}

// shortcut: fixed built-in word list, add a custom-text box when you want your own material
const WORDS = (
  'THE AND FOR ARE BUT NOT YOU ALL ANY CAN HAD HER WAS ONE OUR OUT DAY GET HAS HIM HIS HOW ' +
  'MAN NEW NOW OLD SEE TWO WAY WHO BOY DID ITS LET PUT SAY SHE TOO USE ' +
  'NAME RIG ANT WX TEMP QTH RST 5NN 599 73 88 CQ DE TU GM GA GE OM YL ES HR FB UR ' +
  'QRS QRQ QRM QRN QSB QSL QSO QRZ QRP PWR WATTS BAND DIPOLE YAGI KEY PADDLE ' +
  'SUNNY RAIN CLOUDY COLD WARM HOT SNOW WIND ' +
  'ABOUT AFTER AGAIN BEFORE GOOD GREAT HOUSE LITTLE NEVER PEOPLE PLACE RADIO RIGHT ' +
  'SOUND STILL THANKS THINK WHERE WORLD WRITE YEARS CLUB SKCC CWOPS HAM'
).split(' ')

export const randomText = (n: number) =>
  Array.from({ length: n }, () => WORDS[Math.floor(Math.random() * WORDS.length)]).join(' ')
