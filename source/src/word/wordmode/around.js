// @ts-check
// מה שעומד ב־Word סביב הפסקאות והטבלאות ולא בתוכן: פקד תוכן שעוטף כמה פסקאות (תוכן עניינים, תאריך, שדה למילוי), וסימון שבין
// פסקאות. העורך מציג רק את הפסקאות, ובשמירה המעטפת חוזרת למקומה סביב מה שנשאר מהן

/** id – פסקה או טבלה, x – סימון בודד, o ו־c – פתיחה וסגירה של מעטפת, end – המקום של הסגירה ברשימה
 * @typedef {{ id?: string, x?: string, o?: string, c?: string, end?: number }} Piece */

const WRAPS = new Set(['sdt', 'customXml'])
// מאפייני המקטע האחרון נכתבים לבדם, ומאפייני המעטפת הם חלק מהפתיחה שלה
const SKIP = new Set(['sectPr', 'customXmlPr'])

/** המזהה שלפיו בלוק נמצא שוב בשמירה. לטבלה אין מזהה, ולכן הפסקה הראשונה שלה
 * @param {import('prosemirror-model').Node} node @param {(id: string) => boolean} [known] @returns {string | null} */
function idOf(node, known = () => true) {
  const { id } = node.attrs
  if (id && known(id)) return id
  for (const child of node.children) {
    const found = child.isBlock && idOf(child, known)
    if (found) return found
  }
  return null
}

/** הפתיחה והסגירה של מעטפת, בלי התוכן @param {Element} el @param {(el: Element) => string} xmlOf */
function shell(el, xmlOf) {
  const copy = /** @type {Element} */ (el.cloneNode(false)),
    mark = el.ownerDocument.createComment('|')
  let content = copy
  for (const child of el.children)
    if (child.localName === 'sdtContent') copy.append((content = /** @type {Element} */ (child.cloneNode(false))))
    else if (['sdtPr', 'sdtEndPr', 'customXmlPr'].includes(child.localName)) copy.append(child.cloneNode(true))
  content.append(mark)
  const [open, close] = xmlOf(copy).split('<!--|-->')
  return { open, close }
}

/**
 * @param {Element} body @param {Map<Element, import('prosemirror-model').Node[]>} made הבלוקים שנקראו מכל אלמנט
 * @param {(el: Element) => string} xmlOf @returns {Piece[] | undefined} undefined – אין סביב הפסקאות כלום
 */
export function readAround(body, made, xmlOf) {
  /** @type {Piece[]} */
  const list = []
  /** @param {Element} parent */
  const visit = parent => {
    for (const el of parent.children) {
      if (SKIP.has(el.localName)) continue
      const nodes = made.get(el) || []
      if (!nodes.length) list.push({ x: xmlOf(el) })
      else if (WRAPS.has(el.localName)) {
        const { open, close } = shell(el, xmlOf),
          /** @type {Piece} */
          piece = { o: open }
        list.push(piece)
        visit([...el.children].find(n => n.localName === 'sdtContent') || el)
        piece.end = list.push({ c: close }) - 1
      } else for (const node of nodes) list.push({ id: idOf(node) || '' })
    }
  }
  visit(body)
  return list.some(piece => piece.id == null) ? list : undefined
}

/** פסקאות שנכתבו במקום פסקאות אחרות: המקום שלהן הוא המקום של הראשונה שהוחלפה, ולכן הן נשארות בתוך המעטפת שלה. הפסקאות
 * הקודמות נשארות ברשימה, כי ביטול מחזיר אותן
 * @param {Piece[] | undefined} list @param {Set<string>} old @param {string[]} ids @returns {Piece[] | undefined} */
export function replaceAround(list, old, ids) {
  const at = list ? list.findIndex(piece => piece.id && old.has(piece.id)) : -1
  if (!list || at < 0) return list
  const moved = list.map(piece =>
    piece.end != null && piece.end > at ? { ...piece, end: piece.end + ids.length } : piece
  )
  return [...moved.slice(0, at), ...ids.map(id => ({ id })), ...moved.slice(at)]
}

