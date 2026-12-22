// הזחת שורה שנייה ושורה אחרונה במרכז: בחלון עריכת הסגנון, בהגדרות הנפוצות לגוף החיבור, ובמדור של העימוד התורני
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
// חלון עריכת הסגנון
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const st = app.meta.styles.para.body
const was = { indent2: st.indent2, lastCenter: st.lastCenter, firstIndent: st.firstIndent }
editStyleCard({ kind: 'para', id: 'body', st, name: st.name })
await w(200)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
const indentSel = dlg.querySelector('select[aria-label="הזחה מיוחדת"]')
o.cardHasIndent = !!indentSel && [...indentSel.options].some(x => x.value === 'indent2')
indentSel.value = 'indent2'
indentSel.dispatchEvent(new Event('change', { bubbles: true }))
// תווית השורה מקושרת לתיבה (aria-labelledby), כמו בחלון "הגדרות פסקה"
const lcLabel = [...dlg.querySelectorAll('label.l')].find(l => l.textContent.includes('שורה אחרונה במרכז'))
const lc = lcLabel && dlg.querySelector(`[aria-labelledby="${lcLabel.id}"]`)
o.cardHasLastCenter = !!lc
lc.checked = true
lc.dispatchEvent(new Event('change', { bubbles: true }))
;[...dlg.querySelectorAll('button')].find(b => b.textContent.includes('עדכון הסגנון')).click()
await w(200)
o.saved = { indent2: st.indent2, lastCenter: st.lastCenter }
Object.assign(st, was)
app.metaChanged()
// הגדרות נפוצות: שורה אחרונה במרכז לגוף
app.ui.settings('common')
await w(300)
o.commonRow = [...document.querySelectorAll('.set-content label.l')].some(l => l.textContent.includes('שורה אחרונה'))
document.querySelector('.dlg .dlg-foot .btn.pri')?.click()
await w(100)
// מדור: כל ביאור במדור מקבל הזחת שורה שנייה ושורה אחרונה במרכז
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const e = example('mb-right')
const sec = e.meta.layout.sections.find(x => x.id === 'x1')
Object.assign(sec, { indent2: true, lastCenter: true })
for (const s of e.meta.systems) s.smartIndent = s.lastCenter = false
const m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
const out = document.createElement('div')
out.style.cssText = 'position:absolute;left:0;top:0'
document.body.append(out)
const r = await layoutDocument(e.doc, e.meta, m, out)
const inSec = [...r.pages[0].querySelectorAll('.flow-note')].filter(n =>
  n.closest('.flow-pair > :first-child, .flow-wide')
)
o.secIndent2 = inSec.some(n => n.classList.contains('smart-indent'))
o.secLastCenter = inSec.some(n => n.style.textAlignLast === 'center')
m.remove()
out.remove()
return o
