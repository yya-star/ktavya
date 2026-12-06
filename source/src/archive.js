import {app} from './ctx.js'
import {newId,el} from './util.js'
import {store,serializeTab,parseFile,downloadText,pickFileInput} from './storage.js'
import {makeTab,addTab} from './fileops.js'
import {dialog,confirmDlg} from './ui/dom.js'
export async function backup(){
  try{
    const drafts=new Map((await store.allDrafts()).map(d=>[d.docId,d.json]))
    for(const t of app.tabs)drafts.set(t.docId,JSON.stringify(serializeTab(t,t===app.tab?app.view.state:t.state)))
    const books=[]
    for(const [id,json] of drafts){const versions=await store.versions(id);books.push({json,versions:versions.map(v=>({json:v.json,label:v.label,time:v.time}))})}
    const date=new Date().toISOString()
    downloadText('כתב יד — גיבוי '+date.slice(0,10)+'.kybackup',JSON.stringify({format:'ktav-library',version:1,date,books}))
    app.toast('נשלח להורדה גיבוי של '+books.length+' חיבורים, כולל גרסאות. בדקו את תיקיית ההורדות.')
  }catch(e){app.toast('יצירת הגיבוי נכשלה: '+e.message)}
}
export async function restore(){
  const f=await pickFileInput('.kybackup');if(!f)return
  try{
    const a=JSON.parse(await f.text())
    if(a.format!=='ktav-library'||a.version!==1||!Array.isArray(a.books))throw Error('פורמט גיבוי לא מוכר')
    const staged=a.books.map(b=>({p:parseFile(b.json),versions:b.versions.map(v=>{parseFile(v.json);return v})}))
    if(!await confirmDlg('שחזור גיבוי',staged.length+' חיבורים ייפתחו כעותקים חדשים. החיבורים הקיימים יישמרו.','שחזור'))return
    const copies = staged.map(({p,versions}) => {
      p.meta.title += ' (שחזור)'
      const tab = makeTab(p.doc,p.meta,{docId:newId('d'),orphans:p.orphans,dirty:true})
      const json = JSON.stringify(serializeTab(tab))
      const draft = {docId:tab.docId,title:tab.meta.title,json,modified:new Date().toISOString(),fileName:null,dirtyFile:true}
      return {tab,draft,versions}
    })
    await store.restoreBooks(copies)
    copies.forEach(({tab},i) => addTab(tab,i === copies.length-1,false))
    app.toast('השחזור הושלם. שמרו עותקים לקובץ לפי הצורך.')
  }catch(e){app.toast('השחזור נעצר: '+e.message)}
}
export async function compare(){
  const t=app.tab, versions=await store.versions(t.docId)
  if(!versions.length){app.toast('לחצו על נקודת שחזור לפני העריכה כדי לשמור גרסה להשוואה.');return}
  const current=app.view.state.doc
  function units(doc){const m=new Map();doc.descendants(n=>{if(n.attrs.id&&(n.isTextblock||n.type.name==='note')){let str='';n.forEach(c=>{if(c.isText)str+=c.text;else if(c.type.name==='note')str+='⁕';else if(c.type.name==='hard_break')str+='\n'});m.set(n.attrs.id,str)}return true});return m}
  dialog({title:'השוואה לנקודת שחזור',body:host=>{
    const select=el('select',{class:'rsel'}),report=el('div',{class:'rev-report'})
    versions.reverse().forEach(v=>select.append(el('option',{value:v.vid},v.label+' · '+new Date(v.time).toLocaleString('he-IL'))))
    function draw(){
      const old=units(parseFile(versions.find(v=>v.vid===+select.value).json).doc),now=units(current)
      report.replaceChildren()
      for(const key of new Set([...old.keys(),...now.keys()])){
        if(old.get(key)===now.get(key))continue
        const row=el('section',{},el('b',{},!old.has(key)?'נוסף':!now.has(key)?'הוסר':'נערך'))
        if(old.has(key))row.append(el('del',{},old.get(key)))
        if(now.has(key))row.append(el('ins',{},now.get(key)))
        report.append(row)
      }
      if(!report.children.length)report.textContent='הטקסט זהה בשתי הגרסאות.'
    }
    select.onchange=draw;host.append(select,report);draw()
  },buttons:[{label:'סגירה'}]})
}
