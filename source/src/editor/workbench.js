import {app} from '../ctx.js'
import {dialog} from '../ui/dom.js'
import {el} from '../util.js'
import {findNote,openNoteById,createNote,closeNote} from './notes.js'
import {ensureSystemsAssigned} from '../doc/model.js'
export function moveNote(){
  const nv=app.activeInner
  if(!nv){app.toast('פתחו את הביאור שברצונכם להעביר.');return}
  const id=nv.node.attrs.id
  const select=el('select',{class:'rsel'})
  for(const s of app.meta.systems.filter(s=>!s.nestedOnly || nv.outerView!==app.view))select.append(el('option',{value:s.id},s.name))
  select.value=nv.node.attrs.sys
  dialog({title:'העברת ביאור למערכת',size:'small',body:el('label',{},'מערכת היעד ',select),buttons:[
    {label:'העברה',cls:'pri',click:()=>{
      const v=app.view,pos=findNote(v.state.doc,id)?.pos;if(pos==null)return
      const n=v.state.doc.nodeAt(pos)
      closeNote(nv);v.dispatch(v.state.tr.setNodeMarkup(pos,null,{...n.attrs,sys:select.value}))
      setTimeout(()=>openNoteById(id),10)
    }},{label:'ביטול'}]})
}
export function addQuery(){
  let s=app.meta.systems.find(s=>s.role==='review')
  if(!s){
    s={...app.meta.systems[0],id:app.newId('s'),role:'review',name:'טעון בירור',edit:'line',key:'',open:'',close:'',color:'#986817',markFmt:'star1',labelFmt:'paren-heb'}
    app.meta.systems.push(s);ensureSystemsAssigned(app.meta);app.metaChanged()
  }
  createNote(app.activeView(),s.id)
}
export function queries(){
  dialog({title:'בירורים בחיבור',body:(host,close)=>{
    const showDone=el('input',{type:'checkbox'}),list=el('div',{class:'query-list'})
    host.append(el('label',{},showDone,' הצגת בירורים שהושלמו'),list)
    function draw(){
      list.replaceChildren()
      app.view.state.doc.descendants(n=>{
        if(n.type.name!=='note'||app.sys(n.attrs.sys).role!=='review'||n.attrs.done&&!showDone.checked)return true
        const done=el('input',{type:'checkbox',checked:n.attrs.done,title:'סימון כהושלם'})
        done.onchange=()=>{const v=app.view,f=findNote(v.state.doc,n.attrs.id);if(f){v.dispatch(v.state.tr.setNodeMarkup(f.pos,null,{...f.node.attrs,done:done.checked}));draw()}}
        list.append(el('div',{class:'query-row'},done,el('button',{class:'btn',onclick:()=>{close();if(app.prefs.view==='pages')app.ui.setView('split');openNoteById(n.attrs.id)}},n.textContent||'בירור ריק')))
        return true
      })
      if(!list.children.length)list.textContent='אין בירורים ברשימה זו.'
    }
    showDone.onchange=draw;draw()
  },buttons:[{label:'סגירה'}]})
}
