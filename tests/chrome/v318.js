// קישורים, סימניות, הפניות צולבות, מפתח עניינים ותוכן עניינים:
// עימוד (מספרי עמודים בהפניה, במפתח ובתוכן), עדכון טקסט ההפניה, חלונות, וסבב DOCX (hyperlink, bookmark, REF/PAGEREF/NOTEREF, XE, INDEX, TOC).
// usage: node v318.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud318-' + Date.now()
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
    const long='והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
    const meta=newDocMeta('הפניות');meta.settings.bookmarks=[{id:'bm1',target:'p2',name:'הדלקת נרות'}]
    const kids=[N.toc.create({id:'t',depth:2,dots:false,title:'התוכן'}),N.heading.create({id:'h1',level:1},S.text('פרק ראשון')),
      N.paragraph.create({id:'p1'},[S.text('ראה '),N.xref.create({to:'h2',show:'text'}),S.text(' בעמוד '),N.xref.create({to:'h2',show:'page'}),S.text(' ובביאור '),N.xref.create({to:'nA',show:'num'}),S.text(' שבת'),N.index_entry.create({term:'שבת'}),S.text(' וקישור '),S.text('לאתר',[S.marks.link.create({href:'https://example.com'})]),S.text(' ופנימי '),S.text('לנרות',[S.marks.link.create({to:'p2'})]),N.note.create({id:'nA',sys:'s1'},S.text('ביאור'))])]
    for(let i=0;i<12;i++)kids.push(N.paragraph.create({id:'f'+i},S.text(long.repeat(3))))
    kids.push(N.heading.create({id:'h2',level:1},S.text('פרק שני')),N.paragraph.create({id:'p2'},[S.text('יום טוב'),N.index_entry.create({term:'יום טוב',see:'מועד'}),S.text(' ושבת'),N.index_entry.create({term:'שבת',sub:'הדלקת נרות'})]),N.index_block.create({id:'ix',by:'page',cols:2,title:'מפתח'}))
    const D=N.doc.create(null,kids)`
  // 1. עימוד: מספרי עמודים, תוכן עניינים בלי נקודות, מפתח
  out.layout = await p.evaluate(`(async()=>{${mk}
    addTab(makeTab(D,meta));await new Promise(r=>setTimeout(r,1500))
    const caches=[];app.view.state.doc.descendants(n=>{if(n.type.name==='xref')caches.push(n.attrs.show+':'+n.attrs.cache)})
    const dirty=app.tab.dirty
    app.ui.setView('pages');await new Promise(r=>setTimeout(r,4000))
    const Q=s=>[...document.querySelectorAll('article.adaptive-page '+s)]
    return {caches,dirty,pages:Q('').length,xr:Q('.xref').map(x=>x.dataset.show+':'+x.textContent),toc:Q('.toc-row').map(r=>r.textContent),nodots:Q('.toc-dots.nodots').length,tocTitle:Q('.toc-title')[0]?.textContent,
      ix:Q('.ix-term,.ix-sub').map(r=>r.textContent),ixTitle:Q('.ix-title')[0]?.textContent,ixeVisible:Q('.ixe').filter(e=>e.getClientRects().length).length,link:Q('a.ky-link').length}})()`)
  // 2. עדכון אוטומטי: שינוי טקסט הכותרת → טקסט ההפניה מתעדכן, בלי היסטוריה
  out.update =
    await p.evaluate(`(async()=>{const {app}=await import('ky/src/ctx.js');app.ui.setView('write');await new Promise(r=>setTimeout(r,500))
    const v=app.view;let pos=null;v.state.doc.descendants((n,p)=>{if(n.attrs?.id==='h2')pos=p});v.dispatch(v.state.tr.insertText(' המעודכן',pos+1+'פרק שני'.length))
    await new Promise(r=>setTimeout(r,1200))
    let c=null;v.state.doc.descendants(n=>{if(n.type.name==='xref'&&n.attrs.show==='text')c=n.attrs.cache})
    const {undo}=await import('prosemirror-history').catch(()=>({}))
    return {cache:c}})()`)
  // 3. חלונות: קישור (Ctrl+K), הפניה, ערך במפתח, מפתח, תוכן עניינים
  out.dialogs = await p.evaluate(`(async()=>{${mk}
    addTab(makeTab(N.doc.create(null,[N.heading.create({id:'hh',level:1},S.text('כותרת')),N.paragraph.create({id:'x'},S.text('טקסט לבדיקה'))]),meta));app.ui.setView('write');await new Promise(r=>setTimeout(r,500))
    const {runCommand}=await import('ky/src/commands.js');const {TextSelection}=await import('prosemirror-state')
    const v=app.view;let px=null;v.state.doc.descendants((n,p)=>{if(n.attrs?.id==='x')px=p})
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,px+1,px+5)));v.focus()
    const T=ms=>new Promise(r=>setTimeout(r,ms)),btn=t=>[...document.querySelectorAll('.dlg .btn')].find(x=>x.textContent===t)
    runCommand('link');await T(400)
    const inp=[...document.querySelectorAll('.dlg input[type=text]')];inp[1].value='example.org';inp[1].dispatchEvent(new Event('change'));btn('הוספה').click();await T(200)
    let link=null;app.view.state.doc.descendants(n=>{const m=n.marks?.find(k=>k.type.name==='link');if(m)link={t:n.text,href:m.attrs.href}})
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,px+8)));runCommand('xref');await T(400)
    document.querySelector('.dlg .ref-row').click();btn('הוספה').click();await T(200)
    let xr=null;app.view.state.doc.descendants(n=>{if(n.type.name==='xref')xr=n.attrs})
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,px+1,px+5)));runCommand('index_mark');await T(400)
    const term=document.querySelector('.dlg input[type=text]').value;btn('סימון').click();await T(200);btn('סגירה').click()
    let ie=null;app.view.state.doc.descendants(n=>{if(n.type.name==='index_entry')ie=n.attrs.term})
    runCommand('index_insert');await T(400);btn('הוספה').click();await T(200)
    runCommand('toc_options');await T(400);const pg=document.querySelector('.dlg option[value=off]').parentElement;pg.value='off';pg.dispatchEvent(new Event('change'));btn('הוספה').click();await T(200)
    const types=[];app.view.state.doc.forEach(n=>types.push(n.type.name))
    let toc=null;app.view.state.doc.forEach(n=>{if(n.type.name==='toc')toc=n.attrs.pages})
    return {link,xr,term,ie,types,tocPages:toc}})()`)
  // 4. DOCX: שמירה, בדיקת XML, וקריאה חזרה
  out.docx = await p.evaluate(`(async()=>{${mk}
    const {exportDOCX}=await import('ky/src/io/export/docx.js');const {readDocx}=await import('ky/src/io/docx.js')
    const D2=N.doc.create(null,D.content.content.map(n=>n))
    let d=D2;const tr0=[];d.descendants((n,pos)=>{if(n.type.name==='xref'&&n.attrs.show!=='page')tr0.push(pos)})
    const blob=exportDOCX(D2,meta,{modes:{s1:'footnote'}}).blob;window.__docx=bytes0=>0;window.__bytes=new Uint8Array(await blob.arrayBuffer()),bytes=new Uint8Array(await blob.arrayBuffer())
    // unzip document.xml
    const {unzipSync}=await import('fflate').catch(()=>({}))
    const r=await readDocx(bytes.buffer)
    const back=[];const ids=new Map();r.doc.descendants(n=>{if(n.attrs?.id)ids.set(n.attrs.id,n.type.name==='note'?'note:'+n.textContent:n.textContent.slice(0,12))})
    r.doc.descendants(n=>{
      if(n.type.name==='xref')back.push('X:'+n.attrs.show+'>'+ids.get(n.attrs.to))
      if(n.type.name==='index_entry')back.push('I:'+n.attrs.term+'|'+(n.attrs.sub||'')+'|'+(n.attrs.see||''))
      if(n.type.name==='toc')back.push('T:'+[n.attrs.depth,n.attrs.title,n.attrs.pages,n.attrs.dots].join('/'))
      if(n.type.name==='index_block')back.push('IX:'+[n.attrs.title,n.attrs.by,n.attrs.cols].join('/'))
      const m=n.marks?.find(k=>k.type.name==='link');if(m)back.push('L:'+n.text+'>'+(m.attrs.href||ids.get(m.attrs.to)))
      return true})
    return {back,bookmarks:(r.bookmarks||[]).map(b=>b.name+'>'+ids.get(b.target)),counts:{links:r.counts.links,xrefs:r.counts.xrefs,index:r.counts.index},warn:r.warnings.filter(x=>/קישור/.test(x))}})()`)
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
