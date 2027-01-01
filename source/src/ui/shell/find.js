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
import { userPrefs } from '../../ctx/prefs.js'
import { FULL_FIND_CODES, FULL_REPLACE_CODES, WILD_CODES, PatternError } from '../../shared/findcodes.js'
import { patternProblem } from './findwords.js'
import { replaceHit, usesClipboard, clipboardSlice } from './findreplace.js'
import { emptyLook, applyLook } from './findlook.js'
import { lookForm } from './findlookform.js'
import { FOLDER, searchFolder } from './findfolder.js'
import { keptTicks, keepTicks, ticksChanged, fillScopes, inNotes, inScope } from './findscope.js'
export { search }

const fullFind = () => userPrefs.prefs?.wordFind !== false
export const findKey = new PluginKey('find')
export const findPlugin = new Plugin({
  key: findKey,
  state: {
    init() {
      return { hits: [], cur: -1, decos: DecorationSet.empty, range: null }
    },
    apply(tr, v) {
      const m = tr.getMeta(findKey)
      // הקטע המסומן לחיפוש ("בקטע המסומן") זז עם השינויים בחיבור
      let range = m && 'range' in m ? m.range : v.range
      if (range && tr.docChanged) range = [tr.mapping.map(range[0], -1), tr.mapping.map(range[1], 1)]
      if (m) {
        const decos = DecorationSet.create(
          tr.doc,
          m.hits.flatMap((h, i) =>
            h.nid ? [] : [Decoration.inline(h.from, h.to, { class: i === m.cur ? 'find-cur' : 'find-hit' })]
          )
        )
        return { hits: m.hits, cur: m.cur, decos, range }
      }
      if (tr.docChanged) return { hits: [], cur: -1, decos: v.decos.map(tr.mapping, tr.doc), range }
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
    // היקף החיפוש: החיבור הנוכחי, כל החיבורים הפתוחים, או גם כל הטיוטות השמורות בדפדפן
    this.hits = []
    this.cur = -1
    this.searchedDoc = null
    this.searchedQuery = null
    this.invalidPattern = false
    this.multi = null
    this.multiToken = 0
    this.refresh = debounce(() => {
      if (this.box.classList.contains('open')) this.ensureCurrent()
    }, 150)
    this.setup(pane)
    events.on('doc', this.refresh)
    events.on('tab', () => {
      this.dropSelectionScope()
      this.listScopes()
    })
    events.on('tab', this.refresh)
    for (const name of ['view-changed', 'ribbon']) events.on(name, () => this.follow())
  }

  // נבנה מחדש כשמתג "חיפוש והחלפה מלאים" משתנה
  setup(pane) {
    this.box?.remove()
    this.o = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true, finals: false }
    if (fullFind()) Object.assign(this.o, keptTicks(), { full: true })
    this.dir = 'all' // כיוון החיפוש: הכול, מהסמן והלאה, או מהסמן ואחורה
    // עיצוב לחיפוש ולהחלפה (שורת "עיצוב ▾"); o.fmt מצביע על עיצוב החיפוש
    this.fmt = this.o.full ? emptyLook() : emptyFormat()
    this.o.fmt = this.fmt.find
    this.scope = 'doc'
    this.build(pane)
    this.syncChecks()
    this.box.classList.toggle('full', !!this.o.full)
    this.q.addEventListener('input', this.refresh)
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
    const scopeSel = (this.scopeSel = el(
      'select',
      {
        class: 'rsel',
        title: 'היקף החיפוש',
        // סוג ביאור שנוסף מאז שהחלון נפתח
        onfocus: () => this.listScopes(),
        onchange: e => {
          this.scope = e.target.value
          if (this.scope === 'sel') this.keepSelection()
          this.doSearch()
        }
      },
      el('option', { value: 'doc' }, 'בחיבור הנוכחי'),
      el('option', { value: 'tabs' }, 'בכל החיבורים הפתוחים'),
      el('option', { value: 'all' }, 'גם בטיוטות השמורות במחשב')
    ))
    this.checks = {}
    const opt = (k, label, title) => {
      const input = el('input', {
        type: 'checkbox',
        checked: o[k] || null,
        onchange: e => {
          o[k] = e.target.checked
          if (o[k] && (k === 'wild' || k === 'regex')) o[k === 'wild' ? 'regex' : 'wild'] = false
          this.syncChecks()
          if (o.full) keepTicks(o)
          this.doSearch()
        }
      })
      this.checks[k] = input
      return el('label', title ? { title } : {}, input, ' ' + label)
    }
    // "מיוחד ▾": הוספת סימן מיוחד במקום הסמן בשדה. בתבנית, בחירה של תו כללי מפעילה את האפשרות
    const wildKeys = new Set(o.full ? WILD_CODES.flatMap(([, items]) => items.map(([k]) => k)) : [])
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
        if (wildKeys.has(k)) {
          Object.assign(o, { wild: true, regex: false })
          this.syncChecks()
          keepTicks(o)
        }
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
      specials(r, o.full ? FULL_REPLACE_CODES : REPLACE_SPECIALS),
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
          specials(q, o.full ? [...FULL_FIND_CODES, ...WILD_CODES] : FIND_SPECIALS),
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
          o.full && opt('prefix', 'תחילת מילה'),
          o.full && opt('suffix', 'סוף מילה'),
          o.full && opt('space', 'התעלם מרווחים'),
          o.full && opt('forms', 'כל צורות המילה', 'עם אותיות השימוש והסיומות, לפי כללים: תורה – התורה, תורתו, תורות'),
          o.full &&
            opt('sounds', 'נשמע דומה', 'אותיות שנשמעות אותו דבר: א–ע, ט–ת, כ–ק, ס–ש. במילים באנגלית – לפי הצליל'),
          o.full && opt('wild', 'תווים כלליים', 'תבנית כמו ב־Word: ? * [א-ת] {2,} @ < > ( )'),
          o.full && opt('controls', 'התאם תווי כיווניות', 'כשלא מסומן, סימני כיוון נסתרים בטקסט לא מפריעים לחיפוש'),
          opt('regex', 'ביטוי רגולרי')
        ),
        group(
          'איפה לחפש',
          el('label', { class: 'fscope' }, scopeSel),
          o.full && el('label', { class: 'fscope' }, this.directionSelect()),
          !o.full && opt('notes', 'גם בביאורים'),
          this.fmtBtn
        )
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

  directionSelect() {
    const s = el(
      'select',
      { class: 'rsel', title: 'כיוון החיפוש', 'aria-label': 'כיוון החיפוש' },
      el('option', { value: 'all' }, 'כל הכיוונים'),
      el('option', { value: 'down' }, 'מהסמן והלאה'),
      el('option', { value: 'up' }, 'מהסמן ואחורה')
    )
    s.onchange = () => {
      this.dir = s.value
      this.doSearch()
    }
    return s
  }

  // בתבנית של תווים כלליים כל תו נחשב, ולכן אפשרויות ההתאמה האחרות לא חלות (כמו ב־Word)
  syncChecks() {
    const { o, checks } = this
    if (!o.full) return
    for (const k of ['wild', 'regex']) checks[k].checked = !!o[k]
    // סימני התבנית מתהפכים בשדה מימין לשמאל, וקשה לקרוא את הסדר שלהם
    for (const input of [this.q, this.r]) input.dir = this.wildReplace() ? 'ltr' : 'auto'
    for (const k of ['punct', 'finals', 'word', 'cs', 'prefix', 'suffix', 'space', 'forms', 'sounds'])
      checks[k].disabled = !!o.wild
    for (const k of ['forms', 'sounds', 'space']) checks[k].disabled ||= !!o.regex
  }

  listScopes() {
    if (this.o.full && docState.view) this.scope = fillScopes(this.scopeSel, this.scope)
  }

  keepSelection() {
    const { from, to, empty } = docState.view.state.selection
    if (empty) {
      this.dropSelectionScope()
      services.toast('סמנו קודם קטע בחיבור, ואז בחרו "בקטע המסומן"')
      return
    }
    docState.view.dispatch(docState.view.state.tr.setMeta(findKey, { hits: [], cur: -1, range: [from, to] }))
  }

  // הקטע שייך לבחירה שנעשתה בחלון הזה: אחרי סגירה או מעבר לחיבור אחר היקף החיפוש חוזר לחיבור כולו
  dropSelectionScope() {
    if (this.scope !== 'sel') return
    this.scope = this.scopeSel.value = 'doc'
  }

  // סימון של קטע אחר בחיבור מחליף את הקטע שבו מחפשים. סימון בתוך הקטע הוא בדרך כלל תוצאה שהחיפוש עצמו סימן
  followSelection() {
    if (this.scope !== 'sel') return false
    const sel = docState.view.state.selection
    const r = findKey.getState(docState.view.state)?.range
    if (!(sel instanceof TextSelection) || sel.empty || (r && sel.from >= r[0] && sel.to <= r[1])) return false
    this.keepSelection()
    return true
  }

  inMany() {
    return this.scope === 'tabs' || this.scope === 'all' || this.scope === FOLDER
  }

  // החיפוש בחיבור הנוכחי, לפי ההיקף שנבחר
  findHere(doc = docState.view.state.doc) {
    const o = this.o.full ? { ...this.o, notes: inNotes(this.scope) } : this.o
    const hits = inScope(doc, this.trySearch(doc, this.q.value, o), this.scope)
    if (this.scope !== 'sel') return hits
    const r = findKey.getState(docState.view.state)?.range
    return r ? hits.filter(h => h.from >= r[0] && h.to <= r[1]) : []
  }

  // תבנית שהחיפוש שלה ארוך מדי נעצרת עם הסבר, ולא עוצרת את החלון
  trySearch(doc, q, o, meta) {
    this.stopped = ''
    try {
      return search(doc, q, o, meta)
    } catch (e) {
      if (!(e instanceof PatternError)) throw e
      this.stopped = e.message
      return []
    }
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
    this.markOptions()
  }

  // בחלונית הצרה האפשרויות מקופלות: הסימן אומר שמשהו מהן, או היקף החיפוש, אינו כרגיל
  markOptions() {
    const open = this.box.classList.contains('with-options'),
      on = this.o.full && (ticksChanged(this.o) || this.scope !== 'doc')
    this.moreBtn.textContent = (open ? 'אפשרויות ▴' : 'אפשרויות ▾') + (on ? ' ●' : '')
  }

  ensureCurrent() {
    const changed = this.searchedDoc !== docState.view.state.doc
    // שינוי בחיבור לא מתחיל שוב את החיפוש בתיקייה, אבל המקומות שסומנו בו כבר לא נכונים
    if (changed && this.scope === FOLDER && this.searchedQuery === this.q.value) this.forget()
    else if (this.followSelection() || changed || this.searchedQuery !== this.q.value) this.doSearch()
  }

  // מסמן את התוצאות בעורך הראשי
  mark(hits, cur) {
    docState.view.dispatch(docState.view.state.tr.setMeta(findKey, { hits, cur }))
  }
  forget() {
    this.remember()
    this.hits = []
    this.cur = -1
    this.mark([], -1)
  }
  remember() {
    this.searchedDoc = docState.view.state.doc
    this.searchedQuery = this.q.value
  }

  // ---------- חיפוש בכמה חיבורים ----------
  async searchMany() {
    if (this.scope === FOLDER) return searchFolder(this, RESULT_ROW)
    const token = ++this.multiToken,
      q = this.q.value,
      o = this.o
    const groups = []
    let stopped = ''
    for (const t of docState.tabs) {
      const doc = t === docState.tab ? docState.view.state.doc : t.state.doc
      const found = this.trySearch(doc, q, o, t.meta)
      stopped ||= this.stopped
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
          const found = this.trySearch(p.doc, q, o, p.meta)
          stopped ||= this.stopped
          if (found.length) groups.push({ docId: d.docId, title: p.meta.title || d.title, hits: found, open: false })
        } catch (e) {}
      }
    }
    if (token !== this.multiToken) return
    this.multi = groups
    const total = groups.reduce((n, g) => n + g.hits.length, 0)
    this.count.textContent = stopped || (total ? `${total} תוצאות ב־${groups.length} חיבורים` : q ? 'לא נמצא' : '')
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
    if (docState.tab.docId === g.docId) this.showHit(idx)
  }

  // מעבר לתוצאה בחיבור הנוכחי, אחרי שנבחרה ברשימה של כמה חיבורים
  showHit(idx) {
    if (!this.box.classList.contains('open')) return
    this.hits = this.findHere()
    this.remember()
    this.cur = Math.min(idx, this.hits.length - 1)
    this.mark(this.hits, this.cur)
    this.reveal()
  }

  // ---------- חיפוש בחיבור הנוכחי ----------
  doSearch() {
    const q = this.q
    this.multiToken++
    this.markOptions()
    if (this.inMany()) {
      this.forget()
      const problem = patternProblem(q.value, this.o)
      if (problem) {
        this.res.replaceChildren()
        this.mark([], -1)
        this.count.textContent = problem
        return
      }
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
    this.problem = patternProblem(q.value, this.o)
    if (this.problem) this.invalidPattern = true
    q.setAttribute('aria-invalid', String(this.invalidPattern))
    const hits = (this.hits = this.invalidPattern ? [] : this.findHere(this.searchedDoc))
    this.cur = this.nearest(docState.view.state.selection)
    this.visited = false
    this.paint()
  }

  // התוצאה שממנה מתחילים, לפי הכיוון. בחיפוש בכיוון אחד, 1- כשאין תוצאה בצד הזה של הסמן
  nearest({ from, to }) {
    const { hits } = this
    if (this.dir === 'up') return hits.findLastIndex(h => h.to <= to)
    const i = hits.findIndex(h => h.from >= from)
    return this.dir === 'down' || !hits.length ? i : Math.max(0, i)
  }

  paint() {
    const { hits, cur } = this
    this.count.textContent = this.invalidPattern
      ? this.problem || 'ביטוי רגולרי לא תקין'
      : this.stopped
        ? this.stopped
        : hits.length
          ? cur < 0
            ? `${hits.length} תוצאות`
            : `${cur + 1} מתוך ${hits.length}`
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
    this.visited = true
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
    if (this.inMany()) {
      const hits = (this.hits = this.findHere())
      if (!hits.length) return
      this.cur = (Math.max(this.cur, d > 0 ? -1 : 0) + d + hits.length) % hits.length
      this.mark(hits, this.cur)
      this.reveal()
      return
    }
    this.ensureCurrent()
    if (!this.hits.length) this.doSearch()
    if (!this.hits.length) return
    let next = this.cur + (this.dir === 'up' ? -d : d)
    if (this.dir !== 'all') {
      if (this.cur < 0) return this.atEnd()
      // התוצאה הראשונה בכיוון שנבחר עוד לא הוצגה
      if (!this.visited && d > 0) next = this.cur
      if (next < 0 || next >= this.hits.length) return this.atEnd(next < 0)
    }
    this.cur = (next + this.hits.length) % this.hits.length
    this.paint()
    this.reveal()
  }

  atEnd(start = this.dir === 'up') {
    services.toast(start ? 'הגעתם לתחילת החיבור' : 'הגעתם לסוף החיבור')
  }

  // ---------- החלפה ----------
  replaceOne() {
    if (this.looseMatch()) return
    if (this.needsClipboard()) return this.withClipboard(() => this.replaceOne())
    this.ensureCurrent()
    if (this.cur < 0 || !this.hits[this.cur]) {
      this.step(1)
      return
    }
    const h = this.hits[this.cur],
      v = docState.view,
      rv = this.r.value
    if (this.findOnly([h])) return
    if (docState.activeInner) closeNote(docState.activeInner)
    const tr = this.replaced(v.state.tr, h, rv)
    const from = this.dir === 'up' ? h.from : tr.mapping.map(h.to)
    v.dispatch(tr)
    const keep = this.cur
    this.doSearch()
    this.cur = this.dir === 'all' ? Math.min(keep, this.hits.length - 1) : this.nearest({ from, to: from })
    this.paint()
    if (this.cur >= 0) this.reveal()
    else if (this.hits.length) this.atEnd()
  }

  // הערת מגיה היא סימון על הטקסט: אפשר למצוא אותה ולעצב את הטקסט שלה, אבל לא להחליף אותה
  findOnly(hits) {
    if (!hits.some(h => h.mark) || (!this.r.value && fmtActive(this.fmt.repl))) return false
    services.toast('להערות מגיה יש חיפוש בלבד, בלי החלפה')
    return true
  }

  // "כל צורות המילה" ו"נשמע דומה" מוצאות גם "והתורה", "תורתו" ומילים דומות. החלפה הייתה מוחקת את אותיות השימוש והסיומות,
  // ומשנה גם מילים אחרות, ולכן הן לחיפוש ולעיצוב בלבד
  looseMatch() {
    const { forms, sounds, wild, regex } = this.o
    if (!(forms || sounds) || wild || regex || (!this.r.value && fmtActive(this.fmt.repl))) return false
    services.toast(
      `אי אפשר להחליף כש"${forms ? 'כל צורות המילה' : 'נשמע דומה'}" מסומן: ההחלפה הייתה מוחקת אותיות שימוש וסיומות. בטלו את הסימון, והחליפו כל צורה לבדה`
    )
    return true
  }

  needsClipboard() {
    return this.o.full && !this.clip && usesClipboard(this.r.value, this.wildReplace())
  }

  // ‎^c: קריאת הלוח דורשת המתנה, ולכן ההחלפה מתחילה אחריה
  async withClipboard(run) {
    try {
      this.clip = await clipboardSlice()
    } catch (e) {
      services.toast('הדפדפן לא אישר לקרוא את הלוח, ולכן ‎^c לא הוחלף')
      return
    }
    if (!this.clip) {
      services.toast('הלוח ריק')
      return
    }
    try {
      run()
    } finally {
      this.clip = null
    }
  }

  wildReplace() {
    return !!(this.o.wild || this.o.regex)
  }

  // "מהסמן והלאה" ו"מהסמן ואחורה" חלים גם על החלפת הכול
  inDirection(hits) {
    const { from, to } = docState.view.state.selection
    if (this.dir === 'down') return hits.filter(h => h.from >= from)
    if (this.dir === 'up') return hits.filter(h => h.to <= to)
    return hits
  }

  replaceAll() {
    if (this.looseMatch()) return
    if (this.needsClipboard()) return this.withClipboard(() => this.replaceAll())
    this.ensureCurrent()
    if (!this.hits.length) this.doSearch()
    if (!this.hits.length) return
    const v = docState.view,
      rv = this.r.value
    if (docState.activeInner) closeNote(docState.activeInner)
    const hits = this.inDirection(this.hits)
    if (this.findOnly(hits)) return
    let tr = v.state.tr,
      changedFrom = Infinity
    for (const h of [...hits].sort((a, b) => b.from - a.from)) {
      // תוצאה בגוף שיש בתוכה ביאור שכבר הוחלף בו משהו: הסוף שלה זז
      const at = p => tr.mapping.map(p, -1)
      const moved = changedFrom < h.to
      tr = this.replaced(
        tr,
        moved ? { ...h, from: at(h.from), to: at(h.to), groups: h.groups?.map(g => g && g.map(at)) } : h,
        rv
      )
      changedFrom = h.from
    }
    const n = hits.length
    v.dispatch(tr)
    services.toast(`הוחלפו ${n} מופעים (אפשר לבטל ב-Ctrl+Z)`)
    this.doSearch()
  }

  // החלפה: טקסט (עם סימנים מיוחדים) ו/או עיצוב. שדה ריק עם עיצוב להחלפה – רק העיצוב משתנה
  replaced(tr, h, rv) {
    const rf = fmtActive(this.fmt.repl) ? this.fmt.repl : null
    if (this.o.full) {
      if (rf && !rv) return applyLook(tr, h.from, h.to, rf, h.nid)
      const done = replaceHit(tr, h, rv, { wild: this.wildReplace(), clip: this.clip })
      return rf ? applyLook(tr, done.from, done.to, rf, h.nid) : tr
    }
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
        pick('repl', 'para', 'סגנון פסקה להחלפה', [
          ['', 'סגנון הפסקה – בלי שינוי'],
          ...paras,
          ...(this.o.full ? heads : [])
        ]),
        pick('repl', 'char', 'סגנון תו להחלפה', [['', 'סגנון התו – בלי שינוי'], ['none', 'הסרת סגנון התו'], ...chars]),
        yesNo('repl', 'bold', 'מודגש', 'הוספת הדגשה', 'הסרת הדגשה'),
        yesNo('repl', 'italic', 'נטוי', 'הוספת נטוי', 'הסרת נטוי'),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              const none = this.o.full ? emptyLook() : emptyFormat()
              Object.assign(this.fmt.find, none.find)
              Object.assign(this.fmt.repl, none.repl)
              this.formatRow()
              this.markFormat()
              this.doSearch()
            }
          },
          'בלי עיצוב'
        )
      ),
      ...(this.o.full
        ? [
            lookForm(
              this.fmt,
              side => {
                this.markFormat()
                if (side === 'find') this.doSearch()
              },
              !!this.looksOpen,
              open => (this.looksOpen = open)
            )
          ]
        : []),
      el('div', { class: 'hint' }, 'בלי טקסט לחיפוש – נמצא כל הטקסט בעיצוב. שדה החלפה ריק עם עיצוב – רק העיצוב משתנה.')
    )
  }

  searchesFormat() {
    return fmtActive(this.fmt.find)
  }

  markFormat() {
    const on = fmtActive(this.fmt.find) || fmtActive(this.fmt.repl)
    this.fmtBtn.textContent = (this.fmtRow.hidden ? 'עיצוב ▾' : 'עיצוב ▴') + (on ? ' ●' : '')
  }

  // בחירת כל התוצאות (או הפסקאות שלהן) – עיצוב שיבחר המשתמש חל על כולן
  selectAll(paragraphs) {
    if (this.inMany()) {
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
    if (!!this.o.full !== fullFind()) {
      const text = this.q.value
      this.end()
      this.setup(this.float)
      this.q.value = text
    }
    const wasOpen = this.box.classList.contains('open')
    this.listScopes()
    this.box.classList.add('open')
    this.place(this.canDock())
    if (withReplace || !wasOpen) this.showReplacement(!!withReplace)
    const sel = docState.view.state.selection,
      q = this.q
    const picked = !sel.empty && sel.to - sel.from < 60 && this.scope !== 'sel'
    if (picked) q.value = docState.view.state.doc.textBetween(sel.from, sel.to)
    if (withReplace && wasOpen && q.value && !picked) {
      this.r.focus()
      this.r.select()
    } else {
      q.focus()
      q.select()
    }
    this.followSelection()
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
    this.box.style.top = this.box.style.left = this.box.style.maxHeight = ''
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
    const top = Math.max(0, r.top, head?.bottom || 0) + 8
    this.box.style.top = top + 'px'
    this.box.style.left = Math.max(8, Math.min(Math.max(0, r.left) + 16, most)) + 'px'
    // עם כל האפשרויות החלון יכול להיות גבוה מהמסך: הוא נגלל, והתוצאות נשארות בהישג יד
    if (this.o.full) this.box.style.maxHeight = `calc(100vh - ${top + 12}px)`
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
      this.listScopes()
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
    this.dropSelectionScope()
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
