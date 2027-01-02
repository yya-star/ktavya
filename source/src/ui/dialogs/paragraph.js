// חלון פסקה: ריווח, הזחה מיוחדת, עדכון סגנון מהפסקה; חלון גופן
import { leadChars } from '../styles/leadfield.js'
import { linePoints, lineUnit, spacingCss } from '../../doc/spacing.js'
import { gapField, gapUnits, wordSpaceField } from './spacingfields.js'
import { officeRibbon } from '../shell/ribbon/places.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { dialog } from '../dom.js'
import { effective, eachTextblock, runCommand } from '../../commands.js'
import { HANG_LEAD, hangOf, hangTo } from '../../doc/hangindent.js'
import { hangName } from '../styles/styleparts.js'
import { cmToEm, emToCm } from '../../commands/paragraphMetrics.js'
import { checkRow, chk, fontOpts, num, row, sel } from './controls.js'
import { frameSection, tabsSection, indentEndRow } from './paraframe.js'
import {
  breakRows,
  cmIndents,
  directionRow,
  keepNextRow,
  lineSpacingCtl,
  outlineRow,
  setParaDefault,
  updateStyleFromPara,
  widowRow
} from './paraparts.js'
import { innerTabs, mainAndTopics } from './innertabs.js'
import { colsSettable } from '../../doc/sections.js'
import { leadCountSel, leadCountName } from '../styles/styleparts.js'
import { capInk } from '../../ornaments/looks.js'
import { capLooks, lookField } from '../looks/lookgrid.js'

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
  /** @type {Record<string, any>} */
  const f = {}
  const st =
    first.type.name === 'paragraph'
      ? docState.meta.styles.para[a.style || docState.meta.settings.defaultStyle] || docState.meta.styles.para.body
      : null
  // מה הסגנון קובע, בלי החריגה המקומית של הפסקה
  const byStyle = k => effective(first.type.create({ ...a, [k]: null }), k)
  const office = officeRibbon(userPrefs.prefs)
  let toCm = (_node, _attrs) => {} // המרת הכניסות שנבחרו בס״מ, לכל פסקה לפי הגודל שלה
  function apply() {
    const tr = v.state.tr
    eachTextblock(v.state, (n, pos) => {
      const na = { ...n.attrs }
      for (const [k, val] of Object.entries(f)) if (k in na) na[k] = val
      toCm(n, na)
      tr.setNodeMarkup(pos, null, na)
    })
    v.dispatch(tr)
    v.focus()
  }
  // כמו ב־Word: מה שנבחר כאן חל, והחלון הבא נפתח במקום הזה
  function andThen(id) {
    apply()
    modal.close()
    runCommand(id)
  }
  const modal = dialog({
    title: 'הגדרות פסקה',
    size: 'mid layout-paragraph',
    body: b => {
      b.append(
        el('div', { class: 'hint' }, 'שדה ריק = לפי הסגנון. השינוי חל על כל הפסקאות שבבחירה, וניתן לביטול ב-Ctrl+Z.')
      )
      let preview
      if (office) {
        const sample = el(
          'div',
          { class: 'office-para-preview', 'aria-label': 'תצוגה מקדימה' },
          'דוגמה לעיצוב הפסקה במסמך. כאן אפשר לראות את היישור ואת המרווחים בין שורות הטקסט.'
        )
        const draw = () => {
          const attrs = { ...a, ...f }
          const style = docState.meta.styles.para[attrs.style || docState.meta.settings.defaultStyle] || st
          const value = k => attrs[k] ?? style?.[k]
          const clamp = (n, max) => Math.max(0, Math.min(max, Number(n) || 0))
          // הזחה תלויה לפי הטקסט: בדוגמה – אחרי שתי מילים
          const firstIndent = hangOf(value('indent2')) ? -5 : Math.max(-5, Math.min(5, +value('firstIndent') || 0))
          const lh = attrs.lineHeight ? attrs.lineHeight * lineUnit(docState.meta) : style?.lh || 1.35
          sample.style.letterSpacing = sample.style.wordSpacing = ''
          sample.style.cssText += ';' + spacingCss({ track: value('track'), wordSpace: value('wordSpace') }).join(';')
          Object.assign(sample.style, {
            direction: attrs.dir === 'ltr' ? 'ltr' : 'rtl',
            textAlignLast: value('lastCenter') ? 'center' : 'auto',
            textAlign: value('align') || 'justify',
            lineHeight: attrs.lineExact
              ? Math.max(10, Math.min(26, +attrs.lineExact)) + 'pt'
              : String(Math.max(1, Math.min(2.5, Math.max(lh, (attrs.lineMin || 0) / 10.5)))),
            paddingBlockStart: clamp(value('spaceBefore'), 15) + 'pt',
            paddingBlockEnd: clamp(value('spaceAfter'), 15) + 'pt',
            paddingInlineStart: Math.max(-firstIndent, clamp(value('indent'), 6)) + 'em',
            paddingInlineEnd: clamp(value('indentEnd'), 6) + 'em',
            textIndent: firstIndent + 'em'
          })
        }
        draw()
        b.addEventListener('change', draw)
        b.addEventListener('input', e => {
          // פקדי המספרים משותפים לחלונות אחרים ומעדכנים את הטיוטה באירוע change.
          if (e.target.matches('.office-spacing input[type=number]')) {
            e.target.dispatchEvent(new Event('change'))
          }
          draw()
        })
        const near = text => el('div', { class: 'office-para-near', 'aria-hidden': 'true' }, text)
        preview = el('div', { class: 'office-para-sheet' }, near('הפסקה הקודמת'), sample, near('הפסקה הבאה'))
      }
      const section = name => el('h4', { class: 'frm-sec' }, name)
      const fontRows = [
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
      const alignment = [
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
        )
      ]
      const leadSel = leadCountSel(
          a.leadEnd ? 'until' : a.lead == null ? '' : String(a.lead),
          x => {
            f.lead = x === '' ? null : x === 'until' ? 0 : +x
            f.leadEnd = x === 'until' ? leadTo : null
          },
          st ? leadCountName(st) : ''
        ),
        untilName = el('label', {}, 'עד אילו תווים')
      let leadTo = a.leadEnd || st?.leadEnd || '.'
      const lead = [
        ...checkRow('מילה ראשונה', leadSel, {
          on: '1',
          off: '0',
          isOn: x => (x === '' ? !!(st?.lead || st?.leadEnd) : x !== '0')
        }),
        untilName,
        leadChars(leadSel, leadTo, v => (leadTo = f.leadEnd = v), [untilName])
      ]
      const cm = cmIndents(first, f)
      const inCm = {
        name: 'ס״מ',
        step: 0.1,
        usual: 1.27,
        show: em => emToCm(em, first),
        read: v => cmToEm(v, first)
      }
      if (office) toCm = cm.write
      const special = [
        ...checkRow(
          'הזחה מיוחדת',
          specialIndentCtl(
            { firstIndent: a.firstIndent, indent2: a.indent2 },
            ch => {
              const { firstIndent, hang } = ch
              f.indent2 = ch.indent2
              if (office) cm.set('firstIndent', firstIndent && emToCm(firstIndent, first))
              else f.firstIndent = firstIndent
              if (!hang || a.indent != null || f.indent != null) return
              if (office) cm.set('indent', emToCm(hang, first))
              else f.indent = hang
            },
            true,
            st ? describeIndent(st) : '',
            office ? inCm : EM
          ),
          { on: 'first', off: 'none', isOn: x => (x === '' ? !!(st?.indent2 || st?.firstIndent) : x !== 'none') }
        )
      ]
      const extra = [
        ...checkRow(
          'שורה אחרונה במרכז',
          sel(
            [
              ['', 'לפי הסגנון (' + (byStyle('lastCenter') ? 'כן' : 'לא') + ')'],
              ['1', 'כן'],
              ['0', 'לא']
            ],
            tri(a.lastCenter),
            x => {
              f.lastCenter = fromTri(x)
            }
          ),
          { on: '1', off: '0', isOn: x => (x === '' ? !!byStyle('lastCenter') : x === '1') }
        ),
        // במסמך Word האות היא פסקה משלה, והיא נוספת בכפתור שלה ולא כמאפיין של הפסקה
        ...(docState.meta.word
          ? []
          : [
              ...row(
                'אות פתיחה מוגדלת',
                chk(!!a.dropcap, x => {
                  f.dropcap = x || null
                })
              ),
              ...row(
                'מסגרת לאות',
                lookField(
                  () => capLooks({ color: capInk(docState.meta) }),
                  a.capLook || '',
                  x => (f.capLook = x || null),
                  'מסגרת לאות'
                )
              )
            ])
      ]
      const units = gapUnits()
      const gap = (label, key) => {
        // גובה השורה לפי מה שנבחר עכשיו בחלון, וגם לפני שהוא הוחל
        const line = () => {
          const now = { ...a, ...f }
          return linePoints({
            size: now.size || st?.size,
            lh: now.lineHeight ? now.lineHeight * lineUnit(docState.meta) : st?.lh,
            exact: now.lineExact
          })
        }
        const field = gapField(a[key], x => (f[key] = x), line, units)
        if (!office) return field
        field.placeholder = String(st?.[key] || 0)
        field.setAttribute('aria-label', label)
        return el('label', { class: 'office-para-gap' }, label, field)
      }
      const spacing = [
        section('ריווח'),
        ...row('ריווח שורות', lineSpacingCtl(a, f, st)),
        ...row(
          'רווח בין מילים (%)',
          wordSpaceField(a.wordSpace, x => (f.wordSpace = x), String(st?.wordSpace || 100))
        ),
        ...row(
          office ? 'מרווח בין פסקאות' : 'רווח לפני / אחרי',
          el(
            'div',
            { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
            gap('לפני', 'spaceBefore'),
            gap('אחרי', 'spaceAfter'),
            units,
            !office && st
              ? el(
                  'span',
                  { class: 'hint' },
                  '(לפי הסגנון: ' + (st.spaceBefore || 0) + ' / ' + (st.spaceAfter || 0) + ' נק׳)'
                )
              : null
          )
        ),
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
      const indents = [
        ...(office
          ? row(
              'כניסה (ס״מ)',
              el(
                'div',
                {},
                el('label', { class: 'office-para-cm' }, 'לפני הטקסט', cm.fields.indent),
                el('label', { class: 'office-para-cm' }, 'אחרי הטקסט', cm.fields.indentEnd)
              )
            )
          : [
              ...row(
                'הזחה מההתחלה (em)',
                num(a.indent, x => {
                  f.indent = x
                })
              ),
              ...indentEndRow(a, f)
            ]),
        ...row(
          'הזחות מראה',
          chk(
            !!a.mirror,
            x => {
              f.mirror = x || null
            },
            'בעמוד זוגי ההזחה מההתחלה ומהסוף מתחלפות'
          )
        )
      ]
      // טורים לפסקה (commands/paracols.js)
      const columns = colsSettable(docState.meta)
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
        : []
      const outlineHint = el(
        'div',
        { class: 'hint' },
        'פסקה עם רמת חלוקה מופיעה בחלונית המבנה ובתוכן העניינים, בלי להפוך לכותרת.'
      )
      const hint = el(
        'div',
        { class: 'hint', style: { marginTop: '10px' } },
        'כשיש התנגשות: ״שורה אחרונה במרכז״ גוברת על היישור בשורה האחרונה בלבד. ״שורה שנייה עד המילה השנייה״ חלה רק על השורה השנייה ואילך, ואינה מוסיפה רווחים לטקסט. בפסקה שממשיכה לעמוד הבא, ממורכזת השורה שמסיימת את הפסקה עצמה.'
      )
      if (office) {
        const tabs = innerTabs([
          [
            'כניסות ומרווחים',
            [
              ...alignment,
              ...outlineRow(a, f),
              ...directionRow(a, f),
              section('כניסה'),
              ...indents,
              ...special,
              ...spacing
            ]
          ],
          ['מעברי שורה ועמוד', [...widowRow(a, f), ...keepNextRow(a, f), ...breakRows(a, f)]],
          [
            'גופן ועיצוב',
            [
              ...fontRows,
              ...lead,
              ...extra,
              ...columns,
              ...row(
                'גבולות והצללה',
                el(
                  'button',
                  { type: 'button', class: 'btn', onclick: () => andThen('borders_dialog') },
                  'גבולות והצללה…'
                )
              ),
              hint
            ]
          ]
        ])
        tabs.querySelector('[role=tabpanel]').classList.add('office-spacing')
        b.append(tabs, preview)
      } else {
        const topics = [
          ['מסגרת', frameSection(a, f)],
          [
            'טורים ועימוד',
            [...keepNextRow(a, f), ...breakRows(a, f), ...widowRow(a, f), ...outlineRow(a, f), outlineHint, ...columns]
          ],
          ['טאבים', tabsSection(a, f)]
        ]
        b.append(
          mainAndTopics(
            [
              section('גופן'),
              ...fontRows,
              section('צורת הפסקה'),
              ...alignment,
              ...lead,
              ...special,
              ...extra,
              ...spacing
            ],
            [...topics, ['עוד הגדרות', indents]]
          ),
          hint
        )
      }
    },
    buttons: [
      { label: 'החלה', cls: 'pri', click: apply },
      ...(st
        ? [
            {
              label: 'עדכון הסגנון לפי הפסקה',
              title: 'כל הפסקאות בסגנון "' + st.name + '" יקבלו את העיצוב הזה',
              click: () => updateStyleFromPara(first, f)
            }
          ]
        : []),
      ...(st && office ? [{ label: 'קביעה כברירת מחדל', click: () => void setParaDefault(first, f) }] : []),
      ...(office ? [{ label: 'טאבים…', click: () => andThen('tabs_dialog') }] : []),
      { label: 'ביטול' }
    ]
  })
}

// הזחה מיוחדת אחת, כמו "מיוחדת" ב־Word: ללא / שורה ראשונה / תלויה / שורה שנייה עד המילה השנייה (של רושם).
// cur = { firstIndent, indent2 } (null = לפי הסגנון); set(changes) מקבל את השינויים. inherit=false בסגנון עצמו (אין "לפי הסגנון").
// unit – יחידת השדה: השם, הצעד, המידה הרגילה, והמרה מ־em ואליו
const EM = { name: 'em', step: 0.5, usual: 1.5, show: em => em, read: v => v }
function describeIndent(st) {
  if (hangOf(st.indent2)) return hangName(st.indent2)
  if (st.indent2) return 'שורה שנייה עד המילה השנייה'
  if (st.firstIndent > 0) return 'שורה ראשונה ' + st.firstIndent
  if (st.firstIndent < 0) return 'תלויה ' + -st.firstIndent
  return 'ללא'
}
export function specialIndentCtl(cur, set, inherit = true, hint = '', units = EM) {
  const fi = cur.firstIndent,
    byText = hangOf(cur.indent2)
  const mode = byText
    ? byText.lead
      ? 'lead'
      : 'to'
    : cur.indent2 === true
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
    step: units.step,
    min: 0,
    max: 20,
    value: fi ? units.show(Math.abs(fi)) : '',
    style: { width: '64px' },
    'aria-label': 'מידת ההזחה (' + units.name + ')'
  })
  const unit = el('span', { class: 'hint' }, units.name)
  const opts = [
    ...(inherit ? [['', 'לפי הסגנון' + (hint ? ' (' + hint + ')' : '')]] : []),
    ['none', 'ללא'],
    ['first', 'שורה ראשונה פנימה'],
    ['hang', 'הזחה תלויה (שאר השורות פנימה)'],
    // במסמך Word ההזחה היא מידה קבועה
    ...(docState.meta?.word && !byText
      ? []
      : [
          ['lead', 'הזחה תלויה מסוף דיבור המתחיל'],
          ['to', 'הזחה תלויה מתו לבחירה']
        ]),
    ['indent2', 'שורה שנייה בלבד, עד המילה השנייה']
  ]
  let chars = byText?.chars || ':'
  const s = sel(opts, mode, () => {
    if ((s.value === 'first' || s.value === 'hang') && !n.value) n.value = String(units.usual)
    apply()
  })
  s.setAttribute('aria-label', 'הזחה מיוחדת')
  const stop = leadChars(
    s,
    chars,
    v => {
      chars = v
      apply()
    },
    [],
    { on: 'to', label: 'התו שההזחה מתחילה אחריו' }
  )
  function show() {
    const m = s.value
    s.title =
      m === 'lead'
        ? 'השורות מתחילות מתחת למילה שאחרי דיבור המתחיל. פועל כשמוגדר דיבור המתחיל והוא נגמר בשורה הראשונה'
        : m === 'to'
          ? 'השורות מתחילות מתחת למילה שאחרי התו הראשון כזה. פועל כשהתו נמצא בשורה הראשונה'
          : ''
    n.style.display = unit.style.display = m === 'first' || m === 'hang' ? '' : 'none'
  }
  function apply() {
    const m = s.value,
      x = units.read(+n.value || 0)
    show()
    if (m === '') set({ firstIndent: null, indent2: null })
    else if (m === 'indent2' || m === 'lead' || m === 'to')
      set({
        firstIndent: inherit ? 0 : null,
        indent2: m === 'indent2' ? true : m === 'lead' ? HANG_LEAD : hangTo(chars)
      })
    else
      set({
        firstIndent: m === 'none' ? (inherit ? 0 : null) : m === 'first' ? x : -x,
        indent2: inherit ? false : false,
        hang: m === 'hang' ? x : 0
      })
  }
  n.addEventListener('change', apply)
  show()
  return el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' } }, s, n, unit, stop)
}
// חלון הגופן עבר ל־fontdlg.js (נוסף חלק "אפקטים")
export { fontDialog } from './fontdlg.js'
