// כלי טקסט עברי: הסרת טעמים או ניקוד, גרשיים וגרש אמיתיים, מקף עברי, ניקוי רווחים,
// ותיקון גרשיים בזמן ההקלדה. כל פעולה היא עסקה אחת (Ctrl+Z מבטל אותה כולה), בכל החיבור או בטקסט המסומן,
// ואם רוצים – גם בתוך הביאורים.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { dialog, toast } from '../dom.js'
import { TextScanner } from '../../editor/textops.js'

const HEB = 'א-ת'
const MARKS = '֑-ׇ'
// טעמי המקרא ומתג (בלי מקף, פסק, סוף פסוק ונון הפוכה, שהם סימני פיסוק)
const TAAMIM_RE = /[֑-ֽ֯]/g
// כל הניקוד והטעמים, בלי ־ ׀ ׃ ׆
const ALLMARKS_RE = /[֑-ׇֽֿׁׂׅׄ]/g

// כל כלל: שם, תיאור, ופונקציה שמחזירה רשימת החלפות [מאינדקס, עד, טקסט חדש] במחרוזת של פסקה
export const TEXT_RULES = [
  {
    id: 'taamim',
    name: 'הסרת טעמי המקרא',
    hint: 'משאיר את הניקוד, מסיר טעמים ומתג',
    find: t => matches(t, TAAMIM_RE, '')
  },
  {
    id: 'nikud',
    name: 'הסרת ניקוד וטעמים',
    hint: 'טקסט נקי בלי ניקוד; המקף העברי, הפסק וסוף הפסוק נשארים',
    find: t => matches(t, ALLMARKS_RE, '')
  },
  {
    id: 'gershayim',
    name: 'גרשיים וגרש עבריים',
    hint: 'ר"ת ← ר״ת, ר\' יוסף ← ר׳ יוסף (רק בין אותיות עבריות)',
    find: t => [
      ...matches(t, new RegExp(`(?<=[${HEB}][${MARKS}]*)["“”„](?=[${HEB}])`, 'g'), '״'),
      ...matches(
        t,
        new RegExp(`(?<=[${HEB}][${MARKS}]*)['‘’](?![${HEB}]*['‘’])(?=[\\s.,:;)\\]־]|$|[${HEB}])`, 'g'),
        '׳'
      )
    ]
  },
  {
    id: 'maqaf',
    name: 'מקף עברי',
    hint: 'מקף רגיל בין שתי מילים עבריות, בלי רווחים ← ־',
    find: t => matches(t, new RegExp(`(?<=[${HEB}][${MARKS}]*)-(?=[${HEB}])`, 'g'), '־')
  },
  {
    id: 'spaces',
    name: 'ניקוי רווחים',
    hint: 'רווח כפול ← רווח אחד; בלי רווח לפני פסיק, נקודה ונקודתיים',
    find: t => [...matches(t, / {2,}/g, ' '), ...matches(t, / +(?=[.,:;!?])/g, '')]
  },
  {
    id: 'edges',
    name: 'רווחים בתחילת פסקה ובסופה',
    hint: 'רווחים וטאבים לפני המילה הראשונה ואחרי האחרונה',
    find: t => [...matches(t, /^[ \t\u00a0]+/g, ''), ...matches(t, /[ \t\u00a0]+$/g, '')]
  },
  {
    id: 'emptyparas',
    name: 'פסקאות ריקות כפולות',
    hint: 'שתי פסקאות ריקות ויותר ברצף ← אחת (פסקה ריקה אחת נשארת)',
    find: () => [],
    blocks: (doc, from, to) => emptyRuns(doc, from, to)
  }
]

// פסקאות ריקות שבאות מיד אחרי פסקה ריקה – למחיקה. פסקה עם מעבר עמוד או מקטע לפניה לא נחשבת ריקה (היא חלק מהעימוד)
function emptyRuns(doc, from, to) {
  const out = []
  let prevEmpty = false
  doc.forEach((n, pos) => {
    // הסוף שלה כבר נמחק במעקב אחר שינויים
    if (!n.childCount && n.attrs.tc?.del) return
    const empty = n.type.name === 'paragraph' && n.childCount === 0 && !n.attrs.breakBefore
    if (empty && prevEmpty && pos >= from && pos + n.nodeSize <= to)
      out.push({ from: pos, to: pos + n.nodeSize, text: '' })
    prevEmpty = empty
  })
  return out
}

