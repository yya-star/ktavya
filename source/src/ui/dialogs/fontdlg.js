// חלון גופן (Ctrl+D). עבר לכאן מ־paragraph.js, ונוסף חלק "אפקטים" כמו ב־Word – סוג וצבע קו תחתון,
// קו חוצה כפול, טקסט מוסתר, הגבהה/הנמכה בנקודות, ריווח אותיות, אותיות קטנות/גדולות (doc/runfx.js).
// השדות מראים את העיצוב בתחילת הבחירה; בהחלה משתנה רק מה שנגעו בו.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { dialog } from '../dom.js'
import { fontSelect, canQueryLocal, queryLocal, systemFonts } from '../../doc/fonts.js'
import { setMarkAttr, removeMarkType } from '../../commands.js'
import { schema } from '../../doc/schema.js'
import { UNDERLINES } from '../../doc/runfx.js'
import { row } from './controls.js'

const M = schema.marks
function marksAtSelection(state) {
  const { from, to, empty, $from } = state.selection
  if (state.storedMarks) return state.storedMarks
  if (empty) return $from.marks()
  let ms = null
  state.doc.nodesBetween(from, to, n => {
    if (ms) return false
    if (n.isText) ms = n.marks
  })
  return ms || $from.marks()
}
const select = (opts, val) => {
  const s = el('select', {})
  for (const [k, n] of opts) s.append(el('option', { value: k }, n))
  s.value = val
  return s
}

