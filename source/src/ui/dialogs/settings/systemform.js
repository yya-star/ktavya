// הגדרות › מערכות הערות: הטופס של המערכת הנבחרת (במקום טבלה של 13 עמודות וכרטיסי מפריד נפרדים)
// כל ההגדרות של מערכת אחת במקום אחד: שם ותפקיד, הציון בגוף ובהערה, מספור, פסקת ההערה, המפריד.
import { el, MARK_FORMATS } from '../../../util.js'
import { RULE_STYLES, setRuleStyle } from '../../../doc/notelook.js'
import { RESETS, setStart } from '../../../doc/notenumbers.js'
import { roomForSide } from '../../../doc/notetypes.js'
import { ROLES, renameSystem, noteColsOf } from '../../../doc/model.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { keyWarning } from './keys.js'
import { keyName } from '../../../editor/notes.js'
import { MARK_POSITIONS, MARK_GAPS } from '../../../doc/docstyles.js'
import { chk, fontOpts, num, sel, txt, row, recordKey } from '../controls.js'
import { docGap, gapSyncRow } from '../gapsync.js'

// "כמו הסטנדרט" = איפה הביאורים נפתחים שנבחר בשורת המצב (לא חל בתצוגת דפים – שם הביאורים תמיד בתחתית העמוד)
export const EDIT_MODES = [
  ['default', 'כמו הסטנדרט (מומלץ)'],
  ['line', 'מתחת לשורה'],
  ['popup', 'מרחפת'],
  ['inline', 'בזרימה'],
  ['paragraph', 'מתחת לפסקה'],
  ['panel', 'חלונית בתחתית החלון']
]
/** @type {Array<[string, string, number, number, number]>} */
const RULE_DIMS = [
  ['ruleWidth', 'רוחב המפריד (%)', 5, 100, 1],
  ['ruleThickness', 'עובי הקו (נק׳)', 0.25, 6, 0.25],
  ['ruleSpace', 'רווח אחרי המפריד (נק׳)', 0, 36, 0.5]
]

const pair = (a, b) => el('span', { class: 'sf-pair' }, a, b)
const sec = name => el('h4', { class: 'frm-sec' }, name)

