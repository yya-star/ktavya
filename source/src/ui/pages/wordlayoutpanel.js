// @ts-check
// "מקום ומראה" בתצוגת העימוד של מסמך Word: לכל סגנון הערה – איפה הוא עומד בעמוד ואיך הוא נראה. כל בחירה נרשמת ברשומת העימוד
// שבקובץ (word/wordlayout/record.js) ונכנסת לביטול הרגיל. הטקסט והסגנונות של המסמך לא משתנים
import { docState } from '../../ctx/doc.js'
import { editDocument } from '../../commands/metaedit.js'
import { mbLookOn } from '../../doc/mblook.js'
import { setPosition } from '../../doc/notegroups.js'
import { MARK_FORMATS, el } from '../../util.js'
import { withChoices } from '../../word/wordlayout/record.js'
import { toast } from '../dom.js'

/** @type {[string, string][]} */
const PLACES = [
  ['bottom', 'בתחתית העמוד'],
  ['margin', 'בשולי העמוד'],
  ['end', 'בסוף החיבור'],
  ['inner', 'בצד הפנימי'],
  ['outer', 'בצד החיצוני'],
  ['hidden', 'לא מוצג']
]
const SIZES = [5, 40]

export class ChoicesPanel {
  /** @param {() => { copy: any, template: string, record: string } | null} state מה שמוצג עכשיו; null – אין עימוד */
  constructor(state) {
    this.state = state
    this.el = el('div', { class: 'wl-choices', role: 'group', 'aria-label': 'מקום ומראה', hidden: true })
    this.shown = ''
  }

  toggle() {
    this.el.hidden = !this.el.hidden
    this.shown = ''
    this.render()
    return !this.el.hidden
  }

  render() {
    const now = this.state()
    if (this.el.hidden || !now) return
    const { layout, systems } = now.copy.meta,
      beside = layout.template === 'sa' || layout.template === 'gemara',
      rows = systems
        .filter(s => s.role !== 'end')
        .map(s => ({ s, sec: layout.sections.find(x => x.systems.includes(s.id)) }))
        .filter(r => r.sec)
    // שורה שלא השתנתה לא נבנית שוב, כדי שהמיקוד יישאר בפקד
    const key = JSON.stringify([now.template, rows.map(({ s, sec }) => [s, sec])])
    if (key === this.shown) return
    this.shown = key
    const at = /** @type {HTMLElement | null} */ (document.activeElement)?.dataset?.choice
    this.el.replaceChildren(
      ...rows.map(({ s, sec }) => this.row(s, sec, beside)),
      el('p', { class: 'hint' }, 'הבחירה נשמרת בקובץ ה־Word עם התבנית. הטקסט והסגנונות לא משתנים.')
    )
    if (at) /** @type {HTMLElement | null} */ (this.el.querySelector(`[data-choice="${CSS.escape(at)}"]`))?.focus()
  }

  /** @param {any} s @param {any} sec @param {boolean} beside */
  row(s, sec, beside) {
    const list = (field, label, options, value, on) => {
      const box = el(
        'select',
        { class: 'rsel', 'data-choice': s.id + '.' + field, 'aria-label': label + ': ' + s.name, title: label },
        ...options.map(([v, name]) => el('option', { value: v }, name))
      )
      box.value = String(value)
      box.onchange = () => on(box.value)
      return box
    }
    const size = el('input', {
      type: 'number',
      min: SIZES[0],
      max: SIZES[1],
      step: 0.5,
      value: sec.fontSize,
      'data-choice': s.id + '.size',
      'aria-label': 'גודל האותיות: ' + s.name,
      title: 'גודל האותיות'
    })
    size.onchange = () => {
      const v = Number(size.value)
      if (size.value && v >= SIZES[0] && v <= SIZES[1]) this.choose([[s, 'size', v]])
      else size.value = sec.fontSize
    }
    const title = el('input', {
      type: 'checkbox',
      checked: sec.showTitle ? true : null,
      'data-choice': s.id + '.title',
      'aria-label': 'כותרת: ' + s.name
    })
    title.onchange = () => this.choose([[s, 'title', title.checked]])
    return el(
      'div',
      { class: 'wl-row' },
      el('strong', { translate: 'no' }, s.name),
      list('place', 'מקום', beside ? PLACES : PLACES.filter(([k]) => k !== 'inner' && k !== 'outer'), sec.position, v =>
        this.place(s, sec, v)
      ),
      list(
        'cols',
        'טורים',
        [1, 2, 3].map(n => [n, n === 1 ? 'טור אחד' : n + ' טורים']),
        sec.columns || 1,
        v => this.choose([[s, 'cols', +v]])
      ),
      list(
        'mark',
        'הציון',
        Object.entries(MARK_FORMATS).map(([k, f]) => [k, f.name]),
        s.markFmt,
        v => this.choose([[s, 'mark', v]])
      ),
      size,
      el('label', {}, title, ' כותרת')
    )
  }

  /** בכל צד של הטקסט עומד פירוש אחד, ולכן מי שהיה שם עובר, וגם המקום החדש שלו נרשם */
  place(s, sec, to) {
    const now = this.state()
    if (!now) return
    if (to === 'hidden') return this.choose([[s, 'show', false]])
    const { systems, layout } = now.copy.meta,
      L = JSON.parse(JSON.stringify(layout)),
      own = L.sections.find(x => x.id === sec.id)
    setPosition(L, own, to)
    /** @type {[any, string, any][]} */
    const list = [
      [s, 'place', to],
      [s, 'show', true]
    ]
    for (const x of L.sections) {
      const was = layout.sections.find(y => y.id === x.id),
        other = systems.find(y => x.systems.includes(y.id))
      if (x.id !== sec.id && other && was.position !== x.position && x.position !== 'hidden')
        list.push([other, 'place', x.position])
    }
    this.choose(list)
  }

  /** @param {[any, string, any][]} list */
  choose(list) {
    const now = this.state()
    if (!now || !docState.tab?.meta?.word) return
    const text = withChoices(now.record, now.template, list, mbLookOn())
    if (text == null) {
      this.shown = ''
      this.render()
      return toast('הגדרות העימוד שבקובץ לא ניתנות לקריאה, ולכן הבחירה לא נרשמה.')
    }
    editDocument(meta => (meta.word.layoutRecord = text))
  }
}
