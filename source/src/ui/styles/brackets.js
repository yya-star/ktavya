// דיאלוג "עיצוב סוגריים": לכל סוג סוגריים הגדרה משלו – מה לעצב (הסוגריים, התוכן או שניהם), גודל, סגנון תו, גופן,
// הדגשה וצבע, והאם להחיל גם בזמן ההקלדה (editor/bracketlive.js). "החלה" – בכל החיבור או בבחירה, צעד ביטול אחד.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { schema } from '../../doc/schema.js'
import { dialog, toast } from '../dom.js'
import { TextScanner, BRACKETS } from '../../editor/textops.js'
import { bracketPrefs, saveBracketPrefs } from '../../editor/bracketlive.js'
import { fontSelect } from '../../doc/fonts.js'

const CHAR_STYLES = [
  ['', 'ללא'],
  ['source', 'מקור'],
  ['rashi', 'כתב רש״י'],
  ['quote', 'ציטוט'],
  ['inline_note', 'ביאור משולב']
]
const SIZES = [100, 95, 90, 85, 80, 75, 70, 60].map(p => [p, p === 100 ? 'ללא שינוי' : p + '%'])
const LIVE = [
  ['', 'לא לעצב'],
  ['open', 'מיד כשפותחים סוגריים'],
  ['close', 'כשסוגרים את הסוגריים']
]
const KIND_LABEL = { round: '( )', square: '[ ]', curly: '{ }' }

export class BracketsDialog {
  static open() {
    new BracketsDialog().show()
  }

  constructor() {
    this.o = bracketPrefs()
    const sel = docState.view.state.selection
    this.inSelection = !sel.empty && sel.to - sel.from > 2
    this.useSel = this.inSelection
    this.cur = this.o.kinds[0] || 'round'
  }

  scanArgs(kinds) {
    const sel = docState.view.state.selection
    return {
      kinds,
      notes: this.o.notes,
      ...(this.inSelection && this.useSel ? { from: sel.from, to: sel.to } : {})
    }
  }

  count() {
    let n = 0
    for (const k of this.o.kinds)
      n += TextScanner.bracketRanges(docState.view.state.doc, { ...this.scanArgs([k]), what: 'all' }).count
    return n
  }

