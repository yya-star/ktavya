// תוכן עניינים במסמך Word בלי המפעיל (tests/fixtures/wordmode/make_toc.py): מה נכנס לפי מתגי השדה, השורות שומרות על הצורה
// שהייתה, שאר הקובץ לא משתנה, וביטול והסרה. מספרי העמודים נבדקים ב־v433tocpages. usage: node v433wordtoc.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const file = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/toc.docx')).toString('base64')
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
  const out = await p.evaluate(async data => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { runCommand } = await import('ky/src/commands.js'),
      { updateWordToc, removeWordToc, wordTocOptions } = await import('ky/src/commands/wordtoc.js'),
      { findTocs } = await import('ky/src/word/wordmode/tocRows.js'),
      { tocSwitches, pageLabel } = await import('ky/src/word/wordmode/tocEntries.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js'),
      out = {}
    await F.openWord(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], 'מסמך.docx'))
    const rows = () => {
      const { doc } = app.view.state,
        list = []
      for (const t of findTocs(doc, app.tab.wordPkg))
        doc.nodesBetween(t.from, t.to, n => {
          if (n.isTextblock) list.push(n.textContent)
          return !n.isTextblock
        })
      return list
    }
    const save = async () => {
      const { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)
      return new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))
    }
    const toast = () => [...document.querySelectorAll('.toast')].at(-1)?.textContent
    const before = app.view.state.doc,
      xml = await save()
    out.old = rows()
    // מספור הכותרות: הפסקה הריקה שבסוף המקטע אינה נספרת
    out.labels = before.children.map(n => (n.attrs.wl || '').split('|')[1]).filter(Boolean)
    out.options = wordTocOptions()
    out.noEngine = [await updateWordToc(), toast()]
    out.done = await updateWordToc({ pages: false, depth: 3 })
    out.rows = rows()
    const now = await save()
    out.field = /<w:instrText[^>]*>([^<]*TOC[^<]*)</.exec(now)[1]
    out.row = /<w:p>(?:(?!<\/w:p>).)*1\.1\.1.*?<\/w:p>/.exec(now)[0].replace(/_Ref[^"]*/g, '_Ref#')
    // אחרי תוכן העניינים השתנו רק סימניות של כותרות שלא היו להן
    const rest = x => x.slice(x.lastIndexOf('<w:p', x.indexOf('דברי הקדמה')))
    out.rest =
      rest(now).replace(/<w:bookmark(?:Start|End)\b[^>]*>/g, '') ===
      rest(xml).replace(/<w:bookmark(?:Start|End)\b[^>]*>/g, '')
    await runCommand('undo')
    out.undone = app.view.state.doc.eq(before)
    out.removed = [await removeWordToc(), rows().length, app.view.state.doc.children.map(n => n.textContent)]
    out.none = [await updateWordToc(), toast()]
    // בתוך פקד תוכן, עם סוף השדה בפסקה משלו ובשורה האחרונה: השורות החדשות נשארות בפקד, גם בעדכון חוזר ואחרי ביטול
    const { zipSync, strToU8 } = await import('fflate'),
      read = zipParts(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer),
      parts = {}
    for (const name of read.names()) parts[name] = await read(name, true)
    const main = new TextDecoder().decode(parts['word/document.xml']),
      toc = main.match(/<w:p>.*?<\/w:p>/gs).slice(1, 4),
      end = /<w:r><w:fldChar.*<\/w:r>/.exec(toc[2])[0]
    const inside = xml => {
      const root = new DOMParser().parseFromString(xml, 'application/xml'),
        box = root.getElementsByTagName('w:sdt'),
        content = box[0]?.getElementsByTagName('w:sdtContent')[0],
        kinds = el => [...el.getElementsByTagName('w:fldChar')].map(c => c.getAttribute('w:fldCharType')[0]).join('')
      return [box.length, content.children.length, kinds(content) === kinds(root)]
    }
    out.control = []
    for (const rows of [toc, [toc[0], toc[1].replace(/<\/w:p>$/, () => end + '</w:p>')]]) {
      const box = `<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr><w:sdtContent>${rows.join('')}</w:sdtContent></w:sdt>`,
        document = strToU8(main.replace(toc.join(''), () => box))
      await F.openWord(new File([zipSync({ ...parts, 'word/document.xml': document })], 'פקד.docx'))
      const steps = [inside(await save())]
      for (const depth of [3, 1]) {
        await updateWordToc({ pages: false, depth })
        steps.push(inside(await save()))
      }
      await runCommand('undo')
      await runCommand('undo')
      steps.push(inside(await save()))
      out.control.push(steps.map(x => x.join(' ')))
    }
    // אחרי סוף השדה, באותה פסקה, עומדים טקסט ושדה נוסף. הם נשארים
    {
      const code = t => `<w:r><w:instrText xml:space="preserve">${t}</w:instrText></w:r>`,
        char = t => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`,
        more = `<w:r><w:t>אחרי השדה</w:t></w:r>${char('begin')}${code(' XE "ענן" ')}${char('end')}`,
        document = strToU8(main.replace(toc[2], () => toc[2].replace(/<\/w:p>$/, () => more + '</w:p>')))
      await F.openWord(new File([zipSync({ ...parts, 'word/document.xml': document })], 'אחרי.docx'))
      const done = await updateWordToc({ pages: false }),
        xml = await save()
      out.after = [done, rows().length, xml.includes('אחרי השדה'), xml.includes('XE "ענן"')]
    }
    // מתגים: סגנונות שנבחרו, טווח רמות, ומה שאין לו כאן תשובה
    out.switches = [
      ' TOC \\o "2-4" \\h \\t "סגנון א;2,ב;3" ',
      ' TOC \\n 2-3 ',
      ' TOC \\h \\z \\c "איור" ',
      ' TOC \\b קטע '
    ]
      .map(tocSwitches)
      .map(s => s && { ...s, t: [...s.t] })
    // מעבר מקטע שנוסף כאן בסוף תוכן העניינים נשאר בו אחרי עדכון והסרה, ומספר העמוד לפי המקטעים שעכשיו
    {
      const { TextSelection } = await import('prosemirror-state'),
        { tocEntriesOf, stylesOf } = await import('ky/src/word/wordmode/tocEntries.js'),
        { sectionsOf } = await import('ky/src/word/wordmode/sectionList.js')
      await F.openWord(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], 'מקטעים.docx'))
      const v = app.view,
        list = () => sectionsOf(v.state.doc, app.tab.wordPkg, app.meta),
        styles = stylesOf(
          await zipParts(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer)('word/styles.xml', true).then(x =>
            new TextDecoder().decode(x)
          )
        ),
        state = async () => [
          list().map(s => [s.node?.textContent.slice(0, 12), s.xml.includes('continuous')]),
          ((await save()).match(/<w:sectPr\b/g) || []).length,
          tocEntriesOf(v.state.doc, app.meta, app.tab.wordPkg, styles, tocSwitches(' TOC \\o "1-3" ')).map(
            e => e.section
          )
        ],
        toc = findTocs(v.state.doc, app.tab.wordPkg)[0]
      await save()
      out.sections = { was: await state() }
      v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(toc.to - 1), -1)))
      runCommand('section_cont')
      out.sections.added = await state()
      await new Promise(r => setTimeout(r, 700)) // צעד ביטול נפרד
      await updateWordToc({ pages: false, depth: 2 })
      out.sections.updated = await state()
      runCommand('undo')
      out.sections.undone = await state()
      await removeWordToc()
      out.sections.removed = await state()
    }
    out.numbers = ['', 'w:fmt="lowerRoman"', 'w:fmt="hebrew1"', 'w:start="3"'].map(a =>
      pageLabel(4, `<w:pgNumType ${a}/>`)
    )
    return out
  }, file)
  console.log(JSON.stringify({ ...out, errors }))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 400) }))
  process.exit(1)
})
