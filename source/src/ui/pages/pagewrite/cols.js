// טורים בדפי הכתיבה (פריסת הדפסה, ובעימוד התורני בתבנית "רגיל" – כמו בחלונית העימוד). כל העורך (.ProseMirror) הוא מיכל CSS columns מאוזן; בלוק ברוחב מלא (כותרת "מעל הטורים",
// פסקה בטור אחד, גבול עמוד) מקבל column-span:all, ולכן הטורים שלפניו מתאזנים – בדיוק כמו בעימוד התורני (flow-run).
// בדפדפן יש מספר טורים אחד למיכל: המספר הנפוץ ביותר זורם במיכל המשותף. בלוק במספר אחר (טורים לפסקה, סגנון או קטע)
// הוא מיכל טורים משלו – ברוחב מלא (pw-span) עם column-count משלו (pw-own), ומתאזן בסופו.
// מדידה (measure.js): השורות נמדדות במקומן האמיתי בטורים, ו־effY ממיר מיקום בטור למיקום "אפקטיבי" (מה שהתוכן תופס בעמוד).
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { colsFor, colsActive } from '../../../doc/sections.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { keepWide, wideTable } from './coltables.js'
import { wordColumns } from './wordcols.js'

const SPAN_ALWAYS = new Set(['title_page', 'page_break', 'section_break'])

/** הטורים של החיבור בפריסת הדפסה: { n, gap, rule, span: מיקומי בלוקים ברוחב מלא } או null כשאין טורים */
export function plColumns(doc, meta) {
  if (!meta) return null
  const L = meta.layout
  let cont = null,
    contGap = null,
    contRule = null
  const blocks = [],
    count = new Map()
  doc.forEach((n, pos) => {
    if (n.type.name === 'section_break') {
      cont = n.attrs.cols ?? null
      contGap = n.attrs.colGap ?? null
      contRule = n.attrs.colRule ?? null
    }
    const c = SPAN_ALWAYS.has(n.type.name) || wideTable(n) ? 1 : colsFor(meta, n, cont)
    blocks.push({ pos, size: n.nodeSize, c, gap: contGap, rule: contRule })
    if (c > 1) count.set(c, (count.get(c) || 0) + 1)
  })
  if (!count.size) return null
  const n = [...count].sort((a, b) => b[1] - a[1])[0][0]
  const first = blocks.find(b => b.c === n)
  const own = blocks
    .filter(b => b.c > 1 && b.c !== n)
    .map(b => ({
      from: b.pos,
      to: b.pos + b.size,
      c: b.c,
      gap: b.gap ?? (L.body.colGap || 4),
      rule: b.rule ?? !!L.body.colRule
    }))
  const ownGaps = new Map(own.map(o => [o.from, o.gap]))
  for (const b of blocks) if (ownGaps.has(b.pos)) b.ownGap = ownGaps.get(b.pos)
  return {
    n,
    blocks,
    gap: first.gap ?? (L.body.colGap || 4),
    rule: first.rule ?? !!L.body.colRule,
    span: blocks.filter(b => b.c === 1 || b.c !== n).map(b => [b.pos, b.pos + b.size]),
    own,
    mixed: count.size > 1
  }
}

/** מספר הטורים במיקום: בבלוק עם טורים משלו – שלו; בבלוק ברוחב מלא – 0; אחרת – של המיכל. incl: גם בתחילת הבלוק */
export function colsAt(info, pos, incl = false) {
  if (!info) return 0
  const inside = (a, b) => (incl ? pos >= a && pos < b : pos > a && pos < b)
  const o = info.own?.find(r => inside(r.from, r.to))
  if (o) return o.c
  return info.span.some(([a, b]) => inside(a, b)) ? 0 : info.n
}
const ownCss = o =>
  `column-count:${o.c};column-gap:${o.gap}mm;column-fill:balance;${o.rule ? 'column-rule:0.5pt solid #222;' : ''}`

// הטורים של המסמך הנוכחי (נשמר לפי המסמך וההגדרות) – רק כשדפי הכתיבה פעילים ויש בחיבור טורים
const infoCache = new WeakMap()
export function currentCols(doc) {
  const pw = services.pageWrite
  if (
    !pw?.active ||
    !docState.meta ||
    (!docState.meta.word && !colsActive(docState.meta)) ||
    userPrefs.prefs?.view === 'notes'
  )
    return null
  const m = docState.meta,
    B = m.layout.body
  if (m.word) return wordColumns(doc, docState.tab?.wordPkg) // כמו בקובץ, בלי איזון
  const sig = [
    m.layout.template,
    B.columns,
    B.colGap,
    B.colRule,
    m.settings?.defaultStyle,
    ...Object.entries(m.styles?.para || {}).map(([k, v]) => (v.cols ? k + v.cols : '')),
    ...Object.entries(m.styles?.heading || {}).map(([k, v]) => (v.cols ? 'h' + k + v.cols : ''))
  ].join('|')
  const c = infoCache.get(doc)
  if (c && c.sig === sig) return c.info
  const info = plColumns(doc, m)
  infoCache.set(doc, { sig, info })
  return info
}
/** אחרי שטבלה עברה לרוחב הדף או חזרה לטור (coltables.js): הטורים מחושבים שוב, והתצוגה מתעדכנת */
export function refreshCols(view) {
  infoCache.delete(view.state.doc)
  view.updateState(view.state)
}
export const plColsPlugin = new Plugin({
  state: {
    init: () => null,
    apply: tr => {
      if (tr.docChanged) keepWide(tr)
      return null
    }
  },
  props: {
    decorations: state => {
      try {
        return spanDecos(state.doc, currentCols(state.doc))
      } catch (e) {
        services.logError?.(e, 'pagewrite.cols')
        return null
      }
    }
  }
})

