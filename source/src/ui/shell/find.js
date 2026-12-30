// חיפוש והחלפה בגוף ובהערות, עם התעלמות מניקוד ומפיסוק
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { el, debounce } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { openNoteById, closeNote, openNoteViews } from '../../editor/notes.js'
import { store, parseFile } from '../../io/storage.js'
import { FIND_SPECIALS, REPLACE_SPECIALS, hasReplaceSpecial, replaceSpecial, selectHits } from './findspecial.js'
import { sideBarsOn } from './visual-flags.js'
import { emptyFormat, fmtActive, applyFormat, formatChoices } from './findformat.js'

import { search } from './findMatches.js'
export { search }

export const findKey = new PluginKey('find')
export const findPlugin = new Plugin({
  key: findKey,
  state: {
    init() {
      return { hits: [], cur: -1, decos: DecorationSet.empty }
    },
    apply(tr, v) {
      const m = tr.getMeta(findKey)
      if (m) {
        const decos = DecorationSet.create(
          tr.doc,
          m.hits.flatMap((h, i) =>
            h.nid ? [] : [Decoration.inline(h.from, h.to, { class: i === m.cur ? 'find-cur' : 'find-hit' })]
          )
        )
        return { hits: m.hits, cur: m.cur, decos }
      }
      if (tr.docChanged) return { hits: [], cur: -1, decos: v.decos.map(tr.mapping, tr.doc) }
      return v
    }
  },
  props: {
    decorations(s) {
      return this.getState(s).decos
    }
  }
})

// חיפוש והחלפה: בחלונית הימנית כשיש סרגלי צד, ובלעדיהם חלון מעל אזור הכתיבה
const RESULT_ROW = (h, extra = {}) =>
  el(
    'button',
    { type: 'button', ...extra },
    h.section ? el('small', {}, h.section + ' › ') : '',
    h.nid ? '‹הערה› ' : '',
    h.pre,
    el('b', {}, h.match),
    h.post
  )

