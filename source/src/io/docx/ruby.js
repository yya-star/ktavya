// @ts-check
// טקסט עם מדריך פונטי ב־Word (w:ruby): מילים, ומעליהן טקסט קטן. כמו נוסחה, הוא אובייקט אחד במסמך פתוח: כשהיה טקסט רגיל, הטקסט
// שמעל נקרא לפני המילים כאילו הוא חלק מהן, ואות שנוספה בתוכו החליפה את כל המבנה בטקסט
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { SHOWN } from './formula.js'

/** @param {Element | null | undefined} node */
export const isRuby = node => node?.localName === 'ruby' && /wordprocessingml/.test(node.namespaceURI || '')

/** @param {Element} node @param {{ objects: Record<string, string> }} W @param {(node: Element) => string} xmlOf */
export function rubyInline(node, W, xmlOf) {
  const run = node.parentElement,
    part = (/** @type {string} */ name) => [...node.children].find(c => c.localName === name),
    /** @type {(el?: Element) => string} */
    textOf = el => [...(el?.getElementsByTagNameNS(node.namespaceURI, 't') || [])].map(t => t.textContent).join('')
  const base = textOf(part('rubyBase')),
    above = textOf(part('rt'))
  if (!base || run?.localName !== 'r' || SHOWN.some(name => node.getElementsByTagNameNS('*', name).length)) return null
  const key = newId('obj'),
    props = [...run.children].find(c => c.localName === 'rPr')
  W.objects[key] = '<w:r>' + (props ? xmlOf(props) : '') + xmlOf(node) + '</w:r>'
  // היכן שאין איך להציג את מה שמעל, הוא בא בסוגריים אחרי המילים
  return schema.nodes.word_object.create({
    key,
    label: above ? `${base} (${above})` : base,
    math: true,
    ruby: [base, above]
  })
}
