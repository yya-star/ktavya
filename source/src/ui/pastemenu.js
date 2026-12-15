// אפשרויות הדבקה חד־פעמיות כמו ב־Word: אחרי הדבקה מופיע ליד הסמן כפתור קטן 📋, ובו
// "שמירת העיצוב המקורי" / "התאמה לעיצוב היעד" / "טקסט בלבד" (ולתוכן מכתביא גם "בלי הביאורים").
// הבחירה מחליפה את מה שהודבק זה עתה (צעד ביטול נפרד). הכפתור נעלם בהקלדה, בלחיצה במקום אחר או אחרי 12 שניות.
// כיבוי: הגדרות › ממשק וסרגל › "אפשרויות הדבקה" (prefs.pasteMenu).
import { el } from '../util.js'
import { menu, closeMenu } from './dom.js'
import { userPrefs } from '../ctx/prefs.js'

let cur = null

export function hidePasteOptions() {
  if (!cur) return
  clearTimeout(cur.timer)
  cur.btn.remove()
  cur.view.dom.removeEventListener('keydown', hidePasteOptions)
  document.removeEventListener('mousedown', cur.outside, true)
  cur = null
}

// rec: { view, from, to, variants: [{ id, label, slice }], current }
export function showPasteOptions(rec) {
  hidePasteOptions()
  if (userPrefs.prefs?.pasteMenu === false || rec.variants.length < 2) return
  const { view } = rec
  const btn = el(
    'button',
    { type: 'button', class: 'paste-opt', title: 'אפשרויות הדבקה', 'aria-label': 'אפשרויות הדבקה' },
    '📋▾'
  )
  btn.addEventListener('mousedown', e => {
    e.preventDefault()
    e.stopPropagation()
  })
  btn.addEventListener('click', () =>
    menu(
      btn,
      rec.variants.map(v => ({
        label: (v.id === rec.current ? '✓ ' : ' ') + v.label,
        run: () => apply(rec, v)
      }))
    )
  )
  document.body.append(btn)
  place(btn, view, rec.to)
  const outside = e => {
    if (e.target !== btn && !e.target.closest?.('.menu')) hidePasteOptions()
  }
  cur = { btn, view, outside, timer: setTimeout(hidePasteOptions, 12000) }
  view.dom.addEventListener('keydown', hidePasteOptions)
  document.addEventListener('mousedown', outside, true)
}

function place(btn, view, pos) {
  try {
    const c = view.coordsAtPos(Math.min(pos, view.state.doc.content.size))
    btn.style.top = Math.min(window.innerHeight - 30, c.bottom + 4) + 'px'
    btn.style.left = Math.max(4, c.left - 34) + 'px'
  } catch {
    btn.remove()
  }
}

function apply(rec, v) {
  closeMenu()
  const { view } = rec
  if (v.id === rec.current || !view.dom.isConnected) return
  const tr = view.state.tr.replaceRange(rec.from, rec.to, v.slice)
  const end = tr.mapping.map(rec.to, 1)
  view.dispatch(tr.scrollIntoView())
  view.focus()
  rec.to = end
  rec.current = v.id
  clearTimeout(cur?.timer)
  if (cur) {
    cur.timer = setTimeout(hidePasteOptions, 12000)
    place(cur.btn, view, end)
  }
}
