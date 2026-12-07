// גימור העמודים אחרי העימוד (מ־2.2): כותרת רצה לפי הפרק, דף שער על עמוד שלם
import {px} from './stream.js'

export class PageFinish {

  // דף שער: התוכן באמצע העמוד, בלי כותרת רצה ובלי מספר עמוד
  static titlePages(pages){
    for(const p of pages){
      const sec=p.querySelector('.flow-piece > section.titlepage');if(!sec)continue
      p.classList.add('title-pg')
      p.querySelectorAll('.phead,.pnum').forEach(x=>x.remove())
      const frame=p.querySelector('.flow-frame')
      if(frame){const room=frame.getBoundingClientRect().bottom-sec.getBoundingClientRect().top-1;if(room>0)sec.style.minHeight=px(room)}
    }
  }

  // כותרת רצה: 'auto' – הפרק שבתוקף בראש העמוד (או הראשון בעמוד); 'book' – שם החיבור בעמוד ימני והפרק בעמוד שמאלי
  static runningHeads(pages,meta){
    const P=meta.layout.page
    if(!P.header||!['auto','book',undefined,null,''].includes(P.headerText))return
    let current=null
    for(const p of pages){
      const head=p.querySelector('.phead > span')
      const heads=[...p.querySelectorAll('.flow-piece h1,.flow-piece h2')].filter(h=>h.closest('.flow-piece').dataset.from==='0'&&!h.closest('.titlepage'))
      const text=h=>(h.querySelector('.hnum')?.textContent?h.querySelector('.hnum').textContent+' ':'')+(h.querySelector('.ht')?.textContent??h.textContent)
      const first=heads[0]
      // פרק שמתחיל ממש בראש העמוד גובר על הקודם
      const top=first&&first.closest('.flow-piece')===p.querySelector('.flow-bodybox > .flow-piece, .flow-column > .flow-piece')
      const chapter=top?text(first):current?current:first?text(first):''
      if(heads.length)current=text(heads.at(-1))
      if(!head)continue
      const odd=(+p.dataset.page+(P.firstPage||1))%2===1
      const t=P.headerText==='book'?(odd?chapter||meta.title:meta.title):(chapter||meta.title)
      head.textContent=t||''
    }
  }
}
