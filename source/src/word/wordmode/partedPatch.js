// @ts-check
// פסקה של Word שתמונה או מעבר עמוד שבתוכה חילקו אותה בפתיחה לכמה בלוקים (io/docx/wordpara.js). כשלא נגעו באף אחד מהם
// היא נשמרת כמו שהייתה בקובץ, עם כל מה שרושם לא מציג: צורות, SmartArt והמקום המדויק של התמונה
import { changeSig, nodeSig } from '../wordimport.js'
import { elementText } from '../../io/docx/xmltext.js'

// מעבר עמוד שבתוך תיבת טקסט אינו מחלק את הפסקה
const INNER = /<(w:drawing|w:pict|w:object|mc:AlternateContent)\b[\s\S]*?<\/\1>/g,
  BREAK = /<w:br\b[^>]*\bw:type="page"[^>]*>/g

const isBreak = n => n.type.name === 'page_break'

/** @param {any} x @param {Parted} rec @param {number} k */
const same = (x, rec, k) =>
  x.attrs.id === rec.ids[k] && nodeSig(x) === rec.sigs[k] && changeSig(x) === (rec.tcs?.[k] || '')

/** @typedef {{ ids: string[], sigs: string[], tcs?: string[], xml: string }} Parted
 * @param {import('prosemirror-model').Node} doc @param {Record<string, Parted>} [parted]
 * @returns {Map<any, { xml: string, nodes: any[] } | null>} מה לכתוב במקום כל בלוק כזה: הראשון בשם כולם, והשאר כלום */
export function partedParagraphs(doc, parted = {}) {
  const whole = new Map()
  /** @param {import('prosemirror-model').Node} parent */
  const visit = parent =>
    parent.children.forEach((n, i) => {
      const rec = parted[n.attrs.id]
      if (!rec) return n.isTextblock ? undefined : visit(n)
      const now = parent.children.slice(i, i + rec.ids.length)
      if (now.length === rec.ids.length && now.every((x, k) => same(x, rec, k)))
        now.forEach((x, k) => whole.set(x, k ? null : { xml: rec.xml, nodes: now }))
    })
  if (Object.keys(parted).length) visit(doc)
  return whole
}

/** הסימניות של כל חלקי הפסקה, כל אחת סביב החלק שלה: הפניה לעמוד של טקסט שאחרי מעבר עמוד מראה את העמוד שלו
 * @param {{ xml: string, nodes: any[] }} paragraph @param {number} head סוף המאפיינים של הפסקה, או 0 כשאין לה
 * @param {(id: string) => string[]} around פתיחה וסגירה של הסימניות לבלוק */
export function partedTargets({ xml, nodes }, head, around) {
  const end = xml.lastIndexOf('</w:p>'),
    breaks = [...xml.replace(INNER, x => ' '.repeat(x.length)).matchAll(BREAK)],
    found = breaks.length === nodes.filter(isBreak).length,
    /** @type {{ from: number, to: number, open: string, close: string }[]} */
    parts = [{ from: head || xml.indexOf('>') + 1, to: end, open: '', close: '' }]
  for (const n of nodes) {
    if (found && isBreak(n)) {
      const m = breaks[parts.length - 1]
      parts[parts.length - 1].to = m.index
      parts.push({ from: m.index + m[0].length, to: end, open: '', close: '' })
    }
    const [open, close] = around(n.attrs.id),
      part = parts[parts.length - 1]
    part.open += open
    part.close += close
  }
  let out = '',
    done = 0
  /** @param {number} at @param {string} marks @param {boolean} inRun */
  const put = (at, marks, inRun) => {
    out += xml.slice(done, at) + (inRun && marks ? splitRun(xml, at, marks) : marks)
    done = at
  }
  parts.forEach((part, i) => {
    put(part.from, part.open, i > 0)
    put(part.to, part.close, i < parts.length - 1)
  })
  return out + xml.slice(done)
}

/** סימניות לא עומדות בתוך run, ולכן הוא נסגר לפניהן ונפתח אחריהן @param {string} xml @param {number} at @param {string} marks */
function splitRun(xml, at, marks) {
  const start = Math.max(xml.lastIndexOf('<w:r>', at), xml.lastIndexOf('<w:r ', at)),
    open = /^<w:r\b[^>]*>/.exec(xml.slice(start, at))?.[0] || '<w:r>',
    rest = xml.slice(start + open.length, at)
  return '</w:r>' + marks + open + (/^<w:rPr[\s/>]/.test(rest) ? elementText(rest, 'w:rPr') : '')
}
