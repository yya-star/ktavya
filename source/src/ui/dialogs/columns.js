// חלון "טורים" כמו "טורים נוספים" ב־Word: דגמים, מספר טורים (עד 6), רווח, קו בין הטורים, ו"חל על":
// כל החיבור (layout.body), מכאן והלאה (מעבר מקטע רציף לפני הפסקה של הסמן) או הטקסט המסומן (מעבר מקטע רציף לפניו,
// ואחריו מעבר שמחזיר את הטורים שהיו). הטורים תמיד ברוחב שווה ומתאזנים בסוף כל קטע (דפדפן: CSS columns, וב־Word: מקטע רציף).
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { MAX_COLS, SECTION_ATTRS, colsActive } from '../../doc/sections.js'
import { setBottomColumns } from '../../doc/model.js'
import { dialog, toast } from '../dom.js'
import { num, chk, row } from './controls.js'
import { setParaCols, curParaCols } from '../../commands/paracols.js'

// הטורים שבתוקף לפני בלוק עליון: מעבר המקטע הרציף האחרון שלפניו (או של החיבור). null = כמו בחיבור
export function colsBefore(doc, blockPos) {
  let cur = { cols: null, colGap: null, colRule: null }
  doc.forEach((n, pos) => {
    if (pos >= blockPos || n.type.name !== 'section_break') return
    cur = { cols: n.attrs.cols, colGap: n.attrs.colGap, colRule: n.attrs.colRule }
  })
  return cur
}

const cont = a => schema.nodes.section_break.create({ ...SECTION_ATTRS, ...a, start: 'continuous', id: newId() })

/** טורים לסוג תוכן בכל החיבור – נשמר בסגנון (styles.para[id].cols / styles.heading[n].cols, כמו בכרטיס הסגנון),
 * ופסקאות מהסוג הזה שהיה להן מספר טורים משלהן חוזרות לסגנון. scope: 'body' | 'headings' | 'h:<רמה>' | 'st:<מזהה סגנון>' */
export function styleColsTargets(meta, scope) {
  const S = meta.styles
  if (scope === 'body') return [['para', meta.settings.defaultStyle || 'body']]
  if (scope === 'headings') return Object.keys(S.heading || {}).map(k => ['heading', k])
  if (scope.startsWith('h:')) return [['heading', scope.slice(2)]]
  if (scope.startsWith('st:')) return [['para', scope.slice(3)]]
  return []
}
function applyStyleCols(meta, scope, cols) {
  const targets = styleColsTargets(meta, scope)
  if (!targets.length) return false
  for (const [kind, id] of targets) {
    const st = meta.styles[kind]?.[id]
    if (st) st.cols = cols
  }
  // פסקאות/כותרות מהסוג הזה עם טורים משלהן – חוזרות לסגנון
  const def = meta.settings.defaultStyle || 'body',
    want = new Set(targets.map(([k, id]) => k + ':' + id))
  const v = docState.view,
    tr = v.state.tr
  v.state.doc.descendants((n, pos) => {
    if (n.type.name !== 'paragraph' && n.type.name !== 'heading') return true
    const key = n.type.name === 'heading' ? 'heading:' + n.attrs.level : 'para:' + (n.attrs.style || def)
    if (n.attrs.cols != null && want.has(key)) tr.setNodeMarkup(pos, null, { ...n.attrs, cols: null })
    return false
  })
  if (tr.docChanged) v.dispatch(tr)
  editorHooks.metaChanged()
  return true
}

