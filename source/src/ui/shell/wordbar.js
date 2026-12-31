// סרגל "מסמך Word" – מוצג מעל חלון העבודה כשהלשונית הפעילה היא מסמך Word במצב תאימות
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { WORD_OFF } from '../../word/wordmode.js'

const conversionHint =
  'חיבור רושם יחליף את לשונית ה־Word. קובץ ה־Word המקורי לא ישתנה. שמרו את החיבור החדש כקובץ ‎.ktav.'

export class WordBar {
  constructor() {
    this.msg = el('span', { class: 'wb-msg' })
    this.el = el(
      'div',
      { class: 'word-bar hidden', role: 'status', dir: 'rtl' },
      el('span', { class: 'wb-ic', 'aria-hidden': 'true' }, 'W'),
      this.msg,
      (this.more = el('button', { class: 'btn wb-more', onclick: () => this.details() }, 'מה לא זמין?')),
      el(
        'button',
        {
          class: 'btn pri wb-convert',
          title: conversionHint,
          'aria-description': conversionHint,
          onclick: () => services.file.convertWord()
        },
        'המרה לחיבור רושם'
      )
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
    events.on('word-layout', () => this.syncLayout())
  }
  sync() {
    const word = !!docState.meta?.word
    document.body.classList.toggle('word-doc', word)
    this.el.classList.toggle('hidden', !word)
    this.syncLayout()
    if (word)
      this.msg.textContent =
        'מסמך Word – מצב תאימות. המסמך מוצג בצורתו ובתבניתו, וחלק מהיכולות של רושם אינן זמינות בפורמט הזה. השמירה (Ctrl+S) היא לקובץ ‎.docx' +
        (docState.tab?.wordFile ? ' (' + docState.tab.wordFile + ')' : '') +
        '.'
  }
  // תצוגת העימוד (ניסיוני): הכפתור נוצר, והקוד שלה נטען, רק כשהמתג שב"הגדרות › למפתחים" דולק
  syncLayout() {
    if (!userPrefs.prefs.wordLayout) {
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
            'טבלאות ותמונות, חיפוש והחלפה, כלי טקסט'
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
            'ליטוש עמודים, דף שער, תוכן עניינים, הדפסה לבית דפוס'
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
