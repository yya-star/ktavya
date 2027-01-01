// כתיבה בתוך הביאורים שעל הדף, בעימוד של משנה ברורה: לחיצה, הקלדה שנראית מיד, חצים בין ביאורים ברצף, סימון, Esc,
// ביאור חדש, ביאור בתוך ביאור וההגדרה שמחזירה את החלונית. הכול במקשים אמיתיים, בפרופיל דפדפן נקי
const puppeteer = require('puppeteer-core'),
  path = require('path')
const html = process.argv[2]
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: path.join(require('os').tmpdir(), 'ud422-' + Date.now())
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await p.setViewport({ width: 1400, height: 1000 })
  await p.goto('file://' + html, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror', { timeout: 60000 })
  await wait(1500)
  await p.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js'),
      { schema: S } = await import('ky/src/doc/schema.js'),
      model = await import('ky/src/doc/model.js'),
      { runCommand } = await import('ky/src/commands.js')
    const N = S.nodes,
      T = 'ענף ועלה בגינה ליד שער ירוק ופרח קטן על אבן לבנה בדרך אל הנחל '
    const note = (id, sys, ...c) =>
      N.note.create(
        { id, sys },
        c.map(x => (typeof x === 'string' ? S.text(x) : x))
      )
    const meta = model.newDocMeta('בדיקה')
    meta.settings.printLayout = false
    model.switchTemplate(meta, 'mb')
    const [first, second] = meta.layout.sections.filter(s => s.systems.length).map(s => s.systems[0])
    const block = i =>
      N.paragraph.create({ id: 'p' + i }, [
        S.text(T),
        note('a' + i, first, 'ראשון ' + T + T),
        S.text(T),
        note('b' + i, first, 'קצר'),
        S.text(T),
        note('c' + i, second, 'שער ', note('d' + i, second, 'פנימי'), T)
      ])
    F.addTab(F.makeTab(N.doc.create(null, [0, 1, 2].map(block)), meta))
    runCommand('view_onpage')
  })
  /** העמודים מציגים את המסמך שבעורך */
  const settled = async () => {
    await p.waitForFunction(
      async () => {
        const { services } = await import('ky/src/ctx/services.js'),
          { docState } = await import('ky/src/ctx/doc.js')
        return (
          !services.pv.state.running &&
          services.pv.onPage.shown === docState.view.state.doc &&
          !services.pv.onPage.since.length &&
          services.pv.state.laidDoc === docState.view.state.doc &&
          document.querySelectorAll('.pages-wrap .flow-note').length > 5
        )
      },
      { polling: 100, timeout: 60000 }
    )
    await wait(150)
  }
  await settled()

  /** איפה כותבים, ומה רואים בעמוד. gap – המרחק של הסמן מהמקום של אותה אות בעמוד */
  const now = () =>
    p.evaluate(async () => {
      const { docState } = await import('ky/src/ctx/doc.js'),
        { selectionNow } = await import('ky/src/ui/pages/onpagenotes.js')
      const nv = docState.activeInner,
        sel = selectionNow(),
        caret = document.querySelector('.op-caret'),
        q = caret.getBoundingClientRect(),
        t = document.elementsFromPoint(q.left + 1, (q.top + q.bottom) / 2)
      const drawn = [...document.querySelectorAll(`.pages-wrap .flow-note[data-nid="${nv?.node.attrs.id}"]`)]
      return {
        note: nv ? nv.node.attrs.id : null,
        onPage: !!nv?.onPage,
        panel: !!document.querySelector('.note-panel.open'),
        at: nv ? nv.innerView.state.selection.head : docState.view.state.selection.head,
        end: nv ? nv.node.content.size : null,
        focus: !!document.activeElement.closest(nv ? '.note-editor' : '.ProseMirror'),
        caret: caret.style.display === 'block',
        inNotes: t.some(e => e.closest('.flow-notesbox')),
        text: docState.view.state.doc.textBetween(sel.from, sel.to, '|', '#'),
        marked: document.querySelectorAll('.op-sel').length > 0,
        y: Math.round(q.top),
        drawn: drawn.map(e => e.textContent).join('')
      }
    })
  const short = ({ note, onPage, panel, focus, caret, inNotes }) => ({ note, onPage, panel, focus, caret, inNotes })
  const press = async key => {
    await p.keyboard.press(key)
    await wait(150)
    return now()
  }
  const o = {}
  /** הנקודה שלפני המילה בביאור שבעמוד */
  const spot = (id, word) =>
    p.evaluate(
      (id, word) => {
        const hosts = [...document.querySelectorAll(`.pages-wrap .flow-note[data-nid="${id}"]`)]
        hosts[0].scrollIntoView({ block: 'center' })
        for (const h of hosts) {
          const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT)
          while (w.nextNode()) {
            const k = w.currentNode.data.indexOf(word)
            if (k < 0) continue
            const r = document.createRange()
            r.setStart(w.currentNode, k)
            r.setEnd(w.currentNode, k + 1)
            const q = r.getBoundingClientRect()
            return [q.right - 1, (q.top + q.bottom) / 2]
          }
        }
      },
      id,
      word
    )
  const click = async (id, word, more) => {
    const [x, y] = await spot(id, word)
    await p.mouse.click(x, y, more)
    await wait(200)
  }

  // לחיצה בתוך המשנה ברורה והקלדה: נראית מיד, לפני העימוד
  await click('a1', 'בגינה')
  const clicked = await now()
  o.click = [short(clicked), clicked.at === 'ראשון ענף ועלה '.length]
  await p.keyboard.type('חדש ')
  const typed = await now()
  o.typed = [typed.drawn.includes('ועלה חדש בגינה'), typed.at - clicked.at, typed.caret]
  await settled()
  const laid = await now()
  o.laid = [laid.drawn.includes('ועלה חדש בגינה'), laid.at === typed.at, laid.focus, laid.onPage]
  for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace')
  await settled()
  o.erased = (await now()).drawn.includes('ועלה בגינה')

  // חצים: שורה למטה ושורה למעלה, ומביאור לביאור
  let last = await now(),
    seen = [last.note]
  for (let i = 0; i < 5; i++) {
    const next = await press('ArrowDown')
    if (next.y > last.y) seen.push(next.note)
    last = next
  }
  o.down = seen
  o.up = (await press('ArrowUp')).y < last.y
  await click('b1', 'קצר')
  await press('End')
  const end = await now(),
    left = await press('ArrowLeft'),
    right = await press('ArrowRight')
  o.side = [
    [end.note, end.at],
    [left.note, left.at],
    [right.note, right.at]
  ]

  // סימון: לחיצה כפולה, Shift וגרירה אל מחוץ לביאור
  await click('a1', 'בגינה', { clickCount: 2 })
  const word = await now()
  o.word = [word.text, word.marked]
  await click('a1', 'בגינה')
  await p.keyboard.down('Shift')
  await press('End')
  await p.keyboard.up('Shift')
  o.line = (await now()).text.startsWith('בגינה')
  const [x, y] = await spot('a1', 'בגינה'),
    [x2, y2] = await spot('c1', 'ועלה')
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move((x + x2) / 2, y2, { steps: 3 })
  await p.mouse.move(x2, y2, { steps: 3 })
  await p.mouse.up()
  await wait(200)
  const dragged = await now()
  o.dragged = [dragged.note, dragged.text.length > 3]

  // Esc חוזר לגוף, אחרי הציון; לחיצה בגוף סוגרת את הביאור
  o.esc = short(await press('Escape'))
  await p.keyboard.type('בגוף ')
  await settled()
  o.body = await p.evaluate(async () => {
    const { docState } = await import('ky/src/ctx/doc.js')
    return docState.view.state.doc.child(1).textContent.includes('בגוף ')
  })

  // ביאור חדש: נכתב על הדף מיד אחרי העימוד, וביאור ריק שנסגר נמחק
  const create = () =>
    p.evaluate(async () => {
      const { createNote } = await import('ky/src/editor/notes/create.js'),
        { docState } = await import('ky/src/ctx/doc.js')
      createNote(docState.view, docState.meta.layout.sections.find(s => s.systems.length).systems[0])
    })
  const count = () => p.evaluate(() => document.querySelectorAll('.pages-wrap .nmark').length)
  const before = await count()
  await create()
  await settled()
  const fresh = await now()
  o.fresh = [{ ...short(fresh), note: !!fresh.note }, (await count()) - before]
  await p.keyboard.type('ביאור חדש')
  await settled()
  o.freshText = (await now()).drawn.includes('ביאור חדש')
  await press('Escape')
  await create()
  await settled()
  await press('Escape')
  await settled()
  o.empty = (await count()) - before

  // לחיצה על הציון עוברת לביאור; ביאור פנימי נפתח בחלונית
  const mark = id =>
    p.evaluate(id => {
      const m = document.querySelector(`.pages-wrap .nmark[data-nid="${id}"]`)
      m.scrollIntoView({ block: 'center' })
      const r = m.getBoundingClientRect()
      return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]
    }, id)
  await p.mouse.click(...(await mark('a0')))
  await wait(300)
  o.mark = short(await now())
  await p.evaluate(async () => {
    const { openNoteById } = await import('ky/src/editor/notes.js')
    openNoteById('d1')
  })
  await wait(300)
  const nested = await now()
  o.nested = [nested.note, nested.onPage, nested.panel]
  await press('Escape')
  await press('Escape')

  // ההגדרה: בחלונית הצפה, כמו קודם
  await p.evaluate(async () => {
    ;(await import('ky/src/ctx/prefs.js')).userPrefs.prefs.notesOnPage = false
  })
  await click('a1', 'בגינה')
  const panel = await now()
  o.panel = [panel.note, panel.onPage, panel.panel]
  o.errors = errors
  console.log(JSON.stringify(o, null, 1))
  await b.close()
})()
