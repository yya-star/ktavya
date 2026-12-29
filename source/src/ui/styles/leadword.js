// "עיצוב מילה ראשונה": כמה מילים, באיזה גודל, ובאילו פסקאות – בחלון אחד עם דוגמה מהחיבור עצמו.
// כמות המילים נשמרת בפסקה או בסגנון (lead, leadEnd). הגודל וההדגשה הם של הסגנון (leadFmt), ולכן חלים על כל הפסקאות שלו.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { cssFont } from '../../doc/schema.js'
import { leadLook, leadOf, leadRange, styleOf } from '../../editor/plugins.js'
import { MetadataStep } from '../../editor/metastep.js'
import { effective, eachTextblock } from '../../commands/format.js'
import { dialog } from '../dom.js'
import { chk, num, row, sel } from '../dialogs/controls.js'
import { LEAD_CHOICES } from './bodynotes.js'

const choiceOf = ({ n, until }) => (until ? 'until' : n ? String(Math.min(n, 3)) : 'none')
const wordsOf = choice =>
  choice === 'until' ? { lead: 0, leadEnd: '.' } : { lead: choice === 'none' ? 0 : +choice, leadEnd: null }
const styleId = (meta, node) => {
  const id = node.attrs.style || meta.settings.defaultStyle || 'body'
  return meta.styles.para[id] ? id : 'body'
}
const isPara = node => node.type.name === 'paragraph'
const isCentered = node => effective(node, 'align') === 'center'

/** הפסקאות של ההיקף: 'here' – הבחירה או הפסקה שבה הסמן; אחרת מזהה סגנון */
function targets(scope) {
  const { state } = docState.view,
    found = []
  if (scope === 'here') eachTextblock(state, (node, pos) => isPara(node) && found.push({ node, pos }))
  else
    state.doc.descendants((node, pos) => {
      if (node.type.name === 'note') return false
      if (isPara(node) && styleId(docState.meta, node) === scope) found.push({ node, pos })
      return !node.isTextblock
    })
  return found
}

/** @param {{ scope: string, choice: string, bold: boolean, scale: number, skipCentered: boolean }} f */
export function applyLeadWord({ scope, choice, bold, scale, skipCentered }) {
  const { meta, view } = docState,
    words = wordsOf(choice),
    tr = view.state.tr,
    list = targets(scope),
    used = list.filter(t => !(skipCentered && isCentered(t.node))),
    skipped = list.filter(t => !used.includes(t)),
    before = docState.tab.metaSnapshot || JSON.stringify(meta),
    set = ({ node, pos }, attrs) => tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs })
  if (scope === 'here') used.forEach(t => set(t, words))
  else {
    const st = meta.styles.para[scope]
    st.lead = words.lead
    if (words.leadEnd) st.leadEnd = words.leadEnd
    else delete st.leadEnd
    // מה שנקבע ידנית בפסקה גובר על הסגנון, ולכן מתנקה
    for (const t of used)
      if (t.node.attrs.lead != null || t.node.attrs.leadEnd != null) set(t, { lead: null, leadEnd: null })
    for (const t of skipped) set(t, { lead: 0, leadEnd: null })
  }
  if (choice === 'none') {
    if (scope !== 'here') delete meta.styles.para[scope].leadFmt
  } else
    for (const id of scope === 'here' ? new Set(used.map(t => styleId(meta, t.node))) : [scope]) {
      const st = meta.styles.para[id]
      st.leadFmt = { ...st.leadFmt, bold, scale }
    }
  const after = JSON.stringify(meta)
  if (after !== before) tr.step(new MetadataStep(before, after))
  if (tr.steps.length) view.dispatch(tr.setMeta('closeHistory$', true))
  return used.length
}

