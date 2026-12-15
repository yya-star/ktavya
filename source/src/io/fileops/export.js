// @ts-check
// ייצוא ומטפל בהערות יתומות
import { Node as PMNode } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { downloadText, downloadBlob } from '../storage.js'
import { orphanKey } from '../../editor/plugins.js'
import { el } from '../../util.js'
import { dialog, confirmDlg, toast } from '../../ui/dom.js'
import { exportHTML, exportText, exportDOCX } from '../export.js'
import { closeNote } from '../../editor/notes.js'
import { safeName } from './picker.js'
import { docxRisks } from '../export/docxwarn.js'
import { docxRoundTrip } from '../export/roundtrip.js'

// ---------- ייצוא ----------
export async function exportAs(fmt) {
  const tab = docState.tab
  // ייצוא לפרסום לפי פרופיל ההפקה. קובץ העבודה שומר תמיד את כל המערכות.
  const hiddenSections = new Set(tab.meta.profiles.find(p => p.id === tab.meta.profile)?.hide || [])
  const hidden = new Set(
    tab.meta.layout.sections.filter(s => s.position === 'hidden' || hiddenSections.has(s.id)).flatMap(s => s.systems)
  )
  function visible(node) {
    if (node.type.name === 'note' && hidden.has(node.attrs.sys)) return null
    if (!node.childCount) return node
    const children = []
    node.forEach(child => {
      const c = visible(child)
      if (c) children.push(c)
    })
    return node.type.create(node.attrs, children, node.marks)
  }
  const doc = visible(docState.view.state.doc)
  const name = safeName(tab.meta.title)
  if (fmt === 'html') downloadText(name + '.html', exportHTML(doc, tab.meta), 'text/html')
  else if (fmt === 'txt') downloadText(name + '.txt', exportText(doc, tab.meta, false), 'text/plain')
  else if (fmt === 'md') downloadText(name + '.md', exportText(doc, tab.meta, true), 'text/markdown')
  else if (fmt === 'docx') {
    /** @type {Record<string, string>} */
    const modes = {}
    let mapFonts = true
    const sels = []
    const rows = tab.meta.systems.map(s => {
      const def = s.role === 'foot' ? 'footnote' : s.role === 'end' ? 'endnote' : s.role === 'side' ? 'inline' : 'end'
      modes[s.id] = def
      const sel = el('select', {})
      for (const [k, n] of [
        ['end', 'סדרה בסוף החיבור (קישורים דו-כיווניים)'],
        ['footnote', 'הערות שוליים של Word'],
        ['endnote', 'הערות סיום של Word'],
        ['inline', 'בתוך הטקסט בסוגריים'],
        ['omit', 'השמטה']
      ])
        sel.append(el('option', { value: k }, n))
      sel.value = def
      sel.onchange = () => {
        modes[s.id] = sel.value
        showRisks()
      }
      sels.push([s.id, sel])
      return [el('label', { class: 'l' }, s.name), sel]
    })
    // מה עלול להשתנות ב־Word (io/export/docxwarn.js) – מתעדכן לפי הבחירות
    const risks = el('div', { class: 'docx-risks', role: 'status' })
    function showRisks() {
      const list = docxRisks(doc, tab.meta, modes)
      risks.replaceChildren(
        ...(list.length
          ? [el('b', {}, 'מה עלול להשתנות ב־Word:'), el('ul', {}, ...list.map(t => el('li', {}, t)))]
          : [])
      )
      risks.hidden = !list.length
    }
    showRisks()
    dialog({
      title: 'ייצוא ל-Word',
      size: 'mid',
      body: el(
        'div',
        {},
        risks,
        el(
          'div',
          { class: 'hint' },
          'בחר לכל מערכת הערות כיצד תופיע בקובץ Word. התוכן בחיבור עצמו אינו משתנה. תמונות מקומיות מוטמעות בקובץ, טבלאות שומרות שורת כותרת חוזרת, ונוספים כותרת עליונה ומספרי עמודים לפי הגדרות העימוד.'
        ),
        el(
          'div',
          { class: 'frm' },
          ...rows.flat(),
          el('label', { class: 'l' }, 'עריכה ב־Word'),
          el(
            'div',
            {},
            el(
              'button',
              {
                class: 'btn',
                'data-word-bridge': true,
                onclick: () => {
                  for (const [id, sel] of sels) {
                    sel.value = 'footnote'
                    modes[id] = 'footnote'
                  }
                  showRisks()
                }
              },
              'כל המערכות כהערות שוליים'
            ),
            el(
              'div',
              { class: 'hint' },
              'לכל מערכת סגנון משלה ב־Word ("כתביא – שם המערכת"). כשפותחים את הקובץ שוב בכתביא, כל הערה חוזרת למערכת שלה, וגם הגדרות העימוד חוזרות.'
            )
          ),
          el('label', { class: 'l' }, 'גופנים'),
          el(
            'label',
            {},
            el('input', {
              type: 'checkbox',
              checked: true,
              onchange: e => {
                mapFonts = e.target.checked
              }
            }),
            ' המרה לגופני Windows (FrankRuehl, David)'
          )
        )
      ),
      buttons: [
        {
          label: 'ייצוא',
          cls: 'pri',
          click: () => {
            const { blob, report } = exportDOCX(doc, tab.meta, { modes, mapFonts })
            downloadBlob(name + '.docx', blob)
            toast('יוצא ל-Word. ' + report.join(' · '), [], 9000)
          }
        },
        {
          label: 'בדיקה הלוך־חזור',
          close: false,
          title:
            'מייצאת לקובץ בזיכרון, קוראת אותו בחזרה ומשווה לחיבור: טקסט, ביאורים בכל סדרה, כותרות, טבלאות ותמונות. כל הסדרות נבדקות כהערות של Word (כמו "עריכה ב־Word"); מה שבחרת להשמיט – מושמט',
          click: async () => {
            const m = Object.fromEntries(
              tab.meta.systems.map(s => [s.id, modes[s.id] === 'omit' ? 'omit' : 'footnote'])
            )
            let r
            try {
              r = await docxRoundTrip(doc, tab.meta, { modes: m, mapFonts })
            } catch (e) {
              services.logError?.(e, 'docx roundtrip')
              r = { ok: false, lines: ['הבדיקה נכשלה: ' + (e?.message || e)] }
            }
            dialog({
              title: 'בדיקה הלוך־חזור',
              size: 'mid',
              body: r.ok
                ? el(
                    'p',
                    {},
                    '✓ הקובץ חוזר לכתביא עם אותו טקסט בגוף ובכל ביאור, אותו מספר ביאורים בכל סדרה, כותרות, טבלאות ותמונות (כשכל הסדרות נכתבות כהערות של Word).'
                  )
                : el(
                    'div',
                    {},
                    el('p', {}, 'כשהקובץ נקרא בחזרה – יש הבדלים:'),
                    el('ul', {}, ...r.lines.map(t => el('li', {}, t)))
                  ),
              buttons: [{ label: 'סגירה', cls: 'pri' }]
            })
          }
        },
        {
          label: 'תבנית Word (.dotx)',
          title: 'אותו קובץ כתבנית: ב־Word "קובץ › חדש" ממנה פותח מסמך חדש עם הסגנונות והעימוד',
          click: () => {
            const { blob } = exportDOCX(doc, tab.meta, { modes, mapFonts, template: true })
            downloadBlob(name + '.dotx', blob)
            toast('נשמרה תבנית Word (.dotx)')
          }
        },
        { label: 'ביטול' }
      ]
    })
  }
}

// ---------- הערות יתומות ----------
export function restoreOrphan(b) {
  const view = docState.view
  if (docState.activeInner) closeNote(docState.activeInner)
  let node
  try {
    node = PMNode.fromJSON(schema, b.json)
  } catch (e) {
    toast('לא ניתן לשחזר')
    return
  }
  const pos = view.state.selection.from
  const tr = view.state.tr.insert(pos, node)
  view.dispatch(tr)
  toast('הביאור הוצמד במקום הסמן')
}
export async function dropOrphan(b) {
  const tab = docState.tab
  if (
    !(await confirmDlg('מחיקת ביאור מנותק', 'למחוק את הביאור מרשימת הביאורים המנותקים?', 'מחיקה')) ||
    tab !== docState.tab
  )
    return
  const view = docState.view
  const bin = (orphanKey.getState(view.state) || { bin: [] }).bin.filter(x => x.id !== b.id)
  view.dispatch(view.state.tr.setMeta(orphanKey, { set: bin }))
  events.emit('orphans')
}
