// מקטעים וטורים כמו ב־Word: מעבר מקטע (עמוד חדש / אי־זוגי / רציף) עם טורים, רווח ושוליים, מעבר טור,
// טורים לפי סגנון, וסבב שמירה–קריאה ב־DOCX (w:sectPr, w:cols, w:type, w:br column, סימניית _ktcols לסגנון).
// usage: node v317.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud317-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1500, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(3000)
  const mk = `const {app}=await import('ky/src/ctx.js');const {makeTab,addTab}=await import('ky/src/io/fileops.js');const {newDocMeta}=await import('ky/src/doc/model.js')
    const {schema}=await import('ky/src/doc/schema.js');const N=schema.nodes,S=schema
    const long='והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
    const P=(id,t,style)=>N.paragraph.create({id,style:style||null},[S.text(t),N.note.create({id:'n'+id,sys:'s1'},S.text('ביאור '+id))])
    const meta=newDocMeta('מקטעים');meta.layout.template='regular';meta.styles.para.q3={...(meta.styles.para.body||{}),name:'שלושה טורים',cols:3}`
  const pagesInfo = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('article.adaptive-page')].map(pg => ({
        blank: pg.classList.contains('blank-page'),
        runs: [...pg.querySelectorAll('.flow-bodybox > .flow-run')].map(
          r => r.dataset.cols + ':' + [...r.querySelectorAll('.flow-piece')].map(x => x.dataset.flowId).join(',')
        ),
        cols: pg.querySelector('.flow-bodybox.flow-cols')?.style.columnCount || null,
        gap: pg.querySelector('.flow-bodybox.flow-cols')?.style.columnGap || null,
        first: pg.querySelector('.flow-piece')?.dataset.flowId || null
      }))
    )
  // 1. מקטע בעמוד אי־זוגי עם 2 טורים ורווח 6, מעבר טור, מקטע בעמוד חדש בטור אחד עם שוליים
  await p.evaluate(`(async()=>{${mk}
    const kids=[];for(let i=0;i<6;i++)kids.push(P('a'+i,long.repeat(4)))
    kids.push(N.section_break.create({id:'s1',start:'odd',cols:2,colGap:6}))
    for(let i=0;i<6;i++)kids.push(P('b'+i,long.repeat(4)))
    kids.push(N.column_break.create({id:'c1'}));for(let i=0;i<2;i++)kids.push(P('c'+i,long.repeat(3)))
    kids.push(N.section_break.create({id:'s2',start:'page',cols:1,top:40}));kids.push(P('d0',long.repeat(3)))
    addTab(makeTab(N.doc.create(null,kids),meta));app.ui.setView('pages')})()`)
  await w(4500)
  out.pages = await pagesInfo()
  // 2. מקטע רציף וסגנון עם טורים
  await p.evaluate(`(async()=>{${mk}
    const kids=[N.heading.create({id:'h',level:1},S.text('כותרת')),P('a0',long.repeat(2)),N.section_break.create({id:'s1',start:'continuous',cols:2})]
    for(let i=0;i<3;i++)kids.push(P('b'+i,long.repeat(3)))
    kids.push(N.section_break.create({id:'s2',start:'continuous',cols:1}),P('c0',long.repeat(2)))
    for(let i=0;i<2;i++)kids.push(P('q'+i,long.repeat(2),'q3'))
    kids.push(P('d0',long))
    addTab(makeTab(N.doc.create(null,kids),meta));app.ui.setView('pages')})()`)
  await w(4500)
  out.continuous = await pagesInfo()
  // 3. DOCX: שמירה וקריאה
  out.docx = await p.evaluate(`(async()=>{${mk}
    const {exportDOCX}=await import('ky/src/io/export/docx.js');const {readDocx}=await import('ky/src/io/docx.js')
    const Q=(id,t,style)=>N.paragraph.create({id,style:style||null},S.text(t))
    const kids=[Q('a','א'),N.section_break.create({id:'s1',start:'odd',cols:2,colGap:6,top:30}),Q('b','ב'),N.column_break.create({id:'c'}),Q('c','ג'),Q('q','ד','q3'),Q('d','ה'),N.section_break.create({id:'s2',start:'continuous',cols:1}),Q('e','ו')]
    const bytes=new Uint8Array(await exportDOCX(N.doc.create(null,kids),meta,{}).blob.arrayBuffer())
    const r=await readDocx(bytes.buffer)
    const back=[];r.doc.forEach(n=>back.push(n.type.name==='section_break'?'§'+[n.attrs.start,n.attrs.cols,n.attrs.colGap,n.attrs.top].join('/'):n.type.name==='column_break'?'COL':n.textContent))
    return back})()`)
  // 4. חלון המקטע: הוספה ועריכה
  out.dialog = await p.evaluate(
    `(async()=>{${mk}
    addTab(makeTab(N.doc.create(null,[Q0=N.paragraph.create({id:'x'},S.text('טקסט'))]),meta));app.ui.setView('write');await new Promise(r=>setTimeout(r,500))
    const {runCommand}=await import('ky/src/commands.js');runCommand('section_break');await new Promise(r=>setTimeout(r,400))
    const sels=[...document.querySelectorAll('.dlg select')];sels[0].value='even';sels[0].dispatchEvent(new Event('change'));sels[1].value='2';sels[1].dispatchEvent(new Event('change'))
    ;[...document.querySelectorAll('.dlg .btn')].find(x=>x.textContent==='הוספה').click();await new Promise(r=>setTimeout(r,300))
    let sb=null;app.view.state.doc.forEach(n=>{if(n.type.name==='section_break')sb=n.attrs})
    const label=document.querySelector('.ProseMirror .sectbreak')?.dataset.label
    const {applyColumns}=await import('ky/src/ui/dialogs/columns.js');applyColumns({cols:3,scope:'doc'});const c3=app.meta.layout.body.columns   /* 3.41: הכפתורים חלים על הפסקה; לכל החיבור – חלון הטורים */
    return {start:sb?.start,cols:sb?.cols,label,c3}})()`.replace('Q0=', '')
  )
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
