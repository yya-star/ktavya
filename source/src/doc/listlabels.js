// @ts-check
// המספור של כל הרשימות בחיבור: התווית של כל פריט, הרמה שלו והמקום שלו. מכאן לוקחים העורך, מנועי העימוד, הייצוא והחלונות.
// רשימה עם levels (doc/listformat.js) קובעת גם את הרשימות שבתוכה: כל אחת מקבלת את התבנית של הרמה שלה.
// רשימה פנימית שיש לה levels משלה עומדת בפני עצמה.
import { STEP, bulletLevel, cleanLevels, kindLevel, labelText } from './listformat.js'

/** @typedef {import('./listformat.js').ListLevel} ListLevel */
/** @typedef {{ levels: ListLevel[], root: number, from: number, counts: (number | undefined)[] }} Governor
 * הרשימה שקובעת את התבניות: root – המקום שלה, from – העומק שבו הרמה הראשונה */
/** @typedef {{ node: any, pos: number, depth: number, level: number, governor: Governor | null, governed: boolean,
 *   spec: ListLevel, left: number, at: number, hang: number, placed: boolean, first: number, last: number, continues: boolean, again: boolean, chain: number }} ListInfo
 * governed – התבנית באה מ־levels ולא מ־kind; at – ההזחה של הטקסט מקצה העמוד; placed – ההזחה נקבעה במפורש;
 * left – ההזחה של הרשימה שמעליה; first, last – המספרים של הפריט הראשון והאחרון;
 * chain – המקום של הרשימה הראשונה ברצף שהרשימה הזאת ממשיכה */
/** @typedef {{ pos: number, size: number, label: string, list: ListInfo }} ItemInfo */

export const LISTS = new Set(['ordered_list', 'bullet_list'])
const THROUGH = new Set(['blockquote', 'table', 'table_row', 'table_cell', 'table_header'])

/** התבנית של רשימה לפי הרשימות שמעליה @param {any} node @param {number} pos @param {number} depth @param {Governor | null} above */
export function specOf(node, pos, depth, above) {
  const levels = cleanLevels(node.attrs.levels),
    governor = levels ? { levels, root: pos, from: depth - (+node.attrs.base || 0), counts: [] } : above,
    level = governor ? depth - governor.from : 0,
    ruled = governor?.levels[level],
    spec = ruled || (node.type.name === 'bullet_list' ? bulletLevel(depth) : kindLevel(node.attrs.kind, 0))
  return { governor, level: ruled ? level : 0, governed: !!ruled, spec }
}

