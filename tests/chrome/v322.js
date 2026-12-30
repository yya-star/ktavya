// קישור בהערת שוליים (footnotes.xml.rels), STYLEREF 1, titlePg רק במקטע לא רציף,
// טאב בפסקה מימין לשמאל, rPr בלי כפולים ובסדר, הפניה לטקסט ביאור, הערת מגיה בביטול אחד, ניקוי עיצוב/מברשת, עמוד ראשון אחרי עמוד ריק, תבניות.
// usage: node v322.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud322-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1500, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(3000)
  const pre = `const {app}=await import('ky/src/ctx.js');const {makeTab,addTab}=await import('ky/src/io/fileops.js');const {newDocMeta}=await import('ky/src/doc/model.js')
    const {schema}=await import('ky/src/doc/schema.js');const N=schema.nodes,S=schema;const sleep=ms=>new Promise(r=>setTimeout(r,ms))
    const {exportDOCX}=await import('ky/src/io/export/docx.js');const {readDocx}=await import('ky/src/io/docx.js')
    const {zipParts}=await import('ky/src/io/docx/parts.js');const parts=async bl=>{const rd=zipParts(await bl.arrayBuffer()),o={},ser=new XMLSerializer();for(const k of rd.names())if(/\\.(xml|rels)$/.test(k)){const e=await rd(k);o[k]=e?ser.serializeToString(e):''}return o}`
  out.docx = await p.evaluate(`(async()=>{${pre}
    const meta=newDocMeta('ב');Object.assign(meta.layout.page,{header:true,hdrOdd:'{פרק}',hdrFirst:true})
    const L=S.marks.link.create({href:'https://example.com/a'}),B=S.marks.bold.create()
    const D=N.doc.create(null,[N.heading.create({id:'h1',level:1},S.text('פרק')),
      N.paragraph.create({id:'p1'},[S.text('גוף '),S.text('מודגש',[B]),N.note.create({id:'n1',sys:'s1'},[S.text('ראו '),S.text('כאן',[L])]),S.text(' סוף')]),
      N.section_break.create({id:'sb',start:'continuous',cols:2}),N.paragraph.create({id:'p2'},S.text('טורים')),
      N.paragraph.create({id:'p3'},[S.text('הפניה: '),N.xref.create({to:'n1',show:'text',cache:'ראו כאן'})])])
    const bl=exportDOCX(D,meta,{modes:{s1:'footnote'}}).blob,x=await parts(bl)
    const doc=x['word/document.xml'],sects=doc.match(/<w:sectPr>.*?<\\/w:sectPr>/g)||[]
    const r=await readDocx(await bl.arrayBuffer());const links=[];r.doc.descendants(n=>{if(n.isText)for(const m of n.marks)if(m.type.name==='link')links.push(n.text+'→'+m.attrs.href)})
    const heading=doc.match(/<w:p><w:pPr><w:pStyle w:val="Heading1"\\/>.*?<\\/w:p>/)?.[0]||''
    return {fnRels:/rIdLink1/.test(x['word/_rels/footnotes.xml.rels']||''),docRelsNoLink:!/hyperlink/.test(x['word/_rels/document.xml.rels']),links,
      styleref:/STYLEREF 1 /.test(x['word/header1.xml']||''),sects:sects.map(s=>(/continuous/.test(s)?'cont':'page')+(/titlePg/.test(s)?'+title':'')),
      dupB:/<w:b\\/><w:bCs\\/><w:b\\/>/.test(doc+x['word/footnotes.xml']),rtlLast:!/<w:rPr><w:rtl\\/><w:[a-z]/.test(doc),noteTextXref:!/NOTEREF/.test(doc)&&doc.includes('ראו כאן')}})()`)
  out.rtlTab = await p.evaluate(`(async()=>{const {readFrame}=await import('ky/src/io/docx/frame.js')
    const X='<w:pPr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:tabs><w:tab w:val="left" w:leader="dot" w:pos="8000"/></w:tabs></w:pPr>'
    const el=new DOMParser().parseFromString(X,'application/xml').documentElement
    return [readFrame(el,true).tabs,readFrame(el,false).tabs]})()`)
  out.editing = await p.evaluate(`(async()=>{${pre}
    const {TextSelection}=await import('prosemirror-state');const {runCommand}=await import('ky/src/commands.js');const {undo}=await import('prosemirror-history')
    const meta=newDocMeta('ע');meta.settings.comments=[{id:'c1',author:'',text:'הערה',done:false}]
    const D=N.doc.create(null,[N.paragraph.create({id:'p1',border:'box',shade:'#eeeeee'},[S.text('קישור',[S.marks.link.create({href:'https://x.y'}),S.marks.bold.create()]),S.text(' ו'),S.text('הערה',[S.marks.comment.create({id:'c1'}),S.marks.italic.create()])])])
    addTab(makeTab(D,meta));app.ui.setView('write');await sleep(400)
    const v=app.view;v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,1,v.state.doc.content.size-1)))
    runCommand('clear_format');await sleep(100)
    const marks=[];app.view.state.doc.descendants(n=>{if(n.isText)for(const m of n.marks)marks.push(m.type.name)})
    const pa=app.view.state.doc.firstChild.attrs
    const res={keptMarks:[...new Set(marks)].sort(),frameCleared:!pa.border&&!pa.shade}
    // הערה חדשה וביטול אחד
    const {addComment}=await import('ky/src/ui/dialogs/comments.js')
    app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc,1,3)))
    addComment();await sleep(200);const dlg=document.querySelector('.dlg');dlg.querySelector('textarea').value='חדשה'
    ;[...dlg.querySelectorAll('.btn')].find(x=>x.textContent==='הוספה').click();await sleep(200)
    const n1=app.meta.settings.comments.length;undo(app.view.state,app.view.dispatch);await sleep(100)
    let left=0;app.view.state.doc.descendants(n=>{if(n.isText)for(const m of n.marks)if(m.type.name==='comment'&&m.attrs.id!=='c1')left++})
    res.comment={afterAdd:n1,afterOneUndo:app.meta.settings.comments.length,marksLeft:left}
    return res})()`)
  out.sectFirst = await p.evaluate(`(async()=>{${pre}
    const meta=newDocMeta('ס');Object.assign(meta.layout.page,{header:true,hdrOdd:'{פרק}',hdrEven:'{שם}',hdrDiffOddEven:true,hdrFirst:true})
    const long='והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
    const kids=[N.heading.create({id:'h1',level:1},S.text('פרק א')),N.paragraph.create({id:'a'},S.text(long))]
    kids.push(N.section_break.create({id:'sb',start:'odd'}),N.heading.create({id:'h2',level:1},S.text('פרק ב')),N.paragraph.create({id:'b'},S.text(long)))
    addTab(makeTab(N.doc.create(null,kids),meta));app.ui.setView('pages');await sleep(4500)
    return [...document.querySelectorAll('article.adaptive-page')].map(pg=>(pg.classList.contains('blank-page')?'blank':'page')+(pg.dataset.sectFirst?'+first':''))})()`)
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
