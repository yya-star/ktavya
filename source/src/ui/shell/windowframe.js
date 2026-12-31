// שורת החלון של המפעיל: החלון נפתח בלי הכותרת של Windows, ושורת הכותרת של העורך ממלאת את מקומה –
// גרירה, לחיצה כפולה, שינוי גודל בקצוות, ומזעור, הגדלה וסגירה בצד שמאל. בדפדפן רגיל לא מותקן כלום.
import { el } from '../../util.js'

/** @typedef {{ own: boolean, act: (action: string, on?: boolean) => Promise<any>, post: (message: string) => void }} WindowHost */
/** @type {WindowHost | null} */
export let windowHost = null

const CONTROLS =
  'button, a, input, select, textarea, [contenteditable], [role=button], .doctab, .dlg, .menu, .palette, .dropdown'
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const sign = d => `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d}"/></svg>`
const MAXIMISE = sign('M.5.5h9v9h-9z'),
  RESTORE = sign('M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2')

/** @param {WindowHost} host החיבור למפעיל (bridge.js) */
export function installWindowFrame(host) {
  windowHost = host
  if (!host.own || document.querySelector('.win-buttons')) return
  const button = (action, name, html) =>
    el('button', {
      type: 'button',
      class: 'win-' + action,
      title: name,
      'aria-label': name,
      html,
      onmousedown: e => e.preventDefault(),
      onclick: () => host.act(action).then(show, () => {})
    })
  const max = button('max', 'הגדלה', MAXIMISE)
  const show = state => {
    if (!state || typeof state.maximised !== 'boolean') return
    document.body.classList.toggle('win-maximised', state.maximised)
    max.innerHTML = state.maximised ? RESTORE : MAXIMISE
    max.title = state.maximised ? 'שחזור' : 'הגדלה'
    max.setAttribute('aria-label', max.title)
  }
  document.body.classList.add('own-frame')
  document.body.append(
    el(
      'div',
      { class: 'win-buttons', role: 'group', 'aria-label': 'חלון' },
      button('min', 'מזעור', sign('M0 5.5h10')),
      max,
      button('close', 'סגירה', sign('M.5.5l9 9M9.5.5l-9 9'))
    ),
    ...EDGES.map(edge =>
      el('div', {
        class: 'win-edge win-edge-' + edge,
        onpointerdown: e => {
          if (e.button) return
          e.preventDefault()
          host.post('wails:resize:' + edge + '-resize')
        }
      })
    )
  )
  installDrag(host)
  let timer = 0
  addEventListener('resize', () => {
    clearTimeout(timer)
    timer = setTimeout(() => host.act('state').then(show, () => {}), 120)
  })
  // בטעינה החיבור למפעיל עוד לא תמיד מוכן
  const first = tries => host.act('state').then(show, () => tries && setTimeout(first, 500, tries - 1))
  first(20)
}

// גם במסך הפתיחה וב"קובץ", שמכסים את שורת הכותרת, השורה העליונה גוררת את החלון
const draggable = e =>
  e.button === 0 &&
  e.target instanceof Element &&
  !e.target.closest(CONTROLS) &&
  (!!e.target.closest('.titlebar') || (e.clientY < 36 && !!e.target.closest('.start-screen, .backstage, .file-wait')))

function installDrag(host) {
  let from = null
  document.addEventListener('mousedown', e => {
    from = draggable(e) ? e : null
  })
  document.addEventListener('mousemove', e => {
    if (!from) return
    if (!(e.buttons & 1)) from = null
    else if (Math.abs(e.clientX - from.clientX) + Math.abs(e.clientY - from.clientY) > 3) {
      from = null
      host.post('wails:drag')
    }
  })
  document.addEventListener('mouseup', () => (from = null))
  document.addEventListener('dblclick', e => draggable(e) && host.post('wails:drag:doubleclick'))
}
