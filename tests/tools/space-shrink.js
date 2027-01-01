// מדידה, לא בדיקה: כיווץ רווחים (spaceShrink) כבוי מול פועל, על העימוד כמו בהתקנה חדשה. הדוח: docs/log/2027-01-01-space-shrink.md
// usage: node space-shrink.js <KtavYad.html> [<תיקייה לצילומים>]      (CHROME=<נתיב> לשינוי)
// הגופנים ארוזים בתוכנה, ולכן השורות והעמודים לא תלויים בגופני המחשב; הזמנים כן תלויים במחשב.
const fs = require('fs'),
  path = require('path')
const puppeteer = require(path.join(__dirname, '..', 'chrome', 'node_modules', 'puppeteer-core'))
const [html, shots] = process.argv.slice(2)
if (!html) throw Error('usage: node space-shrink.js <KtavYad.html> [<dir>]')

// רץ בתוך הדף
async function prepare() {
  const { app } = await import('ky/src/ctx.js'),
    { layoutDocument } = await import('ky/src/layout/layout.js'),
    { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js'),
    { schema: S } = await import('ky/src/doc/schema.js')
  await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
  const host = css => {
    const e = document.createElement('div')
    e.style.cssText = css
    document.body.append(e)
    return e
  }
  const measure = host('position:absolute;left:-30000px;top:0'),
    out = host('position:absolute;left:0;top:0;z-index:99999;background:#fff')

  // ---- מסמכים ממילים אקראיות, באורכים של טקסט רגיל ----
  const LENGTHS = [2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 7, 8],
    LETTERS = 'אבגדהוזחטילמנסעפצקרשת'
  const makeDoc = seed => {
    let ids = 0
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      pick = list => list[Math.floor(rnd() * list.length)],
      word = () => Array.from({ length: pick(LENGTHS) }, () => pick(LETTERS)).join(''),
      words = n => Array.from({ length: Math.ceil(n) }, word).join(' ')
    const note = (sys, n) => S.nodes.note.create({ id: 'n' + ++ids, sys }, S.text(words(3) + '. ' + words(n)))
    const parts = []
    for (let i = 0; i < 90; i++) {
      if (i % 15 === 0) parts.push(S.nodes.heading.create({ id: 'h' + ++ids, level: 2 }, S.text(words(3))))
      const inside = []
      for (let k = 0; k < 2 + (i % 3); k++) {
        inside.push(S.text(words(12 + rnd() * 30)))
        if (rnd() < 0.8) inside.push(note('s1', 5 + rnd() * 45))
        if (rnd() < 0.5) inside.push(note('s2', 5 + rnd() * 35))
        if (rnd() < 0.2) inside.push(note('s3', 3 + rnd() * 12))
        inside.push(S.text(' '))
      }
      inside.push(S.text(words(4 + rnd() * 9)))
      parts.push(S.nodes.paragraph.create({ id: 'p' + ++ids }, inside))
    }
    return S.nodes.doc.create(null, parts)
  }

  const metaOf = (template, columns) => {
    const meta = newDocMeta('מדידה')
    switchTemplate(meta, template)
    meta.settings.printLayout = false
    meta.layout.body.columns = columns
    return meta
  }
  const ctx = document.createElement('canvas').getContext('2d'),
    range = document.createRange()
  // רוחב כל רווח בשורות המיושרות, לעומת הרוחב הרגיל שלו
  const fonts = new Set()
  const read = lines => {
    const o = { lines: 0, justified: 0, over15: 0, over2: 0, over3: 0, squeezed: 0, least: 9, wide: 0 }
    for (const ln of lines) {
      o.lines++
      const box = ln.getBoundingClientRect(),
        run = ln.classList.contains('run')
      range.selectNodeContents(ln)
      if ([...range.getClientRects()].some(b => b.width && (b.left < box.left - 0.5 || b.right > box.right + 0.5)))
        o.wide++
      if (getComputedStyle(ln).textAlignLast !== 'justify') continue
      const base = run ? 0 : parseFloat(getComputedStyle(ln.parentElement).wordSpacing) || 0
      let sum = 0,
        count = 0
      const walk = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT)
      for (let n; (n = walk.nextNode());) {
        const cs = getComputedStyle(n.parentElement)
        if (n.data.trim()) fonts.add(cs.fontFamily.split(',')[0].replace(/"/g, ''))
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
        const full = ctx.measureText(' ').width + (parseFloat(cs.letterSpacing) || 0) + base
        for (let i = 0; i < n.data.length; i++) {
          if (n.data[i] !== ' ') continue
          range.setStart(n, i)
          range.setEnd(n, i + 1)
          const w = range.getBoundingClientRect().width
          if (!w) continue
          sum += w / full
          count++
          o.least = Math.min(o.least, w / full)
        }
      }
      if (!count) continue
      const mean = sum / count
      o.justified++
      if (mean < 0.995) o.squeezed++
      if (mean > 1.5) o.over15++
      if (mean > 2) o.over2++
      if (mean > 3) o.over3++
    }
    return o
  }
  const textOf = pages =>
    pages
      .map(p => [...p.querySelectorAll('.ln')].map(l => l.textContent).join(''))
      .join('')
      .replace(/\s/g, '').length

  const defaults = { ...app.prefs }
  window.shrinkRun = async ({ template, columns, seed, mode, times }) => {
    const doc = makeDoc(seed),
      meta = metaOf(template, columns)
    Object.assign(app.prefs, defaults, {
      spaceShrink: mode === 'shrink' ? 'on' : 'off',
      colLines: mode === 'plain' ? 'off' : 'on'
    })
    const ms = []
    let r
    for (let i = 0; i <= times; i++) {
      out.replaceChildren()
      const t = performance.now()
      r = await layoutDocument(doc, meta, measure, out, {})
      if (i) ms.push(performance.now() - t) // הראשון מחמם את הגופנים ואת הקוד
    }
    fonts.clear()
    const lines = r.pages.flatMap(p => [...p.querySelectorAll('.ln')]),
      body = read(lines.filter(l => l.closest('.blk'))),
      notes = read(lines.filter(l => !l.closest('.blk')))
    return {
      engine: r.engine,
      fallback: r.fallback || null,
      pages: r.pages.length,
      ms: Math.round(ms.sort((a, b) => a - b)[ms.length >> 1]),
      issues: r.issues.length,
      letters: textOf(r.pages),
      fonts: [...fonts],
      body,
      notes
    }
  }
  // העמוד השלישי: אחרי הפתיחה, ולפני הסוף
  window.shrinkPage = () => {
    const b = [...out.querySelectorAll('.page')][2].getBoundingClientRect()
    return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }
  }
  return { engine: defaults.layoutEngine, sides: defaults.linesSides, shrink: defaults.spaceShrink }
}

const CASES = [
  ['regular', 1],
  ['regular', 2],
  ['mb', 1],
  ['mb', 2],
  ['friedman', 1],
  ['nehardea', 1]
]
const SEEDS = [11, 222, 3333],
  MODES = ['off', 'plain', 'shrink']
;(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    protocolTimeout: 900000
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: shots ? 2 : 1 })
  await page.goto('file://' + path.resolve(html))
  await new Promise(r => setTimeout(r, 2500))
  const result = { chrome: await browser.version(), defaults: await page.evaluate(prepare), rows: [] }
  for (const [template, columns] of CASES)
    for (const mode of MODES) {
      if (mode === 'plain' && columns === 1) continue // השבירה המאוזנת פועלת רק בטורי הגוף
      for (const seed of SEEDS) {
        const row = { template, columns, mode, seed }
        Object.assign(row, await page.evaluate(a => window.shrinkRun(a), { ...row, times: 5 }))
        result.rows.push(row)
        console.error(template, columns, mode, seed, row.pages, row.ms)
        if (!shots || seed !== SEEDS[0]) continue
        fs.mkdirSync(shots, { recursive: true })
        const clip = await page.evaluate(() => window.shrinkPage())
        await page.screenshot({
          path: path.join(shots, `${template}-${columns}-${mode}.png`),
          clip,
          captureBeyondViewport: true
        })
      }
    }
  await browser.close()
  console.log(JSON.stringify(result, null, 1))
})()