export function fontDialog() {
  const view = docState.activeView(),
    ms = marksAtSelection(view.state)
  const has = t => ms.find(m => m.type === M[t])
  const u = has('underline'),
    st = has('strike'),
    rz = has('raise'),
    ls = has('letterspace'),
    cp = has('caps')
  const dirty = new Set(),
    touch = (k, e) =>
      e.addEventListener('change', () => {
        dirty.add(k)
        preview()
      })

  const fam = fontSelect({ empty: '(ללא שינוי)' })
  const more =
    canQueryLocal() && !systemFonts().length
      ? el(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: async () => {
              try {
                const n = await queryLocal()
                more.textContent = 'נטענו ' + n + ' גופנים'
                more.disabled = true
              } catch (e) {
                more.textContent = 'הדפדפן לא אישר גישה לגופנים'
              }
            }
          },
          'הצגת כל הגופנים שמותקנים במחשב'
        )
      : null
  const size = el('input', { type: 'number', step: 0.5, min: 1, max: 400 })
  // ---- אפקטים ----
  const uKind = select(
    [['none', 'ללא'], ...UNDERLINES.map(([k, n]) => [k || 'single', n])],
    u ? u.attrs.kind || 'single' : 'none'
  )
  const uAuto = el('input', { type: 'checkbox', checked: u?.attrs.color ? null : true })
  const uColor = el('input', { type: 'color', value: u?.attrs.color || '#8a1c1c', 'aria-label': 'צבע הקו התחתון' })
  const uColorBox = el(
    'label',
    { style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
    uAuto,
    'בצבע הטקסט',
    uColor
  )
  const colorRow = row('צבע הקו', uColorBox)
  const posUnit = el('span', {}, 'נק׳')
  const strike = select(
    [
      ['none', 'ללא'],
      ['single', 'יחיד'],
      ['double', 'כפול']
    ],
    st ? (st.attrs.double ? 'double' : 'single') : 'none'
  )
  const hidden = el('input', { type: 'checkbox', checked: has('hidden') ? true : null })
  const posKind = select(
    [
      ['normal', 'רגיל'],
      ['up', 'מוגבה'],
      ['down', 'מונמך']
    ],
    rz ? (rz.attrs.pt > 0 ? 'up' : 'down') : 'normal'
  )
  const posPt = el('input', {
    type: 'number',
    step: 0.5,
    min: 0.5,
    max: 50,
    value: rz ? Math.abs(rz.attrs.pt) : 3,
    style: { width: '64px' },
    'aria-label': 'במידה (נקודות)'
  })
  const spacing = el('input', {
    type: 'number',
    step: 0.1,
    min: -10,
    max: 30,
    value: ls ? ls.attrs.pt : '',
    placeholder: 'רגיל',
    style: { width: '80px' },
    'aria-label': 'ריווח אותיות בנקודות'
  })
  const caps = select(
    [
      ['none', 'רגילות'],
      ['small', 'אותיות קטנות (Small caps)'],
      ['all', 'אותיות גדולות (ALL CAPS)']
    ],
    cp ? cp.attrs.kind : 'none'
  )
  for (const [k, e] of [
    ['font', fam],
    ['size', size],
    ['u', uKind],
    ['u', uAuto],
    ['u', uColor],
    ['strike', strike],
    ['hidden', hidden],
    ['pos', posKind],
    ['pos', posPt],
    ['spacing', spacing],
    ['caps', caps]
  ])
    touch(k, e)
  size.addEventListener('input', () => {
    dirty.add('size')
    preview()
  })
  uColor.addEventListener('input', () => {
    uAuto.checked = false
    dirty.add('u')
    preview()
  })

  const sample = el('span', {}, 'בְּרֵאשִׁית בָּרָא – אבגדהוזחטיכלמנסעפצקרשת Abc 123')
  const prev = el(
    'div',
    {
      class: 'ky-doc',
      style: {
        border: '1px solid var(--line)',
        padding: '12px',
        marginTop: '10px',
        fontSize: '16pt',
        background: '#fff',
        textAlign: 'center',
        minHeight: '2.2em'
      }
    },
    sample
  )
  function preview() {
    const s = sample.style
    s.fontFamily = fam.value ? `"${fam.value}"` : ''
    prev.style.fontSize = (size.value || 16) + 'pt'
    const k = uKind.value,
      deco = []
    if (k !== 'none') deco.push('underline')
    if (strike.value !== 'none') deco.push('line-through')
    s.textDecorationLine = deco.join(' ') || 'none'
    s.textDecorationStyle =
      strike.value === 'double' && k === 'none'
        ? 'double'
        : { double: 'double', dotted: 'dotted', dashed: 'dashed', wavy: 'wavy' }[k] || 'solid'
    s.textDecorationThickness = k === 'thick' ? '.12em' : ''
    s.textDecorationColor = k !== 'none' && !uAuto.checked ? uColor.value : ''
    s.opacity = hidden.checked ? '.45' : ''
    s.verticalAlign = posKind.value === 'normal' ? '' : (posKind.value === 'up' ? '' : '-') + (+posPt.value || 3) + 'pt'
    s.letterSpacing = spacing.value ? spacing.value + 'pt' : ''
    s.fontVariant = caps.value === 'small' ? 'small-caps' : ''
    s.textTransform = caps.value === 'all' ? 'uppercase' : ''
    // אין קו – אין שורת צבע; מיקום רגיל – אין מידה
    colorRow[0].style.display = k === 'none' ? 'none' : ''
    uColorBox.style.display = k === 'none' ? 'none' : 'inline-flex'
    posPt.style.display = posUnit.style.display = posKind.value === 'normal' ? 'none' : ''
  }
  preview()

  function apply() {
    if (dirty.has('font') && fam.value) setMarkAttr(M.font, { family: fam.value })
    if (dirty.has('size') && size.value) setMarkAttr(M.size, { pt: +size.value })
    if (dirty.has('u')) {
      if (uKind.value === 'none') removeMarkType(M.underline)
      else
        setMarkAttr(M.underline, {
          kind: uKind.value === 'single' ? null : uKind.value,
          color: uAuto.checked ? null : uColor.value
        })
    }
    if (dirty.has('strike')) {
      if (strike.value === 'none') removeMarkType(M.strike)
      else setMarkAttr(M.strike, { double: strike.value === 'double' || null })
    }
    if (dirty.has('hidden')) {
      if (hidden.checked) setMarkAttr(M.hidden, {})
      else removeMarkType(M.hidden)
    }
    if (dirty.has('pos')) {
      removeMarkType(M.sup)
      removeMarkType(M.sub)
      if (posKind.value === 'normal') removeMarkType(M.raise)
      else setMarkAttr(M.raise, { pt: (posKind.value === 'up' ? 1 : -1) * Math.min(50, Math.abs(+posPt.value) || 3) })
    }
    if (dirty.has('spacing')) {
      const v = +spacing.value
      if (!spacing.value || !v) removeMarkType(M.letterspace)
      else setMarkAttr(M.letterspace, { pt: Math.max(-10, Math.min(30, v)) })
    }
    if (dirty.has('caps')) {
      if (caps.value === 'none') removeMarkType(M.caps)
      else setMarkAttr(M.caps, { kind: caps.value })
    }
    if (dirty.has('hidden') && hidden.checked && !document.body.classList.contains('show-marks'))
      services.toast('הטקסט הוסתר. כדי לראות אותו בעורך: הצגת סימני עיצוב (¶)')
    docState.activeView().focus()
  }

  const sec = t => el('h4', { class: 'frm-sec' }, t)
  dialog({
    title: 'גופן',
    size: 'small',
    body: el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row('גופן', fam),
        ...row('גודל (נק׳)', size),
        sec('אפקטים'),
        ...row('קו תחתון', uKind),
        ...colorRow,
        ...row('קו חוצה', strike),
        ...row(
          'טקסט מוסתר',
          el(
            'label',
            { class: 'chk-line', style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
            hidden,
            el('span', {}, 'לא מודפס ולא נכנס לעימוד')
          )
        ),
        ...row(
          'מיקום',
          el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, posKind, posPt, posUnit)
        ),
        ...row('ריווח אותיות (נק׳)', spacing),
        ...row('אותיות לועזיות', caps)
      ),
      more,
      prev
    ),
    buttons: [{ label: 'החלה על הבחירה', cls: 'pri', click: apply }, { label: 'ביטול' }]
  })
}
