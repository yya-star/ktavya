// תצוגת העמודים: עימוד מתעדכן, ניווט, הדפסה
import { el, debounce, MM } from '../../util.js'
import { blockPosition } from './blockPosition.js'
import { installLooseMap } from './loosemap.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { fillMyOptions, currentTemplateKey } from '../dialogs/mylayouts.js'
import { templateName } from '../../doc/mylayout.js'
import { layoutDocument } from '../../layout/layout.js'
import { TextSelection } from 'prosemirror-state'
import { openNoteById, closeNote } from '../../editor/notes.js'
import { TEMPLATES, setBottomColumns } from '../../doc/model.js'
import { openLayoutProfiles } from './layoutprofiles.js'
import { editPrintedFragment } from './fragmentedit.js'
import { menu } from '../dom.js'
import { OnPage, onPageActive } from './onpage.js'
import { PRINT_TPL, PRINT_TPL_NAME, plPrintPages, BASIC_TPL, BASIC_TPL_NAME, plBasic } from './printlayout.js'
import { printRoot } from './pdfprint.js'
import { PrintPane, plPaneSheets } from './printpane.js'
import { alignBookPages, bookAlignBody } from './bookalign.js'
import { nearScreen, mountPages, drawNear, drawAll } from './linepages.js'
import { linesEngineOn } from '../../layout/choose.js'

const ONPAGE_OPT = '__onpage' // אפשרות "כתיבה על הדף" בבורר התבניות – לא תבנית

// חיבור גדול בחלונית העימוד: מעל מספר העמודים או הגודל – העימוד מתעדכן אחרי הפסקה ארוכה בכתיבה
const BIG_PANE_PAGES = 150,
  BIG_PANE_SIZE = 300000,
  BIG_PANE_WAIT = 5000,
  PAUSE_WAIT = 1500,
  // מנוע השורות מעמד רק את מה שהשתנה, ולכן די בהפסקה קצרה
  QUICK_WAIT = 300,
  QUICK_LAYOUT = 500,
  // הגבלה לעמוד שעל המסך בחיבור גדול – רק במנוע הקודם; מנוע השורות תמיד מעמד הכל. מכ־30 עמודים (כ־3,000 תווים לעמוד)
  PARTIAL_PAGES = 30,
  PARTIAL_SIZE = 90000,
  SCROLL_AHEAD = 12
