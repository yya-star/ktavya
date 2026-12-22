// בורר הסמלים בהתאמת הסרגל: גם הסמלים שצוירו לפקודות (ב מודגשת, סמלי היישור) ואייקוני אופיס; סמל שנבחר מוצג ברצועה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { editCommandDlg } = await import('ky/src/ui/dialogs/uicust.js')
const C = await import('ky/src/ui/shell/ribbon/custom.js')
editCommandDlg('mark_italic')
await w(300)
const box = document.querySelector('.uc-icons')
const vals = [...box.querySelectorAll('.uc-ic')].map(b => b.dataset.v)
const o = {
  sections: [...box.querySelectorAll('.uc-sec')].map(s => s.textContent),
  cmd: vals.filter(v => v.startsWith('cmd:')).length > 10,
  boldBet: vals.includes('cmd:mark_bold'),
  fluent: vals.filter(v => v.startsWith('fl:')).length > 100,
  lucide: vals.filter(v => v.startsWith('svg:')).length > 50
}
document.querySelector('.dlg .dlg-close, .dlg [aria-label="סגירה"]')?.click()
await w(100)
// הסמל מוצג ברצועה; HTML לא נכנס דרך הערך
const html = s => C.iconHtml(s)
o.render = {
  fl: html('fl:' + vals.find(v => v.startsWith('fl:')).slice(3)).startsWith('<svg'),
  cmd: html('cmd:mark_bold').includes('ב'),
  unknown: html('cmd:<img src=x onerror=alert(1)>') === '',
  text: html('<b>x</b>') === '&lt;b&gt;x&lt;/b&gt;'
}
return o
