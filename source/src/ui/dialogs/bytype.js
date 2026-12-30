// עיצוב לפי סוג תוכן – יישור, שורה אחרונה במרכז, גופן, גודל וריווח לכל הטקסט הראשי או לכל ביאורי מדור מסוים בבת אחת.
// טקסט ראשי = סגנון ברירת המחדל של החיבור (וגם פסקאות שעוצבו ידנית, אם מסמנים). ביאורים = המדור בתבנית העימוד.
// השינוי נשמר בחיבור ונרשם כצעד אחד (Ctrl+Z מבטל).
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { fontSelect } from '../../doc/fonts.js'
import { chk, row, sel } from './controls.js'
import { schema } from '../../doc/schema.js'
import { TRACK, WORD_SPACE, cleanWordSpace } from '../../doc/spacing.js'

const ALIGNS = [
  ['', 'ללא שינוי'],
  ['justify', 'שני הצדדים'],
  ['right', 'ימין'],
  ['center', 'מרכז'],
  ['left', 'שמאל']
]

export function formatByType() {
  const meta = docState.meta
  if (!meta || meta.word || meta.leaflet) {
    services.toast('עיצוב לפי סוג תוכן זמין בחיבור רושם רגיל')
    return
  }
  const sysName = id => meta.systems.find(s => s.id === id)?.name || id
  const targets = [
    ['body', 'הטקסט הראשי (כל פסקאות הגוף)'],
    ['notes', 'כל הביאורים'],
    ...meta.layout.sections
      .filter(s => s.systems.length && s.position !== 'hidden')
      .map(s => ['sec:' + s.id, 'ביאורים: ' + (s.title || s.systems.map(sysName).join(', '))])
  ]
  let target = 'body'
  const f = { align: '', lastCenter: '', font: '', size: '', lh: '', manual: true }
  const spaces = Object.fromEntries(
    [
      ['wordSpace', 5, ...WORD_SPACE],
      ['track', 5, ...TRACK],
      ['spaceBefore', 0.5, 0, 144],
      ['spaceAfter', 0.5, 0, 144]
    ].map(([k, step, min, max]) => [
      k,
      el('input', { type: 'number', step, min, max, style: { width: '8em' }, placeholder: 'ללא שינוי' })
    ])
  )
  const gapRows = [
    ...row('רווח לפני פסקה (נק׳)', spaces.spaceBefore),
    ...row('רווח אחרי פסקה (נק׳)', spaces.spaceAfter)
  ]
  const num = step => {
    const i = el('input', { type: 'number', step, min: 0, style: { width: '8em' }, placeholder: 'ללא שינוי' })
    return i
  }
  const sizeI = num(0.5),
    lhI = num(0.05)
  const fontS = fontSelect({ empty: 'ללא שינוי', current: '' })
  const lastRow = el('div', {})
  const manualRow = el('div', {})
  const cur = el('div', { class: 'hint' })
  const show = () => {
    const isBody = target === 'body'
    lastRow.hidden = manualRow.hidden = !isBody
    for (const e of gapRows) e.hidden = !isBody
    const st = meta.styles.para[meta.settings.defaultStyle || 'body'] || meta.styles.para.body
    const sec = sectionsOf(meta, target)[0]
    if (target === 'notes') return (cur.textContent = 'השינוי יחול על כל המדורים שבחיבור.')
    cur.textContent = isBody
      ? `כרגע: ${st.font}, ${st.size}pt, ריווח ${st.lh}${wordsNow(st)}, יישור ${alignName(st.align)}${st.lastCenter ? ', שורה אחרונה במרכז' : ''}`
      : `כרגע: ${sec.font}, ${sec.fontSize}pt, ריווח ${sec.lh}${wordsNow(sec)}, יישור ${alignName(sec.align || 'justify')}`
  }
  dialog({
    title: 'עיצוב לפי סוג תוכן',
    size: 'mid',
    body: b => {
      b.append(
        el('div', { class: 'hint' }, 'משנה בבת אחת את כל הטקסט מסוג אחד. שדה "ללא שינוי" נשאר כמו שהוא. Ctrl+Z מבטל.')
      )
      const tsel = sel(targets, target, v => {
        target = v
        show()
      })
      b.append(
        el(
          'div',
          { class: 'frm' },
          ...row('על מה', tsel),
          el('span'),
          cur,
          ...row(
            'יישור',
            sel(ALIGNS, '', v => {
              f.align = v
            })
          ),
          ...row(
            'שורה אחרונה במרכז',
            (lastRow.append(
              sel(
                [
                  ['', 'ללא שינוי'],
                  ['1', 'כן'],
                  ['0', 'לא']
                ],
                '',
                v => {
                  f.lastCenter = v
                }
              )
            ),
            lastRow)
          ),
          ...row('גופן', fontS),
          ...row('גודל (נקודות)', sizeI),
          ...row('ריווח שורות', lhI),
          ...row('רווח בין מילים (%, הרגיל 100)', spaces.wordSpace),
          ...row('ריווח אותיות (אלפיות)', spaces.track),
          ...gapRows,
          ...row(
            '',
            (manualRow.append(
              chk(
                true,
                v => {
                  f.manual = v
                },
                'גם פסקאות שעוצבו ידנית (מבטל בהן את העיצוב הידני של מה ששונה)'
              )
            ),
            manualRow)
          )
        )
      )
      show()
    },
    buttons: [
      {
        label: 'החלה',
        cls: 'pri',
        click: () => {
          f.font = fontS.value
          f.size = sizeI.value
          f.lh = lhI.value
          for (const [k, i] of Object.entries(spaces)) f[k] = i.value
          apply(target, f)
        }
      },
      { label: 'ביטול' }
    ]
  })
}
const wordsNow = x => (x.wordSpace ? `, רווח בין מילים ${x.wordSpace}%` : '')
const sectionsOf = (meta, target) =>
  meta.layout.sections.filter(s =>
    target === 'notes' ? s.systems.length && s.position !== 'hidden' : 'sec:' + s.id === target
  )
