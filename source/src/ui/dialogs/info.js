// ספירת מילים ועזרה
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { dialog } from '../dom.js'
import { commands, keyedStyleName, shortcutMap, OFFICE_NOTE_KEYS } from '../../commands.js'
import { keyName } from '../../editor/notes.js'

// ===================== ספירה =====================
export function wordCount() {
  const doc = docState.view.state.doc
  let bodyText = ''
  const per = {}
  doc.descendants((n, pos, parent) => {
    if (n.type.name === 'note') {
      const s = n.attrs.sys
      per[s] = per[s] || { notes: 0, text: '' }
      per[s].notes++
      per[s].text += ' ' + directText(n)
      return true
    }
    if (n.isTextblock) {
      bodyText += ' ' + directText(n)
    }
    return true
  })
  const wc = t => (t.match(/[^\s￼]+/g) || []).length
  const cc = t => t.replace(/[\s￼]/g, '').length
  const t = el('table', { class: 'tbl' })
  t.append(
    el('tr', {}, el('th', {}, ''), el('th', {}, 'מילים'), el('th', {}, 'תווים (ללא רווחים)'), el('th', {}, 'הערות'))
  )
  t.append(
    el('tr', {}, el('td', {}, 'גוף החיבור'), el('td', {}, wc(bodyText)), el('td', {}, cc(bodyText)), el('td', {}, ''))
  )
  let tw = wc(bodyText),
    tc = cc(bodyText)
  for (const s of docState.meta.systems) {
    const p = per[s.id]
    if (!p) continue
    tw += wc(p.text)
    tc += cc(p.text)
    t.append(
      el('tr', {}, el('td', {}, s.name), el('td', {}, wc(p.text)), el('td', {}, cc(p.text)), el('td', {}, p.notes))
    )
  }
  t.append(
    el(
      'tr',
      { style: { fontWeight: 700 } },
      el('td', {}, 'סך הכול'),
      el('td', {}, tw),
      el('td', {}, tc),
      el('td', {}, '')
    )
  )
  dialog({ title: 'ספירת מילים ותווים', size: 'small', body: t, buttons: [{ label: 'סגירה' }] })
}
function directText(n) {
  let s = ''
  n.forEach(c => {
    if (c.isText) s += c.text
    else if (c.type.name === 'note') s += '￼'
    else s += ' '
  })
  return s
}

// ===================== עזרה =====================
/** כל הקיצורים: [קיצור, שם הפעולה, תחום] */
export const shortcutRows = () =>
  Object.entries(shortcutMap())
    .map(([k, id]) => {
      const style = keyedStyleName(id)
      if (style) return [keyName(k), 'סגנון: ' + style, 'סגנונות']
      const name = id.startsWith('note:')
        ? 'ביאור: ' + docState.sys(id.slice(5)).name + (OFFICE_NOTE_KEYS[k] ? ' (כמו ב־Word)' : ' (פתיחה וסגירה)')
        : (commands.get(id) || {}).name
      return [keyName(k), name, id.startsWith('note:') ? 'הערות' : (commands.get(id) || {}).group]
    })
    .sort((a, b) => (a[2] || '').localeCompare(b[2] || ''))

export const credits = () =>
  el(
    'p',
    { class: 'hint', style: { marginTop: '12px' } },
    'אייקונים: Fluent System Icons ‏© Microsoft Corporation (רישיון MIT), Lucide ‏(רישיון ISC). ',
    'גופנים: Frank Ruhl Libre, David Libre, Noto Hebrew (רישיון SIL OFL). פירוט ורישיונות – בקובץ vendor/NOTICES.md שבקוד המקור.'
  )

export function helpDialog() {
  const t = el('table', { class: 'tbl' })
  for (const [k, n, g] of shortcutRows())
    t.append(
      el(
        'tr',
        {},
        el('td', { style: { color: 'var(--muted)' } }, g),
        el('td', {}, n),
        el('td', { style: { direction: 'ltr', textAlign: 'right', fontFamily: 'monospace' } }, k)
      )
    )
  dialog({
    title: 'עזרה – ״רושם״',
    size: 'mid',
    body: el(
      'div',
      {},
      el(
        'div',
        { style: { lineHeight: 1.7, marginBottom: '10px' } },
        el('b', {}, 'עיקרי העבודה: '),
        'כותבים בגוף החיבור. כדי להוסיף ביאור, מקישים על קיצור המערכת (למשל Ctrl+1) – גם באמצע מילה – והציון נכנס אחרי המילה השלמה. כותבים את הביאור ומקישים שוב על אותו קיצור או Esc, והסמן חוזר בדיוק למקום שממנו יצאתם. ',
        'לחיצה על ציון פותחת את הביאור, ולחיצה נוספת סוגרת. בביאור אפשר להוסיף ביאור מקונן. ',
        el('br'),
        el('b', {}, 'כמו ב־Word: '),
        'Ctrl+Alt+F – הערת שוליים, Ctrl+Alt+D – הערת סוף (בנוסף ל־Ctrl+4 ו־Ctrl+5). הן יוצאות ל־Word כהערות אמיתיות. ',
        el('br'),
        el('b', {}, 'עימוד: '),
        'בתצוגה ״כתיבה לצד העימוד״ (F6) העמודים מתעדכנים תוך כדי כתיבה. לחיצה כפולה על מקום בעמוד מעבירה אליו בעורך. ',
        el('br'),
        el('b', {}, 'שמירה: '),
        'כל שינוי נשמר מיד בטיוטה במחשב. Ctrl+S שומר לקובץ ‎.ktav (פורמט JSON פתוח). Ctrl+Alt+S שומר נקודת שחזור. ',
        el('br'),
        el('b', {}, 'פלטת פקודות: '),
        'F2 – חיפוש של כל פעולה בשמה, גם פעולות שאינן בסרגל.'
      ),
      t,
      credits()
    ),
    buttons: [{ label: 'סגירה' }]
  })
}