/** החלת טורים. o = { cols, gap, rule, scope: 'para' | 'doc' | 'here' | 'sel' | 'body' | 'headings' | 'h:N' | 'st:id' } */
export function applyColumns(o) {
  const meta = docState.meta,
    L = meta.layout
  if (!colsActive(meta)) {
    toast('טורי גוף פועלים בפריסת הדפסה ובתבנית "רגיל" (עימוד ספר › צורת הדף)')
    return false
  }
  const cols = Math.max(1, Math.min(MAX_COLS, Math.round(o.cols) || 1))
  // לפסקה / לפסקאות המסומנות – מאפיין פסקה, בלי מעבר מקטע (הרווח והקו – של החיבור)
  if (o.scope === 'para') return setParaCols(cols)
  if (/^(body|headings|h:|st:)/.test(o.scope)) return applyStyleCols(meta, o.scope, cols)
  if (o.scope === 'doc') {
    const prev = L.body.columns || 1
    L.body.columns = cols
    if (o.gap != null) L.body.colGap = o.gap
    L.body.colRule = !!o.rule
    if (meta.settings.colsFollowBody !== false && cols > 1 !== prev > 1) setBottomColumns(meta, cols > 1 ? 2 : 1)
    editorHooks.metaChanged()
    return true
  }
  const v = docState.view,
    { state } = v,
    { $from, $to } = state.selection
  const a = { cols, colGap: o.gap ?? null, colRule: o.rule ? true : null }
  const start = $from.depth ? $from.before(1) : $from.pos
  const tr = state.tr
  if (o.scope === 'sel' && !state.selection.empty) {
    const end = $to.depth ? $to.after(1) : $to.pos
    const back = colsBefore(state.doc, start)
    tr.insert(end, cont(back))
    tr.insert(start, cont(a))
  } else tr.insert(start, cont(a))
  const at = tr.mapping.map(state.selection.from)
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size))))
  v.dispatch(tr.scrollIntoView())
  v.focus()
  return true
}

// תצוגה קטנה של הטורים
function preview(st) {
  const box = el('div', { class: 'cols-prev' })
  const draw = () => {
    box.replaceChildren()
    box.style.gap = Math.max(2, (st.gap ?? 4) * 1.2) + 'px'
    for (let i = 0; i < st.cols; i++) {
      if (i && st.rule) box.append(el('i', { class: 'cols-rule' }))
      box.append(el('div', { class: 'cols-col' }, ...Array.from({ length: 7 }, () => el('b'))))
    }
  }
  draw()
  return { box, draw }
}

// איזון מדויק של סוף הטורים (pagewrite/colbal.js); false = ההתנהגות הקודמת
function setExact(on) {
  const S = docState.meta.settings
  if (on === (S.colExact !== false)) return
  if (on) delete S.colExact
  else S.colExact = false
  editorHooks.metaChanged()
}

