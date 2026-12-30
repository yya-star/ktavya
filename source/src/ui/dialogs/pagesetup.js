// חלון "הגדרת עמוד", כמו ב־Word: שוליים, נייר ופריסה, לכל החיבור, למקטע, מכאן והלאה או לטקסט המסומן.
// הדף והשוליים יכולים להיות של מקטע אחד (doc/sections.js); הכריכה, המראה, הכותרות והיישור לגובה – של כל החיבור
import { applyScoped, currentSection, scopesNow } from '../../commands/sectionscope.js'
import { runCommand } from '../../commands.js'
import { docState } from '../../ctx/doc.js'
import { saveNewDocPage } from '../../doc/newdocdesign.js'
import { setVariants } from '../../doc/headerlooks.js'
import { bookFoot, bookHead, hfEdges } from '../../doc/hfedges.js'
import { sizeName } from '../../doc/papersizes.js'
import { SECTION_STARTS } from '../../doc/sections.js'
import { el } from '../../util.js'
import { pageSizeLimit } from '../../word/wordmode/pageSize.js'
import { confirmDlg, dialog, toast } from '../dom.js'
import { printLayoutOn } from '../pages/printlayout.js'
import { stop } from './actionForm.js'
import { chk, num, row, sel } from './controls.js'
import { innerTabs } from './innertabs.js'
import { marginsPreview } from './margins.js'
import { orientRow, paperRows } from './paperfields.js'

const SHEET = ['w', 'h', 'top', 'bottom', 'inner', 'outer']
const TABS = ['margins', 'paper', 'layout']
const mm = (value, set, max = 300) => {
  const field = num(value, v => set(Math.max(0, v ?? 0)), 0.5, 0, max)
  return el('span', { class: 'ps-mm' }, field, ' מ״מ')
}

/** הלשונית "פריסה" @param {any} draft @param {boolean} section החיבור מחולק, והסמן במקטע שיש לו התחלה */
function layoutRows(draft, section) {
  const { meta } = docState
  return [
    ...(section
      ? row(
          'המקטע מתחיל',
          sel(
            SECTION_STARTS.filter(([k]) => k !== 'continuous'),
            draft.start,
            v => (draft.start = v)
          )
        )
      : []),
    ...(meta.word ? [] : [el('h4', { class: 'frm-sec' }, 'כותרת עליונה ותחתונה')]),
    ...(meta.word
      ? []
      : row(
          'כותרות שונות',
          el(
            'div',
            { class: 'ps-checks' },
            chk(draft.first, v => (draft.first = v), 'עמוד ראשון שונה'),
            chk(draft.diff, v => (draft.diff = v), 'שונה בעמודים זוגיים ואי־זוגיים')
          )
        )),
    ...row(
      'כותרת עליונה מהקצה',
      mm(draft.head, v => (draft.head = v), 80)
    ),
    ...row(
      'כותרת תחתונה מהקצה',
      mm(draft.foot, v => (draft.foot = v), 80)
    ),
    ...(meta.word ? [] : wholeDocRows(draft))
  ]
}
/** מה שחל תמיד על כל החיבור: היישור לגובה, הכותרת והמספור בדפי הכתיבה, ומעבר לחלונות הקרובים */
function wholeDocRows(draft) {
  const button = (id, label) =>
    el('button', { type: 'button', class: 'btn sm', onclick: () => runCommand(id) }, label + '…')
  return [
    el('h4', { class: 'frm-sec' }, 'עמוד'),
    ...row(
      'יישור לגובה העמוד',
      sel(
        [
          ['', 'לראש העמוד'],
          ['center', 'באמצע'],
          ['justify', 'לשני הצדדים'],
          ['bottom', 'לתחתית העמוד']
        ],
        draft.vAlign === 'top' ? '' : draft.vAlign,
        v => (draft.vAlign = v)
      )
    ),
    el('div', { class: 'hint ps-wide' }, '״לשני הצדדים״ נראה בחלונית העמודים ובהדפסה, ולא בזמן הכתיבה.'),
    ...(printLayoutOn()
      ? []
      : [
          ...row(
            'כותרת בדפי הכתיבה',
            el('input', {
              type: 'text',
              value: draft.header,
              maxLength: 160,
              onchange: e => (draft.header = e.target.value)
            })
          ),
          ...row(
            'מספור בדפי הכתיבה',
            chk(draft.numbers, v => (draft.numbers = v), 'מספר בתחתית הדף')
          )
        ]),
    ...row(
      'עוד',
      el('div', { class: 'ps-more' }, button('line_numbers_options', 'מספרי שורות'), button('page_borders', 'גבולות'))
    )
  ]
}

