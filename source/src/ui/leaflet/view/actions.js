// חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts).
// פעולות: הוספה, מחיקה, שכבות, קישור מסגרות, עמודים, זום. השיטות הועברו כמות שהן מ־leafview.js.
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { el, newId } from '../../../util.js'
import { confirmDlg } from '../../dom.js'
import { schema } from '../../../doc/schema.js'
import { storyRanges, chainOf, PAGE_SIZES } from '../../../leaflet/model.js'
import { px, round, renumber, insertStory, storyWords, pruneAssets, addAsset, shrinkImage } from './shared.js'

export class LVActions {
  // ---------- פעולות ----------
  needLeaflet() {
    if (this.active) return true
    services.toast('הפעולה זמינה בעלון. ליצירת עלון: קובץ › חדש › עלון.')
    return false
  }
  center(w, h) {
    const L = this.L,
      p = this.currentPage()
    return { page: p, x: round((L.w - w) / 2), y: round((L.h - h) / 2) }
  }
  currentPage() {
    const s = this.frame(this.sel)
    if (s) return s.page
    const pages = [...this.canvas.querySelectorAll('.ly-page')],
      top = this.scroller.getBoundingClientRect().top
    let best = 0,
      bd = Infinity
    pages.forEach((p, i) => {
      const d = Math.abs(p.getBoundingClientRect().top - top)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }
  topZ(page) {
    return Math.max(0, ...this.L.frames.filter(f => f.page === page).map(f => f.z || 0)) + 1
  }

  addText() {
    if (!this.needLeaflet()) return
    const pos = this.center(80, 50),
      f = {
        id: newId('f'),
        type: 'text',
        ...pos,
        w: 80,
        h: 50,
        rot: 0,
        story: newId('st'),
        seq: 0,
        cols: 1,
        gap: 4,
        pad: 0,
        valign: 'top',
        z: this.topZ(pos.page)
      }
    this.commit(
      () => this.L.frames.push(f),
      tr => insertStory(tr, f.story, 'טקסט', true)
    )
    this.sel = f.id
    this.render()
    this.enterEdit(f)
  }
  addShape(shape) {
    if (!this.needLeaflet()) return
    const w = shape === 'line' ? 80 : 50,
      h = shape === 'line' ? 0.1 : 35
    const pos = this.center(w, h),
      f = {
        id: newId('f'),
        type: 'shape',
        ...pos,
        w,
        h,
        rot: 0,
        shape,
        fill: shape === 'line' ? 'transparent' : '#f3ead8',
        stroke: '#8a6a2c',
        strokeW: shape === 'line' ? 1 : 0.6,
        wrap: false,
        wrapGap: 3,
        z: this.topZ(pos.page)
      }
    this.commit(() => this.L.frames.push(f))
    this.select(f.id)
  }
  async addImage() {
    if (!this.needLeaflet()) return
    const pos = this.center(70, 50),
      f = {
        id: newId('f'),
        type: 'image',
        ...pos,
        w: 70,
        h: 50,
        rot: 0,
        fit: 'cover',
        wrap: true,
        wrapGap: 3,
        z: this.topZ(pos.page)
      }
    this.commit(() => this.L.frames.push(f))
    this.select(f.id)
    this.pickImage(this.frame(f.id))
  }
  pickImage(f) {
    const inp = el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } })
    inp.onchange = async () => {
      const file = inp.files[0]
      inp.remove()
      if (!file) return
      const src = await shrinkImage(file)
      const id = newId('img')
      this.commit(
        () => {
          const fr = this.frame(f.id)
          if (fr) {
            fr.img = id
            delete fr.src
          }
        },
        tr => {
          addAsset(tr, id, src)
          pruneAssets(tr, this.L)
        }
      )
    }
    document.body.append(inp)
    inp.click()
  }
  setImageSrc(f, src) {
    const id = newId('img')
    this.commit(
      () => {
        f.img = id
        delete f.src
      },
      tr => {
        addAsset(tr, id, src)
        pruneAssets(tr, this.L)
      }
    )
  }

  // מסגרת שיש לה המשך בשרשרת – הטקסט נשאר וזורם למסגרות הנותרות. מסגרת אחרונה של טקסט – אזהרה לפני מחיקת הטקסט.
  // הכול בעסקה אחת: ביטול אחד מחזיר את המסגרת, את הטקסט ואת התמונה.
  async deleteFrame(id = this.sel, ask = true) {
    const f = this.frame(id)
    if (!f) return false
    const L = this.L
    const lastOfStory = f.type === 'text' && chainOf(docState.meta, f.story).length === 1
    const r = lastOfStory ? storyRanges(docState.view.state.doc).get(f.story) : null
    if (r && ask) {
      const words = storyWords(docState.view.state.doc, r)
      if (
        words &&
        !(await confirmDlg(
          'מחיקת מסגרת טקסט',
          `במסגרת הזו ${words === 1 ? 'מילה אחת' : words + ' מילים'} שאינן ממשיכות למסגרת אחרת. המחיקה תמחק גם את הטקסט (אפשר לבטל ב־Ctrl+Z).`,
          'מחק עם הטקסט',
          true
        ))
      )
        return false
    }
    if (!this.frame(id)) return false
    this.commit(
      () => {
        L.frames.splice(L.frames.indexOf(f), 1)
        renumber(docState.meta, f.story)
      },
      tr => {
        if (r) tr.delete(r.marker, r.to)
        pruneAssets(tr, L)
      }
    )
    this.sel = null
    this.render()
    return true
  }
  duplicate() {
    const f = this.frame(this.sel)
    if (!f) return
    const c = {
      ...JSON.parse(JSON.stringify(f)),
      id: newId('f'),
      x: round(f.x + 5),
      y: round(f.y + 5),
      z: this.topZ(f.page)
    }
    if (f.type === 'text') {
      const r = storyRanges(docState.view.state.doc).get(f.story)
      c.story = newId('st')
      c.seq = 0
      this.commit(
        () => this.L.frames.push(c),
        tr => {
          const content = r ? tr.doc.slice(r.from, r.to).content : null
          tr.insert(tr.doc.content.size, schema.nodes.page_break.create({ id: newId(), story: c.story, name: 'טקסט' }))
          if (content && content.size) tr.insert(tr.doc.content.size, content)
          else tr.insert(tr.doc.content.size, schema.nodes.paragraph.create())
        }
      )
    } else this.commit(() => this.L.frames.push(c))
    this.select(c.id)
  }
  // שכבות: front / back / forward / backward
  layer(how) {
    const f = this.frame(this.sel)
    if (!f) return
    const same = this.L.frames.filter(x => x.page === f.page).sort((a, b) => (a.z || 0) - (b.z || 0))
    const i = same.indexOf(f)
    same.splice(i, 1)
    const j =
      how === 'front'
        ? same.length
        : how === 'back'
          ? 0
          : how === 'forward'
            ? Math.min(same.length, i + 1)
            : Math.max(0, i - 1)
    same.splice(j, 0, f)
    this.commit(() =>
      same.forEach((x, k) => {
        x.z = k + 1
      })
    )
  }
  toggle(key) {
    const f = this.frame(this.sel)
    if (!f) return
    this.commit(() => {
      f[key] = !f[key]
    })
  }
  set(patch) {
    const f = this.frame(this.sel)
    if (!f) return
    this.commit(() => Object.assign(f, patch))
  }

  // קישור מסגרות: הטקסט ממשיך מהמסגרת הנבחרת למסגרת שתילחץ עכשיו
  startLink() {
    const f = this.frame(this.sel)
    if (!f || f.type !== 'text') {
      services.toast('בחרו קודם מסגרת טקסט, ואז לחצו על המסגרת שאליה ימשיך הטקסט')
      return
    }
    this.linkFrom = f.id
    this.pane.classList.add('ly-linking')
    services.toast('לחצו על מסגרת טקסט שאליה ימשיך הטקסט (Esc לביטול)')
  }
  finishLink(toId) {
    const a = this.frame(this.linkFrom),
      b = this.frame(toId)
    this.linkFrom = null
    this.pane.classList.remove('ly-linking')
    if (!a || !b || b.type !== 'text' || a.id === b.id) {
      services.toast('אפשר לקשר רק למסגרת טקסט אחרת')
      return
    }
    if (a.story === b.story) {
      services.toast('המסגרות כבר מקושרות')
      return
    }
    const doc = docState.view.state.doc,
      ranges = storyRanges(doc),
      rb = ranges.get(b.story),
      ra = ranges.get(a.story)
    const oldStory = b.story,
      others = chainOf(docState.meta, oldStory).filter(x => x.id !== b.id)
    this.commit(
      () => {
        const chain = chainOf(docState.meta, a.story),
          at = chain.indexOf(a)
        chain.splice(at + 1, 0, b)
        b.story = a.story
        chain.forEach((x, k) => {
          x.seq = k
        })
      },
      tr => {
        // הטקסט שהיה במסגרת השנייה מצטרף לסוף הסיפור (אם אין לו עוד מסגרות)
        if (!rb || !ra || others.length) return
        const content = doc.slice(rb.from, rb.to).content
        const hasText = rb.to > rb.from && doc.textBetween(rb.from, rb.to, ' ').trim()
        tr.delete(rb.marker, rb.to)
        if (hasText) {
          const end = storyRanges(tr.doc).get(a.story).to
          tr.insert(end, content)
        }
      }
    )
    this.select(b.id)
    services.toast('הטקסט ממשיך עכשיו למסגרת שנבחרה')
  }
  unlink() {
    const f = this.frame(this.sel)
    if (!f || f.type !== 'text') return
    const chain = chainOf(docState.meta, f.story)
    if (chain.length < 2) {
      services.toast('המסגרת אינה מקושרת')
      return
    }
    const sid = newId('st')
    this.commit(
      () => {
        const old = f.story
        f.story = sid
        f.seq = 0
        renumber(docState.meta, old)
      },
      tr => insertStory(tr, sid, 'טקסט', true)
    )
  }

  addPage() {
    if (!this.needLeaflet()) return
    const i = this.currentPage()
    this.commit(() => {
      this.L.pages.splice(i + 1, 0, { id: newId('pg'), bg: '#ffffff' })
      for (const f of this.L.frames) if (f.page > i) f.page++
    })
    setTimeout(() => this.canvas.querySelectorAll('.ly-page')[i + 1]?.scrollIntoView({ block: 'start' }), 50)
  }
  async deletePage(ask = true) {
    if (!this.needLeaflet()) return false
    if (this.L.pages.length < 2) {
      services.toast('בעלון חייב להישאר עמוד אחד')
      return false
    }
    const i = this.currentPage(),
      doomed = this.L.frames.filter(f => f.page === i)
    const doc = docState.view.state.doc,
      ranges = storyRanges(doc)
    const killStories = [...new Set(doomed.filter(f => f.type === 'text').map(f => f.story))].filter(s =>
      chainOf(docState.meta, s).every(f => f.page === i)
    )
    if (ask && doomed.length) {
      const words = killStories.reduce((n, s) => n + (ranges.get(s) ? storyWords(doc, ranges.get(s)) : 0), 0)
      const kept = new Set(doomed.filter(f => f.type === 'text' && !killStories.includes(f.story)).map(f => f.story))
        .size
      const msg =
        `בעמוד ${i + 1} יש ${doomed.length === 1 ? 'מסגרת אחת' : doomed.length + ' מסגרות'}.` +
        (words ? ` יימחקו גם ${words} מילים של טקסט שאינו ממשיך לעמוד אחר.` : '') +
        (kept ? ' טקסט שממשיך למסגרות בעמודים אחרים יישאר ויזרום אליהן.' : '') +
        ' אפשר לבטל ב־Ctrl+Z.'
      if (!(await confirmDlg('מחיקת עמוד', msg, 'מחק את העמוד', true))) return false
    }
    this.commit(
      () => {
        this.L.pages.splice(i, 1)
        this.L.frames = this.L.frames.filter(f => f.page !== i)
        for (const f of this.L.frames) if (f.page > i) f.page--
        for (const s of new Set(doomed.map(f => f.story).filter(Boolean))) renumber(docState.meta, s)
      },
      tr => {
        for (const s of killStories
          .map(s => ranges.get(s))
          .filter(Boolean)
          .sort((a, b) => b.marker - a.marker))
          tr.delete(s.marker, s.to)
        pruneAssets(tr, this.L)
      }
    )
    this.sel = null
    return true
  }
  pageBg(color) {
    if (!this.needLeaflet()) return
    const p = this.L.pages[this.currentPage()]
    this.commit(() => {
      p.bg = color
    })
  }
  pageBorder(kind) {
    if (!this.needLeaflet()) return
    const p = this.L.pages[this.currentPage()]
    this.commit(() => {
      if (kind) p.border = kind
      else delete p.border
    })
  }
  pageSize(key) {
    if (!this.needLeaflet()) return
    const [w, h] = PAGE_SIZES[key] || PAGE_SIZES.A4,
      L = this.L,
      sx = w / L.w,
      sy = h / L.h
    this.commit(() => {
      Object.assign(L, { size: key, w, h })
      for (const f of L.frames)
        Object.assign(f, { x: round(f.x * sx), y: round(f.y * sy), w: round(f.w * sx), h: round(f.h * sy) })
    })
  }
  setZoom(z) {
    this.zoom = Math.max(0.3, Math.min(3, z))
    this.render()
  }
  fitWidth() {
    const w = this.scroller.clientWidth - 60
    this.setZoom(Math.round((w / px(this.L.w)) * 100) / 100)
  }
}
