// @ts-check
// הכותרות ומספרי העמודים של כל מקטע ב־Word → הגדרות העמוד של החיבור (לפי המקטע הראשון), וכותרות משלו למקטע ששונה מקודמו
import { zoneKey } from '../../doc/headers.js'
import { formatOfWord } from '../../doc/pagenumbers.js'
import { readZones } from './headzones.js'
import { attr, child, isOn, word } from './parts.js'
import { R_NS } from '../ooxml.js'

/** @type {[string, 'odd' | 'even' | 'first'][]} */
const TYPES = [
  ['default', 'odd'],
  ['even', 'even'],
  ['first', 'first']
]
export const HEAD_CUT =
  'בכותרת עליונה או תחתונה אחת לפחות יש יותר משלוש שורות, או כמה תמונות באותו מקום. השורות והתמונות הנוספות לא הומרו.'
const NUMBER = /(עמוד )?\{עמוד\}( מתוך \{עמודים\})?/g

async function relations(read, path) {
  const out = new Map(),
    rels = read.has(path) ? await read(path) : null
  for (const r of rels?.children || []) {
    const to = (r.getAttribute('Target') || '').replace(/^(\/|\.\/)/, '')
    out.set(r.getAttribute('Id'), to.startsWith('word/') ? to : 'word/' + to)
  }
  return out
}

/** @param {any} read zipParts @param {Element} main @param {Element[]} sects @param {Element | null} settings
 * @param {any} saved layout.page שרושם שמר בקובץ, או null
 * @param {(sect: Element) => boolean} bare דף שער: הכותרות הריקות שלו אינן של החיבור
 * @param {() => void} [missing] נקראת כשתמונה בכותרת לא תוצג
 * @param {() => void} [cut] נקראת כשחלק מהכותרת לא נכנס
 * @returns {Promise<{ page: any, sections: any[] }>} page – null כשאין מה לשנות; sections – מאפיינים לכל מקטע, לפי הסדר */
export async function readHeads(
  read,
  main,
  sects,
  settings,
  saved,
  bare = () => false,
  missing = undefined,
  cut = undefined
) {
  const rels = await relations(read, 'word/_rels/document.xml.rels'),
    diff = isOn(child(settings, 'evenAndOddHeaders')),
    /** @type {Map<string, any>} */
    parts = new Map()
  const partOf = async path => {
    if (!path || !read.has(path)) return null
    if (!parts.has(path)) {
      const own = await relations(read, path.replace(/([^/]+)$/, '_rels/$1.rels'))
      const bytes = async rid => {
        const file = own.get(rid)
        return file && read.has(file) ? { bytes: await read(file, true), path: file } : null
      }
      parts.set(path, await readZones(await read(path), bytes, missing, cut))
    }
    return parts.get(path)
  }
  // כותרת שחסרה במקטע היא של המקטע הקודם ("קישור לקודם")
  /** @type {Record<string, string>} */
  let refs = {}
  const all = []
  for (const s of sects) {
    refs = { ...refs }
    for (const e of s.children) {
      const part = word(e, 'headerReference') ? 'top' : word(e, 'footerReference') ? 'bottom' : ''
      if (part) refs[part + '.' + attr(e, 'type')] = rels.get(e.getAttributeNS(R_NS, 'id')) || ''
    }
    all.push(await headsOf(refs, isOn(child(s, 'titlePg')), diff, partOf))
  }
  /** @type {any[]} */
  const sections = sects.map((s, i) => numbering(child(s, 'pgNumType'), sects[0], saved, i))
  const opens = sects.findIndex(s => !bare(s)),
    lead = all[opens]
  if (!lead) return { page: null, sections }
  let page = null
  if (!saved) page = { ...(lead.any ? asPage(lead) : {}), ...wholeNumbering(sects[0], lead.any) }
  // קובץ של רושם: ההגדרות שמורות בו, אלא אם הכותרת שונתה ב־Word
  else if (saved.hfZones && !sameText(lead, saved)) page = asPage(lead, saved)
  for (let i = opens + 1, base = lead; i < all.length; i++) {
    const own = all[i]
    if (bare(sects[i]) || JSON.stringify(own) === JSON.stringify(base)) continue
    if (textOf(own) === textOf(base, NUMBER)) sections[i].pnHide = true
    else {
      sections[i].hf = asSection(own, saved?.hfSize)
      base = own
    }
  }
  return { page, sections }
}

// without – מה להתעלם ממנו
const textOf = (h, without = /$^/) =>
  JSON.stringify([h.zones, h.first, h.diff], (_, v) => (typeof v === 'string' ? v.replace(without, '').trim() : v))
