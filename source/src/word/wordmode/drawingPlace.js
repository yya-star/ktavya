// @ts-check
// המקום, הגודל והגלישה של ציור או תמונה במסמך Word פתוח. בצומת (place) שמור רק מה שהמשתמש קבע, ובשמירה הוא נכנס ל־XML
// המקורי: התמונה, הטקסט והעיצוב שבתוכו נשארים כמו שהיו. מקום נמדד בנקודות, מתחילת הטור ומהפסקה שהציור מעוגן בה.
const EMU = 12700
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'

/** @typedef {'inline' | 'square' | 'topBottom' | 'behind' | 'front' | 'tight'} Wrap */
/** @typedef {{ wrap?: Wrap, x?: number, y?: number, w?: number, h?: number, side?: 'right' | 'left' }} Place
 * side – הצד שבו הציור נראה בדפי הכתיבה. הוא לא נכתב לקובץ */

/** @param {Element | null | undefined} el @param {string} name */
const child = (el, name) => el && [...el.children].find(c => c.localName === name)

/** קטע XML בלי ההצהרות של המסמך @param {string} raw */
function parse(raw) {
  const names = [...new Set([...raw.matchAll(/[<\s/]([\w.-]+):[\w.-]+/g)].map(m => m[1]))].filter(n => !/^xml/.test(n)),
    own = names.filter(n => !raw.includes(`xmlns:${n}=`)),
    doc = new DOMParser().parseFromString(
      `<x ${own.map(n => `xmlns:${n}="${n === 'wp' ? WP : 'urn:' + n}"`).join(' ')}>${raw}</x>`,
      'application/xml'
    )
  return doc.getElementsByTagName('parsererror').length ? null : { root: doc.documentElement, own }
}

/** בתוך החלופה שהקובץ מחזיק לתוכנות ישנות @param {Element} el */
function inOld(el) {
  for (let at = el.parentElement; at; at = at.parentElement) if (at.localName === 'Fallback') return true
  return false
}
/** הציור עצמו, ולא ציור שבתוך תיבת הטקסט שלו @param {Element} root */
const frameIn = root => {
  const frames = [...root.getElementsByTagName('*')].filter(
      e => /^(inline|anchor)$/.test(e.localName) && e.parentElement?.localName === 'drawing' && !inOld(e)
    ),
    outer = frames.filter(f => !frames.some(g => g !== f && g.contains(f)))
  return outer.length === 1 ? outer[0] : null
}

/** @param {Element} frame @returns {Wrap} */
function wrapOf(frame) {
  if (frame.localName === 'inline') return 'inline'
  const has = (/** @type {string} */ name) => !!child(frame, name)
  if (has('wrapSquare')) return 'square'
  if (has('wrapTopAndBottom')) return 'topBottom'
  if (has('wrapTight') || has('wrapThrough')) return 'tight'
  return /^(1|true|on)$/.test(frame.getAttribute('behindDoc') || '') ? 'behind' : 'front'
}

/** הגלישה של הציור, או null כשאי אפשר לשנות אותו כאן (ציור במבנה ישן, או כמה ציורים יחד)
 * @param {string} raw @returns {Wrap | null} */
export function drawingWrap(raw) {
  const frame = raw && frameIn(parse(raw)?.root || document.createElement('x'))
  return frame ? wrapOf(frame) : null
}

const WRAPS = { square: 'wrapSquare', topBottom: 'wrapTopAndBottom', behind: 'wrapNone', front: 'wrapNone' }

