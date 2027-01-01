// שורת המצב: ספירת מילים וביאורים, עמודים, מיקום הסמן, כפתורי תצוגה וזום הכתיבה
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el, debounce } from '../../util.js'

import { menu } from '../dom.js'
import { svg } from '../icons.js'
import { printLayoutOn, plPrintPages } from '../pages/printlayout.js'
import { printsWord, usesWritingPages } from '../pages/printmode.js'
import { services } from '../../ctx/services.js'
import { chooseWordPages, wordPagesOffered } from '../wordpages/index.js'
import { NOTE_OPEN_NAMES, noteOpenPref, switchNoteOpen } from './docview.js'
import { canTrack, recording } from '../../editor/track/dispatch.js'
import { overtypeOn, setOvertype } from '../../editor/typing/overtype.js'
import { typingOn } from '../../editor/typing/prefs.js'
import { runCommand } from '../../commands.js'
import { LiveStatus, countAll, livePages, selectedWords } from './statuslive.js'
import { countText, moreItems, shownItems, statusShown, statusTidy } from './statusmore.js'

// מתג של שלושה מצבים: איפה כותבים. השמות כמו ברושם אופיס. "עמודים" (צפייה בלבד) ו"ביאורים ברצף" בתפריט "עוד ▾" שליד
const VIEWS = [
  ['write', 'Word', 'כתיבה בדפים רגילים, כמו ב־Word (F5)'],
  ['onpage', 'רושם', 'כתיבה ישירות בעמודי הספר המעומדים (Shift+F7)'],
  ['split', 'זה לצד זה', 'דפי הכתיבה, ולצידם עמודי הספר (F6)']
]
// איפה הביאורים נפתחים (בורר שני, ליד דפים/רציף) – שלוש עיקריות, ושתיים ב"▾"
const NOTE_MAIN = ['line', 'popup', 'inline'],
  NOTE_MORE = ['paragraph', 'panel']
const MORE_VIEWS = [
  ['pages', 'עמודים', 'F7', 'עמודי הספר לבדם, לצפייה', 'file'],
  ['notes', 'ביאורים ברצף', 'F8', 'עריכת כל הביאורים ברצף', 'layout-list']
]

const MODE_TITLES = {
  pages: 'תצוגת דפים: כותבים על דפים, וההערות בתחתית כל עמוד (Shift+F5)',
  flow: 'תצוגה רציפה: כותבים בלי חלוקה לעמודים (Shift+F5)',
  word: 'ניסיוני: כותבים על עמודים שמחולקים כמו ב־Word, במנוע עמודים אחר. הקובץ לא משתנה במעבר'
}

