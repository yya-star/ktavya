// יחידות הזרימה בעימוד: כל קטע מחזיק טווח חצי־פתוח בצומת המקור שלו,
// והסמן מתקדם רק אחרי שהקטע המעוצב נכנס בפועל.
import {measureIndent} from '../typography.js'

export const elem=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!=null)e.textContent=text;return e}
export const px=n=>n+'px'
export function boundaries(node){
  // טבלה מתפצלת אוטומטית בין שורות
  if(node.type.name==='table'&&node.childCount>1){const ends=[0];node.forEach((row,offset)=>ends.push(offset+row.nodeSize));return ends}
  if(!node.inlineContent)return [0,Math.max(1,node.content.size)]
  const ends=[0]
  node.forEach((c,offset)=>{
    if(c.isText){
      for(const m of c.text.matchAll(/\s+/gu)) ends.push(offset+m.index+m[0].length)
    }else if(c.type.name==='hard_break')ends.push(offset+c.nodeSize)
  })
  ends.push(Math.max(1,node.content.size))
  return [...new Set(ends)]
}
export class Stream {
  constructor(records){this.records=records;this.i=0;this.k=0;this.stop=records.length}
  get pending(){return this.i<Math.min(this.stop,this.records.length)}
  fork(){const s=new Stream(this.records);s.i=this.i;s.k=this.k;s.stop=this.stop;return s}
  consume(host,limit,ledger,lineLimit=Infinity){
    const start=host.getBoundingClientRect().top
    let pieces=0,linesUsed=0,drawnLines=0
    while(this.pending){
      const item=this.records[this.i], ends=item.ends
      const from=ends[this.k],last=ends.length-1
      let fragment
      const draw=end=>{
        const next=item.render(from,ends[end])
        if(fragment)fragment.replaceWith(next);else host.append(next)
        fragment=next
        for(const p of next.querySelectorAll('.smart-indent'))measureIndent(p)
        if(Number.isFinite(lineLimit)){
          const range=document.createRange();range.selectNodeContents(next.firstElementChild)
          const height=parseFloat(getComputedStyle(next.firstElementChild).lineHeight)
          const centers=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>(r.top+r.bottom)/2).sort((a,b)=>a-b)
          let last=-Infinity;drawnLines=0
          for(const y of centers)if(y-last>height*.55){drawnLines++;last=y}
          if(linesUsed+drawnLines>lineLimit)return false
        }
        return next.getBoundingClientRect().bottom-start <= limit+.12 && next.scrollWidth<=next.clientWidth+1
      }
      let k=last
      if(!draw(last)){
        let lo=this.k,hi=last-1
        while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(draw(mid))lo=mid;else hi=mid-1}
        k=lo
        if(k===this.k){fragment.remove();break}
        draw(k)
      }
      ledger.push([item.key,from,ends[k]])
      pieces++;linesUsed+=drawnLines
      if(k<last){this.k=k;break}
      this.i++;this.k=0
    }
    return pieces
  }
}

// מספר השורות המוצגות בקטע (לפי מרכזי השורות של התוכן)
export function countLines(frag){
  const t=frag.firstElementChild;if(!t)return 0
  const range=document.createRange();range.selectNodeContents(t)
  const height=parseFloat(getComputedStyle(t).lineHeight)||16
  const ys=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>(r.top+r.bottom)/2).sort((a,b)=>a-b)
  let n=0,last=-Infinity;for(const y of ys)if(y-last>height*.55){n++;last=y}
  return n
}
