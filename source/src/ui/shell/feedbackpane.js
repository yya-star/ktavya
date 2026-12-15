// @ts-check
// משוב לבודקים: לשונית בחלונית הצד שבה הבודק כותב הערות על כתביא תוך כדי עבודה, ומדביק צילומי מסך.
// כל תמונה מקבלת מספר עוקב ("תמונה 3"), והסימון נכנס לטקסט במקום הסמן – כדי שאפשר יהיה להפנות אליה.
// ייצוא: קובץ HTML אחד עם כל ההערות והתמונות. נשמר מחוץ לחיבורים (ls), לא נכנס לשום קובץ.
// זמני – לתקופת הבדיקות. להסרה: FEEDBACK_PANE = false (הלשונית לא מוצגת והנתונים לא נקראים).
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { ls } from '../../io/disk.js'
import { downloadBlob, GENERATOR } from '../../io/storage.js'
import { confirmDlg } from '../dom.js'

export const FEEDBACK_PANE = true

const KEY = 'ktav-feedback'
/** @typedef {{ n: number, data: string }} Shot */
/** @typedef {{ id: number, time: string, ver: string, text: string, shots: number[] }} Entry */
/** @returns {{ next: number, entries: Entry[], shots: Shot[], draft: string, draftShots: number[] }} */
function load() {
  try {
    const d = JSON.parse(ls.getItem(KEY) || 'null')
    if (d && Array.isArray(d.entries)) return { draft: '', draftShots: [], ...d }
  } catch {}
  return { next: 1, entries: [], shots: [], draft: '', draftShots: [] }
}
// בקובץ HTML שנפתח ישירות הנתונים ב־localStorage (כ־5MB): עשרה צילומים בערך ממלאים אותו.
// שמירה שנכשלה מודיעה למשתמש ולא נבלעת, ומספר התמונות מוגבל.
const MAX_SHOTS = 40
const FULL_MSG = 'אין מקום לשמור עוד משוב – כדאי לייצא ולמחוק הערות ישנות'
/** @returns {boolean} */
function save(d) {
  try {
    ls.setItem(KEY, JSON.stringify(d))
    return true
  } catch {
    services.toast(FULL_MSG)
    return false
  }
}
const when = iso => {
  try {
    return new Date(iso).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return ''
  }
}

// צילום מסך מודבק: מוקטן לרוחב 1600 לכל היותר ונשמר כ־JPEG, כדי שהנתונים יישארו קטנים
/** @param {Blob} file @returns {Promise<string>} */
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 1600 / img.naturalWidth)
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k)
      c.height = Math.round(img.naturalHeight * k)
      const g = c.getContext('2d')
      if (!g) return rej(new Error('canvas'))
      g.fillStyle = '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      res(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => rej(new Error('image'))
    img.src = URL.createObjectURL(file)
  })
}

const shotLabel = n => 'תמונה ' + n

