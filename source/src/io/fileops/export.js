// @ts-check
// ייצוא ומטפל בהערות יתומות
import { wordKind } from '../../doc/notenumbers.js'
import { Node as PMNode } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { downloadText, downloadBlob } from '../storage.js'
import { orphanKey } from '../../editor/plugins.js'
import { el } from '../../util.js'
import { dialog, confirmDlg, toast } from '../../ui/dom.js'
import { exportHTML, exportText, exportDOCX, exportRTF } from '../export.js'
import { closeNote } from '../../editor/notes.js'
import { safeName } from './picker.js'
import { placeFile } from './place.js'
import { docxRisks } from '../export/docxwarn.js'
import { notePlan } from '../export/notePlan.js'
import { docxRoundTrip } from '../export/roundtrip.js'
import { prepareImages } from '../export/pictureraster.js'
import { resolvedDoc } from '../../editor/track/resolve.js'

// ---------- ייצוא ----------
/** @param {string} fmt @param {{ pick?: boolean }} [opts] pick – בחירת המקום בחלון שמירה, ולא הורדה */
export async function exportAs(fmt, { pick = false } = {}) {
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
  const text = (ext, content, type, about) =>
    pick
      ? placeFile(name + ext, new Blob([content], { type: type + ';charset=utf-8' }), about)
      : downloadText(name + ext, content, type)
  if (fmt === 'html') await text('.html', exportHTML(doc, tab.meta), 'text/html', 'דף אינטרנט')
  else if (fmt === 'txt') await text('.txt', exportText(doc, tab.meta, false), 'text/plain', 'טקסט')
  else if (fmt === 'md') await text('.md', exportText(doc, tab.meta, true), 'text/markdown', 'Markdown')
  else if (fmt === 'rtf') await text('.rtf', exportRTF(doc, tab.meta), 'application/rtf', 'טקסט מעוצב (RTF)')
  else if (fmt === 'docx') {
    /** @type {Record<string, string>} */
    const modes = {}
    let mapFonts = true
    const sels = []
    const { totals } = notePlan(doc, modes)
    const summary = el('div', { class: 'hint', role: 'status', 'data-export-counts': 'notes' })
    const rows = tab.meta.systems.map((s, i) => {
      const def = wordKind(tab.meta, s)
      modes[s.id] = def
      const sel = el('select', { id: 'export-system-' + i, 'data-export-system': s.id })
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
      return [el('label', { class: 'l', for: sel.id }, s.name + ' (' + (totals.get(s.id) || 0) + ')'), sel]
    })
    // מה עלול להשתנות ב־Word (io/export/docxwarn.js) – מתעדכן לפי הבחירות
    const risks = el('div', { class: 'docx-risks', role: 'status' })
    function showRisks() {
      const { total, nested, skipped } = notePlan(doc, modes)
      summary.textContent =
        'בפרופיל הנוכחי ' +
        total +
        ' ביאורים · פנימיים ' +
        nested +
        ' · ייכללו ' +
        (total - skipped) +
        ' · יושמטו ' +
        skipped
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
        summary,
        risks,
        el(
          'div',
          { class: 'hint' },
          'בחר לכל מערכת הערות כיצד תופיע בקובץ Word. התוכן בחיבור עצמו אינו משתנה. תמונות מקומיות מוטמעות בקובץ, טבלאות שומרות שורות כותרת חוזרות, ונוספים כותרת עליונה ומספרי עמודים לפי הגדרות העימוד.'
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
              'לכל מערכת סגנון משלה ב־Word (לצורך תאימות לגרסאות הקודמות נשמר שם הסגנון הקיים). ביאורים פנימיים עשויים להפוך לטקסט בסוגריים. לשמירת המבנה המלא שמרו גם קובץ רושם.'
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
          click: async () => {
            await prepareImages(doc)
            const { blob, report } = exportDOCX(doc, tab.meta, { modes, mapFonts })
            if (pick) {
              if (!(await placeFile(name + '.docx', blob, 'מסמך Word'))) return false
            } else downloadBlob(name + '.docx', blob)
            toast('יוצא ל-Word. ' + report.join(' · '), [], 9000)
          }
        },
        {
          label: 'בדיקה הלוך־חזור',
          close: false,
          title: 'ייצוא לפי ההגדרות שנבחרו וקריאה חוזרת ברושם, בלי שינוי החיבור ובלי פתיחת Word',
          click: async () => {
            const m = { ...modes }
            const plan = notePlan(doc, m)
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
              body: el(
                'div',
                { 'data-export-result': r.ok ? 'match' : 'differences' },
                el(
                  'p',
                  {},
                  r.ok
                    ? 'המדדים שנבדקו תואמים להגדרות הייצוא שנבחרו.'
                    : 'נמצאו הבדלים בקריאה החוזרת. חלקם עשויים לנבוע מאופן הייצוא שנבחר.'
                ),
                el('p', {}, 'ביאורים במקור ' + plan.total + ' · פנימיים ' + plan.nested + ' · להשמטה ' + plan.skipped),
                r.lines.length ? el('ul', {}, ...r.lines.map(t => el('li', {}, t))) : null,
                plan.nested
                  ? el('p', {}, 'ביאור פנימי עשוי להישמר כטקסט בסוגריים. הבדיקה אינה מאשרת שמירה של הקינון.')
                  : null,
                el(
                  'div',
                  { class: 'hint' },
                  'רושם משווה טקסט, ביאורים, מאפייני פסקה ומספר כותרות, טבלאות ותמונות. בהערות Word בלבד נבדק גם מיקום הציונים ביחס לטקסט. הבדיקה אינה מפעילה את Word ואינה משווה עימוד.'
                )
              ),
              buttons: [{ label: 'סגירה', cls: 'pri' }]
            })
          }
        },
        {
          label: 'תבנית Word (.dotx)',
          title: 'אותו קובץ כתבנית: ב־Word "קובץ › חדש" ממנה פותח מסמך חדש עם הסגנונות והעימוד',
          click: async () => {
            await prepareImages(doc)
            const { blob } = exportDOCX(resolvedDoc(doc), tab.meta, { modes, mapFonts, template: true })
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
