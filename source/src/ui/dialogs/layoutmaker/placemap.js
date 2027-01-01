// "מי עומד איפה" בלחיצה: בוחרים סוג הערה, ולוחצים על המקום שלו בציור הדף. אפשר גם ללחוץ בציור על הערה ואז על מקום אחר.
// מקום פנוי מצויר במסגרת מקווקוות (doc/notegroups.js, ui/dialogs/layoutsketch.js)
import { el } from '../../../util.js'
import { placeAt } from '../../../doc/notegroups.js'
import { named } from '../../shell/pageshapes.js'
import { pageParts } from '../layoutsketch.js'

const SIDES = { inner: 0, right: 0, outer: 1, left: 1 }
// העמוד המצויר הוא האי־זוגי: הצד הפנימי שלו מימין
const FREE = { inner: 'צד ימין', outer: 'צד שמאל', bottom: 'למטה' }
const MARGIN = { inner: 'שול ימני', outer: 'שול שמאלי' }
const PLACE = { ...FREE, right: 'צד ימין', left: 'צד שמאל', margin: 'בשוליים', end: 'סוף החיבור', hidden: 'לא מודפס' }
const free = (position, extra = {}) => ({ id: '+' + position, position, systems: ['+'], free: true, ...extra })

/** הפריסה כמו שהיא מוצגת במפה: רק המדורים ששואלים עליהם, ומקום פנוי בכל אזור שאפשר לעמוד בו */
function withFree(L, sections) {
  const sides = [0, 1].map(k => sections.some(s => SIDES[s.position] === k))
  return {
    ...L,
    sections: [
      ...sections,
      ...(sides[0] ? [] : [free('inner')]),
      ...(sides[1] ? [] : [free('outer')]),
      free('bottom', { columns: 3 })
    ]
  }
}

/** @param {any} ctx @param {any[]} sections המדורים ששואלים עליהם */
export function placeMap(ctx, sections) {
  const L = ctx.meta.layout,
    picked = sections.find(s => s.id === ctx.picked) || null
  // בסדר של סוגי ההערות, כדי שהכפתורים לא יזוזו כשהמקום משתנה
  const rank = s => ctx.meta.systems.findIndex(x => x.id === s.systems[0]),
    kinds = [...sections].sort((a, b) => rank(a) - rank(b))
  const pick = id => {
    ctx.picked = id === ctx.picked ? null : id
    ctx.redraw()
  }
  // לחיצה על מקום: המפרש שנבחר עובר לשם. בלי בחירה – המפרש שעומד שם נבחר
  const put = slot => {
    if (!picked) return slot.section && pick(slot.section.id)
    if (slot.section === picked) return pick(picked.id)
    placeAt(L, slot, picked)
    ctx.picked = null
    ctx.changed()
    ctx.redraw()
  }
  const cell = (slot, text, cls) => {
    const s = slot.section,
      name = s ? ctx.nameOf(s) : text
    const b = el(
      'button',
      {
        type: 'button',
        class: cls + (s ? '' : ' pm-free') + (s && s === picked ? ' on' : ''),
        'data-place': slot.margin ? 'margin-' + slot.margin : slot.position,
        disabled: !s && !picked,
        title: picked
          ? s === picked
            ? 'ביטול הבחירה'
            : ctx.nameOf(picked) + ' – לכאן' + (s ? ', במקום ' + name : '')
          : s
            ? 'בחירת ' + name
            : text,
        onclick: () => put(slot)
      },
      el('strong', {}, name)
    )
    const color = s && ctx.colorOf(s)
    if (color) b.style.setProperty('--nc', color)
    return b
  }

  const chips = el(
    'div',
    { class: 'pm-kinds', role: 'group', 'aria-label': 'סוגי ההערות' },
    ...kinds.map(s => {
      const dot = el('i', { class: 'lw-dot' })
      dot.style.background = ctx.colorOf(s) || 'transparent'
      return el(
        'button',
        {
          type: 'button',
          class: 'btn sm pm-kind' + (s === picked ? ' on' : ''),
          'aria-pressed': String(s === picked),
          'data-section': s.id,
          onclick: () => pick(s.id)
        },
        dot,
        el('b', {}, ctx.nameOf(s)),
        el('small', {}, PLACE[s.position])
      )
    })
  )

  const page = el('div', { class: 'pm-page' })
  for (const part of pageParts(withFree(L, sections), true)) {
    if (!part.s) {
      page.append(named(el('span', { class: 'psh-named' }, el('strong', {}, 'הטקסט')), part, 100))
      continue
    }
    const { s } = part,
      slot = { position: s.position, section: s.free ? null : s }
    page.append(named(cell(slot, FREE[s.position], 'psh-named'), { role: 'note', ...part, cols: 1 }, 100))
  }
  const margin = side =>
    el(
      'div',
      { class: 'pm-margin' },
      ...sections
        .filter(s => s.position === 'margin' && (s.marginSide === 'inner') === (side === 'inner'))
        .map(s => cell({ position: 'margin', margin: side, section: s }, '', 'pm-box')),
      cell({ position: 'margin', margin: side, section: null }, MARGIN[side], 'pm-box')
    )
  const below = position =>
    el(
      'div',
      { class: 'pm-below' },
      el('span', { class: 'lw-lbl' }, PLACE[position]),
      ...sections.filter(s => s.position === position).map(s => cell({ position, section: s }, '', 'pm-box')),
      cell({ position, section: null }, 'להעביר לכאן', 'pm-box')
    )
  return el(
    'div',
    { class: 'pm' + (picked ? ' pm-picking' : '') },
    chips,
    el(
      'p',
      { class: 'hint', 'aria-live': 'polite' },
      picked
        ? 'לחצו בדף על המקום של ' + ctx.nameOf(picked) + '. במקום תפוס השניים מתחלפים.'
        : 'בוחרים סוג הערה, ולוחצים על המקום שלו בדף.'
    ),
    el('div', { class: 'pm-sheet' }, margin('inner'), page, margin('outer')),
    el('p', { class: 'hint' }, 'זה העמוד האי־זוגי. בעמוד הזוגי ימין ושמאל מתהפכים.'),
    below('end'),
    below('hidden')
  )
}