/** הכותרות של מקטע אחד. any – יש בהן משהו */
async function headsOf(refs, titled, diff, partOf) {
  const zones = { top: {}, bottom: {} },
    looks = {},
    pics = {},
    sizes = []
  let any = false,
    rule = false
  for (const part of /** @type {('top' | 'bottom')[]} */ (['top', 'bottom']))
    for (const [type, kind] of TYPES) {
      if ((kind === 'even' && !diff) || (kind === 'first' && !titled)) continue
      const got = await partOf(refs[part + '.' + type])
      zones[part][kind] = got?.zones || ['', '', '']
      if (!got) continue
      any ||= got.zones.some(Boolean) || got.pics.some(Boolean)
      if (part === 'top') rule ||= got.rule
      got.looks.forEach((look, i) => {
        if (Object.keys(look).length) looks[zoneKey(part, kind, i)] = look
        if (look.size && got.zones[i]) sizes.push(look.size)
      })
      got.pics.forEach((pic, i) => pic && (pics[zoneKey(part, kind, i)] = pic))
    }
  return { any, zones, looks, pics, rule, first: titled && hasFirst(refs), diff, size: common(sizes) }
}
const hasFirst = refs => !!(refs['top.first'] || refs['bottom.first'] || refs['top.default'] || refs['bottom.default'])
const common = list => [...list].sort((a, b) => list.filter(x => x === b).length - list.filter(x => x === a).length)[0]

/** רק מה ששונה מהגודל הרגיל של הכותרות נשמר כעיצוב של אזור */
function zonesOf(h, size) {
  const looks = Object.fromEntries(
    Object.entries(h.looks).flatMap(([key, { size: own, ...look }]) => {
      const kept = own && own !== size ? { ...look, size: own } : look
      return Object.keys(kept).length ? [[key, kept]] : []
    })
  )
  return {
    ...h.zones,
    ...(Object.keys(looks).length ? { looks } : {}),
    ...(Object.keys(h.pics).length ? { pics: h.pics } : {})
  }
}
const variants = h => ({ hdrDiffOddEven: h.diff, hdrFirst: h.first, headerRule: h.rule })
const asSection = (h, size) => ({ hfZones: zonesOf(h, size || h.size || 10), ...variants(h) })
const asPage = (h, saved) => {
  const size = saved ? saved.hfSize || 10 : h.size
  return { hfZones: zonesOf(h, size), ...variants(h), ...(size && size !== 10 ? { hfSize: size } : {}), heads: true }
}

/** אותן כותרות, בלי להבדיל בין שדות שנראים אותו דבר ב־Word. במסמך בלי כותרת 1 {פרק} נכתב כשם החיבור (docxzones.js) @param {any} h @param {any} P */
function sameText(h, P) {
  const plain = t =>
    String(t || '')
      .replace(/\{כותרת 1\}/g, '{פרק}')
      .replace(/[ \t]+/g, ' ')
      .trim()
  return ['top', 'bottom'].every(part =>
    Object.entries(h.zones[part]).every(([kind, zones]) =>
      zones.every((t, i) => {
        const own = plain(P.hfZones[part]?.[kind]?.[i])
        return plain(t) === own || plain(t) === own.replaceAll('{פרק}', '{שם}')
      })
    )
  )
}

// ---------- מספרי העמודים ----------
/** @param {Element | undefined} type w:pgNumType של מקטע i */
function numbering(type, first, saved, i) {
  if (!i) return {}
  const fmt = formatOfWord(attr(type, 'fmt') || 'decimal'),
    start = attr(type, 'start'),
    base = saved ? saved.pageNumFmt || 'heb' : formatOfWord(attr(child(first, 'pgNumType'), 'fmt') || 'decimal')
  return {
    // לדף הגמרא אין צורה משלו ב־Word, והוא נכתב באותיות
    ...(fmt && fmt !== base && !(base === 'daf' && fmt === 'heb') ? { pnFmt: fmt } : {}),
    ...(start != null && start !== '' && +start >= 0 ? { pnStart: +start } : {})
  }
}
function wholeNumbering(sect, heads) {
  const type = child(sect, 'pgNumType'),
    start = +(attr(type, 'start') || 0),
    chapter = +(attr(type, 'chapStyle') || 0),
    sep = { period: '.', colon: ':', enDash: '–', emDash: '–' }[attr(type, 'chapSep') || ''] || '-'
  if (!heads && !type) return {}
  return {
    pageNumFmt: formatOfWord(attr(type, 'fmt') || 'decimal') || 'num',
    ...(start > 1 ? { firstPage: start } : {}),
    ...(chapter === 1 || chapter === 2 ? { pageNumChap: chapter, pageNumSep: sep } : {})
  }
}
