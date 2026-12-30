// יחידות הזרימה בעימוד: כל קטע מחזיק טווח חצי־פתוח בצומת המקור שלו,
// והסמן מתקדם רק אחרי שהקטע המעוצב נכנס בפועל.
import { measureIndent, typeset } from '../typography.js'

export const elem = (tag, cls, text) => {
  const e = document.createElement(tag)
  e.className = cls
  if (text != null) e.textContent = text
  return e
}
export const px = n => n + 'px'
// קטעים ארוכים (הגדרה ב"למפתחים", layout/adaptive.js): רווח ברוחב אפס הוא נקודת חיתוך, ורצף ארוך בלי רווח
// נחתך בין אותיות (לא לפני ניקוד וטעמים) – אחרת קטע כזה גבוה מעמוד לא נכנס לשום עמוד
export const cutOpts = { long: true }
const LONG_RUN = 40
/** רשימה או ציטוט: נחתכים בתוך הפסקאות שלהם וביניהן */
export const isNested = node => cutOpts.long && /list|blockquote/.test(node.type.name)
function nestedBoundaries(node) {
  const ends = [0]
  node.descendants((c, pos) => {
    if (c.type.name !== 'table' && !c.isTextblock && !c.isLeaf) return true
    if (c.isTextblock) for (const e of boundaries(c).slice(1, -1)) ends.push(pos + 1 + e)
    // אחרי הסגירה של כל מה שנגמר כאן, כדי שההמשך לא יתחיל בפסקה ריקה
    let at = node.resolve(pos + c.nodeSize)
    while (at.depth && at.parentOffset === at.parent.content.size) at = node.resolve(at.after())
    ends.push(at.pos)
    return false
  })
  ends.push(Math.max(1, node.content.size))
  return [...new Set(ends)]
}
export function boundaries(node) {
  // טבלה מתפצלת אוטומטית בין שורות
  if (node.type.name === 'table' && node.childCount > 1) {
    const ends = [0]
    node.forEach((row, offset) => ends.push(offset + row.nodeSize))
    return ends
  }
  if (isNested(node)) return nestedBoundaries(node)
  if (!node.inlineContent) return [0, Math.max(1, node.content.size)]
  const ends = [0]
  node.forEach((c, offset) => {
    if (c.isText) {
      if (!cutOpts.long) for (const m of c.text.matchAll(/\s+/gu)) ends.push(offset + m.index + m[0].length)
      else
        for (const m of c.text.matchAll(/[^\s\u200b]+|[\s\u200b]+/gu)) {
          if (/^[\s\u200b]/u.test(m[0])) ends.push(offset + m.index + m[0].length)
          else if (m[0].length > LONG_RUN)
            for (let i = 1; i < m[0].length; i++) if (!/\p{M}/u.test(m[0][i])) ends.push(offset + m.index + i)
        }
    } else if (c.type.name === 'hard_break') ends.push(offset + c.nodeSize)
  })
  ends.push(Math.max(1, node.content.size))
  return [...new Set(ends)]
}
export class Stream {
  constructor(records) {
    this.records = records
    this.i = 0
    this.k = 0
    this.stop = records.length
  }
  static widows = 2
  noWidow(item, host, draw, frag, k) {
    const ends = item.ends,
      last = ends.length - 1,
      W = Stream.widows
    const rest = item.render(ends[k], ends[last])
    rest.style.visibility = 'hidden'
    host.append(rest)
    typeset(rest)
    const left = countLines(rest)
    rest.remove()
    if (left >= W) return k
    const have = countLines(frag()),
      target = have - (W - left)
    if (target < W) return k
    let lo = this.k + 1,
      hi = k - 1,
      best = null
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      draw(mid)
      if (countLines(frag()) <= target) {
        best = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    if (best == null) {
      draw(k)
      return k
    }
    draw(best)
    return best
  }
  get pending() {
    return this.i < Math.min(this.stop, this.records.length)
  }
  fork() {
    const s = new Stream(this.records)
    s.i = this.i
    s.k = this.k
    s.stop = this.stop
    return s
  }
  // מטמון מדידות לעימוד אחד: לכל רשומה, נקודת התחלה ורוחב נתיב – הגובה המלא, ולכל טווח של מקום פנוי
  // נקודת החיתוך שנמצאה. ניסיונות חוזרים של אותו עמוד (ושל עמודים ברוחב זהה) לא מודדים שוב.
  static cache = null
  // שורות פתיחה (lineLimit): התוצאה נשמרת לפי מצב הזרם, הרוחב והגבול, ומשוחזרת בלי מדידה
  // top0: ראש הנתיב (כשהנתיב ריק וידוע מראש) – חוסך מדידה; this.tail: התחתית אחרי הצריכה
  consume(host, limit, ledger, lineLimit = Infinity, top0 = null, wkey = null) {
    if (!Number.isFinite(lineLimit) || !Stream.cache) return this.consumeRaw(host, limit, ledger, lineLimit, top0, wkey)
    let id = Stream.ids.get(this.records)
    if (!id) {
      id = Stream.ids.size + 1 + 'r' + Math.random()
      Stream.ids.set(this.records, id)
    }
    const key =
      'L|' +
      id +
      '|' +
      this.i +
      '|' +
      this.k +
      '|' +
      this.stop +
      '|' +
      (wkey ?? getComputedStyle(host).width) +
      '|' +
      lineLimit +
      '|' +
      limit
    const hit = Stream.cache.get(key)
    if (hit) {
      for (const [i, a, z] of hit.pieces) {
        const item = this.records[i],
          el = item.render(item.ends[a], item.ends[z])
        host.append(el)
        typeset(el)
        ledger.push([item.key, item.ends[a], item.ends[z]])
      }
      this.i = hit.i
      this.k = hit.k
      return hit.pieces.length
    }
    const at = ledger.length,
      i0 = this.i,
      k0 = this.k
    const n = this.consumeRaw(host, limit, ledger, lineLimit, top0)
    // מתרגמים את הרישום לאינדקסים של נקודות חיתוך
    const pieces = []
    let i = i0,
      k = k0
    for (const [key, from, to] of ledger.slice(at)) {
      while (this.records[i].key !== key) {
        i++
        k = 0
      }
      const ends = this.records[i].ends,
        z = ends.indexOf(to)
      pieces.push([i, ends.indexOf(from), z])
      k = z
    }
    Stream.cache.set(key, { pieces, i: this.i, k: this.k })
    return n
  }
  static ids = new WeakMap()

  // מוסיף לנתיב כמה שיותר ביאורים ברצף שלמים מהמקום הנוכחי, כל עוד fits(): קבוצות שגדלות פי 2, ובקבוצה שחורגת –
  // חיפוש בינארי. הביאורים שבנתיב הם תמיד התחלה רציפה של הרשימה. מחזיר כמה נכנסו
  gallop(lane, fits, ledger) {
    const stop = Math.min(this.stop, this.records.length),
      els = [],
      show = count => {
        for (let x = els.length - 1; x >= count; x--) if (els[x].isConnected) els[x].remove()
        for (let x = 0; x < count; x++) if (!els[x].isConnected) lane.append(els[x])
      }
    let good = 0,
      size = 1
    for (;;) {
      const at = this.i + els.length
      let added = 0
      for (; added < size && at + added < stop && this.records[at + added].runIn; added++) {
        const r = this.records[at + added],
          el = r.render(r.ends[at + added === this.i ? this.k : 0], r.ends.at(-1))
        lane.append(el)
        typeset(el)
        els.push(el)
      }
      if (!added) break
      if (fits()) {
        good = els.length
        if (added < size) break
        size *= 2
        continue
      }
      let lo = good,
        hi = els.length - 1
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        show(mid)
        if (fits()) lo = mid
        else hi = mid - 1
      }
      good = lo
      break
    }
    show(good)
    for (let x = 0; x < good; x++) {
      const r = this.records[this.i]
      ledger.push([r.key, r.ends[this.k], r.ends.at(-1)])
      this.i++
      this.k = 0
    }
    return good
  }

