from qa import *
import wk
from pathlib import Path
def state():return js("({doc:__ky.view.state.doc.toJSON(),meta:__ky.meta})")
def caret(pos):
 do("const v=__ky.view;v.dispatch(v.state.tr.setSelection(window.KYDependencies.TextSelection.create(v.state.doc,"+str(pos)+")));v.focus()")
def note_count():return js("__ky.labels.size")
def command(id):return module("import('ky/src/commands.js').then(m=>m.runCommand("+json.dumps(id)+"))")
def close_box():do("document.querySelector('.dlg-x')?.click()");wait(.12)
def test():
 global LOG
 open_page(sys.argv[1]);focus_window();example(1);wait(.25)
 d=js('__ky.view.state.doc.firstChild.nodeSize')+1;caret(d+2)
 start=js('__ky.view.state.selection.from');count=note_count()
 key('Control_L','1');wait(.2);paste('ביאור חדש');wait(.15)
 do("window.tmpNote=__ky.activeInner.node.attrs.id")
 log('N01open',js('({mark:__ky.activeInner.getPos(),id:tmpNote,gap:!!document.querySelector(".writing-gap"),source:__ky.view.state.doc.child(1).textBetween(0,4)})'))
 key('Control_L','1');log('N01return',js('__ky.view.state.selection.from')==start)
 key('Control_L','1');wait(.1);log('N02reuse',js('__ky.activeInner?.node.attrs.id===tmpNote') and note_count()==count+1)
 key('Escape');sel='.paper [data-nid="'+js('tmpNote')+'"]';click(sel);wait(.12);a=js('!!__ky.activeInner');click(sel);wait(.12);log('N02mouse',a and not js('!!__ky.activeInner'))
 # Range geometry: under-line editor embedded in a long text block.
 caret(d+180);key('Control_L','1');wait(.18)
 geo=js("""(()=>{const n=__ky.activeInner,b=n.box.getBoundingClientRect(),m=n.dom.getBoundingClientRect(),p=n.dom.closest('p').getBoundingClientRect();return {gap:b.top-m.bottom,remaining:p.bottom-b.bottom,note:!!n.innerView}})()""");log('N06',geo);key('Escape')
 # Remove a note via a model selection originated in the active editor and real Delete.
 caret(d+2);key('Control_L','1');wait(.1);do("window.removeAt=__ky.activeInner.getPos();window.removeSize=__ky.activeInner.node.nodeSize");key('Escape')
 do("const v=__ky.view;v.dispatch(v.state.tr.setSelection(KYDependencies.TextSelection.create(v.state.doc,removeAt,removeAt+removeSize)));v.focus()")
 key('Delete');wait(.15);log('N11orphan',js('__ky.tab._keys.orphanKey.getState(__ky.view.state).bin.some(x=>x.id===tmpNote)'))
 key('Control_L','z');wait(.1);log('N11undo',js('__ky.labels.has(tmpNote)'))
 # Commands for regular rich-text formatting preserve the rest of the paragraph.
 caret(d);do("const v=__ky.view;v.dispatch(v.state.tr.setSelection(KYDependencies.TextSelection.create(v.state.doc,"+str(d)+","+str(d+3)+")));v.focus()");key('Control_L','b')
 log('E03',js("__ky.view.state.doc.child(1).firstChild.toJSON()"))
 # Save to disk through real download, reopen in a second tab, compare rich DOM model.
 wk.download_target='work/user-file.ktav';p=Path(wk.download_target);p.unlink(missing_ok=True)
 ribbon('קובץ');click('[data-cmd="save_as"]');wait(.65)
 assert p.exists(),'no download'
 saved=json.loads(p.read_text());log('S01disk',{'bytes':p.stat().st_size,'format':saved['format'],'notes':note_count()})
 wk.open_target=wk.download_target;click('[data-cmd="open"]');wait(.6)
 log('S01open',state()=={'doc':saved['doc'],'meta':saved['meta']})
 # An invalid file goes through the same dialog without changing the current tab.
 old=state();bad=Path('work/invalid.ktav');bad.write_text('{"format":');wk.open_target=str(bad)
 click('[data-cmd="open"]');wait(.2);log('S03',js('document.querySelector(".dlg h2")?.textContent') and state()==old);close_box()
 # Backup and restore, including named snapshots.
 click('[data-cmd="snapshot"]');wait(.1);key('Return');wait(.2)
 wk.download_target='work/test.kybackup';backup=Path(wk.download_target);backup.unlink(missing_ok=True)
 click('[data-cmd="backup"]');wait(.7);assert backup.exists()
 arc=json.loads(backup.read_text());n=js('__ky.tabs.length')
 wk.open_target=str(backup);click('[data-cmd="restore"]');wait(.2);click('.dlg .pri');wait(.8)
 log('S04',{'books':len(arc['books']),'opened':js('__ky.tabs.length')-n,'versions':sum(len(b['versions']) for b in arc['books']),'sameDoc':js('JSON.stringify(__ky.view.state.doc.toJSON())')==json.dumps(old['doc'],ensure_ascii=False,separators=(',',':'))})
 # Repeated settings and pane visibility at small viewport.
 ribbon('תצוגה');key('F6');wait(.2);module("Promise.resolve(__ky.ui.settings('systems'))");wait(.2)
 log('U03',js("""(()=>{let el=document.querySelector('.dlg'),r=el.getBoundingClientRect(),f=el.querySelector('.dlg-foot').getBoundingClientRect();return {width:innerWidth,height:innerHeight,dialogFits:r.left>=0&&r.right<=innerWidth&&f.bottom<=innerHeight&&r.top>=0,bodyWidth:document.body.scrollWidth,innerOverflow:el.querySelector('.dlg-body').scrollWidth-el.querySelector('.dlg-body').clientWidth}})()"""))
if __name__=='__main__':test()
