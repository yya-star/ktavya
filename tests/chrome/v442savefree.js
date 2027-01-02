// שמירה בחלקים (io/fileops/slices.js) וב־Worker (io/offthread.js): הקובץ זהה, בית מול בית, לכתיבה רצופה, גם כשבאמצע נכתב
// קובץ אחר; ומה שנכתב בזמן השמירה אינו נחשב שמור ונכנס לשמירה הבאה.
// usage: node v442savefree.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  opened = require('./opened')
const names = [
  'track',
  'comments',
  'heads',
  'tables',
  'parted',
  'notes4',
  'columns-notes',
  'wordstyles',
  'toc',
  'draw',
  'columns',
  'vision-sections'
]
const files = names.map(name => [
  name,
  fs.readFileSync(path.join(__dirname, '../fixtures/wordmode', name + '.docx')).toString('base64')
])
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage(),
    errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await opened(p)
  const out = await p.evaluate(async files => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { saveCurrent } = await import('ky/src/io/fileops/save.js'),
      { tabJSONLater } = await import('ky/src/io/fileops/draftjson.js'),
      { stringifySlices, textFile, readText, slicer } = await import('ky/src/io/fileops/slices.js'),
      { serializeTab } = await import('ky/src/io/storage.js'),
      { textStamp } = await import('ky/src/util.js'),
      { offThread } = await import('ky/src/io/offthread.js'),
      { sampleDoc } = await import('ky/src/doc/sample.js'),
      { schema } = await import('ky/src/doc/schema.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js'),
      { zipSync } = await import('fflate')
    const o = {}
    // התאריך והשעה נכנסים לקובץ
    const now = Date.now(),
      realNow = Date.now
    Date.now = () => now
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
    const unsaved = json => json.replace(/"saved": ?"[^"]+"/, '')
    const draftSame = async indent =>
      unsaved(await tabJSONLater(app.tab, app.view.state, indent)) ===
      unsaved(JSON.stringify(serializeTab(app.tab, app.view.state), null, indent))

    // ---------- מסמך Word ----------
    const open = async ([name, data]) => {
      await F.openWord(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name + '.docx'))
      const { view } = app
      let at = 0
      view.state.doc.descendants((n, pos) => {
        if (!at && n.type.name === 'paragraph' && n.childCount && n.firstChild.isText) at = pos + 1
      })
      view.dispatch(view.state.tr.insertText('תוספת ', at))
      return { doc: view.state.doc, meta: app.tab.meta, pkg: app.tab.wordPkg }
    }
    const parts = async bytes => {
      const read = zipParts(bytes.slice().buffer),
        all = {}
      for (const n of read.names()) all[n] = await read(n, true)
      return all
    }
    const other = await open(files[0])
    const write = (x, options) => writeWordDocx(x.doc, x.meta, x.pkg, options)
    o.word = {}
    o.drafts = {}
    for (const file of files) {
      const x = await open(file),
        whole = await parts((await write(x)).bytes)
      let stops = 0
      // בזמן העצירה מתעדכן תוכן העניינים או נערכת כותרת: החלקים של קובץ המקור מוחלפים, והרשימות שלו גדלות
      const own = x.pkg
      x.pkg = { ...own, orig: { ...own.orig } }
      const pause = now => {
        if (!now && ++stops % 7) return null
        Object.assign(x.pkg, { around: [{ x: '<w:p/>' }, { id: x.doc.firstChild.attrs.id }], headFiles: {}, sect: '' })
        for (const id of Object.keys(x.pkg.orig)) x.pkg.orig[id] = ['', '<w:p/>', '']
        return write(other, { quick: true }).then(() => {})
      }
      const sliced = await parts((await write(x, { pause })).bytes)
      o.word[file[0]] = Object.keys({ ...whole, ...sliced }).filter(
        n => !whole[n] || !sliced[n] || !same(whole[n], sliced[n])
      )
      o.drafts[file[0]] = await draftSame(0)
    }
    const zipped = { 'א.xml': new TextEncoder().encode('שלום '.repeat(50000)), b: new Uint8Array(0) }
    Date.now = realNow
    // השעה נכתבת בקובץ בדיוק של שתי שניות, ולכן משווים גם למה שלפניו וגם למה שאחריו
    const before = zipSync(zipped, { level: 6 }),
      fromWorker = await offThread('zip', zipped, 6)
    o.worker = same(before, fromWorker) || same(zipSync(zipped, { level: 6 }), fromWorker)

    // ---------- טקסט ארוך ----------
    const long = {
        a: 'x'.repeat(199999) + '😀' + 'ש"\n'.repeat(90000),
        b: undefined,
        c: [1, undefined],
        d: {},
        e: { f: null }
      },
      got = []
    await stringifySlices(long, got, slicer())
    o.slices = got.join('') === JSON.stringify(long)
    const made = await textFile(long.a.repeat(5), 'application/json', slicer())
    o.stamp = made.stamp === textStamp(long.a.repeat(5))
    o.text = (await made.blob.text()) === long.a.repeat(5) && (await readText(made.blob)) === long.a.repeat(5)

    // ---------- כתיבה בזמן שמירה ----------
    const d = sampleDoc(),
      N = schema.nodes,
      list = Array.from({ length: 900 }, (_, i) =>
        N.paragraph.create({ id: 'p' + i }, [
          schema.text('מילים בגוף החיבור '.repeat(20)),
          N.note.create({ id: 'n' + i, sys: 's1' }, schema.text('ביאור של "הפסקה" 😀 \\ ' + i))
        ])
      )
    F.addTab(F.makeTab(d.doc.type.create(d.doc.attrs, list), d.meta))
    o.draft = [await draftSame(0), await draftSame(1)]
    let disk = '',
      reads = 0
    const { view, tab } = app
    tab.handle = {
      name: 'חיבור.ktav',
      isSameEntry: async x => x === tab.handle,
      getFile: async () => (reads++, new File([disk], 'חיבור.ktav')),
      createWritable: async () => {
        const kept = []
        return {
          write: async x => kept.push(x),
          close: async () => (disk = await new Blob(kept).text()),
          abort: async () => {}
        }
      }
    }
    // הקובץ הריק שייך לחיבור הזה
    tab.lastWritten = ''
    F.markChanged(tab)
    const type = text => view.dispatch(view.state.tr.insertText(text, 1))
    for (const quiet of [false, true]) {
      const before = reads,
        word = quiet ? 'שנייה ' : 'ראשונה '
      let during
      setTimeout(() => {
        during = reads === before
        type(word)
      }, 1)
      const result = await saveCurrent(tab, { quiet })
      o[quiet ? 'auto' : 'manual'] = {
        result,
        typedBeforeFile: during,
        typedKept: view.state.doc.textContent.includes(word),
        inFile: disk.includes(word),
        earlier: disk.includes('ראשונה '),
        dirty: tab.dirty,
        valid: JSON.parse(disk).doc.content.length
      }
    }
    o.next = [await saveCurrent(tab, { quiet: true }), tab.dirty, disk.includes('שנייה ראשונה ')]
    o.signature = tab.textSig === textStamp(disk)

    // ---------- מעבר לשונית, שם חדש וסגירה באמצע שמירה: הקובץ הוא החיבור כולו כמו שהיה ברגע השמירה ----------
    const { sha256 } = await import('ky/src/io/fileops/content.js')
    const middle = async (own, start, textOf) => {
      let bytes = new Uint8Array(start)
      own.handle = {
        name: own.meta.word ? 'מסמך.docx' : 'חיבור.ktav',
        isSameEntry: async x => x === own.handle,
        getFile: async () => new File([bytes], own.handle.name, { lastModified: 5 }),
        createWritable: async () => {
          const kept = []
          return {
            write: async x => kept.push(x),
            close: async () => (bytes = new Uint8Array(await new Blob(kept).arrayBuffer())),
            abort: async () => {}
          }
        }
      }
      if (own.meta.word) {
        own.wordHash = await sha256(bytes)
        own.fileStamp = null
      }
      const away = app.tabs.find(t => t !== own),
        awayText = away.state.doc.textContent,
        title = own.meta.title
      type('מוקדם ')
      let finished = false
      const wanted = view.state.doc.textContent,
        job = saveCurrent(own).then(r => ((finished = true), r))
      await new Promise(r => setTimeout(r, 1))
      const early = !finished
      type('מאוחר ')
      own.meta.title = 'שם אחר'
      const closed = await F.closeTab(own)
      F.switchTab(away)
      type('בשכנה ')
      const result = await job,
        text = await textOf(bytes)
      return {
        early,
        closed,
        result,
        before: text.includes('מוקדם '),
        after: text.includes('מאוחר ') || text.includes('בשכנה '),
        title: !text.includes('שם אחר') && (!!own.meta.word || text.includes(JSON.stringify(title))),
        whole: !!own.meta.word || JSON.parse(text).doc.content.length === 900,
        dirty: own.dirty,
        kept: own.state.doc.textContent === 'מאוחר ' + wanted,
        away: app.view.state.doc.textContent === 'בשכנה ' + awayText
      }
    }
    o.switched = await middle(tab, await new Blob([disk]).arrayBuffer(), async bytes => new TextDecoder().decode(bytes))
    const source = files.find(([name]) => name === 'notes4')
    await open(source)
    // העריכה הבאה בתחילת המסמך
    o.switchedWord = await middle(
      app.tab,
      Uint8Array.from(atob(source[1]), c => c.charCodeAt(0)),
      async bytes =>
        Object.values(await parts(bytes))
          .map(x => new TextDecoder().decode(x))
          .join('\n')
    )
    return o
  }, files)
  console.log(JSON.stringify({ ...out, errors }, null, 1))
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
