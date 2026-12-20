// תצוגה מקדימה להדפסה / PDF – הגיליונות בדיוק כפי שיישלחו להדפסה (אותו בונה כמו ההדפסה עצמה),
// עם גלישה וסימני חיתוך לפי הבחירה, עמוד בודד או זוגות, ומעבר בין עמודים. משם יוצרים את ה־PDF.
import { el, MM } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { dialog } from '../dom.js'
import { plPrintPages } from './printlayout.js'
import { offerAlign } from './colalign.js'
import { standardPrint } from './standardprint.js'
import { printCurrent } from './printmode.js'

export async function printPreview(opts = {}) {
  if (!services.pv || docState.meta?.leaflet) {
    services.toast('תצוגה מקדימה זמינה בעימוד ספר')
    return
  }
  // פריסת הדפסה – הגיליונות של דפי הכתיבה (אותו בונה כמו ההדפסה), בלי גלישה וסימני חיתוך
  const pl = plPrintPages() // בפריסת הדפסה עם תבנית עימוד – הגיליונות של העימוד התורני
  if (pl && !services.pageWrite?.active) {
    const built = events.once('pagewrite')
    services.ui.setView('write')
    services.ui.writeLayout('pages')
    await built
  }
  if (pl && !(await offerAlign('התצוגה המקדימה'))) return
  const builder = pl ? o => standardPrint({ into: o.into }) : o => services.pv.print(o)
  const pr = userPrefs.prefs.press || { bleed: 3, marks: true }
  const state = {
    bleed: opts.bleed ?? 0,
    marks: opts.marks ?? false,
    spread: !!userPrefs.prefs.previewSpread,
    scale: 0
  }
  const stage = el('div', { class: 'pp-stage', dir: 'rtl' })
  const host = el('div', { class: 'pp-host' })
  const info = el('span', { class: 'pp-info' })
  const issues = el('div', { class: 'pp-issues' })
  const press = el('input', { type: 'checkbox', checked: state.bleed ? true : null })
  const marks = el('input', { type: 'checkbox', checked: state.marks ? true : null })
  const spread = el('input', { type: 'checkbox', checked: state.spread ? true : null })
  const zoom = el(
    'select',
    { class: 'rsel' },
    ...[
      ['0', 'התאמה לחלון'],
      ['0.35', '35%'],
      ['0.5', '50%'],
      ['0.75', '75%'],
      ['1', '100%']
    ].map(([v, t]) => el('option', { value: v }, t))
  )
  const bar = el(
    'div',
    { class: 'pp-bar' },
    el('label', {}, press, ' לבית דפוס (גלישה ' + (pr.bleed ?? 3) + ' מ״מ)'),
    el('label', {}, marks, ' סימני חיתוך'),
    el('label', {}, spread, ' זוגות עמודים'),
    el('label', {}, 'גודל: ', zoom),
    info
  )
  if (pl) press.parentElement.hidden = marks.parentElement.hidden = true
  host.append(stage)
  let built = null
  async function build() {
    info.textContent = 'מכין…'
    stage.replaceChildren()
    const tmp = el('div')
    built = await builder({ into: tmp, bleed: state.bleed, marks: state.marks })
    if (!built) {
      info.textContent = 'לא ניתן להכין תצוגה'
      return
    }
    const sheets = [...tmp.children].filter(n => !(n.tagName === 'STYLE' && !n.textContent.trim()))
    const styles = sheets.filter(n => n.tagName === 'STYLE'),
      pages = sheets.filter(n => n.tagName !== 'STYLE')
    stage.append(...styles)
    const Wpx = built.W * MM,
      Hpx = built.H * MM
    const fit = () => {
      const avail = Math.max(200, host.clientHeight - 30),
        availW = Math.max(200, host.clientWidth - 40)
      return Math.min(avail / Hpx, availW / (Wpx * (state.spread ? 2 : 1) + 16))
    }
    const scale = +zoom.value || fit()
    const shell = p => {
      const s = el('div', { class: 'pp-sheet', style: { width: Wpx * scale + 'px', height: Hpx * scale + 'px' } })
      p.style.transformOrigin = 'top right'
      p.style.transform = 'scale(' + scale + ')'
      p.style.position = 'absolute'
      p.style.top = '0'
      p.style.right = '0'
      s.append(p)
      return s
    }
    // זוגות: עמוד 1 לבד (ימני), אחר כך 2–3, 4–5... כמו בספר פתוח
    if (state.spread) {
      const rows = [[pages[0]]]
      for (let i = 1; i < pages.length; i += 2) rows.push(pages.slice(i, i + 2))
      rows.forEach((r, i) =>
        stage.append(
          el(
            'div',
            { class: 'pp-row' },
            ...r.filter(Boolean).map(shell),
            el(
              'div',
              { class: 'pp-n' },
              i === 0 ? 'עמ׳ ' + built.from : 'עמ׳ ' + (built.from + 2 * i - 1) + '–' + (built.from + 2 * i)
            )
          )
        )
      )
    } else
      pages.forEach((p, i) =>
        stage.append(el('div', { class: 'pp-row' }, shell(p), el('div', { class: 'pp-n' }, 'עמ׳ ' + (built.from + i))))
      )
    const P = docState.meta.layout.page
    const dim = (a, b) => '\u2066' + a + '×' + b + '\u2069'
    info.textContent = `${built.count} עמודים · ${dim(P.w, P.h)} מ״מ${state.bleed ? ' · גיליון ' + dim(Math.round(built.W), Math.round(built.H)) + ' מ״מ' : ''}`
    const iss = pl ? [] : services.pv.state.result?.issues || []
    issues.replaceChildren(
      ...(iss.length
        ? [
            el('span', {}, '⚠ ' + iss.length + ' הערות עימוד. '),
            el(
              'button',
              {
                class: 'linkbtn',
                onclick: () => {
                  d.close()
                  import('./preflight.js').then(m => m.preflightDialog())
                }
              },
              'בדיקה לפני הדפסה'
            )
          ]
        : [el('span', { class: 'ok' }, '✓ אין הערות עימוד')])
    )
  }
  press.onchange = () => {
    state.bleed = press.checked ? (pr.bleed ?? 3) : 0
    if (press.checked && !marks.checked) {
      marks.checked = true
      state.marks = true
    }
    build()
  }
  marks.onchange = () => {
    state.marks = marks.checked
    build()
  }
  spread.onchange = () => {
    state.spread = spread.checked
    userPrefs.prefs.previewSpread = state.spread
    userPrefs.savePrefs?.()
    build()
  }
  zoom.onchange = build
  const body = el('div', { class: 'pp-body' }, bar, issues, host)
  const d = dialog({
    title: 'תצוגה מקדימה להדפסה',
    size: 'wide pp-dlg',
    body,
    buttons: [
      {
        label: 'יצירת PDF / הדפסה',
        cls: 'pri',
        click: () => {
          const o = { bleed: state.bleed, marks: state.marks }
          stage.replaceChildren()
          setTimeout(() => (pl ? printCurrent() : services.pv.print(o)), 50)
        }
      },
      ...(pl
        ? []
        : [
            {
              label: 'הפקה לדפוס…',
              click: () => {
                stage.replaceChildren()
                import('./press.js').then(m => m.PressDialog.open())
              }
            }
          ]),
      { label: 'סגירה' }
    ],
    onClose: () => stage.replaceChildren()
  })
  await new Promise(r => setTimeout(r, 30))
  await build()
  return d
}
