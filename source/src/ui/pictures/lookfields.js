// @ts-check
// חלון התמונה, "מסגרת וצל" ו"צבע": סגנונות מוכנים, קו, פינות, צל; בהירות, ניגודיות, גוון ושקיפות.
import { DOMSerializer } from 'prosemirror-model'
import { el } from '../../util.js'
import { ImageFigure } from '../../editor/figure.js'
import { PICTURE_DEFAULTS } from '../../editor/picturefx.js'
import { PICTURE_STYLES, PICTURE_TONES, PLAIN_TONE, styleOf } from '../../editor/picturestyles.js'
import { row, sel } from '../dialogs/controls.js'
import { field } from './sizefields.js'

const keep = e => e.preventDefault()

/** תמונה קטנה במראה נתון, לכרטיס בגלריה @param {any} a @param {any} look */
export function lookThumb(a, look) {
  const small = {
    ...a,
    ...look,
    width: 78,
    align: 'center',
    wrap: 'none',
    anchor: 'para',
    caption: '',
    lineW: Math.min(4, look.lineW ?? a.lineW ?? 1),
    rot: 0,
    stretch: 1
  }
  const [tag, ...parts] = ImageFigure.spec(small)
  const dom = DOMSerializer.renderSpec(document, [String(tag), ...parts]).dom
  return el('span', { class: 'pic-thumb ky-doc', 'aria-hidden': 'true' }, dom)
}

/** כרטיסים לבחירת מראה. choices: [מזהה, שם, מאפיינים] @param {any} a @param {any[]} choices @param {(look: any, id: string) => void} pick */
export const lookCards = (a, choices, pick) =>
  el(
    'div',
    { class: 'pic-cards' },
    ...choices.map(([id, name, look]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'pic-card',
          'data-look': id,
          'aria-pressed': 'false',
          onmousedown: keep,
          onclick: () => pick(look, id)
        },
        lookThumb(a, look),
        el('span', {}, name)
      )
    )
  )
export const markCard = (box, id) => {
  for (const card of box.children) card.setAttribute('aria-pressed', String(card.dataset.look === id))
}
export const styleChoices = PICTURE_STYLES.map(s => [s.id, s.name, s.look])
export const toneChoices = PICTURE_TONES.map(([id, name, look]) => [id, name, { ...PLAIN_TONE, ...look }])
/** הגוון המוכן שמתאים לתמונה @param {any} a */
export const toneOf = a =>
  toneChoices.find(([, , look]) => Object.keys(PLAIN_TONE).every(k => (a[k] || PLAIN_TONE[k]) === look[k]))?.[0] ?? null

/** @param {{ a: any, changed: () => void }} d */
export function frameFields(d) {
  const { a } = d
  const set = attrs => {
    Object.assign(a, attrs)
    d.changed()
  }
  const cards = lookCards(a, styleChoices, set)
  const kind = sel(
    [
      ['', 'בלי קו'],
      ['solid', 'קו רציף'],
      ['dashed', 'קו מקווקו'],
      ['dotted', 'נקודות'],
      ['double', 'קו כפול']
    ],
    a.line,
    line => set({ line })
  )
  const weight = field('עובי הקו', 'נק׳', { min: 0.25, max: 30, step: 0.25 }, lineW =>
    set({ lineW, line: a.line || 'solid' })
  )
  const color = el('input', { type: 'color', 'aria-label': 'צבע הקו' })
  color.addEventListener('input', () => set({ lineC: color.value, line: a.line || 'solid' }))
  const round = field('עיגול הפינות', '%', { min: 0, max: 50, step: 1 }, v => set({ round: v }))
  const shadow = sel(
    [
      ['', 'בלי צל'],
      ['br', 'למטה מימין'],
      ['bl', 'למטה משמאל'],
      ['all', 'מסביב']
    ],
    a.shadow,
    v => set({ shadow: v })
  )
  return {
    rows: [
      el('div', { class: 'pic-wide' }, cards),
      ...row('קו מסביב', kind),
      ...row('עובי וצבע', el('span', { class: 'pic-line' }, weight.line, color)),
      ...row('עיגול הפינות', round.line),
      ...row('צל', shadow)
    ],
    sync() {
      markCard(cards, styleOf(a))
      kind.value = a.line
      shadow.value = a.shadow
      color.value = a.lineC
      if (document.activeElement !== weight.input) weight.input.value = String(a.lineW)
      if (document.activeElement !== round.input) round.input.value = String(a.round)
    }
  }
}

/** מחוון עם מספר לידו @param {string} label @param {number} min @param {number} max @param {(v: number) => void} on */
export function slider(label, min, max, on) {
  const range = el('input', { type: 'range', min, max, step: 1, 'aria-label': label })
  const n = field(label, '%', { min, max, step: 1 }, v => {
    range.value = String(v)
    on(v)
  })
  range.addEventListener('input', () => {
    n.input.value = range.value
    on(+range.value)
  })
  return {
    line: el('span', { class: 'pic-line' }, range, n.line),
    set(v) {
      range.value = String(v)
      if (document.activeElement !== n.input) n.input.value = String(Math.round(v))
    }
  }
}

/** @param {{ a: any, changed: () => void }} d */
export function colorFields(d) {
  const { a } = d
  const set = attrs => {
    Object.assign(a, attrs)
    d.changed()
  }
  const cards = lookCards(a, toneChoices, set)
  const bright = slider('בהירות', -100, 100, v => set({ bright: v }))
  const contrast = slider('ניגודיות', -100, 100, v => set({ contrast: v }))
  const fade = slider('שקיפות', 0, 100, v => set({ fade: v }))
  const reset = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: () => set({ ...PLAIN_TONE, fade: PICTURE_DEFAULTS.fade })
    },
    'חזרה לצבע המקורי'
  )
  return {
    rows: [
      el('div', { class: 'pic-wide' }, cards),
      ...row('בהירות', bright.line),
      ...row('ניגודיות', contrast.line),
      ...row('שקיפות', fade.line),
      el('div', { class: 'pic-wide' }, reset)
    ],
    sync() {
      markCard(cards, toneOf(a))
      bright.set(a.bright)
      contrast.set(a.contrast)
      fade.set(a.fade)
    }
  }
}
