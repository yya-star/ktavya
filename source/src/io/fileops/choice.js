// @ts-check
import { el } from '../../util.js'
import { dialog } from '../../ui/dom.js'

// חלון בחירה עם כמה כפתורים (null = ביטול)
export function askChoice(title, text, choices) {
  return new Promise(res => {
    let done = false
    const finish = v => {
      if (!done) {
        done = true
        res(v)
      }
    }
    dialog({
      title,
      size: 'small',
      body: el('div', { style: { lineHeight: 1.6 } }, text),
      buttons: [
        ...choices.map(c => ({ label: c.label, cls: c.cls || '', click: () => finish(c.value) })),
        { label: 'ביטול', click: () => finish(null) }
      ],
      onClose: () => finish(null)
    })
  })
}
