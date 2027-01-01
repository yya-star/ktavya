// עזרה: טבלת הקיצורים ועיקרי העבודה
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { dialog } from '../dom.js'
import { commands, keyedStyleName, shortcutMap, OFFICE_NOTE_KEYS } from '../../commands.js'
import { keyName } from '../../editor/notes.js'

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
    'מנוע העמודים של "עמודי Word": WordCraft ‏(רישיון MIT או Apache 2.0). ',
    'גופנים: Frank Ruhl Libre, David Libre, Noto Hebrew, Mekorot (רישיון SIL OFL), Taamey Frank CLM ‏(רישיון GPL 2 עם חריג לגופנים). ',
    'הנוסחים המלאים – בקובץ THIRD-PARTY.txt שבתיקיית ההתקנה, ובתיקייה vendor שבקוד המקור.'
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
        'השינויים נשמרים מעצמם בטיוטה במחשב. Ctrl+S שומר לקובץ ‎.ktav (פורמט JSON פתוח). Ctrl+Alt+S שומר נקודת שחזור. ',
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
