// חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts).
// סרגל המאפיינים, יישור וחלוקה, המשך אוטומטי, הדפסה. השיטות הועברו כמות שהן מ־leafview.js.
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { el, newId } from '../../../util.js'
import { dialog } from '../../dom.js'
import { storyRanges, chainOf } from '../../../leaflet/model.js'
import { round, renumber } from './shared.js'
import { printRoot } from '../../pages/pdfprint.js'

export class LVBar {
  // ---------- סרגל המאפיינים ----------
  drawBar() {
    const bar = this.bar
    bar.replaceChildren()
    if (!this.active) return
    const f = this.frame(this.sel)
    const lbl = t => el('span', { class: 'ly-lbl' }, t)
    const num = (v, on, step = 1, min = -999) => {
      const i = el('input', { type: 'number', step, min, value: String(round(v)), class: 'ly-num' })
      i.onchange = () => on(+i.value)
      return i
    }
    const color = (v, on, title) => {
      const i = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#ffffff', title })
      i.onchange = () => on(i.value)
      return i
    }
    const btn = (t, run, title, on) =>
      el('button', { class: 'btn sm' + (on ? ' on' : ''), title: title || t, onclick: run }, t)
    const sel = (opts, v, on, title) => {
      const s = el('select', { title })
      for (const [k, n] of opts) s.append(el('option', { value: k, selected: k === v ? true : null }, n))
      s.onchange = () => on(s.value)
      return s
    }
    if (this.editing) {
      bar.append(
        el(
          'span',
          { class: 'ly-state' },
          '✎ עריכת טקסט במסגרת – כל כלי העיצוב בסרגל פועלים כרגיל · להזזה גוררים את שולי המסגרת'
        ),
        btn('סיום עריכה (Esc)', () => this.exitEdit())
      )
      return
    }
    if (!f) {
      const p = this.L.pages[this.currentPage()] || {}
      bar.append(
        el(
          'span',
          { class: 'ly-state' },
          `עמוד ${this.currentPage() + 1} מתוך ${this.L.pages.length} · ${this.L.size || ''}`
        ),
        lbl('רקע'),
        color(p.bg, v => this.pageBg(v), 'צבע רקע לעמוד'),
        sel(
          [
            ['', 'בלי מסגרת עמוד'],
            ['line', 'מסגרת דקה'],
            ['double', 'מסגרת כפולה'],
            ['orn', 'מסגרת מעוטרת']
          ],
          p.border || '',
          v => this.pageBorder(v),
          'מסגרת לעמוד'
        ),
        btn('+ עמוד', () => this.addPage()),
        btn('מחיקת עמוד', () => this.deletePage()),
        el('span', { class: 'ly-hint' }, 'גרירה מזיזה מסגרת · לחיצה בוחרת אותה · לחיצה כפולה על טקסט לעריכה')
      )
      return
    }
    const name = { text: 'מסגרת טקסט', image: 'תמונה', shape: 'צורה' }[f.type]
    bar.append(
      el('span', { class: 'ly-state' }, name),
      lbl('ימין'),
      num(this.L.w - f.x - f.w, v => this.set({ x: round(this.L.w - v - f.w) }), 1),
      lbl('למעלה'),
      num(f.y, v => this.set({ y: v })),
      lbl('רוחב'),
      num(f.w, v => this.set({ w: Math.max(2, v) }), 1, 1),
      lbl('גובה'),
      num(f.h, v => this.set({ h: Math.max(0.1, v) }), 1, 0.1),
      lbl('סיבוב'),
      num(f.rot || 0, v => this.set({ rot: v }))
    )
    if (f.type === 'text') {
      bar.append(
        lbl('טורים'),
        num(f.cols || 1, v => this.set({ cols: Math.max(1, Math.min(4, Math.round(v))) }), 1, 1),
        lbl('שוליים'),
        num(f.pad || 0, v => this.set({ pad: Math.max(0, v) }), 0.5, 0),
        sel(
          [
            ['top', 'למעלה'],
            ['middle', 'באמצע'],
            ['bottom', 'למטה']
          ],
          f.valign || 'top',
          v => this.set({ valign: v }),
          'יישור אנכי'
        ),
        lbl('רקע'),
        color(f.bg, v => this.set({ bg: v }), 'רקע המסגרת'),
        btn('∅', () => this.set({ bg: null, border: null }), 'בלי רקע ומסגרת'),
        btn('🔗 קישור', () => this.startLink(), 'הטקסט ימשיך מהמסגרת הזו למסגרת שתבחרו'),
        btn('ניתוק', () => this.unlink(), 'הוצאת המסגרת מהשרשרת'),
        btn('✎ עריכה', () => this.enterEdit(f))
      )
    } else {
      bar.append(
        btn(
          (f.wrap ? '☑' : '☐') + ' עטיפת טקסט',
          () => this.toggle('wrap'),
          'הטקסט במסגרות שמתחת יעקוף את האובייקט',
          f.wrap
        ),
        sel(
          [
            ['auto', 'עטיפה: אוטומטי'],
            ['right', 'הטקסט משמאל'],
            ['left', 'הטקסט מימין'],
            ['full', 'מעל ומתחת']
          ],
          f.wrapSide || 'auto',
          v => this.set({ wrapSide: v }),
          'צד העטיפה'
        )
      )
      if (f.type === 'shape')
        bar.append(
          lbl('מילוי'),
          color(f.fill, v => this.set({ fill: v }), 'צבע מילוי'),
          btn('∅', () => this.set({ fill: 'transparent' }), 'בלי מילוי'),
          lbl('קו'),
          color(f.stroke, v => this.set({ stroke: v }), 'צבע קו'),
          num(f.strokeW ?? 0.6, v => this.set({ strokeW: Math.max(0, v) }), 0.2, 0)
        )
      if (f.type === 'image')
        bar.append(
          sel(
            [
              ['cover', 'ממלאת (חיתוך)'],
              ['contain', 'כולה בתוך המסגרת'],
              ['fill', 'נמתחת']
            ],
            f.fit || 'cover',
            v => this.set({ fit: v }),
            'התאמת התמונה'
          ),
          btn('החלפת תמונה', () => this.pickImage(f))
        )
    }
    bar.append(
      btn('⬆', () => this.layer('front'), 'הבאה לחזית'),
      btn('⬇', () => this.layer('back'), 'שליחה לרקע'),
      btn(f.lock ? '🔒' : '🔓', () => this.toggle('lock'), f.lock ? 'שחרור נעילה' : 'נעילה במקום'),
      btn('⧉', () => this.duplicate(), 'שכפול'),
      btn('🗑', () => this.deleteFrame(), 'מחיקה')
    )
  }

