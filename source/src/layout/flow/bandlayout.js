// ---- עימוד דף גמרא, שולחן ערוך וטקסט מקביל, עם הביאורים בתחתית העמוד (מ־2.0) ----
// הגוף זורם ברצף מעמוד לעמוד (לא קבוצה נפרדת לכל פסקה), והביאורים התחתונים (ציונים, הערות)
// יורדים כולם לאזור אחד בתחתית העמוד, כמו בתבנית רגילה ובמשנה ברורה.
//  • גמרא ושולחן ערוך: פירושי הצד זורמים בטורים משני צדי הגוף. כשפירוש נגמר הגוף מתרחב לתוך מקומו,
//    וכשהגוף נגמר הפירושים ממשיכים מתחתיו לרוחב העמוד. בגמרא הפירושים פותחים בשורות "כתר" מעל הגוף.
//  • מקביל: כל פסקה בשורה אחת עם הביאורים הימניים שלה (הנוסח המקביל), מסונכרנים לפי פסקה.
// כללי הבדיקה זהים ל־FootLayout: ביאור מתחיל בעמוד של העוגן שלו (שתי שורות לפחות) ומותר לו להמשיך בעמוד הבא.
import {FootLayout} from './footlayout.js'
import {Stream, elem, px, countLines} from './stream.js'
import {measureIndent} from '../typography.js'

const NOTE_LANES=['right','left','bottom']
const EMPTY=()=>new Stream([])

export class BandLayout extends FootLayout {
  constructor(flow,groups,opts){
    super(flow,groups,opts)
    this.template=opts.template
    this.giOf=new Map(this.items.filter(x=>x.rec).map(x=>[x.rec.key,x.gi]))
  }

  // הגוף של העמוד כזרם אחד, מהמיקום הנוכחי עד החיתוך (בלוק אחרון קטוע בחיתוך)
  bodyStream(cut){
    const recs=[],cur=this.cur
    for(let b=cur.bi;b<=cut.bi&&b<this.items.length;b++){
      const it=this.items[b];if(it.break)continue
      const last=it.rec.ends.length-1,to=b===cut.bi?cut.e:last,from=b===cur.bi?cur.k:0
      if(to<=from)continue
      recs.push({key:it.rec.key,ends:it.rec.ends.slice(0,to+1),render:it.rec.render,b,gi:it.gi,end:it.end,first:from})
    }
    const s=new Stream(recs)
    if(recs.length)s.k=recs[0].first
    return s
  }

  // תחתית הגוף המצויר בעמוד, לפי הגבהים הידועים (בלי מדידה חוזרת)
  room(){return this.colTop+this.g.ch-this.vTail}

  // הצדדים לפי השדרה: בעמוד שהשדרה שלו משמאל, הפנימי והחיצוני מתחלפים
  sides(S){return this.L.page.mirror&&!this.g.spineRight?[S.left,S.right]:[S.right,S.left]}

  // רצועה של זרמים זה לצד זה, בגובה שבו הזרם הקצר נגמר
  band(streams,widths,kind,cap,led,balance=true){
    const f=this.flow,top=this.vTail
    const {row,hosts}=f.band(this.body,widths,kind)
    const saved=streams.map(st=>st.fork()),leds=streams.map(()=>[])
    const wk=kind+'|'+widths.join(',')+'|'+this.g.cw+'|'
    const run=(st,i,c)=>{st.consume(hosts[i],c,leds[i],Infinity,top,wk+i);return st.tail==null?(hosts[i].lastElementChild?.getBoundingClientRect().bottom??top):st.tail}
    const bottoms=streams.map((st,i)=>{if(st.isBody)hosts[i].classList.add('lane-body');return run(st,i,cap)})
    if(balance&&streams.length>1){
      // הרצועה נגמרת בגובה הזרם הקצר שהסתיים; זרמים שנמשכו מעבר לו מצוירים מחדש עד הגובה הזה
      const h=Math.min(...streams.map((st,i)=>st.pending?Infinity:bottoms[i]-top))
      if(h<Infinity)streams.forEach((st,i)=>{
        if(bottoms[i]-top<=h+.5)return
        hosts[i].replaceChildren();st.i=saved[i].i;st.k=saved[i].k;leds[i]=[]
        bottoms[i]=run(st,i,h)
      })
    }
    for(const l of leds)led.push(...l)
    if(!leds.some(l=>l.length)){row.remove();return false}
    this.vTail=Math.max(top,...bottoms.map((b,i)=>leds[i].length?b:top))
    return true
  }

