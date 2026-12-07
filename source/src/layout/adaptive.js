// עימוד מסתגל: המסמך הופך לרשומות זרימה (flow/records.js), והן נשפכות לעמודים (flow/pageflow.js)
// לפי אחת משתי אסטרטגיות: "גוף למעלה, ביאורים למטה" (flow/footlayout.js) או לפי קבוצות (flow/grouplayout.js).
// כל קטע מחזיק טווח חצי־פתוח בצומת המקור, ובסוף נבדק שכל הטווחים מכוסים ברצף בלי פערים.
import {computeNumbering} from '../editor/plugins.js'
import {docCSS} from '../docstyles.js'
import {makeSerializer, pageLabel} from './layout.js'
import {elem, Stream} from './flow/stream.js'
import {FlowRecords} from './flow/records.js'
import {PageFlow} from './flow/pageflow.js'
import {FootLayout} from './flow/footlayout.js'
import {GroupLayout} from './flow/grouplayout.js'
import {BandLayout} from './flow/bandlayout.js'
import {PageFinish} from './flow/pagefinish.js'
import {ImageFigure} from '../editor/figure.js'

export async function adaptiveLayout(doc,meta,measureRoot,pagesRoot,opts={}){
  const pageOff=opts.pageOffset||0,range=opts.range||[0,Infinity]
  const start=performance.now(), L=meta.layout,template=L.template
  const profile=meta.profiles.find(x=>x.id===meta.profile)||{}
  const sections=L.sections.map(s=>({...s,position:profile.hide?.includes(s.id)?'hidden':s.position}))
  const sectionFor=new Map(sections.flatMap(s=>s.systems.map(id=>[id,s])))
  const sys=id=>meta.systems.find(s=>s.id===id)||{}
  const num=computeNumbering(doc,meta),tocEntries=[]
  doc.forEach(n=>{if(n.type.name==='heading')tocEntries.push({id:n.attrs.id,level:n.attrs.level,text:n.textContent})})
  const ser=makeSerializer({meta,num,headings:[],tocEntries,secOf:id=>sectionFor.get(id),sys})
  const issues=[]

  const records=new FlowRecords({doc,meta,num,ser,sys,sectionFor,template})
  const groups=records.groups(range)

  const style=elem('style','');style.textContent=docCSS(meta,'.pv')
  measureRoot.replaceChildren(style)
  const stage=elem('div','flow-stage');measureRoot.append(stage)
  await loadImages(doc)
  await document.fonts.ready

  const cols=template==='regular'?Math.max(1,Math.min(3,L.body.columns||1)):1
  // מ־2.0 הביאורים בתחתית העמוד בכל התבניות; "אחרי כל פסקה" (notesPlace='group') משאיר את העימוד הישן לפי קבוצות
  const byGroup=L.body.notesPlace==='group'&&template!=='mb'&&!(template==='regular'&&cols===1)
  Stream.widows=Math.max(1,L.widows||2)
  const flow=new PageFlow({meta,stage,pageOff,lanes:byGroup?cols:1})
  flow.newColumn()
  const cache=new Map(),widows=Stream.widows
  Stream.cache=cache
  // הפסקה קצרה לדפדפן: מחזירים אחריה את מצב המדידה של העימוד הזה, ובודקים שהחיבור לא השתנה
  const yieldTo=opts.stale?async()=>{
    opts.progress?.(flow.pages.length)
    await new Promise(r=>setTimeout(r,0))
    if(opts.stale())throw Object.assign(Error('החיבור השתנה במהלך העימוד'),{stale:true})
    Stream.cache=cache;Stream.widows=widows
  }:null
  try{
    if(byGroup)new GroupLayout(flow,groups,{L,sections,template}).run()
    else if(template==='mb'||template==='regular')await new FootLayout(flow,groups,{L,sections,issues,cols,yieldTo}).run()
    else await new BandLayout(flow,groups,{L,sections,issues,template,yieldTo}).run()
  }finally{Stream.cache=null}

  checkCoverage(flow.ledger,records.expected)
  const pages=flow.pages
  fillTocPages(pages,stage,meta,pageOff)
  PageFinish.titlePages(pages)
  pagesRoot.replaceChildren(style.cloneNode(true),...pages)
  const t=performance.now()
  return {pages,els:pages,issues,timing:{measure:t-start,paginate:0,build:0},ledger:flow.ledger}
}

// כל התמונות חייבות להיות מוטמעות ולהיטען לפני המדידה
async function loadImages(doc){
  const images = new Set()
  doc.descendants(node => { if (node.type.name === 'image') images.add(node.attrs.src) })
  await Promise.all([...images].map(async src => {
    if (!src || !src.startsWith('data:image/')) throw Error('להפקה מקומית, יש להוסיף את התמונה מקובץ במחשב')
    const img = new Image()
    img.src = src
    try { await img.decode() } catch { throw Error('תמונה בחיבור אינה ניתנת לטעינה. בדקו את קובץ התמונה לפני ההפקה') }
    ImageFigure.sizes.set(src, [img.naturalWidth, img.naturalHeight])
  }))
}

// כל יחידה צוירה ברצף מלא, בלי פער ובלי חפיפה
function checkCoverage(ledger,expected){
  const ends=new Map()
  for(const [id,from,to] of ledger){
    if((ends.get(id)||0)!==from||to<=from)throw Object.assign(Error('פער ברצף הקטעים בעימוד'),{detail:[id,ends.get(id)||0,from,to]})
    ends.set(id,to)
  }
  for(const [id,to] of expected)if(ends.get(id)!==to)throw Error('יחידה חסרה בעימוד')
}

// מספרי העמודים בתוכן העניינים
function fillTocPages(pages,stage,meta,pageOff){
  const headPages=new Map()
  pages.forEach((p,i)=>{for(const h of p.querySelectorAll('h1,h2,h3,h4'))if(!headPages.has(h.dataset.bid))headPages.set(h.dataset.bid,pageOff+i)})
  for(const x of stage.querySelectorAll('.tocp'))x.textContent=headPages.has(x.dataset.target)?pageLabel(meta,headPages.get(x.dataset.target)):''
}
