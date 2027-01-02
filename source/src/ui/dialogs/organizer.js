// @ts-check
// "העתקת סגנונות מחיבור אחר", כמו "הסדר סגנונות" ב־Word: בוחרים חיבור פתוח או קובץ (רושם או Word, בלי לפתוח אותו),
// מסמנים סגנונות, והם נוספים לחיבור הזה. סגנון שהשם שלו כבר קיים – מחליף אותו, או נוסף בשם אחר
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { addTextStyle, textStyles } from '../../doc/textstyles.js'
import { adoptStyle, freeStyleName, styleAt, styleNamed } from '../../doc/stylebook.js'
import { cleanStyleRecord } from '../../doc/stylesafe.js'
import { cssFont } from '../../doc/schema.js'
import { editDocument } from '../../commands/metaedit.js'
import { parseFile, pickFileInput } from '../../io/storage.js'
import { readDocx } from '../../io/docx.js'
import { unlockWord } from '../../io/fileops/filepassword.js'
import { wordMeta } from '../../word/wordmode.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { describe, displayName } from '../styles/stylelist.js'
import { row, sel } from './controls.js'
import { stop } from './actionForm.js'

/** @typedef {{ kind: 'para' | 'heading' | 'text', key: string, name: string, desc: string, st: any, same: string | null }} Row
 *   same – המזהה של סגנון באותו שם בחיבור הזה */

/** ההגדרות של קובץ, בלי לפתוח אותו. ‎null – קובץ מוצפן, והמשתמש ויתר @param {File} file */
export async function metaOfFile(file) {
  if (!/\.docx$/i.test(file.name)) return parseFile(await file.text()).meta
  const unlocked = await unlockWord(file)
  if (!unlocked) return null
  const buffer = await unlocked.file.arrayBuffer(),
    own = await readDocx(buffer.slice(0))
  if (own.ktMeta?.styles?.para) return { settings: {}, ...own.ktMeta }
  return wordMeta(file.name, await readDocx(buffer, { word: true }))
}

/** הסגנונות שאפשר להעתיק @param {any} from @returns {Row[]} */
export function copyRows(from) {
  const { meta } = docState,
    /** @type {Row[]} */
    out = []
  for (const [key, st] of Object.entries(from.styles.para || {}))
    if (key !== 'note' && st) {
      const name = displayName(st, key)
      out.push({
        kind: 'para',
        key,
        name,
        st,
        desc: describe(st),
        same: styleNamed(meta, name) || styleNamed(meta, st.name || key)
      })
    }
  // במסמך Word הכותרות הן סגנונות פסקה, וכבר נמצאות ברשימה
  if (!from.word && !meta.word)
    for (const level of ['1', '2', '3', '4']) {
      const st = from.styles.heading?.[level]
      if (st)
        out.push({
          kind: 'heading',
          key: 'h' + level,
          name: 'כותרת ' + level,
          st,
          desc: describe(st),
          same: 'h' + level
        })
    }
  if (!meta.word)
    for (const { id, name, st } of textStyles(from)) {
      const same = textStyles(meta).find(s => s.name.trim() === name.trim())
      out.push({ kind: 'text', key: id, name, st, desc: 'למילים בתוך פסקה', same: same?.id || null })
    }
  return out
}

/** @param {any} from @param {Row[]} rows @param {boolean} replace */
export const copyStyles = (from, rows, replace) =>
  editDocument(meta => {
    for (const { kind, key, name, st, same } of rows) {
      if (kind === 'text') {
        const own = /** @type {any} */ (cleanStyleRecord(st)),
          free = same && !replace ? name + ' (2)' : name
        delete own.word
        if (same && replace) meta.styles.wchars[same] = { ...own, name: meta.styles.wchars[same].name }
        else addTextStyle(meta, { ...own, name: free })
      } else if (kind === 'heading') {
        if (replace) adoptStyle(meta, from, key, name, key)
        else adoptStyle(meta, from, key, freeStyleName(meta, name))
      } else if (same && replace && styleAt(meta, same)) adoptStyle(meta, from, key, name, same)
      else adoptStyle(meta, from, key, freeStyleName(meta, name))
    }
  })

