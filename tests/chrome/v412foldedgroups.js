// קבוצה מכווצת בסרגל: כשפותחים אותה, כל הפקדים והכיתובים בתוך המסגרת שלה, והמסגרת בתוך החלון –
// בכל הלשוניות ובכמה רוחבי סרגל
const { app } = await import('ky/src/ctx.js')
const { events } = await import('ky/src/ctx/events.js')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(300)
const ribbon = document.querySelector('.ribbon')
const tabs = [...document.querySelectorAll('.rtab[data-tab]')].map(b => b.dataset.tab)
const outside = []
const opened = new Set()
for (const rows of [3, 2]) {
  app.prefs.ribbonRows = rows
  for (const width of [800, 1100, 1390]) {
    ribbon.style.width = width + 'px'
    for (const tab of tabs) {
      app.prefs.ribbonTab = tab
      events.emit('ribbon')
      await w(20)
      for (const group of ribbon.querySelectorAll('.ribbon-folded')) {
        const fold = group.querySelector('.ribbon-fold')
        const body = group.querySelector('.rgroup-body')
        fold.click()
        const frame = body.getBoundingClientRect()
        // שאר הכרטיסים בגלריה של עיצוב המסמך מוסתרים בכוונה מתחת לשורה הראשונה
        const inside = [...body.querySelectorAll('button:not(.dset-card), select, input, .lbl')].every(x => {
          const r = x.getBoundingClientRect()
          return (
            !r.width ||
            (r.left >= frame.left - 1 &&
              r.right <= frame.right + 1 &&
              r.top >= frame.top - 1 &&
              r.bottom <= frame.bottom + 1)
          )
        })
        const inWindow = frame.width > 0 && frame.left >= 0 && frame.right <= innerWidth && frame.bottom <= innerHeight
        if (!inside || !inWindow) outside.push([rows, width, tab, group.dataset.g].join(' '))
        opened.add(group.dataset.g)
        fold.click()
      }
    }
  }
}
return { outside, borders: opened.has('d_frame'), enough: opened.size >= 10 }
