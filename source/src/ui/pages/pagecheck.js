// בדיקת דף – אובייקטים שחורגים או חופפים בתצוגת דפים בכתיבה
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el, MM } from '../../util.js'
import { dialog } from '../dom.js'

export async function checkPageObjects() {
  const pw = services.pageWrite,
    tab = docState.tab
  if (!pw?.active) {
    services.toast('בדיקת הדף פועלת בתצוגת דפים בכתיבה (Shift+F5).')
    return
  }
  await document.fonts.ready
  const view = docState.view
  await Promise.all([...view.dom.querySelectorAll('img')].map(img => img.decode?.().catch(() => {})))
  if (!pw.active || docState.tab !== tab) return
  pw.paginate(true)
  const g = pw.geom(),
    ratio = pw.ratio()
  const ends = pw.pages.map(p => pw.pageEls.get(p.uid).foot.getBoundingClientRect().bottom)
  const issues = []
  for (const node of view.dom.querySelectorAll('table, figure, .word-object, .inpic')) {
    if (node.closest('.pw-w') || !node.getClientRects().length) continue
    const rect = node.getBoundingClientRect()
    const excess = Math.max(rect.height / ratio - g.contentH, rect.width / ratio - g.cw)
    if (excess <= 1) continue
    const index = ends.findIndex(y => y > rect.top)
    const name = node.matches('table, .wo-table')
      ? 'טבלה'
      : node.matches('.wo-box')
        ? 'תיבת טקסט'
        : node.matches('.wo-math')
          ? node.matches('.wo-ruby')
            ? 'מדריך פונטי'
            : 'נוסחה'
          : 'תמונה'
    issues.push({
      node,
      text: name + ' · עמוד ' + (index < 0 ? ends.length : index + 1) + ' · חריגה של ' + Math.ceil(excess / MM) + ' מ״מ'
    })
  }
  dialog({
    title: 'בדיקת מידות אובייקטים',
    body: (body, close) => {
      if (!issues.length) body.append(el('p', {}, 'כל הטבלאות, התמונות והתיבות שנמדדו בגוף נכנסות במידות שטח הכתיבה.'))
      for (const item of issues)
        body.append(
          el(
            'button',
            {
              class: 'btn',
              onclick: () => {
                close()
                setTimeout(() => {
                  if (item.node.isConnected) {
                    item.node.scrollIntoView({ block: 'center' })
                    item.node.animate([{ outline: '3px solid #b26828' }, { outline: '3px solid transparent' }], 1800)
                  }
                }, 20)
              }
            },
            item.text
          )
        )
    },
    buttons: [{ label: 'סגירה' }]
  })
}