// פקד שאינו טקסט חופשי: תאריך, בחירה מרשימה, שורת טקסט. הוא מחזיק רק את מה שהיה בו
const NARROW = /<w:(?:text|date|dropDownList|comboBox|picture)\b|<w14:checkbox\b/

/** פקד שהתוכן שלו נערך: בלי קישור לנתון שבקובץ, ש־Word היה מחזיר במקום העריכה, ובלי הסימון שזה עוד טקסט לדוגמה
 * @param {string} open */
const edited = open =>
  open
    .replace(/<(w\d*):dataBinding\b(?:[^>]*\/>|[\s\S]*?<\/\1:dataBinding>)/g, '')
    .replace(/<w:showingPlcHdr\b[^>]*\/>/g, '')

/**
 * @param {string[]} xml הבלוקים, כמו שנכתבו @param {readonly import('prosemirror-model').Node[]} nodes
 * @param {Piece[] | undefined} list @param {(node: import('prosemirror-model').Node) => boolean} kept לא נערך
 * @returns {string[]}
 */
export function writeAround(xml, nodes, list, kept) {
  if (!list) return xml
  const place = new Map(list.flatMap((piece, i) => (piece.id ? [[piece.id, i]] : []))),
    at = nodes.map(node => place.get(idOf(node, id => place.has(id))) ?? -1),
    /** @type {Map<number, number>} */
    alive = new Map()
  at.forEach((i, k) => {
    if (i >= 0 && !alive.has(i)) alive.set(i, k)
  })
  if (!alive.size) return xml
  const order = [...alive.keys()].sort((a, b) => a - b),
    before = xml.map(() => ''),
    after = xml.map(() => '')
  /** @type {Map<number, number>} */
  const closes = new Map()
  let next = 0 // המקום ב־order של הבלוק הבא שנשאר
  list.forEach((piece, i) => {
    while (next < order.length && order[next] < i) next++
    const behind = alive.get(order[next - 1]),
      ahead = alive.get(order[next])
    if (piece.o != null && piece.end != null) {
      const inside = order.slice(next).filter(j => j < /** @type {number} */ (piece.end)),
        spots = inside.map(j => /** @type {number} */ (alive.get(j)))
      if (!spots.length) return
      const end = piece.end,
        ours = (/** @type {number} */ k) => at[k] < 0 || (at[k] >= i && at[k] <= end)
      // פסקה שעברה למקום אחר: המעטפת נשארת סביב הרצף שבו עומד רוב מה שהיה בה, ולא בולעת את מה שביניהם
      const runs = spots
        .sort((a, b) => a - b)
        .reduce((/** @type {number[][]} */ all, k) => {
          const last = all.at(-1)?.at(-1)
          if (last != null && xml.slice(last, k).every((x, n) => ours(last + n))) all.at(-1)?.push(k)
          else all.push([k])
          return all
        }, [])
      const run = runs.reduce((best, r) => (r.length > best.length ? r : best)),
        from = run[0]
      let to = run[run.length - 1]
      // Enter באמצע הפסקה האחרונה: גם החלק השני שלה היה בתוך המעטפת
      if (!NARROW.test(piece.o) && nodes[to].isTextblock && !kept(nodes[to]))
        while (nodes[to + 1]?.isTextblock && at[to + 1] < 0) to++
      const had = list.slice(i, piece.end).filter(x => x.id != null).length,
        whole = had === to - from + 1 && run.length === had
      if (!whole && NARROW.test(piece.o)) return
      before[from] += whole && nodes.slice(from, to + 1).every(kept) ? piece.o : edited(piece.o)
      closes.set(piece.end, to)
    } else if (piece.c != null) {
      const to = closes.get(i)
      if (to != null) after[to] += piece.c
    } else if (piece.x != null) {
      // סימון שאחריו נסגרת מעטפת נשאר בתוכה
      let j = i + 1
      while (list[j]?.x != null) j++
      const ends = list[j]?.c != null && behind != null
      if (ends || ahead == null) after[/** @type {number} */ (behind)] += piece.x
      else before[ahead] += piece.x
    }
  })
  return xml.map((x, k) => before[k] + x + after[k])
}
