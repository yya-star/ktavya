// @ts-check
// רשימת הכותרות בלשונית "מבנה": מעבר, חיפוש, קיפול וסינון לפי רמה, גרירת פרק שלם ותפריט בלחיצה ימנית – כמו בחלונית הניווט של Word
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { headingAt, headingTree, MAX_LEVEL } from '../../../doc/headingtree.js'
import {
  addHeading,
  deleteSection,
  moveSection,
  selectSection,
  shiftSection,
  stepSection
} from '../../../commands/headingtree.js'
import { finalText } from '../../../editor/track/resolve.js'
import { el, stripNikud } from '../../../util.js'
import { menu } from '../../dom.js'
import { revealPos } from '../../view/reveal.js'

/** @typedef {import('../../../doc/headingtree.js').Heading} Heading */

/** @param {HTMLElement} body הרשימה @param {() => boolean} shown הלשונית מוצגת עכשיו */
export function headingList(body, shown) {
  const search = el('input', {
    type: 'search',
    class: 'ol-search',
    placeholder: 'איתור כותרת…',
    'aria-label': 'איתור כותרת במבנה החיבור'
  })
  const more = el(
    'button',
    {
      type: 'button',
      class: 'btn sm ol-levels',
      title: 'עד איזו רמה להציג, הרחבה וקיפול',
      'aria-haspopup': 'menu',
      onclick: () => menu(more, levelItems())
    },
    'רמות ▾'
  )
  /** @returns {HTMLElement[]} */
  const allItems = () => Array.from(body.querySelectorAll('.ol-item'))
  /** @param {number} pos */
  const itemAt = pos => allItems().find(item => item.dataset.pos === String(pos)) || null
  /** מה מקופל בכל חיבור – לא נשמר @type {WeakMap<object, Set<string>>} */
  const foldedIn = new WeakMap()
  const folded = () => {
    const own = foldedIn.get(docState.tab) || new Set()
    foldedIn.set(docState.tab, own)
    return own
  }
  let doc = null,
    current = null
  /** @type {Heading[]} */
  let tree = []

  /** מציג עד רמה n: כותרת מתקפלת כשכל מה שישר מתחתיה עמוק יותר @param {number} n */
  function showLevels(n) {
    const own = folded()
    own.clear()
    tree.forEach((h, i) => {
      if (h.kids && tree[i + 1].level > n) own.add(h.id)
    })
    draw()
  }
  function toggle(h, fold = !folded().has(h.id)) {
    if (fold) folded().add(h.id)
    else folded().delete(h.id)
    draw()
    itemAt(h.pos)?.focus()
  }
  const levelItems = () => [
    { label: 'הרחבת הכול', run: () => showLevels(MAX_LEVEL) },
    { label: 'קיפול הכול', run: () => showLevels(1) },
    '-',
    ...[2, 3].map(n => ({ label: 'הצגה עד רמה ' + n, run: () => showLevels(n) }))
  ]
  const rowMenu = h => [
    { label: 'כותרת חדשה לפני', run: () => addHeading(h.id, false) },
    { label: 'כותרת חדשה אחרי', run: () => addHeading(h.id, true) },
    '-',
    { label: 'העלאת רמה', disabled: h.level === 1, run: () => shiftSection(h.id, -1) },
    { label: 'הורדת רמה', disabled: h.level === MAX_LEVEL, run: () => shiftSection(h.id, 1) },
    { label: 'העברה למעלה', run: () => stepSection(h.id, -1) },
    { label: 'העברה למטה', run: () => stepSection(h.id, 1) },
    '-',
    { label: 'בחירת הכותרת והתוכן', run: () => selectSection(h.id) },
    { label: 'מחיקת הכותרת והתוכן', run: () => deleteSection(h.id) },
    '-',
    ...levelItems()
  ]

  /** @param {Heading} h @param {string} label @param {boolean} nested מוצג כעץ, עם חץ קיפול */
  function row(h, label, nested) {
    const open = !folded().has(h.id),
      item = el(
        'button',
        {
          type: 'button',
          class: 'ol-item l' + h.level,
          'data-pos': h.pos,
          draggable: 'true',
          'aria-expanded': nested && h.kids ? String(open) : null,
          onclick: () => go(h.pos),
          oncontextmenu: e => {
            e.preventDefault()
            menu({ x: e.clientX, y: e.clientY }, rowMenu(h))
          },
          onkeydown: e => rowKey(e, h)
        },
        label
      )
    const fold =
      nested && h.kids
        ? el(
            'button',
            {
              type: 'button',
              class: 'ol-fold l' + h.level,
              tabindex: '-1',
              title: open ? 'קיפול הכותרות שמתחת' : 'הצגת הכותרות שמתחת',
              'aria-label': open ? 'קיפול' : 'הרחבה',
              onclick: () => toggle(h)
            },
            open ? '▾' : '◂'
          )
        : null
    return el('div', { class: 'ol-row' }, fold, item)
  }

  function rowKey(e, h) {
    const items = allItems(),
      at = items.indexOf(e.currentTarget)
    if (e.altKey && e.shiftKey) {
      if (e.key === 'ArrowRight') shiftSection(h.id, -1)
      else if (e.key === 'ArrowLeft') shiftSection(h.id, 1)
      else if (e.key === 'ArrowUp') stepSection(h.id, -1)
      else if (e.key === 'ArrowDown') stepSection(h.id, 1)
      else return
      draw()
      itemAt(tree.find(x => x.id === h.id)?.pos ?? -1)?.focus()
    } else if (e.altKey || e.ctrlKey || e.metaKey) return
    else if (e.key === 'ArrowDown') items[at + 1]?.focus()
    else if (e.key === 'ArrowUp') (items[at - 1] || search).focus()
    else if (e.key === 'ArrowLeft' && h.kids) toggle(h, false)
    else if (e.key === 'ArrowRight' && h.kids) toggle(h, true)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  function draw() {
    const now = docState.view.state.doc
    if (now !== doc) {
      tree = headingTree(now)
      doc = now
    }
    const words = stripNikud(search.value).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean),
      own = folded(),
      rows = document.createDocumentFragment()
    let hiddenTo = 0
    for (const h of tree) {
      const pre = docState.labelsHeads?.get(h.id) || '',
        label = (pre ? pre + ' ' : '') + (finalText(h.node) || '(כותרת ריקה)')
      if (words.length) {
        const text = stripNikud(label).toLocaleLowerCase()
        if (words.every(word => text.includes(word))) rows.append(row(h, label, false))
        continue
      }
      if (h.pos < hiddenTo) continue
      rows.append(row(h, label, true))
      if (h.kids && own.has(h.id)) hiddenTo = h.to
    }
    if (!rows.childElementCount)
      rows.append(
        el(
          'div',
          { class: 'ol-empty', role: 'status' },
          tree.length ? 'אין כותרת מתאימה' : 'אין עדיין כותרות. Alt+1 עד Alt+4 יוצרים כותרות.'
        )
      )
    more.hidden = !tree.some(h => h.kids)
    body.replaceChildren(rows)
    current = null
    highlight()
  }

  /** הכותרת שהסמן בפרק שלה; כשהיא מקופלת – הכותרת המוצגת שמעליה */
  function highlight() {
    if (!shown()) return
    let h = headingAt(tree, docState.view.state.selection.from)
    while (h && !itemAt(h.pos)) {
      const inner = h
      h = tree.filter(x => x.pos < inner.pos && x.to >= inner.to).at(-1) || null
    }
    const pos = h?.pos ?? -1
    if (current === pos) return
    const old = body.querySelector('.cur')
    old?.classList.remove('cur')
    old?.removeAttribute('aria-current')
    const item = itemAt(pos)
    item?.classList.add('cur')
    item?.setAttribute('aria-current', 'location')
    current = pos
  }

  function go(pos) {
    if (!['write', 'split'].includes(userPrefs.prefs.view)) services.ui.setView('write')
    revealPos(pos + 1)
  }

  search.oninput = draw
  search.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      const [item] = allItems()
      if (item) {
        e.preventDefault()
        e.key === 'Enter' ? item.click() : item.focus()
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      search.value = ''
      draw()
      docState.view.focus()
    }
  }
  installDrag(body, () => tree, moveSection)

  return {
    tools: [search, more],
    draw,
    highlight,
    clearSearch: () => (search.value = '')
  }
}

