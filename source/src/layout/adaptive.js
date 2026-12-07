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
class Stream {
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
export async function adaptiveLayout(doc,meta,measureRoot,pagesRoot,opts={}){
  const pageOff=opts.pageOffset||0,range=opts.range||[0,Infinity]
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
        let src=n.inlineContent?n.type.create(a,part,n.marks):n
        if(n.type.name==='table'&&n.childCount>1&&(from>0||to<max)){
          // בהמשך טבלה חוזרת שורת הכותרת (אם השורה הראשונה כולה תאי כותרת)
          let rows=n.content.cut(from,to)
          const head=n.firstChild,isHead=head.childCount&&[...Array(head.childCount).keys()].every(i=>head.child(i).type.name==='table_header')
          if(from>0&&isHead)rows=rows.addToStart(head)
          src=n.type.create(n.attrs,rows,n.marks)
        }
        const el=ser.serializeNode(src)
        if(n.type.name==='table'&&from>0)el.classList?.add('table-cont')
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
  doc.forEach((block,pos,bi)=>{
    if(bi<range[0]||bi>=range[1])return
    if(block.type.name==='page_break'){groups.push({break:true});return}
    const g={body:[record(block,null,pos)],right:[],left:[],bottom:[],margin:[],heading:block.type.name==='heading'}
    const gi=groups.length
    block.descendants((n,off)=>{
      if(n.type.name!=='note')return true
      const s=sectionFor.get(n.attrs.sys)
      if(!s||s.position==='hidden')return false
      if(s.position==='inline')return true
      const r=record(n,s);r.gi=gi;r.off=off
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
    g=geometry(meta,pageOff+pages.length)
    if(g.ch<80||g.cw<100)throw Error('השוליים אינם משאירים די שטח בעמוד')
    page=elem('article','page adaptive-page pv ky-doc');page.dataset.page=String(pageOff+pages.length)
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
      const no=elem('div','pnum',pageLabel(meta,pageOff+pages.length-1))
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
  if((template==='mb'||template==='regular')&&lanes===1)footLayout()
  else for(const group of groups){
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

  // ---- עימוד "גוף למעלה, ביאורים למטה" (משנה ברורה ותבנית רגילה) ----
  // בכל עמוד הגוף ממלא את החלק העליון ברצף, וכל הביאורים שעוגניהם בעמוד יורדים לאזור אחד בתחתית.
  // ביאור חייב להתחיל בעמוד של העוגן שלו, ומותר לו להמשיך בעמוד הבא. גוף שבא אחרי הביאורים עובר לעמוד הבא.
  function footLayout(){
    const items=[],laneRecs={right:[],left:[],bottom:[],margin:[]}
    groups.forEach((gr,gi)=>{
      if(gr.break){items.push({break:true});return}
      if(gr.body.length)items.push({rec:gr.body[0],gi,heading:gr.heading})
      else for(const r of gr.bottom)items.push({rec:r,gi,end:true})
      if(gr.body.length)for(const lane of ['right','left','bottom','margin'])for(const r of gr[lane])laneRecs[lane].push(r)
    })
    const lanesS={right:new Stream(laneRecs.right),left:new Stream(laneRecs.left),bottom:new Stream(laneRecs.bottom),margin:new Stream(laneRecs.margin)}
    const widows=Math.max(1,L.widows||2),orphans=Math.max(1,L.orphans||2),notesGap=(L.notesGap??3)*MM
    const countLines=frag=>{
      const t=frag.firstElementChild;if(!t)return 0
      const range=document.createRange();range.selectNodeContents(t)
      const height=parseFloat(getComputedStyle(t).lineHeight)||16
      const ys=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>(r.top+r.bottom)/2).sort((a,b)=>a-b)
      let n=0,last=-Infinity;for(const y of ys)if(y-last>height*.55){n++;last=y}
      return n
    }
    const stopFor=(lane,bi,endOff)=>{
      // כמה ביאורים בנתיב עוגנו עד נקודת החיתוך
      const recs=laneRecs[lane];let n=0
      const cutGi=bi<items.length&&!items[bi].break?items[bi].gi:Infinity
      while(n<recs.length){const r=recs[n];if(r.gi<cutGi||(r.gi===cutGi&&r.off<endOff))n++;else break}
      return n
    }
    let cur={bi:0,k:0}
    let body,notes,pieces,colTop
    function bodyPieces(cut){
      const out=[]
      for(let b=cur.bi;b<=cut.bi&&b<items.length;b++){
        const it=items[b];if(it.break)continue
        const from=b===cur.bi?cur.k:0,last=it.rec.ends.length-1,to=b===cut.bi?cut.e:last
        if(to>from)out.push({b,it,from,to,full:to===last})
      }
      return out
    }
    function renderBody(cut){
      const want=bodyPieces(cut)
      // שימוש חוזר בקטעים שכבר צוירו
      let same=0
      while(same<want.length&&same<pieces.length&&pieces[same].b===want[same].b&&pieces[same].from===want[same].from&&pieces[same].to===want[same].to)same++
      for(const p of pieces.slice(same))p.el.remove()
      pieces=pieces.slice(0,same)
      for(const w of want.slice(same)){
        const it=w.it,el=it.rec.render(it.rec.ends[w.from],it.rec.ends[w.to])
        if(it.end)el.classList.add('flow-end')
        body.append(el);for(const x of el.querySelectorAll('.smart-indent'))measureIndent(x)
        pieces.push({...w,el})
      }
      return pieces
    }
    const bandIn=(host,widths,kind)=>band(host,widths,kind)
    const roomIn=(host,limit)=>host.getBoundingClientRect().top+limit-(host.lastElementChild?.getBoundingClientRect().bottom??host.getBoundingClientRect().top)
    function placeNotes(host,S,limit,led){
      const {right:r,left:l,bottom:bt}=S
      const fillIn=(streams,widths,kind,cap)=>{const {row,hosts}=bandIn(host,widths,kind);const at=led.length;streams.forEach((st,i)=>st.consume(hosts[i],cap,led));if(at===led.length)row.remove()}
      if(r.pending||l.pending){
        const names=['x1','x2'].map((id,i)=>{const sc=sections.find(z=>z.id===id);return [r,l][i].pending&&sc?.showTitle?sc.title:''})
        let title=null
        if((names[0]||names[1])&&roomIn(host,limit)>40){title=bandIn(host,[1,1],'flow-titles');title.hosts.forEach((e,i)=>e.textContent=names[i]||'')}
        const before=led.length,ratio=L.body.pairRatio||.5
        let cap=roomIn(host,limit)-1
        if(cap>8){
          if(L.body.expand!==false&&r.pending&&l.pending){
            const probe=bandIn(host,[ratio,1-ratio],'flow-pair')
            const hs=[r,l].map((st,i)=>{const c=st.fork();c.consume(probe.hosts[i],cap,[]);return c.pending?Infinity:probe.hosts[i].getBoundingClientRect().height})
            probe.row.remove();cap=Math.min(cap,...hs)
          }
          if(L.body.expand===false||r.pending&&l.pending)fillIn([r,l],[ratio,1-ratio],'flow-pair',cap)
          if(L.body.expand!==false&&r.pending!==l.pending){const rm=roomIn(host,limit)-1;if(rm>8)fillIn([r.pending?r:l],[1],'flow-wide',rm)}
        }
        if(before===led.length&&title)title.row.remove()
      }
      if(!r.pending&&!l.pending&&bt.pending){const rm=roomIn(host,limit)-1;if(rm>8)fillIn([bt],[1],'flow-bottom',rm)}
    }
    // מצב בדיקה: גוף עד החיתוך + ביאורים שעוגנו בו. ok אם הגוף נכנס וכל ביאור חדש התחיל בעמוד (שתי שורות לפחות או כולו)
    function test(cut){
      const ps=renderBody(cut)
      const bodyBottom=ps.length?ps.at(-1).el.getBoundingClientRect().bottom:colTop
      if(bodyBottom-colTop>g.ch+.5)return {ok:false}
      const endOff=cut.bi<items.length&&!items[cut.bi].break?items[cut.bi].rec.ends[cut.e]:0
      const S={},need={}
      for(const lane of ['right','left','bottom']){S[lane]=lanesS[lane].fork();need[lane]=stopFor(lane,cut.bi,endOff);S[lane].stop=need[lane]}
      notes.replaceChildren();notes.style.marginTop=px(ps.length?notesGap:0)
      const led=[]
      const anyNotes=['right','left','bottom'].some(x=>S[x].pending)
      if(anyNotes){
        const limit=colTop+g.ch-notes.getBoundingClientRect().top
        if(limit<12)return {ok:false}
        placeNotes(notes,S,limit,led)
      }
      for(const lane of ['right','left','bottom']){
        const st=S[lane],n=need[lane],base=lanesS[lane]
        // ביאור שנמשך מעמוד קודם חייב להתקדם
        if(base.k>0&&base.i<n&&st.i===base.i&&st.k===base.k)return {ok:false}
        if(n<=base.i)continue
        if(st.i>=n)continue
        if(st.i<n-1)return {ok:false}
        // הביאור האחרון שעוגן התחיל בעמוד? (בלי ביאור שהתחיל כבר בעמוד קודם)
        if(st.k===0)return {ok:false}
        if(!(base.i===n-1&&base.k>0)){
          const key=st.records[n-1].key
          const el=[...notes.querySelectorAll('.flow-piece')].find(x=>x.dataset.flowId===key)
          if(!el||countLines(el)<2)return {ok:false}
        }
      }
      return {ok:true,S,led}
    }
    const isBreak=b=>b<items.length&&items[b].break
    while(cur.bi<items.length||['right','left','bottom','margin'].some(x=>lanesS[x].pending)){
      while(isBreak(cur.bi)){cur={bi:cur.bi+1,k:0}}
      if(!(pages.length===1&&!col.children.length)){ci=cols.length;newColumn()}
      Object.assign(col.style,{display:'flex',flexDirection:'column'})
      body=elem('div','flow-bodybox');notes=elem('div','flow-notesbox');col.append(body,notes)
      pieces=[];colTop=col.getBoundingClientRect().top
      let best=null,bestRes=null,stopAtBreak=false
      for(let b=cur.bi;b<items.length;b++){
        if(items[b].break){stopAtBreak=true;break}
        const last=items[b].rec.ends.length-1,res=test({bi:b,e:last})
        if(res.ok){best={bi:b,e:last};bestRes=res;continue}
        let lo=(b===cur.bi?cur.k:0)+1,hi=last-1,found=null
        while(lo<=hi){const mid=(lo+hi)>>1,r2=test({bi:b,e:mid});if(r2.ok){found=mid;lo=mid+1}else hi=mid-1}
        if(found!=null)best={bi:b,e:found}
        break
      }
      // שורות יתומות ואלמנות, וכותרת שלא תישאר לבד בתחתית
      if(best){
        const it=items[best.bi],last=it.rec.ends.length-1,start=best.bi===cur.bi?cur.k:0
        if(best.e<last&&best.e>start){
          const probe=elem('div','flow-probe');body.append(probe)
          const lines=(a,z)=>{const f=it.rec.render(it.rec.ends[a],it.rec.ends[z]);probe.replaceChildren(f);for(const x of f.querySelectorAll('.smart-indent'))measureIndent(x);return countLines(f)}
          let e=best.e
          // חיתוך באמצע שורה (בגלל עוגן של ביאור): חוזרים לסוף השורה השלמה הקודמת
          const here=lines(start,e)
          if(lines(start,e+1)===here){
            let lo=start+1,hi=e-1,ok=null
            if(here>1)while(lo<=hi){const mid=(lo+hi)>>1;if(lines(start,mid)<=here-1){ok=mid;lo=mid+1}else hi=mid-1}
            e=ok??start
          }
          const rest=e>start?lines(e,last):widows
          if(rest<widows){
            // מעבירים שורות שלמות לעמוד הבא, כדי שלא תישאר שורה בודדת בראש העמוד
            const target=lines(start,e)-(widows-rest)
            let lo=start+1,hi=e-1,ok=null
            if(target>0)while(lo<=hi){const mid=(lo+hi)>>1;if(lines(start,mid)<=target){ok=mid;lo=mid+1}else hi=mid-1}
            e=ok??start
          }
          if(e>start&&start===0&&lines(0,e)<orphans)e=0
          probe.remove()
          if(e<=start){if(best.bi>cur.bi)best={bi:best.bi-1,e:items[best.bi-1].rec.ends.length-1}}
          else best={bi:best.bi,e}
        }
        if(best&&best.bi>cur.bi){
          const b0=best.bi,e0=best.e,lastB=items[b0].rec.ends.length-1
          if(items[b0].heading&&e0===lastB){
            const nxt=best.bi+1
            if(nxt<items.length&&!items[nxt].break)best={bi:b0-1,e:items[b0-1].rec.ends.length-1}
          }
        }
        bestRes=null
      }
      if(best)bestRes=test(best)
      let led
      if(best&&bestRes.ok){
        led=bestRes.led
        for(const lane of ['right','left','bottom']){const st=bestRes.S[lane];lanesS[lane].i=st.i;lanesS[lane].k=st.k}
      }else{
        const carried=['right','left','bottom'].some(x=>lanesS[x].pending)
        if(carried&&cur.bi<items.length&&!best){
          // עמוד שכולו המשך ביאורים: אין מקום לשורת גוף עם תחילת הביאורים שלה
          renderBody({bi:cur.bi,e:cur.k});notes.style.marginTop='0'
          const S={right:lanesS.right.fork(),left:lanesS.left.fork(),bottom:lanesS.bottom.fork()}
          for(const lane in S)S[lane].stop=lanesS[lane].i+(lanesS[lane].k>0?1:0)
          led=[];notes.replaceChildren();placeNotes(notes,S,g.ch,led)
          if(!led.length)throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
          for(const lane in S){lanesS[lane].i=S[lane].i;lanesS[lane].k=S[lane].k}
          best={bi:cur.bi,e:cur.k}
        }else if(cur.bi<items.length){
          // אין התאמה: מכניסים לפחות קטע אחד ומדווחים
          const it=items[cur.bi],last=it.rec.ends.length-1
          let e=cur.k+1
          while(e<last){renderBody({bi:cur.bi,e:e+1});if(pieces.at(-1).el.getBoundingClientRect().bottom-colTop>g.ch)break;e++}
          best={bi:cur.bi,e};renderBody(best)
          const endOff=it.rec.ends[e],S={}
          for(const lane of ['right','left','bottom']){S[lane]=lanesS[lane].fork();S[lane].stop=stopFor(lane,cur.bi,endOff)}
          notes.replaceChildren();notes.style.marginTop=px(notesGap);led=[]
          const limit=colTop+g.ch-notes.getBoundingClientRect().top
          if(limit>12)placeNotes(notes,S,limit,led)
          for(const lane in S){lanesS[lane].i=S[lane].i;lanesS[lane].k=S[lane].k}
          issues.push({kind:'clip',page:pageOff+pages.length-1,msg:'קטע או ביאור גדולים מדי לעמוד'})
        }else{
          const S={right:lanesS.right.fork(),left:lanesS.left.fork(),bottom:lanesS.bottom.fork()}
          renderBody({bi:cur.bi,e:0});led=[];notes.style.marginTop='0';placeNotes(notes,S,g.ch,led)
          if(!led.length&&!lanesS.margin.pending)throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
          for(const lane in S){lanesS[lane].i=S[lane].i;lanesS[lane].k=S[lane].k}
          best={bi:cur.bi,e:0}
        }
      }
      for(const p of pieces)ledger.push([p.it.rec.key,p.it.rec.ends[p.from],p.it.rec.ends[p.to]])
      ledger.push(...led)
      // ביאורי שוליים ליד העוגן
      if(laneRecs.margin.length){
        const endOff=best.bi<items.length&&!items[best.bi].break?items[best.bi].rec.ends[best.e]:0
        const ms=lanesS.margin;ms.stop=stopFor('margin',best.bi,endOff)
        while(ms.pending){
          const r=ms.records[ms.i],pc=pieces.find(p=>p.it.gi===r.gi)
          const anchorY=pc?pc.el.getBoundingClientRect().top-colTop:0
          const mtop=Math.max(anchorY,margin.getBoundingClientRect().height)
          const bx=elem('div','margin-group');bx.style.paddingTop=px(Math.max(0,mtop-margin.getBoundingClientRect().height));margin.append(bx)
          const host=elem('div','');bx.append(host);const one=ms.fork();one.stop=ms.i+1
          if(!one.consume(host,g.ch-mtop-1,ledger)){bx.remove();break}
          ms.i=one.i;ms.k=one.k
        }
        ms.stop=ms.records.length
      }
      if(notes.children.length)notes.style.marginTop='auto'
      else notes.remove()
      const before=cur
      if(best.bi<items.length){const last=items[best.bi].rec.ends.length-1;cur=best.e>=last?{bi:best.bi+1,k:0}:{bi:best.bi,k:best.e}}
      if(stopAtBreak&&cur.bi<items.length&&isBreak(cur.bi))cur={bi:cur.bi+1,k:0}
      if(before.bi===cur.bi&&before.k===cur.k&&!led.length&&!pieces.length){throw Error('העימוד נתקע: קטע אינו נכנס לעמוד')}
    }
  }
  const ends=new Map()
  for(const [id,from,to] of ledger){
    if((ends.get(id)||0)!==from||to<=from)throw Error('פער ברצף הקטעים בעימוד')
    ends.set(id,to)
  }
  for(const [id,to] of expected)if(ends.get(id)!==to)throw Error('יחידה חסרה בעימוד')
  pages.forEach((p,i)=>{for(const h of p.querySelectorAll('h1,h2,h3,h4'))if(!headPages.has(h.dataset.bid))headPages.set(h.dataset.bid,pageOff+i)})
  for(const x of stage.querySelectorAll('.tocp'))x.textContent=headPages.has(x.dataset.target)?pageLabel(meta,headPages.get(x.dataset.target)):''
  pagesRoot.replaceChildren(style.cloneNode(true),...pages)
  const t=performance.now()
  return {pages,els:pages,issues,timing:{measure:t-start,paginate:0,build:0},ledger}
}