  // גמרא ושולחן ערוך: כתר, ואז רצועות של צד־גוף־צד עד שהגוף של העמוד נגמר
  around(B,S,led){
    const L=this.L,[s0,s1]=this.sides(S),ratio=L.body.sideWidth||.26
    if(this.template==='gemara'&&B.pending&&s0.pending&&s1.pending){
      const lines=L.body.crownLines??4
      if(lines>0){
        const h=this.flow.band(this.body,[1,1],'flow-crown'),before=led.length
        const cap=this.room()+h.row.getBoundingClientRect().height-30
        ;[s0,s1].forEach((s,i)=>s.consume(h.hosts[i],cap,led,lines,null,'crown|'+this.g.cw+'|'+i))
        if(before===led.length)h.row.remove()
        else this.vTail=h.row.getBoundingClientRect().bottom
      }
    }
    for(let guard=0;B.pending&&guard<12;guard++){
      const cap=this.room()-1;if(cap<14)break
      const streams=[],widths=[]
      if(s0.pending){streams.push(s0);widths.push(ratio)}
      streams.push(B);widths.push(Math.max(.16,1-ratio*((s0.pending?1:0)+(s1.pending?1:0))))
      if(s1.pending){streams.push(s1);widths.push(ratio)}
      if(!this.band(streams,widths,streams.length>1?'flow-sides':'flow-body',cap,led))break
    }
  }

  // הפירושים שנשארו ממשיכים מתחת לגוף: זוג מאוזן, ואז הארוך לרוחב מלא
  sidesBelow(S,limit,led){
    const [s0,s1]=this.sides(S)
    const top=()=>this.vTail
    const end=this.colTop+limit
    if(s0.pending&&s1.pending&&end-top()>14)this.band([s0,s1],[1,1],'flow-pair',end-top()-1,led)
    for(const s of [s0,s1])if(s.pending&&end-top()>14)this.band([s],[1],'flow-wide',end-top()-1,led,false)
  }

  // מקביל: כל פסקה עם הביאורים הימניים שלה בשורה אחת
  parallel(B,S,led,need){
    const r=S.right,recs=this.laneRecs.right
    while(B.pending){
      const cap=this.room()-1;if(cap<14)break
      const rec=B.records[B.i],stop=B.stop
      B.stop=B.i+1
      let n=0;while(n<recs.length&&recs[n].gi<=rec.gi)n++
      r.stop=Math.min(need.right,n)
      const done=this.band([B,r],[1,1],'flow-parallel',cap,led,false)
      B.stop=stop
      if(!done||B.i<B.records.indexOf(rec)+1||r.pending)break
    }
    r.stop=need.right
  }

