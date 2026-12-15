// מספור סעיפים אוטומטי (לפי סגנון הפסקה) והמרת מספרים שהוקלדו ביד למספור אוטומטי.
// המספר אינו חלק מהטקסט: הוא מחושב מחדש בכל שינוי (הוספה, מחיקה או העברה של סעיף),
// ומתחיל מחדש אחרי כל כותרת (או רק אחרי כותרות עד רמה שנבחרה).
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { el, PARA_NUM_FORMATS } from '../util.js'
import { hebValue } from '../io/mergedocx.js'
import { dialog } from '../ui/dom.js'

const styleIdOf = node => node.attrs.style || docState.meta.settings.defaultStyle || 'body'
function curPara() {
  const $f = docState.view.state.selection.$from
  for (let d = $f.depth; d >= 0; d--) if ($f.node(d).type.name === 'paragraph') return [$f.node(d), $f.before(d)]
  return null
}

export function setSeifFormat(sid, fmt, reset) {
  const st = docState.meta.styles.para[sid]
  if (!st) return
  st.num = fmt === 'none' ? undefined : fmt
  if (reset != null) st.numReset = reset
  editorHooks.metaChanged()
}

// הפסקה שהסמן בה: עם מספר / בלי מספר (בתוך סגנון ממוספר)
export function toggleThisNumbered() {
  const c = curPara()
  if (!c) return
  const [node, pos] = c
  docState.view.dispatch(
    docState.view.state.tr.setNodeMarkup(pos, null, {
      ...node.attrs,
      numbered: node.attrs.numbered === false ? null : false
    })
  )
  docState.view.focus()
}