export function columnsDialog(initialScope = 'para') {
  if (docState.activeInner) return toast('כדי לשנות טורי גוף יש לחזור תחילה לגוף החיבור')
  const L = docState.meta.layout
  if (!colsActive(docState.meta)) {
    toast('טורי גוף פועלים בפריסת הדפסה ובתבנית "רגיל" (עימוד ספר › צורת הדף)')
    return
  }
  const v = docState.view,
    hasSel = !v.state.selection.empty
  const st = {
    cols: initialScope === 'doc' ? L.body.columns || 1 : curParaCols() || L.body.columns || 1,
    gap: L.body.colGap ?? 4,
    rule: !!L.body.colRule,
    scope: initialScope,
    exact: docState.meta.settings.colExact !== false
  } // ברירת המחדל – הפסקה
  const pv = preview(st)
  const n = num(
    st.cols,
    x => {
      st.cols = Math.max(1, Math.min(MAX_COLS, x || 1))
      n.value = st.cols
      mark()
      pv.draw()
    },
    1,
    1,
    MAX_COLS
  )
  const presets = el(
    'div',
    { class: 'cols-presets' },
    ...['אחד', 'שניים', 'שלושה', 'ארבעה'].map((name, index) => {
      const k = index + 1
      const b = el(
        'button',
        { type: 'button', class: 'cols-preset', 'data-n': k, title: name + (k === 1 ? ' טור' : ' טורים') },
        el('span', { class: 'cols-ico' }, ...Array.from({ length: k }, () => el('i'))),
        name
      )
      b.onclick = () => {
        st.cols = k
        n.value = k
        mark()
        pv.draw()
      }
      return b
    })
  )
  const mark = () =>
    presets.querySelectorAll('.cols-preset').forEach(b => b.classList.toggle('on', +b.dataset.n === st.cols))
  mark()
  const scopeSel = el(
    'select',
    {},
    el('option', { value: 'para' }, hasSel ? 'הפסקאות המסומנות' : 'הפסקה הזו'),
    el('option', { value: 'doc' }, 'כל החיבור'),
    el('option', { value: 'here' }, 'מכאן והלאה (מעבר מקטע)'),
    ...(hasSel ? [el('option', { value: 'sel' }, 'הטקסט המסומן (מעבר מקטע)')] : [])
  )
  // לפי סוג תוכן בכל החיבור (נשמר בסגנון)
  const M = docState.meta,
    P = M.styles.para || {},
    H = M.styles.heading || {},
    defId = M.settings.defaultStyle || 'body'
  scopeSel.append(
    el(
      'optgroup',
      { label: 'בכל החיבור, לפי סוג' },
      el('option', { value: 'body' }, 'גוף הטקסט (' + (P[defId]?.name || 'גוף') + ')'),
      el('option', { value: 'headings' }, 'כל הכותרות'),
      ...Object.keys(H)
        .sort()
        .map(k => el('option', { value: 'h:' + k }, 'כותרת ' + k))
    )
  )
  const others = Object.entries(P).filter(([id]) => id !== defId)
  if (others.length)
    scopeSel.append(
      el(
        'optgroup',
        { label: 'בכל החיבור, לפי סגנון' },
        ...others.map(([id, s]) => el('option', { value: 'st:' + id }, s.name || id))
      )
    )
  scopeSel.value = st.scope
  const gapInput = num(
    st.gap,
    x => {
      st.gap = x
      pv.draw()
    },
    0.5,
    0,
    30
  )
  const ruleInput = chk(
    st.rule,
    x => {
      st.rule = x
      pv.draw()
    },
    'קו בין הטורים'
  )
  const scopeHint = el('div', { class: 'hint cols-scope-hint' })
  const showScope = () => {
    const local = st.scope === 'para' || /^(body|headings|h:|st:)/.test(st.scope)
    gapInput.disabled = local
    const check = ruleInput.matches('input') ? ruleInput : ruleInput.querySelector('input')
    if (check) check.disabled = local
    scopeHint.textContent =
      st.scope === 'para'
        ? 'מספר הטורים חל רק על הפסקה או הפסקאות המסומנות. הרווח והקו מתקבלים מהחיבור או המקטע.'
        : local
          ? 'מספר הטורים נשמר בסגנון וחל גם על פסקאות עתידיות. הרווח והקו מתקבלים מהחיבור או המקטע.'
          : st.scope === 'doc'
            ? 'הגדרה כללית של טורי הגוף בחיבור. הגדרות מקומיות וסגנונות עשויים לגבור עליה.'
            : 'מספר הטורים, הרווח והקו יוחלו באמצעות מעבר מקטע רציף.'
  }
  const drafts = new Map()
  scopeSel.onchange = () => {
    drafts.set(st.scope, st.cols)
    st.scope = scopeSel.value
    const target = styleColsTargets(M, st.scope)[0]
    const inherited = target && M.styles[target[0]]?.[target[1]]?.cols
    st.cols = drafts.get(st.scope) ?? ((st.scope === 'para' ? curParaCols() : inherited) || L.body.columns || 1)
    n.value = st.cols
    mark()
    pv.draw()
    showScope()
  }
  showScope()
  const body = el(
    'div',
    {},
    el('div', { class: 'frm cols-scope' }, ...row('חל על', scopeSel), ...row('', scopeHint)),
    presets,
    el(
      'div',
      { class: 'frm' },
      ...row('מספר טורים', n),
      ...row('רווח בין טורים', el('span', {}, gapInput, ' מ״מ')),
      ...row('', ruleInput),
      ...row(
        '',
        chk(
          st.exact,
          x => {
            st.exact = x
          },
          'סוף הטורים בדיוק באותו גובה (הגדרה לכל החיבור)'
        )
      ) // בלי סימון – איזון של הדפדפן בלבד
    ),
    pv.box,
    el(
      'div',
      { class: 'hint' },
      'הטורים ברוחב שווה ומתאזנים בסוף כל קטע. ביצוא ל־Word נוסף מעבר מקטע רק היכן שמספר הטורים משתנה. כותרת יכולה להיות ברוחב מלא מעל הטורים: סגנונות › עריכת סגנון הכותרת › "בחיבור בטורים".'
    )
  )
  dialog({
    title: initialScope === 'doc' ? 'טורים לכל החיבור' : 'טורים',
    size: 'small',
    body,
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          setExact(st.exact)
          return applyColumns(st)
        }
      },
      { label: 'ביטול' }
    ]
  })
}
