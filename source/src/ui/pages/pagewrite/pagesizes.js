// @ts-check
// מסמך Word ב"עמודים": מקטע שגודל הדף שלו שונה משל המסמך, בדרך כלל לרוחב. הגוף הוא זרימה אחת ברוחב אחד, ולכן כל בלוק במקטע
// כזה מקבל שוליים שליליים עד רוחב הטקסט של הדף שלו, והגיליון שמאחוריו (sheets.js) במידות שלו, ממורכז מול שאר הדפים.
// הכול לתצוגה בלבד – הקובץ נשמר כמו שהיה. במסמך שיש בו טורים כל הדפים נשארים בגודל אחד.
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { DOMSerializer } from 'prosemirror-model'
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { carryDecos, quickChildren } from '../../../editor/carrydecos.js'
import { tableStyles } from '../../../doc/tablesize.js'
import { el } from '../../../util.js'
import { wordColumns, wordRuns } from './wordcols.js'

/** g – המידות של הדף (pagewrite.js geom) @typedef {{ runs: { from: number, to: number, g: any }[], sig: string, set: DecorationSet }} Sizes */

let sizes = new WeakMap(),
  /** השוליים של כל בלוק, עד שהסגנונות משתנים */
  looks = new WeakMap(),
  known = new Map(),
  /** מה שחושב למסמך הקודם @type {{ doc: any, sig: string, key: string, set: DecorationSet } | null} */
  last = null
/** ההגדרות או הסגנונות השתנו */
export function forgetSizes() {
  sizes = new WeakMap()
  looks = new WeakMap()
  known = new Map()
  last = null
}

/** המקטעים שהדף שלהם בגודל אחר, או null @param {import('prosemirror-model').Node} doc @returns {Sizes | null} */
export function pageSizes(doc) {
  const pkg = docState.tab?.wordPkg
  if (!services.pageWrite?.active || !docState.meta?.word || !pkg) return null
  let found = sizes.get(doc)
  if (found === undefined) sizes.set(doc, (found = wordColumns(doc, pkg) ? null : find(doc, pkg)))
  return found
}

function find(doc, pkg) {
  const P = docState.meta.layout.page,
    all = wordRuns(doc, pkg),
    other = page => !!page && (Math.abs(page.w - P.w) > 1 || Math.abs(page.h - P.h) > 1)
  // במסמך של מקטע אחד הדף הוא של המסמך, גם אחרי שהמשתמש שינה אותו
  if (all.length < 2) return null
  const pw = services.pageWrite,
    runs = all
      .filter(r => other(r.sect.page))
      .map(({ from, to, sect }) => ({ from, to, g: pw.geom({ ...P, ...sect.page }) }))
  if (!runs.length) return null
  const g0 = pw.geom(),
    sig = JSON.stringify(all.map(r => (other(r.sect.page) ? r.sect.page : 0))),
    /** @param {number} start @param {number} end */
    build = (start, end) => {
      /** @type {Decoration[]} */
      const decos = []
      for (const { from, to, g } of runs)
        if (from < end && to > start)
          doc.nodesBetween(Math.max(from, start), Math.min(to, end), (node, pos) => {
            if (pos >= from) decos.push(Decoration.node(pos, pos + node.nodeSize, { style: look(node, g, g0) }))
            return false
          })
      return decos
    },
    found = { runs, sig, set: DecorationSet.empty },
    // המידות והפסקאות שהמקטעים נגמרים בהן
    key = JSON.stringify([g0, runs.map(r => r.g), ends(doc, runs)])
  // כשהם לא השתנו, רק מה שנכתב מאז מחושב שוב
  found.set =
    last?.key === key && last.sig === sig
      ? carryDecos(last.set, last.doc, doc, build)
      : DecorationSet.create(doc, build(0, doc.content.size))
  last = { doc, sig, key, set: found.set }
  return found
}
/** הפסקאות שהמקטעים נגמרים בהן @param {import('prosemirror-model').Node} doc @param {{ from: number, to: number }[]} runs */
const ends = (doc, runs) =>
  runs.flatMap(r => [r.from, r.to].map(at => doc.resolve(at).nodeBefore?.attrs.id || '')).join()

/** השוליים של הבלוק: שלו, ועוד ההרחבה עד השוליים של הדף
 * @param {import('prosemirror-model').Node} node @param {any} g המידות של הדף שלו @param {any} g0 המידות של המסמך */
function look(node, g, g0) {
  const page = [g.W, g.inn, g.out, g0.W, g0.inn, g0.out].join(),
    had = looks.get(node)
  if (had?.page === page) return had.css
  const over = (g.W - g0.W) / 2,
    shell = /** @type {HTMLElement} */ (DOMSerializer.renderSpec(document, node.type.spec.toDOM(node)).dom)
  shell.replaceChildren()
  // הרוחב וההזחה של טבלה נכתבים בקישוט (editor/tablewidth.js)
  const size = node.type.name === 'table' ? tableStyles(node).table : ''
  if (size) shell.style.cssText += ';' + size
  for (const name of ['id', 'data-bid']) shell.removeAttribute(name)
  const key = page + shell.outerHTML
  if (!known.has(key)) {
    // בצד ובלי תוכן: השוליים שהסגנון או העיצוב הידני נותנים לבלוק, ברוחב הטקסט של הדף
    const host = el('div', {
      class: docState.view.dom.className,
      style: {
        ...{ position: 'absolute', visibility: 'hidden', height: '0', padding: '0', overflow: 'hidden' },
        width: g.cw + 'px'
      }
    })
    host.append(shell)
    services.pageWrite.paper.append(host)
    const cs = getComputedStyle(shell),
      px = v => parseFloat(v) || 0,
      // רוחב באחוזים הוא מהדף הרגיל
      width = node.type.name === 'table' && !/(^|; )width: [\d.]+px/.test(size) ? px(cs.width) : 0,
      css =
        `margin-right:${(px(cs.marginRight) + g.inn - g0.inn - over).toFixed(2)}px;` +
        `margin-left:${(px(cs.marginLeft) + g.out - g0.out - over).toFixed(2)}px;` +
        (width ? `width:${width.toFixed(2)}px;` : '')
    host.remove()
    known.set(key, css)
  }
  const css = known.get(key)
  looks.set(node, { page, css })
  return css
}

export const pageSizesPlugin = new Plugin({
  props: {
    decorations: state => {
      try {
        return quickChildren(pageSizes(state.doc)?.set || null)
      } catch (e) {
        services.logError?.(e, 'pagewrite.pagesizes')
        return null
      }
    }
  }
})

/** המידות של הדף במקום pos, או undefined בדף רגיל @param {Sizes | null} info @param {number | undefined} pos */
export const sizeAt = (info, pos) => (pos == null ? undefined : info?.runs.find(r => pos >= r.from && pos < r.to)?.g)

/** המידות שה־CSS של דפי הכתיבה קורא, על הדף כולו או על עמוד אחד @param {CSSStyleDeclaration} style @param {any} [g] בלי – כמו כולם */
export function setSize(style, g) {
  if (!g && !style.getPropertyValue('--pw-w')) return
  const values = { w: g?.W, top: g?.top, bottom: g?.bottom, room: g?.contentH, in: g?.inn, out: g?.out }
  for (const [name, v] of Object.entries(values))
    if (g) style.setProperty('--pw-' + name, v + 'px')
    else style.removeProperty('--pw-' + name)
}