/** @param {string} raw @param {Place | null | undefined} place @returns {string} */
export function placeDrawing(raw, place) {
  const at = place && Object.keys(place).length ? parse(raw) : null,
    found = at && frameIn(at.root)
  if (!at || !found || !place) return raw
  const { root, own } = at,
    made = (/** @type {string} */ name, /** @type {Record<string, any>} */ attrs = {}) => {
      const el = root.ownerDocument.createElementNS(WP, 'wp:' + name)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
      return el
    }
  let frame = found
  const was = wrapOf(frame),
    wrap = place.wrap || was
  if ((wrap === 'inline') !== (was === 'inline')) frame = reframe(frame, wrap === 'inline' ? 'inline' : 'anchor', made)
  if (wrap !== was && wrap !== 'inline' && wrap !== 'tight') {
    for (const c of [...frame.children]) if (/^wrap/.test(c.localName)) c.remove()
    const before = child(frame, 'effectExtent') || child(frame, 'extent')
    before?.after(made(WRAPS[wrap], wrap === 'square' ? { wrapText: 'bothSides' } : {}))
    frame.setAttribute('behindDoc', wrap === 'behind' ? '1' : '0')
  }
  if (wrap !== 'inline') {
    frame.setAttribute('simplePos', '0')
    if (place.x != null) move(frame, 'positionH', 'column', place.x, made)
    if (place.y != null) move(frame, 'positionV', 'paragraph', place.y, made)
  }
  if (place.w && place.h) resize(frame, Math.round(place.w * EMU), Math.round(place.h * EMU))
  // החלופה לתוכנות ישנות מראה את המקום הקודם
  for (const old of [...root.getElementsByTagName('*')])
    if (old.localName === 'Fallback' && old.parentElement?.contains(frame)) old.remove()
  const text = [...root.childNodes].map(n => new XMLSerializer().serializeToString(n)).join('')
  // ההצהרות שנוספו לקריאה אינן שייכות לקובץ
  return own.reduce((xml, n) => xml.replace(new RegExp(` xmlns:${n}="${n === 'wp' ? WP : 'urn:' + n}"`, 'g'), ''), text)
}

/** @param {Element} old @param {'inline' | 'anchor'} name @param {(name: string, attrs?: any) => Element} made */
function reframe(old, name, made) {
  const gaps = Object.fromEntries(
      ['distT', 'distB', 'distL', 'distR'].map(k => [
        k,
        old.getAttribute(k) || (name === 'anchor' && /[LR]/.test(k) ? 114300 : 0)
      ])
    ),
    frame = made(
      name,
      name === 'inline'
        ? gaps
        : {
            ...gaps,
            simplePos: 0,
            relativeHeight: 251658240,
            behindDoc: 0,
            locked: 0,
            layoutInCell: 1,
            allowOverlap: 1
          }
    )
  if (name === 'anchor') {
    frame.append(made('simplePos', { x: 0, y: 0 }))
    for (const [part, from] of [
      ['positionH', 'column'],
      ['positionV', 'paragraph']
    ])
      move(frame, part, from, 0, made)
  }
  const keep = /^(extent|effectExtent|docPr|cNvGraphicFramePr|graphic)$/
  frame.append(...[...old.children].filter(c => keep.test(c.localName)))
  old.replaceWith(frame)
  return frame
}

/** @param {Element} frame @param {string} name @param {string} from @param {number} pt @param {(name: string, attrs?: any) => Element} made */
function move(frame, name, from, pt, made) {
  const spot = made(name, { relativeFrom: from }),
    offset = made('posOffset'),
    old = [...frame.getElementsByTagName('*')].find(e => e.localName === name),
    // wp14:pctPosHOffset בא בתוך AlternateContent, וכולו מוחלף
    whole = old && [...frame.children].find(c => c === old || c.contains(old))
  offset.textContent = String(Math.round(pt * EMU))
  spot.append(offset)
  if (whole && !/^graphic$/.test(whole.localName)) whole.replaceWith(spot)
  else {
    const after = child(frame, 'positionH') || child(frame, 'simplePos')
    if (after) after.after(spot)
    else frame.prepend(spot)
  }
}

/** @param {Element} frame @param {number} cx @param {number} cy */
function resize(frame, cx, cy) {
  const extent = child(frame, 'extent')
  extent?.setAttribute('cx', String(cx))
  extent?.setAttribute('cy', String(cy))
  // גודל באחוזים מהעמוד היה גובר על הגודל החדש
  for (const c of [...frame.children]) if (/^sizeRel[HV]$/.test(c.localName)) c.remove()
  const data = child(child(frame, 'graphic'), 'graphicData'),
    shape = data?.firstElementChild,
    props = child(shape, 'spPr') || child(shape, 'grpSpPr'),
    size = child(child(props, 'xfrm'), 'ext')
  size?.setAttribute('cx', String(cx))
  size?.setAttribute('cy', String(cy))
}
