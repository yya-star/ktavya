// כותרות צד בימין או בשמאל (חיצוני/פנימי/ימין/שמאל) עם אפשרויות עיצוב, ומפריד הערות תורני כברירת מחדל
// (בעמודים ובתצוגת דפים בכתיבה); חלון עיצוב עם תצוגה מקדימה; ההגדרות נשמרות בחיבור גם בהחלפת תבנית.
const puppeteer = require('puppeteer-core')
;(async () => {
  const html = process.argv[2],
    shots = process.env.SHOTS
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud215-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const r = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand, commands } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const out = {}
    const { layoutDocument } = await import('ky/src/layout/layout.js')
    const { example } = await import('ky/src/doc/examples.js')
    const L = await import('ky/src/doc/notelook.js')
    const m = document.createElement('div')
    m.style.cssText = 'position:absolute;left:-30000px'
    document.body.append(m)
    const o = document.createElement('div')
    o.style.cssText = 'position:absolute;left:-60000px'
    document.body.append(o)
    const lay = async patch => {
      const e = example('sa')
      patch && patch(e.meta)
      // בשולחן ערוך אין קו כברירת מחדל (v357r) – כאן נבדק ציור כל סגנון, ולכן הסגנון הכללי נבחר גם לעימוד התורני
      e.meta.settings.toraniRule = L.ruleStyle(e.meta)
      o.replaceChildren()
      const res = await layoutDocument(e.doc, e.meta, m, o)
      const pg = res.pages[0]
      const mg = pg.querySelector('.flow-margin'),
        pr = pg.getBoundingClientRect(),
        mr = mg.getBoundingClientRect(),
        sh = pg.querySelector('.margin-group .flow-note')
      return {
        rule: pg.dataset.rule,
        side: mg.dataset.side,
        marginOnLeft: mr.left - pr.left < pr.right - mr.right,
        cls: sh ? [...sh.classList].filter(c => /^sh/.test(c)).join(' ') : null,
        weight: sh && getComputedStyle(sh).fontWeight,
        align: sh && getComputedStyle(sh).textAlign,
        border: sh && getComputedStyle(sh).borderRightWidth !== '0px',
        sep: getComputedStyle(pg.querySelector('.flow-notesbox>.flow-band'), '::before').content
      }
    }
    out.default = await lay()
    out.inner = await lay(m => {
      m.settings.sideHead = { side: 'inner', look: 'rule', bold: true, align: 'text' }
      m.settings.noteRule = 'thickthin'
    })
    out.right = await lay(m => {
      m.settings.sideHead = { side: 'right', look: 'box' }
    })
    out.left = await lay(m => {
      m.settings.sideHead = { side: 'left', look: 'orn', color: 'sys' }
    })
    out.oldPwSep = await lay(m => {
      m.settings.pwSep = 'dots'
    })
    out.lists = {
      rules: L.RULE_STYLES.map(x => x[0]),
      places: L.SIDE_PLACES.map(x => x[0]),
      looks: L.SIDE_LOOKS.map(x => x[0])
    }
    // חלון עיצוב: שינוי חי וביטול
    runCommand('side_style')
    await w(300)
    const dlg = document.querySelector('.dlg')
    out.dialog = {
      title: dlg.querySelector('h2').textContent,
      preview: !!dlg.querySelector('.shp-page .shp-margin .sh'),
      selects: [...dlg.querySelectorAll('select[aria-label]')].map(s => s.getAttribute('aria-label'))
    }
    const set = (lab, v) => {
      const s = dlg.querySelector(`select[aria-label="${lab}"]`)
      s.value = v
      s.dispatchEvent(new Event('change'))
    }
    set('מיקום כותרות הצד', 'right')
    set('צורת כותרות הצד', 'round')
    set('סגנון מפריד ההערות', 'orn')
    out.dialog.live = [
      app.meta.settings.sideHead.side,
      app.meta.settings.sideHead.look,
      app.meta.settings.noteRule,
      dlg.querySelector('.shp-margin').dataset.side,
      dlg.querySelector('.shp-page').dataset.rule
    ]
    window.__shot1 = true
    await w(50)
    return out
  })
  if (shots) await p.screenshot({ path: shots + '/v215-dialog.png' })
  const r2 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand, commands } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const out = {}
    ;[...document.querySelectorAll('.dlg-foot .btn')].find(x => x.textContent === 'ביטול').click()
    await w(150)
    out.cancelled = [app.meta.settings.sideHead, app.meta.settings.noteRule]
    runCommand('side_place_right')
    out.cmdActive = commands.get('side_place_right').active() && !commands.get('side_place_outer').active()
    runCommand('pw_sep_double')
    out.sepActive = commands.get('pw_sep_double').active()
    // בהחלפת תבנית ההגדרות נשמרות
    app.ui.setTemplate('regular')
    await w(300)
    out.afterTemplate = [app.meta.settings.sideHead.side, app.meta.settings.noteRule]
    runCommand('pw_sep_torah')
    // תצוגת דפים בכתיבה: כותרת צד בימין, מפריד תורני
    const { schema } = await import('ky/src/doc/schema.js')
    const { newId } = await import('ky/src/util.js')
    const N = schema.nodes
    const t = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
    const doc = N.doc.create(null, [
      N.paragraph.create({ id: newId() }, [
        schema.text(t.repeat(3)),
        N.note.create({ id: newId('n'), sys: 's6' }, schema.text('כותרת צד')),
        schema.text(t),
        N.note.create({ id: newId('n'), sys: 's1' }, schema.text('ביאור קצר'))
      ])
    ])
    const { makeTab, addTab } = await import('ky/src/io/fileops.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const meta = newDocMeta('בדיקה')
    meta.settings.sideHead = { side: 'right', look: 'tab' }
    addTab(makeTab(doc, meta))
    app.ui.setView('write')
    await w(500)
    app.ui.writeLayout('pages')
    await w(1500)
    const mg = document.querySelector('.pw-margin'),
      paper = mg.parentElement.getBoundingClientRect(),
      mr = mg.getBoundingClientRect()
    out.pw = {
      side: mg.dataset.side,
      onRight: mr.right >= paper.right - 2,
      sides: mg.querySelectorAll('.pw-side .sh-tab').length,
      sep: document.querySelector('.pw-sep')?.dataset.k
    }
    app.meta.settings.sideHead.side = 'outer'
    app.metaChanged()
    await w(1500)
    out.pw.outer = document.querySelector('.pw-margin').dataset.side
    out.errors = app.errors.length
    return out
  })
  if (shots) await p.screenshot({ path: shots + '/v215-pagewrite.png' })
  console.log(JSON.stringify({ ...r, ...r2 }, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
