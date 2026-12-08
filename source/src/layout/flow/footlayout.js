// ---- עימוד "גוף למעלה, ביאורים למטה" (משנה ברורה ותבנית רגילה) ----
// בכל עמוד הגוף ממלא את החלק העליון ברצף, וכל הביאורים שעוגניהם בעמוד יורדים לאזור אחד בתחתית.
// ביאור חייב להתחיל בעמוד של העוגן שלו, ומותר לו להמשיך בעמוד הבא. גוף שבא אחרי הביאורים עובר לעמוד הבא.
import {measureIndent} from '../typography.js'
import {MM} from '../../util.js'
import {Stream, elem, px, countLines} from './stream.js'

const NOTE_LANES=['right','left','bottom']
const ALL_LANES=['right','left','bottom','margin']

export class FootLayout {
  constructor(flow,groups,{L,sections,issues,cols=1,yieldTo=null,resume=null}){
    Object.assign(this,{flow,L,sections,issues,cols,yieldTo,resume})
    this.pageLog=[]                                 // מ־2.3: מצב הזרימה בתחילת כל עמוד, לעימוד חוזר מהעמוד שהשתנה
    this.items=[]                                   // רצף הגוף: {rec,gi,heading} / {break:true} / ביאורי סוף {end:true}
    this.laneRecs={right:[],left:[],bottom:[],margin:[]}
    groups.forEach((gr,gi)=>{
      if(gr.break){this.items.push(gr.parity?{break:true,parity:gr.parity}:{break:true});return}
      if(gr.body.length)this.items.push({rec:gr.body[0],gi,heading:gr.heading,float:gr.pageFloat,keep:gr.keep,keepNext:gr.keepNext,nudge:gr.nudge})
      else for(const r of gr.bottom)this.items.push({rec:r,gi,end:true})
      if(gr.body.length)for(const lane of ALL_LANES)for(const r of gr[lane])this.laneRecs[lane].push(r)
    })
    this.lanes=Object.fromEntries(ALL_LANES.map(x=>[x,new Stream(this.laneRecs[x])]))
    this.widows=Math.max(1,L.widows||2);this.orphans=Math.max(1,L.orphans||2);this.notesGap=(L.notesGap??3)*MM
    this.cur={bi:0,k:0}                             // מיקום הגוף: בלוק וחיתוך
    this.body=null;this.notes=null;this.pieces=[];this.colTop=0
    // תמונות בראש העמוד או בתחתיתו (מ־2.2): pageFloats בעמוד הנוכחי, deferred נדחו לעמוד הבא, carry נדחו מעמוד קודם
    this.hasFloats=this.items.some(x=>x.float)
    this.fillPage=L.fillPage!==false;this.relaxed=false
    this.pageFloats=[];this.deferred=[];this.carry=[];this.floatKey=null
  }

  get g(){return this.flow.g}
  lastEnd(b){return this.items[b].rec.ends.length-1}
  isBreak(b){return b<this.items.length&&this.items[b].break}
  endOffset(cut){return cut.bi<this.items.length&&!this.items[cut.bi].break?this.items[cut.bi].rec.ends[cut.e]:0}
  forkLanes(){return Object.fromEntries(NOTE_LANES.map(x=>[x,this.lanes[x].fork()]))}
  commitLanes(S){for(const lane in S){this.lanes[lane].i=S[lane].i;this.lanes[lane].k=S[lane].k}}

  // כמה ביאורים בנתיב עוגנו עד נקודת החיתוך
  stopFor(lane,bi,endOff){
    const recs=this.laneRecs[lane];let n=0
    const cutGi=bi<this.items.length&&!this.items[bi].break?this.items[bi].gi:Infinity
    while(n<recs.length){const r=recs[n];if(r.gi<cutGi||(r.gi===cutGi&&r.off<endOff))n++;else break}
    return n
  }

