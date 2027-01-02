// @ts-check
// ערכות סגנונות, צבעי ערכה, גופני ערכה וריווח פסקאות במסמך Word פתוח. הבחירה נשמרת ב־meta.word.look וממנה נכתב הקובץ (word/wordmode/docLook.js);
// כאן מתעדכן מה ש"עמודים" מציג: הסגנונות, הטקסט והטבלאות שהולכים לפי הערכה. הכול בצעד ביטול אחד
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { b64ToBytes } from '../io/disk.js'
import { zipParts } from '../io/docx/parts.js'
import { styleColors } from '../io/docx/tablelook.js'
import { isShownOnly } from '../doc/lateattrs.js'
import { STYLE_SETS, setFields } from '../doc/stylesets.js'
import { PALETTES, PARA_SPACINGS, wordColors } from '../doc/theme.js'
import { tableFormats } from '../word/wordmode/tableFormat.js'
import { wordContext } from '../word/wordimport.js'
import {
  STYLES,
  THEME,
  fontOf,
  lookStyles,
  movedColor,
  patchTheme,
  slotsOf,
  tablePainter
} from '../word/wordmode/docLook.js'
import { markOwnLook, sourcesOf } from '../word/wordmode/ownLook.js'
import { setLookOf, setStyles } from '../word/wordmode/styleSet.js'
import { editDocument } from './metaedit.js'

/** @typedef {import('../word/wordmode/docLook.js').DocLook} DocLook
 * @typedef {{ WM: any, theme: string, slots: Record<string, string>, para: Map<string, any>, chars: Map<string, any>, tables: Map<string, any> }} Shown */

const parse = xml => new DOMParser().parseFromString(xml, 'application/xml').documentElement

/** מה שהמסמך מציג עם הבחירה הזאת @param {string} theme @param {string} styles @param {DocLook} look @returns {Promise<Shown>} */
async function shownWith(theme, styles, look) {
  const themeNow = theme && patchTheme(theme, look),
    slots = slotsOf(themeNow),
    root = parse(lookStyles(styles, look, slotsOf(theme), slots)),
    WM = await wordContext(async name => (name === THEME && themeNow ? parse(themeNow) : null), root, null),
    para = new Map(),
    chars = new Map(),
    tables = new Map()
  for (const [id, style] of WM.styleMap) {
    const type = style.getAttributeNS(style.namespaceURI, 'type')
    if (type === 'paragraph') {
      const { p, r } = WM.resolve(id)
      para.set(id, WM.toKtavya(id, p, r))
    } else if (type === 'character') chars.set(id, WM.charStyle(id))
    else if (type === 'table') tables.set(id, styleColors(WM.styleMap, id))
  }
  return { WM, theme: themeNow, slots, para, chars, tables }
}

/** מה שהשתנה בין was ל־now, בתוך target. מה שהמשתמש כבר שינה בו נשאר שלו @param {any} target @param {any} was @param {any} now */
function carry(target, was, now) {
  let changed = false
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    const [a, b, own] = [was[key], now[key], target[key]].map(v => JSON.stringify(v ?? null))
    if (a === b) continue
    if (own === a) {
      if (now[key] === undefined) delete target[key]
      else target[key] = now[key]
      changed = true
    } else if (was[key] && now[key] && target[key] && typeof now[key] === 'object')
      changed = carry(target[key], was[key], now[key]) || changed
  }
  return changed
}

const STYLE_ID = /<w:tblStyle\b[^>]*\bw:val="([^"]*)"/
/** @param {any} tr @param {any} pkg @param {Shown} was @param {Shown} now @param {Record<string, string>} first הצבעים שבקובץ
 * @param {string} styles */
