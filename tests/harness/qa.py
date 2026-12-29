from wk import *
from collections import Counter
LOG={}
def log(k,v):LOG[k]=v;print(k,str(v)[:400],flush=True);Path('work/results.json').write_text(json.dumps(LOG,ensure_ascii=False,indent=1))
def ribbon(name):
 do("const b=Array.from(document.querySelectorAll('.rtab')).find(b=>b.textContent==="+json.dumps(name)+");if(!b.classList.contains('active')||document.querySelector('.ribbon').classList.contains('collapsed'))b.click()");wait(.07)
def example(name):
 ribbon('קובץ');click('[data-cmd="sample"]')
 until('!!document.querySelector(".example-card")')
 click('.example-card:nth-child('+str(name)+')')
 until('!document.querySelector(".dlg-back")')
def settle():
 until('!__ky.pv.state.running');wait(.9);until('!__ky.pv.state.running')
def module(expr):
 do("window.result=undefined;("+expr+").then(x=>window.result=x??true).catch(e=>window.result={ERROR:String(e)})")
 return until('window.result',30)
def coords():
 return js(r"""(()=>[...document.querySelectorAll('.paper .smart-indent')].map(p=>{
 const walk=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,lines=[],second=null,count=0,last=-1;
 while(n=walk.nextNode()){if(n.parentElement.closest('.nref,.hnum,.ProseMirror-widget'))continue;
 for(const m of n.data.matchAll(/\S+/g)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+1);const b=r.getBoundingClientRect();if(!count++)last=b.top;else if(count===2)second=b.right;
 if(!lines.length||Math.abs(last-b.top)>8){lines.push(b.right);last=b.top}}}
 return {dx2:lines.length>1?Math.round((lines[1]-second)*100)/100:null,dx3:lines.length>2?Math.round((lines[2]-lines[0])*100)/100:null,lines:lines.length,width:p.clientWidth,indent:p.style.getPropertyValue('--ky-indent')}
 }))()""")
def fixture(filename):
 data=module("import('ky/src/io/storage.js').then(m=>m.serializeTab(__ky.tab,__ky.view.state))")
 Path('project/examples/'+filename+'.ktav').write_text(json.dumps(data,ensure_ascii=False,indent=1))
def audit():
 return js("""(()=>{const root=document.querySelector('.pages-wrap'),d=__ky.view.state.doc,source=new Map(),comp=new Map(),segments={};
 d.descendants(n=>{if(n.attrs.id && (n.isTextblock||n.type.name==='note')){let s='';n.forEach(c=>{if(c.isText)s+=c.text});source.set(n.attrs.id,s)}return true})
 for(const p of root.querySelectorAll('.flow-piece')){const c=p.cloneNode(true);c.querySelectorAll('.nmark,.sl,.hnum').forEach(x=>x.remove());const k=p.dataset.flowId;comp.set(k,(comp.get(k)||'')+c.textContent);(segments[k]??=[]).push([+p.dataset.from,+p.dataset.to])}
 let wrong=[];for(const [k,s] of source)if(comp.get(k)!==s)wrong.push(k);
 const over=[];for(const page of root.querySelectorAll('.page')){const frame=page.querySelector('.flow-frame').getBoundingClientRect();for(const p of page.querySelectorAll('.flow-piece'))if(p.getBoundingClientRect().bottom>frame.bottom+1)over.push(p.dataset.flowId)}
 const crowns=Array.from(root.querySelectorAll('.flow-crown .flow-note')).map(x=>+(x.getBoundingClientRect().height/parseFloat(getComputedStyle(x).lineHeight)/__ky.pv.state.zoom).toFixed(2));
 return {pages:root.querySelectorAll('.page').length,wide:[...root.querySelectorAll('.flow-wide .flow-piece')].map(x=>[x.clientWidth,+x.dataset.from]),pairs:[...root.querySelectorAll('.flow-pair .flow-piece')].map(x=>x.clientWidth),crowns,checked:source.size,wrong,overflow:over,error:root.querySelector('.layout-error')?.textContent}
 })()""")
if __name__=='__main__':
 open_page(sys.argv[1]);focus_window();log('boot',js('({ready:__ky.ready,protocol:location.protocol})'))
 ribbon('קובץ');click('[data-cmd="new"]');until('!!document.querySelector(".dlg input")');paste('מחברת הקבלה');key('Return');wait(.2)
 click('.paper .ProseMirror p');paste('שָׁלוֹם ABC 123 – בדיקה');wait(.2);log('typed',js('__ky.view.state.doc.textContent'))
 key('Left');key('Control_L','1');wait(.3);log('opened',js('({inner:!!__ky.activeInner,focus:document.activeElement.className,gap:!!document.querySelector(".writing-gap")})'))
 paste('טקסט ביאור');key('Control_L','2');wait(.2);paste('מקונן');key('Escape');wait(.15);key('Control_L','1');wait(.2);log('nested',js('__ky.view.state.doc.toJSON()'))
 key('Control_L','z');key('Control_L','y');wait(1.5);before=js('JSON.stringify(__ky.view.state.doc.toJSON())');open_page(sys.argv[1]);log('draft',js('JSON.stringify(__ky.view.state.doc.toJSON())')==before)
 for i,keyname in enumerate(['writing','mb-right','mb-left','mb-fixed','gemara','sa','columns','parallel','large'],1):
  start=time.monotonic();example(i)
  if i==1:wait(.35);log('indent',coords());do("__ky.ui.setView('split')")
  settle();log(keyname,{**audit(),'seconds':round(time.monotonic()-start,2)})
  fixture(keyname)
  if i in [2,3,4,5,6]:
   do("__ky.ui.setView('pages');__ky.pv.setZoom(.62)");settle()
   screenshot('work/'+keyname+'.png')
   do("window.print=()=>{window.readyToPrint=true};window.readyToPrint=false;__ky.ui.print()");until('window.readyToPrint')
   log('pdf-'+keyname,print_pdf('project/evidence/'+keyname+'.pdf'))
  sys.stdout.flush()
