// @ts-check
// הלשונית "כותרות" של טופס העיצוב המשותף: הסגנון של כל רמה (styles.heading). שינוי נוגע בשדה אחד, ברמה אחת
import { HEADING_DECOS } from '../../../doc/model.js'
import { START_ON } from '../../../doc/pagerules.js'
import { HEADING_FORMATS } from '../../../util.js'

/** שדה בטופס ← שדה בסגנון הכותרת @type {Record<string, string>} */
const STYLE = {
  font: 'font',
  size: 'size',
  num: 'num',
  deco: 'deco',
  align: 'align',
  start: 'startOn',
  drop: 'dropTop'
}
const ALIGNS = [
  ['center', 'במרכז'],
  ['right', 'בימין'],
  ['left', 'בשמאל'],
  ['justify', 'לשני הצדדים']
]

/** @param {any} meta */
export function headsTab(meta) {
  const styles = () => meta.styles.heading,
    // מה שלא נקבע בסגנון בא מ"פתיחת פרק" של החיבור, כמו ב־openingDrops (doc/pagerules.js)
    drop = (/** @type {number} */ level) => {
      const all = meta.layout.chapterStart || {}
      return styles()[level].dropTop ?? (level <= (all.level || 1) ? all.drop : 0) ?? 0
    }
  return {
    get values() {
      const heads = Object.entries(styles()).map(([level, st]) => [
        level,
        {
          ...{ font: st.font || '', size: st.size, num: st.num || 'none', deco: st.deco || 'plain' },
          ...{ align: st.align || 'center', start: st.startOn || '', drop: drop(+level) }
        }
      ])
      return { heads: Object.fromEntries(heads) }
    },
    assign() {},
    /** @param {number} level @param {string} k @param {any} x */
    setHead(level, k, x) {
      const st = styles()[level]
      if (k === 'start' && !x) delete st.startOn
      else st[STYLE[k]] = x
    },
    get parts() {
      const used = Object.values(styles()).some(st => st.num === 'hier')
      return {
        DECOS: Object.entries(HEADING_DECOS),
        HEAD_ALIGNS: ALIGNS,
        STARTS: START_ON,
        HEAD_NUMS: Object.entries(HEADING_FORMATS)
          .filter(([k]) => k !== 'custom' && (k !== 'hier' || used))
          .map(([k, f]) => [k, f.name]),
        CUSTOM_NUM: HEADING_FORMATS.custom.name,
        /** @param {string} k */
        locked: k =>
          k === 'headNum' && meta.styles.headingNumbering?.hier ? 'בחיבור נבחר מספור היררכי לכל הכותרות' : ''
      }
    }
  }
}
