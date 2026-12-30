// חלונות קטנים לעיצוב הממשק – שם וסמל, העברה לקבוצה אחרת, בחירת פקודה עם חיפוש
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { dialog } from '../dom.js'
import { commands } from '../../commands.js'
import { cmdIcon, fluentIcon, FLUENT_NAMES } from '../icons.js'
import { ICONS } from '../iconset.js'
import {
  custom,
  effectiveTabs,
  groupTokens,
  iconHtml,
  labelOf,
  menuObject,
  moveTo,
  saveCustom,
  touchGroup,
  touchMenu,
  keyOf
} from '../shell/ribbon/custom.js'

const GLYPHS = [
  'א',
  'ב',
  'ד״ה',
  '§',
  '¶',
  '★',
  '✎',
  '✓',
  '✿',
  '❦',
  '⚓',
  '⌘',
  '⊕',
  '◆',
  '●',
  '▲',
  '▦',
  '▥',
  '♦',
  '☰',
  '⇄',
  '↺',
  '→',
  '←',
  '📖',
  '📌',
  '📎',
  '🔍',
  '💡',
  '📝'
]

// בורר סמל: אוסף הסמלים של התוכנה, סימנים נפוצים, ושדה לסימן או אות משלך. value: 'svg:<שם>' או טקסט
// הסמלים שצוירו לפקודות (סמלי פסקה, אותיות מעוצבות כמו ב מודגשת, ד״ה) – כל סמל פעם אחת
function commandIcons() {
  const seen = new Set(),
    out = []
  for (const c of commands.values()) {
    const ic = c.icon
    if (typeof ic !== 'string' || seen.has(ic)) continue
    if (!(ic.startsWith('<') || /[א-ת]/.test(ic))) continue
    // תוויות טקסט ארוכות ("מ ר ו ו ח", "רש״י(ביאור)") אינן סמל – לא נכנסות לתא
    if (!ic.startsWith('<svg') && [...ic.replace(/<[^>]*>/g, '')].length > 3) continue
    seen.add(ic)
    out.push([c.id, c.name])
  }
  return out
}

export function iconPicker(value, onChange) {
  const box = el('div', { class: 'uc-icons' })
  const own = el('input', {
    type: 'text',
    class: 'uc-own',
    maxlength: 4,
    placeholder: 'סימן משלך',
    value: value && !value.startsWith('svg:') ? value : '',
    oninput: e => {
      set(e.target.value.trim())
    }
  })
  const set = v => {
    value = v
    onChange(v)
    for (const b of box.querySelectorAll('.uc-ic')) b.classList.toggle('on', b.dataset.v === v)
  }
  const btn = (v, html) =>
    el('button', {
      type: 'button',
      class: 'uc-ic' + (v === value ? ' on' : ''),
      'data-v': v,
      title: v.startsWith('svg:') ? v.slice(4) : v,
      html,
      onclick: () => {
        own.value = ''
        set(v)
      }
    })
  const sec = t => el('div', { class: 'uc-sec' }, t)
  box.append(
    btn('', '<small>רגיל</small>'),
    sec('הסמלים של הפקודות'),
    ...commandIcons().map(([id, name]) => {
      const b = btn('cmd:' + id, iconHtml('cmd:' + id))
      b.title = name
      return b
    }),
    sec('אייקוני אופיס'),
    ...FLUENT_NAMES().map(n => btn('fl:' + n, fluentIcon(n))),
    sec('אייקונים בקווים'),
    ...Object.keys(ICONS).map(n => btn('svg:' + n, iconHtml('svg:' + n))),
    sec('סימנים'),
    ...GLYPHS.map(g => btn(g, iconHtml(g)))
  )
  return el('div', {}, box, el('div', { class: 'uc-ownrow' }, el('span', {}, 'או סימן/אות משלך: '), own))
}

// שינוי שם וסמל לכפתור פקודה (בכל מקום שהוא מופיע), ואם הוא בקבוצה – גם הגודל שלו
export function editCommandDlg(id, gid = null) {
  const c = commands.get(id)
  if (!c) return
  const lab = { ...labelOf(id) }
  const name = el('input', { type: 'text', class: 'uc-name', value: lab.name || '', placeholder: c.short || c.name })
  let size = null,
    tokIdx = -1
  if (gid) {
    const toks = groupTokens(gid)
    tokIdx = toks.findIndex(t => keyOf(t) === id)
    size = tokIdx >= 0 ? toks[tokIdx].split(':')[1] || '' : null
  }
  const sizeSel =
    size == null
      ? null
      : el(
          'select',
          {},
          ...[
            ['big', 'גדול'],
            ['lbl', 'קטן עם שם'],
            ['', 'סמל בלבד']
          ].map(([v, t]) => el('option', { value: v, selected: v === size ? true : null }, t))
        )
  dialog({
    title: 'שם וסמל – ' + c.name,
    size: 'medium',
    body: el(
      'div',
      { class: 'uc-dlg' },
      el('label', { class: 'uc-row' }, el('span', {}, 'שם בכפתור'), name),
      sizeSel ? el('label', { class: 'uc-row' }, el('span', {}, 'גודל'), sizeSel) : null,
      el('div', { class: 'uc-row' }, el('span', {}, 'סמל')),
      iconPicker(lab.icon || '', v => {
        lab.icon = v
      })
    ),
    buttons: [
      {
        label: 'שמירה',
        cls: 'pri',
        click: () => {
          const L = custom().labels,
            n = name.value.trim()
          if (n || lab.icon) L[id] = { ...(n ? { name: n } : {}), ...(lab.icon ? { icon: lab.icon } : {}) }
          else delete L[id]
          if (sizeSel && sizeSel.value !== size) {
            const g = touchGroup(gid),
              i = g.items.findIndex(t => keyOf(t) === id)
            if (i >= 0) g.items[i] = id + (sizeSel.value ? ':' + sizeSel.value : '')
          }
          saveCustom()
        }
      },
      {
        label: 'חזרה לברירת המחדל',
        click: () => {
          delete custom().labels[id]
          saveCustom()
        }
      },
      { label: 'ביטול' }
    ]
  })
}

