// @ts-check
// החלקים החיים של שורת המצב, כמו ב־Word: העמוד הנוכחי, המילים שבקטע המסומן, מקום הסמן, השפה ומחוון הזום
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { el, debounce } from '../../util.js'
import { STYLE_LANGS, langOf } from '../../doc/paraframe.js'
import { schema } from '../../doc/schema.js'
import { TEXT_LANGS } from '../../doc/textlang.js'
import { countDoc, countSelection, total } from '../../doc/textcount.js'
import { runCommand } from '../../commands.js'
import { commandMenuItem } from '../commandmenu.js'
import { menu } from '../dom.js'
import { caretLine } from '../view/lines.js'
import { caretShown, livePagesText, pagesNow, printedLabel } from '../view/pagenow.js'
import { sliderZoom, zoomSlider } from '../view/zoomscale.js'

const SCROLL_WAIT = 120

/** "עמוד 3 מתוך 12" לפי מה שעל המסך; null – החיבור לא מחולק עכשיו לעמודים @param {boolean} [byCaret] */
export function livePages(byCaret = false) {
  const now = pagesNow()
  if (!now) return null
  const page = Math.max(
    0,
    Math.min(now.count - 1, byCaret || (now.source === 'writing' && caretShown()) ? now.caret() : now.visible())
  )
  return {
    text: livePagesText(page, now.count),
    printed: 'מספר בדף: ' + printedLabel(page),
    title: now.source === 'writing' ? 'העמוד הנוכחי בדפי הכתיבה' : 'העמוד הנוכחי בעימוד הספר'
  }
}

/** כמה מילים יש בקטע המסומן, בגוף או בביאור שעורכים; 0 – אין סימון */
export function selectedWords() {
  const state = docState.activeView()?.state,
    count = state && countSelection(state)
  return count ? total(count).words : 0
}
/** @param {import('prosemirror-model').Node} doc */
export function countAll(doc) {
  const count = countDoc(doc),
    sum = total(count)
  return { words: sum.words, notes: sum.notes }
}

function caretPlace() {
  const view = docState.activeView()
  if (!view) return ''
  const place = view.dom.getClientRects().length ? caretLine(view) : null,
    index = docState.view.state.selection.$head.index(0) + 1
  return `פסקה ${index}` + (place ? `, שורה ${place.line}, עמודה ${place.column}` : '')
}

const LANG_NAMES = Object.fromEntries(STYLE_LANGS)
/** השפה שנקבעה לטקסט או לסגנון הפסקה, ואם לא נקבעה – לפי האותיות שליד הסמן */
function caretLanguage() {
  const { $head } = (docState.activeView() || docState.view).state.selection,
    own = schema.marks.lang.isInSet($head.marks())?.attrs.code || langOf($head.parent, docState.meta)
  if (own) return own === 'none' ? 'בלי הגהה' : LANG_NAMES[own]
  const text = $head.parent.isTextblock ? $head.parent.textContent : '',
    at = $head.parentOffset,
    near =
      text
        .slice(Math.max(0, at - 30), at)
        .match(/[A-Za-z\u05d0-\u05ea]/g)
        ?.at(-1) ?? text.match(/[A-Za-z\u05d0-\u05ea]/)?.[0]
  return near && /[A-Za-z]/.test(near) ? LANG_NAMES.en : LANG_NAMES.he
}

export class LiveStatus {
  /** @param {{ zoomTo: (z: number) => void }} actions @param {() => void} onPage העמוד השתנה */
  constructor(actions, onPage) {
    this.printed = el('span', { class: 'st-printed', title: 'המספר שמודפס על העמוד' })
    this.place = el('span', { class: 'st-place', title: 'הפסקה בחיבור, השורה בתוך הפסקה והתו בשורה' })
    this.lang = el('button', {
      type: 'button',
      class: 'st-lang',
      title: 'שפת הטקסט שליד הסמן. לחיצה: בדיקת איות',
      'aria-haspopup': 'menu',
      onclick: () =>
        menu(this.lang, [
          commandMenuItem('spellcheck'),
          '-',
          { label: 'שפת הטקסט המסומן', cls: 'mhead' },
          ...TEXT_LANGS.map(([code]) => commandMenuItem('lang_' + code)),
          commandMenuItem('lang_clear'),
          '-',
          { label: 'השפה בסגנון הפסקה…', run: () => runCommand('styles_pane') }
        ])
    })
    const apply = debounce(() => actions.zoomTo(sliderZoom(+this.slider.value)), 40)
    this.slider = el('input', {
      type: 'range',
      class: 'st-slider',
      min: -100,
      max: 100,
      step: 1,
      value: 0,
      title: 'גודל התצוגה. לחיצה כפולה: 100%',
      'aria-label': 'גודל התצוגה',
      oninput: () => {
        // האמצע נצמד ל־100%
        if (Math.abs(+this.slider.value) < 4) this.slider.value = '0'
        apply()
      },
      ondblclick: () => actions.zoomTo(1)
    })
    // העמוד של הסמן; כשגוללים והסמן כבר לא נראה – העמוד שעל המסך
    const scrolled = debounce(() => {
      this.byCaret = false
      onPage()
    }, SCROLL_WAIT)
    this.byCaret = true
    document.addEventListener(
      'scroll',
      e => {
        if (e.target instanceof Element && e.target.matches('.editor-pane, .pages-pane')) scrolled()
      },
      { capture: true, passive: true }
    )
    events.on('selection', () => (this.byCaret = true))
  }
  /** @param {(key: string) => boolean} shown מה מוצג בשורה: מה שמוסתר לא מחושב */
  refresh(shown) {
    if (shown('place')) this.place.textContent = caretPlace()
    if (shown('lang')) this.lang.textContent = caretLanguage()
  }
  /** @param {number} zoom */
  showZoom(zoom) {
    if (document.activeElement !== this.slider || !this.slider.matches(':active'))
      this.slider.value = String(zoomSlider(zoom))
    this.slider.setAttribute('aria-valuetext', Math.round(zoom * 100) + '%')
  }
}
