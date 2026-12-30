// @ts-check
// סגנונות חדשים/מעודכנים ל־styles.xml
import { X } from '../../io/export/xmlesc.js' // ישירות מהמקור – בלי ייבוא מעגלי עם write.js

// ---------- סגנונות חדשים/מעודכנים ל־styles.xml ----------
function stylePropsXml(st) {
  const p = ['<w:bidi/>'],
    r = []
  const sp = []
  if (st.spaceBefore != null) sp.push(`w:before="${Math.round(st.spaceBefore * 20)}"`)
  if (st.spaceAfter != null) sp.push(`w:after="${Math.round(st.spaceAfter * 20)}"`)
  if (st.lineExact) sp.push(`w:line="${Math.round(st.lineExact * 20)}" w:lineRule="exact"`)
  else if (st.lh) sp.push(`w:line="${Math.round((st.lh / 1.2) * 240)}" w:lineRule="auto"`)
  if (sp.length) p.push(`<w:spacing ${sp.join(' ')}/>`)
  const size = st.size || 11,
    tw = em => Math.round(em * size * 20)
  if (st.indent || st.indentEnd || st.firstIndent)
    p.push(
      `<w:ind${st.indent ? ` w:left="${tw(st.indent)}"` : ''}${st.indentEnd ? ` w:right="${tw(st.indentEnd)}"` : ''}${st.firstIndent > 0 ? ` w:firstLine="${tw(st.firstIndent)}"` : st.firstIndent < 0 ? ` w:hanging="${tw(-st.firstIndent)}"` : ''}/>`
    )
  if (st.ctxSpace || st.ctx) p.push('<w:contextualSpacing/>')
  // הסגנון נכתב מימין לשמאל, ושם left הוא תחילת השורה (כמו בקריאה – alignOf ב־wordimport.js)
  const jc = { justify: 'both', center: 'center', right: 'left', left: 'right' }[st.align]
  if (jc) p.push(`<w:jc w:val="${jc}"/>`)
  if (st.font) r.push(`<w:rFonts w:ascii="${X(st.font)}" w:hAnsi="${X(st.font)}" w:cs="${X(st.font)}"/>`)
  if (st.bold) r.push('<w:b/><w:bCs/>')
  if (st.size) r.push(`<w:sz w:val="${Math.round(st.size * 2)}"/><w:szCs w:val="${Math.round(st.size * 2)}"/>`)
  return { pPr: `<w:pPr>${p.join('')}</w:pPr>`, rPr: r.length ? `<w:rPr>${r.join('')}</w:rPr>` : '' }
}
export function patchWordStyles(xml, para) {
  let out = xml
  const add = []
  for (const st of Object.values(para || {})) {
    if (!st?.word || (!st.wordNew && !st.wordDirty)) continue
    const { pPr, rPr } = stylePropsXml(st)
    const re = new RegExp(
      `<w:style\\b[^>]*\\bw:styleId="${st.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>[\\s\\S]*?</w:style>`
    )
    const m = re.exec(out)
    if (m) {
      if (!st.wordDirty) continue
      // מאפייני פסקה ותו חדשים; שאר ההגדרות (שם, basedOn, next, qFormat…) נשארות
      let blk = m[0].replace(/<w:pPr>[\s\S]*?<\/w:pPr>|<w:pPr\/>/, '').replace(/<w:rPr>[\s\S]*?<\/w:rPr>|<w:rPr\/>/, '')
      blk = blk.replace('</w:style>', pPr + rPr + '</w:style>')
      out = out.slice(0, m.index) + blk + out.slice(m.index + m[0].length)
    } else {
      add.push(
        `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${X(st.word)}"><w:name w:val="${X(st.name || st.word)}"/>${st.basedOn ? `<w:basedOn w:val="${X(st.basedOn)}"/>` : ''}<w:next w:val="${X(st.word)}"/><w:qFormat/>${pPr}${rPr}</w:style>`
      )
    }
  }
  if (add.length) out = out.replace('</w:styles>', add.join('') + '</w:styles>')
  return out
}