function matches(text, re, replacement) {
  const out = []
  for (const m of text.matchAll(re)) out.push([m.index, m.index + m[0].length, replacement])
  return out
}

export class TextTools {
  // כל ההחלפות בחיבור לפי הכללים שנבחרו, במיקומים של המסמך (מהסוף להתחלה)
  static changes(doc, ruleIds, { notes = true, from = 0, to = doc.content.size } = {}) {
    const rules = TEXT_RULES.filter(r => ruleIds.includes(r.id)),
      out = []
    for (const seg of TextScanner.segments(doc, notes)) {
      const found = rules.flatMap(r => r.find(seg.text))
      // החלפות חופפות: הראשונה גוברת
      found.sort((a, b) => a[0] - b[0])
      let end = -1
      for (const [a, z, rep] of found) {
        if (a < end) continue
        const pa = seg.posMap[a],
          pz = z > a ? seg.posMap[z - 1] : pa
        if (pa < 0 || pz < 0 || pz - pa !== z - 1 - a) continue
        if (pa < from || pz + 1 > to) continue
        out.push({ from: pa, to: pz + 1, text: rep })
        end = z
      }
    }
    for (const r of rules) if (r.blocks) out.push(...r.blocks(doc, from, to))
    return out.sort((a, b) => b.from - a.from)
  }

  static apply(view, ruleIds, opts) {
    const list = TextTools.changes(view.state.doc, ruleIds, opts)
    if (!list.length) return 0
    const tr = view.state.tr
    for (const c of list) {
      if (c.text) tr.insertText(c.text, c.from, c.to)
      else tr.delete(c.from, c.to)
    }
    view.dispatch(tr.scrollIntoView())
    return list.length
  }

  // גרשיים בהקלדה: "ר"ת" – כשמקלידים אות אחרי מירכאה שאחרי אות עברית, המירכאה הופכת לגרשיים.
  // גרש: אות עברית + ' ואחריה רווח, פיסוק או אות. מירכאות סוגרות (אחרי מילה ולפני רווח) לא משתנות.
  static smartInput(view, text) {
    if (docState.meta?.settings?.gershayim === false || text.length !== 1) return false
    const { $from, empty } = view.state.selection
    if (!empty || $from.parentOffset < 2) return false
    const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 6), $from.parentOffset, null, '￼')
    const prev = before.at(-1),
      base = before
        .slice(0, -1)
        .replace(new RegExp(`[${MARKS}]+$`), '')
        .at(-1)
    if (!base || !new RegExp(`[${HEB}]`).test(base)) return false
    const isLetter = new RegExp(`[${HEB}]`).test(text)
    let rep = null
    if (prev === '"' && isLetter) rep = '״'
    else if (prev === "'" && (isLetter || /[\s.,:;)\]]/.test(text))) rep = '׳'
    if (!rep) return false
    const pos = $from.pos
    view.dispatch(view.state.tr.insertText(rep + text, pos - 1, pos))
    return true
  }

  static open() {
    new TextTools().show()
  }

  constructor() {
    this.o = { rules: ['gershayim', 'maqaf'], notes: true, ...(userPrefs.prefs.textTools || {}) }
    const sel = docState.view.state.selection
    this.inSelection = !sel.empty && sel.to - sel.from > 2
    this.useSel = this.inSelection
  }

  args() {
    const sel = docState.view.state.selection
    return { notes: this.o.notes, ...(this.inSelection && this.useSel ? { from: sel.from, to: sel.to } : {}) }
  }

  show() {
    const o = this.o
    const count = el('div', { class: 'hint', role: 'status' })
    const refresh = () => {
      userPrefs.prefs.textTools = o
      userPrefs.savePrefs()
      if (!o.rules.length) {
        count.textContent = 'לא נבחרה פעולה'
        return
      }
      const n = TextTools.changes(docState.view.state.doc, o.rules, this.args()).length
      count.textContent = n ? `${n} שינויים יבוצעו` : 'אין מה לשנות'
    }
    const body = el(
      'div',
      { class: 'brackets-dlg text-tools' },
      ...TEXT_RULES.map(r =>
        el(
          'label',
          { class: 'chk tt-rule' },
          el('input', {
            type: 'checkbox',
            checked: o.rules.includes(r.id) || null,
            onchange: e => {
              o.rules = e.target.checked ? [...new Set([...o.rules, r.id])] : o.rules.filter(x => x !== r.id)
              refresh()
            }
          }),
          el('span', {}, el('b', {}, r.name), el('span', { class: 'hint' }, ' – ' + r.hint))
        )
      ),
      el(
        'div',
        { class: 'br-row' },
        el(
          'label',
          { class: 'chk' },
          el('input', {
            type: 'checkbox',
            checked: o.notes || null,
            onchange: e => {
              o.notes = e.target.checked
              refresh()
            }
          }),
          'גם בתוך הביאורים'
        ),
        this.inSelection
          ? el(
              'label',
              { class: 'chk' },
              el('input', {
                type: 'checkbox',
                checked: true,
                onchange: e => {
                  this.useSel = e.target.checked
                  refresh()
                }
              }),
              'רק בטקסט המסומן'
            )
          : el('span', { class: 'hint' }, 'בכל החיבור')
      ),
      count,
      el('div', { class: 'hint' }, 'הפעולה היא צעד אחד: Ctrl+Z מבטל אותה. גרשיים בזמן ההקלדה: הגדרות › כתיבה.')
    )
    refresh()
    dialog({
      title: 'כלי טקסט עברי',
      size: 'small',
      body,
      buttons: [
        {
          label: 'ביצוע',
          cls: 'pri',
          click: close => {
            const n = TextTools.apply(docState.view, o.rules, this.args())
            close()
            toast(n ? `בוצעו ${n} שינויים` : 'לא נמצא מה לשנות')
          }
        },
        { label: 'סגירה' }
      ]
    })
  }
}

