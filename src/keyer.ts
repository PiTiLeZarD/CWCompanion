import { now, voice } from './audio.ts'
import { decode, showProsigns, unitSec } from './morse.ts'
import { trace } from './trace.ts'

export type KeyerMode = 'iambicA' | 'iambicB' | 'straight'

// VBand USB adapters (and the Pico clones) send Left/Right Ctrl; some adapters and keyboard users use [ and ].
const DIT = ['ControlLeft', 'BracketLeft']
const DAH = ['ControlRight', 'BracketRight']

/** Everything the operator sends: 'char' (decoded, detail = string) and 'tx' (key-down, detail = [t0, t1] on the audio clock). */
export const keyerBus = new EventTarget()
const tx = (t0: number, t1: number) => keyerBus.dispatchEvent(new CustomEvent('tx', { detail: [t0, t1] }))

// a paddle that closes again this soon after opening is contact bounce, not a second press (bounces seen: up to 16 ms)
const BOUNCE_MS = 20

const opposite = (el: string) => (el === '.' ? '-' : '.')

/**
 * The next element of an iambic keyer. d/h: dit/dah paddle held or tapped since the last element.
 * Mode B: if both paddles were squeezed during the last element, one opposite element follows after release
 * (squeeze for C, let go during the second dah, and the final dit comes by itself).
 */
export function nextElement(last: string, d: boolean, h: boolean, squeezed: boolean, modeB: boolean) {
  if (d && h) return last ? opposite(last) : '.'
  if (d) return '.'
  if (h) return '-'
  return modeB && squeezed && last ? opposite(last) : ''
}

