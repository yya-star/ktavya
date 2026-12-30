// @ts-check
// המראה של תוכן העניינים ושל רשימת האיורים: המוליך לפני מספר העמוד, מספר צמוד לטקסט, מסגרת, והעיצוב של כל רמה.
// כאן גם בניית השורות, אחת לכל המנועים, לעורך ולייצוא. הרשומות עצמן – doc/tocentries.js.

export const MAX_LEVEL = 4
/** @type {Array<[string, string]>} */
export const LEADERS = [
  ['dot', 'נקודות'],
  ['dash', 'מקפים'],
  ['line', 'קו'],
  ['none', 'בלי']
]
/** @typedef {{ indent?: number, bold?: boolean, italic?: boolean, size?: number }} LevelLook
 * indent – הזחה ב־em; size – אחוז מגודל הטקסט */

/** המוליך בפועל: dots:false הוא "בלי", כמו בקבצים ישנים @param {any} a */
export const leaderOf = a =>
  a.dots === false ? 'none' : LEADERS.some(l => l[0] === a.leader) ? /** @type {string} */ (a.leader) : 'dot'

const within = (v, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : undefined)
/** @param {any} levels @returns {LevelLook[] | null} */
export function cleanLevelLooks(levels) {
  if (!Array.isArray(levels)) return null
  const out = levels.slice(0, MAX_LEVEL).map(l => {
    /** @type {LevelLook} */
    const o = {},
      indent = within(l?.indent, 0, 10),
      size = within(l?.size, 50, 200)
    if (indent != null) o.indent = indent
    if (size != null) o.size = size
    if (typeof l?.bold === 'boolean') o.bold = l.bold
    if (typeof l?.italic === 'boolean') o.italic = l.italic
    return o
  })
  return out.some(o => Object.keys(o).length) ? out : null
}
/** ההזחה הרגילה של רמה (styles/03-editor.css) @param {number} level */
export const usualIndent = level => (level - 1) * 1.2

/** מראות מוכנים: הערכים שהם קובעים. מה שלא כתוב חוזר לברירת המחדל
 * @type {Array<{ id: string, name: string, attrs: Record<string, any> }>} */
export const TOC_LOOKS = [
  { id: 'framed', name: 'במסגרת', attrs: {} },
  { id: 'clean', name: 'נקי', attrs: { frame: false } },
  {
    id: 'bold',
    name: 'פרקים מודגשים',
    attrs: { frame: false, levels: [{ bold: true }, { indent: 1.5 }, { indent: 3 }, { indent: 4.5, size: 92 }] }
  },
  { id: 'dashes', name: 'מקפים', attrs: { frame: false, leader: 'dash' } },
  {
    id: 'lines',
    name: 'קו עד המספר',
    attrs: { frame: false, leader: 'line', levels: [{ bold: true, size: 108 }, { indent: 1.2 }, { indent: 2.4 }] }
  },
  {
    id: 'airy',
    name: 'בלי מוליך',
    attrs: { frame: false, dots: false, levels: [{ bold: true }, { indent: 1.2, italic: true }, { indent: 2.4 }] }
  },
  { id: 'inline', name: 'מספר צמוד', attrs: { frame: false, inline: true } }
]
/** המאפיינים שמראה מוכן קובע, עם ערך לכולם */
export const LOOK_DEFAULTS = { dots: true, leader: null, inline: false, frame: true, levels: null }
/** @param {string} id */
export const lookAttrs = id => ({ ...LOOK_DEFAULTS, ...TOC_LOOKS.find(l => l.id === id)?.attrs })
/** המראה המוכן שהבלוק נראה כמוהו @param {any} a */
export const lookOfToc = a =>
  TOC_LOOKS.find(l =>
    Object.entries(lookAttrs(l.id)).every(([k, v]) => JSON.stringify(a[k] ?? null) === JSON.stringify(v))
  )?.id || ''

/** המחלקות והסגנון של הבלוק עצמו. בסגנון ולא ב־data, כדי שמנוע השורות ימדוד אותם. המראה הראשון הוא של חיבורים קיימים,
 * ונשאר בגופן שהיה; השאר בגופן של הטקסט @param {any} a */
export const tocShell = a => ({
  class:
    'toc' +
    (a.inline ? ' toc-inline' : '') +
    (a.of ? ' toc-of' : '') +
    (lookOfToc(a) === 'framed' && !a.of ? '' : ' doc-font'),
  ...(a.frame === false ? { style: 'border:0;padding:0' } : {})
})

/** @param {LevelLook | undefined} look */
export function levelCss(look) {
  const css = []
  if (look?.indent != null) css.push(`padding-inline-start:${look.indent}em`)
  if (look?.size != null) css.push(`font-size:${look.size}%`)
  if (look?.bold != null) css.push('font-weight:' + (look.bold ? 700 : 400))
  if (look?.italic != null) css.push('font-style:' + (look.italic ? 'italic' : 'normal'))
  return css.join(';')
}

const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text })

/** הבלוק עם השורות שלו; מספרי העמודים מתמלאים אחרי העימוד (.tocp)
 * @param {any} a מאפייני הצומת @param {import('./tocentries.js').TocEntry[]} entries @returns {HTMLElement} */
export function tocDOM(a, entries) {
  const { class: cls, style } = tocShell(a),
    box = make('div', cls),
    looks = cleanLevelLooks(a.levels) || []
  if (style) box.style.cssText = style
  box.dataset.bid = a.id
  box.append(make('div', 'toc-title', a.title || (a.of ? '' : 'תוכן העניינים')))
  const leader = leaderOf(a)
  for (const e of entries) {
    const row = make('div', 'toc-row toc-l' + e.level),
      css = levelCss(looks[e.level - 1])
    row.dataset.target = e.id
    if (css) row.style.cssText = css
    row.append(make('span', 'toc-t', e.text))
    if (a.pages !== false) {
      const page = make('span', 'tocp', '000')
      page.dataset.target = e.id
      if (!a.inline)
        row.append(make('span', 'toc-dots' + { dot: '', none: ' nodots', dash: ' dash', line: ' line' }[leader]))
      row.append(page)
    }
    box.append(row)
  }
  return box
}
