// @ts-check
// הקראה בקול (כמו "הקראה" ב־Word): הטקסט המסומן, או מהפסקה שבסמן והלאה, בקול שמותקן במחשב (speechSynthesis).
// סרגל קטן צף: השהיה והמשך, המשפט הקודם והבא, מהירות וקול. המשפט שמוקרא מסומן בטקסט בלי לשנות את המסמך.
// בלי קול עברי במחשב – הסבר איך מתקינים, ולא הקראה שמדלגת על כל הטקסט.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'

const HEB = /[א-ת]/
const SPEEDS = [0.6, 0.8, 1, 1.2, 1.5, 2]
const MARK = 'ky-reading'

/** @typedef {{ text: string, from: number, to: number }} Sentence */

// ---------- מה מקריאים ----------
/** המשפטים שבין שני מקומות, בלי התוכן של הביאורים שבאמצע @param {any} doc @returns {Sentence[]} */
export function sentencesOf(doc, from, to) {
  const out = []
  const read = (block, start) => {
    let text = ''
    const at = []
    block.forEach((node, off) => {
      const chars = node.isText ? node.text : node.type.name === 'hard_break' ? ' ' : ''
      for (let i = 0; i < chars.length; i++) {
        const pos = start + off + i
        if (pos < from || pos >= to) continue
        text += chars[i]
        at.push(pos)
      }
    })
    // סוף משפט, ומשפט ארוך מאוד נחתך גם ברווח: יש קולות שנעצרים באמצע טקסט ארוך
    for (const m of text.matchAll(/[^.!?:׃]{1,220}(?:[.!?:׃]+["״”’)]*|(?=\s)|$)|[^\s]+/g))
      if (/[\p{L}\p{N}]/u.test(m[0]))
        out.push({ text: m[0].trim(), from: at[m.index], to: at[m.index + m[0].length - 1] + 1 })
  }
  if (doc.inlineContent) read(doc, 0)
  else
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return node.type.name !== 'note'
      read(node, pos + 1)
      return false
    })
  return out
}

// ---------- הקולות ----------
const synth = () => window.speechSynthesis
/** @returns {Promise<SpeechSynthesisVoice[]>} */
async function voices() {
  if (!synth()) return []
  const now = synth().getVoices()
  if (now.length) return now
  // Chrome טוען את רשימת הקולות באיחור
  return new Promise(done => {
    const finish = () => done(synth().getVoices())
    synth().addEventListener?.('voiceschanged', finish, { once: true })
    setTimeout(finish, 1500)
  })
}
const isHebrew = voice => /^(he|iw)\b/i.test(voice.lang)

function noVoice() {
  dialog({
    title: 'אין במחשב קול עברי',
    size: 'small',
    body: el(
      'div',
      { style: { lineHeight: 1.6 } },
      el('p', {}, 'ההקראה משתמשת בקולות שמותקנים במחשב, ולא נמצא ביניהם קול עברי.'),
      el(
        'p',
        {},
        'ב־Windows: הגדרות › זמן ושפה › דיבור › "הוספת קולות" › עברית. אחרי ההתקנה סוגרים את רושם ופותחים אותו שוב.'
      )
    ),
    buttons: [{ label: 'סגירה', cls: 'pri' }]
  })
}

// ---------- ההקראה ----------
/** @type {{ view: any, list: Sentence[], at: number, voice: any, bar: HTMLElement, turn: number, paused: boolean } | null} */
let now = null

function showSentence() {
  const marks = /** @type {any} */ (CSS).highlights
  marks?.delete(MARK)
  if (!marks || !now || now.view.isDestroyed) return
  const { from, to } = now.list[now.at]
  try {
    services.pageWrite?.near.reveal(from)
    const a = now.view.domAtPos(from, 1),
      b = now.view.domAtPos(to, -1),
      range = new Range()
    range.setStart(a.node, a.offset)
    range.setEnd(b.node, b.offset)
    marks.set(MARK, new /** @type {any} */ (window).Highlight(range))
    const box = range.getBoundingClientRect()
    if (box.top < 160 || box.bottom > innerHeight - 90) {
      const host = a.node.nodeType === 1 ? /** @type {Element} */ (a.node) : a.node.parentElement
      host?.scrollIntoView({ block: 'center' })
    }
  } catch {
    // הטקסט השתנה בזמן ההקראה: ממשיכים להקריא, בלי הסימון
  }
}

function speak() {
  if (!now) return
  const turn = ++now.turn
  synth().cancel()
  const say = new SpeechSynthesisUtterance(now.list[now.at].text)
  if (now.voice) say.voice = now.voice
  say.lang = now.voice?.lang || 'he-IL'
  say.rate = userPrefs.prefs.readSpeed || 1
  say.onend = () => {
    if (now?.turn !== turn) return
    if (now.at + 1 < now.list.length) {
      now.at++
      speak()
    } else stopReading()
  }
  say.onerror = e => {
    if (now?.turn !== turn || ['canceled', 'interrupted'].includes(e.error)) return
    stopReading()
    toast('ההקראה נעצרה: הקול שנבחר לא זמין כרגע')
  }
  now.paused = false
  synth().speak(say)
  showSentence()
  drawBar()
}

function step(dir) {
  if (!now) return
  now.at = Math.max(0, Math.min(now.list.length - 1, now.at + dir))
  speak()
}
export function pauseReading() {
  if (!now) return
  // cancel ולא pause: בחלק מהקולות של Chrome השהיה ארוכה לא חוזרת. ההמשך הוא מתחילת המשפט
  if (now.paused) speak()
  else {
    now.paused = true
    now.turn++
    synth().cancel()
    drawBar()
  }
}
export function stopReading() {
  if (!now) return
  const { bar } = now
  now = null
  synth().cancel()
  /** @type {any} */ CSS.highlights?.delete(MARK)
  bar.remove()
}

export async function toggleReading() {
  if (now) return pauseReading()
  const view = docState.activeView()
  const { from, to, empty, $from } = view.state.selection
  const doc = view.state.doc
  const list = empty
    ? sentencesOf(doc, $from.parent.inlineContent ? $from.start() : from, doc.content.size)
    : sentencesOf(doc, from, to)
  if (!list.length) return toast('אין כאן טקסט להקראה')
  const all = await voices()
  const needHebrew = list.some(x => HEB.test(x.text))
  if (!all.length || (needHebrew && !all.some(isHebrew))) return noVoice()
  if (now) return
  const wanted = all.find(v => v.name === userPrefs.prefs.readVoice)
  const voice = (wanted && (!needHebrew || isHebrew(wanted)) && wanted) || (needHebrew ? all.find(isHebrew) : all[0])
  const bar = el('div', { class: 'read-bar', role: 'toolbar', 'aria-label': 'הקראה', dir: 'rtl' })
  document.body.append(bar)
  now = { view, list, at: 0, voice, bar, turn: 0, paused: false }
  buildBar(needHebrew ? all.filter(isHebrew) : all)
  speak()
}

// ---------- הסרגל ----------
const button = (cls, title, text, onclick) =>
  el(
    'button',
    { class: 'btn sm ' + cls, title, 'aria-label': title, onclick, onmousedown: e => e.preventDefault() },
    text
  )

function buildBar(choices) {
  if (!now) return
  const speed = el(
    'select',
    {
      'aria-label': 'מהירות',
      title: 'מהירות',
      onchange: () => {
        userPrefs.prefs.readSpeed = +speed.value
        userPrefs.savePrefs()
        if (!now?.paused) speak()
      }
    },
    ...SPEEDS.map(v => el('option', { value: v }, '×' + v))
  )
  speed.value = String(userPrefs.prefs.readSpeed || 1)
  const voice = el(
    'select',
    {
      class: 'read-voice',
      'aria-label': 'קול',
      title: 'קול',
      translate: 'no',
      onchange: () => {
        if (!now) return
        now.voice = choices.find(v => v.name === voice.value)
        userPrefs.prefs.readVoice = voice.value
        userPrefs.savePrefs()
        if (!now.paused) speak()
      }
    },
    ...choices.map(v => el('option', { value: v.name }, v.name))
  )
  voice.value = now.voice?.name || ''
  now.bar.append(
    button('', 'המשפט הקודם', '⏮', () => step(-1)),
    button('pri read-play', 'השהיה', '', pauseReading),
    button('', 'המשפט הבא', '⏭', () => step(1)),
    el('span', { class: 'read-count', 'aria-live': 'off' }),
    speed,
    voice,
    button('read-stop', 'עצירת ההקראה', '✕', stopReading)
  )
}
function drawBar() {
  if (!now) return
  const play = /** @type {HTMLElement} */ (now.bar.querySelector('.read-play'))
  play.textContent = now.paused ? 'המשך' : 'השהיה'
  play.title = play.textContent
  play.setAttribute('aria-label', play.title)
  now.bar.querySelector('.read-count').textContent = now.at + 1 + ' / ' + now.list.length
}
events.on('tab', stopReading)
window.addEventListener('pagehide', () => synth()?.cancel())