  test(cut,{force=false}={}){
    const m=this.memo
    if(m&&m.bi===cut.bi&&m.e===cut.e&&m.force===force&&m.page===this.body)return m.res
    const res=this._test(cut,{force});this.memo={bi:cut.bi,e:cut.e,force,page:this.body,res};return res
  }
  _test(cut,{force=false}={}){
    const {g,colTop,body,notes}=this
    body.replaceChildren();notes.replaceChildren();notes.style.marginTop='0';this.vTail=colTop
    const endOff=this.endOffset(cut),S={},need={}
    for(const lane of NOTE_LANES){S[lane]=this.lanes[lane].fork();need[lane]=this.stopFor(lane,cut.bi,endOff);S[lane].stop=need[lane]}
    // במקביל הנוסח המקביל של פסקה מוצג לצידה כולו, גם אם העוגן שלו נמצא בהמשך הפסקה (בעמוד הבא)
    if(this.template==='parallel'&&cut.bi<this.items.length&&!this.items[cut.bi].break){
      const gi=this.items[cut.bi].gi,recs=this.laneRecs.right;let n=need.right
      while(n<recs.length&&recs[n].gi<=gi)n++
      S.right.stop=need.right=n
    }
    const B=this.bodyStream(cut),led=[];B.isBody=true
    if(this.template==='parallel')this.parallel(B,S,led,need)
    else this.around(B,S,led)
    this.pieces=[...body.querySelectorAll('.flow-piece')].filter(x=>this.giOf.has(x.dataset.flowId)).map(el=>({it:{gi:this.giOf.get(el.dataset.flowId)},el}))
    this.reach=B.pending?{b:B.records[B.i].b,k:B.k}:null
    if(B.pending&&!force)return {ok:false}
    if(this.vTail-colTop>g.ch+.5)return {ok:false}
    // ביאורים תחתונים (ובמקביל גם השמאליים) בתחתית העמוד
    const bottom={right:EMPTY(),left:this.template==='parallel'?S.left:EMPTY(),bottom:S.bottom}
    if(bottom.left.pending||bottom.bottom.pending){
      notes.style.marginTop=px(body.children.length?this.notesGap:0)
      const limit=colTop+g.ch-notes.getBoundingClientRect().top
      if(limit>=12)this.placeNotes(notes,bottom,limit,led)
    }
    if(this.template!=='parallel'&&(S.right.pending||S.left.pending)){
      const used=notes.children.length?notes.getBoundingClientRect().height+this.notesGap:0
      this.sidesBelow(S,g.ch-used,led)
    }
    if(!force&&!this.lanesOk(S,need,this.flow.col))return {ok:false}
    return {ok:true,S,led}
  }

  commitBody(){}

  // כמו ב־FootLayout, אבל החיפוש בתוך הבלוק מתחיל מהמקום שבו הגוף נעצר בניסיון הבלוק השלם,
  // ומשם מתקדם בצעדים (גלישה) לפני החיפוש הבינארי – הרבה פחות ניסיונות לעמוד
  findCut(){
    const cur=this.cur,items=this.items
    let end=cur.bi;while(end<items.length&&!items[end].break)end++
    // הבלוק השלם האחרון שנכנס: גלישה בצעדים כפולים ואז חיפוש בינארי (פסקאות קצרות רבות בעמוד)
    const full=b=>this.test({bi:b,e:this.lastEnd(b)}).ok
    let good=cur.bi-1,bad=end,step=1,t=cur.bi
    while(t<bad&&full(t)){good=t;t=good+step;step*=2}
    if(t<bad)bad=t
    while(good+1<bad){const mid=(good+1+bad)>>1;if(full(mid))good=mid;else bad=mid}
    let best=good>=cur.bi?{bi:good,e:this.lastEnd(good)}:null
    const stopAtBreak=good===end-1&&end<items.length
    const b=good+1
    if(b<end){
      // החיתוך בתוך הבלוק הראשון שאינו נכנס: מתחילים מהמקום שבו הגוף נעצר
      this.test({bi:b,e:this.lastEnd(b)})
      let lo=(b===cur.bi?cur.k:0)+1,hi=this.lastEnd(b)-1
      const r=this.reach
      const g=r&&r.b===b?Math.max(lo,Math.min(hi,r.k)):r&&r.b<b?lo:Math.floor((lo+hi)/2)
      if(lo<=hi){
        const ok=e=>this.test({bi:b,e}).ok
        let found=null,no=hi+1,st=4
        if(ok(g)){found=g;let x=g+st;while(x<no&&ok(x)){found=x;st*=2;x=found+st}no=Math.min(no,x)}
        else{no=g;let x=g-st;while(x>=lo&&!ok(x)){no=x;st*=2;x=no-st}if(x>=lo)found=x}
        let a=found==null?lo:found+1,z=no-1
        while(a<=z){const mid=(a+z)>>1;if(ok(mid)){found=mid;a=mid+1}else z=mid-1}
        if(found!=null)best={bi:b,e:found}
      }
    }
    return {best,stopAtBreak}
  }

