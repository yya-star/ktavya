// תצוגה מקדימה של רקע העמוד בחלונות: עמוד מוקטן במידות של החיבור, עם אותו ציור כמו בעמודים עצמם
import { docState } from '../../ctx/doc.js'
import { pageDecor } from '../../layout/decor/draw.js'
import { geometry } from '../../layout/layout.js'
import { el } from '../../util.js'

const WIDTH = 170

/** @param {() => any} read ההגדרות כפי שהן בחלון עכשיו (כמו meta.settings.decor)
 * @returns {{ el: HTMLElement, draw: () => void }} */
export function decorPreview(read) {
  const g = geometry(docState.meta, 0),
    scale = Math.min(WIDTH / g.pw, 240 / g.ph),
    text = el('div', {
      class: 'dcp-text',
      style: { top: g.top + 'px', right: g.mR + 'px', bottom: g.bottom + 'px', left: g.mL + 'px' }
    }),
    page = el(
      'div',
      { class: 'dcp-page has-decor', style: { width: g.pw + 'px', height: g.ph + 'px', transform: `scale(${scale})` } },
      text
    ),
    box = {
      ...{ w: g.pw, h: g.ph, top: g.top, right: g.mR, bottom: g.bottom, left: g.mL },
      ...{ headTop: g.top, footBottom: g.bottom }
    }
  const draw = () => {
    const layer = pageDecor({ settings: { decor: read() } }, 0, box)
    page.replaceChildren(...(layer ? [layer] : []), text)
  }
  return {
    el: el(
      'div',
      { class: 'dcp', 'aria-hidden': 'true', style: { width: g.pw * scale + 'px', height: g.ph * scale + 'px' } },
      page
    ),
    draw
  }
}
/** חלון של רקע העמוד: השדות, ולידם התצוגה המקדימה */
export const withPreview = (fields, preview) => el('div', { class: 'dcp-dlg' }, fields, preview.el)

/** בחירת צבע: הצבעים המוכנים, וצבע אחר @param {string} value @param {(c: string) => void} on @param {string[][]} colors */
export function colorField(value, on, colors) {
  const custom = el('input', { type: 'color', value, title: 'צבע אחר', 'aria-label': 'צבע אחר' }),
    buttons = colors.map(([c, name]) =>
      el('button', {
        type: 'button',
        class: 'dcp-color',
        title: name,
        'aria-label': name,
        style: { background: c },
        onclick: () => pick(c)
      })
    )
  const mark = c => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(colors[i][0] === c)))
  const pick = c => {
    custom.value = c
    mark(c)
    on(c)
  }
  custom.addEventListener('input', () => pick(custom.value))
  mark(value)
  return el('div', { class: 'dcp-colors' }, ...buttons, custom)
}
