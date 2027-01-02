// הפס הצהוב שמעל חלון העבודה, לפי סוג הקובץ: מסמך Word – מצב תאימות; חיבור שנשמר כ־‎.ktav – לא נפתח ב־Word, עם המרה;
// עלון – מצב ניסיוני.
// ✕ מסיר אותו מהחיבור הזה עד שייפתח שוב, ו"אל תציג שוב" – מכל הקבצים מהסוג הזה (ההעדפות wordBar, ktavBar ו־leafletBar).
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { WORD_OFF } from '../../word/wordmode.js'
import { exportAs } from '../../io/fileops/export.js'
import { icon } from '../svgicon.js'

const conversionHint =
  'חיבור רושם יחליף את לשונית ה־Word. קובץ ה־Word המקורי לא ישתנה. שמרו את החיבור החדש כקובץ ‎.ktav.'

const closed = new WeakSet() // לשוניות שהפס הוסר מהן

/** סוג הפס של הלשונית, או '' כשאין @returns {'word' | 'ktav' | 'leaflet' | ''} */
function barOf(tab, meta) {
  if (!tab || !meta || closed.has(tab)) return ''
  if (meta.leaflet) return userPrefs.prefs.leafletBar === false ? '' : 'leaflet'
  if (meta.word) return userPrefs.prefs.wordBar === false ? '' : 'word'
  return /\.ktav$/i.test(tab.fileName || '') && userPrefs.prefs.ktavBar !== false ? 'ktav' : ''
}

/** הפס דוחף את חלון העבודה. גלילה באותו מרחק משאירה את השורה שכותבים בה במקומה על המסך @param {number} by */
function keepPlace(by) {
  for (const pane of document.querySelectorAll('.main > :is(.editor-pane, .pages-pane, .desk-pane, .wp-pane)'))
    pane.scrollTop += by
}

