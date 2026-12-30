// גימור העמודים אחרי העימוד: כותרת רצה לפי הפרק, דף שער על עמוד שלם
import { px } from './stream.js'
import {
  customHeaders,
  headerTemplate,
  fillHeader,
  zonesOn,
  fillZone,
  zoneKind,
  threeOf,
  tallZones
} from '../../doc/headers.js'
import { bookFoot } from '../../doc/hfedges.js'
import { documentFields } from '../../doc/headerfields.js'
import { pageNumText, sectionPage } from '../../doc/pagenumbers.js'
import { MM } from '../../util.js'
import { zoneSpans } from '../hfzones.js'
import { artOf, dressTitle } from '../decor/title.js'

export class PageFinish {
  // הזחות מראה – בעמוד זוגי ההזחה מההתחלה ומהסוף מתחלפות. רוחב השורה לא משתנה, ולכן גם שבירת השורות והעימוד לא
  static mirrorIndents(pages, pageOff = 0) {
    pages.forEach((p, i) => {
      if ((pageOff + i + 1) % 2) return
      for (const e of p.querySelectorAll('[data-mirror]')) {
        const cs = getComputedStyle(e),
          s = cs.marginInlineStart,
          t = cs.marginInlineEnd
        if (s === t) continue
        e.style.marginInlineStart = t
        e.style.marginInlineEnd = s
      }
    })
  }

  // דף שער: התוכן באמצע העמוד, בלי כותרת רצה ובלי מספר עמוד
  static titlePages(pages) {
    for (const p of pages) {
      const sec = p.querySelector('.flow-piece > section.titlepage')
      if (!sec) continue
      p.classList.add('title-pg')
      p.querySelectorAll('.phead,.pnum').forEach(x => x.remove())
      const frame = p.querySelector('.flow-frame')
      if (frame) {
        const room = frame.getBoundingClientRect().bottom - sec.getBoundingClientRect().top - 1
        if (room > 0) sec.style.minHeight = px(room)
        const art = artOf(sec)
        if (art) dressTitle(sec, art, { w: sec.offsetWidth, h: Math.max(room, sec.offsetHeight) })
      }
    }
  }

  // כותרת רצה: 'auto' – הפרק שבתוקף בראש העמוד (או הראשון בעמוד); 'book' – שם החיבור בעמוד ימני והפרק בעמוד שמאלי
  // numbers – המספור של העמודים, כשהוא לא אחיד בכל החיבור (doc/pagenumbers.js); המספר של כל עמוד נשאר עליו (data-numbered)
  static runningHeads(pages, meta, numbers = null) {
    const P = meta.layout.page
    for (const p of pages) {
      // עמוד שהמספר שלו היה לפי מקטע, והמקטע השתנה
      if (!numbers && !p.dataset.numbered) continue
      const k = +p.dataset.page
      for (const e of p.querySelectorAll('.pnum,.phnum'))
        e.textContent = numbers ? numbers.text(k) : pageNumText(meta, k)
      if (numbers) p.dataset.numbered = numbers.label(k)
      else delete p.dataset.numbered
    }
    if (zonesOn(P)) return PageFinish.zones(pages, meta, numbers)
    const custom = customHeaders(P) // זוגי/אי־זוגי/עמוד ראשון (doc/headers.js)
    if (!custom && (!P.header || !['auto', 'book', undefined, null, ''].includes(P.headerText))) return
    let current = null
    for (const p of pages) {
      const head = p.querySelector('.phead > span')
      const heads = [...p.querySelectorAll('.flow-piece h1,.flow-piece h2')].filter(
        h => h.closest('.flow-piece').dataset.from === '0' && !h.closest('.titlepage')
      )
      const text = h =>
        (h.querySelector('.hnum')?.textContent ? h.querySelector('.hnum').textContent + ' ' : '') +
        (h.querySelector('.ht')?.textContent ?? h.textContent)
      const first = heads[0]
      // פרק שמתחיל ממש בראש העמוד גובר על הקודם
      const top =
        first &&
        first.closest('.flow-piece') ===
          p.querySelector(
            '.flow-bodybox > .flow-piece, .flow-column > .flow-piece, .flow-bodybox > .flow-run:first-child > .flow-piece'
          ) /* גם בריצה של מקטע רציף */
      const chapter = top ? text(first) : current ? current : first ? text(first) : ''
      if (heads.length) current = text(heads.at(-1))
      const odd = (+p.dataset.page + (P.firstPage || 1)) % 2 === 1
      if (custom) {
        const first = p.dataset.sectFirst === '1'
        const t = fillHeader(headerTemplate(P, { odd, first }), { chapter, title: meta.title })
        if (head) {
          head.textContent = t || ''
          head.parentElement.style.visibility = t ? '' : 'hidden'
        }
        const pn = p.querySelector('.pnum')
        if (pn && P.hdrFirst) pn.style.visibility = first ? 'hidden' : ''
        continue
      }
      if (!head) continue
      const t = P.headerText === 'book' ? (odd ? chapter || meta.title : meta.title) : chapter || meta.title
      head.textContent = t || ''
    }
  }

