// @ts-check
// חלונית המחברות: פס של לשוניות מקטעים מעל חלון הכתיבה, ורשימת הדפים בחלונית הצד.
// הדפים הם הקבצים שבתיקייה. קובץ ממקום אחר מופיע בקבוצה נפרדת, "קישורים", כדי שיהיה ברור שהוא לא נמצא כאן.
import { el, debounce } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { userPrefs } from '../../ctx/prefs.js'
import { confirmDlg, menu, promptDlg, toast } from '../dom.js'
import { fluentIcon } from '../icons.js'
import { fileNameFor } from '../../io/fileops/rename.js'
import * as files from '../../notebooks/files.js'
import * as model from '../../notebooks/model.js'
import { blankPage } from '../../notebooks/blankpage.js'
import { readSaved, setRoots } from '../../notebooks/autosave.js'
import { openPage } from '../../notebooks/pages.js'
import { searchPages, showHit } from '../../notebooks/search.js'
import { bringFile, draggable, orderTarget, pageMenu, renameFolder, sectionMenu, sectionTarget } from './moving.js'

const COLORS = 8, // --nbc של לשונית, לפי מקומה (styles/64-notebooks.css)
  HITS_PER_PAGE = 6
const icon = name => el('span', { class: 'nb-ic', 'aria-hidden': 'true', html: fluentIcon(name) })
// נתיב של Windows בתוך שורה עברית: בלי זה הכונן והתיקיות מתהפכים
const wholePath = path =>
  el('span', { class: 'nb-path', dir: 'ltr' }, ...path.split(/([\\/])/).map(part => el('bdi', {}, part)))
/** שם התיקייה שבה הקובץ נמצא. הנתיב המלא בהסבר של השורה */
const folderOf = path => el('small', {}, el('bdi', {}, path.split(/[\\/]/).at(-2) || path))

export class NotebookPane {
  /** @param {HTMLElement} host @param {() => boolean} isShown */
  constructor(host, isShown) {
    this.host = host
    this.isShown = isShown
    /** @type {{ root: string, name: string, missing: boolean }[]} */
    this.list = []
    /** @type {files.NotebookView | null} */
    this.view = null
    /** @type {model.Section[]} */
    this.sections = []
    this.section = userPrefs.prefs.notebook?.section || ''
    /** @type {Map<string, model.Link['state']>} */
    this.states = new Map()
    this.turn = 0
    this.look = ''
    this.searching = 0
    this.strip = el('div', { class: 'nb-strip', role: 'toolbar', 'aria-label': 'מחברת ומקטעים', hidden: true })
    this.q = el('input', {
      type: 'search',
      class: 'nb-q',
      placeholder: 'חיפוש בכל המחברת',
      'aria-label': 'חיפוש בכל המחברת'
    })
    this.head = el(
      'div',
      { class: 'nb-head' },
      this.q,
      el(
        'button',
        { type: 'button', class: 'nb-new', title: 'דף חדש במקטע הזה', onclick: () => this.askPage() },
        el('b', { 'aria-hidden': 'true' }, '+'),
        ' דף'
      )
    )
    this.body = el('div', { class: 'nb-body' })
    host.append(this.head, this.body)
    document.querySelector('.main').before(this.strip)
    const find = debounce(() => this.find(), 300)
    this.q.addEventListener('input', find)
    events.on('view-changed', () => this.syncStrip())
    events.on('tabs', () => this.markOpen())
    // קבצים שנוספו או נמחקו בסייר הקבצים מופיעים כשחוזרים לחלון
    window.addEventListener('focus', () => {
      if (this.isShown() && !this.q.value && !this.host.contains(document.activeElement)) this.load()
    })
  }

  shown() {
    this.syncStrip()
    return this.loaded ? this.markOpen() : this.load()
  }

  syncStrip() {
    this.strip.hidden = !this.isShown() || !this.view
  }

  /** @param {any} e @param {string} where */
  fail(e, where) {
    services.logError?.(e, 'notebooks: ' + where)
    toast(files.problem(e), [], 8000)
  }