// שם, סמל וגודל לתפריט נפתח
export function editMenuDlg(mid) {
  const m = menuObject(mid),
    cm = custom().menus[mid] || {}
  let icon = cm.icon ?? ''
  const name = el('input', { type: 'text', class: 'uc-name', value: m.menu })
  const big = el(
    'select',
    {},
    el('option', { value: '1', selected: m.big ? true : null }, 'גדול'),
    el('option', { value: '', selected: m.big ? null : true }, 'קטן עם שם')
  )
  dialog({
    title: 'תפריט נפתח – ' + m.menu,
    size: 'medium',
    body: el(
      'div',
      { class: 'uc-dlg' },
      el('label', { class: 'uc-row' }, el('span', {}, 'שם התפריט'), name),
      el('label', { class: 'uc-row' }, el('span', {}, 'גודל'), big),
      el('div', { class: 'uc-row' }, el('span', {}, 'סמל')),
      iconPicker(icon, v => {
        icon = v
      })
    ),
    buttons: [
      {
        label: 'שמירה',
        cls: 'pri',
        click: () => {
          const t = touchMenu(mid)
          t.name = name.value.trim() || m.menu
          t.big = !!big.value
          if (icon) t.icon = icon
          else delete t.icon
          saveCustom()
        }
      },
      { label: 'ביטול' }
    ]
  })
}

// כל היעדים האפשריים: קבוצות (לפי לשונית) ותפריטים שבתוכן
export function destinations() {
  const out = []
  for (const t of effectiveTabs())
    for (const g of t.groups) {
      out.push({ kind: 'group', id: g.id, label: t.name + ' › ' + g.name })
      for (const tok of groupTokens(g.id))
        if (tok.startsWith('m:'))
          out.push({
            kind: 'menu',
            id: tok.slice(2),
            label: t.name + ' › ' + g.name + ' › ' + menuObject(tok.slice(2)).menu + ' ▾'
          })
    }
  return out
}

// העברת כפתור (או תפריט) לקבוצה או לתפריט אחר
export function moveDlg(key, title) {
  const list = el('div', { class: 'uc-list' })
  const q = el('input', {
    type: 'search',
    class: 'uc-search',
    placeholder: 'חיפוש קבוצה או תפריט…',
    oninput: () => draw()
  })
  const isMenu = key.startsWith('m:')
  const draw = () => {
    const s = q.value.trim()
    list.replaceChildren(
      ...destinations()
        .filter(d => !(isMenu && d.kind === 'menu') && (!s || d.label.includes(s)))
        .map(d =>
          el(
            'button',
            {
              type: 'button',
              class: 'uc-item',
              onclick: () => {
                moveTo(key, d.kind, d.id)
                saveCustom()
                dlg.close(true)
              }
            },
            d.label
          )
        )
    )
  }
  const dlg = dialog({
    title: 'העברה – ' + title,
    size: 'medium',
    focus: q,
    body: el('div', {}, q, list),
    buttons: [{ label: 'ביטול' }]
  })
  draw()
}

// בחירת פקודה מכל הפקודות שבתוכנה
export function pickCommand(title, onPick) {
  const list = el('div', { class: 'uc-list' })
  const q = el('input', { type: 'search', class: 'uc-search', placeholder: 'חיפוש פקודה…', oninput: () => draw() })
  const all = [...commands.values()]
    .filter(c => c.name)
    .sort((a, b) => (a.group || '').localeCompare(b.group || '', 'he') || a.name.localeCompare(b.name, 'he'))
  const draw = () => {
    const s = q.value.trim()
    list.replaceChildren(
      ...all
        .filter(c => !s || c.name.includes(s) || (c.group || '').includes(s))
        .slice(0, 300)
        .map(c =>
          el(
            'button',
            {
              type: 'button',
              class: 'uc-item',
              'data-cmd': c.id,
              onclick: () => {
                onPick(c.id)
                dlg.close(true)
              }
            },
            el('span', { class: 'uc-item-ic', html: cmdIcon(c) }),
            c.name,
            el('small', {}, '  ' + (c.group || ''))
          )
        )
    )
  }
  const dlg = dialog({ title, size: 'medium', focus: q, body: el('div', {}, q, list), buttons: [{ label: 'ביטול' }] })
  draw()
  return dlg
}
export const cmdName = id => labelOf(id).name || commands.get(id)?.name || id
export const appPrefs = () => userPrefs.prefs
