// @ts-check
// הגלריה של דפי השער: תבניות עם שם הספר והמחבר, התאמה של המסגרת, העיטורים והצבע, והוספה כדף חדש או החלפת העיצוב של
// הדף שבו הסמן, בלי לגעת בטקסט שלו. לחיבור יש שער אחד: כשהוא כבר נמצא, מחליפים את העיצוב שלו ומוסיפים רק דפים אחרים
import { bookCover, bookNames, changeTitle, currentTitle, insertTitle } from '../../commands/titlepage.js'
import { docState } from '../../ctx/doc.js'
import { isCover } from '../../doc/cover.js'
import { pageAt } from '../../doc/sections.js'
import { TEMPLATE_GROUPS, allTemplates } from '../../doc/titletemplates.js'
import { titleText } from '../../doc/titletext.js'
import { titleRoom } from '../../layout/decor/title.js'
import { ornament } from '../../shared/ornaments/registry.js'
import { INK } from '../../shared/ornaments/svg.js'
import { cleanArt } from '../../shared/ornaments/titleart.js'
import { MM, el } from '../../util.js'
import { hint } from '../dialogs/actionForm.js'
import { row, sel } from '../dialogs/controls.js'
import { colorField } from '../dialogs/colorfield.js'
import { dialog } from '../dom.js'
import { textColors } from '../textcolors.js'
import { gallery } from '../gallery.js'
import { miniature, miniatureSize, miniatureStyle } from './miniature.js'
import { slotPicker } from './slots.js'

const PREVIEW = 172
const CARD = 118
const COLORS = [[INK, 'חום ספרים'], ...textColors]
const THICK = { thin: 0.7, normal: 1, thick: 1.4 }