export function leadWordDialog() {
  const { meta, view } = docState
  if (!meta || meta.word || meta.leaflet) {
    services.toast('עיצוב מילה ראשונה זמין בחיבור רושם רגיל')
    return null
  }
  const here = targets('here'),
    first = here[0]?.node,
    counts = new Map()
  view.state.doc.descendants(node => {
    if (node.type.name === 'note') return false
    if (isPara(node)) counts.set(styleId(meta, node), (counts.get(styleId(meta, node)) || 0) + 1)
    return !node.isTextblock
  })
  const nameOf = id => meta.styles.para[id].name || id
  const scopes = [
    ...(first ? [['here', here.length > 1 ? `ב־${here.length} הפסקאות שסימנתי` : 'רק בפסקה שבה הסמן']] : []),
    ...[...counts].map(([id, n]) => [id, `בכל הפסקאות בסגנון "${nameOf(id)}" (${n})`])
  ]
  if (!scopes.length) {
    services.toast('אין בחיבור פסקאות לעיצוב')
    return null
  }
  const now = first ? leadOf(meta, first) : { n: 0, until: null },
    look = first ? leadLook(meta, first) : { bold: true, scale: 1 }
  const f = {
    scope: scopes[0][0],
    choice: choiceOf(now) === 'none' ? '1' : choiceOf(now),
    bold: look.bold,
    scale: look.scale,
    skipCentered: true
  }
  const sample = el('p', { class: 'lead-sample', 'aria-label': 'דוגמה' }),
    note = el('div', { class: 'hint', role: 'status' })
  const change = key => v => {
    f[key] = v
    paint()
  }
  function paint() {
    const list = targets(f.scope),
      used = list.filter(t => !(f.skipCentered && isCentered(t.node))),
      node = used.find(t => t.node.textContent.trim())?.node,
      text = node?.textContent.slice(0, 180) || 'אמר רבי יוחנן כל האומר דבר בשם אומרו מביא גאולה לעולם.',
      st = (node && styleOf(meta, node)) || meta.styles.para.body,
      { lead, leadEnd } = wordsOf(f.choice),
      fake =
        node && node.textContent.length <= 180
          ? node
          : view.state.schema.nodes.paragraph.create(null, view.state.schema.text(text)),
      range = leadRange(fake, lead, leadEnd)
    const start = range ? fake.textBetween(0, range.to) : ''
    sample.style.fontFamily = cssFont(st.font)
    sample.replaceChildren(
      el('span', { style: { fontWeight: f.bold ? '700' : '400', fontSize: f.scale + 'em' } }, start),
      text.slice(start.length)
    )
    const styles = [...new Set(used.map(t => nameOf(styleId(meta, t.node))))]
    note.textContent = used.length
      ? `${used.length === 1 ? 'פסקה אחת תשתנה' : used.length + ' פסקאות ישתנו'}.` +
        (f.scope === 'here' ? ` הגודל וההדגשה חלים על כל המילים הראשונות בסגנון "${styles.join('", "')}".` : '')
      : 'אין כאן פסקאות מתאימות.'
  }
  const act = choice => close => {
    const n = applyLeadWord({ ...f, choice })
    close()
    const what = choice === 'none' ? 'העיצוב הוסר' : 'המילה הראשונה עוצבה'
    services.toast(`${what} ב־${n} פסקאות (Ctrl+Z מבטל)`)
  }
  const d = dialog({
    title: 'עיצוב מילה ראשונה',
    size: 'mid',
    body: el(
      'div',
      { class: 'lead-dlg' },
      el('p', { class: 'hint' }, 'מדגיש או מגדיל את תחילת הפסקה. הטקסט עצמו לא משתנה, וכותרות לא נוגעים בהן.'),
      el(
        'div',
        { class: 'frm' },
        ...row('איפה', sel(scopes, f.scope, change('scope'))),
        ...row(
          'כמה להדגיש',
          sel(
            LEAD_CHOICES.filter(([k]) => k !== 'none'),
            f.choice,
            change('choice')
          )
        ),
        ...row(
          'גודל (באחוזים מהטקסט)',
          num(Math.round(f.scale * 100), v => change('scale')(Math.min(300, Math.max(50, v || 100)) / 100), 10, 50, 300)
        ),
        ...row('הדגשה', chk(f.bold, change('bold'), 'אותיות מודגשות')),
        ...row('פסקאות ממורכזות', chk(f.skipCentered, change('skipCentered'), 'לדלג עליהן'))
      ),
      sample,
      note
    ),
    buttons: [
      { label: 'עיצוב', cls: 'pri', click: close => act(f.choice)(close) },
      { label: 'הסרת העיצוב', click: close => act('none')(close) },
      { label: 'ביטול' }
    ]
  })
  paint()
  return d
}
