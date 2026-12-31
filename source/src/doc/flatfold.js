// @ts-check
// מעבר של פריטים בין רשימה רגילה לבין פסקאות של תא ושורות של ביאור (doc/flatlist.js): בהדבקה, ובהמרת טבלה לטקסט
import { cleanLevels, kindOf } from './listformat.js'
import { LISTS, specOf } from './listlabels.js'
import { BULLET, cleanItem, isBullet, markText, specAt } from './flatlist.js'
import { resolveRows } from './flatrows.js'
import { newId } from '../util.js'

/** @typedef {import('./flatlist.js').FlatItem} FlatItem */
/** @typedef {{ node: any, li: FlatItem | null }} FlatBlock */

/** רשימה כבלוקים לפי הסדר: הפסקה הראשונה של כל פריט נושאת את המספר, ושאר מה שבפריט בא אחריה
 * @param {any} list @param {number} [depth] @param {any} [above] @returns {FlatBlock[]} */
export function flatten(list, depth = 0, above = null) {
  const { governor, level, governed } = specOf(list, 0, depth, above),
    { kind, order, cont } = list.attrs,
    look =
      governed && governor ? { levels: governor.levels } : { kind: list.type.name === 'bullet_list' ? BULLET : kind }
  /** @type {FlatBlock[]} */
  const out = []
  list.forEach((item, _, i) =>
    item.forEach((child, __, k) => {
      if (LISTS.has(child.type.name)) return out.push(...flatten(child, depth + 1, governor))
      if (k) return out.push({ node: child, li: null })
      const first = i ? (out.at(-1)?.li ? {} : { cont: true }) : order > 1 ? { start: order } : cont ? { cont } : {}
      out.push({ node: child, li: cleanItem({ level: governed ? level : depth, ...look, ...first }) })
    })
  )
  return out
}

/** פסקאות של תא, מחוץ לטבלה: פריטים רצופים נעשים רשימה, ושאר הבלוקים נשארים @param {readonly any[]} nodes @returns {readonly any[]} */
export function fold(nodes) {
  if (!nodes.some(n => n.attrs.li)) return nodes
  const rows = nodes.map(n => ({ li: cleanItem(n.attrs.li), scope: null })),
    all = resolveRows(rows),
    { ordered_list: ordered, bullet_list: bullets, list_item: item } = nodes[0].type.schema.nodes,
    plain = node => node.type.create({ ...node.attrs, li: null }, node.content, node.marks)
  /** הרשימות של השורות from–to, שכולן ברמה level ומטה @param {number} from @param {number} to @param {number} level
   * @param {string | null} above @returns {any[]} */
  const build = (from, to, level, above) => {
    const lists = []
    for (let i = from; i < to;) {
      const now = /** @type {import('./flatrows.js').Resolved} */ (all[i]),
        { li, key, chain } = now,
        spec = specAt(li, level),
        kind = isBullet(li) ? null : kindOf(spec, level) || 'decimal',
        rule =
          !li.levels || key === above ? {} : { levels: cleanLevels(li.levels), base: li.levels.length > 1 ? level : 0 },
        items = []
      let j = i
      while (j < to && (all[j]?.li.level !== level || (all[j]?.key === key && all[j]?.chain === chain))) {
        const own = all[j]?.li.level === level
        let end = own ? j + 1 : j
        while (end < to && all[end]?.li.level !== level) end++
        const start = own ? j + 1 : j,
          head = own ? plain(nodes[j]) : nodes[j].type.create({ id: newId() })
        items.push(item.create(null, [head, ...(end > start ? build(start, end, least(start, end), key) : [])]))
        j = end
      }
      const attrs = { id: newId(), ...rule }
      lists.push(
        kind
          ? ordered.create({ ...attrs, kind, order: li.level === level ? now.n : 1 }, items)
          : bullets.create(attrs, items)
      )
      i = j
    }
    return lists
  }
  const least = (from, to) => Math.min(...all.slice(from, to).map(r => r?.li.level ?? 0)),
    out = []
  for (let i = 0; i < nodes.length;) {
    if (!rows[i].li) {
      out.push(nodes[i++])
      continue
    }
    let end = i
    while (end < nodes.length && rows[end].li) end++
    out.push(...build(i, end, least(i, end), null))
    i = end
  }
  return out
}

/** הפריט ככתב: התווית נעשית טקסט רגיל בתחילת הפסקה @param {any} node */
export const spelled = node =>
  node.type.create(
    { ...node.attrs, li: null },
    node.content.addToStart(node.type.schema.text(markText(node.attrs.li).trim() + ' ')),
    node.marks
  )