  async load(root = this.view?.root || userPrefs.prefs.notebook?.root) {
    const turn = ++this.turn
    try {
      const list = await files.notebooks()
      if (turn !== this.turn) return
      this.list = list
      setRoots(list)
      const chosen = list.find(n => n.root === root && !n.missing) || list.find(n => !n.missing)
      const view = chosen ? await readSaved(chosen.root) : null
      if (turn !== this.turn) return
      this.view = view
      this.loaded = true
      await this.checkLinks()
      if (turn === this.turn) this.draw()
    } catch (e) {
      if (turn === this.turn) this.fail(e, 'קריאה')
    }
  }

  async checkLinks() {
    const order = this.view && model.readOrder(this.view.meta)
    const paths = [...new Set((order?.links || []).map(l => model.realPath(this.view.root, l.path)))]
    const states = await files.linkStates(paths)
    this.states = new Map(paths.map((p, i) => [p, states[i]]))
  }

  /** שינוי בסדר או בקישורים. אם הקובץ השתנה בינתיים (למשל במחשב אחר) – קוראים שוב ומשנים את החדש
   * @param {(order: model.Order) => void} edit */
  async change(edit) {
    for (let again = true; ; again = false) {
      const order = model.readOrder(this.view.meta)
      if (!order) {
        toast('סדר המחברת נשמר בגרסה אחרת של רושם, ולכן אי אפשר לשנות אותו מכאן. הדפים עצמם זמינים כרגיל.')
        return false
      }
      edit(order)
      const text = JSON.stringify(order, null, 1)
      try {
        this.view.stamp = await files.writeMeta(this.view.root, text, this.view.stamp)
        this.view.meta = text
        return true
      } catch (e) {
        if (!again || e.status !== 409) throw e
        this.view = await files.read(this.view.root)
      }
    }
  }

  get current() {
    return this.sections.find(s => s.id === this.section) || this.sections[0]
  }

  // ---------- ציור ----------
  draw() {
    this.syncStrip()
    this.head.hidden = !this.view
    if (!this.view) {
      this.look = ''
      return this.drawStart()
    }
    const order = model.readOrder(this.view.meta) || model.readOrder('')
    this.sections = model.sectionsOf(this.view, order, this.states)
    this.section = this.current.id
    userPrefs.prefs.notebook = { root: this.view.root, section: this.section }
    userPrefs.savePrefs()
    // בחזרה לחלון הרשימה נקראת שוב. אם לא השתנה בה דבר היא לא מצוירת מחדש, אחרת הלחיצה שהחזירה לחלון הולכת לאיבוד
    const look = JSON.stringify([
      this.view.root,
      this.view.name,
      this.view.more,
      this.section,
      !!this.q.value.trim(),
      this.sections.map(s => [s.id, s.pages.map(p => p.path), s.links.map(l => [l.path, l.state])])
    ])
    if (look === this.look) return
    this.look = look
    this.drawStrip()
    if (!this.q.value.trim()) this.drawPages()
  }

  drawStart() {
    const gone = this.list.filter(n => n.missing)
    this.body.replaceChildren(
      el(
        'div',
        { class: 'nb-start' },
        el('p', {}, 'מחברת היא תיקייה רגילה במחשב. התיקיות שבתוכה הן המקטעים, ומסמכי Word וקובצי רושם שבהן הם הדפים.'),
        el('button', { type: 'button', class: 'btn pri', onclick: () => this.create() }, 'מחברת חדשה…'),
        el('button', { type: 'button', class: 'btn', onclick: () => this.pickFolder() }, 'פתיחת תיקייה קיימת כמחברת…'),
        el('p', { class: 'hint' }, 'פתיחת תיקייה לא מזיזה ולא משנה את הקבצים שבה.'),
        ...gone.map(n => el('p', { class: 'hint' }, 'לא נמצאה התיקייה: ', wholePath(n.root)))
      )
    )
  }