/** @param {HTMLElement} tools @param {HTMLElement} body */
export function renderFeedback(tools, body) {
  const d = load()
  tools.style.display = ''
  const box = /** @type {HTMLTextAreaElement} */ (
    el('textarea', {
      class: 'fb-text',
      rows: 5,
      placeholder: 'מה הפריע? מה כדאי לשפר? אפשר להדביק כאן צילום מסך (Ctrl+V) – הוא יקבל מספר.',
      'aria-label': 'הערה חדשה'
    })
  )
  box.value = d.draft || ''
  const pending = el('div', { class: 'fb-shots' })
  const drawPending = () => {
    pending.replaceChildren(
      ...d.draftShots.map(n => {
        const s = d.shots.find(x => x.n === n)
        return s ? shotEl(s) : null
      })
    )
  }
  box.addEventListener('input', () => {
    d.draft = box.value
    save(d)
  })
  box.addEventListener('paste', async e => {
    const files = [...(e.clipboardData?.items || [])]
      .filter(i => i.kind === 'file' && i.type.startsWith('image/'))
      .map(i => i.getAsFile())
      .filter(Boolean)
    if (!files.length) return
    e.preventDefault()
    for (const f of files) {
      if (d.shots.length >= MAX_SHOTS) {
        services.toast(FULL_MSG)
        break
      }
      let data
      try {
        data = await shrink(/** @type {Blob} */ (f))
      } catch (err) {
        services.toast('התמונה לא נקלטה')
        continue
      }
      const n = d.next++
      d.shots.push({ n, data })
      d.draftShots.push(n)
      // תמונה שאין מקום לשמור אותה לא נשארת על המסך (אחרת היא תיעלם בפתיחה הבאה)
      if (!save(d)) {
        d.shots.pop()
        d.draftShots.pop()
        d.next--
        return
      }
      // הסימון נכנס במקום הסמן, כדי שאפשר יהיה לכתוב עליו
      const at = box.selectionStart ?? box.value.length
      const mark = `[${shotLabel(n)}] `
      box.setRangeText(mark, at, box.selectionEnd ?? at, 'end')
    }
    d.draft = box.value
    save(d)
    drawPending()
  })
  const add = el(
    'button',
    {
      class: 'btn pri',
      onclick: () => {
        const text = box.value.trim()
        if (!text && !d.draftShots.length) return
        d.entries.unshift({
          id: Date.now(),
          time: new Date().toISOString(),
          ver: GENERATOR.replace(/^\D+/, ''),
          text,
          shots: d.draftShots
        })
        d.draft = ''
        d.draftShots = []
        save(d)
        renderFeedback(tools, body)
      }
    },
    'הוספה'
  )
  const exp = el('button', { class: 'btn', onclick: () => exportFeedback(load()) }, 'ייצוא…')
  const clear = el(
    'button',
    {
      class: 'btn',
      onclick: async () => {
        if (!(await confirmDlg('ניקוי המשוב', 'למחוק את כל ההערות והתמונות? כדאי לייצא קודם.', 'מחיקה', true))) return
        ls.removeItem(KEY)
        renderFeedback(tools, body)
      }
    },
    'ניקוי'
  )
  tools.replaceChildren(
    el('div', { class: 'fb-head' }, 'משוב לבודקים – ההערות נשמרות במחשב הזה בלבד'),
    box,
    pending,
    el('div', { class: 'fb-bar' }, add, exp, clear)
  )
  drawPending()
  body.replaceChildren()
  if (!d.entries.length) {
    body.append(el('div', { class: 'ol-empty' }, 'עוד אין הערות.'))
    return
  }
  for (const e of d.entries)
    body.append(
      el(
        'div',
        { class: 'fb-entry' },
        el(
          'div',
          { class: 'fb-meta' },
          `${when(e.time)} · ${e.ver}`,
          el(
            'button',
            {
              class: 'fb-del',
              title: 'מחיקת ההערה',
              'aria-label': 'מחיקת ההערה',
              onclick: () => {
                const cur = load()
                cur.entries = cur.entries.filter(x => x.id !== e.id)
                cur.shots = cur.shots.filter(s => !e.shots.includes(s.n))
                save(cur)
                renderFeedback(tools, body)
              }
            },
            '✕'
          )
        ),
        e.text ? el('div', { class: 'fb-body' }, e.text) : null,
        e.shots.length
          ? el(
              'div',
              { class: 'fb-shots' },
              ...e.shots.map(n => {
                const s = d.shots.find(x => x.n === n)
                return s ? shotEl(s) : null
              })
            )
          : null
      )
    )
}

/** @param {Shot} s */
function shotEl(s) {
  const img = el('img', { src: s.data, alt: shotLabel(s.n), title: 'לחיצה להגדלה' })
  const fig = el('figure', { class: 'fb-shot' }, img, el('figcaption', {}, shotLabel(s.n)))
  img.addEventListener('click', () => fig.classList.toggle('big'))
  return fig
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c)

/** קובץ HTML אחד עם כל ההערות והתמונות (מהישנה לחדשה) */
export function feedbackHtml(d) {
  const rows = [...d.entries].reverse().map(e => {
    const shots = e.shots
      .map(n => d.shots.find(s => s.n === n))
      .filter(Boolean)
      .map(
        s => `<figure><img src="${s.data}" alt="${shotLabel(s.n)}"><figcaption>${shotLabel(s.n)}</figcaption></figure>`
      )
      .join('')
    return `<section><p class="m">${esc(when(e.time))} · כתביא ${esc(e.ver)}</p><p>${esc(e.text).replace(/\n/g, '<br>')}</p>${shots}</section>`
  })
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>משוב על כתביא</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:900px;margin:2em auto;padding:0 1em}section{border-bottom:1px solid #ccc;padding:1em 0}.m{color:#666;font-size:13px}img{max-width:100%;border:1px solid #ccc}figcaption{font-size:13px;color:#444}</style></head><body><h1>משוב על כתביא</h1>${rows.join('')}</body></html>`
}

function exportFeedback(d) {
  if (!d.entries.length) return services.toast('אין הערות לייצוא')
  const day = new Date().toISOString().slice(0, 10)
  downloadBlob(`Ktavya-feedback-${day}.html`, new Blob([feedbackHtml(d)], { type: 'text/html' }))
}
