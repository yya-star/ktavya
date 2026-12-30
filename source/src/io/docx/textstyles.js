// @ts-check
// סגנונות תו של Word ← סגנונות הטקסט של רושם (doc/textstyles.js), עם ההגדרות של הסגנונות שהם מבוססים עליהם
import { schema } from '../../doc/schema.js'
import { WORD_FONTS } from '../wordfonts.js'
import { TEXT_STYLE } from '../export/docxtextstyles.js'
import { attr, child } from './parts.js'

// סגנונות של מנגנונים אחרים (ציוני הערות, קישורים, הערות מגיה), שאינם עיצוב של הכותב
const SKIP =
  /^(default paragraph font|(foot|end)note reference|annotation reference|hyperlink|followedhyperlink|page number|line number|placeholder text)$/i

/** @param {Map<any, any>} styleMap @param {any} ktMeta ההגדרות של רושם שבקובץ, אם יצא ממנו */
export function textStyleReader(styleMap, ktMeta) {
  /** @type {Record<string, any>} */
  const found = {}
  const known = ktMeta?.styles?.wchars || {},
    ids = new Map()
  const nameOf = sid => attr(child(styleMap.get(sid), 'name'), 'val') || sid

  function define(sid) {
    /** @type {any} */
    const st = { name: nameOf(sid) }
    const chain = []
    for (let s = styleMap.get(sid); s && !chain.includes(s); s = styleMap.get(attr(child(s, 'basedOn'), 'val')))
      chain.unshift(s)
    const flag = (rp, ...tags) => {
      const n = tags.map(t => child(rp, t)).find(Boolean)
      return n ? !['0', 'false', 'off', 'none'].includes(attr(n, 'val')) : null
    }
    for (const s of chain) {
      const rp = child(s, 'rPr'),
        f = child(rp, 'rFonts'),
        size = attr(child(rp, 'szCs'), 'val') || attr(child(rp, 'sz'), 'val'),
        color = attr(child(rp, 'color'), 'val')
      const got = {
        font: f && (attr(f, 'cs') || attr(f, 'ascii') || attr(f, 'hAnsi')),
        size: size ? +size / 2 : null,
        bold: flag(rp, 'bCs', 'b'),
        italic: flag(rp, 'iCs', 'i'),
        underline: flag(rp, 'u'),
        color: /^[0-9a-f]{6}$/i.test(color || '') && !/^0{6}$/.test(color) ? '#' + color.toLowerCase() : null
      }
      for (const [k, v] of Object.entries(got)) if (v != null) st[k] = v
    }
    return st
  }

  return {
    found,
    /** הסימון של ריצה, או null @param {any} props w:rPr */
    markOf(props) {
      const sid = attr(child(props, 'rStyle'), 'val')
      const style = sid && styleMap.get(sid)
      if (!style || attr(style, 'type') !== 'character' || SKIP.test(nameOf(sid)) || /^KtavyaRef_/.test(sid))
        return null
      if (!ids.has(sid)) {
        const own = sid.startsWith(TEXT_STYLE) ? sid.slice(TEXT_STYLE.length) : '',
          st = define(sid)
        let id = own && known[own] ? own : ''
        // גופן שהוחלף ביציאה ל־Word חוזר לגופן של רושם; כל שינוי אחר שנעשה ב־Word נשמר
        if (id && st.font && WORD_FONTS[known[id].font] === st.font) st.font = known[id].font
        for (let n = 1; !id; n++) if (!known['t' + n] && !found['t' + n]) id = 't' + n
        found[id] = st
        ids.set(sid, id)
      }
      return schema.marks.wchar.create({ id: ids.get(sid) })
    }
  }
}