/** למה אי אפשר להחיל את המידות, או '' @param {HTMLElement} body @param {any} draft */
function problemIn(body, draft) {
  // לא checkValidity: מידה כמו 25.4 אינה בקפיצות של השדה, והיא תקינה
  const fields = /** @type {NodeListOf<HTMLInputElement>} */ (body.querySelectorAll('input[type=number]'))
  const wrong = [...fields].some(
    ({ validity: v }) => v.badInput || v.valueMissing || v.rangeUnderflow || v.rangeOverflow
  )
  if (wrong) return 'יש ערך שאינו בטווח המותר.'
  if (docState.meta.word && [draft.w, draft.h].some(v => v < 70 || v > 600))
    return 'במצב Word המידות הנתמכות הן 70 עד 600 מ״מ.'
  if (draft.w - draft.inner - draft.outer - draft.gutter < 30 || draft.h - draft.top - draft.bottom < 35)
    return 'העמוד קטן מדי ביחס לשוליים: יש להשאיר לפחות 30×35 מ״מ לטקסט.'
  return ''
}

/** מה שחל על כל החיבור, גם כשהדף משתנה רק במקטע @param {any} M @param {any} draft @param {{ head: number, foot: number }} edges */
function writeWholeDoc(M, draft, edges) {
  const page = M.layout.page
  page.gutter = draft.gutter
  page.mirror = draft.mirror
  if (draft.head !== edges.head || draft.foot !== edges.foot)
    Object.assign(page, { headerEdge: draft.head, footerEdge: draft.foot, edgesOwn: true })
  if (M.word) return
  setVariants(page, { first: draft.first, diff: draft.diff })
  if (draft.vAlign) M.layout.body.vAlign = draft.vAlign
  else delete M.layout.body.vAlign
  if (!printLayoutOn())
    Object.assign(M.settings, { standardHeader: draft.header.trim(), standardNumbers: draft.numbers })
}

/** הדף והשוליים האלה בכל מסמך חדש @param {any} draft */
async function saveAsDefault(draft) {
  const text = `הדף (${sizeName(draft.w, draft.h)}) והשוליים האלה יהיו בכל מסמך חדש. מסמכים קיימים לא ישתנו.`
  if (!(await confirmDlg('קביעה כברירת מחדל', text, 'קביעה'))) return false
  saveNewDocPage({
    ...docState.meta.layout.page,
    ...Object.fromEntries(['mirror', 'gutter', ...SHEET].map(k => [k, draft[k]])),
    size: sizeName(draft.w, draft.h),
    headerEdge: draft.head,
    footerEdge: draft.foot
  })
  toast('מסמכים חדשים ייפתחו בדף ובשוליים האלה', [
    {
      label: 'חזרה לברירת המחדל של רושם',
      run: () => saveNewDocPage(null)
    }
  ])
  return false
}

