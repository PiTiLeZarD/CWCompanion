import { timeline, type Mark } from './morse.ts'

let ctx: AudioContext | undefined
let osc: OscillatorNode

export function audio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    osc = ctx.createOscillator()
    osc.start()
  }
  // browsers start audio suspended until a user gesture; every key/click retries
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export const now = () => audio().currentTime
export const setFreq = (hz: number) => {
  audio()
  osc.frequency.value = hz
}

const RAMP = 0.005 // ~5 ms rise/fall, avoids key clicks

/** Schedules key-down marks (relative to t0) on a 0..1 gain. */
export function keyMarks(p: AudioParam, marks: Mark[], t0: number) {
  for (const [a, b] of marks) {
    p.setTargetAtTime(1, t0 + a, RAMP / 3)
    p.setTargetAtTime(0, t0 + b, RAMP / 3)
  }
}

/** An independently keyed tone, so the sidetone never cuts the playback off (and vice versa). */
export function voice() {
  let g: GainNode | undefined
  const gain = () => {
    if (!g) {
      const c = audio()
      g = c.createGain()
      g.gain.value = 0
      osc.connect(g).connect(c.destination)
    }
    return g.gain
  }
  return {
    on: (t: number) => gain().setTargetAtTime(0.5, t, RAMP / 3),
    off: (t: number) => gain().setTargetAtTime(0, t, RAMP / 3),
    silence: () => {
      const p = gain()
      p.cancelScheduledValues(0)
      p.setValueAtTime(0, now())
    },
  }
}

const player = voice()
export const stopPlayback = () => player.silence()

/** Schedules the whole text as Morse; returns its length in seconds. */
export function play(text: string, wpm: number, effWpm: number) {
  player.silence()
  const { marks, length } = timeline(text, wpm, effWpm)
  const t0 = now() + 0.3
  for (const [a, b] of marks) {
    player.on(t0 + a)
    player.off(t0 + b)
  }
  return length
}
