// @ts-check
// חלון תוכן העניינים וחלון רשימת האיורים: כותרת, רמות, מוליך, מספרי עמודים ועיצוב של כל רמה, עם תצוגה מקדימה.
import { docState } from '../../ctx/doc.js'
import { captionLabels, countCaptions } from '../../doc/captions.js'
import {
  cleanLevelLooks,
  LEADERS,
  leaderOf,
  lookAttrs,
  lookOfToc,
  MAX_LEVEL,
  TOC_LOOKS,
  tocDOM,
  usualIndent
} from '../../doc/toclook.js'
import { el } from '../../util.js'
import { chk, num, row, sel, txt } from './controls.js'
import { findBlock } from '../../editor/refblocks.js'
import { blockDialog, wideHint } from './refblock.js'

const SAMPLE = [
  ['פרק א׳ פתיחה', 1, '3'],
  ['סימן א׳ דיני השכמה', 2, '4'],
  ['סעיף א׳ מודה אני', 3, '4'],
  ['ענף א׳ הערות', 4, '5'],
  ['סימן ב׳ דיני ברכות', 2, '11'],
  ['פרק ב׳ המשך', 1, '27']
]
/** תוכן עניינים לדוגמה במראה שנבחר, גם לגלריה שברצועה @param {any} a */
export function tocSample(a) {
  const rows = a.of
    ? [1, 2, 3].map(n => ({ id: String(n), level: 1, text: `${a.of} ${n}: דוגמה` }))
    : SAMPLE.map(([text, level], i) => ({ id: String(i), level: +level, text: String(text) })).filter(
        e => e.level <= a.depth
      )
  const box = tocDOM(a, rows)
  box
    .querySelectorAll('.tocp')
    .forEach((p, i) => (p.textContent = a.of ? String(i * 4 + 5) : String(SAMPLE[i % SAMPLE.length][2])))
  return el('div', { class: 'toc-sample ky-doc', dir: 'rtl', 'aria-hidden': 'true' }, box)
}

/** @param {number | null} [pos] בלוק קיים; בלי – המסומן או הראשון בחיבור, ואם אין – חדש */
export function tocDialog(pos = null) {
  const node = pos == null ? null : docState.view.state.doc.nodeAt(pos),
    at = node ? { pos: /** @type {number} */ (pos), node } : findBlock('toc', a => !a.of)
  if (at?.node.attrs.of) return figuresDialog(at)
  blockDialog('toc', at, 'תוכן עניינים', st => fields(st), { size: 'toc-dialog' })
}

/** @param {{ pos: number, node: any } | null} [at] */
export function figuresDialog(at = null) {
  const { doc } = docState.view.state,
    used = countCaptions(doc, docState.meta).map(c => c.cap.label),
    labels = captionLabels(doc, docState.meta)
  const selected = at || (docState.view.state.selection.node?.attrs.of ? findBlock('toc', a => !!a.of) : null)
  const titleOf = label => ({ איור: 'רשימת איורים', טבלה: 'רשימת טבלאות' })[label] || 'רשימה: ' + label
  const of = used[0] || labels[0]
  blockDialog(
    'toc',
    selected,
    'רשימת איורים וטבלאות',
    (st, refresh = { now: () => {} }) => {
      const title = txt(st.title, v => (st.title = v)),
        label = sel(
          labels.map(l => [l, l]),
          st.of,
          v => {
            if (st.title === titleOf(st.of)) st.title = title.value = titleOf(v)
            st.of = v
            refresh.now()
          }
        )
      return [
        ...row('הכיתובים', label),
        ...fields(st, title, refresh),
        used.length ? null : wideHint('עדיין אין בחיבור כיתובים ממוספרים. מוסיפים אותם ב"הוספת כיתוב".')
      ].filter(Boolean)
    },
    { start: { ...lookAttrs('clean'), of, title: titleOf(of) }, size: 'toc-dialog' }
  )
}

/** @param {Record<string, any>} st @param {HTMLElement} [title] @param {{ now: () => void }} [refresh] */
function fields(st, title = txt(st.title, v => (st.title = v)), refresh = { now: () => {} }) {
  const preview = el('div', { class: 'toc-preview' }),
    draw = () => {
      preview.replaceChildren(tocSample(st))
      look.value = lookOfToc(st)
    }
  const look = sel([...TOC_LOOKS.map(l => [l.id, l.name]), ['', 'מותאם אישית']], '', v => {
    if (!v) return
    Object.assign(st, lookAttrs(v))
    sync()
  })
  const pages = sel(
    [
      ['side', 'בקצה השורה'],
      ['inline', 'צמוד לטקסט'],
      ['off', 'בלי מספרי עמודים']
    ],
    '',
    v => {
      st.pages = v !== 'off'
      st.inline = v === 'inline'
      sync()
    }
  )
  const leader = sel(LEADERS, '', v => {
    st.dots = v !== 'none'
    st.leader = v === 'dash' || v === 'line' ? v : null
    draw()
  })
  const frame = chk(st.frame, v => ((st.frame = v), draw()), 'מסגרת מסביב')
  const levels = el('div', { class: 'toc-levels' })
  function sync() {
    pages.value = st.pages === false ? 'off' : st.inline ? 'inline' : 'side'
    leader.value = leaderOf(st)
    leader.disabled = pages.value !== 'side'
    frame.querySelector('input').checked = st.frame !== false
    drawLevels()
    draw()
  }
  // רמה: הזחה, הדגשה, נטוי וגודל. ערך שלא נגעו בו נשאר כמו הרגיל
  function drawLevels() {
    const set = (i, key, value) => {
      const all = Array.from({ length: MAX_LEVEL }, (_, k) => ({ ...st.levels?.[k] }))
      if (value == null) delete all[i][key]
      else all[i][key] = value
      st.levels = cleanLevelLooks(all)
      draw()
    }
    const line = i => {
      const l = st.levels?.[i] || {},
        name = st.of ? 'השורות' : 'רמה ' + (i + 1),
        labelled = (node, label) => (node.setAttribute('aria-label', name + ' – ' + label), node)
      return el(
        'div',
        { class: 'toc-level' },
        el('b', {}, name),
        el('span', {}, 'הזחה'),
        labelled(
          num(l.indent ?? usualIndent(i + 1), v => set(i, 'indent', v), 0.5, 0, 10),
          'הזחה'
        ),
        el('span', {}, 'גודל %'),
        labelled(
          num(l.size ?? 100, v => set(i, 'size', v === 100 ? null : v), 5, 50, 200),
          'גודל'
        ),
        chk(l.bold, v => set(i, 'bold', v || null), 'מודגש'),
        chk(l.italic, v => set(i, 'italic', v || null), 'נטוי')
      )
    }
    levels.replaceChildren(...Array.from({ length: st.of ? 1 : st.depth }, (_, i) => line(i)))
  }
  refresh.now = draw
  sync()
  return [
    ...row('כותרת', title),
    ...(st.of
      ? []
      : row(
          'רמות כותרת',
          sel(
            ['1', '2', '3', '4'].map(n => [n, n]),
            st.depth,
            v => {
              st.depth = +v
              sync()
            }
          )
        )),
    ...row('סגנון', look),
    ...row('מספרי עמודים', pages),
    ...row('מוליך', leader),
    ...row('', frame),
    ...row('עיצוב הרמות', levels),
    preview
  ]
}
