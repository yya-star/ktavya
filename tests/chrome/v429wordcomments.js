// הערות מגיה במסמך Word פתוח (tests/fixtures/wordmode/make_comments.py): בלי שינוי הקובץ נשאר כמו שהוא; הערה חדשה באמצע מילה
// ובין פסקאות, תשובה, "טופל", עריכה ומחיקה נכתבות, וכל השאר לא משתנה. גם במסמך שלא היו בו הערות, ובטיוטה מגרסה קודמת.
// usage: node v429wordcomments.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const fixture = name => fs.readFileSync(path.join(__dirname, '../fixtures/wordmode', name)).toString('base64')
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
  await p.waitForSelector('.ProseMirror')
  const out = await p.evaluate(
    async (commented, plain) => {
      const { app } = await import('ky/src/ctx.js'),
        F = await import('ky/src/io/fileops.js'),
        C = await import('ky/src/ui/dialogs/comments.js'),
        { commentsOf, commentRanges } = await import('ky/src/doc/comments.js'),
        { schema } = await import('ky/src/doc/schema.js'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js')
      const unpack = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
      const open = bytes => F.openWord(new File([bytes], 'מסמך.docx'))
      const save = async pkg =>
        (await writeWordDocx(app.view.state.doc, app.tab.meta, JSON.parse(JSON.stringify(pkg || app.tab.wordPkg))))
          .bytes
      const part = async (bytes, name) => {
        const raw = await zipParts(bytes.slice().buffer)(name, true)
        return raw ? new TextDecoder().decode(raw) : ''
      }
      const clean = xml =>
        xml
          .replace(/<w:commentRange[^>]*>/g, '')
          .replace(/<w:r><w:rPr><w:rStyle w:val="CommentReference"\/><\/w:rPr><w:commentReference[^>]*><\/w:r>/g, '')
      /** הטקסט ועיצובו, בלי החלוקה ל־run */
      const looks = xml =>
        [...clean(xml).matchAll(/<w:p[ >]|<w:r>(<w:rPr>.*?<\/w:rPr>)?<w:t[^>]*>([^<]*)/g)]
          .flatMap(m => (m[2] == null ? ['¶'] : [...m[2]].map(c => c + (m[1] || ''))))
          .join('')
      const find = text => {
        let at = -1
        app.view.state.doc.descendants((n, pos) => {
          if (at < 0 && n.isText && n.text.includes(text)) at = pos + n.text.indexOf(text)
        })
        return at
      }
      const list = () => {
        const ranges = commentRanges(app.view.state.doc)
        return commentsOf(app.tab.meta).map(c => [
          c.author,
          c.text,
          !!c.done,
          ranges.get(c.id)?.text || '',
          (c.replies || []).map(r => r.author + ': ' + r.text)
        ])
      }
      const add = (id, from, to, text) => {
        app.view.dispatch(app.view.state.tr.addMark(from, to, schema.marks.comment.create({ id })))
        C.setComments([...commentsOf(app.tab.meta), { id, author: 'יהודה', date: '2027-01-01T12:00:00.000Z', text }])
      }
      const change = (text, fn) =>
        C.setComments(commentsOf(app.tab.meta).map(c => (c.text === text ? { ...c, ...fn(c) } : c)))
      const source = unpack(commented),
        was = await part(source, 'word/document.xml')
      const out = {}

      await open(source)
      out.opened = list()
      const same = await save()
      out.untouched = []
      for (const n of ['word/document.xml', 'word/comments.xml', 'word/commentsExtended.xml'])
        out.untouched.push((await part(same, n)) === (await part(source, n)))

      const draft = { ...app.tab.wordPkg }
      delete draft.comments
      const fromDraft = await save(draft)
      out.oldDraftSame = (await part(fromDraft, 'word/comments.xml')) === (await part(source, 'word/comments.xml'))

      add('c-mid', find('שנייה') + 2, find('מילים') + 3, 'הערה באמצע מילה')
      add('c-two', find('רבות'), find('מתחילה') + 6, 'הערה בין פסקאות\nובשתי שורות')
      change('לבדוק את המקור', c => ({
        done: true,
        replies: [...c.replies, { id: 'r-new', author: 'יהודה', date: '2027-01-01T12:00:00.000Z', text: 'תודה' }]
      }))
      change('הערה מקובץ ישן', () => ({
        text: 'נוסח מתוקן',
        replies: [{ id: 'r-old', author: 'יהודה', text: 'תשובה לישנה' }]
      }))
      const edited = await save(),
        doc = await part(edited, 'word/document.xml')
      out.restSame = looks(doc) === looks(was)
      const files = await part(edited, 'word/comments.xml')
      out.pairs = ['commentRangeStart', 'commentRangeEnd', 'commentReference', 'comment'].map(
        n =>
          [
            ...new Set(
              [...(n === 'comment' ? files : doc).matchAll(new RegExp('<w:' + n + '\\b[^>]*w:id="(\\d+)"', 'g'))].map(
                m => m[1]
              )
            )
          ].length
      )
      await open(edited)
      out.edited = list()
      out.removed = C.removeComments(c => c.done || c.text === 'הערה באמצע מילה')
      const less = await save()
      out.leftInText = (await part(less, 'word/document.xml')).split('<w:commentReference').length - 1
      out.restSameAfterRemove = looks(await part(less, 'word/document.xml')) === looks(was)
      await open(less)
      out.less = list()

      await open(unpack(plain))
      add('c-first', find('הציורים'), find('הציורים') + 7, 'ראשונה במסמך')
      const first = await save()
      out.types = (await part(first, '[Content_Types].xml')).split('/word/comments').length - 1
      out.shapeKept = (await part(first, 'word/document.xml')).includes('prst="ellipse"')
      await open(first)
      out.first = list()
      return out
    },
    fixture('comments.docx'),
    fixture('parted.docx')
  )
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
