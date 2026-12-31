// קובץ התיאור של תוסף (plugin.json): מזהה, שם, גרסה, גרסת ה־API, ההרשאות ומה התוסף מוסיף.
// הרשאה חדשה = שם חדש כאן ובדיקה אחת בשער (plugins/api.js). תוסף שמבקש הרשאה או גרסת API שרושם
// לא מכירה – לא נטען, עם הודעה ברורה.

/** גרסת ה־API שרושם מספק */
export const PLUGIN_API = 2

/** ההרשאות המוכרות, עם התיאור שהמשתמש רואה בהתקנה */
export const PERMISSIONS = {
  read: 'קריאת החיבור: הטקסט, הבחירה והטקסט שליד הסמן',
  edit: 'עריכת החיבור: הוספת טקסט וביאורים',
  mark: 'סימון מילים בחיבור (על המסך בלבד; לא נשמר בקובץ)',
  layout: 'שינוי הגדרות העימוד ומערכות הביאורים של החיבור',
  helper: 'הפעלת התוכנה המקומית של התוסף (גישה לקבצים ולמאגרים במחשב)'
}

const COMMAND_ID = /^[a-z][a-z0-9-]{0,29}$/
// קיצור בצורה של רושם: Mod-Alt-s, Mod-Shift-F7 וכו'
const KEY = /^((Mod|Alt|Shift|Ctrl)-){1,3}([a-z0-9]|F([1-9]|1[0-2]))$/

const ID = /^[a-z][a-z0-9-]{1,39}$/
const TEXT = (v, max) => typeof v === 'string' && v.trim() && v.length <= max

/**
 * בודק את קובץ התיאור ומחזיר עותק נקי שלו, או זורק שגיאה בעברית
 * @param {any} m
 */
export function readManifest(m) {
  if (!m || typeof m !== 'object') throw Error('קובץ התיאור (plugin.json) חסר או פגום')
  if (!ID.test(m.id)) throw Error('מזהה התוסף אינו תקין: אותיות לטיניות קטנות, ספרות ומקף, עד 40 תווים')
  if (!TEXT(m.name, 60)) throw Error('לתוסף חסר שם (עד 60 תווים)')
  if (!TEXT(m.version, 20)) throw Error('לתוסף חסר מספר גרסה')
  if (!Number.isInteger(m.api) || m.api < 2) throw Error('גרסת ה־API של התוסף אינה תקינה')
  if (m.api > PLUGIN_API) throw Error('התוסף דורש גרסה חדשה יותר של רושם')
  const permissions = m.permissions ?? []
  if (!Array.isArray(permissions)) throw Error('רשימת ההרשאות אינה תקינה')
  const unknown = permissions.filter(p => !(p in PERMISSIONS))
  if (unknown.length)
    throw Error('התוסף דורש הרשאות שרושם עוד לא מכיר (' + unknown.join(', ') + ') – נדרשת גרסה חדשה יותר')
  const main = m.main ?? 'index.html'
  if (typeof main !== 'string' || !/^[\w./-]+\.html?$/.test(main) || main.includes('..'))
    throw Error('קובץ הפתיחה של התוסף אינו תקין')
  const out = {
    id: m.id,
    name: m.name.trim(),
    version: m.version.trim(),
    api: m.api,
    permissions: [...new Set(permissions)],
    main,
    description: TEXT(m.description, 300) ? m.description.trim() : '',
    author: TEXT(m.author, 80) ? m.author.trim() : ''
  }
  // החלק המקומי מגיע רק עם מתקין של התוסף עצמו (תיקיית התוספים); המפעיל מריץ אותו
  if (m.helper != null) {
    if (typeof m.helper !== 'string' || !/^[\w./-]+\.exe$/i.test(m.helper) || m.helper.includes('..'))
      throw Error('החלק המקומי של התוסף אינו תקין')
    out.helper = m.helper
  }
  if (out.permissions.includes('helper') && !out.helper) throw Error('התוסף מבקש הרשאה לחלק מקומי, אבל אין לו כזה')
  if (m.pane != null) {
    if (!TEXT(m.pane.title, 20)) throw Error('לחלונית של התוסף חסרה כותרת (עד 20 תווים)')
    out.pane = { title: m.pane.title.trim() }
  }
  out.commands = readCommands(m.commands)
  // רץ מהפתיחה של רושם, גם בלי שהחלונית שלו נפתחה (למשל סימון בחיבור)
  if (m.background === true) out.background = true
  // תבניות עימוד שהתוסף מביא (קבצי ‎.ktlayout בתוך התוסף) – מופיעות עם "התבניות שלי"
  if (m.layouts != null) {
    if (!Array.isArray(m.layouts) || m.layouts.length > 20) throw Error('רשימת תבניות העימוד של התוסף אינה תקינה')
    for (const f of m.layouts)
      if (typeof f !== 'string' || !/^[\w./-]+\.(ktlayout|json)$/i.test(f) || f.includes('..'))
        throw Error('קובץ תבנית עימוד בתוסף אינו תקין: ' + f)
    if (!out.permissions.includes('layout')) throw Error('תוסף עם תבניות עימוד צריך את ההרשאה layout')
    out.layouts = [...m.layouts]
  }
  return out
}

/** פקודות שהתוסף מוסיף: F2, קיצור ורצועה (לשונית "תוספים") */
function readCommands(list) {
  if (list == null) return []
  if (!Array.isArray(list) || list.length > 20) throw Error('רשימת הפקודות של התוסף אינה תקינה (עד 20)')
  const seen = new Set()
  return list.map(c => {
    if (!c || !COMMAND_ID.test(c.id) || seen.has(c.id)) throw Error('מזהה פקודה אינו תקין: ' + c?.id)
    seen.add(c.id)
    if (!TEXT(c.name, 40)) throw Error('לפקודה ' + c.id + ' חסר שם (עד 40 תווים)')
    if (c.key != null && (typeof c.key !== 'string' || !KEY.test(c.key)))
      throw Error('הקיצור של הפקודה ' + c.id + ' אינו תקין')
    if (c.icon != null && (typeof c.icon !== 'string' || c.icon.length > 80))
      throw Error('הסמל של הפקודה ' + c.id + ' אינו תקין')
    return { id: c.id, name: c.name.trim(), key: c.key || '', icon: c.icon || '', ribbon: c.ribbon !== false }
  })
}
