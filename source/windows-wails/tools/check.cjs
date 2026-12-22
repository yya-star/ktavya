// node check.cjs <probe> <original-linux-server> <project root>
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  cp = require('child_process'),
  puppeteer = require('puppeteer-core'),
  assert = require('assert/strict')
const [probe, original, base] = process.argv.slice(2).map(v => path.resolve(v))
const wait = ms => new Promise(r => setTimeout(r, ms))
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-check-'))
const example = path.join(scratch, 'דוגמה.ktav'),
  word = path.join(scratch, 'חיבור.docx')
fs.copyFileSync(path.join(base, 'examples/writing.ktav'), example)
fs.copyFileSync(path.join(base, 'tests/fixtures/pydocx.docx'), word)
async function start(native, initial = false) {
  const proc = cp.spawn(native ? probe : original, initial ? [example] : native ? [] : ['--serve-only'], {
    env: { ...process.env, KTAVYA_HOME_BASE: scratch }
  })
  proc.stderr.on('data', b => console.error(b.toString().slice(0, 180)))
  const url = await new Promise((res, rej) => {
    proc.stdout.once('data', b => res(b.toString().trim().replace('KTAVYA_URL=', '')))
    proc.once('error', rej)
    proc.once('exit', c => rej(Error('server exited ' + c)))
  })
  return { url, proc }
}
async function load(b, url, scale) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage()
  await p.evaluateOnNewDocument(() => {
    window.chrome ??= {}
    window.readySignals = []
    window.chrome.webview = {
      postMessage: message => window.readySignals.push([message, typeof window.__ktavyaBeforeClose])
    }
  })
  await p.setViewport({ width: 1280, height: 850, deviceScaleFactor: scale })
  p.on('pageerror', e => console.log('PAGE ERROR', e.message.slice(0, 100)))
  p.on('dialog', async d => {
    console.log('dialog', d.message().slice(0, 120))
    await d.dismiss()
  })
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  await p.evaluate(async () => {
    window.D = (await import('ky/src/ctx/doc.js')).docState
    window.R = (await import('ky/src/ctx/runtime.js')).runtime
    window.K = await import('ky/src/io/disk.js')
    window.FontList = (await import('ky/src/doc/fonts.js')).systemFonts
    window.F = await import('ky/src/io/fileops.js')
  })
  await p.waitForFunction(() => R.ready && K.disk.on, { timeout: 16000 })
  await p.evaluate(() => document.fonts.ready)
  return { ctx, p }
}
async function layout(b) {
  for (const scale of [1, 1.25]) {
    let ref = {}
    for (const native of [false, true]) {
      const { url, proc } = await start(native)
      try {
        const { ctx, p } = await load(b, url, scale)
        for (const test of ['exh', 'exhg']) {
          const code = fs.readFileSync(path.join(base, 'tests/chrome', test + '.js'), 'utf8')
          const res = await p.evaluate('(async()=>{' + code + '})()')
          assert.equal(res.length, 9)
          for (const row of res) {
            assert.equal(row[4], 'bad=0')
            row[3] = 'Nms'
          }
          console.log(scale, native ? 'bridge' : 'original', test, JSON.stringify(res.map(x => x.slice(0, 3))))
          if (native) assert.deepEqual(res, ref[test])
          else ref[test] = res
        }
        await ctx.close()
      } finally {
        proc.kill()
      }
    }
    console.log('PASS same 18 layout results at scale', scale)
  }
}
async function menuExit(b) {
  const { url, proc } = await start(true, true)
  try {
    const { ctx, p } = await load(b, url, 1)
    await p.waitForFunction(() => D.tab?.handle?.path?.endsWith('.ktav'))
    const exited = new Promise(res => proc.once('exit', res))
    assert(await p.evaluate(async () => (await import('ky/src/io/fileops/tabs.js')).exitApp()))
    assert.equal(await Promise.race([exited, wait(5500).then(() => -1)]), 0)
    console.log('PASS clean close through the editor exit command')
    await ctx.close()
  } finally {
    proc.kill()
  }
}
async function workflow(b) {
  const { url, proc } = await start(true, true)
  try {
    const { ctx, p } = await load(b, url, 1)
    await p.waitForFunction(() => D.tab?.handle?.path?.endsWith('.ktav'))
    assert.deepEqual(await p.evaluate(() => window.readySignals), [['wails:runtime:ready', 'function']])
    console.log('PASS simulated WebView2 readiness after close handler registration')
    console.log('PASS opening KTAV with original handle')
    await p.waitForFunction(() => window.FontList && FontList().length > 0, { timeout: 8000 })
    console.log('PASS font discovery', await p.evaluate(() => FontList().length))
    await p.evaluate(() => D.view.focus())
    await p.keyboard.sendCharacter('אבגבדיקה')
    await p.keyboard.down('Control')
    await p.keyboard.press('s')
    await p.keyboard.up('Control')
    await p.waitForFunction(() => !!D.tab.lastFileSave && !D.tab.dirty)
    assert(fs.readFileSync(example, 'utf8').includes('אבגבדיקה'))
    console.log('PASS Ctrl+S readback from exact file')
    // The dirty flag is cleared before the asynchronous target reservation is released.
    await p.waitForFunction(async () => !(await import('ky/src/io/fileops/save.js')).saving.has(D.tab))
    assert.equal(await p.evaluate(() => F.saveAs()), 'file')
    assert.equal(await p.evaluate(() => D.tab.fileName), 'בדיקה.ktav')
    console.log('PASS Save As to a new path (simulated picker, actual disk)')
    await p.evaluate(async () => {
      const handle = (await showOpenFilePicker())[0]
      const original = await handle.getFile()
      if (!original.size || !original.name.endsWith('.ktav')) throw Error('picker read')
      const pdf = await K.diskApi('/api/pdf', {
        HTML: '<html dir="rtl"><meta charset="utf-8"><style>@page{size:A4}</style><body>כתביא</body></html>'
      })
      const content = await (await fetch(pdf.url)).blob()
      const out = await showSaveFilePicker({
        suggestedName: 'test.pdf',
        types: [{ accept: { 'application/pdf': ['.pdf'] } }]
      })
      const stream = await out.createWritable()
      await stream.write(content)
      await stream.close()
      if ((await (await out.getFile()).slice(0, 4).text()) !== '%PDF') throw Error('PDF readback')
    })
    console.log('PASS simulated open picker readback, PDF creation and PDF disk round trip')
    proc.stdin.write(word + '\n')
    await p.waitForFunction(() => D.tab?.handle?.path?.endsWith('.docx'), { timeout: 16000 })
    console.log('PASS second file DOCX delivered via existing event stream')
    await p.evaluate(() => D.view.focus())
    await p.keyboard.sendCharacter('בדיקה')
    assert.equal(await p.evaluate(() => F.save()), 'file')
    assert.equal(fs.readFileSync(word).subarray(0, 2).toString(), 'PK')
    console.log('PASS DOCX saved with built-in verification')
    await p.evaluate(() => D.view.focus())
    await p.keyboard.sendCharacter('עריכה')
    await p.evaluate(async () => {
      let { id } = await K.diskApi('/_shell/menu')
      window.__ktavyaBeforeClose(id)
      window.__ktavyaBeforeClose(id)
    })
    await p.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(x => x.textContent.trim() === 'יציאה בלי לשמור')
    )
    await p.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter(x => x.textContent.trim() === 'ביטול')
        .at(-1)
        .click()
    )
    await wait(350)
    assert(await p.evaluate(() => D.tab.dirty && !document.body.inert && !R.exiting))
    console.log('PASS repeated close while dirty and cancel')
    const originalBytes = fs.readFileSync(word)
    await p.evaluate(async () => {
      const { store } = await import('ky/src/io/storage.js')
      const put = store.putDraft
      window.restoreDraft = () => {
        store.putDraft = put
      }
      window.failedWrites = 0
      store.putDraft = async () => {
        window.failedWrites++
        throw Error('simulated disk failure')
      }
      const { id } = await K.diskApi('/_shell/menu')
      window.closeAttempt = window.__ktavyaBeforeClose(id)
    })
    await p.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(x => x.textContent.trim() === 'יציאה בלי לשמור')
    )
    await p.evaluate(() =>
      [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'יציאה בלי לשמור').click()
    )
    await p.evaluate(() => window.closeAttempt)
    assert(await p.evaluate(() => window.failedWrites > 0 && D.tab.dirty && !document.body.inert && !R.exiting))
    assert.deepEqual(fs.readFileSync(word), originalBytes)
    await p.evaluate(() => window.restoreDraft())
    console.log('PASS failed draft write prevents exit and leaves DOCX unchanged')
    await p.evaluate(async () => {
      let { id } = await K.diskApi('/_shell/menu')
      window.__ktavyaBeforeClose(id)
    })
    await p.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(x => x.textContent.trim() === 'שמירה ויציאה')
    )
    const exited = new Promise(res => proc.once('exit', res))
    await p.evaluate(() =>
      [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'שמירה ויציאה').click()
    )
    assert.equal(await Promise.race([exited, wait(5500).then(() => -1)]), 0)
    assert.notDeepEqual(fs.readFileSync(word), originalBytes)
    console.log('PASS save and exit acknowledged after retry')
    await ctx.close()
  } finally {
    proc.kill()
  }
}
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.TEST_CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  })
  try {
    console.log(await b.version())
    if (!process.env.LAYOUT_ONLY) {
      await workflow(b)
      await menuExit(b)
    }
    if (!process.env.FLOW_ONLY) await layout(b)
  } finally {
    await b.close()
    fs.rmSync(scratch, { recursive: true, force: true })
  }
})().catch(e => {
  console.error(e.stack.slice(0, 900))
  process.exitCode = 1
})
