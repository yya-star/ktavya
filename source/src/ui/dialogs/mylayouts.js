// תבניות העימוד האישיות בממשק: שמירת העימוד של החיבור כתבנית, בחירה, ייצוא, ייבוא ומחיקה
import { el } from '../../util.js'
import { Transform } from 'prosemirror-transform'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { TEMPLATES } from '../../doc/model.js'
import { coverStyle, findCover } from '../../doc/cover.js'
import { coverOfRecord } from '../../doc/layoutstyle.js'
import { lookOf, lookOwner } from '../../doc/looks.js'
import { MINE, applyMyLayout, layoutToRecord, templateName, layoutKey } from '../../doc/mylayout.js'
import {
  myLayouts,
  myLayoutById,
  saveMyLayout,
  deleteMyLayout,
  exportMyLayout,
  importLayoutFile,
  nameTaken,
  onMyLayoutsChanged
} from '../../io/layoutstore.js'
import { shownTemplates } from './templatelist.js'
import { confirmDlg, promptDlg, toast } from '../dom.js'

onMyLayoutsChanged(() => events.emit('ribbon'))

/** החלת תבנית אישית על החיבור הפתוח. מחזיר את שמה, או null אם לא נמצאה */
export function useMyLayout(meta, key) {
  const name = useLayoutRecord(meta, key)
  if (!name) return null
  const style = coverOfRecord(myLayoutById(key.slice(MINE.length)))
  if (style) setCover(style)
  return name
}
/** החלת תבנית אישית על נתוני חיבור, בלי לגעת בתוכן @param {any} meta @param {string} key @returns {string | null} */
export function useLayoutRecord(meta, key) {
  const rec = myLayoutById(key.slice(MINE.length))
  if (!rec) return null
  applyMyLayout(meta, rec)
  return rec.name
}
/** המסמך עם עיצוב דף השער של התבנית האישית. המסמך שנמסר לא משתנה
 * @param {import('prosemirror-model').Node} doc @param {string} key */
export function recordLook(doc, key) {
  const style = coverOfRecord(myLayoutById(key.slice(MINE.length))),
    page = style && findCover(doc, docState.view.state.selection.$from)
  return page ? new Transform(doc).setNodeMarkup(page.pos, null, coverAttrs(page, style)).doc : doc
}

const cover = () => {
  const state = docState.view?.state
  return state ? findCover(state.doc, state.selection.$from) : null
}
/** העיצוב של דף השער של החיבור הפתוח, אם יש בו */
export const coverOf = () => coverStyle(cover())
/** תבנית שלא נשמר בה מה העיטור לא נוגעת בעיטור שבשער @param {import('../../doc/cover.js').CoverStyle} style */
const coverAttrs = (page, { look, art }) => ({ ...page.node.attrs, look, ...(art === undefined ? {} : { art }) })
function setCover(style) {
  const page = cover()
  if (!page) return
  const attrs = coverAttrs(page, style)
  if (JSON.stringify(attrs) === JSON.stringify(page.node.attrs)) return
  const { view } = docState
  view.dispatch(view.state.tr.setNodeMarkup(page.pos, null, attrs))
}

/** כל התבניות לרשימות הבחירה: [מפתח, שם] – הקבועות ואחריהן האישיות */
export function templateChoices() {
  return {
    builtin: shownTemplates().map(([k, t]) => [k, t.name]),
    mine: myLayouts().map(r => [MINE + r.id, r.name])
  }
}
/** רשימת בחירה של תבניות: מוסיף את האישיות בקבוצה משלהן (ומרענן אותן בקריאה חוזרת) */
export function fillMyOptions(select) {
  select.querySelector('optgroup.my-layouts')?.remove()
  const mine = templateChoices().mine
  if (!mine.length) return
  select.append(
    el(
      'optgroup',
      { class: 'my-layouts', label: 'התבניות שלי' },
      ...mine.map(([k, n]) => el('option', { value: k }, n))
    )
  )
}
export const currentTemplateKey = meta => layoutKey(meta?.layout)