  consumeRaw(host, limit, ledger, lineLimit = Infinity, top0 = null, wkey = null) {
    const start = top0 ?? host.getBoundingClientRect().top
    const cache = Number.isFinite(lineLimit) ? null : Stream.cache,
      width = cache ? (wkey ?? getComputedStyle(host).width + (host.parentElement?.className || '')) : 0
    let pieces = 0,
      linesUsed = 0,
      drawnLines = 0,
      tail = null,
      iso = null,
      hostTop = 0,
      kept = 0,
      laneKey = null
    const settle = () => {
      const lane = iso.lane
      host.append(...[...lane.children].slice(kept))
      host.style.textAlignLast = lane.style.textAlignLast
      iso.box.remove()
      iso = null
    }
    while (this.pending) {
      const item = this.records[this.i],
        ends = item.ends
      const from = ends[this.k],
        last = ends.length - 1
      let fragment,
        fragTop = null
      // ביאורים ברצף מצוירים בעותק מבודד של הנתיב (isolate): כל ציור שם לא מחייב חישוב מחדש של כל העמוד. בסוף הם
      // עוברים לנתיב שבעמוד (settle). המדידות מתורגמות למקום של הנתיב בעמוד
      if (item.runIn && cache && !iso) {
        hostTop = host.getBoundingClientRect().top
        kept = host.childElementCount
        iso = isolate(host)
        // נתיב שמתחיל ריק: מה שיש בו נקבע לגמרי לפי נקודת ההתחלה, ולכן הגובה אחרי כל ביאור נשמר במטמון לפיה
        if (!kept) {
          let id = Stream.ids.get(this.records)
          if (!id) {
            id = Stream.ids.size + 1 + 'r' + Math.random()
            Stream.ids.set(this.records, id)
          }
          laneKey = 'RL|' + id + '|' + this.i + '|' + this.k + '|' + width
        } else laneKey = null
      }
      if (!item.runIn && iso) settle()
      const target = iso ? iso.lane : host
      // ביאור ברצף מתחיל בדרך כלל באמצע שורה, ואז הגובה שלו תלוי בקודם – בלי המטמון. בנתיב ריק הוא מתחיל בתחילת שורה
      // ומתנהג כמו ביאור רגיל. הגובה שלו נמדד לפי תחתית הנתיב (תחתית השורה האחרונה – הוא תמיד האחרון בנתיב)
      const first = item.runIn && !target.childElementCount
      const useCache = cache && (!item.runIn || (iso && laneKey) || first)
      // בנתיב כזה הגובה של כל ביאור ברצף נמדד מראש הנתיב (הוא כולל את כל מה שלפניו)
      const fromTop = item.runIn && iso && laneKey
      const boxOf = el => {
        if (!iso) return el.getBoundingClientRect()
        // הראש נמדד רק כשצריך אותו (בדרך כלל רק התחתית)
        const h = target.getBoundingClientRect(),
          off = hostTop - h.top,
          bottom = h.bottom + off
        return {
          get top() {
            return first || fromTop ? hostTop : el.getBoundingClientRect().top + off
          },
          bottom
        }
      }
      // כמה ביאורים שלמים ברצף בבת אחת: מדידה אחת לקבוצה במקום מדידה לכל ביאור (התוצאה זהה – הגובה רק גדל)
      if (iso && !laneKey && Number.isFinite(limit)) {
        const laneBottom = () => {
          const h = target.getBoundingClientRect()
          return h.bottom - h.top + hostTop
        }
        const n = this.gallop(target, () => laneBottom() - start <= limit + 0.12, ledger)
        if (n) {
          pieces += n
          tail = laneBottom()
          continue
        }
      }
      const heights = useCache ? new Map() : null
      const draw = end => {
        const next = item.render(from, ends[end])
        if (fragment) fragment.replaceWith(next)
        else target.append(next)
        fragment = next
        typeset(next)
        if (Number.isFinite(lineLimit)) {
          const range = document.createRange()
          range.selectNodeContents(next.firstElementChild)
          const height = parseFloat(getComputedStyle(next.firstElementChild).lineHeight)
          const centers = [...range.getClientRects()]
            .filter(r => r.width > 0 && r.height > 0)
            .map(r => (r.top + r.bottom) / 2)
            .sort((a, b) => a - b)
          let last = -Infinity
          drawnLines = 0
          for (const y of centers)
            if (y - last > height * 0.55) {
              drawnLines++
              last = y
            }
          if (linesUsed + drawnLines > lineLimit) return false
        }
        const nextBox = boxOf(next),
          wide = item.runIn || next.scrollWidth <= next.clientWidth + 1
        if (heights) {
          if (fragTop == null) fragTop = nextBox.top
          heights.set(end, wide ? nextBox.bottom - nextBox.top : Infinity)
        }
        return nextBox.bottom - start <= limit + 0.12 && wide
      }
      // מטמון: לפי הגובה שנמדד כבר לקטע הזה ברוחב הזה, בלי למדוד שוב (הקטעים בנתיב נערמים זה על זה בדיוק)
      const ck = useCache && (fromTop ? laneKey + '|' + this.i + '|' + this.k : item.key + '|' + this.k + '|' + width)
      let k = null,
        top = null
      if (useCache) {
        if (tail == null) {
          const prev = target.lastElementChild
          tail = top0 != null && !prev ? top0 : prev ? boxOf(prev).bottom : start
        }
        top = fromTop ? hostTop : tail
        const room = start + limit - top + 0.12,
          e = cache.get(ck)
        let h = null
        if (e) {
          const full = e.full.get(ends[last])
          if (full != null && full <= room) {
            k = last
            h = full
          } else {
            const p = e.parts.find(p => p.lo <= room && room < p.hi && p.pre < last)
            if (p) {
              k = p.k
              h = p.h
            }
          }
        }
        if (k === this.k) break
        if (k != null) {
          const next = item.render(from, ends[k])
          target.append(next)
          typeset(next)
          tail = top + h
        }
      }
      if (k == null) {
        k = last
        if (!draw(last)) {
          let lo = this.k,
            hi = last - 1
          // ניחוש לפי הגובה: מתחילים ליד נקודת החיתוך הצפויה ומתקדמים בצעדים של כשורה, ואז חיפוש בינארי
          if (!Number.isFinite(lineLimit) && hi - lo > 8) {
            const b = fragment.getBoundingClientRect(),
              room = limit - (boxOf(fragment).top - start)
            if (b.height > 0 && room > 0) {
              const remaining = last - this.k,
                step = Math.max(1, Math.round(remaining / Math.max(1, countLines(fragment))))
              const guess = Math.max(lo + 1, Math.min(hi, this.k + Math.floor((remaining * room) / b.height)))
              if (draw(guess)) {
                lo = guess
                let probe = lo + step
                while (probe <= hi && draw(probe)) {
                  lo = probe
                  probe += step
                }
                hi = Math.min(hi, probe - 1)
              } else {
                hi = guess - 1
                let t = hi - step + 1
                while (t > lo && !draw(t)) {
                  hi = t - 1
                  t -= step
                }
                if (t > lo) lo = t
              }
            }
          }
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2)
            if (draw(mid)) lo = mid
            else hi = mid - 1
          }
          k = lo
          const pre = k
          const save = fin => {
            if (!useCache || !heights.has(pre + 1) || Math.abs(fragTop - top) > 0.01) return
            let c = cache.get(ck)
            if (!c) {
              c = { full: new Map(), parts: [] }
              cache.set(ck, c)
            }
            c.full.set(ends[last], heights.get(last))
            c.parts.push({
              lo: pre === this.k ? -Infinity : heights.get(pre),
              hi: heights.get(pre + 1),
              pre,
              k: fin,
              h: heights.get(fin)
            })
          }
          if (k === this.k) {
            fragment.remove()
            save(k)
            break
          }
          draw(k)
          // אלמנה בביאור: לא משאירים שורה בודדת של ביאור להמשך; מעבירים איתה שורה נוספת
          if (item.note && Stream.widows > 1) k = this.noWidow(item, target, draw, () => fragment, k)
          save(k)
        } else if (useCache && Math.abs(fragTop - top) <= 0.01) {
          let c = cache.get(ck)
          if (!c) {
            c = { full: new Map(), parts: [] }
            cache.set(ck, c)
          }
          c.full.set(ends[last], heights.get(last))
        }
        if (cache) tail = boxOf(fragment).bottom
      }
      ledger.push([item.key, from, ends[k]])
      pieces++
      linesUsed += drawnLines
      if (k < last) {
        this.k = k
        // הביאור ממשיך בעמוד הבא: השורה האחרונה כאן מיושרת לשני הצדדים
        if (item.runIn) target.style.textAlignLast = 'justify'
        break
      }
      this.i++
      this.k = 0
    }
    if (iso) settle()
    this.tail = tail
    return pieces
  }
}

