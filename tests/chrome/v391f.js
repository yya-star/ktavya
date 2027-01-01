// שילובים של הגדרות המפרשים (זרע קבוע): בכל אחד העימוד במנוע השורות, בלי תקלה, בלי חפיפה ובתוך הדף,
// ואחרי עריכה הוא זהה לעימוד מההתחלה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { groupsOf, joinPair, startGroups } = await import('ky/src/doc/notegroups.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const { prefs } = app,
  was = { ...prefs },
  CASES = 60
let seed = 0
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const upTo = n => Math.floor(random() * n),
  pick = list => list[upTo(list.length)],
  chance = p => upTo(100) < p
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' '),
  words = n => Array.from({ length: n }, () => pick(VOC)).join(' ')
const host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;top:0;left:0;z-index:99999'
document.body.append(host, out)

function choose(L) {
  if (chance(25)) return // התבנית כמו שהיא
  if (chance(60)) startGroups(L)
  const free = (L.groups && groupsOf(L).filter(g => g.length === 1)) || []
  if (free.length > 1 && chance(50)) joinPair(L, free[0][0].id, free[1][0].id)
  for (const s of L.sections) {
    if (!s.systems.length) continue
    const set = (k, v, p = 25) => chance(p) && (s[k] = v)
    set('columns', 1 + upTo(3))
    set('runIn', chance(50), 50)
    set('noteGap', upTo(8))
    set('startLines', 2 + upTo(6))
    set('joinSame', true)
    set('firstIndent', upTo(4) - 1)
    set('points', pick(['nikud', 'none']))
    set('colGap', 2 + upTo(12))
    set('colRule', true)
    set('titleSize', 8 + upTo(8))
    set('showTitle', chance(60), 50)
    set('lastCenter', pick([true, 'run']), 20)
    set('indent2', pick([true, 'label']), 30)
    set('lead', pick(['until', 'words', 'none']), 40)
    set('wordSpace', 80 + upTo(60))
    set('fontSize', 6 + upTo(6))
    set('crown', upTo(7), 15)
    set('soloWrap', true, 30)
    set('catchword', true, 40)
    if (s.position === 'margin') set('marginSide', pick(['inner', 'outer']), 50)
  }
  // בשול של "דף גמרא" (20 מ״מ) מילה באות גדולה או בהזחה רחבה מהטור: מי שבוחר כך מרחיב את השול
  const roomy = s => s.position === 'margin' && (s.fontSize > 8 || s.indent2)
  if (L.page.inner === 20 && L.page.outer === 20 && L.sections.some(roomy)) L.page.inner = L.page.outer = 37
  if (chance(35)) L.body.opener = 2 + upTo(3)
  if (chance(20)) L.body.lastCenter = true
}
function content() {
  // הזחה שלילית יוצאת לשוליים בכוונה, ולכן אז אין הערות בשוליים
  const hangs = chance(40),
    systems = hangs ? ['s1', 's1', 's2'] : ['s1', 's1', 's2', 's2', 's3', 's4', 's6']
  const blocks = []
  let id = 0
  for (let b = 0, n = 2 + upTo(6); b < n; b++) {
    if (chance(30)) blocks.push(S.nodes.heading.create({ id: 'h' + b, level: 2 }, S.text('סימן')))
    const parts = []
    for (let i = 10 + upTo(110); i > 0; i--) {
      parts.push(S.text(pick(VOC) + ' '))
      if (!chance(8)) continue
      const sys = pick(systems)
      parts.push(S.nodes.note.create({ id: 'n' + id++, sys }, S.text(words(1 + upTo(chance(10) ? 400 : 50)))))
      if (chance(20)) parts.push(S.nodes.note.create({ id: 'n' + id++, sys }, S.text('בְּרֵאשִׁ֖ית')))
    }
    // הזחה תלויה ושלילית: ליד פירוש השורה לא נכנסת אליו
    const shape =
      hangs && chance(40)
        ? pick([{ firstIndent: -2 }, { firstIndent: -3, indent: 1 }, { indent: -1 }, { indentEnd: 2 }])
        : {}
    blocks.push(S.nodes.paragraph.create({ id: 'p' + b, ...shape }, parts))
  }
  return blocks
}
function clash(pages) {
  for (const [k, page] of pages.entries()) {
    const P = page.getBoundingClientRect(),
      boxes = [],
      walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
    for (let t; (t = walk.nextNode());) {
      if (!t.data.trim()) continue
      const range = new Range()
      range.selectNodeContents(t)
      for (const b of range.getClientRects()) {
        if (b.width < 6) continue
        if (b.bottom > P.bottom + 1 || b.left < P.left - 1 || b.right > P.right + 1) return 'outside ' + k
        boxes.push([b.left, b.top + b.height * 0.32, b.right, b.bottom - b.height * 0.32])
      }
    }
    boxes.sort((a, b) => a[1] - b[1])
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length && boxes[j][1] < boxes[i][3]; j++) {
        const [a, b] = [boxes[i], boxes[j]]
        if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 3 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1.5)
          return 'overlap ' + k
      }
  }
  return ''
}
const flat = r => r.pages.map(p => p.innerHTML).join('#'),
  docOf = blocks => S.nodes.doc.create(null, blocks)
const problems = []
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  for (let n = 0; n < CASES; n++) {
    seed = 7 + n * 104729
    const tpl = pick(['gemara', 'sa', 'mb', 'regular', 'nehardea', 'friedman']),
      meta = model.newDocMeta('א')
    model.switchTemplate(meta, tpl)
    choose(meta.layout)
    const blocks = content(),
      reuse = {}
    try {
      const r = await layoutDocument(docOf(blocks), meta, host, out, { reuse }),
        bad = r.engine === 'lines' ? clash(r.pages) : 'fallback ' + r.fallback
      if (bad) problems.push([n, tpl, bad])
      const k = blocks.findIndex(b => b.type.name === 'paragraph'),
        parts = blocks[k].children.slice()
      parts.splice(upTo(parts.length), upTo(3), S.text(words(1 + upTo(6)) + ' '))
      blocks[k] = S.nodes.paragraph.create(blocks[k].attrs, parts)
      const again = flat(await layoutDocument(docOf(blocks), meta, host, out, { reuse }))
      if (again !== flat(await layoutDocument(docOf(blocks), meta, host, out, {}))) problems.push([n, tpl, 'edit'])
    } catch (e) {
      problems.push([n, tpl, e.message])
    }
  }
} finally {
  host.remove()
  out.remove()
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
}
return { cases: CASES, problems }