  // ---------- הדפסה ----------
  markGroup() {
    for (const id of [...this.group]) if (!this.frame(id)) this.group.delete(id)
    for (const n of this.canvas.querySelectorAll('.ly-frame'))
      n.classList.toggle('ly-gsel', this.group.size > 1 && this.group.has(n.dataset.id))
  }
  groupFrames() {
    const ids = this.group.size > 1 ? [...this.group] : [this.sel]
    return ids.map(id => this.frame(id)).filter(Boolean)
  }

  // יישור – מסגרת אחת: לעמוד (או לשוליים); כמה מסגרות: זו לזו. how: right/center/left/top/middle/bottom
  align(how, toMargins = false) {
    const fs = this.groupFrames().filter(f => !f.lock)
    if (!fs.length) return
    const L = this.L,
      m = toMargins ? 12 : 0
    let box
    if (fs.length === 1) box = { x1: m, y1: m, x2: L.w - m, y2: L.h - m }
    else
      box = {
        x1: Math.min(...fs.map(f => f.x)),
        y1: Math.min(...fs.map(f => f.y)),
        x2: Math.max(...fs.map(f => f.x + f.w)),
        y2: Math.max(...fs.map(f => f.y + f.h))
      }
    this.commit(() => {
      for (const f of fs) {
        if (how === 'left') f.x = round(box.x1)
        else if (how === 'right') f.x = round(box.x2 - f.w)
        else if (how === 'center') f.x = round((box.x1 + box.x2 - f.w) / 2)
        else if (how === 'top') f.y = round(box.y1)
        else if (how === 'bottom') f.y = round(box.y2 - f.h)
        else if (how === 'middle') f.y = round((box.y1 + box.y2 - f.h) / 2)
      }
    })
  }
  // פיזור שווה (לפחות 3 מסגרות): axis = 'x' / 'y'
  distribute(axis) {
    const fs = this.groupFrames().filter(f => !f.lock)
    if (fs.length < 3) {
      services.toast('לפיזור בחרו לפחות 3 מסגרות (Shift+לחיצה על כל אחת)')
      return
    }
    const pos = axis === 'x' ? 'x' : 'y',
      size = axis === 'x' ? 'w' : 'h'
    const sorted = [...fs].sort((a, b) => a[pos] - b[pos])
    const start = sorted[0][pos],
      end = Math.max(...sorted.map(f => f[pos] + f[size]))
    const total = sorted.reduce((n, f) => n + f[size], 0),
      gap = (end - start - total) / (sorted.length - 1)
    this.commit(() => {
      let at = start
      for (const f of sorted) {
        f[pos] = round(at)
        at += f[size] + gap
      }
    })
  }
  // אותו רוחב/גובה כמו המסגרת הראשית
  matchSize(dim) {
    const base = this.frame(this.sel),
      fs = this.groupFrames().filter(f => f !== base && !f.lock)
    if (!base || !fs.length) {
      services.toast('בחרו כמה מסגרות (Shift+לחיצה). הגודל יילקח מהמסגרת שנבחרה ראשונה.')
      return
    }
    this.commit(() => {
      for (const f of fs) f[dim] = base[dim]
    })
  }

