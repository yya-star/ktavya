// דיאלוג "עיצוב סוגריים": הקטנה או סגנון לסוגריים, לתוכן שבתוכם או לשניהם, בכל החיבור או בבחירה
import { el } from '../../util.js'
import { app } from '../../ctx.js'
import { schema } from '../../doc/schema.js'
import { dialog, toast } from '../dom.js'
import { TextScanner } from '../../editor/textops.js'

const DEFAULTS = { kinds: ['round'], what: 'all', pct: 85, charStyle: '', bold: false, color: '', notes: true }
const CHAR_STYLES = [['', 'ללא'], ['source', 'מקור'], ['rashi', 'כתב רש״י'], ['quote', 'ציטוט'], ['inline_note', 'ביאור משולב']]

export class BracketsDialog {
  static open() { new BracketsDialog().show() }

  constructor() {
    this.o = { ...DEFAULTS, ...(app.prefs.brackets || {}) }
    const sel = app.view.state.selection
    this.inSelection = !sel.empty && sel.to - sel.from > 2
  }

  save() { app.prefs.brackets = this.o; app.savePrefs() }

  scanArgs() {
    const sel = app.view.state.selection, o = this.o
    return { kinds: o.kinds, what: o.what, notes: o.notes, ...(this.inSelection && this.useSel ? { from: sel.from, to: sel.to } : {}) }
  }

  show() {
    const o = this.o
    this.useSel = this.inSelection
    const count = el('div', { class: 'hint', role: 'status' })
    const refresh = () => {
      this.save()
      if (!o.kinds.length) { count.textContent = 'לא נבחר סוג סוגריים'; return }
      const { count: n } = TextScanner.bracketRanges(app.view.state.doc, this.scanArgs())
      count.textContent = n ? `נמצאו ${n} זוגות סוגריים` : 'לא נמצאו סוגריים'
    }
    const kind = (k, label) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: o.kinds.includes(k) || null, onchange: e => { o.kinds = e.target.checked ? [...new Set([...o.kinds, k])] : o.kinds.filter(x => x !== k); refresh() } }), label)
    const radio = (v, label) => el('label', { class: 'chk' }, el('input', { type: 'radio', name: 'br-what', checked: o.what === v || null, onchange: () => { o.what = v; refresh() } }), label)
    const select = (opts, val, on) => { const s = el('select', {}); for (const [k, n] of opts) s.append(el('option', { value: k }, n)); s.value = String(val); s.onchange = () => { on(s.value); refresh() }; return s }
    const line = (label, ...ctrls) => el('div', { class: 'br-row' }, el('span', { class: 'l' }, label), ...ctrls)
    const body = el('div', { class: 'brackets-dlg' },
      line('סוגריים', kind('round', '( )'), kind('square', '[ ]'), kind('curly', '{ }')),
      line('מה לעצב', radio('all', 'הסוגריים והתוכן'), radio('inside', 'רק התוכן'), radio('brackets', 'רק הסוגריים')),
      line('גודל', select([[100, 'ללא שינוי'], [95, '95%'], [90, '90%'], [85, '85%'], [80, '80%'], [75, '75%'], [70, '70%'], [60, '60%']], o.pct, v => o.pct = +v)),
      line('סגנון תו', select(CHAR_STYLES, o.charStyle, v => o.charStyle = v)),
      line('עוד', el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: o.bold || null, onchange: e => { o.bold = e.target.checked; refresh() } }), 'מודגש'),
        el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: !!o.color || null, onchange: e => { o.color = e.target.checked ? '#6b6457' : ''; refresh() } }), 'אפור')),
      line('היקף', el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: o.notes || null, onchange: e => { o.notes = e.target.checked; refresh() } }), 'גם בתוך הביאורים'),
        this.inSelection ? el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: true, onchange: e => { this.useSel = e.target.checked; refresh() } }), 'רק בטקסט המסומן') : el('span', { class: 'hint' }, 'בכל החיבור')),
      count,
      el('div', { class: 'hint' }, 'הפעולה היא צעד אחד: Ctrl+Z מבטל אותה. "ניקוי" מסיר מהסוגריים את הגודל, סגנון התו, ההדגשה והצבע.'))
    refresh()
    dialog({
      title: 'עיצוב סוגריים', size: 'small', body,
      buttons: [
        { label: 'החלה', cls: 'pri', click: close => { if (this.apply()) close() } },
        { label: 'ניקוי עיצוב הסוגריים', click: close => { this.clear(); close() } },
        { label: 'סגירה' },
      ],
    })
  }

  apply() {
    const marks = TextScanner.marksFor(this.o)
    if (!marks.length) { toast('לא נבחר עיצוב (גודל, סגנון, הדגשה או צבע)'); return false }
    const { ranges, count } = TextScanner.bracketRanges(app.view.state.doc, this.scanArgs())
    if (!count) { toast('לא נמצאו סוגריים'); return false }
    app.view.dispatch(TextScanner.applyMarks(app.view.state.tr, ranges, marks))
    toast(`עוצבו ${count} זוגות סוגריים (Ctrl+Z מבטל)`)
    return true
  }

  clear() {
    const M = schema.marks
    const { ranges, count } = TextScanner.bracketRanges(app.view.state.doc, { ...this.scanArgs(), what: 'all' })
    if (!count) return
    app.view.dispatch(TextScanner.clearMarks(app.view.state.tr, ranges, [M.scale, M.source, M.rashi, M.quote, M.inline_note, M.bold, M.color]))
    toast(`הוסר העיצוב מ־${count} זוגות סוגריים`)
  }
}
