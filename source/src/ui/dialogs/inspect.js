// @ts-check
// "בדיקת מסמך לפני שליחה" (כמו Document Inspector): מה נמצא, ובחירה מה להסיר – מהחיבור עצמו (אפשר לבטל) או מעותק חדש.
import { docState } from '../../ctx/doc.js'
import { clone, el } from '../../util.js'
import { cleanMeta, cleanText, inspectDoc, namesIn } from '../../doc/inspect.js'
import { orphanKey } from '../../editor/plugins.js'
import { MetadataStep } from '../../editor/metastep.js'
import { recording } from '../../editor/track/dispatch.js'
import { closeNote } from '../../editor/notes.js'
import { addTab, makeTab } from '../../io/fileops/tabs.js'
import { store } from '../../io/storage.js'
import { dialog, toast } from '../dom.js'
import { stop } from './actionForm.js'

const orphansOf = state => orphanKey.getState(state)?.bin || []

const PARTS = [
  ['comments', 'הערות מגיה', 'ההערות והתשובות, והסימון שלהן בטקסט'],
  ['hidden', 'טקסט מוסתר', 'טקסט שלא רואים בעמוד, אבל נמצא בקובץ'],
  ['queries', 'בירורים', 'סימוני "טעון בירור" והטקסט שבהם'],
  ['orphans', 'הערות מנותקות', 'הערות שנמחקו מהטקסט ונשמרו לטיפול'],
  ['names', 'שמות', 'מחבר החיבור וכותבי ההערות']
]

export async function inspectDialog() {
  if (docState.activeInner) closeNote(docState.activeInner)
  const { tab, meta, view } = docState
  const { state } = view
  // במסמך Word ההערות, והשמות שבהן, הם חלק מהקובץ המקורי ואינם משתנים כאן
  const word = !!meta.word,
    seen = word ? { ...meta, settings: { ...meta.settings, comments: [] } } : meta
  const found = inspectDoc(state.doc, seen, orphansOf(state))
  const versions = await store.versions(tab.docId).catch(() => [])
  if (docState.tab !== tab || view.state.doc !== state.doc) return
  /** @type {[string, HTMLInputElement][]} */
  const boxes = []
  const line = ([part, name, about]) => {
    const n = found[part],
      box = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', checked: n ? true : null, disabled: !n }))
    if (n) boxes.push([part, box])
    const names = part === 'names' && n ? ': ' + namesIn(seen).slice(0, 4).join(', ') : ''
    return el(
      'label',
      { class: 'inspect-row' + (n ? ' found' : '') },
      box,
      el('span', { class: 'inspect-name' }, el('b', {}, name), el('small', {}, about)),
      el('span', { class: 'inspect-count', translate: n ? 'no' : null }, n ? n + names : 'לא נמצא')
    )
  }
  const rows = PARTS.filter(([part]) => !word || ['hidden', 'names'].includes(part)).map(line) // קודם השורות: הן ממלאות את רשימת התיבות
  const chosen = () => new Set(boxes.filter(([, box]) => box.checked).map(([part]) => part))
  const locked = !view.editable

  const cleanHere = () => {
    const parts = chosen()
    if (!parts.size) return stop('לא סומן דבר להסרה')
    if (docState.tab !== tab || view.state.doc !== state.doc) return stop('החיבור השתנה. פתחו שוב את הבדיקה.')
    // מחיקה שנרשמת משאירה את הטקסט בקובץ
    if (recording() && ['hidden', 'queries'].some(part => parts.has(part)))
      return stop('המעקב פועל, ומה שיוסר יישאר בקובץ כטקסט מחוק. כבו את המעקב, או בחרו "ניקוי בעותק חדש".')
    const old = tab.metaSnapshot || JSON.stringify(meta)
    const tr = cleanText(view.state.tr, meta, parts)
    if (parts.has('orphans')) tr.setMeta(orphanKey, { set: [] })
    cleanMeta(meta, parts)
    const next = JSON.stringify(meta)
    if (next !== old) tr.step(new MetadataStep(old, next))
    view.dispatch(tr)
    toast('הפריטים שסומנו הוסרו (Ctrl+Z מבטל)')
  }
  const cleanCopy = () => {
    const parts = chosen()
    if (!parts.size) return stop('לא סומן דבר להסרה')
    if (docState.tab !== tab) return
    const copy = clone(meta)
    const tr = cleanText(view.state.tr, copy, parts)
    cleanMeta(copy, parts)
    delete copy.settings.final
    copy.title = meta.title + ' (לשליחה)'
    addTab(makeTab(tr.doc, copy, { dirty: true, orphans: parts.has('orphans') ? [] : orphansOf(view.state) }))
    toast('נפתח עותק נקי. החיבור המקורי לא השתנה.')
  }

  dialog({
    title: 'בדיקת מסמך לפני שליחה',
    size: 'mid inspect-dialog',
    body: el(
      'div',
      {},
      el(
        'p',
        { class: 'hint' },
        boxes.length ? 'זה מה שנמצא בחיבור. מה שמסומן יוסר.' : 'לא נמצאו פרטים נסתרים או אישיים.'
      ),
      ...rows,
      el(
        'p',
        { class: 'hint' },
        (versions.length ? 'גרסאות שמורות: ' + versions.length + '. ' : '') +
          'הגרסאות והטיוטות נשמרות רק במחשב הזה, ואינן חלק מהקובץ שנשלח.' +
          (word ? ' הערות (Comments) ושינויים במעקב שבקובץ Word עצמו אינם נבדקים כאן – הסירו אותם ב־Word.' : '')
      )
    ),
    buttons: [
      ...(word || !boxes.length ? [] : [{ label: 'ניקוי בעותק חדש', cls: locked ? 'pri' : '', click: cleanCopy }]),
      ...(locked || !boxes.length ? [] : [{ label: 'הסרה מהחיבור הזה', cls: 'pri', click: cleanHere }]),
      { label: 'סגירה', cls: boxes.length ? '' : 'pri' }
    ]
  })
}
