from behavior import *
def act(id):
 return module("import('ky/src/commands.js').then(m=>m.runCommand("+json.dumps(id)+"))")
def waitdoc():
 wait(.9);until('!__ky.pv.state.running')
def perform():
 open_page(sys.argv[1]);focus_window();example(1)
 d=js('__ky.view.state.doc.firstChild.nodeSize')+1
 for k in ['styles','systems','layout','write','keys','ui']:
  do("__ky.ui.settings("+json.dumps(k)+")");wait(.04);close_box()
 before=state();do("__ky.meta.layout.page.size='A5';__ky.meta.layout.page.w=148;__ky.metaChanged()");act('undo');log('metaUndo',state()==before);act('redo');log('metaRedo',js('__ky.meta.layout.page.w===148'))
 # New system count and the before-word insertion policy.
 do("const base=__ky.meta.systems[0];for(let i=7;i<=20;i++) __ky.meta.systems.push({...base,id:'test'+i,key:'',open:'',close:'',name:'מדור '+i});base.markSide='before';__ky.metaChanged()")
 caret(d+2);key('Control_L','1');wait(.16)
 pos=js('__ky.activeInner.getPos()');paste('לפני המילה');wait(.14)
 size=js('__ky.activeInner.node.nodeSize');key('Escape');log('N03before',{'boundary':pos==d,'returned':js('__ky.view.state.selection.from')==d+size+2})
 n=js('__ky.meta.systems.length');log('N04',n)
 # One inner document uses all five provided writing views.
 note=js('__ky.labels.keys().next().value')
 modes={}
 for mode in ['line','paragraph','panel','popup','inline']:
  do("const s=__ky.sys(__ky.labels.get("+json.dumps(note)+").sys);s.edit="+json.dumps(mode)+";__ky.metaChanged()")
  module("import('ky/src/editor/notes.js').then(m=>m.openNoteById("+json.dumps(note)+"))");wait(.16)
  modes[mode]=js("({id:__ky.activeInner.node.attrs.id,text:__ky.activeInner.node.textContent,box:__ky.activeInner.box.className,gap:!!document.querySelector('.writing-gap')})")
  key('Escape')
 log('N08',modes)
 # Resize a line editor while typing and switch target system.
 do("__ky.meta.systems[0].edit='line';__ky.metaChanged()")
 caret(d+80+size);key('Control_L','1');wait(.15);paste('ביאור לשינוי רוחב');wait(.2)
 previous=js('__ky.activeInner.node.textContent')
 fn(gtk,'gtk_window_resize',None,ptr,ci,ci)(win,1050,700);wait(.4)
 log('N07',js('!!__ky.activeInner?.innerView && __ky.activeInner.node.textContent')==previous)
 nid=js('__ky.activeInner.node.attrs.id');act('transfer');do("document.querySelector('.dlg select').value='s2';document.querySelector('.dlg .pri').click()");wait(.3)
 log('N12',js('__ky.activeInner?.node.attrs.sys')=='s2' and js('__ky.activeInner?.node.attrs.id')==nid)
 key('Escape')
 # Clipboard round trip with real system copy and paste.
 caret(d);do("const v=__ky.view,pos=v.state.doc.firstChild.nodeSize,p=v.state.doc.child(1);v.dispatch(v.state.tr.setSelection(KYDependencies.TextSelection.create(v.state.doc,pos+1,pos+p.nodeSize-1)));v.focus()")
 beforeN=note_count();key('Control_L','c');key('Control_L','End');key('Return');key('Control_L','v');wait(.4)
 log('N09copy',{'before':beforeN,'after':note_count(),'unique':js("(()=>{let ids=[];__ky.view.state.doc.descendants(n=>{if(n.type.name==='note')ids.push(n.attrs.id);return true});return new Set(ids).size===ids.length})()")})
 # Underlying note IDs persist across print profiles and templates.
 example(5);waitdoc();raw=js('JSON.stringify(__ky.view.state.doc.toJSON())')
 for lines in [4,2,0]:
  do('__ky.meta.layout.body.crownLines='+str(lines)+';__ky.metaChanged()');waitdoc();log('L08-'+str(lines),audit())
 do("__ky.meta.profiles.push({id:'short',name:'מקוצר',hide:['x1']});__ky.meta.profile='short';__ky.metaChanged()");waitdoc()
 log('L12hidden',js("""![...document.querySelectorAll('.pages-wrap [data-nid]')].some(e=>__ky.labels.get(e.dataset.nid)?.sys==='s1')"""))
 do("__ky.meta.profile='full';__ky.ui.setTemplate('mb')");waitdoc();log('L11',js('JSON.stringify(__ky.view.state.doc.toJSON())')==raw)
 # Real extension controls, undo and a rejected malformed recipe.
 do("__ky.ui.toolsDialog()");wait(.1);click('.dlg .query-row input');close_box();caret(js('__ky.view.state.doc.firstChild.nodeSize')+3)
 old=js('JSON.stringify(__ky.view.state.doc.toJSON())');act('extension_opening');log('P01style',js('__ky.view.state.doc.child(1).attrs.lead')==3);act('undo');log('P01undo',js('JSON.stringify(__ky.view.state.doc.toJSON())')==old)
 act('query');wait(.15);paste('לבדוק את הקטע');key('Escape');waitdoc()
 log('review',js("""__ky.meta.systems.some(s=>s.role==='review')&&!document.querySelector('.pages-wrap').textContent.includes('לבדוק את הקטע')"""))
 # Failure injection without writing to system storage.
 module("import('ky/src/io/storage.js').then(async m=>{const orig=m.store.putDraft;m.store.putDraft=async()=>{throw Error('quota test')};await (await import('ky/src/io/fileops.js')).saveDraft();m.store.putDraft=orig;return true})")
 log('S03quota',js('document.querySelector(".savestate").innerText'))
 # Long document reflow / semantic file round-trip after an actual edit at the top.
 example(9);waitdoc();sz=js('__ky.labels.size');caret(js('__ky.view.state.doc.firstChild.nodeSize')+1);key('X');waitdoc();start=time.monotonic();module("import('ky/src/io/storage.js').then(async m=>{const data=m.serializeTab(__ky.tab,__ky.view.state);await __ky.file.openText(JSON.stringify(data),'large-edited.ktav');return true})");settle();log('large-reopen',{'seconds':round(time.monotonic()-start,2),'notes':note_count(),'expected':sz,**audit()})
if __name__=='__main__':perform()
