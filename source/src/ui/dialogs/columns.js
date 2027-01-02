// חלון "טורים" כמו "טורים נוספים" ב־Word, עם הרמות בצד (הפסקה, החיבור, סגנון, סוגי הערות): דגמים, מספר טורים (עד 6), רווח, קו בין הטורים, ו"חל על":
// כל החיבור (layout.body), מכאן והלאה (מעבר מקטע רציף לפני הפסקה של הסמן) או הטקסט המסומן (מעבר מקטע רציף לפניו,
// ואחריו מעבר שמחזיר את הטורים שהיו). הטורים תמיד ברוחב שווה ומתאזנים בסוף כל קטע (דפדפן: CSS columns, וב־Word: מקטע רציף).
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { MAX_COLS, SECTION_ATTRS, colsActive, colsSettable, sidesTemplate } from '../../doc/sections.js'
import { setBottomColumns } from '../../doc/model.js'
import { dialog, toast } from '../dom.js'
import { num, chk, row } from './controls.js'
import { COLS_KEPT, setParaCols, curParaCols } from '../../commands/paracols.js'
import { noteColsPanel } from './notecols.js'
import { gapSyncRow } from './gapsync.js'
import { wordColumnsDialog } from './wordsection.js'
import { runCommand } from '../../commands.js'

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
function applyStyleCols(meta, scope, cols, keepLocal) {
  const targets = styleColsTargets(meta, scope)
  if (!targets.length) return false
  for (const [kind, id] of targets) {
    const st = meta.styles[kind]?.[id]
    if (st) st.cols = cols
  }
  if (keepLocal) {
    editorHooks.metaChanged()
    return true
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
  if (!colsSettable(meta)) {
    toast('במסמך הזה אין טורים לטקסט הראשי.')
    return false
  }
  const cols = Math.max(1, Math.min(MAX_COLS, Math.round(o.cols) || 1))
  // לפסקה / לפסקאות המסומנות – מאפיין פסקה, בלי מעבר מקטע (הרווח והקו – של החיבור)
  if (o.scope === 'para') return setParaCols(cols)
  if (/^(body|headings|h:|st:)/.test(o.scope)) return applyStyleCols(meta, o.scope, cols, o.keepLocal)
  if (o.scope === 'doc') {
    const prev = L.body.columns || 1
    L.body.columns = cols
    if (o.gap != null) L.body.colGap = o.gap
    L.body.colRule = !!o.rule
    // תבניות שכבר נשמרו בחיבור מקבלות את אותם טורים, כדי שמעבר אליהן לא יחזיר את הקודמים
    for (const saved of Object.values(meta.layouts || {}))
      if (saved?.body) Object.assign(saved.body, { columns: cols, colRule: L.body.colRule, colGap: L.body.colGap })
    // בתבנית תורנית הטורים של הביאורים שייכים לתבנית
    const follow = !sidesTemplate(meta) && (L.template === 'regular' || meta.settings.printLayout === true)
    if (follow && meta.settings.colsFollowBody !== false && cols > 1 !== prev > 1)
      setBottomColumns(meta, cols > 1 ? 2 : 1)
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
    // בחירה עד תחילת הפסקה הבאה מסתיימת לפני אותה פסקה.
    const next = o.excludeNext && $to.depth === 1 && !$to.parentOffset && $to.before(1) > start
    const end = next ? $to.before(1) : $to.depth ? $to.after(1) : $to.pos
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

// מה קובע את הטורים של הפסקה שבסמן, לפי הסדר של colsFor: הפסקה, הסגנון, מעבר מקטע, החיבור
function colsSource() {
  const M = docState.meta,
    v = docState.view,
    $f = v.state.selection.$from
  const blk = $f.depth ? $f.node(1) : null
  const def = M.settings.defaultStyle || 'body'
  if (blk && (blk.type.name === 'paragraph' || blk.type.name === 'heading')) {
    if (blk.attrs.cols != null) return { n: blk.attrs.cols, level: 'para', text: 'נקבע בפסקה עצמה' }
    const heading = blk.type.name === 'heading'
    const id = heading ? String(blk.attrs.level) : blk.attrs.style || def
    const st = M.styles[heading ? 'heading' : 'para']?.[id]
    if (st?.cols != null)
      return {
        n: st.cols,
        level: 'style',
        scope: heading ? 'h:' + id : id === def ? 'body' : 'st:' + id,
        text: 'נקבע בסגנון "' + (heading ? 'כותרת ' + id : st.name || id) + '"'
      }
  }
  const brk = colsBefore(v.state.doc, $f.depth ? $f.before(1) : $f.pos)
  if (brk.cols != null) return { n: brk.cols, level: 'para', text: 'נקבע במעבר מקטע לפני הפסקה' }
  return { n: M.layout.body.columns || 1, level: 'doc', text: 'נקבע בהגדרה של כל החיבור' }
}

const levelOf = scope =>
  scope === 'notes' ? 'notes' : scope === 'doc' ? 'doc' : /^(body|headings|h:|st:)/.test(scope) ? 'style' : 'para'

// בלי אישור הטיוטה נזרקת עם סגירת החלון. עריכת סגנון משאירה את החריגים המקומיים בפסקאות.
export function columnDraft(report = toast) {
  const M = docState.meta,
    v = docState.view,
    initialAlign = userPrefs.prefs.colAutoAlign,
    selection = v.state.selection
  let autoAlign = initialAlign
  const pending = new Map()
  const validate = () => {
    if (docState.meta !== M || docState.view !== v) return 'החיבור השתנה. יש לפתוח מחדש את חלון הטורים.'
    if (pending.size && !colsSettable(M)) return 'במסמך הזה אין טורים לטקסט הראשי.'
    // מעבר מקטע משנה את הבחירה. טווחי הפסקאות והמקטע חופפים.
    const local = ['para', 'here', 'sel'].filter(scope => pending.has(scope))
    if (local.length > 1) return 'נבחרו טווחים חופפים. יש להסיר בעזרת × את השינוי המיותר בפסקאות או במקטע.'
    if (local.length && !selection.eq(v.state.selection)) return 'הבחירה השתנתה. יש לפתוח מחדש את חלון הטורים.'
    if (pending.has('sel') && selection.empty) return 'יש לסמן את הפסקאות למקטע.'
    if (pending.has('para') && !curParaCols()) return 'יש לבחור פסקה או כותרת בגוף החיבור.'
    for (const { scope, cols, gap } of pending.values()) {
      if (!Number.isInteger(cols) || cols < 1 || cols > MAX_COLS) return 'יש לבחור מספר טורים תקין.'
      if (gap != null && (!Number.isFinite(gap) || gap < 0 || gap > 30)) return 'הרווח התקין הוא בין 0 ל־30 מ״מ.'
      if (scope === 'doc' || local.includes(scope)) continue
      const targets = styleColsTargets(M, scope)
      if (!targets.length || targets.some(([kind, id]) => !M.styles[kind]?.[id]))
        return 'הסגנון שנבחר אינו זמין. יש לבחור סגנון אחר.'
    }
  }
  const commit = notes => {
    // בודקים את כל היעדים לפני ששינוי ראשון מגיע לחיבור או להעדפות.
    const error = validate()
    if (error) {
      report(error)
      return false
    }
    // ההגדרות הרחבות קודמות למקומיות, בלי תלות בסדר המעבר בין הלשוניות.
    const rank = s => (s === 'doc' ? 0 : s === 'headings' ? 1 : levelOf(s) === 'style' ? 2 : 3)
    const changes = [...pending.values()].sort((a, b) => rank(a.scope) - rank(b.scope))
    for (const change of changes) if (!applyColumns(change)) return false
    if (notes.dirty()) {
      notes.apply()
      editorHooks.metaChanged()
    }
    if (autoAlign !== initialAlign && autoAlign !== userPrefs.prefs.colAutoAlign) {
      userPrefs.prefs.colAutoAlign = autoAlign
      userPrefs.savePrefs()
    }
    return true
  }
  return {
    pending,
    stage: (values, name) => pending.set(values.scope, { ...values, name, keepLocal: true, excludeNext: true }),
    setAutoAlign: on => {
      autoAlign = on
    },
    commit
  }
}

// initialScope: 'para' | 'doc' | 'notes' | אחד מתחומי הסגנון ('body', 'h:1'…)
export function columnsDialog(initialScope = null) {
  if (docState.meta.word) return wordColumnsDialog()
  let closeMe = null
  const ux = userPrefs.prefs.uxPrint !== false
  const draft = columnDraft()
  // מתוך ביאור – הטורים של הביאורים
  if (docState.activeInner) initialScope = 'notes'
  const M = docState.meta,
    L = M.layout
  const textOn = colsSettable(M)
  // בעימוד תורני נפתחים קודם הטורים של ההערות, אלא אם ביקשו במפורש את הטקסט הראשי
  const torani = L.template !== 'regular' && M.settings?.printLayout !== true
  if (!textOn) initialScope = 'notes'
  initialScope ||= torani ? 'notes' : 'para'
  // הטורים נשמרים, אבל בעמודים שרואים עכשיו הם לא יופיעו
  const kept = !colsActive(M) || (sidesTemplate(M) && (torani || M.settings?.plPaginate === 'template'))
  const v = docState.view,
    hasSel = !v.state.selection.empty
  const src = textOn ? colsSource() : null
  const st = {
    cols: initialScope === 'doc' ? L.body.columns || 1 : curParaCols() || L.body.columns || 1,
    gap: L.body.colGap ?? 4,
    rule: !!L.body.colRule,
    scope: initialScope === 'notes' ? 'para' : initialScope
  }
  let level = levelOf(initialScope),
    dirty = false
  // שינוי הטווח להצגה אינו עריכה. הטיוטות נשארות זמינות גם כשמאשרים מתוך סוגי ההערות.
  const pending = draft.pending
  const summary = el('div', { class: 'hint', role: 'status' })
  const touch = () => {
    dirty = true
    if (!ux) return
    const name = level === 'doc' ? 'כל החיבור' : (level === 'style' ? styleSel : paraSel).selectedOptions[0].textContent
    draft.stage(st, name)
    drawPending()
  }
  const drawPending = () => {
    summary.replaceChildren()
    summary.hidden = !pending.size
    if (!pending.size) return
    summary.append('שינויים לאישור בטורי הגוף ')
    for (const { scope, cols, name } of pending.values()) {
      const label = name + ' · ' + cols
      summary.append(
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            title: 'ביטול השינוי – ' + name,
            'aria-label': 'ביטול השינוי – ' + label,
            onclick: () => {
              pending.delete(scope)
              if (st.scope === scope) setScope(scope)
              drawPending()
            }
          },
          label + ' ×'
        )
      )
    }
  }
  const pv = preview(st)
  const n = num(
    st.cols,
    x => {
      st.cols = Math.max(1, Math.min(MAX_COLS, (ux ? Math.round(x) : x) || 1))
      n.value = st.cols
      touch()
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
        touch()
        mark()
        pv.draw()
      }
      return b
    })
  )
  const mark = () =>
    presets.querySelectorAll('.cols-preset').forEach(b => b.classList.toggle('on', +b.dataset.n === st.cols))
  mark()
  // בתוך "הפסקה הזו": הפסקה, מכאן והלאה, הטקסט המסומן
  const paraSel = el(
    'select',
    { 'aria-label': 'חל על' },
    el('option', { value: 'para' }, hasSel ? 'הפסקאות המסומנות' : 'הפסקה הזו בלבד'),
    el('option', { value: 'here' }, ux ? 'מתחילת הפסקה והלאה (מעבר מקטע)' : 'מכאן והלאה (מעבר מקטע)'),
    ...(hasSel ? [el('option', { value: 'sel' }, ux ? 'פסקאות שלמות (מעברי מקטע)' : 'הטקסט המסומן (מעבר מקטע)')] : [])
  )
  // בתוך "לפי סגנון": גוף, כותרות, סגנונות אחרים
  const P = M.styles.para || {},
    H = M.styles.heading || {},
    defId = M.settings.defaultStyle || 'body'
  const styleSel = el(
    'select',
    { 'aria-label': 'סגנון' },
    el('option', { value: 'body' }, 'גוף הטקסט (' + (P[defId]?.name || 'גוף') + ')'),
    el('option', { value: 'headings' }, 'כל הכותרות'),
    ...Object.keys(H)
      .sort()
      .map(k => el('option', { value: 'h:' + k }, 'כותרת ' + k)),
    ...Object.entries(P)
      .filter(([id]) => id !== defId)
      .map(([id, s]) => el('option', { value: 'st:' + id }, s.name || id))
  )
  if (levelOf(st.scope) === 'style') styleSel.value = st.scope
  else if (src?.level === 'style') styleSel.value = src.scope
  if (levelOf(st.scope) === 'para') paraSel.value = st.scope
  const gapInput = num(
    st.gap,
    x => {
      st.gap = ux ? Math.max(0, Math.min(30, x ?? L.body.colGap ?? 4)) : x
      if (ux) gapInput.value = st.gap
      touch()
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
      touch()
      pv.draw()
    },
    'קו בין הטורים'
  )
  const scopeHint = el('div', { class: 'hint cols-scope-hint' })
  const drafts = new Map()
  const setScope = scope => {
    if (!ux) drafts.set(st.scope, st.cols)
    st.scope = scope
    const target = styleColsTargets(M, scope)[0]
    const inherited = target && M.styles[target[0]]?.[target[1]]?.cols
    st.cols =
      drafts.get(scope) ??
      ((scope === 'para' ? curParaCols() : scope === 'doc' ? null : inherited) || L.body.columns || 1)
    if (ux) {
      st.gap = L.body.colGap ?? 4
      st.rule = !!L.body.colRule
      Object.assign(st, pending.get(scope))
      gapInput.value = st.gap
      ruleInput.querySelector('input').checked = st.rule
    }
    n.value = st.cols
    mark()
    pv.draw()
    showScope()
  }
  paraSel.onchange = () => {
    if (!ux) touch()
    setScope(paraSel.value)
  }
  styleSel.onchange = () => {
    if (!ux) touch()
    setScope(styleSel.value)
  }
  const paraRow = row('חל על', paraSel),
    styleRow = row('סגנון', styleSel)
  const showScope = () => {
    const local = st.scope === 'para' || levelOf(st.scope) === 'style'
    gapInput.disabled = local
    const check = ruleInput.matches('input') ? ruleInput : ruleInput.querySelector('input')
    if (check) check.disabled = local
    paraRow.forEach(e => (e.hidden = level !== 'para'))
    styleRow.forEach(e => (e.hidden = level !== 'style'))
    scopeHint.textContent =
      st.scope === 'para'
        ? 'מספר הטורים חל רק על הפסקה או הפסקאות המסומנות. הרווח והקו מתקבלים מהחיבור או המקטע.'
        : local
          ? ux
            ? 'השינוי יחול על פסקאות בסגנון הזה, כולל פסקאות חדשות. פסקאות עם הגדרה מקומית ישמרו עליה.'
            : 'מספר הטורים נשמר בסגנון וחל גם על פסקאות עתידיות. הרווח והקו מתקבלים מהחיבור או המקטע.'
          : st.scope === 'doc'
            ? 'הגדרה כללית של טורי הגוף בחיבור. הגדרות של סגנון או של פסקה גוברות עליה.'
            : 'מספר הטורים, הרווח והקו יוחלו באמצעות מעבר מקטע רציף.'
  }
  const notes = noteColsPanel(M)
  const textPane = el(
    'div',
    { class: 'cols-text' },
    el('div', { class: 'frm cols-scope' }, ...paraRow, ...styleRow, ...row('', scopeHint)),
    presets,
    el(
      'div',
      { class: 'frm' },
      ...row('מספר טורים', n),
      ...row('רווח בין טורים', el('span', {}, gapInput, ' מ״מ')),
      ...row('', ruleInput),
      ...gapSyncRow(notes.gap),
      // סוף הטורים בדיוק באותו גובה – בלחיצה, בסיום הכתיבה (ui/pages/colalign.js)
      ...row(
        '',
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              if (ux && !draft.commit(notes)) return
              closeMe?.()
              // בלי עימוד מחדש היישור מסתמך על מספר הטורים מלפני האישור.
              if (ux && services.pageWrite?.active) services.pageWrite.paginate(true)
              runCommand('columns_align')
            }
          },
          ux ? 'אישור ויישור טורים' : 'יישור טורים – סוף הטורים באותו גובה'
        )
      ),
      ...row(
        '',
        chk(
          userPrefs.prefs.colAutoAlign,
          x => {
            if (ux) {
              draft.setAutoAlign(x)
              return
            }
            userPrefs.prefs.colAutoAlign = x
            userPrefs.savePrefs()
          },
          'יישור אוטומטי כמה שניות אחרי שמפסיקים להקליד (עד 150 עמודים)'
        )
      )
    ),
    pv.box,
    el(
      'div',
      { class: 'hint' },
      'הטורים ברוחב שווה ומתאזנים בסוף כל קטע. ביצוא ל־Word נוסף מעבר מקטע רק היכן שמספר הטורים משתנה. כותרת יכולה להיות ברוחב מלא מעל הטורים: סגנונות › עריכת סגנון הכותרת › "בחיבור בטורים".'
    )
  )
  const LEVELS = [
    ['para', hasSel ? (ux ? 'הפסקאות המסומנות' : 'הטקסט המסומן') : 'הפסקה הזו'],
    ['doc', 'כל החיבור'],
    ['style', 'לפי סגנון'],
    ['notes', 'סוגי הערות']
  ]
  const nav = el('div', { class: 'cols-nav', role: 'tablist', 'aria-orientation': 'vertical' })
  const goLevel = lv => {
    level = lv
    for (const b of nav.children) {
      const on = b.dataset.level === lv
      b.classList.toggle('on', on)
      b.setAttribute('aria-selected', String(on))
    }
    textPane.hidden = lv === 'notes'
    notes.el.hidden = lv !== 'notes'
    if (lv === 'para') setScope(paraSel.value)
    else if (lv === 'doc') setScope('doc')
    else if (lv === 'style') setScope(styleSel.value)
  }
  for (const [lv, name] of LEVELS) {
    const off = lv !== 'notes' && !textOn
    nav.append(
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'cols-level',
          'data-level': lv,
          disabled: off,
          title: off ? 'במסמך הזה אין טורים לטקסט הראשי' : '',
          onclick: () => goLevel(lv)
        },
        name
      )
    )
  }
  // מה קובע עכשיו את הטורים של הפסקה שבסמן – עם מעבר לרמה ההיא
  const now = src
    ? el(
        'div',
        { class: 'cols-now' },
        'בפסקה שבסמן: ' + src.n + ' ' + (src.n === 1 ? 'טור' : 'טורים') + ' – ' + src.text + '. ',
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              if (src.level === 'style') styleSel.value = src.scope
              goLevel(src.level)
            }
          },
          'לשם'
        )
      )
    : el('div', { class: 'cols-now' }, 'כאן קובעים את הטורים של סוגי ההערות.')
  const body = el(
    'div',
    { class: 'cols-dlg' },
    now,
    textOn && kept && el('div', { class: 'hint cols-kept' }, COLS_KEPT),
    ux && summary,
    el('div', { class: 'cols-main' }, nav, textPane, notes.el)
  )
  goLevel(level)
  dirty = false
  closeMe = dialog({
    title: 'טורים',
    size: 'mid',
    body,
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          if (ux) return draft.commit(notes)
          let ok = true
          if (notes.dirty()) {
            notes.apply()
            editorHooks.metaChanged()
          }
          if (textOn && dirty && level !== 'notes') ok = applyColumns(st)
          return ok
        }
      },
      { label: 'ביטול' }
    ]
  }).close
}
