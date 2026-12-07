// הפיכת המסמך לקבוצות של רשומות זרימה: גוף כל פסקה וביאוריה לפי נתיב (ימין, שמאל, תחתון, שוליים, סוף)
import {listLabels, leadRange} from '../../editor/plugins.js'
import {elem, boundaries} from './stream.js'
import {Bidi} from '../../editor/bidi.js'

export class FlowRecords {
  // ctx: {doc, meta, num, ser, sys, sectionFor, template}
  constructor(ctx){
    Object.assign(this,ctx)
    this.expected=new Map()   // מפתח יחידה → סוף הטווח שלה (לבדיקת הכיסוי בסוף)
    this.listInfo=new Map(listLabels(ctx.doc).map(l=>[l.pos,l.label]))
    this.seq=0
  }

  // רשומה: מפתח, נקודות חיתוך אפשריות, ו־render(from,to) שמצייר קטע
  record(n,sec=null,absolute=0){
    const key=n.attrs.id||'unit-'+(++this.seq),ends=boundaries(n)
    this.expected.set(key,ends.at(-1))
    return {key,ends,note:!!sec,render:(from,to)=>this.render(n,sec,absolute,ends.at(-1),key,from,to)}
  }

  render(n,sec,absolute,max,key,from,to){
    const box=elem('div','flow-piece')
    Object.assign(box.dataset,{flowId:key,from:String(from),to:String(to)})
    const part=n.inlineContent?n.content.cut(Math.min(from,n.content.size),Math.min(to,n.content.size)):n.content
    box.append(Bidi.isolateDOM(sec?this.renderNote(n,sec,max,from,to,part):this.renderBlock(n,absolute,max,from,to,part)))
    return box
  }

  renderNote(n,sec,max,from,to,part){
    const {ser,num}=this
    const system=this.sys(n.attrs.sys),p=elem('div','flow-note')
    p.dataset.nid=n.attrs.id
    p.style.fontFamily='"'+String(sec.font).replaceAll('"','')+'",serif'
    p.style.fontSize=sec.fontSize+'pt';p.style.lineHeight=String(sec.lh||1.45)
    if(!from && system.smartIndent)p.classList.add('smart-indent')
    if(to===max && system.lastCenter)p.style.textAlignLast='center'
    if(!from){const label=num.labels.get(n.attrs.id)?.label;if(label)p.append(elem('span','sl',label+'\u00a0'))}
    const lead=leadRange(n,sec.lead==='words'?sec.leadN:0,sec.lead==='until'?'.':null)
    const stop=lead?Math.min(to,lead.to):from
    if(stop>from){const span=elem('span','lead');span.append(ser.serializeFragment(n.content.cut(from,stop)));p.append(span,ser.serializeFragment(n.content.cut(stop,Math.min(to,n.content.size))))}
    else p.append(ser.serializeFragment(part))
    if(to<max)p.style.textAlignLast='justify'
    return p
  }

  renderBlock(n,absolute,max,from,to,part){
    const a={...n.attrs}
    if(from){a.indent2=false;a.lead=0;a.leadEnd=null;a.firstIndent=0;a.spaceBefore=0;a.dropcap=false}
    let src=n.inlineContent?n.type.create(a,part,n.marks):n
    if(n.type.name==='table'&&n.childCount>1&&(from>0||to<max)){
      // בהמשך טבלה חוזרת שורת הכותרת (אם השורה הראשונה כולה תאי כותרת)
      let rows=n.content.cut(from,to)
      const head=n.firstChild,isHead=head.childCount&&[...Array(head.childCount).keys()].every(i=>head.child(i).type.name==='table_header')
      if(from>0&&isHead)rows=rows.addToStart(head)
      src=n.type.create(n.attrs,rows,n.marks)
    }
    const el=this.ser.serializeNode(src)
    if(n.type.name==='table'&&from>0)el.classList?.add('table-cont')
    if(el.classList.contains('i2')){el.classList.add('smart-indent');el.querySelectorAll(':scope > .i2a,:scope > .i2b').forEach(x=>x.remove())}
    if(to<max){el.style.textAlignLast='justify';el.style.marginBottom=0}
    if(from)el.querySelector(':scope > .hnum')?.remove()
    if(n.type.name.includes('list')){
      const labels=[]
      n.descendants((child,pos)=>{if(child.type.name==='list_item')labels.push(this.listInfo.get(absolute+1+pos))})
      el.querySelectorAll('li').forEach((li,i)=>li.dataset.label=labels[i]||'')
    }
    return el
  }

  // נתיב של ביאור לפי מיקום המדור ותבנית העימוד
  laneFor(s){
    const t=this.template
    if(s.position==='margin')return 'margin'
    if(s.position==='right'||s.position==='inner')return 'right'
    if(s.position==='left'||s.position==='outer')return 'left'
    if(t==='mb'&&s.position==='bottom')return s.id==='x1'?'right':s.id==='x2'?'left':'bottom'
    if(t==='parallel'&&s.id==='x1')return 'right'
    return 'bottom'
  }

  // קבוצה לכל בלוק בטווח: {body,right,left,bottom,margin,heading}; מעבר עמוד = {break:true}; ביאורי סוף בקבוצה אחרונה
  groups(range=[0,Infinity]){
    const groups=[],endRecords=[]
    this.doc.forEach((block,pos,bi)=>{
      if(bi<range[0]||bi>=range[1])return
      if(block.type.name==='page_break'){groups.push({break:true});return}
      const g={body:[this.record(block,null,pos)],right:[],left:[],bottom:[],margin:[],heading:block.type.name==='heading'}
      const gi=groups.length
      block.descendants((n,off)=>{
        if(n.type.name!=='note')return true
        const s=this.sectionFor.get(n.attrs.sys)
        if(!s||s.position==='hidden')return false
        if(s.position==='inline')return true
        const r=this.record(n,s);r.gi=gi;r.off=off
        if(s.position==='end'){endRecords.push(r);return true}
        g[this.laneFor(s)].push(r)
        return true
      });groups.push(g)
    })
    if(endRecords.length)groups.push({body:[],right:[],left:[],margin:[],bottom:endRecords})
    return groups
  }
}
