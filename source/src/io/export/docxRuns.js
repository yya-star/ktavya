// @ts-check
import { X } from './xmlesc.js'
import { wordColor, writeHighlight } from '../highlight.js'
import { runsOf } from './runtext.js'
import { lookProps } from './docxlook.js'
import { fxRunProps, RPR_KEYS } from '../../doc/runfx.js'
import { textStyleId } from './docxtextstyles.js'
import { textStyleOf } from '../../doc/textstyles.js'

export function wordRuns(meta, mf) {
  // כל מאפיין פעם אחת ובסדר של סכמת Word (ECMA-376 CT_RPr), בלי כפילויות (b מסימון וגם מהכותרת)
  const RPR_ORDER = RPR_KEYS // גם caps, dstrike, vanish (doc/runfx.js)
  function rPr(marks, extra = {}) {
    const r = { rtl: '<w:rtl/>' }
    // הגופן והגודל של הפסקה נכתבים על הריצה, ולכן לא נכתבים כשסגנון הטקסט קובע אותם
    const styleId = textStyleOf(marks),
      own = styleId ? meta.styles.wchars?.[styleId] : null
    let font = own?.font ? null : extra.font,
      size = own?.size ? null : extra.size
    if (extra.look) Object.assign(r, lookProps(extra.look, size || 12))
    if (own) r.rStyle = `<w:rStyle w:val="${X(textStyleId(styleId))}"/>`
    for (const m of marks) {
      const t = m.type.name
      if (t === 'bold' || t === 'dibur') r.b = '<w:b/><w:bCs/>'
      if (t === 'italic') r.i = '<w:i/><w:iCs/>'
      if (t === 'sup') r.vertAlign = '<w:vertAlign w:val="superscript"/>'
      if (t === 'sub') r.vertAlign = '<w:vertAlign w:val="subscript"/>'
      if (t === 'color' && wordColor(m.attrs.color)) r.color = `<w:color w:val="${wordColor(m.attrs.color)}"/>`
      if (t === 'highlight') writeHighlight(r, m.attrs.color)
      if (t === 'font') font = m.attrs.family
      if (t === 'size') size = m.attrs.pt
      if (t === 'scale') size = ((size || own?.size || meta.styles.para.body?.size || 12) * m.attrs.pct) / 100
      if (t === 'spaced') r.spacing = '<w:spacing w:val="40"/>'
      if (t === 'rashi' || t === 'inline_note') {
        font = meta.styles.chars.rashi.font || font
        size = (size || 12) * 0.85
      }
      if (t === 'source') size = (size || 12) * 0.85
    }
    fxRunProps(marks, r) // קו תחתון/חוצה, מוסתר, הגבהה, ריווח, אותיות
    if (extra.bold) r.b = '<w:b/><w:bCs/>'
    if (extra.italic) r.i = '<w:i/><w:iCs/>'
    if (extra.sup) r.vertAlign = '<w:vertAlign w:val="superscript"/>'
    if (extra.sub) r.vertAlign = '<w:vertAlign w:val="subscript"/>'
    if (extra.raisePt) r.position = `<w:position w:val="${Math.round(extra.raisePt * 2)}"/>`
    // מה שכבר כתוב בסגנון הפסקה (סגנונות ההערות) לא נכתב שוב
    if (extra.inStyle && font === extra.font) font = null
    if (extra.inStyle && size === extra.size) size = null
    if (font) {
      font = mf(font)
      r.rFonts = `<w:rFonts w:ascii="${X(font)}" w:hAnsi="${X(font)}" w:cs="${X(font)}"/>`
    }
    if (size) r.sz = `<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>`
    if (extra.color) r.color = `<w:color w:val="${extra.color}"/>`
    return '<w:rPr>' + RPR_ORDER.map(k => r[k] || '').join('') + '</w:rPr>'
  }
  const textRun = (t, marks, extra) => runsOf(t, () => rPr(marks, extra))
  return { rPr, textRun }
}
