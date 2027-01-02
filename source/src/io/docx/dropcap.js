// @ts-check
// האות הפותחת בקובץ: w:framePr עם w:dropCap
import { attr, child } from './parts.js'

/** @param {any} props ה־pPr של הפסקה @returns {{ lines: number, margin?: true } | null} */
export function readCap(props) {
  const frame = child(props, 'framePr'),
    kind = attr(frame, 'dropCap')
  if (kind !== 'drop' && kind !== 'margin') return null
  const lines = Math.max(1, Math.min(10, parseInt(attr(frame, 'lines')) || 1))
  return kind === 'margin' ? { lines, margin: true } : { lines }
}

/** @param {any} cap */
export const capXml = cap =>
  cap
    ? `<w:framePr w:dropCap="${cap.margin ? 'margin' : 'drop'}" w:lines="${cap.lines}" w:wrap="around" w:vAnchor="text" w:hAnchor="${cap.margin ? 'page' : 'text'}"/>`
    : ''
