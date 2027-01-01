// נטען לפני בדיקות node (run-all.js): חלונות חדשים עולים ישר למסמך, בלי מסך הפתיחה, ובמנוע העימוד הקודם – הבדיקות נבנו כך.
// KY_ENGINE=lines מריץ אותן על מנוע השורות.
// בדיקה עם defaults: true (v376s) רצה בלי הקובץ הזה, על ברירת המחדל.
const puppeteer = require('puppeteer-core')
const launch = puppeteer.launch.bind(puppeteer)
const seed = engine => {
  const k = 'ktav-studio-prefs'
  const direct = text => {
    const o = JSON.parse(text || '{}')
    if (!('startScreen' in o)) o.startScreen = false
    if (!('familiarUi' in o)) o.familiarUi = false
    if (!('layoutEngine' in o)) o.layoutEngine = engine
    if (!('bookFill' in o)) o.bookFill = 'off'
    if (!('bookPair' in o)) o.bookPair = 'off'
    if (!('noteGaps' in o)) o.noteGaps = 'off'
    if (!('mbLook' in o)) o.mbLook = 'off'
    if (!('writeByKind' in o)) o.writeByKind = false
    if (!('noteInNote' in o)) o.noteInNote = 'off'
    return JSON.stringify(o)
  }
  // מול המפעיל ההעדפות מגיעות מהשרת המקומי ולא מהדפדפן
  if (location.protocol === 'http:') {
    const get = window.fetch
    window.fetch = async (url, init) => {
      const res = await get(url, init)
      if (!res.ok || !String(url).endsWith('/api/kv/load') || JSON.parse(init.body).prefix !== 'ls/') return res
      const all = await res.json()
      return Response.json({ ...all, ['ls/' + k]: direct(all['ls/' + k]) })
    }
    return
  }
  // ההגדרות נוספות בקריאה, בלי לגעת באחסון לפני שהדף נטען: אחרי גישה מוקדמת כזאת Chrome סוגר לפעמים
  // בלי לכתוב לדיסק את localStorage, ובבדיקה שסוגרת ופותחת את הדפדפן (restore213) הכול נעלם
  const read = Storage.prototype.getItem
  Storage.prototype.getItem = function (key) {
    const text = read.call(this, key)
    return key === k && this === window.localStorage ? direct(text) : text
  }
}
const seeded = new WeakSet()
const prepare = async p => {
  if (!seeded.has(p)) {
    seeded.add(p)
    await p.evaluateOnNewDocument(seed, process.env.KY_ENGINE || 'book')
  }
  return p
}
const wrap = target => {
  const newPage = target.newPage.bind(target),
    pages = target.pages.bind(target)
  target.newPage = async (...a) => prepare(await newPage(...a))
  target.pages = async (...a) => Promise.all((await pages(...a)).map(prepare))
  return target
}
puppeteer.launch = async o => {
  const b = wrap(await launch(o))
  const context = b.createBrowserContext.bind(b)
  b.createBrowserContext = async (...a) => wrap(await context(...a))
  return b
}
