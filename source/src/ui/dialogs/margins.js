// "שוליים ▾" ברצועה (כמו ב־Word): שוליים מוכנים, ו"שוליים מותאמים…" – חלון קטן עם תצוגה מקדימה של עמוד.
// הערכים במ״מ, ב־meta.layout.page (top, bottom, inner, outer, gutter, mirror) – כמו בהגדרות › עימוד.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { MARGIN_PRESETS, chk, num, row } from './controls.js'

// "מראה" – כמו ב־Word: פנימי רחב יותר, ושוליים זוגיים/אי־זוגיים מתחלפים
/** @type {[string,{top:number,bottom:number,inner:number,outer:number,mirror:boolean}]} */
const MIRROR_PRESET = ['מראה (ספר דו־צדדי)', { top: 25.4, bottom: 25.4, inner: 31.8, outer: 25.4, mirror: true }]
export const MARGIN_MENU = [...MARGIN_PRESETS, MIRROR_PRESET]
const KEYS = ['top', 'bottom', 'inner', 'outer']

/** שם השוליים המוכנים שמתאימים לעמוד, או '' (מותאמים) */
export function marginPresetOf(P) {
  const hit = MARGIN_MENU.find(
    ([, m]) => KEYS.every(k => Math.abs((P[k] ?? 0) - m[k]) < 0.05) && !!m.mirror === !!P.mirror
  )
  return hit ? hit[0] : MARGIN_MENU.find(([, m]) => KEYS.every(k => Math.abs((P[k] ?? 0) - m[k]) < 0.05))?.[0] || ''
}

export function applyMarginPreset(name) {
  const m = MARGIN_MENU.find(([n]) => n === name)?.[1]
  if (!m || !docState.meta) return
  Object.assign(docState.meta.layout.page, m)
  editorHooks.metaChanged()
}

// תצוגה מקדימה: עמוד בקנה מידה, אזור הטקסט מסומן; במראה – שני עמודים זה מול זה
const SVG = 'http://www.w3.org/2000/svg'
const svgEl = (tag, attrs) => {
  const n = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v))
  return n
}
function preview(P) {
  const w = P.w || 210,
    h = P.h || 297
  const s = 110 / h,
    pw = w * s
  const page = (x, right) => {
    // בעברית העמוד הימני הוא אי־זוגי: הצד הפנימי שלו משמאל (ליד השדרה)
    const inn = (P.inner || 0) + (P.gutter || 0),
      out = P.outer || 0
    const left = right ? inn : out,
      rightM = right ? out : inn
    return [
      svgEl('rect', { x, y: 0, width: pw, height: h * s, fill: '#fff', stroke: '#999' }),
      svgEl('rect', {
        x: x + left * s,
        y: (P.top || 0) * s,
        width: Math.max(1, (w - left - rightM) * s),
        height: Math.max(1, (h - (P.top || 0) - (P.bottom || 0)) * s),
        fill: '#dbe7f6',
        stroke: '#5b8bd0'
      })
    ]
  }
  const total = P.mirror ? pw * 2 + 4 : pw
  const svg = svgEl('svg', {
    viewBox: `-1 -1 ${total + 2} ${h * s + 2}`,
    width: total + 2,
    height: h * s + 2,
    'aria-hidden': 'true'
  })
  svg.append(...(P.mirror ? [...page(0, false), ...page(pw + 4, true)] : page(0, true)))
  return svg
}

export function marginsDialog() {
  const meta = docState.meta
  if (!meta) return
  const P = meta.layout.page
  const draft = {
    top: P.top,
    bottom: P.bottom,
    inner: P.inner,
    outer: P.outer,
    gutter: P.gutter || 0,
    mirror: !!P.mirror
  }
  const pv = el('div', { class: 'mg-preview' })
  const draw = () => pv.replaceChildren(preview({ ...P, ...draft }))
  const field = (k, label) =>
    row(
      label,
      num(draft[k], v => {
        draft[k] = Math.max(0, v || 0)
        draw()
      })
    )
  dialog({
    title: 'שוליים מותאמים',
    body: el(
      'div',
      { class: 'mg-dlg' },
      el(
        'div',
        { class: 'frm' },
        ...field('top', 'עליון (מ״מ)'),
        ...field('bottom', 'תחתון (מ״מ)'),
        ...field('inner', 'פנימי (מ״מ)'),
        ...field('outer', 'חיצוני (מ״מ)'),
        ...field('gutter', 'כריכה (מ״מ)'),
        ...row(
          'עמודים זוגיים ואי־זוגיים',
          chk(
            draft.mirror,
            v => {
              draft.mirror = v
              draw()
            },
            'שוליים במראה (פנימי/חיצוני)'
          )
        )
      ),
      pv
    ),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          Object.assign(P, draft)
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
  draw()
}
