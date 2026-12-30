import { textColors } from '../../textcolors.js'
// צבע הטקסט והמרקר. במראה אופיס האייקון צובע בצבע שבפס שמתחתיו, והחץ פותח את רשימת הצבעים.
import { el } from '../../../util.js'
import { removeMarkType, setMarkAttr } from '../../../commands.js'
import { schema } from '../../../doc/schema.js'
import { dialog, menu } from '../../dom.js'
import { uiIcon } from '../../icons.js'
import { splitButton } from './splitbutton.js'

const KINDS = {
  color: {
    mark: schema.marks.color,
    name: 'צבע טקסט',
    choice: 'בחירת צבע לטקסט',
    clear: 'ללא צבע',
    now: '#8a1c1c',
    colors: textColors
  },
  highlight: {
    mark: schema.marks.highlight,
    name: 'צבע רקע (מרקר)',
    choice: 'בחירת צבע למרקר',
    clear: 'ללא מרקר',
    now: '#ffe94d',
    colors: [
      ['#ffe94d', 'צהוב'],
      ['#fff2a8', 'צהוב בהיר'],
      ['#ffd6a5', 'כתום בהיר'],
      ['#cdeccd', 'ירוק בהיר'],
      ['#cfe3f7', 'כחול בהיר'],
      ['#f3d1f0', 'ורוד'],
      ['#e8e0d0', 'קלף']
    ]
  }
}

/** @param {'color' | 'highlight'} kind */
export function paintButton(kind) {
  const spec = KINDS[kind]
  const office = document.body.classList.contains('visual-office')
  const sample =
    kind === 'color'
      ? '<span style="border-bottom:3px solid var(--ic-red, #8a1c1c)">א</span>'
      : '<span style="background:#fff2a8;padding:0 3px">א</span>'
  const main = el('button', {
    type: 'button',
    class: 'rb' + (office ? ' paint' : ''),
    'data-paint': kind,
    onmousedown: e => e.preventDefault(),
    html: office ? '<span class="ic-s">' + (kind === 'color' ? 'א' : uiIcon('marker')) + '</span>' : sample
  })
  const show = () => {
    const label = spec.colors.find(([c]) => c === spec.now)?.[1] || spec.now
    main.title = office ? spec.name + ': ' + label : spec.name
    main.setAttribute('aria-label', main.title)
    main.style.setProperty('--paint', spec.now)
  }
  const items = () => [
    ...spec.colors.map(([color, label]) => ({
      color,
      label,
      swatch: true,
      run: () => {
        spec.now = color
        show()
        setMarkAttr(spec.mark, { color })
      }
    })),
    '-',
    { label: spec.clear, run: () => removeMarkType(spec.mark) },
    ...(document.body.classList.contains('office-active')
      ? [
          {
            label: 'צבעים נוספים…',
            run: () => {
              const picker = el('input', { type: 'color', value: spec.now, 'aria-label': 'צבעים נוספים…' })
              dialog({
                title: 'צבעים נוספים…',
                size: 'small',
                body: el('div', { class: 'office-color' }, picker),
                buttons: [
                  {
                    label: 'אישור',
                    cls: 'pri',
                    click: () => {
                      spec.now = picker.value
                      show()
                      setMarkAttr(spec.mark, { color: spec.now })
                    }
                  },
                  { label: 'ביטול' }
                ]
              })
            }
          }
        ]
      : [])
  ]
  show()
  main.onclick = office ? () => setMarkAttr(spec.mark, { color: spec.now }) : () => menu(main, items())
  return office ? splitButton(main, spec.choice, items) : main
}
