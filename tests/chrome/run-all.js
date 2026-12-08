// 2.5: מריץ את כל בדיקות Chrome ומשווה כל תוצאה לתוצאה הצפויה ב־expected/<שם>.json
// usage: node run-all.js <KtavYad.html> [--update] [--only=a,b] [--jobs=3]
//   --update   כותב את התוצאות הנוכחיות כתוצאות הצפויות (רק אחרי שבדקתם שהשינוי מכוון!)
// יציאה: 0 כשהכול עבר, 1 כשיש כישלון. דרושים Node.js, Chrome (CHROME=<נתיב> לשינוי) ו־puppeteer-core.
// לבדיקת Word מבחוץ (docxout): python3 עם python-docx ו־LibreOffice (soffice); בלעדיהם הבדיקה מסומנת SKIP.
const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync,spawn}=require('child_process')
const puppeteer=require('puppeteer-core')
const here=__dirname,fixdir=path.join(here,'..','fixtures'),expdir=path.join(here,'expected')
const args=process.argv.slice(2),html=path.resolve(args.find(a=>!a.startsWith('--'))||path.join(here,'..','..','KtavYad.html'))
const opt=k=>{const a=args.find(x=>x.startsWith('--'+k));return a?(a.includes('=')?a.split('=')[1]:true):null}
const UPDATE=!!opt('update'),ONLY=opt('only')?String(opt('only')).split(','):null,JOBS=+(opt('jobs')||3)
const CHROME=process.env.CHROME||'/usr/bin/google-chrome'
// הבדיקות: קובץ תרחיש (רץ בתוך הדף) עם משתנים גלובליים; node = סקריפט שרץ בעצמו
const S=(name,file,env={},extra={})=>({name,file:file||name+'.js',env,...extra})
const SUITE=[
  // 1.0–1.4: יסודות
  S('smoke'),S('cmds'),S('ribbon'),S('notes'),S('desk'),S('desk2'),S('review'),S('editing'),S('files'),S('compat',null,{},{compat:true}),
  // 1.5–1.6
  S('ex'),S('mb1'),S('tbl'),S('chap'),S('ind'),S('nt'),S('ui16'),S('ui'),S('settings',null,{},{timeout:600}),
  // 1.7–1.8
  S('rt'),S('foot'),S('keep'),S('keep2'),S('keep3'),S('find2'),S('pinch'),S('exd'),S('exh'),
  // 1.9
  S('gap'),S('just'),S('just2'),S('br'),S('bidi'),S('set'),
  // 2.0
  S('band-gemara','band.js',{TPL:'gemara'}),S('band-sa','band.js',{TPL:'sa'}),S('band-parallel','band.js',{TPL:'parallel'}),S('band-columns','band.js',{TPL:'columns'}),
  S('texttools'),S('docx'),S('docx2'),
  // 2.2
  S('img'),S('img-book','img.js',{HEAD:'book',TPL:'mb'}),S('imgdocx'),S('imgui'),S('polish'),S('fuzz22',null,{SEED:'7'}),S('exhg'),
  // 2.3
  S('reuse',null,{},{timeout:600}),S('tp'),
  // 2.4
  S('docxtbl'),S('ui24'),S('startup','startup.js',{},{node:true}),
  // 2.5
  S('docxreal',null,{},{fix:true}),S('docxout',null,{},{post:'docxcheck'}),S('keys','keys.js',{},{node:true,timeout:600}),
  // 2.6
  S('office26'),S('mbnone'),S('gpt26'),
  // 2.7
  S('wordbridge'),S('fromword'),
  // 2.8
  S('pagewrite'),
  // 2.9
  S('pagewrite2'),S('inbox','inbox.js',{},{node:true}),S('startup211','startup211.js',{},{node:true}),S('v212','v212.js',{},{node:true}),S('restore213','restore213.js',{},{node:true}),S('v214','v214.js',{},{node:true}),S('v215','v215.js',{},{node:true}),S('leaflet30','leaflet30.js',{},{node:true}),S('libs30','libs30.js',{},{node:true}),S('v31','v31.js',{},{node:true,timeout:600}),S('v32',null,{},{defaults:true,fixv32:true}),S('v33','v33.js',{},{node:true,timeout:600}),
  // 2.10: מצב תאימות Word
  S('wordmode',null,{},{fixw:true}),
]
// ---------- נרמול: מסירים מה שמשתנה מהרצה להרצה (זמנים, מזהים אקראיים, קבצים בקידוד base64) ----------
const DROP=new Set(['b64','ms','t','time','dt','elapsed','files'])
function norm(x){
  if(Array.isArray(x))return x.map(norm)
  if(x&&typeof x==='object'){const o={};for(const k of Object.keys(x))if(!DROP.has(k))o[k]=norm(x[k]);return o}
  if(typeof x==='string')return x.replace(/\d\d:\d\d(:\d\d)?/g,'HH:MM').replace(/\d+(\.\d+)?\s?(ms|מ״ש)\b/g,'Nms')
    .replace(/data-bid\\?"?[:=]\\?"[0-9a-z]+/g,'data-bid=ID').replace(/\b(?=[0-9a-z]*\d[0-9a-z]*\d)[a-z]{0,3}[0-9a-z]{9,}\b/g,'ID')
    .replace(/\/tmp\/[^\s"']+/g,'/tmp/…').replace(/(pptr:evaluate|data:text\/javascript)[^\s)]*/g,'…')
  if(typeof x==='number'&&!Number.isInteger(x))return Math.round(x*10)/10
  return x
}
function firstJSON(t){for(let i=0;i<t.length;i++){if(t[i]==='{'||t[i]==='['){try{let depth=0,inS=false,esc=false;for(let j=i;j<t.length;j++){const c=t[j];if(inS){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')inS=false;continue}if(c==='"')inS=true;else if(c==='{'||c==='[')depth++;else if(c==='}'||c===']'){depth--;if(!depth)return [JSON.parse(t.slice(i,j+1)),t.slice(j+1)]}}}catch(e){}}}return [null,t]}
// ---------- הרצה ----------
async function runScenario(browser,t){
  const ctx=await browser.createBrowserContext(),p=await ctx.newPage();await p.setViewport({width:1400,height:1000})
  const errs=[];p.on('pageerror',e=>errs.push(String(e.message||e).split('\n')[0]))
  p.on('console',m=>{if(m.type()==='error'&&!/favicon|net::ERR/.test(m.text()))errs.push(m.text().slice(0,200))})
  await p.evaluateOnNewDocument(()=>{const ce=console.error;console.error=(...a)=>ce(...a.map(x=>x instanceof Error?'Error: '+x.message:x))})
  for(const [k,v] of Object.entries(t.env))await p.evaluateOnNewDocument((k,v)=>{window[k]=/^\d+$/.test(v)?+v:v},k,v)
  // 3.2: ברירת המחדל היא תצוגת דפים וסרגל ביאורים. הבדיקות הישנות נבנו על כתיבה רציפה בלי הסרגל – שומרים עליהן כך (v32 בודק את ברירת המחדל)
  if(!t.defaults)await p.evaluateOnNewDocument(()=>{try{const k='ktav-studio-prefs',o=JSON.parse(localStorage.getItem(k)||'{}');if(!('writeLayout' in o))o.writeLayout='flow';if(!('noteStrip' in o))o.noteStrip='off';localStorage.setItem(k,JSON.stringify(o))}catch(e){}})
  if(t.fix){const fix={};for(const f of fs.readdirSync(fixdir).filter(f=>f.endsWith('.docx')).sort())fix[f]=fs.readFileSync(path.join(fixdir,f)).toString('base64');await p.evaluateOnNewDocument(f=>{window.FIX=f},fix)}
  if(t.fixw){const fix={},d=path.join(fixdir,'wordmode');for(const f of fs.readdirSync(d).filter(f=>f.endsWith('.docx')).sort())fix[f]=fs.readFileSync(path.join(d,f)).toString('base64');await p.evaluateOnNewDocument(f=>{window.FIXW=f},fix)}
  if(t.fixv32){const fix={},d=path.join(fixdir,'v32');for(const f of fs.readdirSync(d))fix[f]=fs.readFileSync(path.join(d,f)).toString('base64');await p.evaluateOnNewDocument(f=>{window.FIXV32=f},fix)}
  if(t.compat)await p.evaluateOnNewDocument(c=>{window.COMPAT=c},JSON.parse(fs.readFileSync(path.join(fixdir,'compat.json'),'utf8')))
  await p.goto('file://'+html);await new Promise(r=>setTimeout(r,2500))
  const code=fs.readFileSync(path.join(here,t.file),'utf8')
  let res
  try{res=await Promise.race([p.evaluate(`(async()=>{${code}})()`),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),(t.timeout||300)*1000))])}catch(e){res={_threw:String(e.message).split('\n')[0]}}
  await ctx.close()
  if(t.post==='docxcheck')res=postDocx(res)
  if(errs.length)res={_result:res,_errors:errs.slice(0,10)}
  return res
}
function runNode(t){return new Promise(ok=>{const c=spawn(process.execPath,[path.join(here,t.file),html],{cwd:here,env:{...process.env,CHROME}});let o='';c.stdout.on('data',d=>o+=d);c.stderr.on('data',d=>o+=d)
  const timer=setTimeout(()=>c.kill(),(t.timeout||300)*1000);c.on('close',()=>{clearTimeout(timer);const [j,rest]=firstJSON(o);let r=j??{_raw:o.slice(0,400)};const m=rest.match(/ERRORS[\s\S]*/);if(m)r={_result:r,_errors:m[0].slice(0,400)};ok(r)})})}
function postDocx(res){
  if(!res||!res.files)return res
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kydocx-'))
  for(const [k,v] of Object.entries(res.files))fs.writeFileSync(path.join(dir,k),Buffer.from(v,'base64'))
  fs.writeFileSync(path.join(dir,'probe.json'),JSON.stringify(res.probe))
  try{res.check=JSON.parse(execFileSync('python3',[path.join(here,'docxcheck.py'),dir,path.join(dir,'probe.json')],{encoding:'utf8',timeout:600000}))}catch(e){res.check='SKIP '+String(e.message).split('\n')[0]}
  return res
}
;(async()=>{
  if(!fs.existsSync(html)){console.error('HTML not found: '+html+'\nבנו קודם: python ../../source/build.py /tmp/ky.html');process.exit(2)}
  fs.mkdirSync(expdir,{recursive:true})
  const list=SUITE.filter(t=>!ONLY||ONLY.includes(t.name))
  const browser=await puppeteer.launch({executablePath:CHROME,args:['--no-sandbox','--allow-file-access-from-files'],headless:true,protocolTimeout:900000})
  const results=[];let next=0
  async function worker(){while(next<list.length){const t=list[next++];const t0=Date.now();let r;try{r=t.node?await runNode(t):await runScenario(browser,t)}catch(e){r={_threw:String(e.message)}}
    const got=norm(r),ef=path.join(expdir,t.name+'.json');let status
    if(UPDATE){fs.writeFileSync(ef,JSON.stringify(got,null,1)+'\n');status='UPDATED'}
    else if(!fs.existsSync(ef))status='NEW'
    else status=JSON.stringify(JSON.parse(fs.readFileSync(ef,'utf8')))===JSON.stringify(got)?'PASS':'FAIL'
    results.push({t,status,got,ef,sec:((Date.now()-t0)/1000).toFixed(0)});console.log(status.padEnd(8),t.name.padEnd(16),((Date.now()-t0)/1000).toFixed(0)+'s')}}
  await Promise.all(Array.from({length:Math.min(JOBS,list.length)},worker))
  await browser.close()
  const bad=results.filter(r=>r.status==='FAIL'||r.status==='NEW')
  for(const r of bad){
    console.log('\n=== '+r.status+' '+r.t.name+' ('+r.t.file+')')
    if(r.status==='NEW'){console.log(JSON.stringify(r.got).slice(0,600));continue}
    const a=JSON.stringify(JSON.parse(fs.readFileSync(r.ef,'utf8')),null,1).split('\n'),b=JSON.stringify(r.got,null,1).split('\n');let shown=0
    for(let i=0;i<Math.max(a.length,b.length)&&shown<12;i++)if(a[i]!==b[i]){console.log('  line '+(i+1)+'\n   expected: '+(a[i]??'').trim().slice(0,160)+'\n   got:      '+(b[i]??'').trim().slice(0,160));shown++}
    const fail=path.join(os.tmpdir(),'ky-got-'+r.t.name+'.json');fs.writeFileSync(fail,JSON.stringify(r.got,null,1));console.log('  full result: '+fail)
  }
  const n=s=>results.filter(r=>r.status===s).length
  console.log(`\n${results.length} tests: ${n('PASS')} pass, ${n('FAIL')} fail, ${n('NEW')} new${UPDATE?', '+n('UPDATED')+' updated':''}`)
  process.exit(bad.length&&!UPDATE?1:0)
})()
