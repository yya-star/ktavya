const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
document.querySelector('.newtab').click()
await w(400)
const d = document.querySelector('.dlg')
const b = d && [...d.querySelectorAll('button')].find(x => x.classList.contains('pri'))
b && b.click()
await w(500)
return { dlg: !!d, tabs: app.tabs.length, html: document.querySelector('.doctabs').children.length }
