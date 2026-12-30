// @ts-check
// החלונות של הרשימות: תבליט חדש, תבנית מספור, ערך המספור והכניסות. רשימה מרובת רמות – listlevels.js.
// כולם פועלים דרך commands/lists.js, ולכן גם במסמך Word
import { el } from '../../util.js'
import { cleanLevels, joinText, labelText, splitText } from '../../doc/listformat.js'
import { applyFormat, continueNumbering, currentList, setListIndent, setListValue } from '../../commands.js'
import { listSample } from '../listpreview.js'
import { rememberBullet } from '../shell/ribbon/listgallery.js'
import { symbolName } from '../symbols/data.js'
import { box, hint, row, sel, stop } from './actionForm.js'
import { num, txt } from './controls.js'
import { FMT_OPTIONS, JC, SUFF, frame, fromCm, live, lookFields, toCm } from './listfields.js'

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */

// ---------- תבליט חדש ----------
const SYMBOLS = [...'•◦○●◉◎▪□■◻◼▫◆◇❖⬥★☆✦✧✱✻✽❋✿❀✓✔✗✘☐☑➢➔←↞⇐◀◂«‹–—~*+#§¶†‡♦♥♣♠☺☞☜✎✂☎⚑']
export function bulletDialog() {
  const now = currentList()?.spec,
    /** @type {ListLevel} */
    d = { ...(now?.fmt === 'bullet' ? now : { fmt: 'bullet', text: '•' }) }
  const letters = new Intl.Segmenter('he', { granularity: 'grapheme' }),
    // אפשר גם צירוף קצר, כמו ״=>״
    short = s =>
      [...letters.segment(s.trim())]
        .slice(0, 3)
        .map(x => x.segment)
        .join(''),
    input = txt(d.text, () => {}, { 'aria-label': 'התו של התבליט', class: 'list-char' }),
    preview = live(() => listSample([d], 0)),
    pick = text => {
      d.text = text
      for (const b of grid.children) b.setAttribute('aria-pressed', String(b.textContent === text))
      preview.draw()
    }
  const grid = el(
    'div',
    { class: 'lg-grid list-symbols', role: 'group', 'aria-label': 'סמלים' },
    ...SYMBOLS.map(s =>
      el(
        'button',
        {
          type: 'button',
          class: 'lg-cell',
          title: symbolName(s),
          'aria-pressed': String(s === d.text),
          onclick: () => {
            input.value = s
            pick(s)
          }
        },
        s
      )
    )
  )
  input.addEventListener('input', () => short(input.value) && pick(short(input.value)))
  box(
    'הגדרת תבליט חדש',
    el('div', {}, grid, frame(row('תו מהמקלדת', input), lookFields(d, preview.draw)), preview.place),
    'אישור',
    () => {
      if (!short(input.value)) return stop('יש לבחור סמל או להקליד תו.')
      const [spec] = cleanLevels([{ ...d, ind: undefined }]) || []
      if (applyFormat({ spec }, { toggle: false })) rememberBullet(spec)
    }
  )
}

// ---------- תבנית מספור ----------
export function numberDialog() {
  const list = currentList(),
    ruled = !!list?.ruled && list.spec.fmt !== 'bullet',
    level = ruled ? list.level : 0,
    levels = ruled ? list.levels.map(l => ({ ...l })) : [],
    /** @type {ListLevel} */
    d = { ...(list && list.spec.fmt !== 'bullet' ? list.spec : { fmt: 'decimal', text: '%1.' }) }
  if (ruled) levels[level] = d
  else levels[0] = d
  const parts = splitText(d, level),
    changed = () => {
      d.text = joinText(parts, level, levels)
      preview.draw()
    },
    preview = live(() => listSample(levels, level, { count: 3 }))
  const field = key => {
    const input = txt(parts[key], () => {}, { maxlength: 20 })
    input.addEventListener('input', () => {
      parts[key] = input.value
      changed()
    })
    return input
  }
  box(
    'הגדרת תבנית מספור חדשה',
    el(
      'div',
      {},
      frame(
        row(
          'סגנון המספר',
          sel(FMT_OPTIONS, d.fmt, v => {
            d.fmt = v
            changed()
          })
        ),
        row('לפני המספר', field('pre')),
        row('אחרי המספר', field('post')),
        row(
          'יישור המספר',
          sel(JC, d.jc || '', v => {
            d.jc = v || undefined
            preview.draw()
          })
        ),
        lookFields(d, preview.draw)
      ),
      hint('לדוגמה: לפני המספר ״סעיף ״ עם רווח, ואחריו נקודה.'),
      preview.place
    ),
    'אישור',
    () => {
      if (!d.text.trim()) return stop('התבנית ריקה: יש לבחור סגנון מספר או לכתוב טקסט.')
      if (ruled) applyFormat({ levels: [...levels] }, { toggle: false })
      else applyFormat({ spec: d }, { toggle: false })
    }
  )
}