  bodyPieces(cut){
    const out=[],cur=this.cur
    for(let b=cur.bi;b<=cut.bi&&b<this.items.length;b++){
      const it=this.items[b];if(it.break||it.float)continue
      const from=b===cur.bi?cur.k:0,last=it.rec.ends.length-1,to=b===cut.bi?cut.e:last
      if(to>from)out.push({b,it,from,to,full:to===last})
    }
    return out
  }

  // מצייר את הגוף עד החיתוך, עם שימוש חוזר בקטעים שכבר צוירו
  renderBody(cut){
    const want=this.bodyPieces(cut)
    let same=0,pieces=this.pieces
    while(same<want.length&&same<pieces.length&&pieces[same].b===want[same].b&&pieces[same].from===want[same].from&&pieces[same].to===want[same].to)same++
    for(const p of pieces.slice(same))p.el.remove()
    pieces=this.pieces=pieces.slice(0,same)
    for(const w of want.slice(same)){
      const it=w.it,el=it.rec.render(it.rec.ends[w.from],it.rec.ends[w.to])
      if(it.end)el.classList.add('flow-end')
      if(it.heading&&this.cols>1)el.classList.add('flow-span')
      this.body.append(el);for(const x of el.querySelectorAll('.smart-indent'))measureIndent(x)
      pieces.push({...w,el})
    }
    return pieces
  }

  static roomIn(host,limit){return host.getBoundingClientRect().top+limit-(host.lastElementChild?.getBoundingClientRect().bottom??host.getBoundingClientRect().top)}

