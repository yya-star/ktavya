// "צורת המפרשים" – מקום אחד וברור לבחירת צורת כל מדור ביאורים:
// רציף או כל ביאור בשורה חדשה, עם ציון או בלי ציון (רק הדיבור המתחיל), וסוג הדיבור המתחיל.
// הכול נשמר בהגדרות העימוד של החיבור (layout.sections ו־systems) וניתן לביטול ב־Ctrl+Z.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'

const POS_NAMES = {
  bottom: 'תחתית העמוד',
  inner: 'צד פנימי',
  outer: 'צד חיצוני',
  right: 'צד ימין',
  left: 'צד שמאל',
  inline: 'בתוך הטקסט',
  end: 'סוף החיבור',
  margin: 'שוליים'
}
// סימון: full = ציון בגוף ובביאור; lead = ציון בגוף, בביאור רק הדיבור המתחיל; none = בלי ציון בכלל, רק הדיבור המתחיל
export const MARK_MODES = [
  ['full', 'ציון בגוף ובביאור'],
  ['lead', 'ציון בגוף; בביאור רק הדיבור המתחיל'],
  ['none', 'ללא ציון כלל – רק הדיבור המתחיל']
]

const DEFAULT_FMT = { main: 'paren-heb', ext: 'star', source: 'bracket-heb', foot: 'num', end: 'num' }
export function markModeOf(sec, meta) {
  const sys = meta.systems.filter(s => sec.systems.includes(s.id))
  if (!sys.length) return 'full'
  if (sys.every(s => s.markFmt === 'none' && (s.labelFmt || s.markFmt) === 'none')) return 'none'
  if (sys.every(s => (s.labelFmt || s.markFmt) === 'none')) return 'lead'
  return 'full'
}
export function setMarkMode(sec, meta, mode) {
  for (const s of meta.systems.filter(x => sec.systems.includes(x.id))) {
    // שומרים את סוג הציון הקודם כדי שאפשר יהיה לחזור אליו
    if (s.markFmt !== 'none') s.savedMarkFmt = s.markFmt
    if ((s.labelFmt || s.markFmt) !== 'none') s.savedLabelFmt = s.labelFmt || s.markFmt
    const mark = s.savedMarkFmt || DEFAULT_FMT[s.role] || 'paren-heb'
    const label = s.savedLabelFmt || mark
    if (mode === 'full') {
      s.markFmt = mark
      s.labelFmt = label
    } else if (mode === 'lead') {
      s.markFmt = mark
      s.labelFmt = 'none'
    } else {
      s.markFmt = 'none'
      s.labelFmt = 'none'
    }
  }
  // בלי ציון צריך דיבור המתחיל, אחרת אין לביאור שום פתיחה
  if (mode !== 'full' && (!sec.lead || sec.lead === 'none')) sec.lead = 'until'
}

// הסידורים המוכנים
/** @type {Array<[string,{runIn:boolean,mode:string,lead:string}]>} */
const PRESETS = [
  ['רציף כמו משנה ברורה', { runIn: true, mode: 'full', lead: 'until' }],
  ['רציף, רק דיבור המתחיל', { runIn: true, mode: 'none', lead: 'until' }],
  ['כל ביאור בשורה', { runIn: false, mode: 'full', lead: 'none' }]
]