  // כותרת עליונה ותחתונה בשלושה אזורים (doc/headers.js): התוכן נכנס למקום של הכותרת הרצה ושל מספר העמוד שהעימוד כבר הציב
  static zones(pages, meta, numbers = null) {
    const all = documentFields(meta)
    const text = h =>
      (h.querySelector('.hnum')?.textContent ? h.querySelector('.hnum').textContent + ' ' : '') +
      (h.querySelector('.ht')?.textContent ?? h.textContent)
    const cur = { 1: '', 2: '' }
    let last = ''
    const total = numbers
      ? numbers.total()
      : pages.length
        ? pageNumText(meta, +pages.at(-1).dataset.page || pages.length - 1)
        : ''
    for (const p of pages) {
      const heads = [...p.querySelectorAll('.flow-piece h1,.flow-piece h2')].filter(
        h => h.closest('.flow-piece').dataset.from === '0' && !h.closest('.titlepage')
      )
      const here = { ...cur }
      let chapter = last
      for (const h of heads) {
        const lv = h.tagName === 'H1' ? 1 : 2
        if (!here[lv] || h === heads[0]) here[lv] = text(h)
        if (!chapter || h === heads[0]) chapter = chapter && h !== heads[0] ? chapter : text(h)
      }
      for (const h of heads) {
        const lv = h.tagName === 'H1' ? 1 : 2
        cur[lv] = text(h)
        if (lv === 1) cur[2] = ''
        last = text(h)
      }
      const k = +p.dataset.page || 0
      const P = sectionPage(meta.layout.page, numbers?.sectionOf(k)),
        at = { odd: (k + (P.firstPage || 1)) % 2 === 1, first: p.dataset.sectFirst === '1' }
      const ctx = {
        ...all,
        page: numbers ? numbers.text(k) : pageNumText(meta, k),
        pages: total,
        chapter,
        h1: here[1],
        h2: here[2]
      }
      const put = (box, part) => {
        if (!box) return
        const kind = zoneKind(P, part, at),
          filled = threeOf(P.hfZones, part, kind || 'odd').map(t => (kind ? fillZone(t, ctx) : ''))
        box.style.visibility = kind ? '' : 'hidden'
        box.classList.add('hfzones')
        box.replaceChildren(...zoneSpans(filled, kind ? P : {}, part, kind || 'odd'))
      }
      const head = p.querySelector('.phead'),
        num = p.querySelector('.pnum')
      if (head) head.classList.toggle('rule', !!P.headerRule)
      put(head, 'top')
      if (num) {
        // השורה התחתונה ברוחב הגוף, כמו הכותרת העליונה
        const body = head || p.querySelector('.flow-frame'),
          { right, width } = body ? body.style : { right: '0', width: '100%' }
        Object.assign(num.style, { right, left: '', width, textAlign: '' })
        if (tallZones(P)) Object.assign(num.style, { top: '', bottom: bookFoot(P) * MM + 'px' })
        put(num, 'bottom')
      }
    }
  }
}
