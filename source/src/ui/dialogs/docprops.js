// @ts-check
// מאפייני החיבור: שם, מחבר, נושא, מילות מפתח, קטגוריה והערות, תאריכים וספירות (doc/docprops.js); ושם המשתמש (doc/author.js)
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { editorHooks } from '../../ctx/editor.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { authorInitials, authorName, setAuthor } from '../../doc/author.js'
import { commentsOf, initialsOf } from '../../doc/comments.js'
import { PROP_FIELDS, docStats, propsOf, setProps } from '../../doc/docprops.js'
import { setDocTitle } from '../../io/fileops/tabs.js'
import { usesWritingPages } from '../pages/printmode.js'
import { dialog } from '../dom.js'
import { row } from './controls.js'

const date = value =>
  value && !isNaN(Date.parse(value))
    ? new Date(value).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })
    : '—'
const pageCount = () => (usesWritingPages() ? services.pageWrite?.pages.length : services.pv?.pages?.length) || null

export function propsDialog() {
  const { tab, meta } = docState,
    locked = !docState.view.editable
  const now = propsOf(meta)
  /** @type {Record<string, any>} */
  const fields = {
    title: el('input', { type: 'text', value: meta.title, maxlength: 200 })
  }
  for (const [key] of PROP_FIELDS)
    fields[key] =
      key === 'comments'
        ? el('textarea', { rows: 3 }, now[key] || '')
        : el('input', { type: 'text', value: now[key] || '', maxlength: 500 })
  if (!now.author && !now.anonymous) fields.author.placeholder = authorName() || 'בלי שם'
  for (const field of Object.values(fields)) field.disabled = locked
  const stats = docStats(docState.view.state.doc),
    pages = pageCount()
  const facts = [
    ['נוצר', date(meta.created)],
    ['נשמר לאחרונה', date(tab.lastFileSave || (tab.fileStamp && new Date(tab.fileStamp.lastModified)))],
    ['קובץ', tab.fileName || 'עוד לא נשמר לקובץ'],
    ...(pages ? [['עמודים', pages]] : []),
    ['מילים', stats.words],
    ['תווים', stats.chars + ' (בלי רווחים: ' + stats.bare + ')'],
    ['פסקאות', stats.paras],
    ['הערות', stats.notes],
    ['טבלאות ותמונות', stats.tables + ' · ' + stats.images],
    ['הערות מגיה', commentsOf(meta).length]
  ]
  dialog({
    title: 'מאפייני החיבור',
    size: 'mid props-dialog',
    body: el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row('שם', fields.title),
        ...PROP_FIELDS.flatMap(([key, name]) => row(name, fields[key]))
      ),
      el('h4', { class: 'frm-sec' }, 'פרטים'),
      el(
        'dl',
        { class: 'props-facts' },
        ...facts.flatMap(([name, value]) => [el('dt', {}, name), el('dd', {}, value)])
      ),
      el('button', { class: 'btn sm', onclick: () => userDialog() }, 'שם המשתמש…')
    ),
    buttons: locked
      ? [{ label: 'סגירה', cls: 'pri' }]
      : [
          {
            label: 'אישור',
            cls: 'pri',
            click: () => {
              if (docState.tab !== tab) return
              const next = Object.fromEntries(PROP_FIELDS.map(([key]) => [key, fields[key].value]))
              setProps(meta, { ...next, anonymous: now.anonymous && !next.author.trim() })
              const title = fields.title.value.trim()
              if (title) meta.title = title
              editorHooks.metaChanged()
              setDocTitle(meta.title)
              events.emit('tabs')
            }
          },
          { label: 'ביטול' }
        ]
  })
}

/** השם וראשי התיבות שנרשמים בהערות ובמאפייני הקובץ */
export function userDialog() {
  const name = el('input', { type: 'text', value: authorName(), maxlength: 80 })
  const initials = el('input', { type: 'text', value: authorInitials(), maxlength: 9, style: { width: '90px' } })
  let own = !!userPrefs.prefs.authorInitials
  initials.addEventListener('input', () => (own = !!initials.value.trim()))
  name.addEventListener('input', () => {
    if (!own) initials.value = initialsOf(name.value)
  })
  dialog({
    title: 'שם המשתמש',
    size: 'small',
    body: el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('שם', name), ...row('ראשי תיבות', initials)),
      el('p', { class: 'hint' }, 'נרשם בהערות מגיה חדשות, וכמחבר בקובצי Word כשלא נקבע מחבר אחר לחיבור.')
    ),
    buttons: [{ label: 'אישור', cls: 'pri', click: () => setAuthor(name.value, initials.value) }, { label: 'ביטול' }]
  })
}