export async function saveLayoutAsTemplate() {
  const meta = docState.meta
  if (!meta || meta.word || meta.leaflet) return toast('תבנית עימוד נשמרת מחיבור רושם רגיל.')
  const mine = meta.layout.mine
  const suggested = mine?.name || templateName(meta) + ' – שלי'
  const name = (await promptDlg('שמירת העימוד כתבנית', 'שם התבנית', suggested))?.trim()
  if (!name) return
  // אותו שם כמו התבנית שבשימוש – עדכון שלה; שם אחר – תבנית חדשה
  // תבנית מתוסף לא משתנה: שמירה ממנה יוצרת תבנית משלך
  const same = mine && mine.name === name && myLayoutById(mine.id) && !myLayoutById(mine.id).plugin
  if (!same && nameTaken(name)) {
    const ok = await confirmDlg('שמירת העימוד כתבנית', 'כבר יש תבנית בשם "' + name + '". להחליף אותה?', 'החלפה', true)
    if (!ok) return
    deleteMyLayout(myLayouts().find(r => r.name === name && !r.plugin).id)
  }
  const look = lookOwner(meta.layout)?.look
  const source = same ? meta : { ...meta, layout: { ...meta.layout, mine: undefined } }
  const rec = layoutToRecord(
    source,
    name,
    'מבוססת על ' + (TEMPLATES[meta.layout.template]?.name || ''),
    lookOf(meta),
    coverOf()
  )
  try {
    saveMyLayout(rec)
  } catch (e) {
    return toast(e.message)
  }
  // המראה כבר חל על החיבור: מעבר לתבנית אחרת יחזיר את מה שהיה לפני התבנית הקודמת
  meta.layout.mine = { id: rec.id, name: rec.name, saved: rec.saved }
  if (look) meta.layout.mine.look = { set: lookOf(meta), was: { ...lookOf(meta), ...look.was } }
  editorHooks.metaChanged()
  toast('התבנית "' + name + '" נשמרה, יחד עם הגופנים, הכותרות והציונים. היא מופיעה בבחירת תבנית העימוד וב"מסמך חדש".')
  return rec
}

export async function importLayoutTemplates() {
  try {
    const added = await importLayoutFile()
    const missing = [...new Set(added.flatMap(r => r.missing || []))]
    if (added.length)
      toast(
        'נוספו: ' +
          added.map(r => r.name).join(', ') +
          (missing.length ? '. חלק מהתבנית לא קיים ברושם, והיא נפתחה בלעדיו: ' + missing.join(', ') : '')
      )
    return added
  } catch (e) {
    toast(e.message)
    return []
  }
}

/** כרטיסי "התבניות שלי" בהגדרות העימוד */
export function myLayoutCards(meta, pick, redraw) {
  const box = el('div', { class: 'my-layouts-box' })
  const list = myLayouts()
  const cards = el('div', { class: 'tplcards' })
  for (const r of list) {
    const on = meta.layout.mine?.id === r.id
    cards.append(
      el(
        'div',
        {
          class: 'tplcard mine' + (on ? ' on' : ''),
          title: r.desc || '',
          onclick: () => {
            pick(MINE + r.id)
            redraw()
          }
        },
        el('div', { class: 'tp-ic' }, '★'),
        el('div', {}, r.name),
        el(
          'div',
          { class: 'tp-d' },
          r.plugin
            ? 'מהתוסף ' + r.plugin
            : (TEMPLATES[r.base]?.name || '') + ' · ' + new Date(r.saved).toLocaleDateString('he-IL')
        ),
        el(
          'div',
          { class: 'tp-acts' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              onclick: e => {
                e.stopPropagation()
                services.ui.layoutWizard(r.id)
              }
            },
            'עריכה'
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              title: 'שמירה כקובץ, כדי להעביר לאחרים',
              onclick: e => {
                e.stopPropagation()
                exportMyLayout(r.id)
              }
            },
            'ייצוא'
          ),
          r.plugin
            ? null
            : el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm',
                  onclick: e => {
                    e.stopPropagation()
                    confirmDlg(
                      'מחיקת תבנית עימוד',
                      'למחוק את התבנית "' + r.name + '"? חיבורים שמשתמשים בה לא ישתנו.',
                      'מחיקה',
                      true
                    ).then(ok => {
                      if (!ok) return
                      deleteMyLayout(r.id)
                      redraw()
                    })
                  }
                },
                'מחיקה'
              )
        )
      )
    )
  }
  box.append(
    el(
      'div',
      { class: 'my-layouts-head' },
      el('b', {}, 'התבניות שלי'),
      list.length ? null : el('span', { class: 'hint' }, ' – עוד אין')
    ),
    ...(list.length ? [cards] : []),
    el(
      'div',
      { class: 'my-layouts-acts' },
      el(
        'button',
        { type: 'button', class: 'btn', onclick: () => saveLayoutAsTemplate().then(r => r && redraw()) },
        'שמירת העימוד הנוכחי כתבנית…'
      ),
      el('button', { type: 'button', class: 'btn', onclick: () => services.ui.layoutWizard() }, 'יוצר תבניות…'),
      el(
        'button',
        { type: 'button', class: 'btn', onclick: () => services.ui.layoutMaker() },
        'יוצר תבניות – החלון החדש…'
      ),
      el(
        'button',
        { type: 'button', class: 'btn', onclick: () => importLayoutTemplates().then(a => a.length && redraw()) },
        'ייבוא תבנית מקובץ…'
      )
    )
  )
  return box
}
