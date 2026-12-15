// בדיקת תאימות עם ONLYOFFICE (כלי בדיקה בלבד). לכל קובץ DOCX לדוגמה (מקטעים, הפניות, כותרות, הערות):
//  1. ONLYOFFICE מעמד ל־PDF (מספר עמודים);  2. ONLYOFFICE שומר מחדש (docx→bin→docx);
//  3. כתביא קוראת את המקור ואת הגרסה של ONLYOFFICE, ומשווים מה נשמר (מקטעים, קישורים, הפניות, הערות, מסגרות, כותרות).
// usage: node oo320.js <KtavYad.html>   (בלי ONLYOFFICE – {"skip":true}; ראו tests/tools/oo.js – ב־Linux oo.sh, ב־Windows x2t של Desktop Editors)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  os = require('os'),
  { execFileSync } = require('child_process')
const { convert, pdfPages } = require(path.join(__dirname, '..', 'tools', 'oo.js')),
  FIX = path.join(__dirname, '..', 'fixtures', 'roundtrip')
const files = ['rt-sections', 'rt-refs', 'rt-headers', 'rt-comments']
;(async () => {
  try {
    convert(path.join(FIX, 'rt-comments.docx'), path.join(os.tmpdir(), 'oo-probe.pdf'))
  } catch {
    console.log(JSON.stringify({ skip: true }))
    return
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oo320-')),
    out = {}
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: path.join(tmp, 'ud')
  })
  const p = await b.newPage()
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await p.goto(require('url').pathToFileURL(path.resolve(process.argv[2])).href)
  await new Promise(r => setTimeout(r, 3000))
  const sum = async f =>
    p.evaluate(`(async()=>{const bin=atob('${fs.readFileSync(f).toString('base64')}');const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i)
    const {readDocx}=await import('ky/src/io/docx.js');const r=await readDocx(u.buffer);const c={}
    const add=k=>c[k]=(c[k]||0)+1
    r.doc.descendants(n=>{const t=n.type.name;if(['section_break','column_break','xref','index_entry','index_block','toc','note','heading'].includes(t))add(t)
      if(n.isText)for(const m of n.marks)if(['link','comment'].includes(m.type.name))add(m.type.name)
      if(n.attrs&&(n.attrs.border||n.attrs.shade||n.attrs.tabs||n.attrs.indentEnd))add('frame');return true})
    if(r.comments?.length)c.comments=r.comments.map(x=>x.author+':'+x.text).join('|')
    return c})()`)
  for (const f of files) {
    const src = path.join(FIX, f + '.docx'),
      pdf = path.join(tmp, f + '.pdf'),
      rt = path.join(tmp, f + '-oo.docx')
    convert(src, pdf)
    convert(src, rt)
    const pages = pdfPages(pdf)
    const a = await sum(src),
      bb = await sum(rt)
    const lost = Object.keys(a)
      .filter(k => JSON.stringify(a[k]) !== JSON.stringify(bb[k]))
      .map(k => k + ':' + JSON.stringify(a[k]) + '→' + JSON.stringify(bb[k]))
    out[f] = { pages, ktavya: a, lostAfterOnlyoffice: lost }
  }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
  try {
    fs.rmSync(tmp, { recursive: true, force: true })
  } catch {}
})()