export class StatusBar {
  // actions: { setView(v), zoom(d), zoomTo(z), toggleSide }
  constructor(actions) {
    this.live = new LiveStatus(actions, () => this.syncPages())
    this.words = el('button', {
      type: 'button',
      class: 'st-words',
      title: 'ספירת מילים (Ctrl+Shift+G)',
      onclick: () => runCommand('word_count')
    })
    const copies = el(
      'button',
      {
        type: 'button',
        class: 'st-copies',
        hidden: true,
        title: 'עבר שבוע בלי עותק בתיקייה שבחרתם. לחיצה פותחת את ההגדרות',
        onclick: () => services.ui.settings()
      },
      '⚠ אין עותק בתיקייה'
    )
    events.on('folder-late', late => (copies.hidden = !late))
    this.notes = el('span', { class: 'st-notes' })
    this.pages = el('button', { type: 'button', class: 'st-pages', onclick: () => runCommand('goto_page') })
    this.pos = el('span', { class: 'st-pos' })
    // מעקב אחר שינויים – מוצג כשהוא פועל, או כשבוחרים להציג אותו תמיד
    this.trackMode = el('button', { type: 'button', class: 'st-track', onclick: () => runCommand('track_changes') })
    // הוספה או דריסה (מקש Insert) – מוצג רק למי שהפעיל את המקש, או כשהדריסה דלוקה
    this.typeMode = el('button', { type: 'button', class: 'st-typing', onclick: () => setOvertype(!overtypeOn()) })
    this.printSource = el('button', {
      type: 'button',
      class: 'st-print-source',
      hidden: true,
      title: 'מקור העמודים להדפסה – פתיחת תצוגה מקדימה',
      onclick: () => import('../pages/printpreview.js').then(m => m.printPreview())
    })
    this.viewBtns = {}
    for (const [k, name, title] of VIEWS)
      this.viewBtns[k] = el(
        'button',
        { class: 'seg', 'data-view': k, onclick: () => actions.setView(k), title, 'aria-pressed': 'false' },
        name
      )
    this.moreBtn = el(
      'button',
      {
        class: 'seg seg-more',
        title: 'תצוגות נוספות',
        'aria-haspopup': 'menu',
        onclick: () => menu(this.moreBtn, statusTidy() ? this.menuItems(actions) : this.viewItems(actions))
      },
      'עוד ▾'
    )
    this.zoomV = el('button', { type: 'button', class: 'zoomv', onclick: () => runCommand('zoom_dialog') })
    // צורת חלון הכתיבה – רציפה או דפים
    this.layoutBtn = el(
      'button',
      {
        class: 'wl-toggle',
        onclick: () => actions.writeLayout?.(),
        title: 'תצוגת דפים (כמו פריסת Word): הביאורים בתחתית כל עמוד, ניתנים לעריכה. לחיצה נוספת: תצוגה רציפה'
      },
      '▭ דפים'
    )
    // בסידור החדש – שני כפתורים שתמיד בשורה, ורואים מה פעיל
    this.modeBtns = {}
    for (const [mode, name] of [
      ['flow', 'רציף'],
      ['pages', 'עמודים'],
      ['word', 'עמודי Word']
    ])
      this.modeBtns[mode] = el(
        'button',
        {
          class: 'seg',
          'data-write': mode,
          'aria-pressed': 'false',
          title: MODE_TITLES[mode],
          onclick: () => this.chooseMode(mode, actions)
        },
        name
      )
    this.modeSeg = el(
      'div',
      { class: 'view-seg write-seg', role: 'group', 'aria-label': 'צורת הכתיבה' },
      ...Object.values(this.modeBtns)
    )
    this.noteBtns = {}
    for (const k of NOTE_MAIN)
      this.noteBtns[k] = el(
        'button',
        { class: 'seg', 'data-note-open': k, 'aria-pressed': 'false', onclick: () => switchNoteOpen(k) },
        NOTE_OPEN_NAMES[k]
      )
    this.noteMore = el(
      'button',
      {
        class: 'seg nseg-more',
        'aria-haspopup': 'menu',
        title: 'עוד צורות לפתיחת ביאור',
        onclick: () =>
          menu(
            this.noteMore,
            NOTE_MORE.map(k => ({
              label: (noteOpenPref() === k ? '✓ ' : '') + NOTE_OPEN_NAMES[k],
              run: () => switchNoteOpen(k)
            }))
          )
      },
      '▾'
    )
    this.noteSeg = el(
      'div',
      { class: 'note-open-seg', role: 'group', 'aria-label': 'איפה הביאורים נפתחים' },
      el('span', { class: 'seg-lbl' }, 'ביאורים:'),
      ...Object.values(this.noteBtns),
      this.noteMore
    )
    this.sideBtn = el('button', {
      class: 'side-toggle',
      onclick: () => actions.toggleSide(),
      title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)',
      html: svg('panel-right') + ' חלונית צד'
    })
    this.viewSeg = el(
      'div',
      { class: 'view-seg', role: 'group', 'aria-label': 'תצוגה' },
      ...Object.values(this.viewBtns),
      this.moreBtn
    )
    this.controls = el(
      'div',
      { class: 'status-controls' },
      this.sideBtn,
      this.pages,
      this.live.printed,
      this.live.place,
      this.words,
      copies,
      this.notes,
      this.live.lang,
      this.printSource,
      this.pos,
      this.typeMode,
      this.trackMode,
      el('span', { class: 'sp' }),
      this.layoutBtn,
      this.noteSeg,
      this.modeSeg,
      this.viewSeg,
      el(
        'div',
        { class: 'zoom-grp', role: 'group', 'aria-label': 'גודל הכתיבה' },
        el('button', { onclick: () => actions.zoom(-1), title: 'הקטנה' }, '−'),
        this.live.slider,
        el('button', { onclick: () => actions.zoom(1), title: 'הגדלה' }, '+'),
        this.zoomV
      )
    )
    // לחיצה ימנית, כמו ב־Word: מה מוצג בשורה
    this.el = el(
      'div',
      {
        class: 'status',
        oncontextmenu: e => {
          e.preventDefault()
          menu({ x: e.clientX, y: e.clientY }, [{ label: 'מה מוצג בשורה', cls: 'mhead' }, ...shownItems()])
        }
      },
      this.controls
    )
    this.arrange()
    this.countedDoc = null
    this.syncTypeMode()
    for (const name of ['meta', 'tab', 'ribbon']) events.on(name, () => this.syncTrack())
    events.on('typing-mode', () => this.syncTypeMode())
    this.update = debounce(() => this.refresh(), 250)
    events.on('selection', this.update)
    events.on('preview-zoom', zoom => {
      if (this.view === 'pages' || this.view === 'onpage') this.syncWritingZoom(zoom)
    })
    events.on('layout', r => {
      this.bookPages = r.total || r.pages.length
      this.syncPrintSource()
    })
    // בפריסת הדפסה מספר העמודים הוא מספר דפי הכתיבה
    events.on('pagewrite', r => {
      this.pwPages = r.pages
      this.syncPrintSource()
    })
    events.on('word-pages', count => {
      this.pwPages = count
      this.syncPrintSource()
    })
    events.on('pagewrite', r => {
      this.layoutBtn.title = 'תצוגת דפים: ' + r.pages + ' דפי כתיבה. לחיצה: מעבר בין תצוגת דפים לתצוגה רציפה'
    })
    events.on('tab', () => {
      if (userPrefs.prefs?.uxNavigation !== false) {
        this.pwPages = null
        this.bookPages = null
        this.syncPrintSource()
      }
    })
    events.on('meta', () => this.syncPrintSource())
    events.on('word-pane', () => this.syncPrintSource())
    events.on('view-changed', () => this.syncPrintSource())
    events.on('ribbon', () => {
      this.arrange()
      this.countedDoc = null
      this.refresh()
      this.syncPrintSource()
    })
  }

  // מה מוצג בשורה ומקום הכפתור "עוד": בסוף השורה בסידור החדש, ליד התצוגות בקודם
  arrange() {
    const parts = {
      notes: this.notes,
      style: this.pos,
      print: this.printSource,
      layout: this.layoutBtn,
      noteOpen: this.noteSeg,
      page: this.pages,
      printed: this.live.printed,
      place: this.live.place,
      words: this.words,
      lang: this.live.lang,
      slider: this.live.slider
    }
    for (const [key, node] of Object.entries(parts)) node.classList.toggle('st-off', !statusShown(key))
    this.modeSeg.classList.toggle('st-off', !statusTidy())
    const home = statusTidy() ? this.controls : this.viewSeg
    if (this.moreBtn.parentNode !== home) home.append(this.moreBtn)
    this.moreBtn.title = statusTidy() ? 'מידע, צורת הכתיבה ותצוגות נוספות' : 'תצוגות נוספות'
  }

  syncTrack() {
    const on = recording()
    this.trackMode.hidden = !canTrack() || (!on && !(userPrefs.prefs.statusShow || []).includes('track'))
    this.trackMode.textContent = on ? 'מעקב פועל' : 'מעקב כבוי'
    this.trackMode.classList.toggle('on', on)
    this.trackMode.setAttribute('aria-pressed', String(on))
    this.trackMode.title = on
      ? 'מעקב אחר שינויים פועל: מה שמוסיפים ומוחקים נרשם. לחיצה מכבה'
      : 'מעקב אחר שינויים כבוי. לחיצה מפעילה'
  }

  syncTypeMode() {
    const over = overtypeOn()
    this.typeMode.hidden = !over && !typingOn('insertKey')
    this.typeMode.textContent = over ? 'דריסה' : 'הוספה'
    this.typeMode.classList.toggle('on', over)
    this.typeMode.setAttribute('aria-pressed', String(over))
    this.typeMode.title = over
      ? 'מצב דריסה: מה שמקלידים מחליף את הטקסט שאחרי הסמן. לחיצה חוזרת להוספה'
      : 'מצב הוספה: הטקסט שאחרי הסמן נדחק. לחיצה עוברת לדריסה'
  }

  viewItems(actions) {
    return MORE_VIEWS.map(([k, label, key, title, ic]) => ({
      html: svg(ic) + ' ' + label,
      key,
      title,
      cls: this.view === k ? 'on' : '',
      // מ"רושם" אל "עמודים" עוברים דרך הפקודה: שתיהן אותה תצוגה, וההבדל הוא רק אם כותבים בה
      run: () => (k === 'pages' ? runCommand('view_pages') : actions.setView(k))
    }))
  }

  menuItems(actions) {
    this.refresh()
    return moreItems({
      info: [this.words.textContent, this.notes.textContent, this.pages.textContent, this.pos.textContent],
      layout: this.layoutBtn.hidden ? null : { pages: this.writeLayout === 'pages', set: actions.writeLayout },
      noteOpen: this.noteSeg.hidden
        ? null
        : {
            now: noteOpenPref(),
            names: Object.fromEntries([...NOTE_MAIN, ...NOTE_MORE].map(k => [k, NOTE_OPEN_NAMES[k]])),
            set: switchNoteOpen
          },
      views: this.viewItems(actions),
      print: this.printSource.hidden
        ? null
        : { label: this.printSource.textContent, run: () => this.printSource.click() }
    })
  }

  syncPrintSource() {
    const meta = docState.meta
    const enabled = userPrefs.prefs?.uxNavigation !== false
    this.printSource.hidden = !enabled || !meta || !!meta.word || !!meta.leaflet
    this.syncPages()
    if (this.printSource.hidden) return
    const writing = usesWritingPages()
    const bookName =
      meta.layout?.mine?.name ||
      {
        regular: 'רגיל',
        mb: 'משנה ברורה',
        sa: 'שולחן ערוך',
        gemara: 'דף גמרא',
        parallel: 'טקסט מקביל'
      }[meta.layout?.template] ||
      'עימוד הספר'
    const source = printsWord()
      ? 'Word'
      : writing
        ? 'דפי הכתיבה'
        : printLayoutOn() && meta.settings.plPaginate === 'basic'
          ? 'עימוד בסיסי'
          : bookName
    const label = 'להדפסה: ' + source
    if (this.printSource.textContent !== label) this.printSource.textContent = label
    const oldPreview = userPrefs.prefs?.uxPrint === false && writing && !plPrintPages()
    const hint =
      'מקור ההדפסה הישירה: ' +
      source +
      (oldPreview ? '. התצוגה המקדימה במצב הקודם מציגה את עימוד הספר' : '. לחיצה פותחת תצוגה מקדימה')
    if (this.printSource.title !== hint) {
      this.printSource.title = hint
      this.printSource.setAttribute('aria-label', hint)
    }
  }

  // העמוד הנוכחי מתוך כל העמודים; כשהחיבור לא מחולק עכשיו לעמודים – המספר האחרון הידוע
  syncPages() {
    const live = statusTidy() ? livePages(this.live.byCaret) : null,
      writing = printLayoutOn() || !!docState.meta?.word || usesWritingPages(),
      count = writing ? this.pwPages : this.bookPages,
      long = userPrefs.prefs?.uxNavigation === false ? ' עמודים' : writing ? ' דפי כתיבה' : ' עמודי עימוד',
      rest = count == null ? '' : statusTidy() ? countText('pages', count) : count + long,
      text = live?.text || rest
    if (this.pages.textContent !== text) this.pages.textContent = text
    this.pages.title = (live?.title || (writing ? 'מספר דפי הכתיבה' : 'מספר עמודי העימוד')) + '. לחיצה: מעבר אל עמוד'
    this.live.printed.textContent = live?.printed || ''
  }

  // מצב הכפתורים לפי התצוגה הנוכחית
  sync({ view, zoom, outline, writeLayout }) {
    this.writeLayout = writeLayout
    this.layoutBtn.classList.toggle('on', writeLayout === 'pages')
    this.layoutBtn.innerHTML = writeLayout === 'pages' ? svg('file') + ' דפים' : svg('align-justify') + ' רציף'
    for (const [mode, b] of Object.entries(this.modeBtns)) {
      b.classList.toggle('on', mode === writeLayout)
      b.setAttribute('aria-pressed', String(mode === writeLayout))
    }
    this.sideBtn.classList.toggle('on', !!outline)
    this.view = view
    for (const [k, b] of Object.entries(this.viewBtns)) {
      b.classList.toggle('on', k === view)
      b.setAttribute('aria-pressed', String(k === view))
    }
    // במסמך Word ובעלון אין כתיבה בתוך העמוד המעומד
    this.viewBtns.onpage.hidden = !!docState.meta?.word || !!docState.meta?.leaflet
    const more = MORE_VIEWS.find(([k]) => k === view)
    this.moreBtn.classList.toggle('on', !!more)
    this.moreBtn.innerHTML = more ? svg(more[4]) + ' ' + more[1] + ' ▾' : 'עוד ▾'
    // דפים/רציף שייך לחלון הכתיבה – מוצג רק כשיש חלון כתיבה
    this.layoutBtn.hidden = !(view === 'write' || view === 'split')
    // הבורר השני – מוצג עם חלון הכתיבה; בתצוגת דפים אפור (שם הביאורים תמיד בתחתית העמוד)
    const nm = noteOpenPref(),
      pagesMode = writeLayout === 'pages',
      plain = !docState.meta?.word && !docState.meta?.leaflet
    this.noteSeg.hidden = this.modeSeg.hidden = this.layoutBtn.hidden || !plain
    // במסמך Word: דפים, או עמודים של המנוע השני (ui/wordpages)
    if (wordPagesOffered()) this.modeSeg.hidden = false
    for (const mode of ['flow', 'word']) {
      const why = this.notHere(mode)
      this.modeBtns[mode].setAttribute('aria-disabled', String(!!why))
      this.modeBtns[mode].title = why || MODE_TITLES[mode]
    }
    this.noteSeg.classList.toggle('dim', pagesMode)
    this.noteSeg.title = pagesMode
      ? 'בתצוגת דפים הביאורים תמיד בתחתית העמוד. הבחירה כאן חלה בתצוגה הרציפה'
      : 'איפה הביאורים נפתחים לכתיבה (לחיבור הזה; נשמר במחשב, לא בקובץ)'
    for (const [k, b] of Object.entries(this.noteBtns)) {
      b.classList.toggle('on', k === nm)
      b.setAttribute('aria-pressed', String(k === nm))
    }
    this.noteMore.classList.toggle('on', NOTE_MORE.includes(nm))
    this.noteMore.textContent = NOTE_MORE.includes(nm) ? NOTE_OPEN_NAMES[nm] + ' ▾' : '▾'
    this.syncWritingZoom(zoom)
  }

  /** למה צורת הכתיבה אינה אפשרית במסמך הפתוח @param {string} mode */
  notHere(mode) {
    if (mode === 'flow') return docState.meta?.word ? 'במסמך Word כותבים על עמודים, ואין בו תצוגה רציפה' : ''
    return mode !== 'word' || docState.meta?.word ? '' : 'רק במסמך Word ‏(‎.docx). בחיבור רושם (KTAV) עוד אי אפשר'
  }
  /** @param {string} mode @param {any} actions */
  chooseMode(mode, actions) {
    const why = this.notHere(mode)
    if (why) services.toast(why)
    else if (docState.meta?.word) chooseWordPages(mode === 'word')
    else actions.writeLayout?.(mode)
  }

  syncWritingZoom(zoom) {
    const label = Math.round(zoom * 100) + '%'
    if (this.zoomV.textContent !== label) this.zoomV.textContent = label
    this.zoomV.title = 'גודל התצוגה: בחירת אחוז או התאמה לעמוד'
    this.live.showZoom(zoom)
  }

  refresh() {
    if (!docState.view) return
    const doc = docState.view.state.doc
    if (this.countedDoc !== doc) {
      this.countedDoc = doc
      const { words, notes } = countAll(doc)
      this.wordCount = words
      this.notes.textContent = countText('notes', notes)
    }
    const picked = selectedWords(),
      words = countText('words', this.wordCount)
    this.words.textContent = picked ? picked.toLocaleString('he-IL') + ' מתוך ' + words : words
    this.syncPages()
    this.live.refresh(statusShown)
    const $f = docState.view.state.selection.$from
    let blk = null
    for (let d = $f.depth; d >= 0; d--)
      if ($f.node(d).isTextblock) {
        blk = $f.node(d)
        break
      }
    if (blk)
      this.pos.textContent =
        blk.type.name === 'heading'
          ? 'כותרת ' + blk.attrs.level
          : 'סגנון: ' +
            ((docState.meta.styles.para[blk.attrs.style || docState.meta.settings.defaultStyle] || {}).name || '')
    if (docState.activeInner)
      this.pos.textContent = 'עורך ביאור: ' + docState.sys(docState.activeInner.node.attrs.sys).name
    // בתוך ביאור השם מוצג תמיד – כדי שיהיה ברור איפה כותבים
    this.pos.classList.toggle('st-off', !docState.activeInner && !statusShown('style'))
    this.pos.title = this.pos.textContent // שם ארוך מקוצר בשורה; המלא בריחוף
  }
}