/** @param {import('prosemirror-model').Node} doc @returns {{ items: ItemInfo[], lists: ListInfo[] }} */
export function resolveLists(doc) {
  /** @type {ItemInfo[]} */
  const items = []
  /** @type {ListInfo[]} */
  const lists = []
  /** @type {Map<string, (number | undefined)[]>} */
  const before = new Map(), // תבנית → המספרים שאליהם הגיעה, לרשימה שממשיכה את קודמתה
    /** @type {Map<string, number>} */
    heads = new Map() // תבנית → הרשימה שפתחה את הרצף
  /** @param {any} node @param {number} pos @param {number} depth @param {Governor | null} above @param {number} left
   * @param {boolean} again */
  const walk = (node, pos, depth, above, left, again) => {
    if (!LISTS.has(node.type.name)) {
      if (THROUGH.has(node.type.name)) node.forEach((c, off) => walk(c, pos + 1 + off, depth, above, left, false))
      return
    }
    const { governor, level, governed, spec } = specOf(node, pos, depth, above),
      own = governor?.root === pos,
      key = governed && own ? JSON.stringify(governor.levels) : node.attrs.kind + depth,
      kept = node.attrs.cont ? before.get(key) : null
    /** @type {(number | undefined)[]} */
    let counts = governed ? governor.counts : []
    if (own && kept) counts = governor.counts = [...kept]
    else if (kept && !governed) counts = [...kept]
    const order = Number.isFinite(node.attrs.order) ? node.attrs.order : 1,
      goesOn = counts[level] != null && (node.attrs.cont || spec.restart === '0'),
      start = own || again || order !== 1 ? order : (spec.start ?? order)
    if (!goesOn) counts[level] = start - 1
    const chained = !governed || own
    if (chained && !kept) heads.set(key, pos)
    // תווית בגודל או במקום אחר נמדדת בנקודות, ולכן גם להזחה הרגילה שלה יש מידה
    const sized =
      spec.ind || (spec.size || spec.jc || (spec.suff || 'tab') !== 'tab' ? { start: left + STEP, hang: STEP } : null)
    /** @type {ListInfo} */
    const list = {
      node,
      pos,
      depth,
      level,
      governor,
      governed,
      spec,
      left,
      at: sized ? sized.start : left + STEP,
      hang: sized ? sized.hang : STEP,
      placed: !!sized,
      first: (counts[level] || 0) + 1,
      last: 0,
      continues: goesOn,
      again,
      chain: chained ? (heads.get(key) ?? pos) : pos
    }
    lists.push(list)
    node.forEach((item, off) => {
      const at = pos + 1 + off
      counts[level] = (counts[level] || 0) + 1
      if (governed)
        for (let l = level + 1; l < governor.levels.length; l++)
          if (governor.levels[l].restart !== '0') counts[l] = undefined
      items.push({
        pos: at,
        size: item.nodeSize,
        label: labelText(governed ? governor.levels : [spec], level, counts),
        list
      })
      if (!governed || own) before.set(key, [...counts])
      let seen = false
      item.forEach((c, o2) => {
        walk(c, at + 1 + o2, depth + 1, governor, list.at, seen)
        if (LISTS.has(c.type.name)) seen = true
      })
      // גם הפריטים הפנימיים נספרים, כשהרשימה הבאה ממשיכה מהם
      if (governed && own) before.set(key, [...counts])
    })
    list.last = counts[level] || 0
  }
  doc.forEach((c, off) => walk(c, off, 0, null, 0, false))
  return { items, lists }
}
/** התוויות לפי מיקום @param {import('prosemirror-model').Node} doc */
export const listLabels = doc => resolveLists(doc).items

/** הרשימה הפנימית ביותר סביב המיקום, בלי לספור את החיבור כולו @param {import('prosemirror-model').ResolvedPos} $pos
 * @returns {{ d: number, pos: number, node: any, depth: number, level: number, governor: Governor | null, governed: boolean, spec: ListLevel } | null} */
export function listAt($pos) {
  let above = /** @type {Governor | null} */ (null),
    depth = 0,
    found = null
  for (let d = 1; d <= $pos.depth; d++) {
    const node = $pos.node(d)
    if (!LISTS.has(node.type.name)) continue
    const at = specOf(node, $pos.before(d), depth, above)
    found = { d, pos: $pos.before(d), node, depth, ...at }
    above = at.governor
    depth++
  }
  return found
}

// ---------- המראה של פריט ----------
// תווית רגילה עומדת במקום קבוע לפני הטקסט (li::before). המחלקה lab היא לתווית שיש לה מקום משלה, או שהיא רחבה מהמקום
// הרגיל ודוחפת את השורה הראשונה (styles/56-lists.css)
const LONG = 3 // תווים
const PAD = 23.4 // פיקסלים: ההזחה הרגילה של רשימה. בתחילתה עומדת התווית
/** חץ שפונה ימינה מצויר הפוך, אל הטקסט @param {ListLevel} spec */
export const flips = spec => spec.fmt === 'bullet' && /^[➢➤➔➜]$/.test(spec.text)
const pt = twips => Math.round(twips * 5) / 100 + 'pt'

