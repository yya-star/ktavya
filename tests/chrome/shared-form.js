// טופס העיצוב (source/src/shared/designform), ב־Node בלבד: נבנה בכל לשונית ובכל צורת דף בלי עורך ובלי מנוע, וכל שינוי
// בשדה מגיע להגדרות
const path = require('path'),
  { pathToFileURL } = require('url'),
  { miniDocument } = require('../shared/mini-dom.js')
const load = (...at) => import(pathToFileURL(path.join(__dirname, '..', '..', 'source', 'src', ...at)).href)
const named = (...list) => list.map(x => [x, 'שם ' + x])
const TABS = ['page', 'text', 'heads', 'notes', 'refs']

;(async () => {
  const { buildForm } = await load('shared', 'designform', 'form.js'),
    { createFields } = await load('shared', 'designform', 'fields.js'),
    { buildPlaces, pageOf } = await load('shared', 'designform', 'places.js'),
    { builder } = await load('shared', 'designform', 'dom.js'),
    groups = await load('doc', 'notegroups.js'),
    { shownChars, storedChars } = await load('doc', 'leadto.js')
  const section = (i, position, more) => ({
    ...{ id: 'x' + i, systems: ['s' + i], position, columns: 2, showTitle: true, lead: 'until', leadTo: '', lh: 1.3 },
    ...more
  })
  const layouts = {
    regular: [section(1, 'bottom'), section(2, 'bottom'), section(3, 'margin', { marginSide: 'inner' })],
    mb: [section(1, 'bottom'), section(2, 'bottom'), section(3, 'bottom')],
    gemara: [section(1, 'inner'), section(2, 'outer'), section(3, 'bottom')],
    parallel: [section(1, 'bottom'), section(2, 'bottom'), section(3, 'end')]
  }
  const o = { built: {}, empty: [] }
  const document = miniDocument(),
    picker = { field: (value, empty) => document.createElement('span') }

  const start = (template, more) => {
    const did = [],
      L = { template, body: {}, sections: structuredClone(layouts[template]) },
      root = document.createElement('div')
    const say = name =>
      function (...args) {
        did.push([name, ...args.map(x => x?.id || x)])
      }
    const settings = {
      values: {
        ...{
          template,
          paper: 'own',
          w: 170,
          h: 240,
          margin: 20,
          top: 20,
          bottom: 20,
          inner: 15,
          outer: 15,
          mirror: true
        },
        ...{
          header: 'doc',
          pageNum: '',
          pageNumFmt: 'daf',
          firstDaf: 2,
          cover: 'gate',
          font: '',
          size: 12,
          lh: 1.3,
          gap: 0
        },
        ...{ cols: 2, colGrid: true, paraNum: '', heads: {}, deco: '', side: {}, pages: {}, systems: {}, rule: '' },
        ...{ toc: 'start', tocDepth: 2, index: false, sources: true }
      },
      of: s => ({
        ...{ show: true, place: L.sections.find(x => x.systems[0] === s.id).position, mark: 'heb', font: '', size: 10 },
        ...{ cols: 1, lead: 'until', reset: 'none', rule: '', runIn: false, ink: false }
      }),
      key: s => s.id,
      ...Object.fromEntries(
        ['set', 'assign', 'setHead', 'setSystem', 'clearSystem', 'setSide', 'setPage', 'reset', 'arrange'].map(k => [
          k,
          say(k)
        ])
      )
    }
    const parts = {
      ...{ PAPERS: { A4: [210, 297] }, SPACING: { tight: ['צפוף', { lh: 1.3 }] } },
      HEAD: { font: '', size: 0, align: '', deco: '', num: '', start: 'page', drop: 0 },
      ...{ MARKS: named('heb', 'num'), HEAD_NUMS: named('', 'heb'), PARA_NUMS: named('', 'heb'), DECOS: named('line') },
      ...{ RULE_STYLES: named('line'), SIDE_PLACES: named('right'), SIDE_LOOKS: named('plain'), SIDE_ALIGN: named('') },
      ...{ SIDE_COLORS: named(''), SIDE_HEIGHTS: named('line'), STARTS: named('page'), indexHint: 'אין ערכים' },
      placesOf: () => named('bottom', 'inner', 'outer', 'margin', 'end'),
      layoutOf: () => L,
      keysOf: list => new Map(list.map((s, i) => ['x' + (i + 1), 'role' + i])),
      createFields: ui =>
        createFields(ui, {
          sectionOff: k => (k === 'colGap' ? 'לא כאן' : ''),
          shownChars,
          storedChars,
          RULE_STYLES: named('line')
        }),
      buildPlaces: (...args) => buildPlaces(groups, ...args),
      pageOf,
      ...more
    }
    const book = {
      ...{ page: null, base: { size: 12 }, marked: new Map() },
      systems: [1, 2, 3].map(i => ({ id: 's' + i, name: 'רושם – פירוש ' + i, count: 1 }))
    }
    buildForm(root, settings, book, picker, parts, {
      changed: again => did.push(['changed', !!again]),
      close: () => did.push(['close'])
    })
    return { root, did, L }
  }

  const labels = root => root.querySelectorAll('#fields label').map(l => l.firstChild.textContent)
  for (const template of Object.keys(layouts)) {
    const { root } = start(template)
    for (const t of TABS) {
      root.querySelector('#tab-' + t).click()
      const names = labels(root)
      ;(o.built[template] ||= []).push(names.length)
      if (!names.length || names.some(n => !n || /undefined|null/.test(n))) o.empty.push([template, t])
    }
    if (template === 'mb') o.notes = labels(root).length && (root.querySelector('#tab-notes').click(), labels(root))
  }

  // שינוי אחד נוגע בשדה אחד
  const { root, did, L } = start('regular')
  const change = (label, value) => {
    const input = root.querySelectorAll('#fields label').find(l => l.firstChild.textContent === label).childNodes[1]
    input.value = value
    input.fire('change')
  }
  root.querySelector('#tab-page').click()
  change('כותרת עליונה', 'auto')
  root.querySelector('#tab-notes').click()
  change('מקום', 'end')
  change('ריווח שורות', '1.5')
  change('עד אחד מהסימנים האלה', '.')
  root.querySelector('.done').click()
  o.did = did.splice(0)
  // סידור: המערכת השנייה עולה למעלה
  root
    .querySelectorAll('.place-tool')
    .find(b => b.getAttribute('aria-label') === 'למטה')
    .click()
  o.moved = [L.sections.map(s => s.id), did.map(d => d[0])]

  // תוכנה שההגדרות בה הן של החיבור עצמו: בלי "כמו במסמך", לשונית אחת, שדה מוסתר ושדה נעול
  const direct = start('regular', {
    direct: true,
    TABS: ['page'],
    hidden: ['cover'],
    locked: k => (k === 'header' ? 'למה' : '')
  }).root
  o.direct = {
    fields: labels(direct),
    asDoc: direct.querySelectorAll('#fields option').filter(x => x.value === 'doc').length,
    locked: direct
      .querySelectorAll('#fields label')
      .filter(l => l.childNodes[1].disabled)
      .map(l => [l.firstChild.textContent, l.title]),
    others: [direct.querySelectorAll('#tab-page').length, direct.querySelectorAll('footer').length]
  }

  const el = builder(document)
  o.safe = el('p', { title: undefined }, null, false, '', 'א').childNodes.length
  console.log(JSON.stringify(o, null, 1))
})()