// דפוסים של מספר שהוקלד בתחילת פסקה
const T = '([א-ת]{1,4}(?:[׳״\'"][א-ת]?)?)'
const PATTERNS = [
  ['seif', new RegExp('^\\s*סעיף\\s+' + T + '[.:]?\\s+')],
  ['ot', new RegExp('^\\s*אות\\s+' + T + '[.:]?\\s+')],
  ['paren-heb', new RegExp('^\\s*\\(' + T + '\\)\\s*')],
  ['bracket-heb', new RegExp('^\\s*\\[' + T + '\\]\\s*')],
  ['heb-paren', new RegExp('^\\s*' + T + '\\)\\s+')],
  ['heb-dot', new RegExp('^\\s*' + T + '\\.\\s+')],
  ['heb-g', /^\s*([א-ת]{0,3}[׳״'"][א-ת]?)\s+/],
  ['num-dot', /^\s*(\d{1,3})[.)]\s+/]
]
export function detectTyped(text) {
  for (const [fmt, re] of PATTERNS) {
    const m = text.match(re)
    if (!m) continue
    const v = fmt === 'num-dot' ? +m[1] : hebValue(m[1])
    if (v == null || v < 1) continue
    if (fmt === 'heb-g' && !/[׳״'"]/.test(m[1])) continue
    return { fmt, value: v, len: m[0].length }
  }
  return null
}

// המרה: בכל סגנון שבו לפחות שני סעיפים מתחילים במספר – המספר נמחק מהטקסט, הסגנון מקבל מספור אוטומטי,
// ופסקאות באותו סגנון שלא היה בהן מספר מסומנות "בלי מספר" (כדי שלא יקבלו מספר פתאום)
export function convertTyped({ dry = false } = {}) {
  const doc = docState.view.state.doc,
    found = new Map()
  doc.forEach((node, pos) => {
    if (node.type.name !== 'paragraph') return
    const sid = styleIdOf(node)
    if (!found.has(sid)) found.set(sid, { hits: [], misses: [] })
    const first = node.firstChild
    const d = first && first.isText ? detectTyped(first.text) : null
    found.get(sid)[d ? 'hits' : 'misses'].push({ node, pos, d })
  })
  const plan = []
  for (const [sid, g] of found) {
    if (g.hits.length < 2) continue
    const counts = {}
    for (const h of g.hits) counts[h.d.fmt] = (counts[h.d.fmt] || 0) + 1
    const fmt = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    const hits = g.hits.filter(h => h.d.fmt === fmt)
    if (hits.length < 2) continue
    // בדיקת רצף: מתחיל מחדש ב־1, ודילוגים
    const gaps = []
    for (let i = 1; i < hits.length; i++) {
      const a = hits[i - 1].d.value,
        b = hits[i].d.value
      if (b !== 1 && b !== a + 1) gaps.push([a, b])
    }
    plan.push({ sid, fmt, hits, misses: g.misses.concat(g.hits.filter(h => h.d.fmt !== fmt)), gaps })
  }
  if (dry || !plan.length) return plan
  const v = docState.view
  let tr = v.state.tr
  for (const p of plan) {
    for (const h of p.hits) {
      const from = tr.mapping.map(h.pos + 1)
      tr = tr.delete(from, from + h.d.len)
      if (h.node.attrs.numbered === false)
        tr = tr.setNodeMarkup(tr.mapping.map(h.pos), null, { ...h.node.attrs, numbered: null })
    }
    for (const m of p.misses)
      if (m.node.content.size) tr = tr.setNodeMarkup(tr.mapping.map(m.pos), null, { ...m.node.attrs, numbered: false })
    const st = docState.meta.styles.para[p.sid]
    if (st) {
      st.num = p.fmt
      st.numReset = st.numReset || 4
    }
  }
  v.dispatch(tr.scrollIntoView())
  editorHooks.metaChanged()
  return plan
}

const gl = n => PARA_NUM_FORMATS['heb-g'].f(n)
export function seifDialog() {
  const c = curPara()
  const sid = c ? styleIdOf(c[0]) : docState.meta.settings.defaultStyle || 'body'
  const st = docState.meta.styles.para[sid] || {}
  const fmt = el(
    'select',
    { class: 'inp' },
    ...Object.entries(PARA_NUM_FORMATS).map(([k, f]) => el('option', { value: k }, f.name))
  )
  fmt.value = st.num || 'none'
  const reset = el(
    'select',
    { class: 'inp' },
    el('option', { value: 4 }, 'אחרי כל כותרת'),
    el('option', { value: 1 }, 'אחרי כותרת רמה 1 בלבד'),
    el('option', { value: 2 }, 'אחרי כותרת רמה 1–2'),
    el('option', { value: 3 }, 'אחרי כותרת רמה 1–3')
  )
  reset.value = String(st.numReset || 4)
  const plan = convertTyped({ dry: true })
  const conv = plan.length
    ? el(
        'div',
        { class: 'hint', style: { marginTop: '10px' } },
        'נמצאו מספרים שהוקלדו ביד: ',
        ...plan.map(
          p =>
            `${docState.meta.styles.para[p.sid]?.name || p.sid} – ${p.hits.length} סעיפים (${PARA_NUM_FORMATS[p.fmt].name})${
              p.gaps.length
                ? ', דילוגים: ' +
                  p.gaps
                    .slice(0, 4)
                    .map(([a, b]) => gl(a) + '→' + gl(b))
                    .join(' ')
                : ''
            }. `
        )
      )
    : null
  const body = el(
    'div',
    { style: { lineHeight: 1.9 } },
    el('div', {}, 'סגנון: ', el('b', {}, st.name || sid)),
    el('label', { style: { display: 'block' } }, 'מספור: ', fmt),
    el('label', { style: { display: 'block' } }, 'מתחיל מחדש: ', reset),
    el(
      'div',
      { class: 'hint' },
      'המספר מתעדכן לבד כשמוסיפים, מוחקים או מזיזים סעיף. פסקה אחת בלי מספר: "פסקה זו בלי מספר".'
    ),
    conv
  )
  const buttons = [
    {
      label: 'החלה',
      cls: 'pri',
      click: () => {
        setSeifFormat(sid, fmt.value, +reset.value)
        services.toast(fmt.value === 'none' ? 'המספור הוסר מהסגנון' : 'מספור אוטומטי בסגנון ' + (st.name || sid))
      }
    }
  ]
  if (plan.length)
    buttons.push({
      label: 'המרת המספרים שהוקלדו',
      click: () => {
        const done = convertTyped()
        const n = done.reduce((s, p) => s + p.hits.length, 0)
        const gaps = done.flatMap(p => p.gaps)
        services.toast(
          `הומרו ${n} סעיפים למספור אוטומטי.` +
            (gaps.length
              ? ` שימו לב: במקור היו דילוגים במספור (${gaps
                  .slice(0, 3)
                  .map(([a, b]) => gl(a) + '→' + gl(b))
                  .join(', ')}); עכשיו המספור רציף.`
              : ''),
          [],
          9000
        )
      }
    })
  buttons.push({ label: 'ביטול' })
  dialog({ title: 'מספור סעיפים אוטומטי', size: 'small', body, buttons })
}