function recolor(tr, pkg, was, now, first, styles) {
  let changed = false
  const formats = tableFormats(pkg?.tables)
  const { doc } = tr
  doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      const source = formats(node),
        id = STYLE_ID.exec(source?.pre || '')?.[1],
        face = node.attrs.face && structuredClone(node.attrs.face)
      if (face && id && was.tables.has(id) && carry(face, was.tables.get(id), now.tables.get(id))) {
        tr.setNodeAttribute(pos, 'face', face)
        changed = true
      }
      const [old, next] = [was, now].map(shown => tablePainter(styles, first, shown.slots)(source)?.rows)
      node.forEach((row, rowAt, r) =>
        row.forEach((cell, cellAt, i) => {
          const at = pos + 1 + rowAt + 1 + cellAt,
            pair = name => [old?.[r]?.[name]?.[i], next?.[r]?.[name]?.[i]]
          const [fill, fillNow] = pair('fills')
          if (fill !== fillNow && cell.attrs.background === fill) {
            tr.setNodeAttribute(at, 'background', fillNow)
            changed = true
          }
          const edges = cell.attrs.edges && { ...cell.attrs.edges },
            [lines, linesNow] = pair('edges')
          if (edges && lines && carry(edges, lines, linesNow)) {
            tr.setNodeAttribute(at, 'edges', edges)
            changed = true
          }
        })
      )
    }
    for (const mark of node.marks) {
      const { ref } = mark.attrs,
        type = mark.type.name
      if (!ref || isShownOnly(mark) || (type !== 'color' && type !== 'font')) continue
      let next = null
      if (type === 'color') {
        const color = movedColor(ref, was.slots, now.slots)
        next = color && { color: '#' + color.toLowerCase(), ref }
      } else if (fontOf(was.theme, ref) === mark.attrs.family) next = { family: fontOf(now.theme, ref), ref }
      if (!next?.color && !next?.family) continue
      const made = mark.type.create(next)
      if (made.eq(mark)) continue
      if (node.isText) tr.addMark(pos, pos + node.nodeSize, made)
      else tr.addNodeMark(pos, made)
      changed = true
    }
  })
  return changed
}

/** הערכה והסגנונות כמו שהם בקובץ; '' – אין @param {any} tab */
async function sources(tab) {
  const read = zipParts(b64ToBytes(tab.wordPkg.b64).slice().buffer),
    text = async name => new TextDecoder().decode((await read(name, true)) || new Uint8Array())
  return {
    ...{ theme: await text(THEME), styles: await text(STYLES) },
    notes: { footnote: await text('word/footnotes.xml'), endnote: await text('word/endnotes.xml') }
  }
}
const NO_THEME =
  'בקובץ הזה אין ערכת נושא של Word, ולכן אין בו צבעים וגופנים שמשתנים יחד. אפשר לשנות כל סגנון בניהול הסגנונות.'
/** @param {(look: DocLook) => DocLook} change @param {{ done: string, unseen: string, themed: boolean }} say */
async function setLook(change, { done, unseen, themed }) {
  const { tab } = docState,
    { theme, styles, notes } = await sources(tab)
  if (themed && !theme) return services.toast(NO_THEME)
  if (!styles) return services.toast('בקובץ הזה אין סגנונות, ולכן אין בו מראה אחד לכל המסמך.')
  const before = tab.meta.word.look || {},
    look = change(before),
    [file, was, now] = [
      await shownWith(theme, styles, {}),
      await shownWith(theme, styles, before),
      await shownWith(theme, styles, look)
    ]
  // בזמן הקריאה עברו למסמך אחר, או נבחרה כבר בחירה אחרת
  if (docState.tab !== tab || JSON.stringify(tab.meta.word.look || {}) !== JSON.stringify(before)) return
  let seen = false
  const changed = editDocument((meta, tr) => {
    if (Object.keys(look).length) meta.word.look = look
    else delete meta.word.look
    for (const [list, a, b] of [
      [meta.styles.para, was.para, now.para],
      [meta.styles.wchars, was.chars, now.chars]
    ])
      for (const st of Object.values(list || {}))
        if (st?.word && a.has(st.word)) seen = carry(st, a.get(st.word), b.get(st.word)) || seen
    seen = recolor(tr, tab.wordPkg, was, now, slotsOf(theme), styles) || seen
    markOwnLook(tr, sourcesOf(tab.wordPkg, notes), file, now, meta.styles.para)
  })
  services.toast(!changed ? 'המסמך כבר נראה כך' : (seen ? done : unseen) + ' (Ctrl+Z מבטל)')
  docState.activeView()?.focus()
}

