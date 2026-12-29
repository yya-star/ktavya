// קישור ההערה בעריכה לעמודים. הסימון מוגבל למסך, מחוץ לעץ המסמך ולתוצרי ההדפסה.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { userPrefs } from '../../ctx/prefs.js'

function notePages(result, id, size, wrap) {
  if (result.pageOf) {
    // מנוע השורות מכיר גם עמודים שלא צוירו. מוצאים גבולות בלי לבנות אותם.
    const pages = []
    let offset = 0
    const end = Math.max(0, size - 1)
    const last = result.pageOf(id, end)
    while (offset <= end) {
      const page = result.pageOf(id, offset)
      if (!Number.isInteger(page) || page < 0 || page >= result.pages.length || page <= pages.at(-1)) break
      pages.push(page)
      if (page === last) break
      let lo = offset + 1,
        hi = end
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        if (result.pageOf(id, mid) === page) lo = mid + 1
        else hi = mid
      }
      offset = lo
    }
    return pages
  }
  const hits = wrap.querySelectorAll('.flow-piece[data-flow-id="' + CSS.escape(id) + '"]')
  const pages = Array.from(hits, e => Number(e.closest('.page')?.dataset.page))
  return [...new Set(pages.filter(n => Number.isInteger(n) && n >= 0 && n < result.pages.length))]
}

export function installNoteLocator({ pane, wrap, state, refresh }) {
  const bar = el('div', { class: 'note-location', role: 'group', 'aria-label': 'מיקום ההערה בעימוד', hidden: true })
  const style = el('style', { media: 'screen' })
  document.head.append(style)
  wrap.before(bar)
  let frame = 0,
    previous = null,
    outdated = false
  const current = () =>
    !outdated && state.result && state.laidDoc === docState.view?.state.doc && !refresh.classList.contains('stale')

  function update() {
    frame = 0
    const inner = docState.activeInner
    const node = inner?.node
    const id = node?.attrs.id
    if (
      !id ||
      !inner.innerView ||
      inner.innerView.isDestroyed ||
      pane.classList.contains('hidden') ||
      userPrefs.prefs.view !== 'split' ||
      docState.meta?.word ||
      docState.meta?.leaflet
    ) {
      if (previous) {
        bar.hidden = true
        bar.replaceChildren()
        style.textContent = ''
        previous = null
      }
      return
    }
    const result = current() ? state.result : null
    const system = docState.sys(node.attrs.sys)
    const name = system?.name || 'הערה'
    if (previous?.id === id && previous.result === result && previous.name === name && previous.tab === docState.tab)
      return
    previous = { id, result, name, tab: docState.tab }
    const key = CSS.escape(id)
    const marker = '[data-nid="' + key + '"]'
    const piece = '.flow-piece[data-flow-id="' + key + '"]'
    // סלקטור זמני תופס גם חלקי הערה שמצוירים בגלילה. אין שינוי של ה־DOM בעורך.
    // הצבע רק על הציון; ליד ההערה עצמה קו דק, כדי שהערה ארוכה לא תיצבע כולה
    const marks = '.editor-pane .nref' + marker + (result ? ', .pages-wrap .nmark' + marker : '')
    style.textContent =
      marks +
      ' { background-color: rgba(64,150,245,.16) }' +
      (result ? ' .pages-wrap ' + piece + ' { box-shadow: -2px 0 #3986ce }' : '')
    bar.hidden = false
    bar.replaceChildren(el('strong', { translate: 'no' }, name))
    if (!result) {
      bar.append(el('span', {}, 'ממתין לעימוד מעודכן'))
      return
    }
    const pages = notePages(result, id, node.content.size, wrap)
    if (!pages.length) {
      bar.append(el('span', {}, 'אין מיקום נפרד בתצוגה זו'))
      return
    }
    const tab = docState.tab
    pages.forEach((page, index) => {
      bar.append(
        el(
          'button',
          {
            type: 'button',
            title: 'הצגת ההערה בעמוד. לחיצה כפולה על ההערה בעימוד מחזירה לעריכה',
            onmousedown: e => e.preventDefault(),
            onclick: () => {
              if (
                !current() ||
                docState.tab !== tab ||
                result !== state.result ||
                docState.activeInner?.node?.attrs.id !== id
              )
                return
              result.draw?.(page)
              const sheet = wrap.querySelector('.page[data-page="' + page + '"]')
              const target = sheet?.querySelector(piece) || sheet?.querySelector(marker) || sheet
              target?.scrollIntoView({ block: 'center', inline: 'nearest' })
            }
          },
          (index ? 'המשך בעמוד ' : 'עמוד ') + (page + 1)
        )
      )
    })
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  for (const event of ['selection', 'noteOpen', 'noteClose', 'view-changed', 'pagewrite']) events.on(event, schedule)
  for (const event of ['tab', 'meta', 'doc'])
    events.on(event, () => {
      outdated = true
      schedule()
    })
  events.on('layout', result => {
    if (result === state.result) outdated = false
    schedule()
  })
}