  // מסגרת המשך אוטומטית – הטקסט שלא נכנס ממשיך במסגרת חדשה בעמוד הבא (עמוד חדש אם צריך)
  autoContinue(id = this.sel) {
    const f = this.frame(id)
    if (!f || f.type !== 'text') {
      services.toast('בחרו מסגרת טקסט שהטקסט שלה לא נכנס')
      return null
    }
    const chain = chainOf(docState.meta, f.story),
      last = chain.at(-1),
      L = this.L
    const target = last.page + 1,
      nf = { ...JSON.parse(JSON.stringify(last)), id: newId('f'), page: target, seq: last.seq + 1 }
    delete nf.lock
    this.commit(() => {
      if (!L.pages[target])
        L.pages.splice(target, 0, {
          id: newId('pg'),
          bg: L.pages[last.page]?.bg || '#ffffff',
          ...(L.pages[last.page]?.border ? { border: L.pages[last.page].border } : {})
        })
      nf.z = Math.max(0, ...L.frames.filter(x => x.page === target).map(x => x.z || 0)) + 1
      L.frames.push(nf)
      renumber(docState.meta, f.story)
    })
    this.sel = nf.id
    this.render()
    setTimeout(() => this.goToFrame(nf.id), 30)
    services.toast(`הטקסט ממשיך במסגרת חדשה בעמוד ${target + 1}. אפשר להזיז ולשנות את גודלה.`)
    return nf.id
  }

  // בדיקת גלישה לפני הדפסה/PDF – טקסט שלא נכנס למסגרות לא יודפס
  overflowList() {
    const ranges = storyRanges(docState.view.state.doc),
      out = []
    for (const n of this.canvas.querySelectorAll('.ly-frame.ly-overflow, .ly-frame.ly-missing')) {
      const f = this.frame(n.dataset.id)
      if (!f) continue
      out.push({
        id: f.id,
        page: f.page,
        name: ranges.get(f.story)?.name || 'טקסט',
        missing: n.classList.contains('ly-missing')
      })
    }
    return out.sort((a, b) => a.page - b.page)
  }
  goToFrame(id) {
    const n = this.frameEl(id)
    if (!n) return
    n.scrollIntoView({ block: 'center', inline: 'center' })
    this.select(id)
    n.classList.add('ly-flash')
    setTimeout(() => n.classList.remove('ly-flash'), 1600)
  }
  print(force = false) {
    if (this.editing) this.exitEdit()
    this.render()
    const over = force ? [] : this.overflowList()
    if (over.length) {
      const list = el(
        'ul',
        { class: 'ly-over-list' },
        ...over.map(o =>
          el(
            'li',
            {},
            `עמוד ${o.page + 1}: ${o.name} – ${o.missing ? 'הטקסט של המסגרת חסר' : 'הטקסט לא נכנס למסגרת, וסופו לא יודפס'}`
          )
        )
      )
      dialog({
        title: 'יש טקסט שלא ייכנס להדפסה',
        size: 'small',
        body: el(
          'div',
          { style: { lineHeight: 1.6 } },
          el(
            'p',
            {},
            'לפני ההדפסה כדאי לתקן: להגדיל את המסגרת, להקטין את הגופן, או לקשר מסגרת נוספת שתקבל את המשך הטקסט.'
          ),
          list
        ),
        buttons: [
          {
            label: 'מעבר למסגרת',
            cls: 'pri',
            click: () => {
              setTimeout(() => this.goToFrame(over[0].id), 30)
            }
          },
          ...(over.some(o => !o.missing)
            ? [
                {
                  label: 'מסגרת המשך',
                  click: () => {
                    setTimeout(() => this.autoContinue(over.find(o => !o.missing).id), 30)
                  }
                }
              ]
            : []),
          {
            label: 'הדפס בכל זאת',
            click: () => {
              setTimeout(() => this.print(true), 30)
            }
          },
          { label: 'ביטול' }
        ]
      })
      return false
    }
    let root = document.getElementById('print-root')
    if (!root) {
      root = el('div', { id: 'print-root' })
      document.body.append(root)
    }
    root.innerHTML = ''
    root.append(el('style', {}, `@page{size:${this.L.w}mm ${this.L.h}mm;margin:0}`), this.styleEl.cloneNode(true))
    for (const p of this.canvas.querySelectorAll('.ly-page')) {
      const c = p.cloneNode(true)
      c.querySelectorAll('.ly-pnum,.ly-chain,.ly-ph,.ly-ring,.ly-grip').forEach(x => x.remove())
      c.querySelectorAll('.ly-sel,.ly-overflow').forEach(x => x.classList.remove('ly-sel', 'ly-overflow'))
      c.style.height = this.L.h - 1.5 + 'mm'
      c.style.width = this.L.w + 'mm'
      c.classList.add('ly-print')
      root.append(c)
    }
    setTimeout(() => printRoot(), 100)
    return true
  }
}
