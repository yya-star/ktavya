// ביקורת הקוד, סעיף 6 – שם וסמל אישיים לא נכנסים לדף כ־HTML, גם מקובץ עיצוב ממשק שמייבאים (שמישהו שלח).
// מייבאים קובץ עם "שם" ו"סמל" שמנסים להריץ קוד, בכפתור קטן בסרגל, בתפריט, בסרגל הגישה המהירה ובתפריט אישי – ובודקים
// שהקוד לא רץ, שלא נוצר אלמנט זר, ושסמל רגיל (אות/אימוג'י) ושם רגיל עדיין מוצגים.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const C = await import('ky/src/ui/shell/ribbon/custom.js')
const o = {}
window.__pwn = 0
const bad = '<img src=x onerror="window.__pwn++">'
const data = {
  kind: 'ktavya-ui',
  v: 1,
  ribbonCustom: {
    labels: {
      undo: { name: bad }, // כפתור קטן (בלי סמל) בסרגל
      redo: { icon: bad }, // סמל
      save: { name: bad, icon: '★' }, // גם בגישה המהירה
      mark_bold: { name: 'מודגש שלי', icon: '✎' }, // רגיל
      copy: { name: 42, icon: { x: 1 } } // סוגים לא נכונים
    },
    menus: { 'h_font/עוד': { icon: bad } }
  },
  qa: ['save', 'undo', 'redo']
}
C.importData(data)
C.saveCustom()
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
app.emit('qa')
await w(400)
o.labels = JSON.stringify(C.custom().labels)
o.noAngle = !/[<>]/.test(o.labels)
o.copyDropped = !C.custom().labels.copy || Object.keys(C.custom().labels.copy).length === 0
o.injectedImg = document.querySelectorAll('.ribbon img, .rb img, .tb-btn img, .qa-cmd img, header img').length
{
  const bb = document.querySelector('.rb[data-cmd="mark_bold"]')
  o.normalIcon = !!bb && /✎|מודגש שלי/.test(bb.textContent) && (bb.title || '').includes('מודגש שלי')
}
// גם ישירות במודל (בלי ייבוא) – שם אישי בכפתור קטן ובגישה המהירה מוצג כטקסט
C.custom().labels.undo = { name: '<b id="pwnb">x</b>' }
C.custom().labels.save = { icon: '<i id="pwni">y</i>' }
C.saveCustom()
app.emit('ribbon')
app.emit('qa')
await w(400)
o.directAsText = !document.getElementById('pwnb') && !document.getElementById('pwni')
await w(300)
o.pwn = window.__pwn
C.resetAll()
delete app.prefs.qa
C.saveCustom()
return o
