// @ts-check
// השוואה ושילוב, כמו ב־Word: מקור ונוסח מתוקן אחד (השוואה) או כמה (שילוב) נעשים מסמך אחד שבו כל הבדל הוא שינוי במעקב, בשם
// המתקן ובשעה, ואפשר לקבל או לדחות כל אחד. שינויים שכבר נרשמו במסמכים נחשבים כאילו התקבלו.
//   units.js – אילו בלוקים מתאימים; diff.js – מה שונה; build.js – המסמך המסומן; ids.js, meta.js – מזהים והגדרות.
import { Diff, targetsOf } from './diff.js'
import { build } from './build.js'
import { idsOf, renamer, renames } from './ids.js'
import { alignComments, keepAnchored, mergeMeta, settingsDiff } from './meta.js'
import { hasChanges, resolvedDoc } from '../track/resolve.js'

/** @typedef {{ doc: any, meta: any }} Source */
/** @typedef {import('./tokens.js').Options} Options */
/** @typedef {{ doc: any, meta: any, restyled: import('./diff.js').Restyle[], settings: string[] }} Merged */

const SLICE = 25 // אלפיות שנייה של חישוב רצוף, ואז התוכנה מגיבה

/** @param {AbortSignal} [signal] */
function pauses(signal) {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < SLICE) return
    await new Promise(resolve => setTimeout(resolve, 0))
    signal?.throwIfAborted()
    since = performance.now()
  }
}

/** המקור של עותק שיש בו שינויים במעקב: העותק כשכולם נדחים @template {Source} T @param {T} copy @returns {T | null} */
export const originalOf = copy => (hasChanges(copy.doc) ? { ...copy, doc: resolvedDoc(copy.doc, false) } : null)

/** @param {Source} base @param {{ source: Source, author: string }[]} copies
 * @param {{ options?: Options, look?: number, date?: string, signal?: AbortSignal }} [how]
 *   look – העיצוב וההגדרות של איזה עותק נשארים; ‎-1 – של המקור
 * @returns {Promise<Merged>} */
export async function mergeCopies(base, copies, { options = {}, look = 0, date, signal } = {}) {
  const side = ({ doc, meta }) => {
    const final = resolvedDoc(doc)
    return { doc: final, meta, targets: targetsOf(final) }
  }
  const origin = side(base),
    sides = copies.map(({ source }) => side(alignComments(source, base.meta))),
    pause = pauses(signal),
    main = look < 0 ? origin : sides[look]
  /** @type {Diff[]} */
  const diffs = []
  for (const rev of sides) diffs.push(await new Diff(origin, rev, options).run(pause))
  const all = [origin, ...sides],
    others = all.filter(s => s !== main),
    { meta, systems } = mergeMeta(
      main.meta,
      others.map(s => s.meta)
    ),
    taken = idsOf(main.doc)
  /** @param {any} s @param {[string, string][]} known */
  const renamed = (s, known) => {
    const ids = s === main ? new Map() : renames(s.doc, new Map(known), taken)
    return { ids, apply: renamer(ids, systems[others.indexOf(s)] || new Map()) }
  }
  const own = renamed(origin, look < 0 ? [] : diffs[look].pairs)
  const stamped = date || new Date().toISOString().slice(0, 17) + '00Z'
  const renamings = sides.map((rev, i) =>
    renamed(
      rev,
      diffs[i].pairs.map(([was, now]) => [now, own.ids.get(was) || was])
    )
  )
  const layers = sides.map((_, i) => ({
    diff: diffs[i],
    stamp: { author: copies[i].author, date: stamped },
    rename: renamings[i].apply,
    look: i === look
  }))
  const doc = build(origin.doc, layers, own.apply)
  const moved = [own, ...renamings].map(({ ids }, i) => ({ meta: all[i].meta, ids }))
  keepAnchored(
    doc,
    meta,
    main.meta,
    moved.filter((_, i) => all[i] !== main),
    idsOf(doc)
  )
  return {
    doc,
    meta,
    restyled: diffs.flatMap(diff => diff.restyled),
    settings: [...new Set(sides.flatMap(rev => settingsDiff(origin.meta, rev.meta)))]
  }
}