/** גרירת כותרת: הפרק נכנס במקום שבו הקו. אחרי כותרת מקופלת – אחרי כל התוכן שלה
 * @param {HTMLElement} body @param {() => Heading[]} tree @param {(id: string, to: number) => any} move */
function installDrag(body, tree, move) {
  const line = el('div', { class: 'ol-drop', hidden: true })
  /** @type {Heading | undefined} */
  let dragged
  /** @type {number | null} */
  let target = null
  const stop = () => {
    dragged = undefined
    target = null
    line.hidden = true
    body.querySelector('.dragging')?.classList.remove('dragging')
  }
  const headingOf = item => tree().find(h => h.pos === Number(item?.getAttribute('data-pos')))
  body.addEventListener('dragstart', e => {
    const item = e.target instanceof Element ? e.target.closest('.ol-item') : null
    dragged = item ? headingOf(item) : undefined
    if (!dragged || !e.dataTransfer) return
    item?.classList.add('dragging')
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/x-ky-heading', dragged.id)
  })
  body.addEventListener('dragover', e => {
    if (!dragged) return
    e.preventDefault()
    e.stopPropagation()
    const items = [...body.querySelectorAll('.ol-item')],
      below = items.find(item => {
        const r = item.getBoundingClientRect()
        return e.clientY < (r.top + r.bottom) / 2
      })
    target = below ? (headingOf(below)?.pos ?? null) : docState.view.state.doc.content.size
    const last = items.at(-1)
    line.hidden = target == null || (target >= dragged.pos && target <= dragged.to)
    if (line.parentNode !== body) body.append(line)
    line.style.top =
      (below instanceof HTMLElement
        ? below.offsetTop
        : last instanceof HTMLElement
          ? last.offsetTop + last.offsetHeight
          : 0) + 'px'
  })
  body.addEventListener('drop', e => {
    if (!dragged) return
    e.preventDefault()
    e.stopPropagation()
    const { id } = dragged,
      to = target
    stop()
    if (to != null) move(id, to)
  })
  body.addEventListener('dragend', stop)
}
