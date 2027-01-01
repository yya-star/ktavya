// @ts-check
// הדפסה דרך PDF. כל נקודות ההדפסה (עמודי הכתיבה, עמודי הספר וההפקה לדפוס, העלון) בונות את #print-root כמו קודם
// וקוראות ל־printRoot במקום window.print. ברירת המחדל – חלון ההדפסה של הדפדפן. מי שבחר PDF, במפעיל של Windows: העמודים נשלחים כ־HTML עצמאי, המפעיל מייצר PDF ב־Edge נסתר
// (windows-exe-go/pdf.go), וה־PDF מוצג בתצוגה מקדימה בתוך רושם – משם "הדפסה" (חלון בחירת המדפסת של ה־PDF) או "שמירה כ־PDF".
// בלי מפעיל (קובץ HTML שנפתח ישירות) או אם ה־PDF נכשל – חלון ההדפסה של הדפדפן, כמו קודם.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { disk, diskApi } from '../../io/disk.js'
import { dialog } from '../dom.js'

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
// אחרי חלון הדפדפן: מי שלא הצליח להדפיס מגיע מכאן לשאר הדרכים (printways.js)
function browserPrint() {
  window.addEventListener(
    'afterprint',
    () =>
      services.toast(
        'לא הודפס כמו שרציתם?',
        [{ label: 'דרכים אחרות להדפסה', run: () => import('./printways.js').then(m => m.printWays()) }],
        9000
      ),
    { once: true }
  )
  window.print()
}
let once = ''
/** הדרך של ההדפסה הבאה בלבד @param {'browser' | 'pdf'} via */
export const printVia = via => (once = via)

/** כל הסגנונות של הדף (כולל גופנים מוטמעים ושינויים שנעשו בקוד) כטקסט אחד */
function allCss() {
  return [...document.styleSheets]
    .map(s => {
      try {
        return [...s.cssRules].map(r => r.cssText).join('\n')
      } catch (e) {
        return ''
      }
    })
    .join('\n')
}
/** הדף אינו רשאי לקרוא כתובת blob: ב־fetch ‏(connect-src), ולכן התמונה מצוירת מחדש @param {HTMLImageElement} img */
async function toDataUrl(img) {
  await img.decode()
  const canvas = el('canvas', { width: img.naturalWidth, height: img.naturalHeight })
  canvas.getContext('2d').drawImage(img, 0, 0)
  return canvas.toDataURL()
}

/** #print-root כדף HTML עצמאי: תמונות blob: ו־canvas הופכים ל־data: (Edge הנסתר הוא דף אחר ולא רואה אותם) */
export async function standaloneHtml(root) {
  const copy = root.cloneNode(true)
  const srcCanvas = [...root.querySelectorAll('canvas')],
    dstCanvas = [...copy.querySelectorAll('canvas')]
  srcCanvas.forEach((c, i) => {
    try {
      const img = el('img', { src: c.toDataURL(), style: c.getAttribute('style') || '' })
      img.className = c.className
      dstCanvas[i]?.replaceWith(img)
    } catch (e) {}
  })
  const srcImages = root.querySelectorAll('img[src^="blob:"]')
  for (const [i, img] of [...copy.querySelectorAll('img[src^="blob:"]')].entries()) {
    try {
      img.src = await toDataUrl(srcImages[i])
    } catch (e) {
      services.logError?.(e, 'pdf: תמונה')
    }
  }
  const h = document.documentElement
  return (
    '<!DOCTYPE html><html dir="' +
    esc(h.dir || 'rtl') +
    '" lang="' +
    esc(h.lang || 'he') +
    '"><head><meta charset="utf-8"><title>' +
    esc(docState.meta?.title || 'רושם') +
    '</title>' +
    '<style>' +
    allCss().replace(/<\/style/gi, '<\\/style') +
    '</style></head><body class="' +
    esc(document.body.className) +
    '">' +
    copy.outerHTML +
    '</body></html>'
  )
}

/** PDF מוכן (עמודי Word): אל חלון ההדפסה של הדפדפן, ומי שבחר PDF רואה אותו קודם @param {Blob} pdf */
export function printPdf(pdf) {
  const via = once || userPrefs.prefs.printVia
  once = ''
  if (via === 'pdf') return void showPdf(pdf)
  document.querySelector('.pdf-direct')?.remove()
  const frame = el('iframe', { class: 'pdf-direct', title: 'הדפסה', 'aria-hidden': 'true', tabindex: '-1' })
  frame.onload = () => {
    try {
      frame.contentWindow.focus()
      frame.contentWindow.print()
    } catch (e) {
      services.logError?.(e, 'pdf: direct')
      frame.remove()
      showPdf(pdf)
    }
  }
  frame.src = URL.createObjectURL(pdf)
  document.body.append(frame)
}

let busy = false
/** הדפסת #print-root: במפעיל – PDF ותצוגה מקדימה; אחרת – חלון ההדפסה של הדפדפן */
// שינוי חד־פעמי בעמודים לפני ההדפסה הבאה (הדפסת חוברת – ui/pages/booklet.js, אפשרויות הדפסה – printoptions.js). נמחק אחרי דקה אם ההדפסה לא הגיעה לכאן
let pending = null,
  picks = null,
  pendingTimer = 0