export function titleGallery() {
  const inside = currentTitle(),
    cover = bookCover(),
    here = inside || cover, // הדף שאפשר לעצב
    names = bookNames(),
    // שורות של דף קיים שאין בהן קבוצות לא נפרשות לגובה: כל שורה הייתה מתרחקת מחברתה
    grouped = !!here?.node.children.some(p => p.attrs.keepNext)
  let mode = inside ? 'change' : 'new',
    /** @type {string | null} */
    color = null,
    /** @type {import('../../doc/titletemplates.js').TitleTemplate | null} */
    chosen = null,
    /** @type {{ look: string, art: any }} */
    draft = here ? { look: here.node.attrs.look, art: cleanArt(here.node.attrs.art) } : { look: 'plain', art: null }

  /** הדף של המקטע שהשער יעמוד בו: שער של ספר – לפני כל המקטעים, ודף אחר – במקום שיוצע לו או שנבחר
   * @param {string} look @param {string} [group] */
  const pageFor = (look, group) => {
    const { doc, selection } = docState.view.state,
      first = placed ? where.value === 'start' : group === 'half' && !cover
    return pageAt(
      docState.meta,
      doc,
      mode === 'change' && here ? here.pos : isCover(look) || first ? -1 : selection.from
    )
  }
  /** @param {import('../../doc/titletemplates.js').TitleTemplate} tpl */
  const roomFor = ({ look, group }) => {
    const { w, h } = titleRoom(pageFor(look, group))
    return { w: w / MM, h: h / MM }
  }

  const designOf = tpl => {
    const art = tpl.art && { ...tpl.art, ...(color ? { color } : {}) }
    if (art && mode === 'change' && !grouped) delete art.place
    // שער נשאר שער, והקדשה הקדשה, גם בעיצוב של סוג אחר
    const own = mode === 'change' && here?.node.attrs.look
    return { look: own && isCover(own) !== isCover(tpl.look) ? own : tpl.look, art: cleanArt(art) }
  }
  const textOf = (tpl, design) =>
    mode === 'change' && here
      ? { lines: [...here.node.children], pick: 0 }
      : titleText({ ...tpl, ...design }, names, roomFor(tpl))
  const templates = () => {
    const all = allTemplates()
    if (mode === 'new') return cover ? all.filter(t => !isCover(t.look)) : all
    // בדף קיים מה שמבדיל בין התבניות הוא רק העיצוב
    const seen = new Set()
    return all.filter(t => {
      const design = designOf(t),
        { frame, head, tail } = design.art || {},
        key = frame || head || tail ? JSON.stringify(design.art) : design.look
      return t.id !== 'blank' && !seen.has(key) && seen.add(key)
    })
  }

  /** תבנית שהעיצוב שלה הוא של הדף, גם כשהצבע שונה @param {import('../../doc/titletemplates.js').TitleTemplate} tpl */
  const looksLike = tpl => {
    const design = designOf(tpl),
      same = /** @type {const} */ (['frame', 'head', 'tail']).every(k => design.art?.[k] === draft.art?.[k])
    return same && (!!draft.art || design.look === draft.look)
  }

  const preview = el('div', { class: 'tg-preview' }),
    warn = el('p', { class: 'tg-warn', role: 'status' }),
    place = sel(
      [
        ['', 'באמצע הגובה'],
        ['top', 'בראש העמוד'],
        ['spread', 'פרוש לכל הגובה']
      ],
      '',
      v => change({ place: v || null })
    ),
    thick = sel(
      [
        ['thin', 'דקה'],
        ['normal', 'רגילה'],
        ['thick', 'עבה']
      ],
      'normal',
      v => change({ size: THICK[v] === 1 ? null : (ornament(draft.art?.frame)?.size || 0) * THICK[v] })
    ),
    where = sel(
      [
        ['start', 'בתחילת החיבור'],
        ['cursor', inside ? 'אחרי הדף הזה' : 'במקום הסמן']
      ],
      'cursor',
      () => {
        placed = true
        // במקטע אחר הדף יכול להיות בגודל אחר
        cards.refresh()
        draw()
      }
    ),
    whereRow = el('div', { class: 'frm' }, ...row('היכן להוסיף', where))
  let placed = false // המשתמש בחר את המקום בעצמו

  const slots = slotPicker((slot, id) => change({ [slot]: id, ...(slot === 'frame' ? { size: null } : {}) })),
    colors = el('div', { class: 'tg-colors' }),
    cards = gallery({
      ...{ shelves: [], look: 'titles', label: 'עיצובים', lazy: true, space: miniatureSize(CARD, pageFor('plain')) },
      onPick: id => {
        chosen = templates().find(t => t.id === id) || null
        if (!chosen) return
        draft = designOf(chosen)
        setPlace()
        showColor()
        draw()
      },
      onAccept: () => {
        use()
        win.close(null)
      }
    }),
    /** @param {import('../../doc/titletemplates.js').TitleTemplate[]} all @returns {import('../gallery.js').Shelf[]} */
    shelvesOf = all =>
      TEMPLATE_GROUPS.map(([id, name]) => ({
        ...{ id, name },
        cards: all
          .filter(t => t.group === id)
          .map(t => ({
            ...{ id: t.id, name: t.name },
            draw: () => {
              const design = designOf(t)
              return miniature({ ...design, lines: textOf(t, design).lines }, CARD, pageFor(t.look, t.group)).el
            }
          }))
      }))
  /** @type {any} */
  let repaint = 0
  const showColor = () =>
    colors.replaceChildren(
      colorField(
        draft.art?.color || INK,
        c => {
          color = c
          if (draft.art) draft.art = cleanArt({ ...draft.art, color, light: null })
          draw()
          clearTimeout(repaint)
          repaint = setTimeout(cards.refresh, 200) // גרירה בבורר הצבעים
        },
        COLORS
      )
    )

  /** השער עומד תמיד בראש החיבור; דף אחר – במקום שנבחר */
  function setPlace() {
    where.disabled = !!chosen && isCover(chosen.look)
    if (where.disabled) where.value = 'start'
    else if (!placed) where.value = chosen?.group === 'half' && !cover ? 'start' : 'cursor'
  }
  /** משנה פרט אחד בעיצוב; null מסיר אותו @param {any} patch */
  function change(patch) {
    draft.art = cleanArt({ ...(draft.art || (color ? { color } : {})), ...patch })
    draw()
  }
  function draw() {
    const { lines } = textOf(chosen || templates()[0], draft),
      shown = miniature({ ...draft, lines }, PREVIEW, pageFor(draft.look, chosen?.group)),
      { art } = draft,
      size = art?.size && art.size / (ornament(art.frame)?.size || art.size)
    preview.replaceChildren(shown.el)
    slots.show(art)
    place.value = art?.place || ''
    thick.value = !size || Math.abs(size - 1) < 0.15 ? 'normal' : size < 1 ? 'thin' : 'thick'
    thick.disabled = !art?.frame || ornament(art.frame)?.kind === 'gate'
    warn.textContent =
      shown.el.isConnected && !shown.fits() ? 'הטקסט גדול מהמקום בעיצוב הזה. אפשר להקטין אותו אחר כך בדף.' : ''
  }
  function use() {
    if (mode === 'change') return changeTitle(draft, here)
    const { lines, pick } = textOf(chosen, draft)
    return insertTitle({ ...draft, lines, pick, at: where.value === 'start' ? front() : undefined })
  }
  /** @param {string} next */
  function setMode(next) {
    mode = next
    for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    whereRow.hidden = mode === 'change'
    note.hidden = mode !== 'change'
    const ok = win?.box.querySelector('.dlg-foot .pri')
    if (ok) ok.textContent = mode === 'change' ? 'החלפת העיצוב' : 'הוספת הדף'
    const all = templates()
    cards.fill(shelvesOf(all))
    chosen = mode === 'new' ? all[0] : null
    draft = mode === 'new' ? designOf(all[0]) : { look: here?.node.attrs.look, art: cleanArt(here?.node.attrs.art) }
    cards.mark((mode === 'new' ? chosen : all.find(looksLike))?.id || null)
    setPlace()
    showColor()
    draw()
  }
  const modes = [
    ['change', here && isCover(here.node.attrs.look) ? 'עיצוב השער' : 'עיצוב הדף הזה'],
    ['new', cover ? 'הוספת דף אחר' : 'דף חדש']
  ].map(([key, name]) =>
    el('button', { type: 'button', class: 'tg-mode', 'data-mode': key, onclick: () => setMode(key) }, name)
  )

  const win = dialog({
    title: 'דפי שער ודפים מיוחדים',
    size: 'tg-dlg',
    body: el(
      'div',
      { class: 'tg' },
      miniatureStyle(),
      el(
        'div',
        { class: 'tg-side' },
        here ? el('div', { class: 'tg-modes', role: 'group', 'aria-label': 'מה לעצב' }, ...modes) : null,
        cards.filters
      ),
      cards.el,
      el(
        'div',
        { class: 'tg-options' },
        preview,
        warn,
        slots.el,
        colors,
        el('div', { class: 'frm' }, ...row('הטקסט', place), ...row('עובי המסגרת', thick)),
        whereRow
      )
    ),
    buttons: [{ label: 'הוספת הדף', cls: 'pri', click: () => void use() }, { label: 'ביטול' }],
    onClose: () => {
      clearTimeout(repaint)
      cards.close()
    },
    // בלי עיצוב מתאים בגלריה אף כרטיס לא מודגש: המיקוד על הכפתור של מה שמעצבים
    focus: () =>
      mode === 'change' && !cards.list.querySelector('[aria-checked="true"]')
        ? modes[0]
        : cards.list.querySelector('[tabindex="0"]')
  })
  const note = hint('הטקסט של הדף לא משתנה.')
  if (here) win.box.querySelector('.dlg-foot')?.append(note)
  setMode(mode)
  requestAnimationFrame(cards.reveal)
}
/** תחילת החיבור: אחרי השער, אם הוא עומד שם */
function front() {
  const first = docState.view.state.doc.firstChild
  return first?.type.name === 'title_page' && isCover(first.attrs.look) ? first.nodeSize : 0
}