// עותק מבודד של נתיב (עם מה שכבר יש בו), באותו מקום בעץ ובאותו רוחב: אלמנט עם contain: strict ומידות קבועות,
// ולכן שינוי בתוכו לא מחייב חישוב מחדש של העמוד
function isolate(host) {
  const box = document.createElement('div'),
    width = getComputedStyle(host).width
  box.style.cssText = `position:absolute;top:0;right:0;width:${width};height:20000px;contain:strict;visibility:hidden;pointer-events:none`
  const lane = host.cloneNode(true)
  lane.style.width = width
  box.append(lane)
  ;(host.parentElement || host).append(box)
  return { box, lane }
}

// מספר השורות המוצגות בקטע (לפי מרכזי השורות של התוכן)
export function countLines(frag) {
  const t = frag.firstElementChild
  if (!t) return 0
  const range = document.createRange()
  range.selectNodeContents(t)
  // גובה שורה 'normal' (NaN) – לפי גודל הגופן ולא 16px קבוע (בגופן גדול 16px הפריד שורה אחת לשתיים)
  const cs = getComputedStyle(t),
    height = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.2
  // פסקה עם תמונה צפה: סופרים רק שורות טקסט, בלי התמונה והכיתוב
  const rects = t.classList.contains('has-float') ? textRects(t) : [...range.getClientRects()]
  const ys = rects
    .filter(r => r.width > 0 && r.height > 0)
    .map(r => (r.top + r.bottom) / 2)
    .sort((a, b) => a - b)
  let n = 0,
    last = -Infinity
  for (const y of ys)
    if (y - last > height * 0.55) {
      n++
      last = y
    }
  return n
}

function textRects(t) {
  const out = [],
    w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT),
    r = document.createRange()
  let n
  while ((n = w.nextNode())) {
    if (n.parentElement.closest('figure')) continue
    r.selectNodeContents(n)
    out.push(...r.getClientRects())
  }
  return out
}
