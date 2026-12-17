import { PROSIGNS } from './morse.ts'

/** Text with prosigns drawn as overlined letters. CSS overline, not combining marks, so the bar sits level over every letter. */
export default function Prosigns({ text }: { text: string }) {
  return <>{[...text].map((c, i) => (PROSIGNS[c] ? <span key={i} className="prosign">{PROSIGNS[c]}</span> : c))}</>
}
