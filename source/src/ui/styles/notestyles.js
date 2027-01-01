// סגנונות הביאורים בחלונית הסגנונות: "גוף הביאורים" (גופן וגודל לכל המערכות) ושורה לכל מערכת ביאורים.
// הערכים נשמרים במערכת עצמה (אותם שדות כמו בהגדרות › מערכות הערות), כך שיש להם מקום אחד בלבד.
// החלון בנוי כמו חלון הסגנון (stylecard.js): אותן לשוניות ואותם שמות.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { noteColsOf } from '../../doc/model.js'
import { draftGap, gapSyncRow } from '../dialogs/gapsync.js'
import { selectNoteSystem } from '../dialogs/settings/systems.js'
import { dialog } from '../dom.js'
import { chk, row, sel } from '../dialogs/controls.js'
import { innerTabs } from '../dialogs/innertabs.js'
import { editStyleCard, validateStyleFields } from './stylecard.js'
import { renderNotePreview } from './stylepreview.js'

export function describeSystem(sys) {
  const parts = []
  if (sys.smartIndent) parts.push('הזחת שורה שנייה')
  if (sys.lastCenter) parts.push('שורה אחרונה במרכז')
  const c = noteColsOf(docState.meta, sys)
  if (c > 1) parts.push(c + ' טורים בפריסת הדפסה')
  return parts.join(', ')
}

export function createSystemStyleEditor(sys, { onBodyStyle = null } = {}) {
  const meta = docState.meta
  const N = meta.styles.para.note || meta.styles.para.body || {}
  const d = { smartIndent: !!sys.smartIndent, lastCenter: !!sys.lastCenter, cols: String(noteColsOf(meta, sys)) }
  const gap = draftGap(meta)
  const sample = el('div', { class: 'style-specimen', dir: 'rtl' })
  const paint = () => renderNotePreview(sample, N, d)
  const set = k => v => {
    d[k] = v
    paint()
  }
  // הגופן והגודל משותפים לכל המערכות – מפנים לשם, באותה לשונית ובאותו שם כמו בחלון הסגנון
  const fontTab = [
    el(
      'div',
      { class: 'hint' },
      'הגופן, הגודל והריווח משותפים לכל מערכות הביאורים – בסגנון "גוף הביאורים". בעימוד התורני הגופן נקבע לכל מדור.'
    ),
    el(
      'button',
      {
        class: 'btn sm',
        type: 'button',
        onclick: onBodyStyle || (() => editStyleCard({ kind: 'para', id: 'note', st: N, name: 'גוף הביאורים' }))
      },
      'עריכת "גוף הביאורים"…'
    )
  ]
  const lastChk = chk(d.lastCenter, set('lastCenter')),
    indentChk = chk(d.smartIndent, set('smartIndent'), 'שורה שנייה בלבד, עד המילה השנייה')
  const paraTab = [...row('שורה אחרונה במרכז', lastChk), ...row('הזחה מיוחדת', indentChk)]
  const pages = [
    ['גופן', fontTab],
    ['פסקה', paraTab]
  ]
  // הערות סוף וכותרות צד לא נכנסות לבלוק הביאורים שבתחתית העמוד
  if (sys.role !== 'end' && sys.role !== 'side') {
    const cols = sel(
      [
        ['1', 'טור אחד'],
        ['2', 'שני טורים'],
        ['3', 'שלושה טורים']
      ],
      d.cols,
      set('cols')
    )
    cols.setAttribute('aria-label', 'טורים בפריסת הדפסה')
    // בעימוד הספר מספר הטורים בא מהמדור – שתי הגדרות נפרדות; כשהן שונות, מראים ומציעים להשוות (לא משנים לבד)
    const sec = meta.layout.sections.find(s => s.position === 'bottom' && s.systems?.includes(sys.id))
    const bookCols = String(Math.min(3, Math.max(1, sec?.columns || 1)))
    const same = el('div', { class: 'hint' })
    const syncHint = () => {
      same.hidden = !sec || bookCols === cols.value
      same.replaceChildren(
        'בעימוד הספר המדור "' +
          (sec?.title || '') +
          '" ב־' +
          bookCols +
          ' ' +
          (bookCols === '1' ? 'טור' : 'טורים') +
          '. ',
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              cols.value = bookCols
              cols.dispatchEvent(new Event('change'))
              syncHint()
            }
          },
          'כמו בעימוד הספר'
        )
      )
    }
    cols.addEventListener('change', syncHint)
    syncHint()
    pages.push([
      'עימוד',
      [
        ...row('טורים בפריסת הדפסה', cols),
        ...gapSyncRow(gap),
        el('div', { class: 'hint' }, 'הביאורים של המערכת בתחתית העמוד מתחלקים לטורים מאוזנים.'),
        same
      ]
    ])
  }
  paint()
  const body = el(
    'div',
    { class: 'style-ed' },
    el('p', { class: 'style-impact' }, 'חל על כל ביאור במערכת הזאת.'),
    el('div', { class: 'style-ed-main' }, innerTabs(pages, 'sysStyleTab')),
    el(
      'div',
      { class: 'style-preview-box' },
      sample,
      el('small', { class: 'style-preview-note' }, 'המחשה בלבד – חלוקת הטורים בעמוד נקבעת בעימוד')
    )
  )
  const apply = () => {
    if (!validateStyleFields(body)) return false
    // המצב של התיבות עצמן (גם אם סומנו בלי אירוע שינוי)
    sys.smartIndent = indentChk.querySelector('input').checked
    sys.lastCenter = lastChk.querySelector('input').checked
    gap.apply()
    const c = +d.cols
    // רק כשהשתנה; גם טור אחד נשמר – בעימוד הבסיסי ברירת המחדל שני טורים (doc/basiclayout.js)
    if (c !== noteColsOf(meta, sys) || sys.pwCols != null) sys.pwCols = c
    // הערות שוליים: אותו מספר גם בקובץ Word (w15:footnoteColumns)
    if (sys.role === 'foot') {
      if (c > 1) meta.settings.footCols = c
      else delete meta.settings.footCols
    }
    editorHooks.metaChanged()
    return true
  }
  return { body, apply }
}

export function editSystemStyle(sys) {
  const { body, apply } = createSystemStyleEditor(sys)
  dialog({
    title: 'סגנון הביאור · ' + (sys.name || sys.id),
    size: 'mid',
    body,
    buttons: [
      { label: 'עדכון', cls: 'pri', click: apply },
      {
        label: 'כל ההגדרות של המערכת',
        click: () => {
          selectNoteSystem(sys.id)
          services.ui.settings('systems')
        }
      },
      { label: 'ביטול' }
    ]
  })
}