  show() {
    const ux = userPrefs.prefs.uxReferences !== false
    const o = this.o
    const status = el('div', { class: 'hint', role: 'status' })
    const panel = el('div', { class: 'br-kind-panel' })
    const tabs = el('div', { class: 'br-row', role: 'tablist' }, el('span', { class: 'l' }, 'סוגריים'))
    const summary = k => {
      const s = o.per[k],
        bits = []
      if (s.pct !== 100) bits.push(s.pct + '%')
      if (s.charStyle) bits.push(CHAR_STYLES.find(c => c[0] === s.charStyle)?.[1] || '')
      if (s.font) bits.push(s.font)
      if (s.bold) bits.push('מודגש')
      if (s.live) bits.push('בהקלדה')
      return KIND_LABEL[k] + (bits.length ? ' · ' + bits.join(', ') : '')
    }
    const refresh = () => {
      saveBracketPrefs(o)
      for (const b of tabs.querySelectorAll('button')) {
        b.textContent = summary(b.dataset.kind)
        b.setAttribute('aria-selected', String(b.dataset.kind === this.cur))
        b.classList.toggle('on', b.dataset.kind === this.cur)
        b.classList.toggle('off', !o.kinds.includes(b.dataset.kind))
      }
      if (!o.kinds.length) {
        status.textContent = 'לא נבחר סוג סוגריים'
        return
      }
      const n = this.count()
      status.textContent = n ? `נמצאו ${n} זוגות סוגריים` : 'לא נמצאו סוגריים'
    }
    for (const k of Object.keys(BRACKETS))
      tabs.append(
        el('button', {
          type: 'button',
          role: 'tab',
          class: 'br-kind',
          'data-kind': k,
          onclick: () => {
            this.cur = k
            fill()
            refresh()
          }
        })
      )
    const line = (label, ...ctrls) => el('div', { class: 'br-row' }, el('span', { class: 'l' }, label), ...ctrls)
    const check = (checked, label, on) =>
      el(
        'label',
        { class: 'chk' },
        el('input', {
          type: 'checkbox',
          checked: checked || null,
          onchange: e => {
            on(e.target.checked)
            refresh()
          }
        }),
        label
      )
    const select = (opts, val, label, on) => {
      const s = el('select', { 'aria-label': label })
      for (const [k, n] of opts) s.append(el('option', { value: k }, n))
      s.value = String(val)
      s.onchange = () => {
        on(s.value)
        refresh()
      }
      return s
    }
    // ההגדרות של הסוג שנבחר בלשונית
    const fill = () => {
      const k = this.cur,
        s = o.per[k]
      const radio = (v, label) =>
        el(
          'label',
          { class: 'chk' },
          el('input', {
            type: 'radio',
            name: 'br-what',
            checked: s.what === v || null,
            onchange: () => {
              s.what = v
              refresh()
            }
          }),
          label
        )
      panel.replaceChildren(
        line(
          '',
          check(o.kinds.includes(k), ux ? 'להחיל על סוג זה בטקסט הקיים' : 'לכלול ב"החלה"', on => {
            o.kinds = on ? [...new Set([...o.kinds, k])] : o.kinds.filter(x => x !== k)
          })
        ),
        line('מה לעצב', radio('all', 'הסוגריים והתוכן'), radio('inside', 'רק התוכן'), radio('brackets', 'רק הסוגריים')),
        line(
          'גודל',
          select(SIZES, s.pct, 'גודל', v => (s.pct = +v))
        ),
        line(
          'סגנון תו',
          select(CHAR_STYLES, s.charStyle, 'סגנון תו', v => (s.charStyle = v))
        ),
        line(
          'גופן',
          fontSelect({ empty: 'ללא שינוי', current: s.font || '', attrs: { 'aria-label': 'גופן' } }, v => {
            s.font = v
            refresh()
          })
        ),
        line(
          'עוד',
          check(s.bold, 'מודגש', v => (s.bold = v)),
          check(!!s.color, 'אפור', v => (s.color = v ? '#6b6457' : ''))
        ),
        line(
          'בהקלדה',
          select(LIVE, s.live === 'open' ? 'open' : s.live ? 'close' : '', 'עיצוב בזמן ההקלדה', v => {
            s.live = v === 'open' ? 'open' : v === 'close'
          })
        )
      )
    }
    fill()
    const body = el(
      'div',
      { class: 'brackets-dlg' },
      tabs,
      panel,
      line(
        'היקף',
        check(o.notes, 'גם בתוך הביאורים', v => (o.notes = v)),
        this.inSelection
          ? check(true, 'רק בטקסט המסומן', v => (this.useSel = v))
          : el('span', { class: 'hint' }, 'בכל החיבור')
      ),
      status,
      el(
        'div',
        { class: 'hint' },
        ux
          ? 'ההגדרות נשמרות מיד לכל סוג. לעיצוב בהקלדה בלבד בחרו ״סגירה״. ״גם בתוך הביאורים״ חל על ההקלדה ועל ״החלה״. ' +
              'ניקוי מסיר גופן, גודל, סגנון תו, הדגשה וצבע מהסוגריים ומהתוכן. לביטול הפעולה לחצו Ctrl+Z.'
          : 'לכל סוג סוגריים הגדרה משלו. "החלה" היא צעד אחד: Ctrl+Z מבטל אותה. "ניקוי" מסיר מהסוגריים את הגודל, סגנון התו, ההדגשה והצבע. ' +
              'בהקלדה – "גם בתוך הביאורים" חל גם עליה.'
      )
    )
    refresh()
    dialog({
      title: 'עיצוב סוגריים',
      size: 'small',
      body,
      buttons: [
        {
          label: 'החלה',
          cls: 'pri',
          click: close => {
            if (this.apply()) close()
            else if (ux) return false
          }
        },
        {
          label: 'ניקוי עיצוב הסוגריים',
          click: close => {
            this.clear()
            close()
          }
        },
        { label: 'סגירה' }
      ]
    })
  }

  apply() {
    const doc = docState.view.state.doc,
      tr = docState.view.state.tr
    let count = 0,
      styled = false
    for (const k of this.o.kinds) {
      const s = this.o.per[k],
        marks = TextScanner.marksFor(s)
      if (!marks.length) continue
      styled = true
      const r = TextScanner.bracketRanges(doc, { ...this.scanArgs([k]), what: s.what })
      TextScanner.applyMarks(tr, r.ranges, marks)
      count += r.count
    }
    if (!styled) {
      toast(
        userPrefs.prefs.uxReferences !== false
          ? 'בחרו סוג סוגריים ועיצוב אחד לפחות (גופן, גודל, סגנון, הדגשה או צבע)'
          : 'לא נבחר עיצוב (גודל, סגנון, הדגשה או צבע)'
      )
      return false
    }
    if (!count) {
      toast('לא נמצאו סוגריים')
      return false
    }
    docState.view.dispatch(tr)
    toast(`עוצבו ${count} זוגות סוגריים (Ctrl+Z מבטל)`)
    return true
  }

  clear() {
    const M = schema.marks
    const { ranges, count } = TextScanner.bracketRanges(docState.view.state.doc, {
      ...this.scanArgs(this.o.kinds),
      what: 'all'
    })
    if (!count) return
    docState.view.dispatch(
      TextScanner.clearMarks(docState.view.state.tr, ranges, [
        M.scale,
        M.source,
        M.rashi,
        M.quote,
        M.inline_note,
        M.font,
        M.bold,
        M.color
      ])
    )
    toast(`הוסר העיצוב מ־${count} זוגות סוגריים`)
  }
}
