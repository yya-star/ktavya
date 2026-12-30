// רשימת הסגנונות לבחירה – פשוטה וברורה:
// קודם הסגנונות שבשימוש במסמך, אחריהם השאר; שמות מוכרים של Word בעברית; תיאור קצר לכל סגנון (גופן, גודל, יישור, הזחה);
// ו"סגנון חדש מהפסקה" – כמו "צור סגנון" ב־Word: שם, והסגנון לוקח את העיצוב של הפסקה שבה הסמן.
import { shownChars } from '../../doc/leadto.js'
import { el, newId } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { cssFont } from '../../doc/schema.js'
import { lineToStyle } from '../../doc/spacing.js'
import { promptDlg } from '../dom.js'

const WORD_NAMES = {
  normal: 'רגיל',
  title: 'כותרת המסמך',
  subtitle: 'כותרת משנה',
  quote: 'ציטוט',
  'intense quote': 'ציטוט בולט',
  'list paragraph': 'פסקת רשימה',
  'no spacing': 'ללא מרווח',
  'body text': 'גוף טקסט',
  'body text 2': 'גוף טקסט 2',
  'body text 3': 'גוף טקסט 3',
  'body text indent': 'גוף טקסט עם הזחה',
  'footnote text': 'טקסט הערת שוליים',
  'endnote text': 'טקסט הערת סיום',
  caption: 'כיתוב',
  header: 'כותרת עליונה',
  footer: 'כותרת תחתונה',
  'plain text': 'טקסט רגיל',
  'block text': 'טקסט בלוק',
  'normal (web)': 'רגיל (אינטרנט)',
  'toc heading': 'כותרת תוכן עניינים',
  'balloon text': 'טקסט בלונים'
}
export function displayName(st, id) {
  const n = (st && st.name) || id || ''
  const k = n.toLowerCase().trim()
  if (WORD_NAMES[k]) return WORD_NAMES[k]
  let m = /^heading (\d)$/.exec(k)
  if (m) return 'כותרת ' + m[1]
  m = /^toc (\d)$/.exec(k)
  if (m) return 'תוכן עניינים ' + m[1]
  return n
}

export function usedStyles(doc = docState.view?.state.doc) {
  const used = new Set(),
    def = docState.meta?.settings.defaultStyle || 'body'
  doc?.descendants(n => {
    if (n.type.name === 'paragraph') used.add(n.attrs.style || def)
    else if (n.type.name === 'heading') used.add('h' + n.attrs.level)
    return n.isBlock && !n.isTextblock
  })
  return used
}

// סגנונות תו בשימוש (שמות הסימונים שמופיעים בטקסט) – כדי ש"רק בשימוש" לא יסתיר אותם
export function usedCharStyles(doc = docState.view?.state.doc) {
  const used = new Set()
  doc?.descendants(n => {
    // סגנון טקסט בשם חופשי – לפי המזהה שלו
    if (n.isText) for (const m of n.marks) used.add(m.type.name === 'wchar' ? 't:' + m.attrs.id : m.type.name)
  })
  return used
}

const ALIGN = {
  justify: 'מיושר לשני הצדדים',
  center: 'ממורכז',
  right: 'לימין',
  left: 'לשמאל',
  start: 'לימין',
  end: 'לשמאל'
}
export function describe(st) {
  if (!st) return ''
  const a = []
  if (st.font) a.push(st.font)
  if (st.size) a.push(st.size + ' נק׳')
  if (st.bold) a.push('מודגש')
  if (st.italic) a.push('נטוי')
  if (st.underline) a.push('קו תחתון')
  if (st.align && ALIGN[st.align]) a.push(ALIGN[st.align])
  if (st.indent) a.push('הזחה ' + st.indent)
  if (st.firstIndent > 0) a.push('הזחת שורה ראשונה')
  if (st.firstIndent < 0) a.push('הזחה תלויה')
  if (st.indent2) a.push('הזחת שורה שנייה')
  if (st.leadEnd) a.push('דיבור המתחיל עד ' + shownChars(st.leadEnd))
  else if (st.lead) a.push('מילה פותחת מודגשת')
  if (st.lineExact) a.push('שורה ' + st.lineExact + ' נק׳')
  else if (st.lh) a.push('ריווח ' + st.lh)
  if (st.spaceBefore) a.push(st.spaceBefore + ' נק׳ לפני')
  if (st.spaceAfter) a.push(st.spaceAfter + ' נק׳ אחרי')
  return a.join(' · ')
}

// כל הסגנונות: [{ id, name, st, kind:'para'|'heading', used, desc }]
export function styleEntries() {
  const S = docState.meta?.styles
  if (!S) return []
  const used = usedStyles(),
    out = []
  for (const [id, st] of Object.entries(S.para)) {
    if (id === 'note') continue
    out.push({ id, name: displayName(st, id), st, kind: 'para', used: used.has(id), desc: describe(st) })
  }
  for (const l of [1, 2, 3, 4]) {
    if (docState.meta.word && wordHeadingStyle(l) && !used.has('h' + l)) continue // במסמך Word: הכותרת של Word עצמו
    const h = S.heading[l] || {}
    out.push({
      id: 'h' + l,
      name: 'כותרת ' + l + (docState.meta.word && wordHeadingStyle(l) ? ' (רמת מתאר)' : ''),
      st: h,
      kind: 'heading',
      used: used.has('h' + l),
      desc: describe({ ...h, bold: h.bold !== false })
    })
  }
  return out
}

