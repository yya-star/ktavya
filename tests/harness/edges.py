from behavior import *
import sys

def check(label, passed, detail):
    print(label, 'PASS' if passed else 'PARTIAL', str(detail)[:600], flush=True)
def page(n):
    example(n);settle()
open_page(sys.argv[1]);focus_window();page(1)
# Last second edit, simulate an unavailable asynchronous backing store at exit.
module("import('ky/src/io/storage.js').then(m=>{m.store.putDraft=async()=>{throw Error('offline draft store')};return true})")
caret(js('__ky.view.state.doc.firstChild.nodeSize')+2);paste('שחזור מיידי');old=state()
open_page(sys.argv[1]);check('S02 exit journal',state()==old,js('__ky.view.state.doc.textContent').find('שחזור מיידי'))
# Abruptly terminate the Web process after the normal draft has committed.
caret(js('__ky.view.state.doc.firstChild.nodeSize')+3);paste('נשמר לפני עצירה');old=state();until('!__ky.tab.draftDirty')
fn(wk.wk,'webkit_web_view_terminate_web_process',None,ptr)(view);wait(.3);open_page(sys.argv[1]);check('S02 terminated process',state()==old,js('__ky.view.state.doc.textContent').find('נשמר לפני עצירה'))
# Use five distinctly sized opening words and vary the active font + width.
do("""const v=__ky.view,words=['זו','פתיחה','בהתבוננות','עיון','ובפרטיהן'];let starts=[];v.state.doc.forEach((n,p)=>{if(n.type.name==='paragraph')starts.push([p,n.firstChild.text.split(' ')[0].length])});let tr=v.state.tr;for(let i=starts.length-1;i>=0;i--){let [p,l]=starts[i];tr.insertText(words[i],p+1,p+1+l)}v.dispatch(tr)""");wait(.22)
for size,width in [(13,615),(16,530)]:
 do(f"__ky.meta.styles.para.body.size={size};__ky.meta.styles.para.body.font='David Libre';__ky.metaChanged();document.querySelector('.paper').style.width='{width}px';document.querySelector('.paper').style.minWidth='0'");wait(.3)
 x=coords();check('E04/E05 '+str(size),len(x)==5 and all(abs(a['dx2'])<=2 and abs(a['dx3'])<=2 for a in x),x)
# Guard and detach mode of Backspace on exactly the same anchor.
prepare="""const v=__ky.view;let a;v.state.doc.descendants((n,p)=>{if(n.type.name==='note'&&!a)a={pos:p+n.nodeSize,id:n.attrs.id}});v.dispatch(v.state.tr.setSelection(KYDependencies.TextSelection.create(v.state.doc,a.pos)));v.focus();return a.id"""
for mode in ['char','note']:
 do("__ky.meta.settings.backspaceMarker='"+mode+"';__ky.metaChanged()");nid=do(prepare);key('BackSpace');wait(.12)
 has=js("__ky.labels.has("+json.dumps(nid)+")");check('N10 '+mode,has==(mode=='char'),{'attached':has})
# Adjustable columns, text equality (three variants use the same underlying content).
page(7)
for cols in (1,2,3):
 do(f"__ky.meta.layout.body.columns={cols};__ky.metaChanged()");settle();x=audit()
 check('L01 '+str(cols),x['pages']>=4 and not x['wrong'] and not x['overflow'],x)
page(2)
# Oversized image includes a valid, self-contained image; decode and fail visibly when oversized.
do("""const v=__ky.view,svg='<svg xmlns="http://www.w3.org/2000/svg" width="5" height="2000"><rect width="5" height="2000" fill="black"/></svg>';const n=v.state.schema.nodes.image.create({id:'img-large',width:100,src:'data:image/svg+xml;base64,'+btoa(svg)});v.dispatch(v.state.tr.insert(v.state.doc.content.size,n))""")
settle();check('L14 oversized image',js('!!document.querySelector(".layout-error")'),js('document.querySelector(".layout-error")?.textContent'))
page(2)
# Unit text integrity in empty, equal and multi-sheet asymmetric commentaries.
for words in (0,18,1350):
 do("""const v=__ky.view;let p;v.state.doc.descendants((n,i)=>{if(n.type.name==='note'&&n.attrs.sys==='s1')p=[i+1,i+n.nodeSize-1]});v.dispatch(v.state.tr.insertText('מילה '.repeat("""+str(words)+"""),p[0],p[1]))""")
 settle();x=audit();check('L04 '+str(words),not x['wrong'] and not x['overflow'] and x['pages']>0,x)