/** Iambic A/B (with paddle memory) or straight-key keyer with sidetone and a decoder. */
export function startKeyer(get: () => { wpm: number; keyer: KeyerMode }, onCharCb: (c: string) => void) {
  const onChar = (c: string) => {
    onCharCb(c)
    keyerBus.dispatchEvent(new CustomEvent('char', { detail: c }))
  }
  const sidetone = voice()
  let ditDown = false, dahDown = false, ditMem = false, dahMem = false
  let busy = false, squeezed = false, last = '', sym = '', nextT = 0, elT = 0 // elT: when the current element starts
  const upAt = { '.': -Infinity, '-': -Infinity } // when each paddle last opened (event time, ms)
  let downAt = -1 // when the straight key went down; -1 while it's up (0 is a real time: the audio clock starts there)
  let gaps: number[] = []
  // for the trace: silence before this letter (in units), its first key-down, and paddle presses/releases since the last letter
  let lastEnd = 0, gapU = 0, letterT = 0, cfg = ''
  let presses: [string, number][] = []
  const letterAt = (t: number) => {
    gapU = (t - lastEnd) / unitSec(get().wpm)
    letterT = t
  }
  const traceLetter = () => {
    const { wpm, keyer } = get()
    if (`${keyer} ${wpm}` !== cfg) trace(`keyer ${(cfg = `${keyer} ${wpm}`)} wpm`)
    const p = presses.map(([k, t]) => k + Math.round((t - letterT) * 1000)).join(' ')
    trace(`key ${sym} → ${showProsigns(decode(sym))}  after ${gapU > 20 ? 'long' : gapU.toFixed(1) + 'u'} silence  paddles(ms) ${p}`)
    presses = []
  }
  const unitMs = () => unitSec(get().wpm) * 1000
  // word space after 5 units of silence: halfway between a letter gap (3) and a word gap (7) at your sending speed.
  // Farnsworth is for listening only; scaling this by it merged properly spaced words.
  const wordMs = () => 5 * unitMs()

  const clearGaps = () => {
    gaps.forEach(clearTimeout)
    gaps = []
  }
  let spaced = true // the word space after the last letter has been emitted
  const flushLetter = () => {
    if (sym) {
      traceLetter()
      onChar(decode(sym))
    }
    sym = ''
  }
  const flushWord = () => {
    if (!spaced) onChar(' ')
    spaced = true
  }
  // silence after the last element ends: first emit the letter, then a word space
  const scheduleGaps = (letterMs: number, wordMs: number) => {
    spaced = false
    const due = performance.now() + letterMs
    gaps.push(
      setTimeout(() => {
        const late = performance.now() - due
        if (late > 20) trace(`letter timer ran ${Math.round(late)} ms late (browser busy)`)
        flushLetter()
      }, letterMs),
      setTimeout(flushWord, wordMs),
    )
  }
  // a new element starts at audio time t: settle the gaps from the audio clock, in case the browser was too busy to run the timers
  const settle = (t: number) => {
    const silence = (t - lastEnd) / unitSec(get().wpm)
    if (silence >= 2.5) flushLetter()
    if (silence >= 5) flushWord()
    clearGaps()
  }

  // called one unit after each element ends (i.e. after the inter-element space)
  function next() {
    // the browser was busy and woke the keyer late: the gap you hear stretches
    if (busy && now() - nextT > 0.01) trace(`keyer woke ${Math.round((now() - nextT) * 1000)} ms late (browser busy)`)
    const d = ditMem || ditDown
    const h = dahMem || dahDown
    ditMem = dahMem = false
    const el = nextElement(last, d, h, squeezed, get().keyer === 'iambicB')
    squeezed = ditDown && dahDown
    if (!el) {
      busy = false
      last = ''
      scheduleGaps(1.5 * unitMs(), wordMs() - unitMs()) // one unit of silence has already passed
      return
    }
    const u = unitSec(get().wpm)
    const len = el === '.' ? 1 : 3
    const t = Math.max(now(), nextT)
    settle(t)
    busy = true
    last = el
    elT = t
    if (!sym) letterAt(t)
    sym += el
    lastEnd = t + len * u
    sidetone.on(t)
    sidetone.off(t + len * u)
    tx(t, t + len * u)
    nextT = t + (len + 1) * u
    // wake a little early; the audio itself is scheduled on the audio clock so stays exact
    setTimeout(next, Math.max(0, (nextT - now()) * 1000 - 15))
  }

  const releaseStraight = () => {
    if (downAt < 0) return // already ended by a blur
    const t = now()
    sidetone.off(t)
    tx(downAt, t)
    lastEnd = t
    sym += t - downAt < 2 * unitSec(get().wpm) ? '.' : '-'
    downAt = -1
    scheduleGaps(2.5 * unitMs(), wordMs())
  }

  function onKey(e: KeyboardEvent) {
    const isDit = DIT.includes(e.code)
    if (!isDit && !DAH.includes(e.code)) return
    e.preventDefault()
    const down = e.type === 'keydown'
    if (down && e.repeat) return
    presses.push([(isDit ? '.' : '-') + (down ? '↓' : '↑'), now()])
    // how long the browser sat on this paddle event before the keyer saw it
    const lag = performance.now() - e.timeStamp
    if (lag > 20) trace(`paddle event reached the keyer ${Math.round(lag)} ms late (browser busy)`)

    if (get().keyer === 'straight') {
      if (down) {
        downAt = now()
        settle(downAt)
        if (!sym) letterAt(downAt)
        sidetone.on(downAt)
        tx(downAt, downAt + 60) // until released
      } else releaseStraight()
      return
    }

    const paddle = isDit ? '.' : '-'
    const pressed = down && e.timeStamp - upAt[paddle] >= BOUNCE_MS
    if (!down) upAt[paddle] = e.timeStamp
    if (isDit) {
      ditDown = down
      if (pressed) ditMem = true
    } else {
      dahDown = down
      if (pressed) dahMem = true
    }
    if (ditDown && dahDown) squeezed = true
    // next() runs ~15 ms early: a squeeze let go before the element really starts isn't a squeeze during it
    else if (now() < elT) squeezed = false
    // the browser's own Ctrl state disagrees with ours: a press or release never reached the keyer
    if (e.code.startsWith('Control') && e.ctrlKey !== (ditDown || dahDown))
      trace(`missed a paddle event: browser says Ctrl is ${e.ctrlKey ? 'down' : 'up'}, keyer has dit ${ditDown ? 'down' : 'up'}, dah ${dahDown ? 'down' : 'up'}`)
    if (down && !busy) next()
  }

  // a key released while the window is unfocused never sends keyup: don't leave a paddle or the transmitter stuck
  const onBlur = () => {
    ditDown = dahDown = ditMem = dahMem = squeezed = false
    releaseStraight()
    sidetone.silence()
  }

  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)
  window.addEventListener('blur', onBlur)
  return () => {
    onBlur()
    clearGaps() // after onBlur, which may schedule some
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('keyup', onKey)
    window.removeEventListener('blur', onBlur)
  }
}