export function fillStyleSelect(select, cur) {
  select.textContent = ''
  const all = styleEntries()
  const opt = e =>
    el(
      'option',
      {
        value: e.id,
        title: e.desc,
        style: { fontFamily: e.st?.font ? cssFont(e.st.font) : null, fontWeight: e.kind === 'heading' ? 700 : null }
      },
      e.name
    )
  const used = all.filter(e => e.used),
    rest = all.filter(e => !e.used)
  if (used.length) {
    const g = el('optgroup', { label: 'בשימוש במסמך' })
    used.forEach(e => g.append(opt(e)))
    select.append(g)
  }
  if (rest.length) {
    const g = el('optgroup', { label: used.length ? 'עוד סגנונות' : 'סגנונות' })
    rest.forEach(e => g.append(opt(e)))
    select.append(g)
  }
  select.append(el('option', { value: '__new' }, '＋ סגנון חדש מהפסקה…'))
  if (cur != null) select.value = cur
}

// סגנון חדש מהפסקה הנוכחית
export async function newStyleFromPara() {
  const v = docState.view,
    $f = v.state.selection.$from
  let node = null,
    pos = 0
  for (let d = $f.depth; d > 0; d--)
    if ($f.node(d).isTextblock) {
      node = $f.node(d)
      pos = $f.before(d)
      break
    }
  if (!node) {
    services.toast('יש להציב את הסמן בפסקה')
    return false
  }
  const S = docState.meta.styles
  let a = node.attrs
  const baseId = node.type.name === 'paragraph' ? a.style || docState.meta.settings.defaultStyle || 'body' : null
  const base = baseId
    ? S.para[baseId]
    : {
        ...S.para[docState.meta.settings.defaultStyle || 'body'],
        ...(S.heading[a.level] || {}),
        bold: S.heading[a.level]?.bold !== false
      }
  const name = (await promptDlg('סגנון חדש', 'שם הסגנון (העיצוב נלקח מהפסקה שבה הסמן)', ''))?.trim()
  if (!name) return false
  node = v.state.doc.nodeAt(pos)
  if (!node?.isTextblock) return false
  if (Object.values(S.para).some(s => displayName(s).trim() === name)) {
    services.toast('כבר יש סגנון בשם הזה')
    return false
  }
  a = node.attrs
  const st = JSON.parse(JSON.stringify(base || {}))
  delete st.word
  delete st.wordDirty
  st.name = name
  const map = {
    align: 'align',
    lastCenter: 'lastCenter',
    indent2: 'indent2',
    lead: 'lead',
    indent: 'indent',
    firstIndent: 'firstIndent',
    spaceBefore: 'spaceBefore',
    spaceAfter: 'spaceAfter',
    font: 'font',
    size: 'size'
  }
  for (const [k, sk] of Object.entries(map)) if (a[k] != null) st[sk] = a[k]
  lineToStyle(st, a, docState.meta)
  // גופן וגודל שהוחלו על כל הטקסט בפסקה (סימני font/size) עוברים לסגנון
  const marks = []
  node.forEach(t => {
    if (t.isText) marks.push(t.marks)
  })
  const common = type => {
    const v0 = marks[0]?.find(m => m.type.name === type)
    return v0 &&
      marks.every(ms => ms.some(m => m.type.name === type && JSON.stringify(m.attrs) === JSON.stringify(v0.attrs)))
      ? v0.attrs
      : null
  }
  const fm = common('font'),
    sm = common('size')
  if (fm?.family) st.font = fm.family
  if (sm?.pt) st.size = sm.pt
  if (common('bold')) st.bold = true
  const id = 'u' + newId().slice(-6)
  st.next = id
  if (docState.meta.word) {
    st.word = 'Ktavya' + id
    st.wordNew = true
    st.basedOn = base?.word || null
  }
  S.para[id] = st
  // הפסקה מקבלת את הסגנון החדש בלי החריגות המקומיות
  const na = { ...a }
  for (const k of [...Object.keys(map), 'lineHeight', 'lineExact', 'lineMin']) if (k in na) na[k] = null
  const tr = v.state.tr
  if (node.type.name === 'paragraph') tr.setNodeMarkup(pos, null, { ...na, style: id })
  else tr.setNodeMarkup(pos, v.state.schema.nodes.paragraph, { id: a.id, style: id })
  if (fm || sm) {
    const from = pos + 1,
      to = pos + 1 + node.content.size
    if (fm) tr.removeMark(from, to, v.state.schema.marks.font)
    if (sm) tr.removeMark(from, to, v.state.schema.marks.size)
  }
  v.dispatch(tr)
  editorHooks.metaChanged()
  events.emit('ribbon')
  services.toast('נוצר הסגנון "' + name + '" והוחל על הפסקה' + (docState.meta.word ? ' (יישמר גם בקובץ ה־Word)' : ''))
  v.focus()
  return true
}

// במסמך Word: סגנון הכותרת של המסמך (heading N), אם יש
export function wordHeadingStyle(l) {
  const P = docState.meta?.styles.para || {}
  return (
    Object.keys(P).find(
      k => P[k]?.word && /^heading\s*\d$/i.test((P[k].name || '').trim()) && +P[k].name.trim().slice(-1) === l
    ) || null
  )
}
