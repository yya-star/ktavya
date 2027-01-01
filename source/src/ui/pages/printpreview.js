// תצוגה מקדימה להדפסה / PDF – הגיליונות בדיוק כפי שיישלחו להדפסה (אותו בונה כמו ההדפסה עצמה),
// עם גלישה וסימני חיתוך לפי הבחירה, עמוד בודד או זוגות, ומעבר בין עמודים. משם יוצרים את ה־PDF.
import { el, MM } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { dialog } from '../dom.js'
import { offerAlign } from './colalign.js'
import { beforeNextPrint } from './pdfprint.js'
import { standardPrint } from './standardprint.js'
import { refreshXrefs } from '../../editor/xref.js'
import { printWriting, usesWritingPages, previewUsesWritingPages } from './printmode.js'
import { PRINT_TPL } from './printlayout.js'
import { currentPrintKey, needsPages, pagesBy, templateSelect } from './templatepages.js'
import { WORD_TPL } from '../wordpages/pane.js'

// opts.pages – עמודים לפי תבנית שנבחרה להדפסה הזאת (templatepages.js); opts.writing – דפי הכתיבה, גם כשהחיבור מודפס לפי תבנית
export async function printPreview(opts = {}) {
  if (!services.pv || docState.meta?.leaflet) {
    services.toast('תצוגה מקדימה זמינה בעימוד ספר')
    return
  }
  refreshXrefs()
  // פריסת הדפסה – הגיליונות של דפי הכתיבה (אותו בונה כמו ההדפסה), בלי גלישה וסימני חיתוך
  const ux = userPrefs.prefs.uxPrint !== false
  const chosen = opts.pages || (!opts.writing && needsPages(currentPrintKey()) ? pagesBy(currentPrintKey()) : null),
    word = chosen?.key === WORD_TPL
  const pl = !chosen && (opts.writing || previewUsesWritingPages())
  const tab = docState.tab
  if (pl && !services.pageWrite?.active) {
    const built = events.once('pagewrite')
    services.ui.setView('write')
    services.ui.writeLayout('pages')
    await built
  }
  if (pl && !(await offerAlign('התצוגה המקדימה'))) return
  const builder = pl ? o => standardPrint({ into: o.into }) : o => (chosen || services.pv).print(o)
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
    el(
      'label',
      {},
      'עימוד: ',
      templateSelect(chosen?.key || (opts.writing ? PRINT_TPL : currentPrintKey()), key => {
        const usual = key === currentPrintKey(),
          writing = !usual && key === PRINT_TPL
        d.close()
        printPreview({ ...opts, writing, pages: usual || writing ? null : pagesBy(key) })
      })
    ),
    el('label', {}, press, ' לבית דפוס (גלישה ' + (pr.bleed ?? 3) + ' מ״מ)'),
    el('label', {}, marks, ' סימני חיתוך'),
    el('label', {}, spread, ' זוגות עמודים'),
    el('label', {}, 'גודל: ', zoom),
    info
  )
  if (pl || word || opts.arrange) press.parentElement.hidden = marks.parentElement.hidden = true
  host.append(stage)
  const pageWord = opts.arrange ? 'דף ' : 'עמ׳ '
  let revision = 0
  async function build() {
    const version = ++revision
    if (ux) {
      submit.disabled = true
      issues.replaceChildren()
    }
    info.textContent = 'מכין…'
    stage.replaceChildren()
    const tmp = el('div')
    const built = await builder({ into: tmp, bleed: state.bleed, marks: state.marks })
    if (ux && (version !== revision || !stage.isConnected)) return
    if (!built || (ux && (!built.count || tab !== docState.tab))) {
      info.textContent = 'לא ניתן להכין תצוגה'
      return
    }
    // סידור לפי "אפשרויות הדפסה": העמודים שנבחרו, וכמה על דף
    const arranged = opts.arrange?.(tmp, built)
    if (arranged === false) {
      info.textContent = 'אין עמודים מתאימים'
      return
    }
    if (arranged) Object.assign(built, arranged, { from: 1 })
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
      const [w, h] = p.dataset.paper?.split('x').map(v => v * MM) || [Wpx, Hpx],
        s = el('div', { class: 'pp-sheet', style: { width: w * scale + 'px', height: h * scale + 'px' } })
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
              i === 0
                ? pageWord + built.from
                : pageWord + (built.from + 2 * i - 1) + (ux && r.length === 1 ? '' : '–' + (built.from + 2 * i))
            )
          )
        )
      )
    } else
      pages.forEach((p, i) =>
        stage.append(
          el('div', { class: 'pp-row' }, shell(p), el('div', { class: 'pp-n' }, pageWord + (built.from + i)))
        )
      )
    const P = chosen?.page || docState.meta.layout.page
    const dim = (a, b) => '\u2066' + a + '×' + b + '\u2069'
    info.textContent = `${built.count} ${arranged ? 'דפים' : 'עמודים'} · ${arranged ? dim(Math.round(built.W), Math.round(built.H)) : dim(P.w, P.h)} מ״מ${state.bleed ? ' · גיליון ' + dim(Math.round(built.W), Math.round(built.H)) + ' מ״מ' : ''}`
    if (ux) {
      submit.disabled = false
      info.prepend(word ? 'Word · ' : pl ? 'דפי הכתיבה · ' : 'עימוד הספר · ')
      if (word) return
      if (pl || !(chosen || services.pv).state.result) {
        issues.textContent = 'בדיקה חלקית. יש לבדוק בעין חיתוך בעמודים וחריגה של תמונות וטבלאות.'
        return
      }
    }
    const iss = pl ? [] : (chosen || services.pv).state.result?.issues || []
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
    if (chosen?.lacks.length) issues.append(el('div', {}, 'לא יודפס במלואו: ' + chosen.lacks.join('. ') + '.'))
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
          setTimeout(() => {
            if (ux && (tab !== docState.tab || (!chosen && !opts.writing && pl !== usesWritingPages()))) {
              services.toast('מקור ההדפסה השתנה. יש לפתוח שוב את התצוגה המקדימה.')
              return
            }
            if (opts.arrange) beforeNextPrint(root => opts.arrange(root), opts.picks)
            if (pl) printWriting()
            else (chosen || services.pv).print(o)
          }, 50)
        }
      },
      ...(pl || chosen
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
  const submit = d.box.querySelector('.dlg-foot .pri')
  if (ux) submit.disabled = true
  await new Promise(r => setTimeout(r, 30))
  if (ux && !stage.isConnected) return d
  await build()
  return d
}
