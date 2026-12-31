// טורים בפריסת הדפסה (מאוזנים, כותרות ברוחב מלא), חלון "טורים", שמירה ל־Word כמבנה אמיתי,
// שוליים מראה, הערות סיום בסוף המקטע/הספר, מספרי עמודים בתוכן העניינים ובהפניות.
// כל עמוד בגובה הדף, וכל שורה בגיליון ההדפסה במקום שלה בדף הכתיבה (גם בטורים).
// usage: node v328.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
const SETUP = `
  const {app}=await import('ky/src/ctx.js');const w=ms=>new Promise(r=>setTimeout(r,ms))
  const {makeTab,addTab}=await import('ky/src/io/fileops.js');const {newDocMeta}=await import('ky/src/doc/model.js')
  const PL=await import('ky/src/ui/pages/printlayout.js')
  const {schema:S}=await import('ky/src/doc/schema.js');const {newId}=await import('ky/src/util.js')
  const p=t=>S.nodes.paragraph.create({id:newId()},S.text(t))
  const h=(t,l=1,id=newId())=>S.nodes.heading.create({id,level:l},S.text(t))
  const long='והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
  const heights=()=>{const pw=app.pageWrite,g=pw.geom(),r=pw.ratio();let top=pw.paper.getBoundingClientRect().top
    return pw.pages.every(pg=>{const e=pw.pageEls.get(pg.uid);const hh=(e.foot.getBoundingClientRect().bottom-top)/r;top=e.gap.getBoundingClientRect().bottom;return Math.abs(hh-g.H)<=2.5})}
  const open=async(kids,meta)=>{delete meta.settings.plPaginate;addTab(makeTab(S.nodes.doc.create(null,kids),meta));app.ui.setView('write');await w(3000)}
`
// שורות הטקסט בדפי הכתיבה (יחסית לראש כל עמוד) – נשמרות ב־window.__src לפני ההדפסה
const GRAB = `
  var pw=app.pageWrite
  const lines=(root,ox,oy)=>{const res=[],tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while((n=tw.nextNode())){const el=n.parentElement;if(el.closest('.pw-w,.pw-margin')||!el.closest('p,h1,h2,h3,li'))continue;const g=document.createRange();g.selectNodeContents(n);for(const x of g.getClientRects()){if(x.width<=6||x.height<=0)continue;res.push({y:x.top-oy,x:x.right-ox,w:x.width})}};return res}
  window.__src=[];var top=pw.paper.getBoundingClientRect().top
  for(const [k,pg] of pw.pages.entries()){const e=pw.pageEls.get(pg.uid),bottom=e.foot.getBoundingClientRect().bottom,sheet=document.querySelectorAll('.pw-sheet')[k],left=(sheet||pw.paper).getBoundingClientRect().left   // שולי מראה: יחסית לגיליון של העמוד
    for(const l of lines(app.view.dom,left,top))if(l.y>=0&&l.y<bottom-top)window.__src.push({k,...l})
    top=e.gap.getBoundingClientRect().bottom}
  const {printCurrent}=await import('ky/src/ui/pages/printmode.js');window.__printed=0;const pr=printCurrent();await w(400);[...document.querySelectorAll('.dlg-foot button')].find(b=>b.textContent==='המשך בלי יישור')?.click();await pr;await w(300)
  o.printed=window.__printed===1&&document.querySelectorAll('#print-root .standard-sheet').length===pw.pages.length
`
async function compare(p) {
  await p.emulateMediaType('print')
  await w(300)
  const r = await p.evaluate(() => {
    const P = []
    ;[...document.querySelectorAll('#print-root .standard-sheet')].forEach((sh, k) => {
      const r = sh.getBoundingClientRect()
      const tw = document.createTreeWalker(sh, NodeFilter.SHOW_TEXT)
      let n
      while ((n = tw.nextNode())) {
        const el = n.parentElement
        if (el.closest('.pw-print-area,.pw-margin,.pw-w') || !el.closest('p,h1,h2,h3,li')) continue
        const g = document.createRange()
        g.selectNodeContents(n)
        for (const x of g.getClientRects()) {
          if (x.width <= 6 || x.height <= 0) continue
          P.push({ k, y: x.top - r.top, x: x.right - r.left, w: x.width })
        }
      }
    })
    let worst = 0,
      missing = 0,
      ws = null
    for (const s of window.__src) {
      const c = P.filter(q => q.k === s.k && Math.abs(q.w - s.w) <= 2)
      if (!c.length) {
        missing++
        continue
      }
      const d = Math.min(...c.map(q => Math.max(Math.abs(q.y - s.y), Math.abs(q.x - s.x))))
      if (d > worst) {
        worst = d
        ws = s
      }
    }
    return { lines: window.__src.length, missing, worst, ws: JSON.stringify(ws) }
  })
  await p.emulateMediaType('screen')
  await w(300)
  return r
}
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud328-' + Date.now()
  })
  const errs = [],
    out = {},
    dbg = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.evaluateOnNewDocument(() => {
    window.print = () => {
      window.__printed = (window.__printed || 0) + 1
    }
    // דפי הכתיבה עם יישור הטורים, ושמירה כ־‎.ktav – כמו בשאר הבדיקות (run-all.js)
    const k = 'ktav-studio-prefs',
      o = JSON.parse(localStorage.getItem(k) || '{}')
    localStorage.setItem(k, JSON.stringify({ writeView: 'full', saveFormat: 'ktav', ...o }))
  })
  await p.goto('file://' + process.argv[2])
  await w(2500)
  const ev = code => p.evaluate(`(async()=>{${SETUP}const o={};${code};return o})()`)
  const printCheck = (c, pre) => {
    out[pre + 'PrintLines'] = c.lines > 40
    out[pre + 'PrintAllThere'] = c.missing <= 2
    out[pre + 'PrintSamePlace'] = c.worst <= 2
    dbg[pre] = c
  }

  // 1. שני טורים, כותרות ברוחב מלא, הערת שוליים
  Object.assign(
    out,
    await ev(`
    const note=S.nodes.note.create({id:newId('n'),sys:'s4'},S.text('הערת שוליים בעמוד'))
    const kids=[h('פרק ראשון'),p(long.repeat(5)),S.nodes.paragraph.create({id:newId()},[S.text(long),note]),p(long.repeat(9)),p(long.repeat(3)),h('פרק שני'),p(long.repeat(12)),p(long.repeat(7)),p(long.repeat(10)),p(long.repeat(4)),h('פרק שלישי'),p(long.repeat(6))]
    const meta=PL.applyNewDocLayout(newDocMeta('טורים'));meta.layout.body.columns=2;meta.styles.heading[1]={...meta.styles.heading[1],cols:1}
    await open(kids,meta)
    o.c2On=!!app.pageWrite.colInfo&&app.pageWrite.colInfo.n===2&&getComputedStyle(app.view.dom).columnCount==='2'
    o.c2HeadSpan=[...app.view.dom.querySelectorAll('h1')].every(x=>x.classList.contains('pw-span')&&getComputedStyle(x).columnSpan==='all')
    o.c2Pages=app.pageWrite.pages.length>=2;o.c2Heights=heights()
    // מאוזן: בסוף הקטע האחרון שני הטורים כמעט באותו גובה
    const last=[...app.view.dom.querySelectorAll('p')].at(-1).getClientRects(),xs=[...new Set([...last].map(r=>Math.round(r.right/50)))]
    o.c2Balanced=xs.length===2
    ${GRAB}`)
  )
  printCheck(await compare(p), 'c2')

  // 2. פסקה ארוכה בשלושה טורים נחתכת בין עמודים
  Object.assign(
    out,
    await ev(`
    const kids=[h('פתיחה'),p(long.repeat(70)),p(long.repeat(3)),h('פרק ראשון'),p(long.repeat(9)),h('פרק שני'),p(long.repeat(12))]
    const meta=PL.applyNewDocLayout(newDocMeta('טורים'));meta.layout.body.columns=3;meta.styles.heading[1]={...meta.styles.heading[1],cols:1}
    await open(kids,meta)
    o.c3On=app.pageWrite.colInfo?.n===3;o.c3Split=app.view.dom.querySelectorAll('p .pw-w.pw-cin').length>=1;o.c3Heights=heights()
    ${GRAB}`)
  )
  printCheck(await compare(p), 'c3')

  // 3. חלון הטורים ו"חל על"
  Object.assign(
    out,
    await ev(`
    const C=await import('ky/src/ui/dialogs/columns.js');const {TextSelection}=await import('prosemirror-state')
    await open([p(long.repeat(3)),p(long.repeat(3)),p(long.repeat(3)),p(long.repeat(3))],PL.applyNewDocLayout(newDocMeta('חלון')))
    C.columnsDialog();await w(300)
    const dl=[...document.querySelectorAll('.dlg')].at(-1)
    o.dlgPresets=dl.querySelectorAll('.cols-preset,.cols-presets button').length>=4
    o.dlgScope=[...dl.querySelectorAll('select option')].map(x=>x.value).join().startsWith('para,here')&&!!dl.querySelector('.cols-level[data-level="doc"]')   /* הרמות בצד; בתוך "הפסקה הזו" – הפסקה ומכאן והלאה */
    o.dlgPreview=!!dl.querySelector('.cols-prev')
    dl.querySelector('.dlg-foot button:last-child').click();await w(200)
    C.applyColumns({cols:6,gap:5,rule:true,scope:'doc'});await w(1500)
    const L=app.meta.layout.body;o.docScope=L.columns===6&&L.colRule===true&&L.colGap===5
    o.docRule=getComputedStyle(app.view.dom).columnRuleStyle==='solid'
    C.applyColumns({cols:1,scope:'doc'})
    const v=app.view;let ps=[];v.state.doc.forEach((n,pos)=>{if(n.type.name==='paragraph')ps.push(pos)})
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,ps[2]+3)));C.applyColumns({cols:2,scope:'here'})
    const brks=()=>{const r=[];app.view.state.doc.forEach(n=>{if(n.type.name==='section_break')r.push(n.attrs.start+n.attrs.cols)});return r}
    o.hereScope=JSON.stringify(brks())==='["continuous2"]'
    ps=[];v.state.doc.forEach((n,pos)=>{if(n.type.name==='paragraph')ps.push(pos)})
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc,ps[0]+3,ps[1]+5)));C.applyColumns({cols:3,scope:'sel'})
    o.selScope=JSON.stringify(brks())==='["continuous3","continuousnull","continuous2"]'
    o.maxCols=(await import('ky/src/doc/sections.js')).MAX_COLS===6
  `)
  )

  // 4. שמירה ל־Word וקריאה חזרה: 6 טורים, קו ביניהם, איזון בסוף
  Object.assign(
    out,
    await ev(`
    const {exportDOCX}=await import('ky/src/io/export.js');const {readDocx}=await import('ky/src/io/docx.js');const {zipParts}=await import('ky/src/io/docx/parts.js')
    const meta=PL.applyNewDocLayout(newDocMeta('וורד'));meta.layout.body.columns=6;meta.layout.body.colRule=true
    await open([p(long.repeat(6)),p(long.repeat(6))],meta)
    const {blob}=exportDOCX(app.view.state.doc,app.meta,{});const buf=await blob.arrayBuffer()
    const x=await (zipParts(buf))('word/document.xml'),s=new XMLSerializer().serializeToString(x)
    o.docxCols6=/<w:cols[^>]*w:num="6"/.test(s);o.docxSep=/<w:cols[^>]*w:sep="1"/.test(s)
    o.docxBalance=(s.match(/<w:sectPr/g)||[]).length===1&&!/_ktcolb/.test(s)   // 3.37: בלי מעבר איזון בסוף
    const r=await readDocx(buf);let sb=[];r.doc.forEach(n=>{if(n.type.name==='section_break')sb.push(n.attrs)})
    // קובץ של רושם: טורי הגוף חוזרים מההגדרות השמורות בקובץ, בלי מעבר מקטע כפול בתחילת החיבור (io/docx/styleecho.js)
    o.docxBack=sb.length===0&&r.ktMeta?.layout?.body?.columns===6&&r.ktMeta.layout.body.colRule===true
    // כותרת ברוחב מלא בתחילת החיבור ובאמצעו, גוף בשני טורים: בקריאה חוזרת – מעבר מקטע אחד בשני טורים
    const m2=PL.applyNewDocLayout(newDocMeta('וורד2'));m2.layout.body.columns=2;m2.styles.heading[1]={...m2.styles.heading[1],cols:1}
    const d2=S.nodes.doc.create(null,[h('פתיחה'),p(long.repeat(4)),h('פרק'),p(long.repeat(4))])
    const b2=await exportDOCX(d2,m2,{}).blob.arrayBuffer(),s2=new XMLSerializer().serializeToString(await (zipParts(b2))('word/document.xml'))
    o.docxHeadRuns=(s2.match(/<w:sectPr/g)||[]).length===4&&(s2.match(/_ktcols/g)||[]).length===2&&(s2.match(/_ktcolb/g)||[]).length===1
    const r2=await readDocx(b2);sb=[];r2.doc.forEach(n=>{if(n.type.name==='section_break')sb.push(n.attrs)})
    o.docxHeadBack=sb.length===0&&r2.ktMeta?.layout?.body?.columns===2&&r2.doc.firstChild.type.name==='heading'
  `)
  )

  // 5. מספרי עמודים בתוכן העניינים ובהפניה, ושולי מראה
  Object.assign(
    out,
    await ev(`
    const ids=['a','b','c'].map(x=>x+newId())
    const xr=S.nodes.xref.create({to:ids[2],show:'page'})
    const kids=[S.nodes.toc.create({id:newId()}),h('פרק ראשון',1,ids[0]),p(long.repeat(20)),h('פרק שני',1,ids[1]),S.nodes.paragraph.create({id:newId()},[S.text('ראה לקמן בעמוד '),xr,S.text(' שם.')]),p(long.repeat(25)),h('פרק שלישי',1,ids[2]),p(long.repeat(5))]
    const meta=PL.applyNewDocLayout(newDocMeta('תוכן'));meta.layout.page.inner=30;meta.layout.page.outer=12;meta.layout.page.mirror=true;meta.layout.page.pageNum='bottom-outer'
    await open(kids,meta)
    var pw=app.pageWrite
    const toc=[...document.querySelectorAll('.ProseMirror .toc .toc-row')].map(r=>r.textContent.trim())
    o.tocPages=toc.length===3&&['א','א','ב'].every((x,i)=>toc[i].endsWith(x))
    const xp=document.querySelector('.ProseMirror .xref').textContent.trim()
    o.xrefPage=xp==='ב'
    const sh=[...document.querySelectorAll('.pw-sheet')]
    o.mirrorSheets=sh.length===pw.pages.length
    const L=sh.map(x=>Math.round(x.getBoundingClientRect().left))
    o.mirrorShift=L.length===2&&L[0]-L[1]>20
    o.mirrorHeights=heights()
    ${GRAB}`)
  )
  printCheck(await compare(p), 'mir')

  // 6. הערות סיום: בסוף המקטע (מעבר מקטע לעמוד חדש) ובסוף החיבור, וגולשות לעמודים משלהן
  Object.assign(
    out,
    await ev(`
    const en=t=>S.nodes.note.create({id:newId('n'),sys:'s5'},S.text(t)),fn=t=>S.nodes.note.create({id:newId('n'),sys:'s4'},S.text(t))
    const kids=[]
    for(let i=0;i<16;i++)kids.push(S.nodes.paragraph.create({id:newId()},[S.text(long.repeat(2)),en('הערת סיום '+(i+1)+' '+long.repeat(i%3?4:9)),S.text(long),...(i%4==0?[fn('הערת שוליים '+i)]:[])]))
    kids.push(S.nodes.section_break.create({id:newId(),start:'page'}))
    for(let i=0;i<4;i++)kids.push(S.nodes.paragraph.create({id:newId()},[S.text(long.repeat(3)),en('סיום במקטע שני '+(i+1))]))
    await open(kids,PL.applyNewDocLayout(newDocMeta('סיום')))
    var pw=app.pageWrite;const ends=pw.pages.map(x=>(x.endList||[]).length)
    o.endTotal=ends.reduce((a,b)=>a+b,0)===20
    o.endOverflow=pw.pages.filter(x=>x.brk&&x.brk.kind==='endpage').length>=1
    o.endLastSection=ends.at(-1)===4
    o.endNotInFoot=![...document.querySelectorAll('.pw-notes .pw-sys')].some(x=>x.dataset.sys==='s5')
    o.endHeights=heights()
    ${GRAB}`)
  )
  printCheck(await compare(p), 'end')

  // 7. חלונית העימוד בפריסת הדפסה: נפתחת עם עמודי ההדפסה, "פריסת הדפסה" ברשימה, ובחירת תבנית – כותבים בפריסת הדפסה ומעמדים לפי התבנית
  Object.assign(
    out,
    await ev(`
    const PLm=await import('ky/src/ui/pages/printlayout.js')
    await open([h('פרק'),p(long.repeat(30))],PL.applyNewDocLayout(newDocMeta('חלונית')))
    const pane=document.querySelector('.pages-pane'),sel=pane.querySelector('.tpl-sel')
    o.paneHandle=!document.querySelector('.pages-handle').classList.contains('hidden')
    app.ui.togglePages();await w(1200)
    o.paneOpens=app.prefs.view==='split'&&!pane.classList.contains('hidden')&&app.pageWrite.active
    o.paneSheets=!!pane.querySelector('.pl-shell')&&sel.value===PLm.PRINT_TPL
    o.splitBtns=[...document.querySelectorAll('.view-seg .seg')].filter(b=>b.hidden).length===0
    app.ui.setTemplate('regular');await w(2500)
    o.tplKeepsPL=PLm.printLayoutOn()&&!PLm.plPrintPages()&&app.pageWrite.active&&sel.value==='regular'
    o.tplPanePages=pane.querySelectorAll('.sheet-shell').length>=1
    o.tplPrintsBook=!app.ui.writingPrintSelected()
    app.ui.setTemplate(PLm.PRINT_TPL);await w(1500)
    o.backToPrint=PLm.plPrintPages()&&!!pane.querySelector('.pl-shell')
    app.ui.setView('write')
  `)
  )
  if (process.env.DBG) console.error(JSON.stringify(dbg))
  console.log(JSON.stringify(out, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