// שדה ריק – בלי שינוי; הערך הרגיל מוחק את ההגדרה
function putSpacing(to, f) {
  const done = []
  for (const k of ['wordSpace', 'track']) {
    if (f[k] == null || f[k] === '') continue
    const v = k === 'track' ? Math.max(TRACK[0], Math.min(TRACK[1], +f[k] || 0)) : cleanWordSpace(f[k])
    if (v) to[k] = v
    else delete to[k]
    done.push(k)
  }
  return done
}
const alignName = a => (ALIGNS.find(x => x[0] === a) || [, a])[1]

export function apply(target, f) {
  const meta = docState.meta
  const size = parseFloat(f.size),
    lh = parseFloat(f.lh)
  if (target === 'body') {
    const id = meta.settings.defaultStyle || 'body'
    const st = meta.styles.para[id] || meta.styles.para.body
    const changed = []
    if (f.align) {
      st.align = f.align
      changed.push('align')
    }
    if (f.lastCenter) {
      st.lastCenter = f.lastCenter === '1'
      changed.push('lastCenter')
    }
    if (f.font) st.font = f.font
    if (size > 0) st.size = size
    if (lh > 0) {
      st.lh = lh
      changed.push('lineHeight')
    }
    changed.push(...putSpacing(st, f))
    for (const k of ['spaceBefore', 'spaceAfter'])
      if (f[k] != null && f[k] !== '') {
        st[k] = Math.max(0, Math.min(144, +f[k] || 0))
        changed.push(k)
      }
    // פסקאות הגוף בסגנון ברירת המחדל שיש בהן עיצוב ידני של אותו מאפיין – העיצוב הידני מתבטל (כדי שהשינוי ייראה בכולן)
    if (f.manual && changed.length) {
      const v = docState.view,
        tr = v.state.tr
      v.state.doc.forEach((n, pos) => {
        if (n.type !== schema.nodes.paragraph || (n.attrs.style && n.attrs.style !== id)) return
        const a = { ...n.attrs }
        let any = false
        for (const k of changed)
          if (a[k] != null) {
            a[k] = null
            any = true
          }
        if (any) tr.setNodeMarkup(pos, null, a)
      })
      if (tr.docChanged) v.dispatch(tr)
    }
  } else {
    const list = sectionsOf(meta, target)
    if (!list.length) return
    for (const sec of list) {
      if (f.align) sec.align = f.align
      if (f.font) sec.font = f.font
      if (size > 0) sec.fontSize = size
      if (lh > 0) sec.lh = lh
      putSpacing(sec, f)
    }
  }
  editorHooks.metaChanged()
  services.toast('העיצוב הוחל' + (target === 'body' ? ' על הטקסט הראשי' : ' על הביאורים') + ' (Ctrl+Z מבטל)')
}

// הסבר קצר על כל אפשרויות הדיבור המתחיל (נפתח מהקבוצה "הדגשת מילים ראשונות")
export function diburHelp() {
  dialog({
    title: 'הדגשת מילים ראשונות (דיבור המתחיל)',
    size: 'mid',
    body: b =>
      b.append(
        el(
          'div',
          { style: { lineHeight: 1.7 } },
          el(
            'p',
            {},
            el('b', {}, 'בפסקה בגוף: '),
            '"מילה ראשונה" מדגיש את המילה הראשונה בפסקה, ולחיצה שנייה מבטלת. "מילה נוספת" ו"מילה פחות" משנים כמה מילים מודגשות, ו"עד הנקודה" מדגיש עד הנקודה הראשונה. הסגנון "פסקה עם דיבור המתחיל" מדגיש מעצמו את המילה הראשונה.'
          ),
          el(
            'p',
            {},
            el('b', {}, 'בכל החיבור: '),
            '"הדגשת מילים ראשונות אוטומטית" מדגיש בכל פסקה את המילים הפותחות, אם הן נגמרות בנקודה או במקף (עד 5 מילים).'
          ),
          el('p', {}, el('b', {}, 'בטקסט מסומן: '), '"דיבור המתחיל (סגנון תווים)" מדגיש בדיוק את מה שסימנתם.'),
          el(
            'p',
            {},
            el('b', {}, 'בביאורים: '),
            'ב"צורת המפרשים" בוחרים לכל מדור אם הביאור נפתח בדיבור המתחיל מודגש, ואם יש לידו ציון (א) או רק הדיבור המתחיל.'
          )
        )
      ),
    buttons: [{ label: 'סגירה' }]
  })
}
