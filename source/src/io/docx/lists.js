// @ts-check
// רשימות ממוספרות מ־Word – numId → abstractNum → התבנית של כל רמה (doc/listformat.js), ופסקאות ממוספרות רצופות → רשימה
// (כולל מקוננות). תבנית פשוטה נכתבת ב־kind של הרשימה, וכל השאר ב־levels. וגם כיתוב תמונה.
import { EditorState } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { STEP, bulletLevel, cleanLevels, fromWord, kindOf, sameFormat, shiftLevel } from '../../doc/listformat.js'
import { bulletChar } from '../../word/bulletchars.js'
import { attr, child, word } from './parts.js'
import { resolveLists } from '../../doc/listlabels.js'
import { flatReader, numberer } from './flatitems.js'

const ROUNDS = 20

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {Map<number, ListLevel>} Levels */
/** @typedef {{ abs: string, list: string, common: Levels, own: Levels, levels: Levels, starts: Map<number, number>, multi: boolean }} NumDef
 * list – ההגדרה (abstractNum), והמספור משותף לכל המופעים שלה; abs – כמו list, ולמופע שמשנה את התבנית שם משלו;
 * common – הרמות של ההגדרה, own – אלה שהמופע משנה, levels – שתיהן יחד */

const num = v => (v == null || !Number.isFinite(+v) ? null : +v)
/** @param {any} l w:lvl @returns {ListLevel} */
function readLevel(l) {
  const val = (name, node = l) => attr(child(node, name), 'val'),
    look = child(l, 'rPr'),
    ind = child(child(l, 'pPr'), 'ind'),
    fmt = val('numFmt') || 'decimal',
    start = ind && num(attr(ind, 'start') ?? attr(ind, 'left')),
    hang = ind && (num(attr(ind, 'hanging')) ?? -(num(attr(ind, 'firstLine')) || 0)),
    bold = child(look, 'b'),
    color = val('color', look),
    jc = val('lvlJc')
  return fromWord({
    fmt,
    text:
      fmt === 'bullet'
        ? bulletChar(val('lvlText') || '', attr(child(look, 'rFonts'), 'ascii') || '')
        : val('lvlText') || '',
    start: num(val('start')) ?? 1,
    suff: val('suff') || 'tab',
    restart: val('lvlRestart'),
    ...(start == null ? {} : { ind: { start, hang } }),
    ...(jc === 'center' ? { jc } : jc === 'right' || jc === 'end' ? { jc: 'end' } : {}),
    ...(bold ? { bold: !['0', 'false', 'off'].includes(attr(bold, 'val') || '') } : {}),
    ...(/^[0-9a-f]{6}$/i.test(color || '') ? { color: '#' + color } : {}),
    size: (num(val('sz', look) ?? val('szCs', look)) || 0) / 2 || null,
    legal: !!child(l, 'isLgl')
  })
}
/** תבנית שהרשימות הרגילות של רושם מציגות כמו שהיא @param {ListLevel} spec @param {number} level */
const plain = (spec, level) =>
  (!spec.ind || (spec.ind.hang === STEP && [STEP, 2 * STEP].includes(spec.ind.start / (level + 1)))) &&
  (spec.fmt === 'bullet' ? sameFormat(spec, bulletLevel(level)) : !!kindOf(spec, level))

