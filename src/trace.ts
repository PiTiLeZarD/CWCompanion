import { audio } from './audio.ts'

// Session trace: what you keyed, how each over was read, and what every nearby station did. Copied from the Radio tab.
const lines: string[] = []
let day = ''

export function trace(msg: string) {
  const iso = new Date().toISOString()
  if (iso.slice(0, 10) !== day) lines.push(`---- ${(day = iso.slice(0, 10))} UTC ----`)
  lines.push(`${iso.slice(11, 23)} ${msg}`)
  if (lines.length > 5000) lines.shift()
}

export function traceText() {
  const c = audio()
  const ms = (s: number | undefined) => Math.round((s ?? 0) * 1000)
  return [`audio latency: base ${ms(c.baseLatency)} ms, output ${ms(c.outputLatency)} ms`, ...lines].join('\n')
}