const REFRESH_MODES = [
  ['auto', 'לפי המהירות: מיד, ובחיבור גדול במנוע הקודם – אחרי הפסקה'],
  ['change', 'מיד בכל שינוי'],
  ['pause', 'אחרי הפסקה בכתיבה'],
  ['save', 'בשמירה'],
  ['button', 'רק בלחיצה על ⟳']
]
const SCOPE_MODES = [
  ['visibleBig', 'כל החיבור, ובחיבור גדול – עד העמוד שעל המסך'],
  ['visible', 'עד העמוד שעל המסך'],
  ['all', 'כל החיבור']
]
export function createPageView(pane) {
  const head = el('div', { class: 'pages-head' })
  const wrap = el('div', { class: 'pages-wrap' })
  const busy = el('div', { class: 'layout-busy', style: { display: 'none' } }, 'מעמד…')
  const measureRoot = el('div', {
    'aria-hidden': 'true',
    style: {
      position: 'fixed',
      top: '0',
      right: '-30000px',
      width: '2400px',
      visibility: 'hidden',
      pointerEvents: 'none'
    }
  })
  document.body.append(measureRoot)
  pane.append(head, busy, wrap)

  const info = el('span', { class: 'info' })
  const tplSel = el('select', { class: 'rsel', title: 'תבנית עימוד' })
  for (const [k, t] of Object.entries(TEMPLATES)) tplSel.append(el('option', { value: k }, t.name))
  // "פריסת הדפסה" ברשימה – מוצגת כשהחיבור בפריסת הדפסה, או לבחירה כדי לעבור אליה
  const plOpt = el('option', { value: PRINT_TPL }, PRINT_TPL_NAME)
  // "עימוד בסיסי": העימוד התורני לפי מה שנקבע בפריסת ההדפסה (doc/basiclayout.js)
  const basicOpt = el('option', { value: BASIC_TPL }, BASIC_TPL_NAME)
  tplSel.prepend(plOpt, basicOpt)
  const tplValue = meta => (plPrintPages(meta) ? PRINT_TPL : plBasic(meta) ? BASIC_TPL : currentTemplateKey(meta))
  const onpageOpt = el('option', { value: ONPAGE_OPT, title: 'כתיבה ישירות בעמודי הספר המעומדים' })
  tplSel.append(onpageOpt)
  tplSel.addEventListener('change', () => {
    if (tplSel.value !== ONPAGE_OPT) return services.ui.setTemplate(tplSel.value)
    services.ui.onPage(!onPageActive())
    tplSel.value = tplValue(docState.meta)
  })
  const issuesEl = el('span', { class: 'issues' })
  const zoomOut = el('button', { class: 'tb-btn', title: 'הקטנה', onclick: () => setZoom(state.zoom - 0.1) }, '−')
  const zoomIn = el('button', { class: 'tb-btn', title: 'הגדלה', onclick: () => setZoom(state.zoom + 0.1) }, '+')
  const zoomV = el('span', { class: 'zoomv' })
  const fitB = el('button', { class: 'tb-btn', title: 'התאמה לרוחב', onclick: () => fitWidth() }, '↔')
  const spread = el(
    'button',
    {
      class: 'tb-btn',
      title: 'עמודים זה לצד זה',
      onclick: () => {
        userPrefs.prefs.spread = !userPrefs.prefs.spread
        userPrefs.savePrefs()
        applySpread()
      }
    },
    '▯▯'
  )
  const sync = el(
    'button',
    {
      class: 'tb-btn',
      title: 'סנכרון: הצג בעמודים את מקום הסמן',
      onclick: () => {
        state.sync = !state.sync
        sync.classList.toggle('on', state.sync)
        if (state.sync) revealCaret()
      }
    },
    '⇄'
  )
  const pageInput = el('input', {
    type: 'number',
    min: 1,
    step: 1,
    value: 1,
    required: true,
    'aria-label': 'מספר עמוד'
  })
  const jump = el(
    'form',
    { class: 'page-jump' },
    pageInput,
    el('button', { class: 'tb-btn', type: 'submit', title: 'מעבר לעמוד' }, '↵')
  )
  jump.addEventListener('submit', e => {
    e.preventDefault()
    if ((state.result || sheets.count) && pageInput.checkValidity()) gotoPage(pageInput.valueAsNumber - 1)
  })
  tplSel.classList.add('tpl-sel')
  // שורת המידע (מספר העמודים והערות העימוד): למעלה, למטה או מוסתרת – לפי בחירה
  const foot = el('div', { class: 'pages-foot' })
  const more = el(
    'button',
    {
      class: 'tb-btn',
      title: 'אפשרויות תצוגת העמודים',
      onclick: () =>
        menu(more, [
          {
            label: (userPrefs.prefs.pagesInfo || 'top') === 'top' ? '✓ שורת מידע למעלה' : 'שורת מידע למעלה',
            run: () => placeInfo('top')
          },
          {
            label: userPrefs.prefs.pagesInfo === 'bottom' ? '✓ שורת מידע למטה' : 'שורת מידע למטה',
            run: () => placeInfo('bottom')
          },
          {
            label: userPrefs.prefs.pagesInfo === 'hidden' ? '✓ בלי שורת מידע' : 'בלי שורת מידע',
            run: () => placeInfo('hidden')
          },
          '-',
          // כפתורים נדירים עברו לכאן מראש החלונית (פחות כפתורים)
          { label: (userPrefs.prefs.spread ? '✓ ' : '') + 'עמודים זה לצד זה', run: () => spread.click() },
          { label: (state.sync ? '✓ ' : '') + 'סנכרון עם מקום הסמן', run: () => sync.click() },
          {
            label: 'מתי העימוד מתעדכן',
            sub: REFRESH_MODES.map(([v, label]) => ({
              label: (refreshMode() === v ? '✓ ' : '') + label,
              run: () => setPanePref('paneRefresh', v)
            }))
          },
          {
            label: 'כמה לעמד',
            sub: SCOPE_MODES.map(([v, label]) => ({
              label: (scopeMode() === v ? '✓ ' : '') + label,
              run: () => setPanePref('paneScope', v)
            }))
          },
          {
            label: (direct.getAttribute('aria-pressed') === 'true' ? '✓ ' : '') + 'תיקון קטע בלחיצה כפולה',
            run: () => direct.click()
          },
          '-',
          { label: (userPrefs.prefs.looseMap ? '✓ ' : '') + 'סימון שורות מרווחות', run: () => loose.toggle() },
          {
            label: (docState.meta?.layout.justLadder ? '✓ ' : '') + 'סולם יישור (ריווח אותיות עדין)',
            run: () => import('../../commands.js').then(m => m.runCommand('just_ladder'))
          },
          '-',
          { label: 'תצוגה מקדימה להדפסה…', run: () => import('./printpreview.js').then(m => m.printPreview()) },
          // כמו Ctrl+P: לפי מה שנבחר להדפסה (גם כשהחלונית מציגה את דפי הכתיבה ואין עימוד ספר)
          { label: 'הדפסה / PDF', run: () => services.ui.print() },
          { label: 'העימודים שלי…', run: () => openLayoutProfiles() },
          { label: 'מידות ומדורים…', run: () => services.ui.settings('layout') }
        ])
    },
    '⋯'
  )
  const direct = el(
    'button',
    { class: 'tb-btn', title: 'לחיצה כפולה על קטע בעימוד הגמיש פותחת תיקון טקסט בעמוד', 'aria-pressed': 'false' },
    'תיקון בדף'
  )
  direct.onclick = () => {
    const on = direct.getAttribute('aria-pressed') !== 'true'
    direct.setAttribute('aria-pressed', String(on))
    direct.classList.toggle('on', on)
  }
  // טורי גוף ו"העימודים שלי" בראש חלונית העימוד
  const columns = el(
    'select',
    { class: 'rsel', 'aria-label': 'טורי גוף', title: 'טורי גוף' },
    ...[1, 2, 3].map(n => el('option', { value: n }, n + ' טורי גוף'))
  )
  columns.onchange = () => {
    if (!docState.meta || docState.meta.layout.template !== 'regular') return
    const previous = docState.meta.layout.body.columns || 1
    const count = Number(columns.value)
    docState.meta.layout.body.columns = count
    if (docState.meta.settings.colsFollowBody !== false && count > 1 !== previous > 1)
      setBottomColumns(docState.meta, count > 1 ? 2 : 1)
    editorHooks.metaChanged()
  }
  function syncColumns() {
    columns.hidden = docState.meta?.layout.template !== 'regular'
    columns.value = String(docState.meta?.layout.body.columns || 1)
  }
  for (const event of ['tab', 'meta']) events.on(event, syncColumns)
  syncColumns()
  // "כתיבה על הדף" – אפשרות בסוף בורר התבניות, רק כשהיא מופעלת בהגדרות (הגדרות › נפוץ)
  const syncOnpage = () => {
    onpageOpt.hidden = !userPrefs.prefs.onPageUI || plPrintPages()
    onpageOpt.textContent = (onPageActive() ? '✓ ' : '') + '✎ כתיבה על הדף'
  }
  for (const event of ['view-changed', 'tab', 'onpage-ui']) events.on(event, syncOnpage)
  syncOnpage()
  // רענון בלחיצה. מסומן כשהעימוד לא מעודכן לשינויים האחרונים (חיבור גדול, או רענון רק בלחיצה)
  const refresh = el('button', { class: 'tb-btn pv-refresh', onclick: () => run(true) }, '⟳')
  const markStale = (on, why = 'העימוד לא מעודכן לשינויים האחרונים') => {
    refresh.classList.toggle('stale', on)
    refresh.title = on ? why + ' – לחיצה לעימוד מלא' : 'רענון העימוד'
  }
  const refreshMode = () => userPrefs.prefs.paneRefresh || 'auto'
  const scopeMode = () => userPrefs.prefs.paneScope || 'visibleBig'
  function setPanePref(key, v) {
    userPrefs.prefs[key] = v
    userPrefs.savePrefs()
    run()
  }
  markStale(false)
  head.append(tplSel, columns, refresh, info, issuesEl, jump, zoomOut, zoomV, zoomIn, fitB, more)
  function placeInfo(where) {
    if (where) {
      userPrefs.prefs.pagesInfo = where
      userPrefs.savePrefs()
    }
    const w = userPrefs.prefs.pagesInfo || 'top'
    if (w === 'bottom') {
      foot.append(info, issuesEl)
      pane.append(foot)
    } else {
      head.insertBefore(issuesEl, jump)
      head.insertBefore(info, issuesEl)
      foot.remove()
    }
    info.style.display = issuesEl.style.display = w === 'hidden' ? 'none' : ''
  }
  placeInfo()

  const state = {
    zoom: userPrefs.prefs.pageZoom || 0.6,
    result: null,
    running: false,
    again: false,
    align: false,
    sync: false,
    lastSig: '',
    reuse: {},
    partial: false,
    total: 0,
    ahead: 0,
    laidDoc: null,
    lastBlock: Infinity
  }
  function sizeShells() {
    sheets.zoom = state.zoom
    for (const shell of wrap.querySelectorAll(':scope > .sheet-shell')) {
      // גיליון של פריסת הדפסה יכול להיות מחוץ לדף (printpane.js) – המידה שמורה במעטפת
      const page = shell.querySelector(':scope > .page, :scope > .standard-sheet')
      shell.style.width = parseFloat(shell.dataset.w || page.style.width) * state.zoom + 'px'
      shell.style.height = parseFloat(shell.dataset.h || page.style.height) * state.zoom + 'px'
      if (page) page.style.transform = 'scale(' + state.zoom + ')'
    }
  }
  // fit – הזום עוקב אחרי רוחב החלונית (גם כשמגדילים או מקטינים אותה); הגדלה או הקטנה ידנית מבטלות את המעקב
  function setZoom(z, fit = false) {
    state.zoom = Math.max(0.2, Math.min(2.5, Math.round(z * 100) / 100))
    sizeShells()
    zoomV.textContent = Math.round(state.zoom * 100) + '%'
    userPrefs.prefs.pageZoom = state.zoom
    userPrefs.prefs.pageFit = fit
    fitB.classList.toggle('on', fit)
    userPrefs.savePrefs()
  }
  function fitWidth() {
    if (!docState.meta || pane.clientWidth < 60) return
    const w = docState.meta.layout.page.w * MM
    const n = userPrefs.prefs.spread ? 2 : 1
    // 32 – הריפוד של .pages-wrap משני הצדדים, 18 – פס הגלילה; 16 – הרווח בין עמודים זה לצד זה
    setZoom((pane.clientWidth - 50) / (w * n + 16 * (n - 1)), true)
  }
  let refit = 0
  new ResizeObserver(() => {
    if (!userPrefs.prefs.pageFit || pane.classList.contains('hidden')) return
    cancelAnimationFrame(refit)
    refit = requestAnimationFrame(() => fitWidth())
  }).observe(pane)
  function applySpread() {
    wrap.classList.toggle('spread', !!userPrefs.prefs.spread)
    spread.classList.toggle('on', !!userPrefs.prefs.spread)
    if (userPrefs.prefs.pageFit) fitWidth()
  }
  // פריסת הדפסה: העמודים כמו שיודפסו (printpane.js)
  const sheets = new PrintPane(wrap, () => (userPrefs.prefs.pageFit ? fitWidth() : sizeShells()))
  setZoom(state.zoom, !!userPrefs.prefs.pageFit)
  applySpread()
  async function showSheets() {
    if (!sheets.count) busy.style.display = ''
    if (!(await sheets.update())) return // דפי הכתיבה עוד מתעמדים – העדכון אחרי העימוד (pagewrite)
    const n = sheets.count
    pageInput.max = n
    pageInput.value = Math.min(n, Math.max(1, pageInput.valueAsNumber || 1))
    info.textContent = n + ' עמ׳'
    const L = sheets.last
    const uneven = wrap.querySelectorAll('.pl-shell [data-uneven]').length
    info.title =
      n +
      ' עמודים · פריסת הדפסה' +
      (L ? ' · נבנו ' + L.built + ' עמודים ב־' + L.ms + ' מ״ש' : '') +
      (uneven ? ' · ' + uneven + ' עמודים שהטורים בהם לא שווים (העמוד מלא)' : '')
  }
  events.on(
    'pagewrite',
    debounce(() => {
      if (docState.meta && plPrintPages(docState.meta) && plPaneSheets()) run()
    }, 200)
  )

  // align – יישור טורי הגוף בעמודי הספר: רק בהדפסה וביישור בלחיצה, לא בכל עדכון של החלונית בזמן הכתיבה
  async function run(force, align = false) {
    if (align) state.align = true // נשמר גם כשהעימוד מתחיל מחדש באמצע
    if (pane.classList.contains('hidden') && force !== true) return
    if (docState.meta?.leaflet) return
    if (state.running) {
      state.again = true
      return
    }
    state.running = true
    busy.style.display = ''
    busy.textContent = 'מעמד…'
    const tab = docState.tab
    const doc = docState.view.state.doc
    const started = performance.now()
    try {
      const meta = docState.meta
      plOpt.hidden = basicOpt.hidden = !!(meta.word || meta.leaflet)
      fillMyOptions(tplSel)
      tplSel.append(onpageOpt)
      tplSel.value = tplValue(meta)
      // העימוד הוא פריסת ההדפסה – אין עימוד תורני להציג; הסבר במקום העמודים
      if (plPrintPages(meta)) {
        state.result = null
        info.textContent = ''
        issuesEl.textContent = ''
        busy.style.display = 'none'
        if (plPaneSheets()) return await showSheets()
        sheets.reset()
        wrap.replaceChildren(
          el(
            'div',
            { class: 'pl-pane-note' },
            el('b', {}, 'העימוד: פריסת הדפסה'),
            el(
              'p',
              {},
              'דפי הכתיבה הם העמודים שיודפסו. לעימוד אחר (משנה ברורה, גמרא, רגיל…) בוחרים תבנית ברשימה שלמעלה – הכתיבה נשארת בפריסת הדפסה, וההדפסה תהיה לפי התבנית.'
            )
          )
        )
        return
      }
      const scroll = pane.scrollTop
      const output = document.createElement('div')
      // עימוד חלקי – רק עד העמוד שעל המסך. רענון בלחיצה, הדפסה ויישור (force) – תמיד הכל
      const until = force === true ? null : paneUntil(doc)
      const r = await layoutDocument(doc, meta, measureRoot, output, {
        until,
        converge: scopeMode() !== 'all',
        stale: () => docState.tab !== tab || docState.view.state.doc !== doc,
        progress: n => {
          busy.textContent = `מעמד… ${n} עמ׳`
        },
        reuse: state.reuse,
        lazy:
          force === true || onPageActive() ? () => true : nearScreen(pane, wrap, meta.layout.page.h * MM * state.zoom)
      })
      if (docState.tab !== tab || docState.view.state.doc !== doc) {
        state.again = true
        return
      }
      // יישור הטורים – בשטח המדידה (בלי הקטנה, וגם כשהחלונית מוסתרת לפני הדפסה), לפני המעבר לחלונית.
      // עמודים שהעימוד החוזר משכפל לא השתנו, ולכן היישור שלהם נשאר נכון
      const aligned = state.align && bookAlignBody(meta)
      if (aligned) {
        measureRoot.append(output)
        try {
          alignBookPages(output, meta)
        } finally {
          output.remove()
        }
      }
      state.align = false
      markStale(false)
      const lines = r.engine === 'lines',
        first = !state.result?.draw
      const before = lines ? [] : [...wrap.querySelectorAll(':scope > .sheet-shell')]
      // העמודים שהעימוד החוזר שכפל זהים לאלה שכבר בחלונית – נשארים במקומם (בחיבור ארוך הצגה מחדש של מאות
      // עמודים עולה יותר מהעימוד עצמו). אחרי יישור – העמודים החדשים, כי רק הם מיושרים
      const fresh = before.filter(s => !s.classList.contains('pv-old'))
      const reused = aligned ? 0 : Math.min(r.timing.reused || 0, fresh.length)
      const conv = aligned || r.timing.converged == null ? Infinity : r.timing.converged
      const same = i => i < reused || (i >= conv && i < fresh.length)
      if (lines) mountPages(wrap, r)
      else if (reused || conv < fresh.length) {
        const style = output.querySelector(':scope > style')
        const shells = r.els.map((page, i) => {
          if (!same(i)) return el('div', { class: 'sheet-shell' }, page)
          page.remove()
          r.els[i] = fresh[i].querySelector(':scope > .page') || page
          return fresh[i]
        })
        const kept = new Set(shells)
        for (const n of [...wrap.childNodes]) if (!kept.has(n)) n.remove()
        if (style) wrap.prepend(style)
        // רק מה שלא במקומו זז – עמודים שנשארו לא נבנים מחדש
        let prev = style || null
        for (const s of shells) {
          if ((prev ? prev.nextSibling : wrap.firstChild) !== s) prev ? prev.after(s) : wrap.prepend(s)
          prev = s
        }
      } else {
        wrap.replaceChildren(...output.childNodes)
        for (const page of r.els) {
          const shell = el('div', { class: 'sheet-shell' })
          page.replaceWith(shell)
          shell.append(page)
        }
      }
      // אחרי העמודים שעומדו – העמודים הקודמים, מעומעמים, עד שיעומדו (בגלילה, ברענון, לפני הדפסה)
      const tail = r.partial ? before.slice(r.pages.length) : []
      for (const s of tail) s.classList.add('pv-old')
      wrap.append(...tail)
      if (r.partial && !tail.length)
        wrap.append(el('div', { class: 'pv-more' }, 'העמודים הבאים – בגלילה או בלחיצה על ⟳'))
      if (r.partial) markStale(true, 'רק העמודים עד ' + r.pages.length + ' מעודכנים')
      state.partial = !!r.partial
      state.total = r.pages.length + tail.length
      state.laidDoc = doc
      state.lastBlock = r.partial ? lastBlockOn(doc, r.pages.at(-1)) : Infinity
      // מידת העמוד יכולה להשתנות (תבנית, חיבור אחר) – ההתאמה לרוחב מחושבת מחדש
      if (userPrefs.prefs.pageFit) fitWidth()
      else sizeShells()
      state.result = r
      const n = state.total
      pageInput.max = n
      pageInput.value = Math.min(n, Math.max(1, pageInput.valueAsNumber || 1))
      info.textContent = r.partial ? `${r.pages.length}/${n}${tail.length ? '' : '+'} עמ׳` : `${n} עמ׳`
      info.title = `${n} עמודים${r.partial ? ' (מעודכנים ' + r.pages.length + ')' : ''} · ${templateName(meta)} · ${meta.layout.page.size} · מדידה ${Math.round(r.timing.measure)} מ״ש · חלוקה ${Math.round(r.timing.paginate)} מ״ש · בנייה ${Math.round(r.timing.build)} מ״ש · ${lines ? 'המנוע החדש' : 'המנוע הקודם' + (r.fallback ? ' (החדש עוד לא תומך ב: ' + r.fallback + ')' : '')}`
      const iss = dedupe(r.issues)
      issuesEl.textContent = iss.length ? `⚠ ${iss.length}` : ''
      issuesEl.title = iss.length ? iss.length + ' הערות עימוד – לחיצה להצגה' : ''
      issuesEl.onclick = () =>
        menu(
          issuesEl,
          iss.map(i => ({ label: `עמוד ${i.page + 1}: ${i.msg}`, run: () => gotoPage(i.page) }))
        )
      r.els.forEach((p, i) => {
        if (!lines && !same(i)) p.append(el('div', { class: 'page-num-tag', style: { right: '0' } }, 'עמ׳ ' + (i + 1)))
      })
      r.total = state.total
      pane.scrollTop = scroll
      drawNear(pane, wrap, r)
      // העימוד הראשון של חיבור תמיד ארוך, והבאים אחריו כבר לא
      state.quick = lines && (first || performance.now() - started < QUICK_LAYOUT)
      events.emit('layout', r)
      if (state.sync) revealCaret()
    } catch (e) {
      if (docState.tab !== tab || docState.view.state.doc !== doc) {
        state.again = true
        return
      }
      state.result = null
      wrap.replaceChildren(el('p', { class: 'layout-error' }, 'לא ניתן להפיק את העמודים: ' + e.message))
      console.error(e)
      info.textContent = 'שגיאה בעימוד: ' + e.message
    } finally {
      busy.style.display = 'none'
      state.running = false
      if (state.again) {
        state.again = false
        // עימוד שנעצר כי הטקסט השתנה: בחיבור גדול (או ברענון בלחיצה) לא מתחילים מיד מחדש – כמו בכל שינוי בטקסט
        if (
          force !== true &&
          docState.tab === tab &&
          docState.view.state.doc !== doc &&
          (changeAfterLaid() || deferDoc())
        )
          markStale(true)
        else await run(force)
      }
    }
  }
  function dedupe(list) {
    const s = new Set()
    return list.filter(i => {
      const k = i.page + i.msg
      if (s.has(k)) return false
      s.add(k)
      return true
    })
  }
  const slow = debounce(run, 650),
    fast = debounce(run, 120),
    pause = debounce(run, BIG_PANE_WAIT)
  const bigDoc = () =>
    (state.result?.pages.length || 0) > BIG_PANE_PAGES || (docState.view?.state.doc.content.size || 0) > BIG_PANE_SIZE
  const longDoc = (doc = docState.view?.state.doc) =>
    state.total > PARTIAL_PAGES || (doc?.content.size || 0) > PARTIAL_SIZE
  // בכתיבה על הדף העימוד מתעדכן מהר יותר (ההקלדה עצמה מוצגת מיד). שינוי בטקסט בחיבור גדול – אחרי הפסקה ארוכה
  // בכתיבה (העימוד כולו נמשך שניות, וההקלדה בזמנו כבדה); "רענון העימוד רק בלחיצה" – רק בכפתור.
  // שינוי בהגדרות (kind אחר) – תמיד מיד
  // שינוי בטקסט שלא מעמדים בעקבותיו מיד: מסמן את הכפתור, ובחיבור גדול – עימוד אחרי ההפסקה. מחזיר true אם נדחה
  function deferDoc() {
    if (onPageActive()) return false
    const mode = refreshMode()
    if (mode === 'button' || mode === 'save') return true
    const quick = state.quick && linesEngineOn()
    if (mode === 'pause') {
      quick ? shortPause() : afterPause()
      return true
    }
    if (mode === 'change' || quick) return false
    if (bigDoc()) pause()
    else if (longDoc()) afterPause()
    else return false
    return true
  }
  const afterPause = debounce(run, PAUSE_WAIT),
    shortPause = debounce(run, QUICK_WAIT)
  // הבלוק האחרון (בגוף החיבור) שמופיע בעמוד – עד איפה העמודים שעומדו תלויים בחיבור
  function lastBlockOn(doc, page) {
    if (!page) return Infinity
    const ids = new Set([...page.querySelectorAll('[data-flow-id]')].map(e => e.dataset.flowId))
    let last = -1
    doc.forEach((n, _, i) => {
      if (ids.has(String(n.attrs.id))) last = i
    })
    return last < 0 ? Infinity : last
  }
  // שינוי אחרי העמודים שעומדו (בעימוד חלקי) לא משנה אותם – אין מה לעמד. שלושה בלוקים מרווח: "שמור עם הבאה" ושורות יתומות
  function changeAfterLaid() {
    const now = docState.view?.state.doc,
      was = state.laidDoc
    if (!state.partial || !now || !was || state.lastBlock === Infinity) return false
    const n = Math.min(now.childCount, was.childCount)
    let i = 0
    while (i < n && now.child(i) === was.child(i)) i++
    return i > state.lastBlock + 3
  }
  const schedule = kind => {
    if (kind === 'doc' && changeAfterLaid())
      return markStale(true, 'רק העמודים עד ' + state.result.pages.length + ' מעודכנים')
    if (kind === 'doc' && deferDoc()) return markStale(true)
    const now = refreshMode() === 'change' || (refreshMode() === 'auto' && state.quick && linesEngineOn())
    return onPageActive() || (kind === 'doc' && now) ? fast() : slow()
  }
  // שמירה לקובץ (לא טיוטה – אחריה החיבור עדיין "לא נשמר")
  events.on('saved', () => {
    if (refreshMode() === 'save' && docState.tab && !docState.tab.dirty && refresh.classList.contains('stale')) run()
  })
  // כמה עמודים לעמד: העמודים שעל המסך ועוד אחד. null – הכל
  function visibleLast() {
    const bottom = pane.getBoundingClientRect().bottom
    let last = -1
    wrap.querySelectorAll(':scope > .sheet-shell').forEach((s, i) => {
      if (s.getBoundingClientRect().top < bottom) last = i
    })
    return last
  }
  function paneUntil(doc) {
    const scope = scopeMode()
    if (scope === 'all') return null
    if (scope === 'visibleBig' && !longDoc(doc)) return null
    let last = visibleLast()
    if (last < 0) last = Math.ceil(pane.clientHeight / Math.max(60, docState.meta.layout.page.h * MM * state.zoom))
    const ahead = state.ahead
    state.ahead = 0
    return last + 2 + ahead
  }

  events.on('tab', () => {
    wrap.replaceChildren()
    info.textContent = ''
    issuesEl.textContent = ''
    state.result = null
    pageInput.value = 1
    run()
  })

  // לחיצה כפולה: מעבר לנקודת העריכה המקבילה
  wrap.addEventListener('dblclick', e => {
    const t = e.target
    const piece = t.closest('.flow-piece[data-flow-id]')
    if (piece && direct.getAttribute('aria-pressed') === 'true' && !t.closest('.nmark') && editPrintedFragment(piece))
      return
    const nEl = t.closest('[data-nid]')
    if (userPrefs.prefs.view === 'pages') services.ui.setView('split')
    if (nEl) {
      if (docState.activeInner) closeNote(docState.activeInner)
      setTimeout(() => openNoteById(nEl.dataset.nid), 30)
      return
    }
    const tgt = t.closest('[data-target]')
    if (tgt) {
      selectBlock(tgt.dataset.target, 0)
      return
    }
    const bEl = t.closest('[data-bid]')
    if (!bEl) return
    let offset = 0
    const rng = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null
    if (rng && bEl.contains(rng.startContainer)) offset = textOffset(bEl, rng.startContainer, rng.startOffset)
    selectBlock(bEl.dataset.bid, offset, +(bEl.closest('.flow-piece')?.dataset.from || 0))
  })

  function textOffset(root, node, off) {
    let count = 0
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let n
    while ((n = w.nextNode())) {
      if (n.parentElement.closest('.nmark,.hnum,.sl')) continue
      if (n === node) return count + off
      count += n.textContent.length
    }
    return count
  }

  function selectBlock(bid, textOff, start = 0) {
    const view = docState.view
    const target = blockPosition(view.state.doc, bid, textOff, start, 'start')
    if (!target) return
    view.dispatch(
      view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(target.cursor))).scrollIntoView()
    )
    view.focus()
    const dom = view.nodeDOM(target.block)
    if (dom && dom.scrollIntoView) dom.scrollIntoView({ block: 'center' })
  }

  // עמודים של מנוע השורות שעוד לא צוירו: כשגוללים אליהם
  function drawVisible() {
    if (drawNear(pane, wrap, state.result)) loose.drawn()
  }
  pane.addEventListener('scroll', drawVisible, { passive: true })
  new ResizeObserver(drawVisible).observe(pane)

  function gotoPage(i) {
    state.result?.draw?.(i)
    const p = wrap.querySelector(`.page[data-page="${i}"], .pl-shell[data-page="${i}"]`)
    if (!p) return
    pageInput.value = i + 1
    p.scrollIntoView({ block: 'start' })
    p.classList.add('flash')
    setTimeout(() => p.classList.remove('flash'), 900)
  }
  function currentPage() {
    const pages = [...wrap.querySelectorAll('.page, .pl-shell')]
    const top = pane.getBoundingClientRect().top + 40
    let cur = 0
    pages.forEach((p, i) => {
      if (p.getBoundingClientRect().top <= top) cur = i
    })
    return cur
  }
  pane.addEventListener(
    'scroll',
    debounce(() => {
      if ((state.result || sheets.count) && document.activeElement !== pageInput) pageInput.value = currentPage() + 1
      // עימוד חלקי: גלילה אל עמודים שעוד לא עומדו
      // כמה עמודים קדימה בבת אחת: כל עימוד חוזר משכפל את העמודים שלפניו, ולכן צעדים קטנים יקרים
      if (state.partial && state.result && !state.running && visibleLast() + 2 > state.result.pages.length) {
        state.ahead = SCROLL_AHEAD
        run()
      }
    }, 100)
  )
  function revealCaret() {
    const view = docState.view
    const $f = view.state.selection.$from
    let target = null,
      offset = 0
    for (let depth = $f.depth; depth > 0; depth--) {
      const node = $f.node(depth)
      if (node.attrs.id) {
        target = node.attrs.id
        offset = $f.pos - $f.start(depth)
        break
      }
    }
    if (docState.activeInner?.innerView?.hasFocus()) {
      target = docState.activeInner.node.attrs.id
      offset = docState.activeInner.innerView.state.selection.from
    }
    if (!target) return
    state.result?.draw?.(state.result.pageOf(target, offset))
    const id = CSS.escape(String(target))
    const pieces = [...wrap.querySelectorAll('.flow-piece[data-flow-id="' + id + '"]')]
    const e =
      pieces.find(piece => +piece.dataset.from <= offset && offset < +piece.dataset.to) ||
      pieces.at(-1) ||
      wrap.querySelector('[data-bid="' + id + '"]')
    if (!e) return
    e.scrollIntoView({ block: 'center' })
    e.classList.add('hl-target')
    setTimeout(() => e.classList.remove('hl-target'), 800)
  }
  events.on(
    'selection',
    debounce(() => {
      if (state.sync && !pane.classList.contains('hidden')) revealCaret()
    }, 300)
  )

  // הדפסה: אותו חישוב עימוד, ללא זום
  // opts (הפקה לדפוס): bleed – גלישה במ״מ, marks – סימני חיתוך ופרטי עמוד בשוליים, from/to – טווח עמודים
  async function print(opts = {}) {
    const book = docState.tab
    while (state.running) await new Promise(r => setTimeout(r, 50))
    await run(true, true)
    while (state.running) await new Promise(r => setTimeout(r, 50))
    if (docState.tab !== book) {
      services.toast('החיבור הפעיל השתנה. יש לפתוח שוב את ההדפסה בחיבור הרצוי.')
      return
    }
    if (!state.result) {
      services.toast('ההפקה נעצרה. פרטי התקלה מופיעים בתצוגת הספר.')
      return
    }
    const count = state.result.pages.length
    if ((opts.from || 1) > count || (opts.to && (opts.to > count || opts.to < (opts.from || 1)))) {
      services.toast('בחיבור יש ' + count + ' עמודים. יש לבחור טווח בתוכם.')
      return
    }
    // into – בונים את הגיליונות בתוך רכיב אחר (תצוגה מקדימה) בלי לפתוח את חלון ההדפסה
    let root = opts.into || document.getElementById('print-root')
    if (!root) {
      root = el('div', { id: 'print-root' })
      document.body.append(root)
    }
    root.innerHTML = ''
    const P = docState.meta.layout.page
    const bleed = Math.max(0, +opts.bleed || 0),
      slug = opts.marks ? 12 : 0,
      off = bleed + slug
    const W = P.w + 2 * off,
      H = P.h + 2 * off
    const st = el('style', {}, opts.into ? '' : `@page{size:${W}mm ${H}mm;margin:0}`)
    root.append(st)
    const pages = []
    for (const n of wrap.children) {
      if (n.tagName === 'STYLE') {
        root.append(n.cloneNode(true))
        continue
      }
      if (!n.matches('.sheet-shell,.page')) continue
      pages.push(n.matches('.sheet-shell') ? n.firstElementChild : n)
    }
    const from = Math.max(1, opts.from || 1),
      to = Math.min(pages.length, opts.to || pages.length)
    pages.slice(from - 1, to).forEach((src, k) => {
      const c = src.cloneNode(true)
      c.style.transform = ''
      c.querySelectorAll('.page-num-tag,.lm-mark,.op-layer').forEach(x => x.remove())
      c.classList.remove('flash')
      if (!off) {
        // Printer drivers round page sizes to whole points. Leave the final
        // millimetre to the driver; all content coordinates remain unchanged.
        c.style.height = P.h - 1.5 + 'mm'
        c.style.overflow = 'visible'
        root.append(c)
        return
      }
      // גיליון לדפוס: העמוד במרכז, גלישה סביבו, וסימני חיתוך מחוץ לגלישה
      const sheet = el('div', { class: 'press-sheet', style: { width: W + 'mm', height: H - 1.5 + 'mm' } })
      Object.assign(c.style, {
        position: 'absolute',
        top: off + 'mm',
        right: off + 'mm',
        margin: '0',
        boxShadow: 'none',
        overflow: 'visible'
      })
      sheet.append(c)
      if (opts.marks) {
        const L = 8,
          gap = Math.max(bleed, 2)
        const line = (x, y, w, h) =>
          sheet.append(
            el('div', {
              class: 'crop-mark',
              style: { left: x + 'mm', top: y + 'mm', width: w + 'mm', height: h + 'mm' }
            })
          )
        for (const x of [off, off + P.w])
          for (const y of [off, off + P.h]) {
            const sx = x === off ? -1 : 1,
              sy = y === off ? -1 : 1
            line(sx < 0 ? x - gap - L : x + gap, y, L, 0) // אופקי
            line(x, sy < 0 ? y - gap - L : y + gap, 0, L) // אנכי
          }
        sheet.append(
          el(
            'div',
            { class: 'press-info', style: { top: slug / 2 - 1.5 + 'mm', right: off + 'mm' } },
            `${docState.meta.title || ''} · עמוד ${from + k} · ${P.w}×${P.h} מ״מ${bleed ? ' · גלישה ' + bleed + ' מ״מ' : ''}`
          )
        )
      }
      root.append(sheet)
    })
    if (opts.into) return { count, from, to, W, H, off }
    setTimeout(() => printRoot(), 100)
  }

  const onPage = new OnPage({ wrap }, pane)
  const loose = installLooseMap({
    get wrap() {
      return wrap
    },
    state
  })
  return {
    loose,
    onPage,
    syncOnpage,
    toggleSpread: () => spread.click(),
    toggleSync: () => sync.click(),
    run,
    alignBook: () => !pane.classList.contains('hidden') && bookAlignBody(docState.meta) && run(true, true),
    schedule,
    sheets,
    setZoom,
    fitWidth,
    gotoPage,
    currentPage,
    print,
    state,
    wrap,
    measureRoot,
    drawAll: () => drawAll(state.result)
  }
}