// תווים מיוחדים לכתיבה תורנית: לחיצה מוסיפה את התו במקום הסמן (גם בתוך ביאור פתוח)
export const SPECIAL_CHARS = [
  [
    'פיסוק עברי',
    [
      ['־', 'מקף'],
      ['׳', 'גרש'],
      ['״', 'גרשיים'],
      ['׀', 'פסק'],
      ['׃', 'סוף פסוק'],
      ['׆', 'נון הפוכה'],
      ['–', 'קו מפריד'],
      ['—', 'קו ארוך'],
      ['…', 'שלוש נקודות']
    ]
  ],
  [
    'מירכאות וסימנים',
    [
      ['„', 'פתיחה'],
      ['”', 'סגירה'],
      ['«', ''],
      ['»', ''],
      ['§', 'סעיף'],
      ['¶', 'פסקה'],
      ['※', ''],
      ['❖', ''],
      ['✡', 'מגן דוד'],
      ['·', 'נקודה אמצעית']
    ]
  ],
  [
    'שמות',
    [
      ['ה’', 'ה׳ בגרש'],
      ['ד׳', 'ד׳'],
      ['ה׳', 'ה׳'],
      ['אלקים', ''],
      ['יקוק', '']
    ]
  ],
  [
    'רווחים',
    [
      [' ', 'רווח קשיח'],
      [' ', 'רווח דק'],
      ['‏', 'סימן ימין לשמאל'],
      ['‎', 'סימן שמאל לימין']
    ]
  ]
]

export function openSpecialChars() {
  const target = docState.activeView()
  dialog({
    title: 'תווים מיוחדים',
    size: 'small',
    body: (host, close) => {
      host.classList.add('special-chars')
      for (const [group, list] of SPECIAL_CHARS) {
        host.append(el('h4', {}, group))
        const row = el('div', { class: 'sc-row' })
        for (const [ch, name] of list)
          row.append(
            el(
              'button',
              {
                class: 'btn sc',
                title: name || ch,
                onclick: () => {
                  const v = docState.activeView() || target
                  v.dispatch(v.state.tr.insertText(ch).scrollIntoView())
                  v.focus()
                }
              },
              el('span', { class: 'sc-ch' }, ch.trim() ? ch : '␣'),
              name ? el('span', { class: 'sc-n' }, name) : ''
            )
          )
        host.append(row)
      }
    }
  })
}
