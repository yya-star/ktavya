// חלקים של חלון הפסקה: ריווח שורות, כניסות בס״מ, מעברי שורה ועמוד, ועדכון סגנון לפי הפסקה.
// a = מאפייני הפסקה, f = השינויים שהחלון יחיל
import { attrToLine, eachTextblock, lineToAttr, LINE_ATTRS, WORD_SPACING } from '../../commands/format.js'
import { cmToEm, emToCm } from '../../commands/paragraphMetrics.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { lhToWord, lineToStyle } from '../../doc/spacing.js'
import { el } from '../../util.js'
import { confirmDlg } from '../dom.js'
import { chk, num, row, sel } from './controls.js'

// ריווח שורות כמו ב־Word – יחיד / 1.15 / 1.5 / כפול / מכפיל / בדיוק (נק׳)
export function lineSpacingCtl(a, f, st) {
  let mode = '',
    val = null
  if (a.lineExact) {
    mode = 'exact'
    val = a.lineExact
  } else if (a.lineMin) {
    mode = 'min'
    val = a.lineMin
  } else if (a.lineHeight) {
    const w = attrToLine(a.lineHeight)
    const hit = WORD_SPACING.find(([x]) => Math.abs(Number(x) - w) < 0.005)
    mode = hit ? String(hit[0]) : 'mult'
    val = w
  }
  const box = el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } })
  const n = el('input', { type: 'number', step: 0.05, min: 0.5, max: 72, value: val ?? '', style: { width: '70px' } })
  const unit = el('span', { class: 'hint' })
  const styleW = st && st.lh ? lhToWord(st.lh) : null
  const s = sel(
    [
      ['', 'לפי הסגנון' + (styleW ? ' (' + styleW + ')' : '')],
      ...WORD_SPACING.map(([w, name]) => [String(w), name]),
      ['mult', 'מכפיל'],
      ['min', 'לפחות (נקודות)'],
      ['exact', 'בדיוק (נקודות)']
    ],
    mode,
    () => sync(true)
  )
  function sync(changed) {
    const m = s.value,
      points = m === 'exact' || m === 'min'
    n.style.display = m === 'mult' || points ? '' : 'none'
    unit.textContent = points ? 'נק׳' : m === 'mult' ? '× (1 = יחיד)' : ''
    if (!changed) return
    if (points && !n.value) n.value = String(Math.round((st ? st.size * st.lh : 18) * 2) / 2)
    if (m === 'mult' && !n.value) n.value = String(styleW || 1.2)
    apply()
  }
  function apply() {
    const m = s.value,
      value = +n.value || null
    Object.assign(f, LINE_ATTRS)
    if (m === 'exact') f.lineExact = value
    else if (m === 'min') f.lineMin = value
    else if (m) f.lineHeight = m === 'mult' ? value && lineToAttr(value) : lineToAttr(+m)
  }
  n.addEventListener('change', apply)
  box.append(s, n, unit)
  sync(false)
  return box
}

/** כניסות בס״מ. בחיבור נשמרות יחידות של גודל האות, ולכן cm זוכר את המידה שנבחרה, והיא מומרת לכל פסקה לפי הגודל שלה
 * @param {any} first הפסקה הראשונה שבבחירה @param {any} f */
export function cmIndents(first, f) {
  /** @type {Record<string, number | null>} */
  const cm = {}
  const set = (key, value) => {
    cm[key] = value
    f[key] = value == null ? null : cmToEm(value, first)
  }
  const field = key => {
    const now = first.attrs[key]
    return num(now == null ? null : emToCm(now, first), v => set(key, v), 0.1, -10, 55)
  }
  const fields = { indent: field('indent'), indentEnd: field('indentEnd') }
  return {
    fields,
    set(key, value) {
      set(key, value)
      if (fields[key]) fields[key].value = value == null ? '' : String(value)
    },
    /** @param {any} node @param {Record<string, any>} attrs */
    write(node, attrs) {
      const sized = { type: node.type, attrs }
      for (const [key, value] of Object.entries(cm))
        if (key in attrs) attrs[key] = value == null ? null : cmToEm(value, sized)
    }
  }
}