export function organizerDialog() {
  if (!docState.meta || docState.meta.leaflet) {
    services.toast('העתקת סגנונות זמינה בחיבור רגיל')
    return
  }
  const others = docState.tabs.filter(t => t !== docState.tab && !t.meta.leaflet)
  /** @type {{ name: string, meta: any }[]} */
  const sources = others.map(t => ({ name: t.meta.title, meta: t.meta }))
  let from = sources[0]?.meta || null,
    /** @type {Row[]} */
    rows = [],
    replace = true
  /** @type {Set<Row>} */
  const chosen = new Set()

  const list = el('div', { class: 'so-list', role: 'group', 'aria-label': 'הסגנונות שבחיבור האחר' }),
    count = el('span', { class: 'hint', role: 'status' }),
    all = el('button', { type: 'button', class: 'btn sm', onclick: () => mark(rows) }, 'סימון הכול'),
    none = el('button', { type: 'button', class: 'btn sm', onclick: () => mark([]) }, 'ניקוי הסימון')
  const mark = picked => {
    chosen.clear()
    for (const r of picked) chosen.add(r)
    draw()
  }
  const tell = () => (count.textContent = rows.length ? `סומנו ${chosen.size} מתוך ${rows.length}` : '')
  const line = r =>
    el(
      'label',
      { class: 'so-row', 'data-kind': r.kind, 'data-key': r.key },
      el('input', {
        type: 'checkbox',
        checked: chosen.has(r) || null,
        onchange: e => {
          if (e.target.checked) chosen.add(r)
          else chosen.delete(r)
          tell()
        }
      }),
      el('span', { class: 'so-name', style: { fontFamily: r.st.font ? cssFont(r.st.font) : null } }, r.name),
      el('span', { class: 'so-desc' }, r.desc),
      r.same ? el('span', { class: 'so-same' }, 'כבר קיים') : null
    )
  const draw = () => {
    list.replaceChildren(
      ...(rows.length
        ? rows.map(line)
        : [el('p', { class: 'hint' }, 'בחרו חיבור פתוח, או קובץ מהמחשב, כדי לראות את הסגנונות שבו.')])
    )
    all.disabled = none.disabled = !rows.length
    tell()
  }
  const load = meta => {
    from = meta
    rows = from ? copyRows(from) : []
    chosen.clear()
    draw()
  }
  const picker = el('select', { 'aria-label': 'מאיזה חיבור', onchange: () => load(sources[+picker.value]?.meta) })
  const fill = at => {
    picker.replaceChildren(
      ...sources.map(({ name }, i) => el('option', { value: i }, name)),
      ...(sources.length ? [] : [el('option', { value: '' }, 'אין חיבור פתוח אחר')])
    )
    if (sources.length) picker.value = String(at)
  }
  const file = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: async () => {
        const picked = await pickFileInput('.ktav,.docx')
        if (!picked) return
        try {
          const meta = await metaOfFile(picked)
          if (!meta) return
          sources.push({ name: picked.name, meta })
        } catch (error) {
          services.toast('לא ניתן לקרוא את הסגנונות מהקובץ: ' + error.message)
          return
        }
        fill(sources.length - 1)
        load(sources.at(-1)?.meta)
      }
    },
    'קובץ מהמחשב…'
  )
  fill(0)
  load(from)
  const clash = sel(
    [
      ['replace', 'הסגנון המועתק מחליף אותו'],
      ['keep', 'להשאיר, ולהוסיף בשם אחר']
    ],
    'replace',
    v => (replace = v === 'replace')
  )
  dialog({
    title: 'העתקת סגנונות מחיבור אחר',
    size: 'office-tools style-organizer',
    focus: sources.length ? picker : file,
    body: el(
      'div',
      { class: 'so-body' },
      el('div', { class: 'so-source' }, picker, file),
      list,
      el('div', { class: 'so-tools' }, all, none, count),
      el('div', { class: 'frm' }, ...row('סגנון בשם שכבר קיים כאן', clash))
    ),
    buttons: [
      {
        label: 'העתקה לחיבור הזה',
        cls: 'pri',
        click: () => {
          if (!chosen.size) return stop('יש לסמן לפחות סגנון אחד')
          const picked = rows.filter(r => chosen.has(r))
          copyStyles(from, picked, replace)
          services.toast(
            picked.length === 1
              ? `הסגנון "${picked[0].name}" הועתק (Ctrl+Z מבטל)`
              : `הועתקו ${picked.length} סגנונות (Ctrl+Z מבטל)`
          )
          return true
        }
      },
      { label: 'סגירה' }
    ]
  })
}