// numInfo: פסקה → { numId, ilvl } (ממלאים בקריאת הגוף); groupLists – אחרי הקריאה
/** @param {any} numbering @param {any} counts */
export function listReader(numbering, counts) {
  const abstracts = new Map(),
    /** @type {Map<string, NumDef>} */
    numDefs = new Map()
  const levelsOf = n =>
    new Map(
      Array.from(n.children)
        .filter(l => word(l, 'lvl'))
        .map(l => [+attr(l, 'ilvl'), readLevel(l)])
    )
  for (const n of numbering?.children || [])
    if (word(n, 'abstractNum'))
      abstracts.set(attr(n, 'abstractNumId'), {
        levels: levelsOf(n),
        multi: attr(child(n, 'multiLevelType'), 'val') === 'multilevel'
      })
  for (const n of numbering?.children || []) {
    if (!word(n, 'num')) continue
    const abs = attr(child(n, 'abstractNumId'), 'val'),
      base = abstracts.get(abs),
      starts = new Map(),
      own = new Map()
    for (const o of n.children)
      if (word(o, 'lvlOverride')) {
        const so = child(o, 'startOverride')
        if (so) starts.set(+attr(o, 'ilvl'), +attr(so, 'val'))
        for (const [l, spec] of levelsOf(o)) own.set(l, spec)
      }
    const common = base?.levels || new Map()
    numDefs.set(attr(n, 'numId'), {
      abs: own.size ? abs + '/' + attr(n, 'numId') : abs,
      list: abs,
      common,
      own,
      levels: new Map([...common, ...own]),
      starts,
      multi: !!base?.multi
    })
  }
  const numInfo = new WeakMap()
  const DECIMAL = { fmt: 'decimal', text: '' }
  const specOf = (numId, level) => numDefs.get(numId)?.levels.get(level)
  const absOf = numId => numDefs.get(numId)?.abs ?? 'n' + numId

  // הרמות שבשימוש בכל תבנית. תבנית שרמה אחת שלה אינה פשוטה נכתבת כולה ב־levels
  /** @type {Map<string, Set<number>>} */
  const used = new Map()
  /** @type {Map<string, ListLevel[] | null>} */
  const rules = new Map()
  /** @param {string} numId */
  function rulesOf(numId) {
    const abs = absOf(numId)
    if (!rules.has(abs)) {
      const def = numDefs.get(numId),
        levels = [...(used.get(abs) || [])],
        simple = levels.every(l => !def?.levels.has(l) || plain(specOf(numId, l), l))
      rules.set(
        abs,
        simple ? null : Array.from({ length: 9 }, (_, l) => def?.levels.get(l) || { ...DECIMAL, text: `%${l + 1}.` })
      )
    }
    return rules.get(abs) || null
  }
  const counters = new Map()
  // פסקאות ממוספרות רצופות הופכות לרשימה (כולל רשימות מקוננות לפי רמה)
  /** @param {any[]} nodes */
  function groupLists(nodes) {
    for (const n of nodes) {
      const info = numInfo.get(n)
      if (!info) continue
      const abs = absOf(info.numId)
      if (!used.has(abs)) used.set(abs, new Set())
      used.get(abs)?.add(info.ilvl)
    }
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
      out.push(...buildList(run, 0, run.length, Math.min(...run.map(x => numInfo.get(x).ilvl)), null))
    }
    return out
  }
  /** ה־levels של רשימה שמתחילה ברמה lvl. nested – בתוך רשימה אחרת @param {string} numId @param {number} lvl
   * @param {boolean} nested @param {boolean} forced */
  function ruling(numId, lvl, nested, forced) {
    let levels = rulesOf(numId)
    if (!levels) {
      const spec = specOf(numId, lvl)
      return forced && spec ? { levels: cleanLevels([shiftLevel(spec, -lvl)]) } : {}
    }
    const def = numDefs.get(numId),
      single = !def.multi && used.get(def.abs)?.size === 1
    if (nested || single) levels = levels.slice(lvl, single ? lvl + 1 : 9).map(spec => shiftLevel(spec, -lvl))
    else if (lvl) return { levels: cleanLevels(levels), base: lvl }
    return { levels: cleanLevels(levels) }
  }
  /** owner – התבנית (abstractNum) של הרשימה שמעליה, אם היא קובעת את הרמות שבתוכה
   * @param {any[]} run @param {number} from @param {number} to @param {number} lvl @param {string | null} owner
   * @param {boolean} [nested] @returns {any[]} */
  function buildList(run, from, to, lvl, owner, nested = false) {
    const lists = []
    let i = from,
      before = ''
    while (i < to) {
      const first = numInfo.get(run[i])
      if (first.ilvl < lvl) break
      // ב־Word כמה מופעי מספור (numId) של אותה הגדרה (abstractNum) ממשיכים מונה אחד, אלא אם יש startOverride
      const { numId } = first,
        def = numDefs.get(numId),
        abs = absOf(numId),
        spec = specOf(numId, lvl) || DECIMAL,
        kind = kindOf(spec, lvl) || 'decimal',
        bullet = spec.fmt === 'bullet',
        governed = owner === abs,
        rule = governed ? {} : ruling(numId, lvl, nested, !!owner),
        key = 'a' + abs + (rulesOf(numId) ? '' : ':' + lvl),
        restart = !!def?.starts.has(lvl) && !counters.has('n' + numId + ':' + lvl),
        seen = governed ? before === abs : !!counters.get(key)
      const items = []
      while (i < to) {
        const info = numInfo.get(run[i])
        if (info.ilvl < lvl || (info.ilvl === lvl && info.numId !== numId)) break
        if (info.ilvl > lvl) {
          let j = i
          while (j < to && numInfo.get(run[j]).ilvl > lvl) j++
          const inner = buildList(run, i, j, lvl + 1, 'levels' in rule ? abs : governed ? owner : null, true)
          if (items.length) items[items.length - 1].push(...inner)
          else items.push([schema.nodes.paragraph.create({ id: newId() }), ...inner])
          i = j
          continue
        }
        items.push([run[i]])
        i++
      }
      const listItems = items.map(c => schema.nodes.list_item.create(null, c)),
        start = def?.starts.get(lvl) ?? spec.start ?? 1,
        /** @type {any} */
        attrs = { id: newId(), ...rule }
      // המשך של אותה תבנית שמתחיל ממספר חדש צמוד לחלק שלפניו
      if (before === abs && restart) {
        const last = lists[lists.length - 1]
        lists[lists.length - 1] = last.type.create({ ...last.attrs, tight: true }, last.content)
      }
      if (bullet) lists.push(schema.nodes.bullet_list.create(attrs, listItems))
      else {
        // ברשימה מרובת רמות ההתחלה הרגילה של רמה פנימית כתובה בתבנית שלה
        const order = governed && !restart ? 1 : start
        lists.push(schema.nodes.ordered_list.create({ ...attrs, kind, order, cont: seen && !restart }, listItems))
      }
      before = abs
      counters.set(key, true)
      counters.set('n' + numId + ':' + lvl, true)
      counts.lists = (counts.lists || 0) + 1
    }
    return lists
  }
  /** רשימה שהמספר הראשון שלה אחר מזה שב־Word מקבלת אותו: למשל המשך של רשימה שנספרה גם בתוך טבלה
   * @param {any[]} nodes @returns {any[]} */
  function wordNumbers(nodes) {
    const numberOf = list => {
      const info = numInfo.get(list.firstChild?.firstChild)
      return info?.counts[info.ilvl]
    }
    if (!numDefs.size) return nodes
    const { tr } = EditorState.create({ doc: schema.nodes.doc.create(null, nodes) })
    for (let round = 1; ; round++) {
      const wrong = resolveLists(tr.doc).lists.filter(l => {
          const n = l.node.type.name === 'ordered_list' && numberOf(l.node)
          return n != null && n !== false && n !== l.first
        }),
        // תיקון של רשימה מתקן גם את אלה שממשיכות אותה
        now = round < ROUNDS ? wrong.filter((l, i) => wrong.findIndex(x => x.chain === l.chain) === i) : wrong
      for (const { node, pos } of now)
        tr.setNodeMarkup(pos, null, { ...node.attrs, cont: false, order: numberOf(node) })
      if (!now.length || round > ROUNDS) return [...tr.doc.children]
    }
  }
  return {
    numDefs,
    numInfo,
    groupLists,
    wordNumbers,
    number: numberer(numDefs),
    // בגוף ובהערות Word סופר לחוד
    cellItems: flatReader(numDefs, plain),
    noteItems: flatReader(numDefs, plain)
  }
}
