from behavior import *
open_page(sys.argv[1]);focus_window();example(1)
d=js('__ky.view.state.doc.firstChild.nodeSize')+1
def verify(label,value):
 print(label,str(value)[:700],flush=True)
caret(d+3);key('Control_L','1');wait(.25);nid=js('__ky.activeInner.node.attrs.id');paste(('מילה משמעותית לבדיקה ורצוי להוסיף תיאור במרווח מתאים. ')*15);key('Escape')
s1=js('__ky.meta.systems[0].id')
do("__ky.meta.systems[0].smartIndent=true;__ky.meta.systems[0].lastCenter=true;__ky.metaChanged()")
module("import('ky/src/editor/notes.js').then(m=>m.openNoteById("+json.dumps(nid)+"))");wait(.3)
# Each measured glyph is put on its visual line. Across bilingual runs the rightmost
# edge of a line is a more reliable measure than the first code point in DOM order.
def metrics(selector):
 return js("""(()=>[...document.querySelectorAll("""+json.dumps(selector)+""")].map(el=>{
 const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),lines=[],bounds=el.getBoundingClientRect(),lh=parseFloat(getComputedStyle(el).lineHeight)*bounds.width/el.offsetWidth;
 let n,inside=false,words=[],prevY=-999;
 while(n=w.nextNode()){const excluded=n.parentElement.closest('.nref,.nmark,.sl,.hnum,.ProseMirror-widget');if(excluded&&el.contains(excluded))continue;
 for(let i=0;i<n.length;i++){if(/\\s/.test(n.data[i])){inside=false;continue}let r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);let g=r.getBoundingClientRect(),y=(g.top+g.bottom)/2;
 if(!inside){words.push({r:g.right,y});inside=true}if(!lines.length||Math.abs(prevY-y)>lh*.52){lines.push({l:g.left,r:g.right});prevY=y}else{const t=lines.at(-1);t.l=Math.min(t.l,g.left);t.r=Math.max(t.r,g.right)}}}
 return {n:lines.length,dx2:words[1]&&lines[1]?+(lines[1].r-words[1].r).toFixed(2):null,dx3:lines[2]?+(lines[2].r-lines[0].r).toFixed(2):null,center:lines.length?+((lines.at(-1).r+lines.at(-1).l-bounds.left-bounds.right)/2).toFixed(2):null}
 }))()""")
verify('N note geometry',metrics('.note-editor.smart-indent'))
key('Escape')
verify('E07 body geometry',metrics('.paper p.smart-indent'))
do("__ky.ui.setView('split');__ky.meta.layout.page.w=147;__ky.metaChanged()");settle()
verify('E04 print geometry',metrics('.pages-wrap .smart-indent'))
# Actual file export and HTML parsed back as a document, plus author queries excluded.
caret(d+1);command('query');paste('PRIVATE_VERIFY_ZZ');key('Escape')
for fmt in ['txt','html','md','docx']:
 dest=Path('work/public.'+fmt);dest.unlink(missing_ok=True);wk.download_target=str(dest)
 module("Promise.resolve(__ky.file.exportAs('"+fmt+"'))")
 if fmt=='docx':click('.dlg .pri')
 wait(.55);b=dest.read_bytes();import zipfile
 if fmt=='docx':st=zipfile.ZipFile(dest);b=st.read('word/document.xml')
 verify('S06 export '+fmt,{'size':len(b),'realComment':'מילה משמעותית'.encode() in b,'queryOmitted':b'PRIVATE_VERIFY_ZZ' not in b})
# Trigger validation with a malformed recipe and confirm unrelated commands still work.
bad=Path('work/invalid-recipe.json');bad.write_text('{"api":2,"action":"x"}');wk.open_target=str(bad)
do("__ky.ui.toolsDialog()");wait(.12);do("[...document.querySelectorAll('.dlg button')].find(b=>b.textContent.includes('טעינת תוסף')).click()");wait(.3);verify('P01 invalid',js("document.body.innerText.includes('התוסף לא נטען')"));close_box()
# Screen-wide settings at 125% browser zoom. The new CSS viewport is narrower.
fn(wk.wk,'webkit_web_view_set_zoom_level',None,ptr,C.c_double)(view,1.25);wait(.3);do("__ky.ui.settings('systems')");wait(.2)
verify('U03 125 percent',js("""(()=>{let e=document.querySelector('.dlg'),r=e.getBoundingClientRect(),f=e.querySelector('.dlg-foot').getBoundingClientRect();return {w:innerWidth,h:innerHeight,body:document.body.scrollWidth,fits:r.left>=-1&&r.right<=innerWidth+1&&f.bottom<=innerHeight+1}})()"""))
