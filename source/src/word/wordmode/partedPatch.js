// @ts-check
// פסקה של Word שתמונה או מעבר עמוד שבתוכה חילקו אותה בפתיחה לכמה בלוקים (io/docx/wordpara.js). כשלא נגעו באף אחד מהם
// היא נשמרת כמו שהייתה בקובץ, עם כל מה שרושם לא מציג: צורות, SmartArt והמקום המדויק של התמונה
import { nodeSig } from '../wordimport.js'

/** @typedef {{ ids: string[], sigs: string[], xml: string }} Parted
 * @param {import('prosemirror-model').Node} doc @param {Record<string, Parted>} [parted]
 * @returns {Map<any, string>} מה לכתוב במקום כל בלוק כזה: הראשון בשם כולם, והשאר כלום */
export function partedParagraphs(doc, parted = {}) {
  const whole = new Map()
  /** @param {import('prosemirror-model').Node} parent */
  const visit = parent =>
    parent.children.forEach((n, i) => {
      const rec = parted[n.attrs.id]
      if (!rec) return n.isTextblock ? undefined : visit(n)
      const now = parent.children.slice(i, i + rec.ids.length)
      if (now.length === rec.ids.length && now.every((x, k) => x.attrs.id === rec.ids[k] && nodeSig(x) === rec.sigs[k]))
        now.forEach((x, k) => whole.set(x, k ? '' : rec.xml))
    })
  if (Object.keys(parted).length) visit(doc)
  return whole
}
