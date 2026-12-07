const {app}=await import('ky/src/ctx.js')
const w=ms=>new Promise(r=>setTimeout(r,ms))
const n0=app.tabs.length
document.querySelector('.newtab').click();await w(500)
const n1=app.tabs.length
app.ui.setView('split');await w(2500)
const sel=document.querySelector('.pages-head select');sel.value='mb';sel.dispatchEvent(new Event('change'));await w(2500)
const tpl=app.meta.layout.template
const sp=[...document.querySelectorAll('.pages-head .tb-btn')].find(b=>b.title==='עמודים זה לצד זה');sp.click();await w(300)
const spreadOn=sp.classList.contains('on')
const q=[...document.querySelectorAll('.qa .tb-btn')].map(b=>b.title)
return {n0,n1,tpl,spreadOn,q,save:document.querySelector('.savestate').textContent,acc:getComputedStyle(document.body).getPropertyValue('--acc'),title:getComputedStyle(document.querySelector('.titlebar')).backgroundColor}
