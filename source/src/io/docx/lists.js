// @ts-check
// רשימות ממוספרות מ־Word – numId → abstractNum → סוג המספור לכל רמה,
// ופסקאות ממוספרות רצופות → רשימה (כולל מקוננות). וגם כיתוב תמונה.
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { attr, child, word } from './parts.js'

// numInfo: פסקה → { numId, ilvl } (ממלאים בקריאת הגוף); groupLists – אחרי הקריאה
export function listReader(numbering, counts) {
  // מספור אוטומטי: numId → abstractNum → סוג המספור לכל רמה
  const abstracts = new Map(),
    numDefs = new Map()
  for (const n of numbering?.children || []) {
    if (word(n, 'abstractNum')) {
      const lv = new Map()
      for (const l of n.children)
        if (word(l, 'lvl'))
          lv.set(+attr(l, 'ilvl'), {
            fmt: attr(child(l, 'numFmt'), 'val') || 'decimal',
            text: attr(child(l, 'lvlText'), 'val') || '',
            start: +(attr(child(l, 'start'), 'val') || 1)
          })
      abstracts.set(attr(n, 'abstractNumId'), lv)
    }
  }
  for (const n of numbering?.children || []) {
    if (!word(n, 'num')) continue
    const starts = new Map()
    for (const o of n.children)
      if (word(o, 'lvlOverride')) {
        const so = child(o, 'startOverride')
        if (so) starts.set(+attr(o, 'ilvl'), +attr(so, 'val'))
      }
    const abs = attr(child(n, 'abstractNumId'), 'val')
    numDefs.set(attr(n, 'numId'), { abs, levels: abstracts.get(abs) || new Map(), starts })
  }
  const numInfo = new WeakMap()
  // פסקאות ממוספרות רצופות הופכות לרשימה (כולל רשימות מקוננות לפי רמה)
  function kindOf(numId, ilvl) {
    const l = numDefs.get(numId)?.levels.get(ilvl) || { fmt: 'decimal', text: '' }
    if (l.fmt === 'bullet') return 'bullet'
    if (/^hebrew/.test(l.fmt)) return /[׳']/.test(l.text) ? 'heb-g' : /\)/.test(l.text) ? 'heb-paren' : 'heb'
    if (/letter/i.test(l.fmt)) return 'alpha'
    return 'decimal'
  }
  const counters = new Map()
  function groupLists(nodes) {
    const out = []
    let i = 0
    while (i < nodes.length) {
      const n = nodes[i],
        info = numInfo.get(n)
      if (!info) {
        out.push(n)
        i++
        continue
      }
      const run = []
      while (i < nodes.length && numInfo.get(nodes[i])) run.push(nodes[i++])
      out.push(...buildList(run, 0, run.length, Math.min(...run.map(x => numInfo.get(x).ilvl))))
    }
    return out
  }
  function buildList(run, from, to, lvl) {
    const lists = []
    let i = from
    while (i < to) {
      const first = numInfo.get(run[i])
      if (first.ilvl < lvl) break
      // ב־Word כמה מופעי מספור (numId) של אותה הגדרה (abstractNum) ממשיכים מונה אחד, אלא אם יש startOverride
      const fdef = numDefs.get(first.numId)
      const kind = kindOf(first.numId, lvl),
        key = (fdef?.abs != null ? 'a' + fdef.abs : 'n' + first.numId) + ':' + lvl
      const restart = !!fdef?.starts.has(lvl) && !counters.has('n' + first.numId + ':' + lvl)
      const items = []
      while (i < to) {
        const info = numInfo.get(run[i])
        if (info.ilvl < lvl || (info.ilvl === lvl && (kindOf(info.numId, lvl) !== kind || info.numId !== first.numId)))
          break
        if (info.ilvl > lvl) {
          let j = i
          while (j < to && numInfo.get(run[j]).ilvl > lvl) j++
          const nested = buildList(run, i, j, lvl + 1)
          if (items.length) items[items.length - 1].push(...nested)
          else items.push([schema.nodes.paragraph.create({ id: newId() }), ...nested])
          i = j
          continue
        }
        items.push([run[i]])
        i++
      }
      const listItems = items.map(c => schema.nodes.list_item.create(null, c))
      if (kind === 'bullet') lists.push(schema.nodes.bullet_list.create({ id: newId() }, listItems))
      else {
        const def = numDefs.get(first.numId),
          start = def?.starts.get(lvl) ?? def?.levels.get(lvl)?.start ?? 1
        const seen = counters.get(key) && !restart
        lists.push(schema.nodes.ordered_list.create({ id: newId(), kind, order: start, cont: !!seen }, listItems))
      }
      counters.set(key, true)
      counters.set('n' + first.numId + ':' + lvl, true)
      counts.lists = (counts.lists || 0) + 1
    }
    return lists
  }
  return { numDefs, numInfo, groupLists }
}

// פסקה בסגנון "כיתוב" מיד אחרי תמונה הופכת לכיתוב של התמונה
export function mergeCaptions(nodes, captions) {
  const out = []
  for (const n of nodes) {
    const prev = out.at(-1)
    if (captions.has(n) && prev?.type.name === 'image' && !prev.attrs.caption && n.textContent.length < 300) {
      out[out.length - 1] = prev.type.create({ ...prev.attrs, caption: n.textContent.trim() })
      continue
    }
    out.push(n)
  }
  return out
}
