// @ts-check
// הלוח, לפקודות ההדבקה שבסרגל ובתפריטים: קריאה דרך navigator.clipboard, והדבקה כאירוע רגיל של העורך –
// כך עוברים אותם מסננים כמו ב־Ctrl+V (עיצוב מ־Word, ביאורים, תמונות).

/** @typedef {{ html: string, text: string, files: File[] }} ClipData */

const denied = error => /** @type {any} */ (error)?.name === 'NotAllowedError'

/** מה שיש בלוח; null – אין גישה ללוח @returns {Promise<ClipData | null>} */
export async function readClipboard() {
  const api = /** @type {any} */ (navigator.clipboard)
  /** @type {ClipData} */
  const data = { html: '', text: '', files: [] }
  if (api?.read)
    try {
      // בלי הסינון של הדפדפן, שמוחק מה־HTML את העיצוב של Word; ההדבקה מנתחת אותו בלי להריץ כלום
      const items = await api
        .read({ unsanitized: ['text/html'] })
        .catch(e => (denied(e) ? Promise.reject(e) : api.read()))
      for (const item of items)
        for (const type of item.types) {
          const blob = await item.getType(type)
          if (type === 'text/html') data.html ||= await blob.text()
          else if (type === 'text/plain') data.text ||= await blob.text()
          else if (type.startsWith('image/')) data.files.push(new File([blob], 'image', { type }))
        }
      return data
    } catch (error) {
      if (denied(error)) return null
    }
  try {
    data.text = await api.readText()
    return data
  } catch {
    return null
  }
}

/** @param {ClipData} data */
export const hasContent = data => !!(data.html || data.text || data.files.length)

/** הדבקה בעורך, כאילו הגיעה מהמקלדת
 * @param {import('prosemirror-view').EditorView} view @param {Partial<ClipData>} data */
export function dispatchPaste(view, { html, text, files = [] }) {
  const clipboardData = new DataTransfer()
  if (html) clipboardData.setData('text/html', html)
  if (text) clipboardData.setData('text/plain', text)
  for (const file of files) clipboardData.items.add(file)
  view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
}