// s = המערכת; changed = שינוי במסמך; redraw = ציור מחדש של הלשונית (כשמשתנה שם/צבע שמופיע ברשימה)
export function systemForm(meta, s, changed, redraw, organized = false) {
  const tagged = (id, nodes) => {
    if (organized) nodes.forEach(n => (n.dataset.systemField = id))
    return nodes
  }
  const field = (id, ...args) => tagged(id, row(...args))
  const fmtOpts = Object.entries(MARK_FORMATS).map(([k, f]) => [k, f.name])
  const keyIn = el('input', {
    type: 'text',
    class: 'keyin',
    value: keyName(s.key),
    readonly: true,
    title: 'לחץ והקש צירוף מקשים; Delete לביטול'
  })
  const warn =
    userPrefs.prefs?.uxNotes === false ? null : el('span', { role: 'status' }, keyWarning(s.key, 'note:' + s.id))
  recordKey(keyIn, k => {
    if (warn) {
      warn.textContent = keyWarning(k, 'note:' + s.id)
      if (warn.textContent) return
    }
    s.key = k
    keyIn.value = keyName(k)
    changed()
  })
  const custom = s.sepLabel && s.sepLabel !== 'name'
  const sepTxt = el('input', {
    type: 'text',
    value: custom ? s.sepLabel : '',
    placeholder: 'טקסט משלי',
    disabled: custom ? null : true,
    onchange: e => {
      const t = e.target.value.trim()
      if (t) {
        s.sepLabel = t
        changed()
      }
    }
  })
  const sepKind = sel(
    [
      ['', 'בלי טקסט'],
      ['name', 'שם המערכת'],
      ['text', 'טקסט משלי']
    ],
    custom ? 'text' : s.sepLabel || '',
    v => {
      sepTxt.disabled = v !== 'text'
      if (v === 'text') {
        const t = sepTxt.value.trim() || s.name
        sepTxt.value = t
        s.sepLabel = t
      } else if (v) s.sepLabel = v
      else delete s.sepLabel
      changed()
    }
  )
  return el(
    'div',
    { class: 'frm frm2 sys-form' },
    sec('שם ותפקיד'),
    ...field(
      'name',
      'שם',
      txt(s.name, v => {
        if (v && v !== s.name) renameSystem(meta, s.id, v)
        else s.name = v
        changed()
        redraw()
      })
    ),
    ...field(
      'role',
      'תפקיד',
      sel(Object.entries(ROLES), s.role, v => {
        s.role = v
        changed()
        redraw()
      })
    ),
    ...(s.role === 'side'
      ? field(
          'side',
          'מקום בדף',
          sel(
            [
              ['', 'כותרת צד (לפי "עיצוב כותרות צד")'],
              ['right', 'הערה בצד ימין'],
              ['left', 'הערה בצד שמאל']
            ],
            s.side || '',
            v => {
              if (v) s.side = v
              else delete s.side
              roomForSide(meta, s)
              changed()
              redraw()
            }
          )
        )
      : []),
    ...field('key', 'קיצור (פותח וסוגר)', warn ? pair(keyIn, warn) : keyIn),
    ...field(
      'color',
      'צבע',
      el('input', {
        type: 'color',
        value: s.color,
        onchange: e => {
          s.color = e.target.value
          changed()
          redraw()
        }
      })
    ),
    ...field(
      'edit',
      'צורת העריכה',
      sel(EDIT_MODES, s.edit || 'default', v => {
        s.edit = v
        changed()
      })
    ),
    ...field(
      'triggers',
      'תווי פתיחה/סגירה',
      pair(
        txt(
          s.open,
          v => {
            s.open = v.slice(0, 2)
            changed()
          },
          { style: 'width:34px;text-align:center', title: 'תו פתיחה' }
        ),
        txt(
          s.close,
          v => {
            s.close = v.slice(0, 2)
            changed()
          },
          { style: 'width:34px;text-align:center', title: 'תו סגירה' }
        )
      )
    ),
    sec('הציון'),
    ...field(
      'mark',
      'ציון בגוף',
      sel(fmtOpts, s.markFmt, v => {
        s.markFmt = v
        changed()
      })
    ),
    ...field(
      'label',
      'סימון בהערה',
      sel(fmtOpts, s.labelFmt || s.markFmt, v => {
        s.labelFmt = v
        changed()
      })
    ),
    ...field(
      'affix',
      'קידומת/סיומת',
      pair(
        txt(
          s.prefix,
          v => {
            s.prefix = v
            changed()
          },
          { style: 'width:40px', title: 'קידומת' }
        ),
        txt(
          s.suffix,
          v => {
            s.suffix = v
            changed()
          },
          { style: 'width:40px', title: 'סיומת' }
        )
      )
    ),
    ...field(
      'placement',
      'מיקום הציון',
      sel(MARK_POSITIONS, s.markPos || (s.raise ? 'super' : 'base'), v => {
        s.markPos = v
        s.raise = v === 'super' || v === 'half'
        changed()
      })
    ),
    ...field(
      'size',
      'גודל הציון',
      num(
        s.markSize,
        v => {
          s.markSize = v || 0.75
          changed()
        },
        0.05,
        0.4,
        1.5
      )
    ),
    ...field(
      'gap',
      'רווח מהמילה',
      sel(MARK_GAPS, s.markGap || 'thin', v => {
        s.markGap = v
        changed()
      })
    ),
    ...field(
      'markSide',
      'צד הציון',
      sel(
        [
          ['after', 'אחרי המילה'],
          ['before', 'לפני המילה']
        ],
        s.markSide || 'after',
        v => {
          s.markSide = v
          changed()
        }
      )
    ),
    ...field(
      'font',
      'גופן הציון',
      sel(fontOpts, s.markFont, v => {
        s.markFont = v
        changed()
      })
    ),
    ...field(
      'markColor',
      'צבע הציון בעמוד',
      sel(
        [
          ['text', 'כמו הטקסט'],
          ['system', 'צבע המערכת']
        ],
        s.markColor || 'text',
        v => {
          s.markColor = v
          changed()
        }
      )
    ),
    ...field(
      'bold',
      'הדגשה',
      chk(
        s.markBold !== false,
        v => {
          s.markBold = v
          changed()
        },
        'ציון מודגש'
      )
    ),
    sec('מספור ופסקת ההערה'),
    ...field(
      'reset',
      'מספור',
      sel(RESETS, s.reset, v => {
        s.reset = v
        changed()
      })
    ),
    ...field(
      'start',
      'המספר הראשון',
      num(
        s.start || 1,
        v => {
          setStart(s, v)
          changed()
        },
        1,
        1,
        9999
      )
    ),
    ...field(
      'indent',
      'שורה שנייה',
      chk(
        s.smartIndent,
        v => {
          s.smartIndent = v
          changed()
        },
        'הזחת שורה שנייה'
      )
    ),
    ...field(
      'center',
      'שורה אחרונה',
      chk(
        s.lastCenter,
        v => {
          s.lastCenter = v
          changed()
        },
        'מרכוז אחרונה'
      )
    ),
    ...(s.role === 'end' || s.role === 'side'
      ? []
      : field(
          'columns',
          'טורים בפריסת הדפסה',
          sel(
            [
              ['1', 'טור אחד'],
              ['2', 'שני טורים'],
              ['3', 'שלושה טורים']
            ],
            String(noteColsOf(meta, s)),
            v => {
              // גם טור אחד נשמר: בעימוד הבסיסי ברירת המחדל שני טורים (doc/basiclayout.js)
              s.pwCols = +v
              // הערות שוליים: אותו מספר גם בקובץ Word (w15:footnoteColumns)
              if (s.role === 'foot') {
                if (+v > 1) meta.settings.footCols = +v
                else delete meta.settings.footCols
              }
              changed()
            }
          )
        )),
    ...(s.role === 'end' || s.role === 'side' ? [] : tagged('colGap', gapSyncRow(docGap(meta), changed))),
    // בפריסת הדפסה כל ביאור בשורה משלו; ב"עימוד בסיסי" (doc/basiclayout.js) אפשר ברצף
    ...(s.role === 'end' || s.role === 'side'
      ? []
      : field(
          'runIn',
          'בעימוד הבסיסי',
          sel(
            [
              ['', 'כל ביאור בשורה חדשה'],
              ['1', 'ברצף – הביאור הבא באותה שורה']
            ],
            s.pwRunIn ? '1' : '',
            v => {
              if (v) s.pwRunIn = true
              else delete s.pwRunIn
              changed()
            }
          )
        )),
    sec('המפריד שמעל המערכת'),
    ...field(
      'separator',
      'מפריד',
      sel([['', 'לפי ברירת המחדל'], ...RULE_STYLES], s.separator || '', v => {
        setRuleStyle(meta, v, s.id)
        changed()
      })
    ),
    ...field('separatorText', 'טקסט במפריד', pair(sepKind, sepTxt)),
    ...RULE_DIMS.flatMap(([key, label, min, max, step]) =>
      field(
        key,
        label,
        num(
          s[key],
          v => {
            if (v == null) delete s[key]
            else if (v >= min && v <= max) s[key] = v
            changed()
          },
          step,
          min,
          max
        )
      )
    ),
    ...field(
      'ruleColor',
      'צבע המפריד',
      pair(
        el('input', {
          type: 'color',
          value: s.ruleColor || '#9b8f7c',
          onchange: e => {
            s.ruleColor = e.target.value
            changed()
          }
        }),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              for (const k of ['ruleWidth', 'ruleThickness', 'ruleSpace', 'ruleColor']) delete s[k]
              changed()
              redraw()
            }
          },
          'איפוס מידות וצבע'
        )
      )
    )
  )
}