// ---------- ערך המספור ----------
export function valueDialog() {
  const list = currentList()
  if (!list || list.spec.fmt === 'bullet') return stop('יש להציב את הסמן בתוך רשימה ממוספרת.')
  const { spec, level, levels, counts } = list,
    least = /^decimal/.test(spec.fmt) ? 0 : 1,
    value = num(list.value ?? 1, () => {}, 1, least, 9999),
    shown = el('output', { class: 'list-value' }),
    way = { on: 'new' }
  const draw = () => {
    counts[level] = +value.value || 0
    shown.textContent = labelText(levels, level, counts)
  }
  value.addEventListener('input', draw)
  draw()
  const choice = (id, label) =>
    el(
      'label',
      { class: 'chk-line list-way' },
      el('input', {
        type: 'radio',
        name: 'list-way',
        checked: id === way.on ? true : null,
        onchange: () => {
          way.on = id
          value.disabled = id !== 'new'
        }
      }),
      el('span', {}, label)
    )
  box(
    'קביעת ערך המספור',
    el(
      'div',
      {},
      choice('new', 'מספר חדש מהפריט הזה ואילך'),
      frame(row('הערך', el('div', { class: 'list-color' }, value, shown))),
      choice('go', 'המשך הרשימה הקודמת')
    ),
    'אישור',
    () => {
      if (way.on === 'go') return continueNumbering()
      if (!value.value || !value.validity.valid) return stop(`יש להקליד מספר שלם מ־${least} ומעלה.`)
      return setListValue(+value.value)
    }
  )
  return true
}

// ---------- כניסות ----------
export function indentDialog() {
  const list = currentList()
  if (!list) return stop('יש להציב את הסמן בתוך רשימה.')
  const { level, levels, ind } = list,
    d = {
      at: toCm(ind.start - ind.hang),
      text: toCm(ind.start),
      suff: list.spec.suff || 'tab',
      jc: list.spec.jc || ''
    },
    change = () => ({
      ind: { start: fromCm(d.text), hang: fromCm(d.text) - fromCm(d.at) },
      suff: d.suff,
      jc: d.jc || undefined
    }),
    preview = live(() => {
      const shown = levels.map((spec, l) => (l === level ? { ...spec, ...change() } : spec))
      return listSample(shown, level, { count: 3 })
    })
  const cm = key => {
    const input = num(d[key], () => {}, 0.1, 0, 15)
    input.addEventListener('input', () => {
      d[key] = +input.value || 0
      preview.draw()
    })
    return input
  }
  const pick = (key, options) =>
    sel(options, d[key], v => {
      d[key] = v
      preview.draw()
    })
  box(
    'התאמת הכניסות של הרשימה',
    el(
      'div',
      {},
      frame(
        row('מיקום המספר (ס״מ)', cm('at')),
        row('מיקום הטקסט (ס״מ)', cm('text')),
        row('בין המספר לטקסט', pick('suff', SUFF)),
        row('יישור המספר', pick('jc', JC))
      ),
      hint('המרחקים נמדדים מהצד הימני של הטור. מספר ארוך, כמו קכ״ג, צריך מרחק גדול יותר בינו לבין הטקסט.'),
      preview.place
    ),
    'אישור',
    () => {
      if (d.text < d.at) return stop('הטקסט צריך להתחיל אחרי המספר.')
      return setListIndent(change())
    }
  )
  return true
}