/** ערכת סגנונות שהוחלה לפני כן הולכת מכאן לפי הצבעים או הגופנים שנבחרו @param {DocLook} look @param {'colors' | 'fonts'} kind */
const follow = ({ set }, kind) => (set ? { set: { ...set, [kind]: true } } : {})
/** @param {(typeof PALETTES)[number]} palette */
export const wordPalette = ({ id, name }) =>
  setLook(look => ({ ...look, ...follow(look, 'colors'), colors: { id, name, slots: wordColors(id) } }), {
    done: `צבעי הערכה של המסמך: ${name}`,
    unseen: `צבעי הערכה הוחלפו ל${name}, אבל הטקסט והטבלאות במסמך הזה לא נצבעו לפי הערכה`,
    themed: true
  })
/** @param {string} heading @param {string} body */
export const wordFonts = (heading, body) =>
  setLook(look => ({ ...look, ...follow(look, 'fonts'), fonts: { heading, body } }), {
    done: `גופני הערכה של המסמך: כותרות ${heading}, טקסט ${body}`,
    unseen: 'גופני הערכה הוחלפו, אבל הסגנונות במסמך הזה קובעים גופן בעצמם ולכן המראה לא השתנה',
    themed: true
  })
/** @param {string} id '' – הריווח שהיה בקובץ */
export const wordSpacing = id => {
  const [, name = '', after = 0, line = 1] = PARA_SPACINGS.find(s => s[0] === id) || []
  return setLook(({ spacing, ...look }) => (name ? { ...look, spacing: { id, after, line } } : look), {
    done: name ? `ריווח הפסקאות במסמך: ${name}` : 'ריווח הפסקאות חזר למה שהיה בקובץ',
    unseen: 'הריווח הכללי השתנה, אבל הסגנונות במסמך הזה קובעים ריווח בעצמם ולכן המראה לא השתנה',
    themed: false
  })
}

// ---------- ערכות סגנונות ----------
/** הריווח שנבחר קודם מוחלף בזה של הערכה @param {{ id: string, name: string, look: Record<string, any> }} set */
export const wordSet = ({ id, name, look: fields }) =>
  setLook(
    ({ spacing, ...look }) => ({
      ...look,
      set: { id, name, fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null)) }
    }),
    {
      done: `ערכת הסגנון "${name}" הוחלה על כל המסמך`,
      unseen: `ערכת הסגנון "${name}" נכתבה בקובץ, אבל הסגנונות במסמך הזה נערכו בידיים ולכן המראה לא השתנה`,
      themed: false
    }
  )
export const wordReset = () =>
  setLook(() => ({}), {
    done: 'הסגנונות, הצבעים, הגופנים והריווח חזרו למה שהיה בקובץ',
    unseen: 'הסגנונות, הצבעים, הגופנים והריווח חזרו למה שהיה בקובץ',
    themed: false
  })
/** המראה של הסגנונות במסמך עכשיו, כשדות של ערכה (doc/stylesets.js).
 * @returns {Promise<Record<string, any> | null>} null – אין בקובץ סגנונות, או שבינתיים עברו למסמך אחר */
export async function wordSetFields() {
  const { tab } = docState,
    { theme, styles } = await sources(tab)
  if (!styles) return null
  const { para } = await shownWith(theme, styles, tab.meta.word.look || {})
  if (docState.tab !== tab) return null
  const edited = new Map(Object.values(tab.meta.styles.para).map((/** @type {any} */ st) => [st.word, st])),
    /** @type {Record<string, any>} */
    found = {}
  for (const [path, id] of Object.entries(setStyles(styles)))
    for (const [key, value] of Object.entries(setLookOf(edited.get(id) || para.get(id), path.startsWith('heading'))))
      found[`${path}.${key}`] = value
  for (const like of ['dibur', 'seif', 'summary'])
    for (const [path, value] of Object.entries(found))
      if (path.startsWith('para.body.')) found[path.replace('body', like)] = value
  const font = found['para.body.font'],
    lookAt = path => path.slice(0, path.lastIndexOf('.')),
    known = new Set(Object.keys(found).map(lookAt))
  // סגנון שאין בקובץ נראה כמו בחיבור חדש, בגופן של הטקסט
  for (const [path, value] of Object.entries(setFields(STYLE_SETS[0])))
    if (!known.has(lookAt(path))) found[path] = path.endsWith('.font') ? font || value : value
  if (font) found['para.summary.align'] = 'center'
  return found
}
