// @ts-check
// רוחב הטור במסמך Word, כדי שרוחב של תמונה באחוזים יתאים למקום שבו היא עומדת.
import { attr, child } from './parts.js'

/** @param {Document} main document.xml @param {Node} node @param {number} textW רוחב הטקסט ב־EMU */
export function sectionRoom(main, node, textW) {
  // המאפיינים של מקטע כתובים בסופו: ה־sectPr הראשון שאחרי התמונה
  const sect = Array.from(main.getElementsByTagNameNS('*', 'sectPr')).find(
    s => node.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING
  )
  const cols = child(sect, 'cols'),
    count = Number(attr(cols, 'num')) || 1
  if (count < 2 || /^(0|false)$/.test(attr(cols, 'equalWidth') || '')) return textW
  const space = (Number(attr(cols, 'space')) || 720) * 635
  return Math.max(textW / 10, (textW - space * (count - 1)) / count)
}
