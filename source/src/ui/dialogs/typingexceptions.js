// @ts-check
// הלשונית "חריגים" בחלון התיקון האוטומטי: שתי רשימות (editor/typing/exceptions.js), כל אחת עם הוספה והסרה
import { el } from '../../util.js'
import { MAX_WORD, addException, cleanWord, exceptions, removeException } from '../../editor/typing/exceptions.js'
import { toast } from '../dom.js'

/** @param {import('../../editor/typing/exceptions.js').Kind} kind @param {string} title @param {string} hint
 * @param {string} example */
function exceptionList(kind, title, hint, example) {
  const input = el('input', {
    type: 'text',
    dir: 'ltr',
    maxlength: MAX_WORD,
    placeholder: example,
    'aria-label': title
  })
  const words = el('div', { class: 'exc-words', dir: 'ltr' })
  const add = () => {
    const word = cleanWord(kind, input.value)
    if (!word || /\s/.test(word)) toast('יש לכתוב מילה אחת, בלי רווחים.')
    else if (exceptions(kind).includes(word)) toast('המילה כבר ברשימה.')
    else {
      addException(kind, word)
      input.value = ''
      draw()
    }
    input.focus()
  }
  const remove = word => {
    removeException(kind, word)
    draw()
    input.focus()
  }
  function draw() {
    words.replaceChildren(
      ...exceptions(kind).map(word =>
        el(
          'span',
          { class: 'exc-word' },
          word,
          el(
            'button',
            { type: 'button', title: 'הסרה מהרשימה', 'aria-label': 'הסרה: ' + word, onclick: () => remove(word) },
            '✕'
          )
        )
      )
    )
  }
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    add()
  })
  draw()
  return el(
    'section',
    { class: 'exc-list', 'data-kind': kind },
    el('h4', { class: 'frm-sec' }, title),
    el('p', { class: 'hint' }, hint),
    el('div', { class: 'cor-new' }, input, el('button', { type: 'button', class: 'btn', onclick: add }, 'הוספה')),
    words
  )
}

export const exceptionLists = () =>
  el(
    'div',
    {},
    exceptionList(
      'first',
      'קיצורים שאחריהם לא מתחיל משפט',
      'אחרי קיצור כזה האות הראשונה של המילה הבאה נשארת קטנה.',
      'approx.'
    ),
    exceptionList(
      'caps',
      'מילים שהאותיות הגדולות בהן נשארות',
      'שתי אותיות גדולות בתחילת מילה, או אות קטנה ואחריה גדולות.',
      'IDs'
    )
  )
