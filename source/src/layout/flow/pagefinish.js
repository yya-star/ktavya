// גימור העמודים אחרי העימוד: כותרת רצה לפי הפרק, דף שער על עמוד שלם
import { px } from './stream.js'
import { customHeaders, headerTemplate, fillHeader, zonesOn, zonesFor, fillZone } from '../../doc/headers.js'
import { pageNumText } from '../engine/pages.js'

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
      }
    }
  }

  // כותרת רצה: 'auto' – הפרק שבתוקף בראש העמוד (או הראשון בעמוד); 'book' – שם החיבור בעמוד ימני והפרק בעמוד שמאלי
  static runningHeads(pages, meta) {
    const P = meta.layout.page
    if (zonesOn(P)) return PageFinish.zones(pages, meta)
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
  static zones(pages, meta) {
    const P = meta.layout.page
    const text = h =>
      (h.querySelector('.hnum')?.textContent ? h.querySelector('.hnum').textContent + ' ' : '') +
      (h.querySelector('.ht')?.textContent ?? h.textContent)
    const cur = { 1: '', 2: '' }
    let last = ''
    const total = pages.length ? pageNumText(meta, +pages.at(-1).dataset.page || pages.length - 1) : ''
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
      const odd = (k + (P.firstPage || 1)) % 2 === 1
      const z = zonesFor(P, { odd, first: p.dataset.sectFirst === '1' })
      const ctx = {
        page: pageNumText(meta, k),
        pages: total,
        chapter,
        h1: here[1],
        h2: here[2],
        title: meta.title || ''
      }
      const put = (box, zone) => {
        if (!box) return
        box.style.visibility = zone ? '' : 'hidden'
        box.classList.add('hfzones')
        box.replaceChildren(
          ...(zone || ['', '', '']).map((t, i) => {
            const s = document.createElement('span')
            s.className = 'hfz hfz' + i
            s.textContent = fillZone(t, ctx)
            return s
          })
        )
      }
      const head = p.querySelector('.phead'),
        num = p.querySelector('.pnum')
      put(head, z.top)
      if (num) {
        // השורה התחתונה ברוחב הגוף, כמו הכותרת העליונה
        if (head)
          Object.assign(num.style, { right: head.style.right, left: '', width: head.style.width, textAlign: '' })
        else Object.assign(num.style, { right: '0', left: '', width: '100%', textAlign: '' })
        put(num, z.bottom)
      }
    }
  }
}