  // חיתוך באמצע שורה (בגלל עוגן): חוזרים לסוף השורה השלמה; כותרת לא נשארת לבד בתחתית
  adjustCut(best){
    const {items,cur}=this
    const it=items[best.bi],last=it.rec.ends.length-1,start=best.bi===cur.bi?cur.k:0
    if(best.e<last&&best.e>start&&this.test(best).ok){
      // בודקים בקטע האחרון של הבלוק, ברוחב הנתיב שלו, אם המילה הבאה הייתה נכנסת לאותה שורה
      const pc=this.pieces.filter(p=>p.el.dataset.flowId===it.rec.key).at(-1)
      if(pc){
        const lane=pc.el.parentElement,ends=it.rec.ends,a=ends.indexOf(+pc.el.dataset.from)
        const probe=elem('div','flow-probe');probe.style.width=px(lane.clientWidth);lane.append(probe)
        const lines=z=>{const f=it.rec.render(ends[a],ends[z]);probe.replaceChildren(f);for(const x of f.querySelectorAll('.smart-indent'))measureIndent(x);return countLines(f)}
        const here=lines(best.e)
        if(a>=0&&a<best.e&&lines(best.e+1)===here){
          let lo=a+1,hi=best.e-1,ok=null
          while(lo<=hi){const mid=(lo+hi)>>1;if(lines(mid)<here){ok=mid;lo=mid+1}else hi=mid-1}
          probe.remove()
          if(ok!=null)best={bi:best.bi,e:ok}
          else if(a===start&&start===0&&best.bi>cur.bi)best={bi:best.bi-1,e:this.lastEnd(best.bi-1)}
          else if(a>start)best={bi:best.bi,e:a}
        }else probe.remove()
      }
    }
    if(best.bi>cur.bi&&items[best.bi].heading&&best.e===this.lastEnd(best.bi)){
      const nxt=best.bi+1
      if(nxt<items.length&&!items[nxt].break)best={bi:best.bi-1,e:this.lastEnd(best.bi-1)}
    }
    return best
  }

  // אין חיתוך תקין: עמוד של המשך ביאורים בלבד, ואם גם זה לא – קטע אחד בכפייה עם דיווח
  fallback(){
    const {items,cur}=this
    const empty={bi:cur.bi,e:cur.bi<items.length&&!items[cur.bi].break?cur.k:0}
    let res=this.test(empty)
    if(res.ok&&res.led.length){this.commitLanes(res.S);return {best:empty,led:res.led}}
    if(cur.bi>=items.length){
      res=this.test(empty,{force:true})
      if(!res.led.length)throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(res.S);return {best:empty,led:res.led}
    }
    const best={bi:cur.bi,e:Math.min(this.lastEnd(cur.bi),cur.k+1)}
    res=this.test(best,{force:true})
    if(!res.led.length)throw Error('קטע אינו נכנס לעמוד במידות שנבחרו. הגדילו את העמוד או הקטינו את הטבלה, התמונה או הגופן.')
    this.commitLanes(res.S)
    this.issues.push({kind:'clip',page:this.flow.pageIndex-1,msg:'קטע או ביאור גדולים מדי לעמוד'})
    // רק מה שצויר בפועל מהגוף נחשב
    const drawn=res.led.filter(x=>x[0]===items[cur.bi].rec.key).reduce((a,x)=>Math.max(a,x[2]),0)
    const e=items[cur.bi].rec.ends.findIndex(v=>v===drawn)
    return {best:{bi:cur.bi,e:e>cur.k?e:cur.k},led:res.led}
  }
}