export function openNotesForm() {
  const meta = docState.meta
  const changed = () => editorHooks.metaChanged()
  dialog({
    title: 'צורת המפרשים',
    size: 'mid',
    body: b => {
      const draw = () => {
        b.innerHTML = ''
        b.append(
          el(
            'div',
            { class: 'hint' },
            'לכל מדור ביאורים: רציף (הביאורים זה אחר זה בפסקה אחת, כמו במשנה ברורה) או כל ביאור בשורה חדשה; עם ציון (א) או בלי ציון, כשהביאור נפתח בדיבור המתחיל המודגש. הדיבור המתחיל "עד הנקודה" = המילים עד הנקודה הראשונה בביאור. השינוי נשמר בחיבור, בתבנית הנוכחית, וניתן לביטול ב־Ctrl+Z.'
          )
        )
        const secs = meta.layout.sections.filter(
          s => s.position !== 'hidden' && s.position !== 'margin' && s.systems.length
        )
        if (!secs.length) b.append(el('p', {}, 'אין מדורים עם מערכות ביאור בתבנית הזו.'))
        for (const s of secs) b.append(card(s, draw))
        b.append(
          el(
            'div',
            { class: 'hint', style: { marginTop: '8px' } },
            'הגדרות נוספות לכל מדור (מיקום, טורים, גופן, גודל וריווח): הגדרות › עימוד › מדורים.'
          )
        )
      }
      const card = (s, redraw) => {
        const names = meta.systems
          .filter(x => s.systems.includes(x.id))
          .map(x => x.name)
          .join(', ')
        const mode = markModeOf(s, meta)
        const radios = (name, opts, val, on) =>
          el(
            'div',
            { class: 'nf-radios' },
            ...opts.map(([k, n]) =>
              el(
                'label',
                {},
                el('input', {
                  type: 'radio',
                  name,
                  value: k,
                  checked: String(val) === String(k) || null,
                  onchange: () => {
                    on(k)
                    changed()
                    redraw()
                  }
                }),
                ' ' + n
              )
            )
          )
        const leadN = el('input', {
          type: 'number',
          min: 1,
          max: 12,
          step: 1,
          value: s.leadN || 2,
          style: { width: '56px' },
          onchange: e => {
            s.leadN = +e.target.value || 2
            changed()
            redraw()
          }
        })
        return el(
          'div',
          { class: 'sec-card nf-card', 'data-sec': s.id },
          el(
            'div',
            { class: 'sc-head' },
            el('b', {}, s.title),
            el('span', { class: 'hint' }, ' · ' + names + ' · ' + (POS_NAMES[s.position] || s.position))
          ),
          el(
            'div',
            { class: 'nf-presets' },
            ...PRESETS.map(([n, p]) =>
              el(
                'button',
                {
                  class: 'btn sm',
                  onclick: () => {
                    s.runIn = p.runIn
                    s.lead = p.lead
                    setMarkMode(s, meta, p.mode)
                    changed()
                    redraw()
                  }
                },
                n
              )
            )
          ),
          el(
            'div',
            { class: 'nf-grid' },
            el('span', { class: 'l' }, 'צורה'),
            radios(
              'ri-' + s.id,
              [
                ['1', 'רציף'],
                ['0', 'כל ביאור בשורה חדשה']
              ],
              s.runIn ? '1' : '0',
              v => {
                s.runIn = v === '1'
              }
            ),
            el('span', { class: 'l' }, 'סימון'),
            radios('mk-' + s.id, MARK_MODES, mode, v => setMarkMode(s, meta, v)),
            el('span', { class: 'l' }, 'דיבור המתחיל'),
            el(
              'div',
              { class: 'nf-radios' },
              radios(
                'ld-' + s.id,
                [
                  ['none', 'ללא'],
                  ['until', 'עד הנקודה'],
                  ['words', 'מילים ראשונות:']
                ],
                s.lead || 'none',
                v => {
                  s.lead = v
                  if (v === 'none' && markModeOf(s, meta) !== 'full') setMarkMode(s, meta, 'full')
                }
              ),
              s.lead === 'words' ? leadN : null
            )
          ),
          preview(s, mode)
        )
      }
      draw()
    },
    buttons: [{ label: 'סגירה', cls: 'pri' }]
  })
}

// תצוגה מקדימה קטנה של המדור
function preview(s, mode) {
  /** @type {Array<[string,string,string]>} */
  const notes = [
    ['א', 'בראשית', 'פירוש קצר על המילה.'],
    ['ב', 'ברא אלקים', 'עוד ביאור, וממשיך עוד מעט.'],
    ['ג', 'את השמים', 'ביאור שלישי.']
  ]
  const wrap = el('div', {
    class: 'nf-prev',
    style: { fontFamily: '"' + String(s.font || 'Frank Ruhl Libre').replaceAll('"', '') + '",serif' }
  })
  const body = el(
    'div',
    { class: 'nf-body' },
    'בְּרֵאשִׁית',
    mode !== 'none' ? el('sup', {}, '(א)') : '',
    ' בָּרָא אֱלֹהִים',
    mode !== 'none' ? el('sup', {}, '(ב)') : '',
    ' אֵת הַשָּׁמַיִם',
    mode !== 'none' ? el('sup', {}, '(ג)') : ''
  )
  const part = ([m, d, t]) => {
    const lead =
      s.lead === 'until'
        ? el('b', {}, d + '.')
        : s.lead === 'words'
          ? el(
              'b',
              {},
              (d + ' ' + t)
                .split(' ')
                .slice(0, s.leadN || 2)
                .join(' ')
            )
          : null
    const rest =
      s.lead === 'until'
        ? ' ' + t
        : s.lead === 'words'
          ? ' ' +
            (d + ' ' + t)
              .split(' ')
              .slice(s.leadN || 2)
              .join(' ')
          : d + '. ' + t
    return [mode === 'full' ? el('b', {}, '(' + m + ') ') : '', lead || '', rest]
  }
  const notesEl = s.runIn
    ? el('div', { class: 'nf-notes' }, ...notes.flatMap((n, i) => [...part(n), i < notes.length - 1 ? ' ' : '']))
    : el('div', { class: 'nf-notes' }, ...notes.map(n => el('div', {}, ...part(n))))
  wrap.append(body, el('hr'), notesEl)
  return wrap
}
