// @ts-check
// שדה שמתחיל בפסקה אחת ונגמר באחרת, כמו תוכן עניינים: כשהשורה הראשונה או האחרונה שלו הועברה או נמחקה, ההתחלה והסוף שלו
// עוברים אל השורה שעומדת עכשיו בקצה. בלי זה הוא היה נשאר בלי אחד מהם, והופך לטקסט רגיל
import { attrOf, is, parseIn, serialize } from './contentPatch.js'

/** @typedef {{ ids: string[], open: string, close: string }} Span */

/** הסימונים שאין להם בן זוג באותה פסקה: מה שנפתח בה ומה שנסגר בה. null כשיש יותר מאחד מכל סוג
 * @param {Element} p @returns {{ open: Element[], close: Element[] } | null} */
function loose(p) {
  /** @type {Element[][]} */
  const open = [],
    /** @type {Element[]} */
    close = []
  for (const el of [...p.getElementsByTagName('*')].filter(x => is(x, 'fldChar', 'instrText'))) {
    const run = /** @type {Element} */ (el.parentElement),
      type = is(el, 'fldChar') ? attrOf(el, 'fldCharType') : ''
    if (type === 'begin') open.push([run])
    else if (type === 'end') {
      if (open.length) open.pop()
      else close.push(run)
    } else open.at(-1)?.push(run)
  }
  return open.length > 1 || close.length > 1 ? null : { open: open[0] || [], close }
}
/** ריצה שיש בה רק סימוני שדה @param {Element} run */
const isBare = run => is(run, 'r') && [...run.children].every(c => is(c, 'rPr', 'fldChar', 'instrText'))
const LOOSE = /<w:fldChar\b/

/** @param {Record<string, any[]>} orig @param {string} root @returns {Span[]} */
function spansOf(orig, root) {
  /** @type {Span[]} */
  const out = []
  /** @type {Span | null} */
  let now = null
  for (const id in orig) {
    const xml = orig[id][1]
    now?.ids.push(id)
    if (!LOOSE.test(xml)) continue
    const begins = xml.split('"begin"').length,
      ends = xml.split('"end"').length
    if (begins === ends && !now) continue
    const p = parseIn(root, xml).documentElement.children[0],
      found = is(p, 'p') ? loose(p) : null
    if (!found || [...found.open, ...found.close].some(run => !isBare(run))) {
      now = null
      continue
    }
    const text = (/** @type {Element[]} */ runs) => [...new Set(runs)].map(run => serialize(run, root)).join('')
    if (found.close.length && now) out.push({ ...now, close: text(found.close) })
    if (found.close.length) now = null
    if (found.open.length) now = now ? null : { ids: [id], open: text(found.open), close: '' }
  }
  return out
}

/** בין איזה בלוק לאיזה עומד כל שדה, במה שנכתב עכשיו. מה שאין לו בן זוג אינו ברשימה, ולשדה שנכתב מחדש יש
 * @param {string[]} blocks */
function pairsOf(blocks) {
  /** @type {Map<number, number>} */
  const pairs = new Map(),
    /** @type {number[]} */
    open = []
  blocks.forEach((xml, i) => {
    for (const m of xml.matchAll(/<w:fldChar\b[^>]*?w:fldCharType="(begin|end)"/g)) {
      if (m[1] === 'begin') open.push(i)
      else if (open.length) {
        const from = /** @type {number} */ (open.pop())
        if (from !== i) pairs.set(from, i).set(i, from)
      }
    }
  })
  return pairs
}

/** @param {string[]} blocks @param {readonly any[]} nodes @param {Record<string, any[]>} orig @param {string} root */
export function keepSpans(blocks, nodes, orig, root) {
  if (!Object.values(orig).some(r => r[1].split('"begin"').length !== r[1].split('"end"').length)) return
  const index = new Map(nodes.map((n, i) => [n.attrs.id, i]))
  const pairs = pairsOf(blocks)
  for (const { ids, open, close } of spansOf(orig, root)) {
    const places = ids.flatMap(id => index.get(id) ?? []).sort((a, b) => a - b)
    if (!places.length) continue
    const first = ids[0],
      last = ids[ids.length - 1]
    const from = index.get(first),
      to = index.get(last),
      pair = (/** @type {number | undefined} */ i, /** @type {number | undefined} */ other) =>
        i != null && (pairs.get(i) == null || pairs.get(i) === other),
      own = new Set(ids),
      // פסקה אחרת מהקובץ שנכנסה ביניהן: עדכון של תוכן העניינים ב־Word היה מוחק אותה
      strange = nodes
        .slice(places[0], places[places.length - 1])
        .some(n => n.isTextblock && orig[n.attrs.id] && !own.has(n.attrs.id)),
      whole = from === places[0] && to === places[places.length - 1] && !strange
    if (whole || !(pair(from, to) || pair(to, from))) continue
    // השורות שנשארו יחד; שורה שהועברה הרחק מהן יצאה מהשדה
    const runs = places.reduce((/** @type {number[][]} */ all, i) => {
        const at = all.at(-1)?.at(-1)
        // פסקה חדשה שנכתבה ביניהן שייכת לשדה
        if (at != null && nodes.slice(at + 1, i).every(n => n.isTextblock && !orig[n.attrs.id])) all.at(-1)?.push(i)
        else all.push([i])
        return all
      }, []),
      run = runs.reduce((best, r) => (r.length > best.length ? r : best)),
      made = new Map()
    const at = (/** @type {number} */ i) => {
      if (!made.has(i)) made.set(i, parseIn(root, blocks[i]))
      return made.get(i).documentElement.children[0]
    }
    const ends = [index.get(first), index.get(last), run[0], run[run.length - 1]].filter(i => i != null)
    if (ends.some(i => !is(at(/** @type {number} */ (i)), 'p') || at(/** @type {number} */ (i)).nextElementSibling))
      continue
    for (const [id, side] of /** @type {const} */ ([
      [first, 'open'],
      [last, 'close']
    ])) {
      const i = index.get(id)
      if (i != null) for (const el of new Set(loose(at(i))?.[side] || [])) el.remove()
    }
    const parsed = (/** @type {string} */ xml) => [...parseIn(root, xml).documentElement.children]
    const start = at(run[0]),
      props = [...start.children].find(c => is(c, 'pPr')),
      end = at(run[run.length - 1])
    const begin = parsed(open).map(el => start.ownerDocument.importNode(el, true))
    if (props) props.after(...begin)
    else start.prepend(...begin)
    end.append(...parsed(close).map(el => end.ownerDocument.importNode(el, true)))
    for (const [i, doc] of made) blocks[i] = serialize(doc.documentElement.children[0], root)
  }
}