export class WordBar {
  constructor() {
    /** @type {any} הלשונית שהפס מוצג לפיה עכשיו */
    this.tab = null
    this.msg = el('span', { class: 'wb-msg' })
    this.el = el(
      'div',
      { class: 'word-bar hidden', role: 'status', dir: 'rtl' },
      (this.badge = el('span', { class: 'wb-ic', 'aria-hidden': 'true' }, 'W')),
      this.msg,
      (this.toWord = el(
        'button',
        {
          class: 'btn pri wb-export',
          title: 'נוצר קובץ Word חדש. החיבור וקובץ ה־‎.ktav לא משתנים',
          onclick: () => exportAs('docx', { pick: true })
        },
        'המרה ל־Word'
      )),
      (this.more = el('button', { class: 'btn wb-more', onclick: () => this.details() }, 'מה לא זמין?')),
      (this.convert = el(
        'button',
        {
          class: 'btn pri wb-convert',
          title: conversionHint,
          'aria-description': conversionHint,
          onclick: () => services.file.convertWord()
        },
        'המרה לחיבור רושם'
      )),
      el('button', { class: 'btn wb-never', onclick: () => this.never() }, 'אל תציג שוב'),
      el('button', {
        class: 'wb-close',
        title: 'הסרת הפס',
        'aria-label': 'הסרת הפס',
        html: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
        onclick: () => this.close()
      })
    )
    this.style = el(
      'style',
      { id: 'word-off-css' },
      `body.word-doc .rb:is(${[...WORD_OFF].map(id => `[data-cmd="${id}"]`).join(',')}){opacity:.35}`
    )
    document.head.append(this.style)
    events.on('tab', () => this.sync())
    events.on('meta', () => this.sync())
    events.on('tabs', () => this.sync())
    events.on('format-bar', () => this.sync())
    events.on('word-layout', () => this.syncLayout())
  }
  sync() {
    const word = !!docState.meta?.word,
      bar = barOf(docState.tab, docState.meta),
      // הפס מופיע או נעלם בחיבור שכבר מוצג (שמירה ראשונה, הסרה), ולא עם מעבר ללשונית אחרת
      shifts = this.tab === docState.tab && this.el.classList.contains('hidden') === !!bar,
      was = shifts ? this.el.offsetHeight : 0
    this.tab = docState.tab
    document.body.classList.toggle('word-doc', word)
    this.el.classList.toggle('hidden', !bar)
    for (const b of [this.more, this.convert]) b.hidden = !word
    this.toWord.hidden = bar !== 'ktav'
    this.badge.textContent = bar === 'leaflet' ? '!' : 'W'
    this.syncLayout()
    if (bar === 'ktav')
      this.msg.textContent =
        'חיבור רושם (‎.ktav) – הפורמט הזה לא נתמך ב־Word. אפשר להמיר את החיבור לקובץ Word (‎.docx).'
    if (bar === 'leaflet')
      this.msg.textContent =
        'העלון במצב ניסיוני: ייתכנו בו תקלות, והוא עוד עשוי להשתנות. כדאי לשמור לעתים קרובות, ולבדוק את הדפים לפני הדפסה.'
    if (word)
      this.msg.textContent =
        'מסמך Word – מצב תאימות. המסמך מוצג בצורתו ובתבניתו, וחלק מהיכולות של רושם אינן זמינות בפורמט הזה. השמירה (Ctrl+S) היא לקובץ ‎.docx' +
        (docState.tab?.wordFile ? ' (' + docState.tab.wordFile + ')' : '') +
        '.'
    if (shifts) keepPlace(this.el.offsetHeight - was)
  }
  close() {
    closed.add(docState.tab)
    this.sync()
  }
  never() {
    const bar = barOf(docState.tab, docState.meta)
    if (!bar) return
    userPrefs.prefs[bar + 'Bar'] = false
    userPrefs.savePrefs()
    this.sync()
    services.toast('הפס לא יוצג שוב. אפשר להחזיר אותו בהגדרות, ליד "פתיחת מסמכי Word".')
  }
  // תצוגת העימוד (ניסיוני): הכפתור נוצר, והקוד שלה נטען, רק כשהמתג שב"הגדרות › למפתחים" דולק
  syncLayout() {
    if (!userPrefs.prefs.wordLayout || !docState.meta?.word) {
      this.layout?.remove()
      this.layout = null
      return
    }
    this.layout ||= el(
      'button',
      {
        class: 'btn wb-layout',
        title: 'תצוגת עימוד תורני של המסמך, ליד העורך. קובץ ה־Word לא משתנה',
        onclick: () => import('../pages/wordlayout.js').then(m => m.toggle())
      },
      'תצוגת עימוד'
    )
    if (!this.layout.isConnected) this.more.before(this.layout)
    this.layout.setAttribute('aria-pressed', String(!!document.querySelector('.wl-pane')))
  }
  details() {
    const warn = docState.meta?.word?.warnings || []
    dialog({
      title: 'מסמך Word – מה זמין ומה לא',
      size: 'mid',
      body: el(
        'div',
        { class: 'word-details' },
        el(
          'p',
          {},
          'במצב תאימות המסמך נשאר מסמך Word: הסגנונות, המספור, הערות השוליים ומידות העמוד שלו נשמרים, וכל פסקה שלא נערכה נשמרת בקובץ בדיוק כמו במקור.'
        ),
        el('h3', {}, 'זמין'),
        el(
          'ul',
          {},
          ...[
            'כתיבה ועריכה בתצוגת דפים, עם הערות השוליים בתחתית העמוד',
            'סגנונות הפסקה והתו של המסמך (חלונית הסגנונות)',
            'הדגשה, נטוי, קו תחתון, צבע, גופן וגודל, יישור, ריווח והזחה',
            'הערות שוליים והערות סיום',
            'טבלאות ותמונות, חיפוש והחלפה, כלי טקסט',
            'עריכת הכותרות העליונות והתחתונות של המסמך, ועמוד ראשון שונה',
            'גלישת טקסט סביב תמונות, צורות ותיבות טקסט, והזזה ושינוי גודל שלהן ב״עמודי Word״',
            'מספר עמוד ושדות, שפת הטקסט, מקטעים, תוכן עניינים ונוסחאות',
            'הערות מגיה ומעקב אחר שינויים, עם אלה שכבר נמצאים בקובץ'
          ].map(t => el('li', {}, t))
        ),
        el('h3', {}, 'לא זמין (רק בחיבור רושם)'),
        el(
          'ul',
          {},
          ...[
            'עימוד תורני (משנה ברורה, גמרא, שולחן ערוך, טקסט מקביל) וחלונית העמודים',
            'מערכות ביאורים מלבד הערות שוליים וסיום, כותרות צד',
            'סגנונות רושם (דיבור המתחיל, מקור, הזחת שורה שנייה ועוד) ועיצוב סוגריים',
            'ליטוש עמודים, דף שער מעוצב, הדפסה לבית דפוס'
          ].map(t => el('li', {}, t))
        ),
        warn.length ? el('h3', {}, 'במסמך הזה') : '',
        warn.length ? el('ul', {}, ...warn.map(t => el('li', {}, t))) : '',
        el('p', { class: 'hint' }, conversionHint)
      ),
      buttons: [{ label: 'המרה לחיבור רושם', cls: 'pri', click: () => services.file.convertWord() }, { label: 'סגירה' }]
    })
  }
}
