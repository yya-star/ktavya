// 2.10: סרגל "מסמך Word" – מוצג מעל חלון העבודה כשהלשונית הפעילה היא מסמך Word במצב תאימות
import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { WORD_OFF } from '../../word/wordmode.js'

export class WordBar {
  constructor() {
    this.msg = el('span', { class: 'wb-msg' })
    this.el = el('div', { class: 'word-bar hidden', role: 'status', dir: 'rtl' },
      el('span', { class: 'wb-ic', 'aria-hidden': 'true' }, 'W'),
      this.msg,
      el('button', { class: 'btn wb-more', onclick: () => this.details() }, 'מה לא זמין?'),
      el('button', { class: 'btn pri wb-convert', onclick: () => app.file.convertWord() }, 'המרה לחיבור כתביא'))
    this.style = el('style', { id: 'word-off-css' }, `body.word-doc .rb:is(${[...WORD_OFF].map(id => `[data-cmd="${id}"]`).join(',')}){opacity:.35}`)
    document.head.append(this.style)
    app.on('tab', () => this.sync())
    app.on('meta', () => this.sync())
    app.on('tabs', () => this.sync())
  }
  sync() {
    const word = !!app.meta?.word
    document.body.classList.toggle('word-doc', word)
    this.el.classList.toggle('hidden', !word)
    if (word) this.msg.textContent = 'מסמך Word – מצב תאימות. המסמך מוצג בצורתו ובתבניתו, וחלק מהיכולות של כתביא אינן זמינות בפורמט הזה. השמירה (Ctrl+S) היא לקובץ ‎.docx' + (app.tab?.wordFile ? ' (' + app.tab.wordFile + ')' : '') + '.'
  }
  details() {
    const warn = app.meta?.word?.warnings || []
    dialog({
      title: 'מסמך Word – מה זמין ומה לא', size: 'mid',
      body: el('div', { class: 'word-details' },
        el('p', {}, 'במצב תאימות המסמך נשאר מסמך Word: הסגנונות, המספור, הערות השוליים ומידות העמוד שלו נשמרים, וכל פסקה שלא נערכה נשמרת בקובץ בדיוק כמו במקור.'),
        el('h3', {}, 'זמין'),
        el('ul', {}, ...['כתיבה ועריכה בתצוגת דפים, עם הערות השוליים בתחתית העמוד', 'סגנונות הפסקה והתו של המסמך (חלונית הסגנונות)', 'הדגשה, נטוי, קו תחתון, צבע, גופן וגודל, יישור, ריווח והזחה', 'הערות שוליים והערות סיום', 'טבלאות ותמונות, חיפוש והחלפה, כלי טקסט'].map(t => el('li', {}, t))),
        el('h3', {}, 'לא זמין (רק בחיבור כתביא)'),
        el('ul', {}, ...['עימוד תורני (משנה ברורה, גמרא, שולחן ערוך, טקסט מקביל) וחלונית העמודים', 'מערכות ביאורים מלבד הערות שוליים וסיום, כותרות צד', 'סגנונות כתביא (דיבור המתחיל, מקור, הזחת שורה שנייה ועוד) ועיצוב סוגריים', 'ליטוש עמודים, דף שער, תוכן עניינים, הדפסה לבית דפוס'].map(t => el('li', {}, t))),
        warn.length ? el('h3', {}, 'במסמך הזה') : '',
        warn.length ? el('ul', {}, ...warn.map(t => el('li', {}, t))) : '',
        el('p', { class: 'hint' }, '"המרה לחיבור כתביא" יוצרת עותק חדש עם כל היכולות. מסמך ה־Word המקורי נשאר פתוח בלשונית שלו.')),
      buttons: [{ label: 'המרה לחיבור כתביא', cls: 'pri', click: () => app.file.convertWord() }, { label: 'סגירה' }],
    })
  }
}
