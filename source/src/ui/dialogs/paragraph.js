// חלון פסקה: ריווח, הזחה מיוחדת, עדכון סגנון מהפסקה; חלון גופן
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { effective, eachTextblock, WORD_SPACING, wordToLh, lhToWord } from '../../commands.js'
import { chk, fontOpts, num, row, sel } from './controls.js'
import { frameSection, tabsSection, indentEndRow } from './paraframe.js'
import { innerTabs } from './innertabs.js'
import { colsActive } from '../../doc/sections.js'
import { leadCountSel, leadCountName } from '../styles/styleparts.js'

// ===================== פסקה =====================
export function paraDialog() {
  const v = docState.view
  /** @type {import('prosemirror-model').Node | null} */
  let first = null
  eachTextblock(v.state, n => {
    if (!first) first = n
  })
  if (!first) {
    services.toast('הצב את הסמן בפסקה')
    return
  }
  const a = { ...first.attrs }
  const tri = val => (val == null ? '' : val ? '1' : '0')
  const fromTri = s => (s === '' ? null : s === '1')
  const f = {}
  const st =
    first.type.name === 'paragraph'
      ? docState.meta.styles.para[a.style || docState.meta.settings.defaultStyle] || docState.meta.styles.para.body
      : null
  const eff = k => effective(first, k)
  const inheritLbl = k =>
    '(לפי הסגנון: ' + (eff(k) === true ? 'כן' : eff(k) === false || eff(k) == null ? 'לא' : eff(k)) + ')'
  dialog({
    title: 'הגדרות פסקה',
    size: 'mid layout-paragraph',
    body: b => {
      b.append(
        el('div', { class: 'hint' }, 'שדה ריק = לפי הסגנון. השינוי חל על כל הפסקאות שבבחירה, וניתן לביטול ב-Ctrl+Z.')
      )
      // לשוניות פנימיות במקום גלילה ארוכה
      // אותן לשוניות ואותם שמות כמו בחלון הסגנון (ui/styles/stylecard.js)
      const pages = [
        [
          'גופן',
          [
            ...row(
              'סגנון',
              first.type.name === 'paragraph'
                ? sel(
                    Object.entries(docState.meta.styles.para)
                      .filter(([k]) => k !== 'note')
                      .map(([k, s]) => [k, s.name]),
                    a.style || 'body',
                    x => {
                      f.style = x === 'body' ? null : x
                    }
                  )
                : el('span', {}, 'כותרת רמה ' + a.level)
            ),
            ...row(
              'גופן',
              sel(fontOpts, a.font || '', x => {
                f.font = x || null
              })
            ),
            ...row(
              'גודל (נק׳)',
              num(a.size, x => {
                f.size = x
              })
            )
          ]
        ],
        [
          'פסקה',
          [
            ...row(
              'יישור',
              sel(
                [
                  ['', 'לפי הסגנון'],
                  ['justify', 'שני הצדדים'],
                  ['right', 'ימין'],
                  ['center', 'מרכז'],
                  ['left', 'שמאל']
                ],
                a.align || '',
                x => {
                  f.align = x || null
                }
              )
            ),
            ...row(
              'שורה אחרונה במרכז',
              sel(
                [
                  ['', 'לפי הסגנון ' + inheritLbl('lastCenter')],
                  ['1', 'כן'],
                  ['0', 'לא']
                ],
                tri(a.lastCenter),
                x => {
                  f.lastCenter = fromTri(x)
                }
              )
            ),
            el('h4', { class: 'frm-sec' }, 'הזחה'),
            ...row(
              'הזחה מההתחלה (em)',
              num(a.indent, x => {
                f.indent = x
              })
            ),
            ...indentEndRow(a, f),
            ...row(
              'הזחות מראה',
              chk(
                !!a.mirror,
                x => {
                  f.mirror = x || null
                },
                'בעמוד זוגי ההזחה מההתחלה ומהסוף מתחלפות'
              )
            ),
            ...row(
              'הזחה מיוחדת',
              specialIndentCtl(
                { firstIndent: a.firstIndent, indent2: a.indent2 },
                ch => {
                  f.firstIndent = ch.firstIndent
                  f.indent2 = ch.indent2
                  if (ch.hang && a.indent == null && f.indent == null) f.indent = ch.hang
                },
                true,
                st ? describeIndent(st) : ''
              )
            ),
            el('h4', { class: 'frm-sec' }, 'ריווח'),
            ...row(
              'רווח לפני / אחרי (נק׳)',
              el(
                'div',
                { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
                num(a.spaceBefore, x => {
                  f.spaceBefore = x
                }),
                num(a.spaceAfter, x => {
                  f.spaceAfter = x
                }),
                el(
                  'span',
                  { class: 'hint' },
                  st ? '(לפי הסגנון: ' + (st.spaceBefore || 0) + ' / ' + (st.spaceAfter || 0) + ')' : ''
                )
              )
            ),
            ...row('ריווח שורות', lineSpacingCtl(a, f, st)),
            ...row(
              'בין פסקאות באותו סגנון',
              sel(
                [
                  ['', 'לפי הסגנון'],
                  ['1', 'בלי רווח לפני ואחרי'],
                  ['0', 'עם הרווח הרגיל']
                ],
                a.ctxSpace == null ? '' : a.ctxSpace ? '1' : '0',
                x => {
                  f.ctxSpace = x === '' ? null : x === '1'
                }
              )
            )
          ]
        ],
        [
          'דיבור המתחיל',
          [
            ...row(
              'כמה מילים מודגשות',
              leadCountSel(
                a.leadEnd ? 'until' : a.lead == null ? '' : String(a.lead),
                x => {
                  f.lead = x === '' ? null : x === 'until' ? 0 : +x
                  f.leadEnd = x === 'until' ? '.' : null
                },
                st ? leadCountName(st) : ''
              )
            ),
            ...row(
              'אות פתיחה מוגדלת',
              chk(!!a.dropcap, x => {
                f.dropcap = x || null
              })
            )
          ]
        ],
        [
          'עימוד',
          [
            ...row(
              'שמור עם הפסקה הבאה',
              chk(!!a.keepNext, x => {
                f.keepNext = x || null
              })
            ),
            // כמו ב־Word
            ...row(
              'שורה יתומה/אלמנה',
              sel(
                [
                  ['', 'לפי הגדרת החיבור'],
                  ['1', 'לפחות 2 שורות בכל עמוד'],
                  ['0', 'מותר לפצל בכל שורה']
                ],
                a.widow == null ? '' : a.widow ? '1' : '0',
                x => {
                  f.widow = x === '' ? null : x === '1'
                }
              )
            ),
            ...row(
              'רמת חלוקה',
              sel(
                [
                  ['', 'גוף הטקסט'],
                  ['1', 'רמה 1'],
                  ['2', 'רמה 2'],
                  ['3', 'רמה 3'],
                  ['4', 'רמה 4']
                ],
                a.outline || '',
                x => {
                  f.outline = x ? +x : null
                }
              )
            ),
            el('div', { class: 'hint' }, 'פסקה עם רמת חלוקה מופיעה בחלונית המבנה ובתוכן העניינים, בלי להפוך לכותרת.'),
            // טורים לפסקה – בפריסת הדפסה ובתבנית "רגיל" (commands/paracols.js)
            ...(colsActive(docState.meta)
              ? row(
                  'טורים לפסקה',
                  sel(
                    [
                      ['', 'כמו הסגנון או החיבור'],
                      ...[1, 2, 3, 4, 5, 6].map(k => [String(k), k === 1 ? 'טור אחד (ברוחב מלא)' : k + ' טורים'])
                    ],
                    a.cols ? String(a.cols) : '',
                    x => {
                      f.cols = x ? +x : null
                    }
                  )
                )
              : [])
          ]
        ],
        ['גבול ורקע', frameSection(a, f)],
        ['טאבים', tabsSection(a, f)]
      ]
      b.append(innerTabs(pages, 'paraTab'))
      b.append(
        el(
          'div',
          { class: 'hint', style: { marginTop: '10px' } },
          'כשיש התנגשות: ״שורה אחרונה במרכז״ גוברת על היישור בשורה האחרונה בלבד. ״שורה שנייה עד המילה השנייה״ חלה רק על השורה השנייה ואילך, ואינה מוסיפה רווחים לטקסט. בפסקה שממשיכה לעמוד הבא, ממורכזת השורה שמסיימת את הפסקה עצמה.'
        )
      )
    },
    buttons: [
      {
        label: 'החלה',
        cls: 'pri',
        click: () => {
          const tr = v.state.tr
          eachTextblock(v.state, (n, pos) => {
            const na = { ...n.attrs }
            for (const [k, val] of Object.entries(f)) if (k in na) na[k] = val
            tr.setNodeMarkup(pos, null, na)
          })
          v.dispatch(tr)
          v.focus()
        }
      },
      ...(st
        ? [
            {
              label: 'עדכון הסגנון לפי הפסקה',
              title: 'כל הפסקאות בסגנון "' + st.name + '" יקבלו את העיצוב הזה',
              click: () => updateStyleFromPara(first, f)
            }
          ]
        : []),
      { label: 'ביטול' }
    ]
  })
}

// ריווח שורות כמו ב־Word – יחיד / 1.15 / 1.5 / כפול / מכפיל / בדיוק (נק׳)
function lineSpacingCtl(a, f, st) {
  let mode = '',
    val = null
  if (a.lineExact) {
    mode = 'exact'
    val = a.lineExact
  } else if (a.lineMin) {
    mode = 'min'
    val = a.lineMin
  } else if (a.lineHeight) {
    const w = lhToWord(a.lineHeight)
    const hit = WORD_SPACING.find(([x]) => Math.abs(Number(x) - w) < 0.005)
    mode = hit ? String(hit[0]) : 'mult'
    val = w
  }
  const box = el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } })
  const n = el('input', { type: 'number', step: 0.05, min: 0.5, max: 72, value: val ?? '', style: { width: '70px' } })
  const unit = el('span', { class: 'hint' })
  const styleW = st && st.lh ? lhToWord(st.lh) : null
  const s = sel(
    [
      ['', 'לפי הסגנון' + (styleW ? ' (' + styleW + ')' : '')],
      ...WORD_SPACING.map(([w, name]) => [String(w), name]),
      ['mult', 'מכפיל'],
      ['min', 'לפחות (נקודות)'],
      ['exact', 'בדיוק (נקודות)']
    ],
    mode,
    () => sync(true)
  )
  function sync(changed) {
    const m = s.value
    n.style.display = m === 'mult' || m === 'exact' || m === 'min' ? '' : 'none'
    unit.textContent = m === 'exact' || m === 'min' ? 'נק׳' : m === 'mult' ? '× (1 = יחיד)' : ''
    if (changed && (m === 'exact' || m === 'min') && !n.value) n.value = Math.round((st ? st.size * st.lh : 18) * 2) / 2
    if (changed && m === 'mult' && !n.value) n.value = styleW || 1.2
    if (!changed) return
    apply()
  }
  function apply() {
    const m = s.value
    f.lineMin = null
    if (m === '') {
      f.lineHeight = null
      f.lineExact = null
    } else if (m === 'exact') {
      f.lineExact = +n.value || null
      f.lineHeight = null
    } else if (m === 'min') {
      f.lineMin = +n.value || null
      f.lineExact = null
      f.lineHeight = null
    } else if (m === 'mult') {
      f.lineHeight = n.value ? wordToLh(+n.value) : null
      f.lineExact = null
    } else {
      f.lineHeight = wordToLh(+m)
      f.lineExact = null
    }
  }
  n.addEventListener('change', apply)
  box.append(s, n, unit)
  sync(false)
  return box
}
// הזחה מיוחדת אחת, כמו "מיוחדת" ב־Word: ללא / שורה ראשונה / תלויה / שורה שנייה עד המילה השנייה (של רושם).
// cur = { firstIndent, indent2 } (null = לפי הסגנון); set(changes) מקבל את השינויים. inherit=false בסגנון עצמו (אין "לפי הסגנון").
function describeIndent(st) {
  if (st.indent2) return 'שורה שנייה עד המילה השנייה'
  if (st.firstIndent > 0) return 'שורה ראשונה ' + st.firstIndent
  if (st.firstIndent < 0) return 'תלויה ' + -st.firstIndent
  return 'ללא'
}
export function specialIndentCtl(cur, set, inherit = true, hint = '') {
  const fi = cur.firstIndent
  const mode =
    cur.indent2 === true
      ? 'indent2'
      : fi == null
        ? inherit
          ? ''
          : 'none'
        : fi > 0
          ? 'first'
          : fi < 0
            ? 'hang'
            : 'none'
  const n = el('input', {
    type: 'number',
    step: 0.5,
    min: 0,
    max: 20,
    value: fi ? Math.abs(fi) : '',
    style: { width: '64px' },
    'aria-label': 'מידת ההזחה (em)'
  })
  const unit = el('span', { class: 'hint' }, 'em')
  const opts = [
    ...(inherit ? [['', 'לפי הסגנון' + (hint ? ' (' + hint + ')' : '')]] : []),
    ['none', 'ללא'],
    ['first', 'שורה ראשונה פנימה'],
    ['hang', 'הזחה תלויה (שאר השורות פנימה)'],
    ['indent2', 'שורה שנייה ואילך עד המילה השנייה']
  ]
  const s = sel(opts, mode, () => {
    if ((s.value === 'first' || s.value === 'hang') && !n.value) n.value = 1.5
    apply()
  })
  s.setAttribute('aria-label', 'הזחה מיוחדת')
  function show() {
    const m = s.value
    n.style.display = unit.style.display = m === 'first' || m === 'hang' ? '' : 'none'
  }
  function apply() {
    const m = s.value,
      x = +n.value || 0
    show()
    if (m === '') set({ firstIndent: null, indent2: null })
    else if (m === 'indent2') set({ firstIndent: inherit ? 0 : null, indent2: true })
    else
      set({
        firstIndent: m === 'none' ? (inherit ? 0 : null) : m === 'first' ? x : -x,
        indent2: inherit ? false : false,
        hang: m === 'hang' ? x : 0
      })
  }
  n.addEventListener('change', apply)
  show()
  return el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' } }, s, n, unit)
}
// עדכון סגנון הפסקה לפי ההגדרות המקומיות שלה (כמו "עדכן סגנון כך שיתאים לבחירה" ב־Word)
const STYLE_FROM_PARA = {
  align: 'align',
  lastCenter: 'lastCenter',
  indent2: 'indent2',
  lead: 'lead',
  indent: 'indent',
  firstIndent: 'firstIndent',
  spaceBefore: 'spaceBefore',
  spaceAfter: 'spaceAfter',
  lineHeight: 'lh',
  font: 'font',
  size: 'size'
}
function updateStyleFromPara(node, f) {
  const v = docState.view,
    a = { ...node.attrs, ...f }
  const id = a.style || docState.meta.settings.defaultStyle || 'body'
  const st = docState.meta.styles.para[id]
  if (!st) return
  for (const [k, sk] of Object.entries(STYLE_FROM_PARA)) if (a[k] != null) st[sk] = a[k]
  if (a.lineExact && st.size) st.lh = Math.round((a.lineExact / st.size) * 1000) / 1000
  if (docState.meta.word && st.word) st.wordDirty = true // נשמר גם בקובץ ה־Word
  // הפסקאות שבבחירה מאבדות את החריגה המקומית (הערכים עברו לסגנון)
  const tr = v.state.tr
  eachTextblock(v.state, (n, pos) => {
    const na = { ...n.attrs }
    for (const k of [...Object.keys(STYLE_FROM_PARA), 'lineExact']) na[k] = null
    tr.setNodeMarkup(pos, null, na)
  })
  v.dispatch(tr)
  editorHooks.metaChanged()
  services.toast('הסגנון "' + st.name + '" עודכן')
}

// חלון הגופן עבר ל־fontdlg.js (נוסף חלק "אפקטים")
export { fontDialog } from './fontdlg.js'