export const widowRow = (a, f) =>
  row(
    'שורה יתומה/אלמנה',
    sel(
      [
        ['', 'לפי הגדרת החיבור'],
        ['1', 'לפחות 2 שורות בכל עמוד'],
        ['0', 'מותר לפצל בכל שורה']
      ],
      a.widow == null ? '' : a.widow ? '1' : '0',
      x => (f.widow = x === '' ? null : x === '1')
    )
  )
/** @param {any} [on] הערך כשהתיבה מסומנת */
const flag = (a, f, key, label, on = true) =>
  row(
    label,
    chk(!!a[key], x => (f[key] = x ? on : null))
  )
export const keepNextRow = (a, f) => flag(a, f, 'keepNext', 'שמור עם הפסקה הבאה')
/** @param {any} a @param {any} f */
export const breakRows = (a, f) => [
  ...flag(a, f, 'keepTogether', 'שמור את שורות הפסקה יחד'),
  ...flag(a, f, 'breakBefore', 'עמוד חדש לפני הפסקה', 'page'),
  ...('noLineNum' in a ? flag(a, f, 'noLineNum', 'בלי מספרי שורות') : [])
]
export const outlineRow = (a, f) =>
  row(
    'רמת חלוקה',
    sel(
      [['', 'גוף הטקסט'], ...[1, 2, 3, 4].map(n => [String(n), 'רמה ' + n])],
      a.outline || '',
      x => (f.outline = x ? +x : null)
    )
  )
export const directionRow = (a, f) =>
  row(
    'כיוון',
    sel(
      [
        ['', 'לפי החיבור'],
        ['rtl', 'מימין לשמאל'],
        ['ltr', 'משמאל לימין'],
        ['auto', 'לפי הטקסט']
      ],
      a.dir || '',
      x => (f.dir = x || null)
    )
  )

// ---- עדכון סגנון לפי הפסקה (כמו "עדכן סגנון כך שיתאים לבחירה" ו"קביעה כברירת מחדל" ב־Word) ----
const SAME_NAME = [
  ...['align', 'lastCenter', 'indent2', 'lead', 'indent', 'indentEnd', 'firstIndent'],
  ...['spaceBefore', 'spaceAfter', 'wordSpace', 'ctxSpace', 'font', 'size']
]
const styleIdOf = attrs => attrs.style || docState.meta.settings.defaultStyle || 'body'

/** @param {any} node @param {Record<string, any>} f @param {string} [id] הסגנון שיתעדכן; בלי – הסגנון של הפסקה */
export function updateStyleFromPara(node, f, id = styleIdOf({ ...node.attrs, ...f })) {
  const view = docState.view,
    { meta } = docState,
    a = { ...node.attrs, ...f },
    st = meta.styles.para[id]
  if (!st) return
  for (const k of SAME_NAME) if (a[k] != null) st[k] = a[k]
  lineToStyle(st, a, meta)
  if (meta.word && st.word) st.wordDirty = true // נשמר גם בקובץ ה־Word
  // הפסקאות שבבחירה מאבדות את החריגה המקומית (הערכים עברו לסגנון). פסקה בסגנון אחר מקבלת את השינויים עצמם
  const tr = view.state.tr
  eachTextblock(view.state, (n, pos) => {
    const attrs = { ...n.attrs }
    for (const [k, v] of Object.entries(f)) if (k in attrs) attrs[k] = v
    if (n.type.name === 'paragraph' && styleIdOf(attrs) === id)
      for (const k of [...SAME_NAME, ...Object.keys(LINE_ATTRS)]) if (k in attrs) attrs[k] = null
    tr.setNodeMarkup(pos, null, attrs)
  })
  view.dispatch(tr)
  editorHooks.metaChanged()
  services.toast('הסגנון "' + st.name + '" עודכן')
}

/** "קביעה כברירת מחדל": העיצוב עובר לסגנון של פסקה רגילה בחיבור הזה @param {any} node @param {Record<string, any>} f */
export async function setParaDefault(node, f) {
  const { meta } = docState,
    id = meta.styles.para[meta.settings.defaultStyle] ? meta.settings.defaultStyle : 'body',
    ok = await confirmDlg(
      'קביעה כברירת מחדל',
      'היישור, הכניסות והמרווחים יחולו על כל הפסקאות הרגילות בחיבור הזה (הסגנון "' +
        meta.styles.para[id].name +
        '"), וגם על פסקאות חדשות.',
      'קביעה'
    )
  if (ok) updateStyleFromPara(node, f, id)
}
