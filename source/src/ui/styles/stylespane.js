// חלונית סגנונות (בחלונית הצד): סגנונות פסקה, כותרות וסגנונות תו בלחיצה,
// והחלת סגנון על כל מקום שבו מופיעה מילה (למשל "סעיף").
import { el } from '../../util.js'
import { app } from '../../ctx.js'
import { schema } from '../../doc/schema.js'
import { cssFont } from '../../doc/schema.js'
import { setStyle, runCommand } from '../../commands.js'
import { TextScanner } from '../../editor/textops.js'
import { editStyleCard } from './stylecard.js'
import { styleEntries } from './stylelist.js'

const CHAR_IDS = ['dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note']

export class StylesPane {
  constructor() {
    this.find = { query: '', style: 'p:seif', word: true, atStart: true, ...(app.prefs.styleFind || {}) }
  }

  // כל הסגנונות לבחירה: [מפתח, שם, תיאור לסגנון]
  styleOptions() {
    const S = app.meta.styles, out = []
    for (const [id, st] of Object.entries(S.para)) if (id !== 'note') out.push(['p:' + id, st.name, { kind: 'para', id }])
    for (const lv of [1, 2, 3, 4]) out.push(['h:' + lv, 'כותרת ' + lv, { kind: 'heading', level: lv }])
    for (const id of CHAR_IDS) if (S.chars[id]) out.push(['c:' + id, 'תו: ' + S.chars[id].name, { kind: 'char', id }])
    return out
  }

  current() {
    const $f = app.view.state.selection.$from
    for (let d = $f.depth; d >= 0; d--) {
      const n = $f.node(d)
      if (!n.isTextblock) continue
      return n.type.name === 'heading' ? 'h:' + n.attrs.level : 'p:' + (n.attrs.style || app.meta.settings.defaultStyle || 'body')
    }
    return null
  }

  render(tools, body) {
    tools.style.display = 'none'
    const S = app.meta.styles, cur = this.current()
    const item = (key, label, preview, run, extra = {}) => el('button', { type: 'button', class: 'sty-item' + (key === cur ? ' cur' : ''), style: preview, title: extra.title || label, onmousedown: e => e.preventDefault(), onclick: run }, label, extra.key ? el('kbd', {}, extra.key) : null)
    // 2.12: קודם הסגנונות שבשימוש במסמך, אחריהם השאר; שם בעברית ותיאור קצר מתחת
    const search = el('input', {type:'search', class:'style-search', 'aria-label':'חיפוש סגנון', placeholder:'חיפוש לפי שם או גופן', value:this.query || ''})
    const mode = el('select', {'aria-label':'סינון סגנונות'}, ...[['all','כל הסגנונות'],['used','בשימוש בחיבור'],['para','פסקאות'],['heading','כותרות']].map(([k,v]) => el('option',{value:k},v)))
    mode.value = this.filter || 'all'
    const list = el('div', {class:'style-cards'})
    const data = styleEntries().sort((a,b) => Number(b.used)-Number(a.used))
    const paint = () => {
      this.query = search.value; this.filter = mode.value
      const q = this.query.trim().toLowerCase()
      const rows = data.filter(e => (mode.value === 'all' || (mode.value === 'used' ? e.used : e.kind === mode.value)) && (e.name+' '+e.desc).toLowerCase().includes(q))
      list.replaceChildren(...rows.map(e => {
        const key = e.kind === 'heading' ? 'h:'+e.id.slice(1) : 'p:'+e.id
        const apply = item(key, e.name, {}, () => setStyle(e.id), {title:'החלת '+e.name})
        apply.setAttribute('aria-pressed', String(key === cur))
        apply.append(el('span', {class:'style-sample', style:{fontFamily:cssFont(e.st.font),fontSize:Math.min(20, e.st.size || 13)+'pt',fontWeight:e.kind === 'heading'||e.st.bold?'bold':'normal'}}, 'דוגמת כתב'),el('small',{class:'sty-desc'}, e.desc))
        return el('div',{class:'style-card'},apply,el('button',{class:'style-edit',title:'עריכת '+e.name,'aria-label':'עריכת '+e.name,onclick:() => editStyleCard(e)},'עריכה'))
      }))
      if (!rows.length) list.append(el('p',{role:'status'},'לא נמצאו סגנונות מתאימים'))
    }
    search.oninput = mode.onchange = paint; paint()
    body.append(el('div',{class:'style-filters'},search,mode),list)
    body.append(el('div', {class:'sty-tools'}, el('button', {class:'btn sm pri',onmousedown:e=>e.preventDefault(),onclick:()=>runCommand('style_new')}, '＋ סגנון מהפסקה הנוכחית')))
    body.append(el('div', { class: 'sty-sec' }, 'סגנונות לטקסט מסומן'))
    for (const id of CHAR_IDS) {
      const c = S.chars[id]
      if (!c) continue
      body.append(item('c:' + id, c.name, { fontFamily: c.font ? cssFont(c.font) : null, fontWeight: c.bold ? 700 : null, letterSpacing: id === 'spaced' ? '.15em' : null }, () => runCommand('mark_' + id)))
    }
    body.append(el('div', { class: 'sty-tools' },
      el('button', { class: 'btn sm', onclick: () => app.ui.settings('styles') }, 'עריכת הסגנונות…'),
      el('button', { class: 'btn sm', onclick: () => app.ui.brackets() }, 'עיצוב סוגריים…')))
    body.append(this.findBox())
  }

  // החלת סגנון לפי מילה
  findBox() {
    const f = this.find
    const save = () => { app.prefs.styleFind = f; app.savePrefs() }
    const q = el('input', { type: 'text', class: 'sty-q', placeholder: 'מילה או צירוף, למשל: סעיף', value: f.query })
    q.addEventListener('input', () => { f.query = q.value; save(); preview() })
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply() } })
    const s = el('select', {})
    for (const [k, n] of this.styleOptions()) s.append(el('option', { value: k }, n))
    s.value = f.style
    s.onchange = () => { f.style = s.value; save(); preview() }
    const chk = (k, label) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: f[k] || null, onchange: e => { f[k] = e.target.checked; save(); preview() } }), label)
    const count = el('div', { class: 'hint', role: 'status' })
    const target = () => (this.styleOptions().find(o => o[0] === f.style) || [])[2]
    const run = () => {
      const style = target()
      if (!style || !f.query.trim()) return null
      return TextScanner.applyStyleToMatches(app.view.state, { query: f.query.trim(), style, word: f.word, atStart: f.atStart })
    }
    const preview = () => {
      const r = run()
      count.textContent = !r ? '' : r.n ? `יוחל על ${r.n} ${target().kind === 'char' ? 'מופעים' : 'פסקאות'}` : 'לא נמצא'
    }
    const apply = () => {
      const r = run()
      if (!r || !r.n) { app.toast('לא נמצא מקום להחיל עליו את הסגנון'); return }
      app.view.dispatch(r.tr.scrollIntoView())
      app.toast(`הסגנון הוחל על ${r.n} ${target().kind === 'char' ? 'מופעים' : 'פסקאות'} (Ctrl+Z מבטל)`)
      preview()
    }
    preview()
    return el('div', { class: 'sty-find' },
      el('div', { class: 'sty-sec' }, 'החלת סגנון לפי מילה'),
      q, s,
      el('div', { class: 'sty-opts' }, chk('atStart', 'רק בתחילת פסקה'), chk('word', 'מילה שלמה')),
      el('button', { class: 'btn pri sm', onclick: apply }, 'החלה'),
      count)
  }
}
