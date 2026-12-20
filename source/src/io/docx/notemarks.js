// @ts-check
// הערה עם סימן מותאם (customMarkFollows): הסימן הוא טקסט רגיל בקובץ – אחרי הציון באותה ריצה, ובתחילת ההערה.
// רושם ממספר את ההערות בעצמו, ולכן הסימן לא נקרא כטקסט. האלמנטים לא נמחקים מהקובץ: במצב Word ציון שלא
// השתנה נכתב בחזרה כמו שהוא נקרא.

/** @param {Element} el @param {string} name */
const attrOf = (el, name) => Array.from(el.attributes).find(a => a.localName === name)?.value ?? null

/** @param {Element} el @param {string} name */
const kids = (el, name) => Array.from(el.children).filter(c => c.localName === name)

/** @param {Element} run */
const runText = run =>
  kids(run, 't')
    .map(t => t.textContent)
    .join('')

/** @param {Element} run */
const refStyled = run => {
  const pr = kids(run, 'rPr')[0]
  const style = pr && kids(pr, 'rStyle')[0]
  return /^(KtavyaRef_|FootnoteReference$|EndnoteReference$)/.test((style && attrOf(style, 'val')) || '')
}

/**
 * הריצות והטקסטים של סימנים מותאמים, לדילוג בקריאה
 * @param {Element} main גוף המסמך
 * @param {Map<string, Element>} notes 'footnoteReference:<id>' -> ההערה
 * @returns {Set<Element>}
 */
export function customMarkSkips(main, notes) {
  const skip = new Set()
  for (const tag of ['footnoteReference', 'endnoteReference']) {
    for (const ref of Array.from(main.getElementsByTagNameNS('*', tag))) {
      const v = attrOf(ref, 'customMarkFollows')
      if (v == null || ['0', 'false', 'off'].includes(v)) continue
      let t = ref.nextElementSibling
      while (t && t.localName !== 't') t = t.nextElementSibling
      if (!t) continue
      skip.add(t)
      const mark = (t.textContent || '').trim()
      const note = notes.get(tag + ':' + attrOf(ref, 'id'))
      const p = note && kids(note, 'p')[0]
      if (!p || !mark) continue
      // הסימן בתחילת ההערה: הריצה הראשונה שיש בה טקסט, אם היא בסגנון של ציון הערה או שהטקסט שלה הוא הסימן.
      // (בהערה עצמה רושם עשוי להציג את הסימן בתבנית אחרת מזו שבטקסט)
      const first = kids(p, 'r').find(
        r => runText(r).trim() || kids(r, 'footnoteRef').length || kids(r, 'endnoteRef').length
      )
      if (first && (runText(first).trim() === mark || refStyled(first))) skip.add(first)
    }
  }
  return skip
}
