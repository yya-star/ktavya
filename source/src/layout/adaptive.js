// Every fragment owns a half-open interval in its ProseMirror source node.
// Cursor advancement is committed only after the actual styled fragment fits.
import {computeNumbering, listLabels, leadRange} from '../editor/plugins.js'
import {docCSS} from '../docstyles.js'
import {geometry, makeSerializer, pageLabel} from './layout.js'
import {measureIndent} from './typography.js'
import {MM} from '../util.js'

const elem=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!=null)e.textContent=text;return e}
const px=n=>n+'px'
function boundaries(node){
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
class Stream {
  constructor(records){this.records=records;this.i=0;this.k=0}
  get pending(){return this.i<this.records.length}
  fork(){const s=new Stream(this.records);s.i=this.i;s.k=this.k;return s}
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
export async function adaptiveLayout(doc,meta,measureRoot,pagesRoot){
  const start=performance.now(), L=meta.layout,P=L.page,template=L.template
  const profile=meta.profiles.find(x=>x.id===meta.profile)||{}
  const sections=L.sections.map(s=>({...s,position:profile.hide?.includes(s.id)?'hidden':s.position}))
  const sectionFor=new Map(sections.flatMap(s=>s.systems.map(id=>[id,s])))
  const sys=id=>meta.systems.find(s=>s.id===id)||{}
  const num=computeNumbering(doc,meta),tocEntries=[]
  doc.forEach(n=>{if(n.type.name==='heading')tocEntries.push({id:n.attrs.id,level:n.attrs.level,text:n.textContent})})
  const ser=makeSerializer({meta,num,headings:[],tocEntries,secOf:id=>sectionFor.get(id),sys})
  const ledger=[],expected=new Map(),headPages=new Map(),issues=[]
  const listInfo=new Map(listLabels(doc).map(l=>[l.pos,l.label]))
  let seq=0
  function record(n,sec=null,absolute=0){
    const key=n.attrs.id||'unit-'+(++seq),ends=boundaries(n),max=ends.at(-1)
    expected.set(key,max)
    return {key,ends,render(from,to){
      const box=elem('div','flow-piece')
      Object.assign(box.dataset,{flowId:key,from:String(from),to:String(to)})
      const part=n.inlineContent?n.content.cut(Math.min(from,n.content.size),Math.min(to,n.content.size)):n.content
      if(sec){
        const system=sys(n.attrs.sys),p=elem('div','flow-note')
        p.dataset.nid=n.attrs.id
        p.style.fontFamily='"'+String(sec.font).replaceAll('"','')+'",serif'
        p.style.fontSize=sec.fontSize+'pt';p.style.lineHeight=String(sec.lh||1.45)
        if(!from && system.smartIndent)p.classList.add('smart-indent')
        if(to===max && system.lastCenter)p.style.textAlignLast='center'
        if(!from){const label=num.labels.get(n.attrs.id)?.label;if(label)p.append(elem('span','sl',label+' '))}
        const lead=leadRange(n,sec.lead==='words'?sec.leadN:0,sec.lead==='until'?'.':null)
        const stop=lead?Math.min(to,lead.to):from
        if(stop>from){const span=elem('span','lead');span.append(ser.serializeFragment(n.content.cut(from,stop)));p.append(span,ser.serializeFragment(n.content.cut(stop,Math.min(to,n.content.size))))}
        else p.append(ser.serializeFragment(part))
        if(to<max)p.style.textAlignLast='justify'
        box.append(p)
      }else{
        const a={...n.attrs}
        if(from){a.indent2=false;a.lead=0;a.leadEnd=null;a.firstIndent=0;a.spaceBefore=0;a.dropcap=false}
        const el=ser.serializeNode(n.inlineContent?n.type.create(a,part,n.marks):n)
        if(el.classList.contains('i2')){el.classList.add('smart-indent');el.querySelectorAll(':scope > .i2a,:scope > .i2b').forEach(x=>x.remove())}
        if(to<max){el.style.textAlignLast='justify';el.style.marginBottom=0}
        if(from)el.querySelector(':scope > .hnum')?.remove()
        if(n.type.name.includes('list')){
          const labels=[]
          n.descendants((child,pos)=>{if(child.type.name==='list_item')labels.push(listInfo.get(absolute+1+pos))})
          el.querySelectorAll('li').forEach((li,i)=>li.dataset.label=labels[i]||'')
        }
        box.append(el)
      }
      return box
    }}
  }
  const groups=[],endRecords=[]
  doc.forEach((block,pos)=>{
    if(block.type.name==='page_break'){groups.push({break:true});return}
    const g={body:[record(block,null,pos)],right:[],left:[],bottom:[],margin:[]}
    block.descendants(n=>{
      if(n.type.name!=='note')return true
      const s=sectionFor.get(n.attrs.sys)
      if(!s||s.position==='hidden')return false
      if(s.position==='inline')return true
      const r=record(n,s)
      if(s.position==='end'){endRecords.push(r);return true}
      const side=s.id==='x1'?'right':s.id==='x2'?'left':'bottom'
      let lane='bottom'
      if(s.position==='margin')lane='margin'
      else if(s.position==='right'||s.position==='inner')lane='right'
      else if(s.position==='left'||s.position==='outer')lane='left'
      else if(template==='mb'&&s.position==='bottom')lane=side
      else if(template==='parallel'&&s.id==='x1')lane='right'
      g[lane].push(r)
      return true
    });groups.push(g)
  })
  if(endRecords.length)groups.push({body:[],right:[],left:[],margin:[],bottom:endRecords})
  const style=elem('style','');style.textContent=docCSS(meta,'.pv')
  measureRoot.replaceChildren(style)
  const stage=elem('div','flow-stage');measureRoot.append(stage)
  const images = new Set()
  doc.descendants(node => { if (node.type.name === 'image') images.add(node.attrs.src) })
  await Promise.all([...images].map(async src => {
    if (!src || !src.startsWith('data:image/')) throw Error('להפקה מקומית, יש להוסיף את התמונה מקובץ במחשב')
    const img = new Image()
    img.src = src
    try { await img.decode() } catch { throw Error('תמונה בחיבור אינה ניתנת לטעינה. בדקו את קובץ התמונה לפני ההפקה') }
  }))
  await document.fonts.ready
  const pages=[]
  const gap=4*MM, lanes=template==='regular'?Math.max(1,Math.min(3,L.body.columns||1)):1
  let page,col,margin,cols=[],g,ci=0
  function newColumn(){
    if(col && ci+1<cols.length){col=cols[++ci];return}
    g=geometry(meta,pages.length)
    if(g.ch<80||g.cw<100)throw Error('השוליים אינם משאירים די שטח בעמוד')
    page=elem('article','page adaptive-page pv ky-doc');page.dataset.page=String(pages.length)
    Object.assign(page.style,{width:px(g.pw),height:px(g.ph)})
    stage.append(page);pages.push(page)
    const frame=elem('div','flow-frame')
    Object.assign(frame.style,{right:px(g.mR),top:px(g.top),width:px(g.cw),height:px(g.ch),gridTemplateColumns:'repeat('+lanes+',minmax(0,1fr))'})
    page.append(frame);cols=[];ci=0
    for(let i=0;i<lanes;i++){const c=elem('div','flow-column');cols.push(c);frame.append(c)}
    col=cols[0]
    margin=elem('div','flow-margin')
    const marginW=(g.spineRight?g.mL:g.mR)-3*MM
    Object.assign(margin.style,{top:px(g.top),width:px(Math.max(1,marginW)),[g.spineRight?'left':'right']:px(1*MM)})
    page.append(margin)
    if(P.header){const h=elem('div','phead'+(P.headerRule?' rule':''));h.append(elem('span','',P.headerText&&!['title','auto'].includes(P.headerText)?P.headerText:meta.title));Object.assign(h.style,{top:px(Math.max(2,g.top-9*MM)),right:px(g.mR),width:px(g.cw)});page.append(h)}
    if(P.pageNum && P.pageNum!=='none'){
      const no=elem('div','pnum',pageLabel(meta,pages.length-1))
      no.style[P.pageNum.startsWith('top')?'top':'bottom']=px(3.5*MM)
      if(P.pageNum.includes('outer'))no.style[g.spineRight?'left':'right']=px(g.mL)
      else Object.assign(no.style,{width:'100%',textAlign:'center'})
      page.append(no)
    }
  }
  newColumn()
  function tail(){return col.lastElementChild?.getBoundingClientRect().bottom||col.getBoundingClientRect().top}
  function available(){return col.getBoundingClientRect().top+g.ch-tail()}
  function band(parent,widths,kind){
    const row=elem('div','flow-band '+kind);row.style.gridTemplateColumns=widths.map(w=>'minmax(0,'+w+'fr)').join(' ')
    const hosts=widths.map(()=>{const e=elem('div','flow-lane');row.append(e);return e})
    parent.append(row);return {row,hosts}
  }
  function fill(streams,widths,kind,limit){
    const {row,hosts}=band(col,widths,kind)
    const pos=ledger.length
    for(let i=0;i<streams.length;i++)streams[i]?.consume(hosts[i],limit,ledger)
    if(pos===ledger.length)row.remove()
  }
  const single=(s,kind)=>{if(s.pending)fill([s],[1],kind,available()-1)}
  function titleRow(left,right){
    const pair=band(col,[1,1],'flow-titles')
    pair.hosts.forEach((e,i)=>e.textContent=[left,right][i]||'')
    if(!left&&!right)pair.row.remove()
    return pair.row
  }
  for(const group of groups){
    if(group.break){if(col.children.length){ci=cols.length;newColumn()}continue}
    const body=new Stream(group.body),r=new Stream(group.right),l=new Stream(group.left),bottom=new Stream(group.bottom),m=new Stream(group.margin)
    let first=true
    while([body,r,l,bottom,m].some(s=>s.pending)){
      if(available()<54 && col.children.length)newColumn()
      const wasEmpty=!col.children.length,at=ledger.length,anchorY=tail()-col.getBoundingClientRect().top
      if(template==='parallel'){
        fill([body,r],[1,1],'flow-parallel',available()-1)
        if(!body.pending&&!r.pending)single(l,'flow-body')
      }else if(template==='gemara'||template==='sa'){
        const swap=P.mirror && !g.spineRight
        const sides=swap?[l,r]:[r,l]
        if(template==='gemara' && (first||!col.children.length) && body.pending && (r.pending||l.pending)){
          const lines=L.body.crownLines??4
          if(lines>0){
            const h=band(col,[1,1],'flow-crown');const before=ledger.length
            const room=available()+h.row.getBoundingClientRect().height-30
            sides.forEach((s,i)=>s.consume(h.hosts[i],room,ledger,lines))
            if(before===ledger.length)h.row.remove()
          }
        }
        const ratio=L.body.sideWidth||.26
        fill([sides[0],body,sides[1]],[ratio,Math.max(.16,1-ratio*2),ratio],'flow-around',available()-1)
      }else{
        single(body,'flow-body')
        if(!body.pending && (r.pending||l.pending)){
          let title=null
          if(first && available()>65){const names=['x1','x2'].map((id,i)=>{const s=sections.find(z=>z.id===id);return [r,l][i].pending&&s?.showTitle?s.title:''});title=titleRow(...names)}
          const before=ledger.length
          const ratio=L.body.pairRatio||.5
          let cap=available()-1
          if(L.body.expand!==false && r.pending && l.pending){
            const probe=band(col,[ratio,1-ratio],'flow-pair')
            const heights=[r,l].map((s,i)=>{const copy=s.fork();copy.consume(probe.hosts[i],cap,[]);return copy.pending?Infinity:probe.hosts[i].getBoundingClientRect().height})
            probe.row.remove()
            cap=Math.min(cap,...heights)
          }
          if(L.body.expand===false||r.pending&&l.pending)fill([r,l],[ratio,1-ratio],'flow-pair',cap)
          if(L.body.expand!==false && (r.pending!==l.pending))single(r.pending?r:l,'flow-wide')
          if(before===ledger.length && title)title.remove()
        }
      }
      if(!body.pending&&!r.pending&&!l.pending)single(bottom,'flow-bottom')
      if(m.pending){
        const mtop=Math.max(anchorY,margin.getBoundingClientRect().height)
        const b=elem('div','margin-group');b.style.paddingTop=px(Math.max(0,mtop-margin.getBoundingClientRect().height));margin.append(b)
        const host=elem('div','');b.append(host);if(!m.consume(host,g.ch-mtop-1,ledger))b.remove()
      }
      if(ledger.length===at && wasEmpty)throw Error('קטע אינו נכנס לעמוד במידות שנבחרו. הגדילו את העמוד או הקטינו את הטבלה, התמונה או הגופן.')
      first=false
      if([body,r,l,bottom,m].some(s=>s.pending))newColumn()
    }
  }
  const ends=new Map()
  for(const [id,from,to] of ledger){
    if((ends.get(id)||0)!==from||to<=from)throw Error('פער ברצף הקטעים בעימוד')
    ends.set(id,to)
  }
  for(const [id,to] of expected)if(ends.get(id)!==to)throw Error('יחידה חסרה בעימוד')
  pages.forEach((p,i)=>{for(const h of p.querySelectorAll('h1,h2,h3,h4'))if(!headPages.has(h.dataset.bid))headPages.set(h.dataset.bid,i)})
  for(const x of stage.querySelectorAll('.tocp'))x.textContent=headPages.has(x.dataset.target)?pageLabel(meta,headPages.get(x.dataset.target)):''
  pagesRoot.replaceChildren(style.cloneNode(true),...pages)
  const t=performance.now()
  return {pages,els:pages,issues,timing:{measure:t-start,paginate:0,build:0},ledger}
}