  drawStrip() {
    const tabs = this.sections.map((s, i) => {
      const tab = el(
        'button',
        {
          type: 'button',
          class: 'nb-tab nbc' + (i % COLORS),
          'aria-pressed': String(s.id === this.section),
          title: s.title,
          onclick: () => this.select(s.id),
          oncontextmenu: e => {
            e.preventDefault()
            sectionMenu(this, tab, s)
          }
        },
        s.title
      )
      draggable(tab, { section: s, from: s })
      sectionTarget(this, tab, s)
      return tab
    })
    this.strip.replaceChildren(
      el(
        'button',
        {
          type: 'button',
          class: 'nb-book',
          'aria-haspopup': 'menu',
          title: this.view.root,
          onclick: e => this.bookMenu(e.currentTarget)
        },
        icon('notebook'),
        el('span', {}, this.view.name),
        icon('chevron_down')
      ),
      el('div', { class: 'nb-tabs' }, ...tabs),
      el(
        'button',
        {
          type: 'button',
          class: 'nb-add',
          title: 'מקטע חדש',
          'aria-label': 'מקטע חדש',
          onclick: () => this.addSection()
        },
        '+'
      )
    )
    this.strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  select(id) {
    this.section = id
    this.q.value = ''
    this.draw()
  }

  /** @param {model.Page} page */
  pageRow(page) {
    const row = el(
      'button',
      {
        type: 'button',
        class: 'nb-row',
        'data-path': page.path,
        title: page.path,
        onclick: () => this.open(page.path),
        oncontextmenu: e => {
          e.preventDefault()
          pageMenu(this, row, page)
        }
      },
      el('span', { class: 'nb-t' }, page.title)
    )
    draggable(row, { page, from: this.current })
    orderTarget(this, row, page)
    return row
  }

  /** @param {model.Link} link */
  linkRow(link) {
    const row = el(
      'button',
      {
        type: 'button',
        class: 'nb-row nb-link' + (link.state ? ' off' : ''),
        'data-path': link.path,
        title: 'קישור. הקובץ נמצא ב: ' + link.path,
        onclick: () => (link.state ? this.linkMenu(row, link) : this.open(link.path)),
        oncontextmenu: e => {
          e.preventDefault()
          this.linkMenu(row, link)
        }
      },
      icon('link'),
      el('span', { class: 'nb-t' }, link.title),
      link.state ? el('small', {}, link.state === 'missing' ? 'לא נמצא' : 'צריך לבחור שוב') : folderOf(link.path)
    )
    draggable(row, { link, from: this.current })
    return row
  }

  drawPages() {
    this.searching++ // חיפוש שעוד רץ לא מוסיף את התוצאות שלו לרשימת הדפים
    const { pages, links } = this.current
    this.body.replaceChildren(
      ...pages.map(p => this.pageRow(p)),
      pages.length ? '' : el('div', { class: 'nb-none' }, 'אין עדיין דפים במקטע הזה.'),
      el(
        'div',
        { class: 'nb-group', title: 'קבצים שנמצאים במקום אחר במחשב. כאן מופיע רק קיצור דרך אליהם.' },
        el('span', {}, 'קישורים'),
        el(
          'button',
          {
            type: 'button',
            class: 'nb-add',
            title: 'הוספת קישור לקובץ ממקום אחר (הקובץ נשאר במקומו)',
            'aria-label': 'הוספת קישור לקובץ',
            onclick: () => this.addLink()
          },
          '+'
        )
      ),
      ...links.map(l => this.linkRow(l)),
      this.view.more ? el('div', { class: 'nb-none' }, 'התיקייה גדולה מאוד, ומוצג רק חלק מהקבצים.') : ''
    )
    this.markOpen()
  }

  markOpen() {
    const path = docState.tab?.handle?.disk ? docState.tab.handle.path : null
    for (const row of this.body.querySelectorAll('[data-path]'))
      if (path && model.samePath(row.getAttribute('data-path'), path)) row.setAttribute('aria-current', 'page')
      else row.removeAttribute('aria-current')
  }

  // ---------- פעולות ----------
  /** @param {string} path @returns {Promise<any>} */
  async open(path) {
    try {
      return await openPage(path)
    } catch (e) {
      this.fail(e, 'פתיחה')
      this.load()
    }
  }

  /** השם נכתב ברשימה עצמה, ו־Enter ממשיך ישר לכתיבה בדף */
  askPage() {
    this.q.value = ''
    this.drawPages()
    const input = el('input', { class: 'nb-name', 'aria-label': 'שם הדף החדש', maxlength: 120 })
    input.value = 'דף חדש'
    let done = false
    const finish = async make => {
      if (done) return
      done = true
      const name = fileNameFor(input.value)
      input.remove()
      if (make && name) await this.newPage(name)
    }
    input.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        finish(e.key === 'Enter')
      }
    }
    input.onblur = () => finish(input.value !== 'דף חדש')
    this.body.prepend(input)
    input.focus()
    input.select()
  }

  /** @param {string} name */
  async newPage(name) {
    const section = this.current
    try {
      const made = await files.createPage(this.view.root, section.id, name + '.docx', blankPage())
      // דף חדש מופיע ראשון. אם הסדר לא נשמר, הדף כבר קיים ונפתח כרגיל
      await this.change(order => model.placePage(order, section, made.path, section.pages[0]?.path ?? null)).catch(e =>
        this.fail(e, 'סדר')
      )
      await this.load()
      if (await this.open(made.path)) docState.view.focus()
    } catch (e) {
      this.fail(e, 'דף חדש')
    }
  }

  async addSection() {
    const name = await promptDlg('מקטע חדש', 'שם המקטע (תיקייה חדשה בתוך המחברת)', '')
    if (!name?.trim()) return
    const made = fileNameFor(name)
    try {
      await files.createSection(this.view.root, made)
      await this.change(order => (order.sections = [...this.sections.map(s => s.id), made]))
      this.section = made
      this.q.value = ''
      await this.load()
    } catch (e) {
      this.fail(e, 'מקטע')
    }
  }

  async addLink() {
    const { id } = this.current
    try {
      const file = await files.pickFile()
      if (file.cancelled) return
      if (this.sections.some(s => s.pages.some(p => model.samePath(p.path, file.path))))
        return toast('הקובץ הזה כבר נמצא במחברת, ולכן אין צורך בקישור.')
      await this.change(order => model.addLink(order, this.view.root, id, file.path))
      await this.load()
      toast('נוסף קישור אל ״' + model.titleOf(file.name) + '״. הקובץ נשאר במקומו.')
    } catch (e) {
      this.fail(e, 'קישור')
    }
  }

  /** @param {HTMLElement} row @param {model.Link} link */
  linkMenu(row, link) {
    menu(row, [
      !link.state && { label: 'פתיחה', run: () => this.open(link.path) },
      link.state && { label: 'איתור הקובץ…', run: () => this.relink(link) },
      !link.state && { label: 'העברת הקובץ עצמו לכאן…', run: () => bringFile(this, link) },
      '-',
      {
        label: link.state === 'missing' ? 'הסרת הקישור' : 'הסרה מהמחברת (הקובץ נשאר במקומו)',
        run: () => this.unlink(link)
      }
    ])
  }

  /** @param {model.Link} link */
  async relink(link) {
    const { id } = this.current
    try {
      const file = await files.pickFile()
      if (file.cancelled) return
      await this.change(order => {
        model.dropLink(order, this.view.root, id, link.path)
        model.addLink(order, this.view.root, id, file.path)
      })
      await this.load()
    } catch (e) {
      this.fail(e, 'קישור')
    }
  }

  /** @param {model.Link} link */
  async unlink(link) {
    const { id } = this.current
    try {
      if (!(await this.change(order => model.dropLink(order, this.view.root, id, link.path)))) return
      await this.load()
      toast(
        'הקישור הוסר.' + (link.state === 'missing' ? '' : ' הקובץ עצמו לא השתנה, והוא נשאר במקומו.'),
        [
          {
            label: 'ביטול',
            run: async () => {
              await this.change(order => model.addLink(order, this.view.root, id, link.path))
              await this.load()
            }
          }
        ],
        9000
      )
    } catch (e) {
      this.fail(e, 'קישור')
    }
  }

  /** @param {HTMLElement} anchor */
  bookMenu(anchor) {
    menu(anchor, [
      ...this.list.map(n => ({
        label: (n.root === this.view.root ? '✓ ' : '') + n.name + (n.missing ? ' (לא נמצאה)' : ''),
        disabled: n.missing,
        run: () => this.show(n.root)
      })),
      '-',
      { label: 'מחברת חדשה…', run: () => this.create() },
      { label: 'פתיחת תיקייה קיימת כמחברת…', run: () => this.pickFolder() },
      '-',
      { label: 'שינוי שם המחברת…', run: () => renameFolder(this, '') },
      { label: 'הסרת המחברת מהרשימה (התיקייה נשארת במקומה)', run: () => this.forget() }
    ])
  }

  /** @param {string} root */
  show(root) {
    this.section = ''
    this.q.value = ''
    return this.load(root)
  }

  async create() {
    const name = await promptDlg('מחברת חדשה', 'שם המחברת (תיקייה חדשה בתוך ״מסמכים״, תחת ״מחברות רושם״)', '')
    if (!name?.trim()) return
    try {
      const { root } = await files.createNotebook(fileNameFor(name))
      await this.show(root)
    } catch (e) {
      this.fail(e, 'מחברת')
    }
  }

  async pickFolder() {
    try {
      const { root } = await files.pickFolder()
      if (root) await this.show(root)
    } catch (e) {
      this.fail(e, 'תיקייה')
    }
  }

  async forget() {
    const { root, name } = this.view
    const sure = await confirmDlg(
      'הסרת המחברת מהרשימה',
      '״' + name + '״ לא תופיע יותר ברשימת המחברות. התיקייה וכל הקבצים שבה נשארים במחשב, ואפשר לפתוח אותה שוב.',
      'הסרה מהרשימה'
    )
    if (!sure) return
    try {
      await files.forget(root)
      this.view = null
      delete userPrefs.prefs.notebook
      userPrefs.savePrefs()
      await this.load()
    } catch (e) {
      this.fail(e, 'הסרה')
    }
  }

  // ---------- חיפוש ----------
  async find() {
    const q = this.q.value.trim(),
      token = ++this.searching
    if (!q) return this.drawPages()
    this.look = ''
    const all = this.sections.flatMap(s => [
      ...s.pages.map(p => ({ ...p, where: s.title, link: false })),
      ...s.links.filter(l => !l.state).map(l => ({ path: l.path, title: l.title, where: s.title, link: true }))
    ])
    const count = el('div', { class: 'nb-none', role: 'status' }, 'מחפש…')
    this.body.replaceChildren(count)
    let found = 0,
      unread = 0
    for await (const r of searchPages(all, q, () => token === this.searching)) {
      if (r.unread) unread++
      const named = r.page.title.includes(q)
      if (!r.hits.length && !named) continue
      found++
      const row = el(
        'button',
        {
          type: 'button',
          class: 'nb-row' + (r.page.link ? ' nb-link' : ''),
          'data-path': r.page.path,
          title: r.page.path,
          onclick: () => this.open(r.page.path)
        },
        r.page.link ? icon('link') : '',
        el('span', { class: 'nb-t' }, r.page.title),
        el('small', {}, r.page.where + (r.hits.length ? ' · ' + r.hits.length : ''))
      )
      const hits = r.hits.slice(0, HITS_PER_PAGE).map((h, i) =>
        el(
          'button',
          {
            type: 'button',
            class: 'nb-hit',
            onclick: async () => {
              if (await this.open(r.page.path)) showHit(q, i)
            }
          },
          h.pre,
          el('b', {}, h.match),
          h.post
        )
      )
      this.body.append(row, ...hits)
      this.markOpen()
    }
    if (token !== this.searching) return
    count.textContent =
      (found ? (found === 1 ? 'נמצא בדף אחד' : 'נמצא ב־' + found + ' דפים') : 'לא נמצא') +
      (unread ? ' · ' + unread + ' קבצים לא נקראו' : '')
  }
}
