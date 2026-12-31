// @ts-check
// דפי שער מקובץ שיצא מרושם (io/export/docxtitle.js): המקטע של השער חוזר להיות צומת אחד, עם הצורה והעיטור ששמורים
// בהגדרות של רושם ועם הטקסט כמו שהוא עכשיו ב־Word. הציור עצמו לא נקרא: רושם מצייר אותו שוב
import { parseEdges } from '../../doc/paraborders.js'
import { schema } from '../../doc/schema.js'
import { cleanArt } from '../../ornaments/titleart.js'
import { newId } from '../../util.js'
import { ART_NAME } from '../export/docxshapes.js'
import { SPACER_MARK, TITLE_MARK } from '../export/docxtitle.js'
import { attr, word } from './parts.js'

const all = (node, name) => [...node.getElementsByTagNameNS('*', name)]
const marksIn = node => all(node, 'bookmarkStart').map(b => attr(b, 'name') || '')
const sectIn = node =>
  word(node, 'sectPr') ? node : all(node, 'sectPr').find(s => !word(s.parentNode, 'sectPrChange'))

/** מוחק מהקובץ שנקרא את הציורים שרושם צייר: המסגרת של השער חוזרת מההגדרות @param {Element} main */
function dropArt(main) {
  for (const about of all(main, 'docPr')) {
    if (!about.getAttribute('name')?.startsWith(ART_NAME)) continue
    /** @type {Element | null} */
    let at = about
    while (at && !word(at, 'r')) at = at.parentElement
    at?.remove()
  }
}

/** @param {Element} main w:document @param {any[]} [saved] ktMeta.titles */
export function titleReader(main, saved) {
  const body = [...main.children].find(n => word(n, 'body'))
  /** @type {Map<Element, any>} המקטע ← מה ששמור על השער שלו */
  const sects = new Map(),
    /** @type {Map<Element, { rec: any, last: Element }>} כל בלוק בשער ← השער */
    members = new Map()
  if (body && Array.isArray(saved) && saved.length) {
    let run = []
    for (const node of body.children) {
      run.push(node)
      const sect = sectIn(node)
      if (!sect) continue
      const mark = run
          .flatMap(marksIn)
          .find(n => n.startsWith(TITLE_MARK))
          ?.slice(TITLE_MARK.length),
        rec = saved[Number(mark) - 1]
      if (rec && typeof rec === 'object') {
        sects.set(sect, rec)
        const blocks = run.filter(n => !word(n, 'sectPr'))
        for (const n of blocks) members.set(n, { rec, last: blocks[blocks.length - 1] })
      }
      run = []
    }
  }
  dropArt(main)
  /** שורה שנוספה בייצוא, ולא כתבו בה @param {Element} node */
  const isSpacer = node =>
    marksIn(node).some(n => n.startsWith(SPACER_MARK)) &&
    !all(node, 't').some(t => t.textContent) &&
    !all(node, 'drawing').length
  let held = []
  return {
    /** @param {Element} sect */
    sectOf(sect) {
      const rec = sects.get(sect)
      if (!rec) return null
      const { cols = 1, gap = null, rule = null, m = {}, start } = rec.sect || {}
      return { cols, colGap: gap, ...(rule ? { colRule: true } : {}), ...m, ...(start ? { start } : {}) }
    },
    isTitle: sect => sects.has(sect),
    any: members.size > 0,
    /** @param {Element | null} node */
    holds(node) {
      while (node && !members.has(node)) node = node.parentElement
      return !!node
    },
    /** הצמתים שנקראו מבלוק אחד. בשער הם נאספים, והצומת של השער חוזר עם הבלוק האחרון שלו
     * @param {Element} node @param {() => import('prosemirror-model').Node[]} read
     * @returns {import('prosemirror-model').Node[]} */
    block(node, read) {
      const at = members.get(node)
      if (!at) return read()
      const nodes = read(),
        // סוף המקטע נקרא גם משורה ריקה שלנו
        after = nodes.filter(n => n.type.name === 'section_break')
      if (!isSpacer(node)) held.push(...nodes.filter(n => n.type.name !== 'section_break'))
      if (node !== at.last) return after
      const got = held
      held = []
      // טבלה או תמונה שנוספו לשער ב־Word: בשער יש רק פסקאות, והן עומדות אחריו
      return [
        titleNode(
          at.rec,
          got.filter(n => n.isTextblock)
        ),
        ...got.filter(n => n.isBlock && !n.isTextblock && n.type.name !== 'page_break'),
        ...after
      ]
    }
  }
}

function titleNode({ look, art, gap, ruled }, blocks) {
  const paras = blocks.map((n, i) => {
    const a = { ...n.attrs },
      edges = parseEdges(a.edges)
    if (gap && i && !blocks[i - 1].attrs.keepNext) a.spaceBefore = Math.max(0, (a.spaceBefore || 0) - gap)
    if (ruled && ((!i && edges.top) || (i === blocks.length - 1 && edges.bottom))) a.edges = null
    return whole(schema.nodes.paragraph.create({ ...a, id: a.id || newId() }, n.content))
  })
  return schema.nodes.title_page.create(
    { id: newId(), look: /^[a-z]{1,20}$/.test(look) ? look : 'plain', art: cleanArt(art) },
    paras.length ? paras : [schema.nodes.paragraph.create({ id: newId() })]
  )
}
/** גודל וגופן של כל הטקסט בשורה הם של השורה עצמה, כמו שהיו לפני הייצוא @param {import('prosemirror-model').Node} p */
function whole(p) {
  let out = p
  for (const [mark, attrs, key] of /** @type {const} */ ([
    ['size', 'size', 'pt'],
    ['font', 'font', 'family']
  ])) {
    const texts = out.children.filter(c => c.isText),
      value = texts[0]?.marks.find(m => m.type.name === mark)?.attrs[key]
    if (!value || !texts.every(c => c.marks.find(m => m.type.name === mark)?.attrs[key] === value)) continue
    out = out.type.create(
      { ...out.attrs, [attrs]: value },
      out.children.map(c => (c.isText ? c.mark(c.marks.filter(m => m.type.name !== mark)) : c)),
      out.marks
    )
  }
  return out
}
