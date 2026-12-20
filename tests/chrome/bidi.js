const v = __ky.view,
  S = __ky.schema
const p1 = S.nodes.paragraph.create(null, [S.text('ראה Mishneh Torah, Hilchot Shabbat 5:3. וגם (Rambam) כאן')])
const p2 = S.nodes.paragraph.create({ dir: 'ltr' }, [S.text('English paragraph with עברית inside.')])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.doc.create(null, [p1, p2]).content))
await new Promise(r => setTimeout(r, 300))
const runs = [...document.querySelectorAll('.ky-doc .ltr-run')].map(x => x.textContent)
const dir2 = document.querySelectorAll('.ky-doc p')[1].getAttribute('dir')
// keys
v.focus()
const P = v.state.doc.resolve(3)
v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(P)))
document.activeElement.dispatchEvent(
  new KeyboardEvent('keydown', { code: 'ShiftLeft', key: 'Shift', ctrlKey: true, shiftKey: true, bubbles: true })
)
document.activeElement.dispatchEvent(
  new KeyboardEvent('keyup', { code: 'ShiftLeft', key: 'Shift', ctrlKey: true, bubbles: true })
)
const afterKey = v.state.doc.firstChild.attrs.dir
__ky.ui.setView('split')
await new Promise(r => setTimeout(r, 3500))
const pageRuns = [...document.querySelectorAll('.pages-pane .ltr-run')].map(x => x.textContent)
const { exportDOCX } = await import('ky/src/io/export.js').catch(() => ({}))
return { runs, dir2, afterKey, pageRuns }
