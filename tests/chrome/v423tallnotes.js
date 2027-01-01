// מסמך Word בטורים, וכמה הערות ארוכות מעמוד באותה שורה: העמוד בגובה הדף, ההערות שלא נכנסו מתחילות בטור או בעמוד הבא לפי
// הסדר, ושום שורה של הערה לא חסרה ולא כפולה. ההערות בטור של הציון, או לרוחב העמוד. כך גם אחרי הקלדה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { services } = await import('ky/src/ctx/services.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const pw = services.pageWrite
const look = () => {
  const H = (app.meta.layout.page.h * 96) / 25.4,
    ratio = pw.ratio(),
    parts = pw.pages.flatMap(p => p.notes),
    order = [],
    lines = new Map()
  app.view.state.doc.descendants(n => void (n.type.name === 'note' && order.push(n.attrs.id)))
  for (const n of parts) lines.set(n.id, [...(lines.get(n.id) || []), [n.from || 0, n.count ?? null]])
  const tall = pw.pages.map((p, k) =>
    Math.round((pw.pageEls.get(p.uid).foot.getBoundingClientRect().bottom - pw.pageTop(k)) / ratio - H)
  )
  return {
    pages: pw.pages.length,
    tall: tall.filter(d => Math.abs(d) > 1),
    // כל הערה מתחילה בשורה הראשונה, וכל חלק ממשיך את הקודם עד הסוף
    whole: order.every(id => {
      const all = lines.get(id)
      let at = 0
      return !!all?.every(([from, count], i) => {
        const ok = from === at && (count == null) === (i === all.length - 1)
        at += count ?? 0
        return ok
      })
    }),
    inOrder: [...lines.keys()].join() === order.join(),
    continued: [...lines.values()].filter(x => x.length > 1).length
  }
}
const cuts = () =>
  JSON.stringify(
    pw.pages.map(p => [p.brk?.pos, p.colBreaks.map(b => b.pos), p.notes.map(n => [n.id, n.from, n.count])])
  )
const out = {}
for (const name of ['tall-notes.docx', 'tall-notes-wide.docx']) {
  const src = Uint8Array.from(atob(window.FIXW[name]), c => c.charCodeAt(0))
  await F.openFile(new File([src], name))
  await document.fonts.ready
  await wait(1500)
  const o = (out[name] = { open: look() })
  let pos = 0
  app.view.state.doc.descendants((n, p) => {
    if (n.isText && n.text.includes('פסקה7')) pos = p + n.text.indexOf('פסקה7') + 5
  })
  app.view.dispatch(app.view.state.tr.insertText(' מלה ועוד מלה'.repeat(12), pos))
  const done = events.once('pagewrite', 5000)
  pw.paginate()
  await done
  await wait(150)
  const part = cuts()
  o.typed = look()
  pw.paginate(true)
  await wait(150)
  o.same = part === cuts()
}
return out
