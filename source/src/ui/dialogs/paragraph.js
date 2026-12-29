// חלון פסקה: ריווח, הזחה מיוחדת, עדכון סגנון מהפסקה; חלון גופן
import { leadChars } from '../styles/leadfield.js'
import { linePoints, spacingCss } from '../../doc/spacing.js'
import { gapField, gapUnits, wordSpaceField } from './spacingfields.js'
import { officeRibbon } from '../shell/ribbon/places.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { effective, eachTextblock, WORD_SPACING, wordToLh, lhToWord } from '../../commands.js'
import { checkRow, chk, fontOpts, num, row, sel } from './controls.js'
import { frameSection, tabsSection, indentEndRow } from './paraframe.js'
import { innerTabs, mainAndTopics } from './innertabs.js'
import { colsSettable } from '../../doc/sections.js'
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
  // מה הסגנון קובע, בלי החריגה המקומית של הפסקה
  const byStyle = k => effective(first.type.create({ ...a, [k]: null }), k)
  dialog({
    title: 'הגדרות פסקה',
    size: 'mid layout-paragraph',
    body: b => {
      b.append(
        el('div', { class: 'hint' }, 'שדה ריק = לפי הסגנון. השינוי חל על כל הפסקאות שבבחירה, וניתן לביטול ב-Ctrl+Z.')
      )
      const office = officeRibbon(userPrefs.prefs)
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
          const firstIndent = Math.max(-5, Math.min(5, +value('firstIndent') || 0))
          const lh = attrs.lineHeight || style?.lh || 1.35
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
        preview = el('div', { class: 'office-para-sheet' }, sample)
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
      const special = [
        ...checkRow(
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
        ...row(
          'אות פתיחה מוגדלת',
          chk(!!a.dropcap, x => {
            f.dropcap = x || null
          })
        )
      ]
      const units = gapUnits()
      const gap = (label, key) => {
        // גובה השורה לפי מה שנבחר עכשיו בחלון, וגם לפני שהוא הוחל
        const line = () => {
          const now = { ...a, ...f }
          return linePoints({ size: now.size || st?.size, lh: now.lineHeight || st?.lh, exact: now.lineExact })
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
        )
      ]
      const topics = [
        ['מסגרת', frameSection(a, f)],
        [
          'טורים ועימוד',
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
            // טורים לפסקה (commands/paracols.js)
            ...(colsSettable(docState.meta)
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
        ['טאבים', tabsSection(a, f)]
      ]
      const hint = el(
        'div',
        { class: 'hint', style: { marginTop: '10px' } },
        'כשיש התנגשות: ״שורה אחרונה במרכז״ גוברת על היישור בשורה האחרונה בלבד. ״שורה שנייה עד המילה השנייה״ חלה רק על השורה השנייה ואילך, ואינה מוסיפה רווחים לטקסט. בפסקה שממשיכה לעמוד הבא, ממורכזת השורה שמסיימת את הפסקה עצמה.'
      )
      if (office) {
        const tabs = innerTabs([
          ['כניסות ומרווחים', [...alignment, ...indents, ...special, ...spacing]],
          ['גופן ועיצוב', [...fontRows, ...lead, ...extra, hint]],
          ...topics
        ])
        tabs.querySelector('[role=tabpanel]').classList.add('office-spacing')
        b.append(tabs, preview)
      } else {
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
  wordSpace: 'wordSpace',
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