/** המאפיינים של ה־li @param {ItemInfo} info @returns {{ 'data-label': string, class?: string, style?: string }} */
export function itemAttrs({ label, list }) {
  const { spec, placed } = list,
    run = !!spec.suff && spec.suff !== 'tab',
    cls = [],
    css = []
  if (placed || [...label.replace(/\p{M}/gu, '')].length >= LONG) cls.push('lab')
  if (run) cls.push('lab-run')
  if (spec.jc) cls.push(spec.jc === 'end' ? 'lab-end' : 'lab-mid')
  if (flips(spec)) cls.push('lab-flip')
  if (placed) {
    // ההזחה של רשימה פנימית נמדדת מזו שמעליה, ובמקום ההזחה הרגילה של הרשימה
    css.push(`margin-inline-start:calc(${pt(list.at - list.left)} - ${PAD}px)`, `--lab-hang:${pt(list.hang)}`)
  }
  if (spec.suff === 'space') css.push('--lab-gap:.28em')
  if (spec.color) css.push('--lab-color:' + spec.color)
  if (spec.bold != null) css.push('--lab-weight:' + (spec.bold ? 700 : 400))
  if (spec.size) {
    cls.push('lab-size')
    css.push(`--lab-size:${spec.size}pt`)
  }
  return {
    'data-label': label,
    ...(cls.length ? { class: cls.join(' ') } : {}),
    ...(css.length ? { style: css.join(';') } : {})
  }
}
/** מלביש פריט שצויר לפי הסכמה. בלי info – המשך של פריט שהתחיל בעמוד הקודם: אותה הזחה בלי התווית
 * @param {HTMLElement} li @param {ItemInfo | undefined} info @param {boolean} [opens] */
export function dressItem(li, info, opens = true) {
  const { 'data-label': label, class: cls, style } = info ? itemAttrs(info) : { 'data-label': '' }
  li.dataset.label = opens ? label : ''
  if (cls && opens) li.classList.add(...cls.split(' '))
  if (style) li.style.cssText += style
}

/** הכללים של רשימה, לכל מקום שבו חיבור מוצג (docCSS). text – גופן, גודל וגובה שורה של הטקסט הרגיל: גם התווית כתובה בהם.
 * תווית lab צפה בתחילת השורה הראשונה: היא תופסת בדיוק את המקום שלפני הטקסט, ואם היא רחבה ממנו – השורה מתחילה אחריה.
 * lab-run – הטקסט צמוד לתווית @param {string} scope @param {string} text */
export const listCSS = (scope, text) => {
  const hang = `var(--lab-hang,${PAD}px)`
  return [
    `${scope} .lst{padding-inline-start:${PAD}px}`,
    `${scope} li{--lab-color:initial;--lab-weight:initial;--lab-size:initial;--lab-hang:initial;--lab-gap:initial}`,
    `${scope} li::before{${text};inset-inline-start:-${PAD}px;width:auto;white-space:pre;` +
      'color:var(--lab-color,inherit);font-weight:var(--lab-weight,600)}',
    `${scope} li.lab::before{position:relative;float:right;float:inline-start;inset:auto;display:flex;box-sizing:border-box;` +
      `height:1px;min-width:${hang};margin-inline-start:calc(-1*${hang});padding-inline-end:.15em}`,
    `${scope} li.lab>p:first-child{display:block}`,
    `${scope} li.lab-size::before{font-size:var(--lab-size)}`,
    `${scope} li.lab-run::before{min-width:0;margin:0;inset-inline-start:calc(-1*${hang});padding-inline-end:var(--lab-gap,0)}`,
    `${scope} li.lab-run:not([data-label=""])>p:first-child{text-indent:calc(-1*${hang})}`,
    // היישור הוא סביב המקום של המספר: הסוף שלו או האמצע שלו עומדים בו
    `${scope} li:is(.lab-end,.lab-mid)::before{width:0;min-width:0}`,
    `${scope} li.lab-end::before{justify-content:flex-end}`,
    `${scope} li.lab-mid::before{justify-content:center}`,
    `${scope} li.lab-flip::before{transform:scaleX(-1)}`,
    `${scope} li.lab.lab-flip::before{justify-content:flex-end;padding-inline:.15em 0}`
  ]
}
