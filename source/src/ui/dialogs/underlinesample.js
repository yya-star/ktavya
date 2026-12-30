// @ts-check
// הדוגמה שבחלון הגופן: הקו התחתון מצויר בה באותה דרך כמו בחיבור (doc/underline.js)
import { DOMSerializer, Fragment } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { markedText } from '../../doc/underline.js'

/** @param {HTMLElement} sample @param {string} kind none – בלי קו, single – הקו הרגיל @param {string | null} color */
export function drawUnderline(sample, kind, color) {
  const marks = kind === 'none' ? [] : [schema.marks.underline.create({ kind: kind === 'single' ? null : kind, color })]
  const text = markedText(schema, sample.textContent || '', marks)
  sample.replaceChildren(DOMSerializer.fromSchema(schema).serializeFragment(Fragment.from(text)))
}
