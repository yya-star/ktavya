// חיפוש בהגדרות: תוצאות לפי נושא, לחיצה מובילה להגדרה עצמה (מסומנת), ופקודות תואמות
__ky.ui.settings()
await new Promise(r => setTimeout(r, 300))
const s = document.querySelector('.set-search')
const find = async q => {
  s.value = q
  s.dispatchEvent(new Event('input'))
  await new Promise(r => setTimeout(r, 200))
}
await find('שוליים')
const heads = [...document.querySelectorAll('.set-h')].map(x => x.textContent)
const rows = [...document.querySelectorAll('.set-hit b')].map(x => x.textContent)
const noNull = !document.querySelector('.set-results').textContent.includes('null')
await find('ציון')
const rows2 = [...document.querySelectorAll('.set-hit b')].map(x => x.textContent)
const cmds = [...document.querySelectorAll('.set-cmds button')].map(x => x.textContent)
// מעבר להגדרה: הנושא נפתח, ההגדרה מסומנת והחיפוש מתרוקן
await find('שוליים')
;[...document.querySelectorAll('.set-hit')].find(b => b.querySelector('b').textContent.startsWith('שוליים (מ'))?.click()
await new Promise(r => setTimeout(r, 300))
const opened = {
  topic: document.querySelector('.set-nav .tab2.active')?.textContent,
  found: document.querySelector('.set-found')?.textContent.trim().slice(0, 20),
  cleared: s.value === ''
}
const nav = [...document.querySelectorAll('.set-nav .tab2')].map(b => b.textContent + '|' + b.dataset.sub)
const qa = [...document.querySelectorAll('.qa .tb-btn')].map(x => x.textContent).join(' ')
return { heads, rows, noNull, rows2, cmds, opened, nav, qa }
