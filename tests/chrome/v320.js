// הערות מגיה (הוספה, רשימה, "טופל", מחיקה, סבב DOCX עם comments.xml) ושמירה כתבנית ("התבניות שלי", .dotx).
// usage: node v320.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud320-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1500, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(3000)
  const mk = `const {app}=await import('ky/src/ctx.js');const {makeTab,addTab}=await import('ky/src/io/fileops.js');const {newDocMeta}=await import('ky/src/doc/model.js')
    const {schema}=await import('ky/src/doc/schema.js');const N=schema.nodes,S=schema
    const {TextSelection}=await import('prosemirror-state');const {runCommand}=await import('ky/src/commands.js')
    const sleep=ms=>new Promise(r=>setTimeout(r,ms))
    const D=N.doc.create(null,[N.heading.create({id:'h1',level:1},S.text('פרק ראשון')),N.paragraph.create({id:'p1'},[S.text('אמר רבא הלכה כרבי יוחנן, '),N.note.create({id:'n1',sys:'s1'},S.text('ביאור על הדברים כאן')),S.text(' ושאר הדברים.')])])`
  out.ui = await p.evaluate(`(async()=>{${mk}
    addTab(makeTab(D,newDocMeta('הערות')));app.ui.setView('write');await sleep(500)
    const v=app.view;let a=-1;v.state.doc.descendants((n,pos)=>{if(n.isText&&a<0&&n.text.includes('רבא'))a=pos+n.text.indexOf('רבא')});
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,a,a+3)))
    runCommand('comment_add');await sleep(300)
    const dlg=document.querySelector('.dlg');dlg.querySelector('textarea').value='לבדוק את המקור';dlg.querySelector('input[type=text]').value='המגיה'
    ;[...dlg.querySelectorAll('.btn')].find(x=>x.textContent==='הוספה').click();await sleep(200)
    const list=app.meta.settings.comments,hl=document.querySelectorAll('.ProseMirror .ky-cmt').length
    runCommand('comment_list');await sleep(300)
    const rows=document.querySelectorAll('.cmt-row').length
    document.querySelector('.cmt-row input[type=checkbox]').click();await sleep(100)
    const doneShown=document.querySelectorAll('.cmt-row').length
    // 3.25: הרשימה בחלונית הצד – אין חלון לסגור
    // undo של "טופל"
    const {undo}=await import('prosemirror-history');undo(app.view.state,app.view.dispatch);await sleep(100)
    const afterUndo=app.meta.settings.comments[0].done
    return {n:list.length,author:list[0].author,text:list[0].text,hl,rows,doneHidden:doneShown===0,afterUndo}})()`)
  out.docx = await p.evaluate(`(async()=>{${mk}
    const meta=newDocMeta('ה');meta.settings.comments=[{id:'c1',author:'משה כהן',date:'2026-12-09T20:00:00.000Z',text:'שורה א\\nשורה ב',done:true},{id:'c2',author:'',date:'',text:'בביאור',done:false},{id:'c3',author:'x',text:'יתומה',done:false}]
    const C=S.marks.comment
    const D2=N.doc.create(null,[N.paragraph.create({id:'p1'},[S.text('לפני '),S.text('מוערך',[C.create({id:'c1'})]),S.text(' אחרי '),N.note.create({id:'n1',sys:'s1'},[S.text('בתוך '),S.text('ביאור',[C.create({id:'c2'})])])])])
    const {exportDOCX}=await import('ky/src/io/export/docx.js');const {readDocx}=await import('ky/src/io/docx.js');const {metaFromDocx}=await import('ky/src/io/fileops.js')
    const bl=exportDOCX(D2,meta,{modes:{s1:'footnote'}}).blob
    const r=await readDocx(await bl.arrayBuffer());const m2=metaFromDocx('x',r,false)
    const marks=[];r.doc.descendants(n=>{if(n.isText)for(const mk of n.marks)if(mk.type.name==='comment')marks.push(n.text+':'+mk.attrs.id)})
    const t=exportDOCX(D2,meta,{template:true}).blob
    return {comments:m2.settings.comments.map(c=>[c.id,c.author,c.text,c.done]),marks,type:t.type,blobType:bl.type}})()`)
  out.templates = await p.evaluate(`(async()=>{${mk}
    const meta=newDocMeta('תבנית שלי');meta.styles.para.body&&(meta.styles.para.body.size=17);meta.layout.page.hdrOdd='{שם}'
    addTab(makeTab(D,meta));app.ui.setView('write');await sleep(400)
    runCommand('template_save');await sleep(300)
    const dlg=document.querySelector('.dlg');dlg.querySelector('input[type=text]').value='ספר שלי';dlg.querySelector('input[type=checkbox]').click()
    ;[...dlg.querySelectorAll('.btn')].find(x=>x.textContent==='שמירה').click();await sleep(200)
    const {userTemplates}=await import('ky/src/io/fileops/templates.js');const T=userTemplates()
    app.ui.newDoc();await sleep(300)
    const card=[...document.querySelectorAll('.newdoc-card.tpl-mine')].find(c=>c.textContent.includes('ספר שלי'))
    const sub=!!document.querySelector('.newdoc-sub');card.click();await sleep(500)
    const res={saved:T.length,hasDoc:!!T[0]?.doc,sub,title:app.meta.title,hdr:app.meta.layout.page.hdrOdd,text:app.view.state.doc.textContent.slice(0,9),tabs:app.tabs.length}
    app.ui.newDoc();await sleep(300)
    document.querySelector('.newdoc-card.tpl-mine .tpl-x').click();await sleep(200)
    ;[...document.querySelectorAll('.dlg .btn')].find(x=>x.textContent==='מחיקה').click();await sleep(200)
    res.afterDelete=userTemplates().length;res.inPrefs=(app.prefs.userTemplates||[]).length;res.cardsLeft=document.querySelectorAll('.newdoc-card.tpl-mine').length
    return res})()`)
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
