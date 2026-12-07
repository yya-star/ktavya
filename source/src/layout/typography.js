// A float with a rectangular exclusion on line two only. The browser keeps ownership
// of shaping, selection and justification. No manufactured characters enter the tree.
export function measureIndent(p,apply=true) {
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {acceptNode(n) {
    const excluded = n.parentElement.closest('.nref,.nmark,.sl,.hnum,.ProseMirror-widget,.note-pop')
    return excluded && p.contains(excluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  }})
  let first, second, words = 0, inWord = false, n
  const range = document.createRange()
  while (!second && (n = walker.nextNode())) {
    for (let i=0;i<n.length;i++) {
      if (/\s/u.test(n.data[i])) { inWord=false; continue }
      if (inWord) continue
      inWord=true; words++
      range.setStart(n,i);range.setEnd(n,i+1)
      if (words===1) first=range.getBoundingClientRect()
      else { second=range.getBoundingClientRect();break }
    }
  }
  const style=getComputedStyle(p), rect=p.getBoundingClientRect()
  const zoom=rect.width/(parseFloat(style.width)||rect.width)
  const lh=parseFloat(style.lineHeight)
  let w=0
  if(second && Math.abs(first.top-second.top)<lh*zoom*.54){
    w=(rect.right-second.right)/zoom-parseFloat(style.paddingRight||0)-parseFloat(style.borderRightWidth||0)
    if(w>rect.width/zoom*.65)w=0
  }
  // פסקה של שתי שורות עם "אחרונה במרכז": השורה השנייה היא גם השורה הממורכזת.
  // ההזחה דוחפת את המרכוז הצידה ובטור צר השניים מתנגשים, לכן המרכוז גובר והשורה מתמרכזת על כל הרוחב.
  if(w>0 && style.textAlignLast==='center'){
    const prev=p.style.getPropertyValue('--ky-indent')
    p.style.setProperty('--ky-indent','0px')
    const h=p.getBoundingClientRect().height/zoom-parseFloat(style.paddingTop||0)-parseFloat(style.paddingBottom||0)
    if(prev)p.style.setProperty('--ky-indent',prev);else p.style.removeProperty('--ky-indent')
    if(h<lh*2.5)w=0
  }
  const width=Math.max(0,w||0);if(apply)p.style.setProperty('--ky-indent',width+'px');return width
}
export function installTypography(app) {
  let frame=0
  const style=document.createElement('style');document.head.append(style)
  function update(){
    frame=0
    const rules=[]
    for(const p of document.querySelectorAll('.paper p.smart-indent,.note-editor.smart-indent')){
      const selector=p.dataset.bid?'[data-bid="'+CSS.escape(p.dataset.bid)+'"]':'.note-editor[data-note-id="'+CSS.escape(p.dataset.noteId)+'"]'
      rules.push('.ProseMirror '+selector+',.ProseMirror'+selector+'{--ky-indent:'+measureIndent(p,false)+'px}')
    }
    const css=rules.join('\n');if(style.textContent!==css)style.textContent=css
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  for(const event of ['doc','meta','tab','noteOpen','selection'])app.on(event,schedule)
  new ResizeObserver(schedule).observe(document.querySelector('.paper'))
  document.fonts.ready.then(schedule)
  schedule()
}
