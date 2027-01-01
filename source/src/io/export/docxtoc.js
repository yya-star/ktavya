// @ts-check
// תוכן עניינים, רשימת איורים, מפתח ורשימת מקורות ב־Word: שדות TOC, INDEX ו־ADDIN עם השורות שיש עכשיו; מספרי העמודים
// מתעדכנים ב־Word. מה שאין לו מתג בשדה נשמר בהגדרות החיבור, וסימנייה נסתרת בכותרת של הבלוק מצביעה אליו.
import { bodyStyle } from '../../doc/bodylook.js'
import { collectIndex, uniq } from '../../doc/indexdata.js'
import { letterOf } from '../../doc/indexdom.js'
import { slimAttrs } from '../../doc/lateattrs.js'
import { citeStyle } from '../../doc/sources.js'
import { cleanLevelLooks, leaderOf, MAX_LEVEL, usualIndent } from '../../doc/toclook.js'
import { entriesFor, tocEntries } from '../../doc/tocentries.js'
import { blockField, OWN_FIELD, ownInstr, seqName } from './docxfields.js'
import { X } from './xmlesc.js'
import { twips } from '../ooxml.js'

export const BLOCK_MARK = '_ktblk'
const LEADER = { dot: 'dot', dash: 'hyphen', line: 'underscore', none: 'none' }

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {any} num computeNumbering
 * @param {{ bookmarkId: () => number, anchor: (id: string) => string | null }} marks anchor – הסימנייה של יעד, או null */
export function wordBlocks(doc, meta, num, { bookmarkId, anchor }) {
  const entries = tocEntries(doc, meta, num)
  /** @type {Record<string, any>} */
  const own = {}
  /** @type {any} */
  let styled = null // תוכן העניינים שהמראה שלו נכתב בסגנונות TOC (יש אחד לכל רמה בקובץ)

  const mark = name => {
    const id = bookmarkId()
    return `<w:bookmarkStart w:id="${id}" w:name="${name}"/><w:bookmarkEnd w:id="${id}"/>`
  }
  // מאפיינים חדשים שאין להם מתג בשדה
  function keep(node) {
    const type = node.type.name,
      slim = slimAttrs(type, node.attrs),
      plain = Object.keys(slimAttrs(type, node.type.create().attrs))
    if (Object.keys(slim).every(k => plain.includes(k))) return ''
    const key = String(Object.keys(own).length + 1),
      { id: _, ...attrs } = slim
    own[key] = attrs
    return mark(BLOCK_MARK + key)
  }
  const titlePara = (style, node, run, extra = '') =>
    `<w:p><w:pPr><w:pStyle w:val="${style}"/><w:bidi/><w:jc w:val="center"/></w:pPr>${extra}${keep(node)}${node.attrs.title ? run(node.attrs.title, { bold: true }) : ''}</w:p>`
  const PLAIN = () => '<w:pPr><w:bidi/></w:pPr>'

  /** @param {any} node @param {(text: string, extra?: any) => string} run */
  function toc(node, run) {
    const a = node.attrs,
      rows = entriesFor(a, entries),
      depth = a.depth || 2,
      outline = !a.of && doc.children.some(n => n.type.name === 'paragraph' && n.attrs.outline),
      what = a.of ? `\\h \\z \\c "${seqName(a.of)}"` : `\\o "1-${depth}" \\h \\z${outline ? ' \\u' : ''}`
    const looks = a.leader || a.levels
    if (looks && !a.of) styled ||= a
    return (
      titlePara('TOCHeading', node, run) +
      blockField(
        ` TOC ${what}${a.pages === false ? ' \\n' : ''}${a.dots === false ? ' \\p " "' : ''} `,
        rows.map(e => {
          const to = anchor(e.id)
          return to ? `<w:hyperlink w:anchor="${X(to)}" w:history="1">${run(e.text)}</w:hyperlink>` : run(e.text)
        }),
        looks && !a.of ? i => `<w:pPr><w:pStyle w:val="TOC${rows[i]?.level || 1}"/><w:bidi/></w:pPr>` : PLAIN
      )
    )
  }

  /** סגנונות TOC1–TOC4 לפי המראה שנקבע; בלי מראה – Word משתמש בשלו */
  function styles() {
    if (!styled) return ''
    const pg = meta.layout.page,
      width = twips(pg.w - pg.inner - pg.outer - (pg.gutter || 0)),
      looks = cleanLevelLooks(styled.levels) || [],
      body = bodyStyle(meta)?.size || 12
    return Array.from({ length: MAX_LEVEL }, (_, i) => {
      const { indent = usualIndent(i + 1), bold, italic, size } = looks[i] || {},
        tab = `<w:tabs><w:tab w:val="right" w:leader="${LEADER[leaderOf(styled)]}" w:pos="${width}"/></w:tabs>`,
        half = Math.round((body * (size ?? 95)) / 50)
      return (
        `<w:style w:type="paragraph" w:styleId="TOC${i + 1}"><w:name w:val="toc ${i + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>` +
        `<w:pPr>${tab}<w:bidi/>${indent ? `<w:ind w:start="${Math.round(indent * body * 20)}"/>` : ''}<w:jc w:val="start"/></w:pPr>` +
        `<w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}${italic ? '<w:i/><w:iCs/>' : ''}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr></w:style>`
      )
    }).join('')
  }

  /** @param {any} node @param {(text: string, extra?: any) => string} run */
  function index(node, run) {
    const a = node.attrs,
      terms = collectIndex(doc, meta),
      places = refs => (a.by === 'seif' ? uniq(refs.map(r => r.seif).filter(Boolean)).join(', ') : ''),
      where = ({ see, refs }) => (see ? ', ראה ' + see : places(refs) ? ', ' + places(refs) : '')
    const paras = []
    let letter = ''
    for (const t of terms) {
      const own = a.letters ? letterOf(t.term) : ''
      if (own !== letter) paras.push(run((letter = own), { bold: true }))
      if (a.runin) paras.push(run([t.term + where(t), ...t.subs.map(s => s.sub + where(s))].join('; ')))
      else paras.push(run(t.term) + run(where(t)), ...t.subs.map(s => run('   ' + s.sub) + run(where(s))))
    }
    const seif = a.by === 'seif' ? mark('_ktixseif' + bookmarkId()) : ''
    return (
      titlePara('IndexHeading', node, run, seif) +
      blockField(
        ` INDEX${a.letters ? ' \\h "A"' : ''}${a.runin ? ' \\r' : ''} \\c "${a.cols || 2}" \\z "1037" `,
        paras,
        PLAIN
      )
    )
  }

  /** @param {any} node @param {(text: string, extra?: any) => string} run */
  function bibliography(node, run) {
    const { title, all, cache } = node.attrs,
      hang = '<w:pPr><w:bidi/><w:ind w:start="360" w:hanging="360"/></w:pPr>'
    return blockField(
      ownInstr(OWN_FIELD.bib, { title, all, style: citeStyle(meta) }),
      [run(title, { bold: true }), ...cache.map(c => run(c))],
      i => (i ? hang : '<w:pPr><w:pStyle w:val="TOCHeading"/><w:bidi/><w:jc w:val="center"/></w:pPr>')
    )
  }
  return { toc, index, bibliography, styles, own, entries }
}
