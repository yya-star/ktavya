// כותרת עליונה זוגי/אי־זוגי/עמוד ראשון, גבול ורקע לפסקה, הזחה מהסוף, תחנות טאב עם מוליך; סבב DOCX (pBdr, shd, tabs, ind end, titlePg, evenAndOddHeaders, STYLEREF).
// usage: node v319.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud319-' + Date.now()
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
    const meta=newDocMeta('כותרות');Object.assign(meta.layout.page,{header:true,hdrOdd:'{פרק}',hdrEven:'{שם} – חלק א',hdrDiffOddEven:true,hdrFirst:true})
    const kids=[N.heading.create({id:'h1',level:1},S.text('פרק ראשון')),N.paragraph.create({id:'fr',border:'box',shade:'#eeeeee',indentEnd:3},S.text('פסקה במסגרת עם רקע')),
      N.paragraph.create({id:'tb',tabs:'20:start:none;120:end:dot'},S.text('הלכות שבת\\tסימן א'))]
    for(let i=0;i<30;i++)kids.push(N.paragraph.create({id:'f'+i},S.text(long.repeat(3))))
    const D=N.doc.create(null,kids)`
  out.layout = await p.evaluate(`(async()=>{${mk}
    addTab(makeTab(D,meta));await new Promise(r=>setTimeout(r,800))
    const ed=document.querySelector('.ProseMirror [data-bid="tb"]'),edLast=ed?.querySelector('.tabch.last')
    app.ui.setView('pages');await new Promise(r=>setTimeout(r,4500))
    const pgs=[...document.querySelectorAll('article.adaptive-page')]
    const heads=pgs.slice(0,4).map(pg=>{const h=pg.querySelector('.phead');return (h&&h.style.visibility!=='hidden'?h.textContent:'∅')+'|'+(pg.querySelector('.pnum')?.style.visibility==='hidden'?'nonum':'num')})
    const fr=document.querySelector('article.adaptive-page [data-bid="fr"]'),cs=fr&&getComputedStyle(fr)
    const tb=document.querySelector('article.adaptive-page [data-bid="tb"]'),last=tb?.querySelector('.tabch.last')
    const r1=tb&&tb.getBoundingClientRect(),lr=last&&last.getBoundingClientRect()
    return {pages:pgs.length,heads,frame:cs&&[cs.borderTopStyle,cs.backgroundColor,cs.marginInlineEnd!=='0px'],tab:{flex:tb&&getComputedStyle(tb).display,leaderWide:lr?Math.round(lr.width/r1.width*10)/10>0.3:false,dotted:last&&getComputedStyle(last).borderBottomStyle},editorTab:!!edLast}})()`)
  out.docx = await p.evaluate(`(async()=>{${mk}
    const {exportDOCX}=await import('ky/src/io/export/docx.js');const {readDocx}=await import('ky/src/io/docx.js')
    const bl=exportDOCX(D,meta,{}).blob,bytes=new Uint8Array(await bl.arrayBuffer())
    // החלקים בקובץ
    const names=[];const dv=new DataView(bytes.buffer);let txt=new TextDecoder().decode(bytes)
    const has=s=>txt.includes(s)
    const r=await readDocx(bytes.buffer);const by={};r.doc.descendants(n=>{if(n.isTextblock)by[n.textContent.slice(0,6)]=n.attrs})
    const fr=by['פסקה ב'],tb=by['הלכות ']
    return {roundtrip:{border:fr?.border,shade:fr?.shade,indentEnd:fr?.indentEnd,tabs:tb?.tabs},kt:r.ktMeta?.layout?.page?.hdrDiffOddEven}})()`)
  // XML בתוך הקובץ – בפייתון/נוד: מחלצים כאן
  out.headersDialog = await p.evaluate(`(async()=>{${mk}
    addTab(makeTab(D,newDocMeta('ד')));app.ui.setView('write');await new Promise(r=>setTimeout(r,400))
    const {runCommand}=await import('ky/src/commands.js');runCommand('header_footer');await new Promise(r=>setTimeout(r,400))
    const cb=[...document.querySelectorAll('.dlg input[type=checkbox]')];cb[0].click();cb[1].click()
    ;[...document.querySelectorAll('.dlg .btn')].find(x=>x.textContent==='החלה').click()
    const P=app.meta.layout.page;return [P.hdrDiffOddEven,P.hdrFirst,P.hdrOdd]})()`)
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
