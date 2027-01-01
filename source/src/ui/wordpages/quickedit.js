// @ts-check
// "עמודי Word": הקלדה ומחיקה רגילות נכתבות ישר לפסקה שבמנוע, והעמוד מתעדכן מיד גם בספר גדול.
// כל שינוי אחר (עיצוב, פסקה חדשה, הערה, טבלה) עובר דרך כתיבת הקובץ מחדש.
import { ReplaceStep } from 'prosemirror-transform'

/** סוג האות, כי ב־Word לעברית ולאנגלית יש גופן וגודל משלהן, וכל אחת עומדת בקטע נפרד @param {string} c */
const kind = c => (/[\u0590-\u05ff\ufb1d-\ufb4f]/.test(c) ? 'he' : /[A-Za-z\u00c0-\u024f]/.test(c) ? 'en' : 'any')

/**
 * @param {import('prosemirror-state').Transaction} tr
 * @returns {{ from: number, to: number, text: string } | null} במקומות של המסמך שלפני השינוי
 */
export function plainEdit(tr) {
  const step = tr.steps.length === 1 && tr.steps[0]
  if (!(step instanceof ReplaceStep)) return null
  const { from, to, slice } = step,
    $from = tr.before.resolve(from),
    { parent } = $from
  if (!parent.isTextblock || slice.openStart || slice.openEnd || to > $from.end()) return null
  for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d).isTextblock) return null // בתוך הערה
  if (slice.content.childCount > 1) return null
  const added = slice.content.firstChild
  if (added && !added.isText) return null
  let plain = true
  if (to > from)
    tr.before.nodesBetween(from, to, n => {
      if (n !== parent && n.isInline && !n.isText) plain = false
    })
  if (!plain) return null
  const text = added?.text || ''
  if (!text) return { from, to, text }
  // האות שהעיצוב נלקח ממנה: זו שלפני המקום, ובתחילת הפסקה זו שאחריו
  const at = $from.parentOffset,
    near = at ? parent.childBefore(at).node : parent.childAfter(to - $from.start()).node
  if (!near?.isText || !added || near.marks.length !== added.marks.length) return null
  if (!near.marks.every((m, i) => m.eq(added.marks[i]))) return null
  const letter = at ? parent.textBetween(at - 1, at) : /** @type {string} */ (near.text)[0],
    was = kind(letter)
  for (const c of text) {
    const k = kind(c)
    if (c < ' ' || (k !== 'any' && k !== was)) return null
  }
  return { from, to, text }
}
