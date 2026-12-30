// @ts-check
// "הדבקה מיוחדת" – הצורות שבאמת נמצאות בלוח, עם תצוגה של מה שיודבק; ו"ברירת המחדל להדבקה" מתוכנות אחרות
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { userPrefs } from '../../ctx/prefs.js'
import { dispatchPaste } from '../../editor/clipread.js'
import { PASTE_MODES, PasteFilters } from '../../editor/paste.js'
import { ImageFigure } from '../../editor/figure.js'
import { el } from '../../util.js'
import { box, hint, row, sel } from './actionForm.js'
import { chk } from './controls.js'

const plain = (label, note) => ({ label, note })

/** @param {import('../../editor/clipread.js').ClipData} data */
function formats({ html, text, files }) {
  const pictures = files.filter(ImageFigure.isImageFile)
  return [
    html && {
      ...plain('טקסט מעוצב', 'הטקסט נכנס עם הגופן, הגודל והצבעים שבהם הועתק.'),
      mode: 'keep',
      data: { html, text }
    },
    html && {
      ...plain('טקסט מעוצב, במיזוג עיצוב', 'הטקסט מקבל את העיצוב של מקום ההדבקה. הדגשה, נטוי וקישורים נשארים.'),
      mode: 'match',
      data: { html, text }
    },
    text && { ...plain('טקסט לא מעוצב', 'רק האותיות, בעיצוב של מקום ההדבקה.'), mode: 'text', data: { html, text } },
    pictures.length && { ...plain('תמונה', 'התמונה נכנסת כאיור.'), mode: null, data: { files: pictures } }
  ].filter(Boolean)
}

/** @param {import('prosemirror-view').EditorView} view @param {import('../../editor/clipread.js').ClipData} data */
export function pasteSpecialDialog(view, data) {
  const list = formats(data)
  let chosen = list[0]
  const note = hint(''),
    preview = el('div', { class: 'paste-prev' })
  /** @type {string[]} */
  const urls = []
  const show = () => {
    note.textContent = chosen.note
    if (chosen.mode) {
      preview.textContent = data.text.trim().slice(0, 400) || 'אין תצוגה מקדימה'
      return
    }
    const url = URL.createObjectURL(chosen.data.files[0])
    urls.push(url)
    preview.replaceChildren(el('img', { src: url, alt: 'התמונה שבלוח' }))
  }
  const options = el(
    'div',
    { class: 'paste-formats', role: 'radiogroup', 'aria-label': 'הדבקה בתור' },
    ...list.map((f, i) =>
      el(
        'label',
        {},
        el('input', {
          type: 'radio',
          name: 'paste-format',
          checked: i ? null : true,
          onchange: () => {
            chosen = f
            show()
          }
        }),
        el('span', {}, f.label)
      )
    )
  )
  show()
  return box('הדבקה מיוחדת', el('div', {}, options, note, preview), 'הדבקה', () => {
    for (const url of urls) URL.revokeObjectURL(url)
    if (view.isDestroyed || !view.dom.isConnected) return
    view.focus()
    PasteFilters.withRequest({ mode: chosen.mode }, () => dispatchPaste(view, chosen.data))
  })
}

/** ברירת המחדל לחיבור הפתוח, ולפי הבחירה גם לחיבורים חדשים */
export function pasteDefaultDialog() {
  const { settings } = docState.meta
  let mode = settings.pasteMode,
    always = true
  return box(
    'ברירת המחדל להדבקה',
    el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row(
          'הדבקה מתוכנות אחרות',
          sel(PASTE_MODES, mode, v => (mode = v))
        )
      ),
      chk(always, v => (always = v), 'גם בחיבורים חדשים'),
      hint('טקסט שהועתק מתוך רושם נכנס תמיד בעיצוב שלו. אחרי כל הדבקה אפשר לשנות מהכפתור שליד הסמן.')
    ),
    'שמירה',
    () => {
      if (always) {
        userPrefs.prefs.pasteMode = mode
        userPrefs.savePrefs()
      }
      if (mode === settings.pasteMode) return
      settings.pasteMode = mode
      editorHooks.metaChanged()
    }
  )
}