export class FindBar {
  /** @param {HTMLElement} pane אזור הכתיבה
   * @param {ReturnType<typeof import('./outline.js').createOutline>} [side] החלונית הימנית */
  constructor(pane, side) {
    this.float = pane
    this.side = side
    this.before = null // מה שהיה פתוח בחלונית לפני החיפוש, כדי לחזור אליו בסגירה
    this.o = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true, finals: false }
    // עיצוב לחיפוש ולהחלפה (שורת "עיצוב ▾"); o.fmt מצביע על עיצוב החיפוש
    this.fmt = emptyFormat()
    this.o.fmt = this.fmt.find
    // היקף החיפוש: החיבור הנוכחי, כל החיבורים הפתוחים, או גם כל הטיוטות השמורות בדפדפן
    this.scope = 'doc'
    this.hits = []
    this.cur = -1
    this.searchedDoc = null
    this.searchedQuery = null
    this.invalidPattern = false
    this.multi = null
    this.multiToken = 0
    this.build(pane)
    this.refresh = debounce(() => {
      if (this.box.classList.contains('open')) this.ensureCurrent()
    }, 150)
    this.q.addEventListener('input', this.refresh)
    events.on('doc', this.refresh)
    events.on('tab', this.refresh)
    for (const name of ['view-changed', 'ribbon']) events.on(name, () => this.follow())
    // Esc סוגר מכל מקום בחלון: גם מתיבת סימון, מרשימה או מכפתור. רשימה שנפתחה בתוכו סוגרת קודם את עצמה
    this.box.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.defaultPrevented) this.close()
    })
    this.q.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        this.step(e.shiftKey ? -1 : 1)
      }
    })
    this.r.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        this.replaceOne()
      }
    })
  }

  build(pane) {
    const o = this.o
    const q = (this.q = el('input', { type: 'text', dir: 'auto', placeholder: 'חיפוש…' }))
    const r = (this.r = el('input', { type: 'text', dir: 'auto', placeholder: 'החלפה ב…' }))
    this.count = el('span', { class: 'fcount', role: 'status' })
    this.res = el('div', { class: 'fres' })
    const scopeSel = el(
      'select',
      {
        class: 'rsel',
        title: 'היקף החיפוש',
        onchange: e => {
          this.scope = e.target.value
          this.doSearch()
        }
      },
      el('option', { value: 'doc' }, 'בחיבור הנוכחי'),
      el('option', { value: 'tabs' }, 'בכל החיבורים הפתוחים'),
      el('option', { value: 'all' }, 'גם בטיוטות השמורות במחשב')
    )
    const opt = (k, label) =>
      el(
        'label',
        {},
        el('input', {
          type: 'checkbox',
          checked: o[k] || null,
          onchange: e => {
            o[k] = e.target.checked
            this.doSearch()
          }
        }),
        ' ' + label
      )
    // "מיוחד ▾": הוספת סימן מיוחד במקום הסמן בשדה
    const specials = (input, list) => {
      const s = el(
        'select',
        { class: 'rsel', title: 'סימנים מיוחדים', 'aria-label': 'סימנים מיוחדים' },
        el('option', { value: '' }, 'מיוחד ▾'),
        ...list.map(([group, items]) =>
          el('optgroup', { label: group }, ...items.map(([k, v]) => el('option', { value: k }, v + ' ' + k)))
        )
      )
      s.onchange = () => {
        const k = s.value
        s.value = ''
        if (!k) return
        const a = input.selectionStart ?? input.value.length,
          b = input.selectionEnd ?? a
        input.value = input.value.slice(0, a) + k + input.value.slice(b)
        input.focus()
        input.setSelectionRange(a + k.length, a + k.length)
        input.dispatchEvent(new Event('input'))
      }
      return s
    }
    // חלון מסודר: שדות עם תוויות ברשת אחת (תווית · שדה · סימן מיוחד · פעולות), אפשרויות במסגרת, תוצאות בסוף
    const qId = 'ky-find-q',
      rId = 'ky-find-r'
    q.id = qId
    r.id = rId
    q.setAttribute('aria-label', 'חיפוש')
    r.setAttribute('aria-label', 'החלפה ב')
    this.rowR = el(
      'div',
      { class: 'fr frow' },
      el('label', { class: 'flab', for: rId }, 'החלפה ב:'),
      r,
      specials(r, REPLACE_SPECIALS),
      el(
        'span',
        { class: 'fbtns' },
        el('button', { class: 'btn sm', onclick: () => this.replaceOne() }, 'החלף'),
        el('button', { class: 'btn sm', onclick: () => this.replaceAll() }, 'החלף הכול')
      )
    )
    this.fmtRow = el('div', { class: 'ffmt', hidden: true })
    this.fmtBtn = el('button', { class: 'btn sm', title: 'חיפוש לפי עיצוב והחלפה בעיצוב', type: 'button' }, 'עיצוב ▾')
    this.fmtBtn.onclick = () => {
      this.fmtRow.hidden = !this.fmtRow.hidden
      if (!this.fmtRow.hidden) this.formatRow()
      this.markFormat()
    }
    // שתי לשוניות בראש החלון, כמו ב־Word: "חיפוש" ו"החלפה" (שמוסיפה את שורת ההחלפה)
    this.toggle = el(
      'button',
      { class: 'ftab ftoggle', type: 'button', title: 'חיפוש והחלפה (Ctrl+H)', 'aria-expanded': 'false' },
      'החלפה'
    )
    this.toggle.onclick = () => {
      this.showReplacement(this.rowR.style.display === 'none')
      ;(this.rowR.style.display === 'none' ? q : r).focus()
    }
    this.findTab = el(
      'button',
      {
        class: 'ftab on',
        type: 'button',
        title: 'חיפוש בלבד (Ctrl+F)',
        onclick: () => {
          this.showReplacement(false)
          q.focus()
        }
      },
      'חיפוש'
    )
    // בחלונית הצרה האפשרויות מקופלות, כדי שהתוצאות ייראו מיד
    this.moreBtn = el(
      'button',
      {
        class: 'btn sm fmoreopts',
        type: 'button',
        'aria-expanded': 'false',
        onclick: () => this.showOptions(!this.box.classList.contains('with-options'))
      },
      'אפשרויות ▾'
    )
    const group = (legend, ...items) =>
      el('fieldset', { class: 'fopts' }, el('legend', {}, legend), ...items.filter(Boolean))
    this.box = el(
      'div',
      { class: 'findbar', role: 'search', 'aria-label': 'חיפוש והחלפה' },
      el(
        'div',
        { class: 'fhead' },
        el('span', { class: 'ftabs', role: 'tablist' }, this.findTab, this.toggle),
        el('button', { class: 'btn sm fclose', title: 'סגירה (Esc)', onclick: () => this.close() }, '✕')
      ),
      el(
        'div',
        { class: 'fgrid' },
        el(
          'div',
          { class: 'fr frow' },
          el('label', { class: 'flab', for: qId }, 'חיפוש:'),
          q,
          specials(q, FIND_SPECIALS),
          el(
            'span',
            { class: 'fbtns' },
            el('button', { class: 'btn sm', title: 'הקודם (Shift+Enter)', onclick: () => this.step(-1) }, '▲'),
            el('button', { class: 'btn sm', title: 'הבא (Enter)', onclick: () => this.step(1) }, '▼'),
            this.moreBtn
          )
        ),
        this.rowR
      ),
      el(
        'div',
        { class: 'fgroups' },
        group(
          'התאמה',
          opt('nikud', 'התעלם מניקוד'),
          opt('punct', 'התעלם מפיסוק'),
          opt('finals', 'אותיות סופיות כרגילות'),
          opt('word', 'מילה שלמה'),
          opt('cs', 'רישיות (באנגלית)'),
          opt('regex', 'ביטוי רגולרי')
        ),
        group('איפה לחפש', el('label', { class: 'fscope' }, scopeSel), opt('notes', 'גם בביאורים'), this.fmtBtn)
      ),
      this.fmtRow,
      el(
        'div',
        { class: 'fbar fresbar' },
        this.count,
        el('span', { class: 'fgap' }),
        el(
          'button',
          { class: 'btn sm', title: 'בחירה של כל התוצאות, כדי לעצב את כולן', onclick: () => this.selectAll(false) },
          'בחירת כל התוצאות'
        ),
        el(
          'button',
          { class: 'btn sm', title: 'בחירה של כל הפסקאות שיש בהן תוצאה', onclick: () => this.selectAll(true) },
          'בחירת הפסקאות'
        )
      ),
      this.res
    )
    pane.append(this.box)
  }

  showReplacement(show) {
    this.rowR.style.display = show ? '' : 'none'
    this.toggle.setAttribute('aria-expanded', String(show))
    this.toggle.classList.toggle('on', show)
    this.findTab.classList.toggle('on', !show)
  }

  showOptions(show) {
    this.box.classList.toggle('with-options', show)
    this.moreBtn.setAttribute('aria-expanded', String(show))
    this.moreBtn.textContent = show ? 'אפשרויות ▴' : 'אפשרויות ▾'
  }

  ensureCurrent() {
    if (this.searchedDoc !== docState.view.state.doc || this.searchedQuery !== this.q.value) this.doSearch()
  }

  // מסמן את התוצאות בעורך הראשי
  mark(hits, cur) {
    docState.view.dispatch(docState.view.state.tr.setMeta(findKey, { hits, cur }))
  }
  remember() {
    this.searchedDoc = docState.view.state.doc
    this.searchedQuery = this.q.value
  }

  // ---------- חיפוש בכמה חיבורים ----------
  async searchMany() {
    const token = ++this.multiToken,
      q = this.q.value,
      o = this.o
    const groups = []
    for (const t of docState.tabs) {
      const doc = t === docState.tab ? docState.view.state.doc : t.state.doc
      const found = search(doc, q, o, t.meta)
      if (found.length) groups.push({ docId: t.docId, title: t.meta.title, hits: found, open: true })
    }
    if (this.scope === 'all') {
      let drafts = []
      try {
        drafts = await store.allDrafts()
      } catch (e) {
        services.logError?.(e, 'find: טיוטות')
      }
      if (token !== this.multiToken) return
      for (const d of drafts) {
        if (docState.tabs.some(t => t.docId === d.docId)) continue
        try {
          const p = parseFile(d.json)
          const found = search(p.doc, q, o, p.meta)
          if (found.length) groups.push({ docId: d.docId, title: p.meta.title || d.title, hits: found, open: false })
        } catch (e) {}
      }
    }
    if (token !== this.multiToken) return
    this.multi = groups
    const total = groups.reduce((n, g) => n + g.hits.length, 0)
    this.count.textContent = total ? `${total} תוצאות ב־${groups.length} חיבורים` : q ? 'לא נמצא' : ''
    this.mark([], -1)
    this.res.innerHTML = ''
    for (const g of groups) {
      this.res.append(
        el('div', { class: 'fgroup' }, g.title + ' · ' + g.hits.length + (g.open ? '' : ' · שמור בטיוטות'))
      )
      g.hits.slice(0, 60).forEach((h, idx) => {
        const d = RESULT_ROW(h)
        d.onclick = () => this.goMulti(g, idx)
        this.res.append(d)
      })
      if (g.hits.length > 60)
        this.res.append(el('div', { class: 'fmore' }, 'ועוד ' + (g.hits.length - 60) + ' תוצאות בחיבור זה'))
    }
  }

  async goMulti(g, idx) {
    const tab = docState.tabs.find(t => t.docId === g.docId)
    if (tab !== docState.tab) await services.file.openDraft(g.docId)
    if (docState.tab.docId !== g.docId || !this.box.classList.contains('open')) return
    {
      this.hits = search(docState.view.state.doc, this.q.value, this.o)
      this.remember()
      this.cur = Math.min(idx, this.hits.length - 1)
      this.mark(this.hits, this.cur)
      this.reveal()
    }
  }

  // ---------- חיפוש בחיבור הנוכחי ----------
  doSearch() {
    const q = this.q
    this.multiToken++
    if (this.scope !== 'doc') {
      this.remember()
      this.hits = []
      this.cur = -1
      if (this.o.regex) {
        try {
          new RegExp(q.value)
        } catch {
          this.res.replaceChildren()
          this.mark([], -1)
          this.count.textContent = 'ביטוי רגולרי לא תקין'
          return
        }
      }
      this.searchMany()
      return
    }
    this.multi = null
    this.remember()
    this.invalidPattern = false
    if (this.o.regex) {
      try {
        new RegExp(q.value)
      } catch {
        this.invalidPattern = true
      }
    }
    q.setAttribute('aria-invalid', String(this.invalidPattern))
    const hits = (this.hits = this.invalidPattern ? [] : search(this.searchedDoc, q.value, this.o))
    this.cur = hits.length
      ? Math.max(
          0,
          hits.findIndex(h => h.from >= docState.view.state.selection.from)
        )
      : -1
    this.paint()
  }

  paint() {
    const { hits, cur } = this
    this.count.textContent = this.invalidPattern
      ? 'ביטוי רגולרי לא תקין'
      : hits.length
        ? `${cur + 1} מתוך ${hits.length}`
        : this.q.value
          ? 'לא נמצא'
          : ''
    this.mark(hits, cur)
    this.res.innerHTML = ''
    const start = Math.max(0, cur - 100)
    hits.slice(start, start + 200).forEach((h, index) => {
      const i = start + index
      const d = RESULT_ROW(h, { class: i === cur ? 'cur' : '' })
      d.onclick = () => {
        this.ensureCurrent()
        this.cur = this.hits.indexOf(h)
        if (this.cur >= 0) {
          this.paint()
          this.reveal()
        }
      }
      this.res.append(d)
    })
  }

  // מעבר לתוצאה הנוכחית, כולל פתיחת הביאור כשהיא בתוכו
  reveal() {
    const h = this.hits[this.cur]
    if (!h) return
    const v = docState.view
    if (docState.activeInner) closeNote(docState.activeInner)
    if (h.nid) {
      openNoteById(h.nid)
      setTimeout(() => {
        const nv = openNoteViews().find(x => x.node.attrs.id === h.nid)
        if (nv && nv.innerView) {
          // מיקומים יחסיים לעורך ההערה (רק להערה ברמה העליונה)
          let root = 0
          try {
            root = FindBar.rootOffset(nv)
          } catch (e) {}
          const a = h.from - root - 1,
            b = h.to - root - 1
          const iv = nv.innerView
          if (a >= 0 && b <= iv.state.doc.content.size)
            iv.dispatch(iv.state.tr.setSelection(TextSelection.create(iv.state.doc, a, b)))
        }
        this.q.focus()
      }, 30)
      return
    }
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, h.from, h.to)).scrollIntoView())
    const dom = v.domAtPos(h.from)
    const n = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement
    if (n) n.scrollIntoView({ block: 'center' })
  }

  // מיקום תחילת ההערה במסמך הראשי
  static rootOffset(nv) {
    let pos = nv.getPos()
    let ov = nv.outerView
    while (ov !== docState.view) {
      const p = openNoteViews().find(x => x.innerView === ov)
      if (!p) break
      pos = p.getPos() + 1 + pos
      ov = p.outerView
    }
    return pos
  }

  step(d) {
    if (this.scope !== 'doc') {
      const hits = (this.hits = search(docState.view.state.doc, this.q.value, this.o))
      if (!hits.length) return
      this.cur = (Math.max(this.cur, d > 0 ? -1 : 0) + d + hits.length) % hits.length
      this.mark(hits, this.cur)
      this.reveal()
      return
    }
    this.ensureCurrent()
    if (!this.hits.length) this.doSearch()
    if (!this.hits.length) return
    this.cur = (this.cur + d + this.hits.length) % this.hits.length
    this.paint()
    this.reveal()
  }

  // ---------- החלפה ----------
  replaceOne() {
    this.ensureCurrent()
    if (this.cur < 0 || !this.hits[this.cur]) {
      this.step(1)
      return
    }
    const h = this.hits[this.cur],
      v = docState.view,
      rv = this.r.value
    if (docState.activeInner) closeNote(docState.activeInner)
    v.dispatch(this.replaced(v.state.tr, h, rv))
    const keep = this.cur
    this.doSearch()
    this.cur = Math.min(keep, this.hits.length - 1)
    this.paint()
    if (this.cur >= 0) this.reveal()
  }

  replaceAll() {
    this.ensureCurrent()
    if (!this.hits.length) this.doSearch()
    if (!this.hits.length) return
    const v = docState.view,
      rv = this.r.value
    if (docState.activeInner) closeNote(docState.activeInner)
    let tr = v.state.tr
    for (const h of [...this.hits].sort((a, b) => b.from - a.from)) tr = this.replaced(tr, h, rv)
    const n = this.hits.length
    v.dispatch(tr)
    services.toast(`הוחלפו ${n} מופעים (אפשר לבטל ב-Ctrl+Z)`)
    this.doSearch()
  }

  // החלפה: טקסט (עם סימנים מיוחדים) ו/או עיצוב. שדה ריק עם עיצוב להחלפה – רק העיצוב משתנה
  replaced(tr, h, rv) {
    const rf = fmtActive(this.fmt.repl) ? this.fmt.repl : null
    if (rf && !rv) return applyFormat(tr, h.from, h.to, rf)
    const m0 = tr.mapping.maps.length
    if (hasReplaceSpecial(rv)) replaceSpecial(tr, h.from, h.to, rv)
    else if (rv) tr.insertText(rv, h.from, h.to)
    else tr.delete(h.from, h.to)
    if (rf) {
      const map = tr.mapping.slice(m0)
      applyFormat(tr, map.map(h.from, -1), map.map(h.to, 1), rf)
    }
    return tr
  }

  // שורת "עיצוב ▾": מה לחפש ובמה להחליף. הרשימות נבנות מחדש בכל פתיחה (סגנונות החיבור הנוכחי)
  formatRow() {
    const { paras, heads, chars } = formatChoices(docState.meta)
    const pick = (side, key, label, opts) => {
      const s = el(
        'select',
        { class: 'rsel', 'aria-label': label, title: label },
        ...opts.map(([k, v]) => el('option', { value: k, selected: this.fmt[side][key] === k ? true : null }, v))
      )
      s.onchange = () => {
        this.fmt[side][key] = s.value
        this.markFormat()
        if (side === 'find') this.doSearch()
      }
      return s
    }
    const yesNo = (side, key, label, yes, no) =>
      pick(side, key, label + (side === 'find' ? ' לחיפוש' : ' להחלפה'), [
        ['', label + ': לא משנה'],
        [side === 'find' ? 'yes' : 'add', yes],
        [side === 'find' ? 'no' : 'remove', no]
      ])
    this.fmtRow.replaceChildren(
      el(
        'div',
        { class: 'fr' },
        el('span', { class: 'flab' }, 'חיפוש בעיצוב:'),
        pick('find', 'para', 'סגנון פסקה לחיפוש', [['', 'כל סגנון פסקה'], ...paras, ...heads]),
        pick('find', 'char', 'סגנון תו לחיפוש', [['', 'כל סגנון תו'], ['none', 'בלי סגנון תו'], ...chars]),
        yesNo('find', 'bold', 'מודגש', 'מודגש', 'לא מודגש'),
        yesNo('find', 'italic', 'נטוי', 'נטוי', 'לא נטוי')
      ),
      el(
        'div',
        { class: 'fr' },
        el('span', { class: 'flab' }, 'החלפה בעיצוב:'),
        pick('repl', 'para', 'סגנון פסקה להחלפה', [['', 'סגנון הפסקה – בלי שינוי'], ...paras]),
        pick('repl', 'char', 'סגנון תו להחלפה', [['', 'סגנון התו – בלי שינוי'], ['none', 'הסרת סגנון התו'], ...chars]),
        yesNo('repl', 'bold', 'מודגש', 'הוספת הדגשה', 'הסרת הדגשה'),
        yesNo('repl', 'italic', 'נטוי', 'הוספת נטוי', 'הסרת נטוי'),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              Object.assign(this.fmt.find, emptyFormat().find)
              Object.assign(this.fmt.repl, emptyFormat().repl)
              this.formatRow()
              this.markFormat()
              this.doSearch()
            }
          },
          'בלי עיצוב'
        )
      ),
      el('div', { class: 'hint' }, 'בלי טקסט לחיפוש – נמצא כל הטקסט בעיצוב. שדה החלפה ריק עם עיצוב – רק העיצוב משתנה.')
    )
  }

  markFormat() {
    const on = fmtActive(this.fmt.find) || fmtActive(this.fmt.repl)
    this.fmtBtn.textContent = (this.fmtRow.hidden ? 'עיצוב ▾' : 'עיצוב ▴') + (on ? ' ●' : '')
  }

  // בחירת כל התוצאות (או הפסקאות שלהן) – עיצוב שיבחר המשתמש חל על כולן
  selectAll(paragraphs) {
    if (this.scope !== 'doc') {
      services.toast('בחירת התוצאות – רק בחיבור הנוכחי')
      return
    }
    this.ensureCurrent()
    if (!this.hits.length) return
    if (docState.activeInner) closeNote(docState.activeInner)
    const n = selectHits(docState.view, this.hits, paragraphs)
    if (n)
      services.toast(
        (paragraphs ? `נבחרו ${n} פסקאות` : `נבחרו ${n} תוצאות`) +
          '. עיצוב שתבחרו יחול על כולן. הקלדה או לחיצה מבטלות את הבחירה.'
      )
  }

  // Ctrl+F פותח את השורה; אם היא כבר פתוחה עם החלפה – ההחלפה נשארת. Ctrl+H חושף את שורת ההחלפה
  // ושומר את השאילתה (כשיש כבר מה לחפש, הסמן עובר לשדה ההחלפה).
  open(withReplace) {
    const wasOpen = this.box.classList.contains('open')
    this.box.classList.add('open')
    this.place(this.canDock())
    if (withReplace || !wasOpen) this.showReplacement(!!withReplace)
    const sel = docState.view.state.selection,
      q = this.q
    const picked = !sel.empty && sel.to - sel.from < 60
    if (picked) q.value = docState.view.state.doc.textBetween(sel.from, sel.to)
    if (withReplace && wasOpen && q.value && !picked) {
      this.r.focus()
      this.r.select()
    } else {
      q.focus()
      q.select()
    }
    this.doSearch()
  }

  docked() {
    return this.box.parentElement === this.side?.findBody
  }

  canDock() {
    return !!this.side && sideBarsOn() && !document.body.classList.contains('focus')
  }

  place(inSide = this.docked()) {
    if (!inSide) return this.placeFloating()
    if (!this.docked()) this.side.findBody.append(this.box)
    this.box.classList.add('docked')
    this.box.style.top = this.box.style.left = ''
    const open = this.side.visible()
    if (open === 'find') return
    this.before = open
    this.side.show('find')
  }

  // החלון קבוע בפינת אזור העריכה, ולא נגלל עם הדפים. הוא יושב על סביבת העבודה ולא בתוך אזור העריכה, כדי שייראה גם
  // כשהאזור מוסתר (תצוגת העמודים); אז הוא עומד מתחת לסרגל של העמודים
  placeFloating() {
    const host = this.float.parentElement || this.float
    if (this.box.parentElement !== host) host.append(this.box)
    this.box.classList.remove('docked')
    const pane = this.float.getBoundingClientRect(),
      r = pane.width ? pane : host.getBoundingClientRect(),
      head = pane.width ? null : host.querySelector('.pages-head')?.getBoundingClientRect(),
      // בחלון צר: לא מעבר לקצה המסך
      most = innerWidth - this.box.offsetWidth - 8
    this.box.style.top = Math.max(0, r.top, head?.bottom || 0) + 8 + 'px'
    this.box.style.left = Math.max(8, Math.min(Math.max(0, r.left) + 16, most)) + 'px'
    if (!this.placed) {
      this.placed = true
      window.addEventListener('resize', () => this.box.classList.contains('open') && this.place())
    }
  }

  // החלונית נסגרה, עברה לדבר אחר או נפתחה שוב – החיפוש מתחיל או נגמר איתה
  follow() {
    if (!docState.view) return
    const shown = this.canDock() && this.side.visible() === 'find',
      open = this.box.classList.contains('open')
    if (shown && !open) {
      this.box.classList.add('open')
      this.place(true)
      this.doSearch()
    } else if (!shown && open) {
      if (this.docked()) this.end()
      else this.placeFloating()
    }
  }

  end() {
    this.multiToken++
    this.box.classList.remove('open')
    this.hits = []
    this.cur = -1
    this.mark([], -1)
  }

  close() {
    const docked = this.docked()
    this.end()
    if (docked) {
      if (this.before) this.side.show(this.before)
      else services.ui.toggleOutline()
    }
    docState.view.focus()
  }

  search(text, opts) {
    return search(docState.view.state.doc, text, { ...this.o, fmt: null, ...opts })
  }
}

export const createFind = (pane, side) => new FindBar(pane, side)