  // ביאורים באזור התחתון: זוג ימין/שמאל (עם כותרות והרחבה), ואחריהם התחתון
  placeNotes(host,S,limit,led){
    const {right:r,left:l,bottom:bt}=S,L=this.L,flow=this.flow,roomIn=FootLayout.roomIn
    const fillIn=(streams,widths,kind,cap)=>{const {row,hosts}=flow.band(host,widths,kind);const at=led.length;streams.forEach((st,i)=>st.consume(hosts[i],cap,led));if(at===led.length)row.remove()}
    if(r.pending||l.pending){
      const names=['x1','x2'].map((id,i)=>{const sc=this.sections.find(z=>z.id===id);return [r,l][i].pending&&sc?.showTitle?sc.title:''})
      let title=null
      if((names[0]||names[1])&&roomIn(host,limit)>40){title=flow.band(host,[1,1],'flow-titles');title.hosts.forEach((e,i)=>e.textContent=names[i]||'')}
      const before=led.length,ratio=L.body.pairRatio||.5
      let cap=roomIn(host,limit)-1
      if(cap>8){
        if(L.body.expand!==false&&r.pending&&l.pending){
          const probe=flow.band(host,[ratio,1-ratio],'flow-pair')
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

  // תמונות העמוד: קודם אלה שנדחו מעמוד קודם, ואחריהן אלה שעוגנו בעמוד
  renderFloats(){
    const list=[...this.carry,...this.pageFloats],key=list.join(',')
    if(key===this.floatKey)return
    this.floatKey=key;this.ftop.replaceChildren();this.fbot.replaceChildren()
    for(const i of list){const r=this.items[i].rec;(this.items[i].float==='bottom'?this.fbot:this.ftop).append(r.render(r.ends[0],r.ends.at(-1)))}
  }
  // רק תמונות שהחיתוך עבר אותן שייכות לעמוד (או נדחו ממנו); השאר ייבדקו שוב בעמוד הבא
  keepFloats(best){
    const done=i=>best&&(i<best.bi||(i===best.bi&&best.e>=this.lastEnd(i)))
    this.pageFloats=this.pageFloats.filter(done);this.deferred=this.deferred.filter(done)
  }
  commitFloats(){
    const list=[...this.carry,...this.pageFloats]
    for(const i of list){const r=this.items[i].rec;this.flow.ledger.push([r.key,r.ends[0],r.ends.at(-1)])}
    this.carry=this.deferred;this.deferred=[];this.pageFloats=[];this.floatKey=null
    return list.length
  }

  // מצב בדיקה: גוף עד החיתוך + ביאורים שעוגנו בו. ok אם הגוף נכנס וכל ביאור חדש התחיל בעמוד (שתי שורות לפחות או כולו)
  test(cut){
    const {g,notes,colTop}=this
    const ps=this.renderBody(cut)
    if(this.hasFloats)this.renderFloats()   // לפני המדידה: תמונה בראש העמוד דוחפת את הגוף למטה
    let bodyBottom=!ps.length?colTop:this.cols>1?this.body.getBoundingClientRect().bottom:ps.at(-1).el.getBoundingClientRect().bottom
    if(this.hasFloats){
      for(const b of [this.ftop,this.fbot])if(b.children.length)bodyBottom=Math.max(bodyBottom,b.getBoundingClientRect().bottom)
    }
    if(bodyBottom-colTop>g.ch+.5)return {ok:false}
    const endOff=this.endOffset(cut)
    const S={},need={}
    for(const lane of NOTE_LANES){S[lane]=this.lanes[lane].fork();need[lane]=this.stopFor(lane,cut.bi,endOff);S[lane].stop=need[lane]}
    notes.replaceChildren();notes.style.marginTop=px(ps.length?this.notesGap:0)
    const led=[]
    if(NOTE_LANES.some(x=>S[x].pending)){
      const limit=colTop+g.ch-notes.getBoundingClientRect().top
      if(limit<12)return {ok:false}
      this.placeNotes(notes,S,limit,led)
    }
    if(!this.lanesOk(S,need,notes))return {ok:false}
    return {ok:true,S,led}
  }

  // כל ביאור שעוגן עד החיתוך הושלם, חוץ מהאחרון, שהתחיל בעמוד (שתי שורות לפחות); ביאור שנמשך מעמוד קודם התקדם
  lanesOk(S,need,root){
    for(const lane of NOTE_LANES){
      const st=S[lane],n=need[lane],base=this.lanes[lane]
      // ביאור שנמשך מעמוד קודם חייב להתקדם
      if(base.k>0&&base.i<n&&st.i===base.i&&st.k===base.k)return false
      if(n<=base.i)continue
      if(st.i>=n)continue
      if(st.i<n-1){if(this.relaxed&&st.i===n-2&&(st.k>0||st.i>base.i))continue;return false}
      // הביאור האחרון שעוגן התחיל בעמוד? (בלי ביאור שהתחיל כבר בעמוד קודם)
      // מילוי עמוד (מ־2.2): בניסיון השני מותר לביאור האחרון להתחיל בעמוד הבא
      if(st.k===0){if(this.relaxed)continue;return false}
      if(!(base.i===n-1&&base.k>0)){
        const key=st.records[n-1].key
        const els=[...root.querySelectorAll('.flow-piece')].filter(x=>x.dataset.flowId===key)
        if(!els.length||els.reduce((a,x)=>a+countLines(x),0)<(this.relaxed?1:2))return false
      }
    }
    return true
  }

  // מ־2.0: בעימוד ארוך מפנים את הדפדפן כל כמה עשרות אלפיות שנייה (yieldTo), כדי שהכתיבה לא תיתקע,
  // ומפסיקים אם החיבור השתנה בינתיים (stale)
  async run(){
    const flow=this.flow
    let t0=performance.now()
    if(this.resume)this.restore(this.resume)
    while(this.cur.bi<this.items.length||ALL_LANES.some(x=>this.lanes[x].pending)||this.carry.length){
      if(this.yieldTo&&performance.now()-t0>30){await this.yieldTo();t0=performance.now()}
      const snap=this.snapshot()
      while(this.isBreak(this.cur.bi)){if(this.items[this.cur.bi].parity)this.needParity=this.items[this.cur.bi].parity;this.cur={bi:this.cur.bi+1,k:0}}
      this.startPage()
      // 3.3: פרק שצריך להתחיל בעמוד אי־זוגי/זוגי – עמוד ריק לפניו
      if(this.needParity){
        const odd=flow.pageIndex%2===1,want=this.needParity;this.needParity=null
        if(odd!==(want==='odd')){this.notes.remove();flow.page.classList.add('blank-page');this.pageLog.push({snap,dep:this.depGi(snap.ledger)});continue}
      }
      const fl0=this.hasFloats?[[...this.pageFloats],[...this.deferred]]:null
      let {best,stopAtBreak}=this.findCut()
      if(best)best=this.adjustCut(best)
      if(this.hasFloats)this.keepFloats(best)
      let bestRes=best?this.test(best):null
      // מילוי עמוד (מ־2.2): נשאר רווח ריק בין הגוף לביאורים? ניסיון שני שבו הביאור האחרון רשאי להתחיל בשורה אחת
      // או בעמוד הבא, כדי שהגוף ימשיך עד הביאורים. מתקבל רק אם הוא ממלא יותר
      if(best&&bestRes.ok&&this.fillPage&&!this.atEnd(best)){
        const free=this.freeSpace()
        if(free>this.lineH()*0.8){
          const keep={best,bestRes,stopAtBreak,fl:this.hasFloats?[[...this.pageFloats],[...this.deferred]]:null}
          if(fl0){this.pageFloats=[...fl0[0]];this.deferred=[...fl0[1]]}
          this.relaxed=true
          let r2=null,b2=this.findCut()
          if(b2.best){const bb=this.adjustCut(b2.best);if(this.hasFloats)this.keepFloats(bb);r2=this.test(bb);if(r2.ok&&this.freeSpace()<free-1){best=bb;bestRes=r2;stopAtBreak=b2.stopAtBreak}else r2=null}
          this.relaxed=false
          if(!r2){best=keep.best;stopAtBreak=keep.stopAtBreak;if(keep.fl){this.pageFloats=keep.fl[0];this.deferred=keep.fl[1]}bestRes=this.test(best)}
        }
      }
      let led
      if(best&&bestRes.ok){led=bestRes.led;this.commitLanes(bestRes.S)}
      else ({best,led}=this.fallback(best))
      this.commitBody()
      let placed=0
      if(this.hasFloats){this.keepFloats(best);this.renderFloats();placed=this.commitFloats()}
      flow.ledger.push(...led)
      this.placeMargin(best)
      if(this.hasFloats&&this.fbot.children.length){this.fbot.style.marginTop='auto';if(this.notes.children.length)this.notes.style.marginTop=px(this.notesGap)}
      else if(this.notes.children.length)this.notes.style.marginTop='auto'
      else this.notes.remove()
      this.advance(best,stopAtBreak,led,placed)
      this.pageLog.push({snap,dep:this.depGi(snap.ledger)})
    }
  }

  // עימוד חוזר (מ־2.3): בזמן הכתיבה העמודים שלפני השינוי לא מעומדים שוב.
  // snapshot – המצב בתחילת עמוד; depGi – הקבוצה המאוחרת ביותר שהעמוד תלוי בה (מה שצויר בו, והבלוקים שאחריו שנבדקו)
  snapshot(){
    return {cur:{...this.cur},lanes:Object.fromEntries(ALL_LANES.map(x=>[x,[this.lanes[x].i,this.lanes[x].k]])),carry:[...this.carry],ledger:this.flow.ledger.length,issues:this.issues.length}
  }
  depGi(from){
    if(!this.giKey){this.giKey=new Map();for(const it of this.items)if(it.rec)this.giKey.set(it.rec.key,it.gi);for(const l of ALL_LANES)for(const r of this.laneRecs[l])this.giKey.set(r.key,r.gi)}
    let dep=-1
    for(const [key] of this.flow.ledger.slice(from)){const gi=this.giKey.get(key);if(gi!=null&&gi>dep)dep=gi}
    for(let j=this.cur.bi;j<=this.cur.bi+2&&j<this.items.length;j++)if(this.items[j].gi!=null&&this.items[j].gi>dep)dep=this.items[j].gi
    if(this.cur.bi+2>=this.items.length)dep=Infinity
    return dep
  }
  restore({snap,pages,ledger,issues,log}){
    const flow=this.flow
    for(const p of pages){flow.stage.append(p);flow.pages.push(p)}
    flow.col=flow.stage
    flow.ledger.push(...ledger);this.issues.push(...issues);this.pageLog=log
    this.cur={...snap.cur};this.carry=[...snap.carry]
    for(const x of ALL_LANES){this.lanes[x].i=snap.lanes[x][0];this.lanes[x].k=snap.lanes[x][1]}
  }

  // המקום שנשאר ריק בעמוד אחרי הגוף והביאורים (בזמן בדיקה, כשהביאורים צמודים לגוף)
  freeSpace(){
    const n=this.notes,b=this.pieces.at(-1)?.el
    let bottom=n.children.length?n.getBoundingClientRect().bottom:b?b.getBoundingClientRect().bottom:this.colTop
    if(this.hasFloats&&this.fbot.children.length)bottom=Math.max(bottom,this.fbot.getBoundingClientRect().bottom)
    return this.colTop+this.g.ch-bottom
  }
  lineH(){const t=this.pieces[0]?.el.firstElementChild;return t?parseFloat(getComputedStyle(t).lineHeight)||24:24}
  atEnd(best){return best.bi>=this.items.length-1&&best.e>=this.lastEnd(Math.min(best.bi,this.items.length-1))||this.isBreak(best.bi+1)&&best.e>=this.lastEnd(best.bi)}

  commitBody(){for(const p of this.pieces)this.flow.ledger.push([p.it.rec.key,p.it.rec.ends[p.from],p.it.rec.ends[p.to]])}

  // עמוד חדש (העמוד הראשון הריק משמש כמו שהוא) עם תיבת גוף ותיבת ביאורים
  startPage(){
    const flow=this.flow
    if(!(flow.pages.length===1&&!flow.col.children.length))flow.newPage()
    Object.assign(flow.col.style,{display:'flex',flexDirection:'column'})
    this.body=elem('div','flow-bodybox');this.notes=elem('div','flow-notesbox')
    if(this.hasFloats){this.ftop=elem('div','flow-floats top');this.fbot=elem('div','flow-floats bottom');flow.col.append(this.ftop,this.body,this.fbot,this.notes);this.floatKey=null}
    else flow.col.append(this.body,this.notes)
    // עימוד רגיל ב־2–3 טורים (מ־2.0): הגוף בטורים מאוזנים, הביאורים ברוחב מלא בתחתית
    if(this.cols>1){this.body.classList.add('flow-cols');Object.assign(this.body.style,{columnCount:String(this.cols),columnGap:'4mm',columnFill:'balance'})}
    this.pieces=[];this.colTop=flow.col.getBoundingClientRect().top
  }

  // החיתוך הרחוק ביותר שנכנס: בלוקים שלמים, ואז חיפוש בינארי בתוך הבלוק הראשון שאינו נכנס
  findCut(){
    let best=null,stopAtBreak=false
    for(let b=this.cur.bi;b<this.items.length;b++){
      if(this.items[b].break){stopAtBreak=true;break}
      const last=this.lastEnd(b)
      if(this.items[b].float){
        // תמונה בראש העמוד או בתחתיתו: נכנסת – בעמוד הזה; לא נכנסת – לעמוד הבא, והטקסט ממשיך כאן
        this.pageFloats.push(b)
        if(this.test({bi:b,e:last}).ok||(!best&&!this.carry.length&&!this.pageFloats.slice(0,-1).length)){best={bi:b,e:last};continue}
        this.pageFloats.pop();this.deferred.push(b);best={bi:b,e:last};continue
      }
      if(this.test({bi:b,e:last}).ok){best={bi:b,e:last};continue}
      // פסקה שלא מתפצלת (ליטוש עמוד): עוברת כולה לעמוד הבא, אלא אם היא בראש העמוד
      if(this.items[b].keep&&b>this.cur.bi)break
      let lo=(b===this.cur.bi?this.cur.k:0)+1,hi=last-1,found=null
      while(lo<=hi){const mid=(lo+hi)>>1;if(this.test({bi:b,e:mid}).ok){found=mid;lo=mid+1}else hi=mid-1}
      if(found!=null)best={bi:b,e:found}
      break
    }
    return {best,stopAtBreak}
  }

  // שורות יתומות ואלמנות, וכותרת שלא תישאר לבד בתחתית
  adjustCut(best){
    const {items,cur,widows,orphans}=this
    const it=items[best.bi],last=it.rec.ends.length-1,start=best.bi===cur.bi?cur.k:0
    if(best.e<last&&best.e>start){
      const probe=elem('div','flow-probe');this.body.append(probe)
      if(this.cols>1)probe.style.width=px((this.body.clientWidth-(this.cols-1)*4*MM)/this.cols)
      const lines=(a,z)=>{const f=it.rec.render(it.rec.ends[a],it.rec.ends[z]);probe.replaceChildren(f);for(const x of f.querySelectorAll('.smart-indent'))measureIndent(x);return countLines(f)}
      // הקטע האחרון שמספר השורות שלו עד אליו לכל היותר target
      const lastWithin=(target,hi)=>{let lo=start+1,ok=null;while(lo<=hi){const mid=(lo+hi)>>1;if(lines(start,mid)<=target){ok=mid;lo=mid+1}else hi=mid-1}return ok}
      let e=best.e
      // חיתוך באמצע שורה (בגלל עוגן של ביאור): חוזרים לסוף השורה השלמה הקודמת
      const here=lines(start,e)
      if(lines(start,e+1)===here)e=(here>1?lastWithin(here-1,e-1):null)??start
      const rest=e>start?lines(e,last):widows
      if(rest<widows){
        // מעבירים שורות שלמות לעמוד הבא, כדי שלא תישאר שורה בודדת בראש העמוד
        const target=lines(start,e)-(widows-rest)
        e=(target>0?lastWithin(target,e-1):null)??start
      }
      if(e>start&&start===0&&lines(0,e)<orphans)e=0
      probe.remove()
      if(e<=start){if(best.bi>cur.bi)best={bi:best.bi-1,e:this.lastEnd(best.bi-1)}}
      else best={bi:best.bi,e}
    }
    if(best&&items[best.bi].nudge>0)best=this.nudgeCut(best)
    if(best&&best.bi>cur.bi){
      const b0=best.bi
      if((items[b0].heading||items[b0].keepNext)&&best.e===this.lastEnd(b0)){
        const nxt=b0+1
        if(nxt<items.length&&!items[nxt].break)best={bi:b0-1,e:this.lastEnd(b0-1)}
      }
    }
    return best
  }

  // ליטוש עמוד (מ־2.2): הפסקה האחרונה בעמוד מעבירה לעמוד הבא את מספר השורות שנבחר
  nudgeCut(best){
    const {items,cur}=this,it=items[best.bi],start=best.bi===cur.bi?cur.k:0
    if(best.e<=start)return best
    const probe=elem('div','flow-probe');this.body.append(probe)
    if(this.cols>1)probe.style.width=px((this.body.clientWidth-(this.cols-1)*4*MM)/this.cols)
    const lines=(a,z)=>{const f=it.rec.render(it.rec.ends[a],it.rec.ends[z]);probe.replaceChildren(f);for(const x of f.querySelectorAll('.smart-indent'))measureIndent(x);return countLines(f)}
    const target=lines(start,best.e)-it.nudge
    let e=start
    if(target>0){let lo=start+1,hi=best.e-1;while(lo<=hi){const mid=(lo+hi)>>1;if(lines(start,mid)<=target){e=mid;lo=mid+1}else hi=mid-1}}
    probe.remove()
    if(e>start)return {bi:best.bi,e}
    return best.bi>cur.bi?{bi:best.bi-1,e:this.lastEnd(best.bi-1)}:best
  }

  // אין חיתוך תקין בעמוד: המשך ביאורים בלבד, או כפייה של קטע אחד עם דיווח
  fallback(best){
    const {items,cur,g,notes,flow}=this
    let led
    const carried=NOTE_LANES.some(x=>this.lanes[x].pending)
    // עמוד שיש בו רק תמונות שנדחו
    if(!best&&cur.bi>=items.length&&!carried&&!this.lanes.margin.pending&&this.carry.length){this.renderBody({bi:cur.bi,e:0});return {best:{bi:cur.bi,e:0},led:[]}}
    if(carried&&cur.bi<items.length&&!best){
      // עמוד שכולו המשך ביאורים: אין מקום לשורת גוף עם תחילת הביאורים שלה
      this.renderBody({bi:cur.bi,e:cur.k});notes.style.marginTop='0'
      const S=this.forkLanes()
      for(const lane in S)S[lane].stop=this.lanes[lane].i+(this.lanes[lane].k>0?1:0)
      led=[];notes.replaceChildren();this.placeNotes(notes,S,g.ch,led)
      if(!led.length)throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(S)
      best={bi:cur.bi,e:cur.k}
    }else if(cur.bi<items.length){
      // אין התאמה: מכניסים לפחות קטע אחד ומדווחים
      const it=items[cur.bi],last=it.rec.ends.length-1
      let e=cur.k+1
      while(e<last){this.renderBody({bi:cur.bi,e:e+1});if(this.pieces.at(-1).el.getBoundingClientRect().bottom-this.colTop>g.ch)break;e++}
      best={bi:cur.bi,e};this.renderBody(best)
      const endOff=it.rec.ends[e],S={}
      for(const lane of NOTE_LANES){S[lane]=this.lanes[lane].fork();S[lane].stop=this.stopFor(lane,cur.bi,endOff)}
      notes.replaceChildren();notes.style.marginTop=px(this.notesGap);led=[]
      const limit=this.colTop+g.ch-notes.getBoundingClientRect().top
      if(limit>12)this.placeNotes(notes,S,limit,led)
      this.commitLanes(S)
      this.issues.push({kind:'clip',page:flow.pageIndex-1,msg:'קטע או ביאור גדולים מדי לעמוד'})
    }else{
      const S=this.forkLanes()
      this.renderBody({bi:cur.bi,e:0});led=[];notes.style.marginTop='0';this.placeNotes(notes,S,g.ch,led)
      if(!led.length&&!this.lanes.margin.pending)throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(S)
      best={bi:cur.bi,e:0}
    }
    return {best,led}
  }

  // ביאורי שוליים ליד העוגן
  placeMargin(best){
    if(!this.laneRecs.margin.length)return
    const {flow,g,colTop}=this,margin=flow.margin
    const ms=this.lanes.margin;ms.stop=this.stopFor('margin',best.bi,this.endOffset(best))
    while(ms.pending){
      const r=ms.records[ms.i],pc=this.pieces.find(p=>p.it.gi===r.gi)
      const anchorY=pc?pc.el.getBoundingClientRect().top-colTop:0
      const mtop=Math.max(anchorY,margin.getBoundingClientRect().height)
      const bx=elem('div','margin-group');bx.style.paddingTop=px(Math.max(0,mtop-margin.getBoundingClientRect().height));margin.append(bx)
      const host=elem('div','');bx.append(host);const one=ms.fork();one.stop=ms.i+1
      if(!one.consume(host,g.ch-mtop-1,flow.ledger)){bx.remove();break}
      ms.i=one.i;ms.k=one.k
    }
    ms.stop=ms.records.length
  }

  advance(best,stopAtBreak,led,placed=0){
    const before=this.cur,items=this.items
    if(best.bi<items.length){const last=this.lastEnd(best.bi);this.cur=best.e>=last?{bi:best.bi+1,k:0}:{bi:best.bi,k:best.e}}
    if(stopAtBreak&&this.cur.bi<items.length&&this.isBreak(this.cur.bi)){if(items[this.cur.bi].parity)this.needParity=items[this.cur.bi].parity;this.cur={bi:this.cur.bi+1,k:0}}
    if(before.bi===this.cur.bi&&before.k===this.cur.k&&!led.length&&!this.pieces.length&&!placed)throw Error('העימוד נתקע: קטע אינו נכנס לעמוד')
  }
}