/** @param {'margins' | 'paper' | 'layout'} [tab] הלשונית שנפתחת */
export function pageSetupDialog(tab = 'margins') {
  const { meta, view } = docState,
    limit = meta.leaflet ? 'בעלון יש להשתמש בגודל עמוד בלשונית עלון.' : pageSizeLimit(meta.word)
  if (limit) return stop(limit)
  const P = meta.layout.page,
    doc = view.state.doc,
    section = meta.word ? null : currentSection(),
    own = section?.node.attrs || {},
    edges = printLayoutOn() || meta.word ? hfEdges(P) : { head: bookHead(P), foot: bookFoot(P) }
  /** @type {any} */
  const draft = {
    ...Object.fromEntries(SHEET.map(k => [k, own[k] ?? P[k]])),
    ...{ gutter: P.gutter || 0, mirror: !!P.mirror, head: edges.head, foot: edges.foot },
    ...{ first: !!P.hdrFirst, diff: !!P.hdrDiffOddEven, vAlign: meta.layout.body.vAlign || '' },
    ...{ start: own.start || 'page', header: meta.settings.standardHeader || '' },
    numbers: meta.settings.standardNumbers !== false
  }
  const scopes = scopesNow(true)
  // כמו ב־Word: כשיש מקטעים, ברירת המחדל היא המקטע הזה
  /** @type {import('../../commands/sectionscope.js').Scope} */
  let scope = scopes.some(([k]) => k === 'section') ? 'section' : 'doc'

  const sheet = el('div', { class: 'mg-preview page-size-preview' })
  const orient = orientRow(draft, () => {
      paper.show()
      draw()
    }),
    paper = paperRows(draft, () => {
      orient.show()
      draw()
    })
  function draw() {
    sheet.replaceChildren(marginsPreview({ ...P, ...draft }))
  }
  const margin = (k, label) =>
    row(
      label,
      mm(draft[k], v => {
        draft[k] = v
        draw()
      })
    )
  const whole = el('div', { class: 'hint ps-whole' }, 'הכריכה, הכותרות והיישור לגובה חלים תמיד על כל החיבור.')
  const marginsTab = [
    ...margin('top', 'עליון'),
    ...margin('bottom', 'תחתון'),
    ...margin('inner', 'פנימי'),
    ...margin('outer', 'חיצוני'),
    ...margin('gutter', 'כריכה'),
    ...(meta.word
      ? []
      : row(
          'שוליים במראה',
          chk(
            draft.mirror,
            v => {
              draft.mirror = v
              draw()
            },
            '(פנימי וחיצוני מתחלפים בעמודים זוגיים)'
          )
        )),
    ...orient.nodes
  ]
  const tabs = innerTabs([
    ['שוליים', marginsTab],
    ['נייר', paper.nodes],
    ['פריסה', layoutRows(draft, !!section)]
  ])
  tabs.querySelectorAll('[role=tabpanel]')[Math.max(0, TABS.indexOf(tab))].dispatchEvent(new Event('show-panel'))
  const scopeRow = el(
    'div',
    { class: 'frm ps-scope' },
    ...row(
      'החלה על',
      sel(scopes, scope, v => {
        scope = v
        whole.hidden = scope === 'doc'
      })
    )
  )
  whole.hidden = scope === 'doc'
  const error = el('div', { role: 'alert', class: 'ps-error', hidden: true })
  const fail = text => {
    error.textContent = text
    error.hidden = false
    return false
  }
  function apply() {
    if (docState.meta !== meta || docState.view.state.doc !== doc) {
      toast('החיבור השתנה מאז שהחלון נפתח. יש לפתוח שוב את הגדרת העמוד.')
      return true
    }
    const wrong = problemIn(body, draft)
    if (wrong) return fail(wrong)
    const values = sheetOf(scope === 'doc' ? {} : P)
    if (scope === 'section' && section) values.start = draft.start
    if (scope === 'here' || scope === 'sel') values.start = 'page'
    writeWholeDoc(meta, draft, edges)
    return applyScoped(scope, values, M => {
      const page = M.layout.page,
        resized = page.w !== draft.w || page.h !== draft.h
      for (const k of SHEET) page[k] = draft[k]
      if (resized) page.size = sizeName(draft.w, draft.h)
      if (M.word) Object.assign(M.word, { movedMargins: true }, resized ? { resizePage: true } : null)
    })
  }
  // מה ששונה מהחיבור; null – כמו בחיבור. הרוחב והגובה הולכים יחד
  function sheetOf(base) {
    const values = Object.fromEntries(SHEET.map(k => [k, draft[k] === base[k] ? null : draft[k]]))
    if (values.w != null || values.h != null) Object.assign(values, { w: draft.w, h: draft.h })
    return values
  }
  const setDefault = () => {
    const wrong = problemIn(body, draft)
    return wrong ? fail(wrong) : saveAsDefault(draft)
  }
  const body = el(
    'div',
    { class: 'ps-dlg' },
    el('div', { class: 'mg-dlg' }, tabs, sheet),
    scopes.length > 1 ? scopeRow : null,
    whole,
    error
  )
  dialog({
    title: 'הגדרת עמוד',
    size: 'mid page-setup-dlg',
    body,
    buttons: [
      { label: 'אישור', cls: 'pri', click: apply },
      ...(meta.word ? [] : [{ label: 'קביעה כברירת מחדל', click: setDefault }]),
      { label: 'ביטול' }
    ]
  })
  draw()
  return true
}