// קישוט לבלוקים ברוחב מלא (נשמר לפי המסמך, כדי לא לחשב בכל ציור)
const cache = new WeakMap()
export function spanDecos(doc, info) {
  if (!info) return null
  const c = cache.get(doc)
  if (c && c.info === info) return c.set
  const own = new Map((info.own || []).map(o => [o.from, o]))
  const set = DecorationSet.create(
    doc,
    info.span.map(([a, b]) => {
      const o = own.get(a)
      return Decoration.node(
        a,
        b,
        o ? { class: 'pw-span pw-own', style: ownCss(o), 'data-pw-cols': String(o.c) } : { class: 'pw-span' }
      )
    })
  )
  cache.set(doc, { info, set })
  return set
}

export function colsCss(info) {
  if (!info) return ''
  // בין טורי אותו עמוד מותרת שורה בודדת של פסקה: בלי זה פסקאות של 6 ו־8 שורות נשארות 6 מול 8
  // רק עורך הגוף (ילד ישיר של הדף). עורכי הביאורים וכותרות הצד יושבים בתוכו ולא מקבלים את הטורים שלו
  const P = '.pw-on.pw-cols>.ProseMirror'
  return `${P}{column-count:${info.n};column-gap:${info.gap}mm;column-fill:balance;${info.rule ? 'column-rule:0.5pt solid #222;' : ''}}
${P}>.pw-span,${P}>.pw-w,${P} .pw-w.pw-cin{column-span:all}
${[P, '.pw-print-cols', '.pw-pane-cols'].map(p => p + '>[data-bid]').join()}{orphans:1;widows:1}
.pw-print-cols,.pw-pane-cols{column-count:${info.n};column-gap:${info.gap}mm;column-fill:balance;${info.rule ? 'column-rule:0.5pt solid #222;' : ''}}
.pw-print-cols>.pw-span,.pw-print-cols>.pw-w,.pw-print-cols .pw-w.pw-cin,.pw-pane-cols>.pw-span{column-span:all}
${P}>.pw-cspan,.pw-print-cols>.pw-cspan,.pw-pane-cols>.pw-cspan{column-span:all}
.pw-print-cols .pw-w,.pw-print-cols .pw-cspc{visibility:hidden}`
}

/** ממיר מיקום על המסך (במצב מדידה) למיקום אפקטיבי: בתוך שורת טורים – לפי הסדר בטורים, חלקי מספר הטורים.
 * rows: [{top, bottom, right, colW, gap, n}] (בפיקסלים של המסך, ממוינים) */
export function makeEffY(rows, base, ratio) {
  return (v, x) => {
    if (x != null)
      for (const r of rows) {
        if (v < r.top - 0.5 || v > r.bottom + 0.5) continue
        const H = r.bottom - r.top
        if (H <= 0) break
        let c = Math.round((r.right - x - r.colW / 2) / (r.colW + r.gap)) // לפי מרכז הטור: סמן בקצה השורה יושב בדיוק על גבול הטור
        c = Math.max(0, Math.min(r.n - 1, c))
        const y = r.top + (c * H + (v - r.top)) / r.n
        return (y - base) / ratio
      }
    return (v - base) / ratio
  }
}

/** שורות הטורים במצב מדידה: רצפים של ילדי העורך שאינם ברוחב מלא */
export function colRows(pm, info) {
  if (!info) return []
  const box = pm.getBoundingClientRect(),
    cs = getComputedStyle(pm)
  const right = box.right - (parseFloat(cs.paddingRight) || 0),
    left = box.left + (parseFloat(cs.paddingLeft) || 0)
  const gap = parseFloat(cs.columnGap) || 0,
    n = info.n
  const colW = (right - left - (n - 1) * gap) / n
  const rows = []
  let cur = null
  const isSpan = e => e.classList.contains('pw-span') || e.classList.contains('pw-w') // במצב מדידה גבולות העמודים מחוץ לזרימה
  for (const e of pm.children) {
    if (e.classList.contains('pw-w') && getComputedStyle(e).position === 'absolute') continue
    const span = isSpan(e)
    if (span) {
      if (cur) {
        rows.push(cur)
        cur = null
      }
      // בלוק עם טורים משלו – שורת טורים נפרדת במספר שלו
      const oc = +e.dataset.pwCols
      if (oc > 1) {
        const r = e.getBoundingClientRect(),
          ecs = getComputedStyle(e)
        const er = r.right - (parseFloat(ecs.paddingRight) || 0),
          el0 = r.left + (parseFloat(ecs.paddingLeft) || 0),
          eg = parseFloat(ecs.columnGap) || 0
        rows.push({
          top: r.top - (parseFloat(ecs.marginTop) || 0),
          bottom: r.bottom,
          right: er,
          colW: (er - el0 - (oc - 1) * eg) / oc,
          gap: eg,
          n: oc
        })
      }
      continue
    }
    const rs = e.getClientRects()
    if (!rs.length) continue
    let t = Infinity,
      b = -Infinity
    for (const r of rs) {
      t = Math.min(t, r.top)
      b = Math.max(b, r.bottom)
    }
    const mt = parseFloat(getComputedStyle(e).marginTop) || 0
    if (!cur) cur = { top: t - mt, bottom: b, right, colW, gap, n }
    else {
      cur.top = Math.min(cur.top, t - mt)
      cur.bottom = Math.max(cur.bottom, b)
    }
  }
  if (cur) rows.push(cur)
  return rows
}
