// Enter במסמך Word: הפסקה החדשה נשמרת כמו זו שלפניה, כמו ב־Word – הכיוון, היישור, הגודל של סוף הפסקה ועיצוב האותיות – בלי השינוי
// במעקב שלה, וסוף המקטע עובר אליה. פסקה בלי מאפיינים נשארת כך גם כשמחלקים אותה, ופסקה בעיצוב אחר אינה הופכת מימין לשמאל.
// usage: node v434enterword.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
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
    async data => {
      const { app } = await import('ky/src/ctx.js'),
        F = await import('ky/src/io/fileops.js'),
        { TextSelection } = await import('prosemirror-state'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js'),
        { zipSync, strToU8 } = await import('fflate')
      const source = Uint8Array.from(atob(data), c => c.charCodeAt(0)),
        read = zipParts(source.slice().buffer),
        files = {}
      for (const name of read.names()) files[name] = await read(name, true)
      const para = (ppr, text, inside = '') => `<w:p>${ppr}<w:r>${inside}<w:t>${text}</w:t></w:r></w:p>`,
        change = 'w:id="70" w:author="a" w:date="2026-01-01T00:00:00Z"',
        body =
          para('', 'plain english text') +
          para(
            '<w:pPr><w:jc w:val="both"/><w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:pPr>',
            'big english text',
            '<w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr>'
          ) +
          para('<w:pPr><w:bidi/><w:rPr><w:rtl/></w:rPr></w:pPr>', 'פסקה בעברית כאן', '<w:rPr><w:rtl/></w:rPr>') +
          para(
            `<w:pPr><w:jc w:val="center"/><w:rPr><w:sz w:val="30"/></w:rPr><w:pPrChange ${change}><w:pPr><w:jc w:val="left"/></w:pPr></w:pPrChange></w:pPr>`,
            'changed english text'
          ) +
          para(
            '<w:pPr><w:rPr><w:b/></w:rPr><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:cols w:space="708"/></w:sectPr></w:pPr>',
            'section english text'
          ) +
          para('', 'last english text')
      const xml = new TextDecoder().decode(files['word/document.xml'])
      files['word/document.xml'] = strToU8(
        xml.replace(/(<w:body>)[\s\S]*?(<w:sectPr\b(?:(?!<w:sectPr\b)[\s\S])*<\/w:body>)/, (_, a, z) => a + body + z)
      )
      const bytes = zipSync(files)
      const xmlOf = (/** @type {Element | null} */ el) =>
        el ? new XMLSerializer().serializeToString(el).replace(/ xmlns:\w+="[^"]*"/g, '') : ''
      /** המאפיינים של הפסקאות, ושל האותיות הראשונות בהן, בקובץ שנשמר */
      const saved = async () => {
        const made = (await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)).bytes,
          text = new TextDecoder().decode(await zipParts(made.slice().buffer)('word/document.xml', true)),
          doc = new DOMParser().parseFromString(text, 'application/xml')
        return [...doc.getElementsByTagName('w:body')[0].children]
          .filter(el => el.nodeName === 'w:p')
          .map(el => {
            const ppr = el.firstElementChild?.nodeName === 'w:pPr' ? el.firstElementChild : null
            return [
              [...el.getElementsByTagName('w:t')].map(t => t.textContent).join(''),
              xmlOf(ppr),
              xmlOf(el.querySelector(':scope > *|r > *|rPr'))
            ]
          })
      }
      const enter = async (text, off, more) => {
        await F.openWord(new File([bytes], 'מסמך.docx'))
        let at = -1
        app.view.state.doc.descendants((n, pos) => {
          if (n.isTextblock && n.textContent === text) at = pos + 1
        })
        const { view } = app
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + (off ?? text.length))))
        const key = () =>
          view.someProp('handleKeyDown', f =>
            f(view, new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }))
          )
        key()
        more?.(view, key)
        const all = await saved(),
          i = all.findIndex(([t]) => t === text.slice(0, off ?? text.length))
        return all.slice(i, i + (more ? 3 : 2))
      }
      const align = (/** @type {any} */ view) => {
        const { $from } = view.state.selection
        view.dispatch(view.state.tr.setNodeMarkup($from.before(), null, { ...$from.parent.attrs, align: 'center' }))
      }
      return {
        end: await enter('plain english text'),
        middle: await enter('plain english text', 5),
        start: await enter('plain english text', 0),
        twice: await enter('big english text', null, (_, key) => key()),
        big: await enter('big english text'),
        typed: await enter('big english text', null, view => view.dispatch(view.state.tr.insertText('more'))),
        hebrew: await enter('פסקה בעברית כאן'),
        changed: await enter('changed english text'),
        section: await enter('section english text'),
        otherLook: await enter('plain english text', null, align),
        hebrewOtherLook: await enter('plain english text', null, view => {
          view.dispatch(view.state.tr.insertText('שלום'))
          align(view)
        })
      }
    },
    fs.readFileSync(path.join(__dirname, '../shared/notes-foreign.docx')).toString('base64')
  )
  console.log(JSON.stringify({ ...out, errors }, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack || e).slice(0, 400) }))
  process.exit(1)
})