/** @param {((root: any) => any) | null} fn null – ההדפסה בוטלה
 * @param {((total: number) => number[] | null) | null} [which] אילו עמודים השינוי משאיר; בלעדיו – כולם */
export function beforeNextPrint(fn, which = null) {
  pending = fn
  picks = which
  clearTimeout(pendingTimer)
  if (fn)
    pendingTimer = setTimeout(() => {
      pending = null
    }, 60000)
}
/** ההדפסה הבאה היא סידור אחר של העמודים */
export const arranging = () => !!pending
/** העמודים שיישארו בהדפסה הבאה, מ־1; null – כולם @param {number} total */
export const pendingPages = total => (pending && picks ? picks(total) : null)

export async function printRoot() {
  const root = document.getElementById('print-root')
  if (pending && root) {
    const fn = pending
    pending = null
    clearTimeout(pendingTimer)
    try {
      if (fn(root) === false) return window.dispatchEvent(new Event('afterprint')) // אין מה להדפיס: רק הניקוי
    } catch (e) {
      services.logError?.(e, 'print: before')
      services.toast('סידור העמודים נכשל – מודפס כרגיל')
    }
  }
  const via = once || userPrefs.prefs.printVia
  once = ''
  if (!disk.on || !root || !root.children.length || via !== 'pdf') return browserPrint()
  if (busy) return
  busy = true
  services.toast('מכין את ה־PDF…')
  let res
  try {
    res = await diskApi('/api/pdf', { HTML: await standaloneHtml(root) })
  } catch (e) {
    busy = false
    services.logError?.(e, 'pdf')
    services.toast('ה־PDF לא נוצר – נפתח חלון ההדפסה של הדפדפן')
    return browserPrint()
  }
  busy = false
  window.dispatchEvent(new Event('afterprint')) // הניקוי שכל נקודת הדפסה עושה אחרי ההדפסה
  showPdf(res.url)
}

/** @param {string | Blob} pdf כתובת של המפעיל, או הקובץ עצמו @returns {Promise<Blob>} */
const readPdf = async pdf => {
  if (pdf instanceof Blob) return pdf
  const r = await fetch(pdf)
  if (!r.ok) throw new Error('PDF ' + r.status)
  return r.blob()
}

/** תצוגה מקדימה של ה־PDF בתוך רושם @param {string | Blob} pdf */
export function showPdf(pdf) {
  const frame = el('iframe', {
    class: 'pdf-frame',
    title: 'תצוגה מקדימה להדפסה',
    'data-pdf': pdf instanceof Blob ? '' : pdf
  })
  // ה־PDF נטען כ־blob ולא מהכתובת עצמה – תוכנות הורדה (IDM ודומיהן) תופסות קישור ל־PDF ומורידות אותו במקום להציג
  readPdf(pdf)
    .then(b => {
      frame.src = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })) + '#view=FitH'
    })
    .catch(e => {
      services.logError?.(e, 'pdf: preview')
      // העמודים להדפסה כבר נוקו (afterprint), ולכן לא מדפיסים מכאן – מציעים את הדרך הרגילה
      d.close?.(null)
      services.toast(
        'התצוגה המקדימה של ה־PDF לא נטענה. אפשר להדפיס בדרך אחרת.',
        [{ label: 'דרכים אחרות להדפסה', run: () => import('./printways.js').then(m => m.printWays()) }],
        9000
      )
    })
  const name = (docState.meta?.title || 'חיבור').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf'
  const d = dialog({
    title: 'הדפסה – תצוגה מקדימה',
    size: 'pdf-preview',
    body: el(
      'div',
      { class: 'pdf-wrap' },
      frame,
      el(
        'div',
        { class: 'hint pdf-hint' },
        'כך העמודים יודפסו. בחלון ההדפסה כדאי לבחור "גודל אמיתי" (ולא "התאמה לדף"), כדי שהשוליים יישארו מדויקים.'
      )
    ),
    buttons: [
      {
        label: 'הדפסה…',
        cls: 'pri',
        close: false,
        click: () => {
          try {
            frame.contentWindow.focus()
            frame.contentWindow.print()
          } catch (e) {
            services.toast('אפשר להדפיס גם מהכפתור שבסרגל ה־PDF')
          }
          return false
        }
      },
      {
        label: 'שמירה כ־PDF…',
        close: false,
        click: () => {
          savePdf(pdf, name)
          return false
        }
      },
      { label: 'סגירה' }
    ]
  })
  return d
}

async function savePdf(pdf, name) {
  const blob = await readPdf(pdf)
  const picker = /** @type {any} */ (window).showSaveFilePicker // File System Access API (Edge/Chrome)
  if (picker) {
    try {
      const h = await picker.call(window, {
        suggestedName: name,
        types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }]
      })
      const w = await h.createWritable()
      await w.write(blob)
      await w.close()
      services.toast('נשמר: ' + h.name)
      return
    } catch (e) {
      if (e?.name === 'AbortError') return
    }
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: name })
  document.body.append(a)
  a.click()
  a.remove()
}
