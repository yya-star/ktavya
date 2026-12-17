// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// שם מערכת, מפריד, שוליים וכותרות צד, חצים אנכיים.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { editorHooks } from '../../../ctx/editor.js'
import { el } from '../../../util.js'
import { createNote } from '../../../editor/notes.js'
import { sideHeadsDialog } from '../../notes/sideheads.js'
import { placeFloating } from '../../float.js'
import { promptDlg } from '../../dom.js'
import { setRuleStyle } from '../../../doc/notelook.js'
import { renameSystem } from '../../../doc/model.js'
import { PW_SEPS } from './shared.js'

export class PWMargin {
  // ---------- שם מערכת ומפריד ----------
  editName(span, sysId) {
    const old = span.textContent
    span.contentEditable = 'plaintext-only'
    if (span.contentEditable !== 'plaintext-only') span.contentEditable = 'true'
    span.classList.add('editing')
    span.focus()
    const r = document.createRange()
    r.selectNodeContents(span)
    const s = getSelection()
    s.removeAllRanges()
    s.addRange(r)
    const done = save => {
      span.removeEventListener('blur', onBlur)
      span.removeEventListener('keydown', onKey)
      span.contentEditable = 'false'
      span.classList.remove('editing')
      const txt = span.textContent.replace(/\s+/g, ' ').trim()
      if (!save || !txt || txt === old) {
        span.textContent = old
        return
      }
      this.renameSystem(sysId, txt)
    }
    const onBlur = () => done(true)
    const onKey = e => {
      e.stopPropagation()
      if (e.key === 'Enter') {
        e.preventDefault()
        span.blur()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        done(false)
        docState.view.focus()
      }
    }
    span.addEventListener('blur', onBlur)
    span.addEventListener('keydown', onKey)
  }
  renameSystem(sysId, name) {
    if (!docState.meta.systems.some(x => x.id === sysId)) return
    renameSystem(docState.meta, sysId, name) // בכל העימודים
    editorHooks.metaChanged()
    services.toast('שם המערכת: ' + name)
  }
  sepMenu(anchor, sysId) {
    document.querySelector('.pw-menu')?.remove()
    const st = docState.meta.settings
    const cur = docState.sys(sysId).separator || ''
    const item = (label, on, f) =>
      el(
        'button',
        {
          class: 'pw-mi' + (on ? ' on' : ''),
          onmousedown: e => e.preventDefault(),
          onclick: () => {
            menu.remove()
            f()
          }
        },
        label
      )
    const menu = el(
      'div',
      { class: 'pw-menu', role: 'menu' },
      el('div', { class: 'pw-mh' }, 'המפריד של ' + docState.sys(sysId).name),
      ...[['', 'לפי ברירת המחדל'], ...PW_SEPS].map(([k, n]) =>
        item(n, k === cur, () => {
          setRuleStyle(docState.meta, k, sysId)
          editorHooks.metaChanged()
        })
      ),
      el('div', { class: 'pw-mh' }, 'טקסט במפריד'),
      item('בלי טקסט', !docState.sys(sysId).sepLabel, () => this.setSepLabel(sysId, null)),
      item('שם המערכת במפריד', docState.sys(sysId).sepLabel === 'name', () => this.setSepLabel(sysId, 'name')),
      item('טקסט משלי…', docState.sys(sysId).sepLabel && docState.sys(sysId).sepLabel !== 'name', async () => {
        const t = await promptDlg(
          'טקסט במפריד',
          'הטקסט שיופיע במרכז המפריד של ' + docState.sys(sysId).name,
          docState.sys(sysId).sepLabel && docState.sys(sysId).sepLabel !== 'name'
            ? docState.sys(sysId).sepLabel
            : docState.sys(sysId).name
        )
        if (t != null) this.setSepLabel(sysId, t.trim() || null)
      }),
      el('div', { class: 'pw-mh' }, 'כותרות'),
      item(st.pwTitles === false ? 'הצגת שמות המערכות' : 'הסתרת שמות המערכות', false, () => {
        st.pwTitles = st.pwTitles === false
        editorHooks.metaChanged()
      }),
      el('div', { class: 'pw-mh' }, 'כותרות צד'),
      item('עיצוב כותרות צד ומפריד…', false, () => sideHeadsDialog('side'))
    )
    document.body.append(menu)
    const r = anchor.getBoundingClientRect()
    menu.style.top = Math.min(window.innerHeight - menu.offsetHeight - 8, r.bottom + 4) + 'px'
    menu.style.left = Math.max(8, r.left - menu.offsetWidth + r.width) + 'px'
    placeFloating(anchor, menu, { placement: 'bottom-end', gap: 4 })
    const off = e => {
      if (!menu.contains(e.target)) {
        menu.remove()
        document.removeEventListener('mousedown', off, true)
      }
    }
    setTimeout(() => document.addEventListener('mousedown', off, true), 0)
  }
  setSepLabel(sysId, v) {
    const s = docState.meta.systems.find(x => x.id === sysId)
    if (!s) return
    if (v) s.sepLabel = v
    else delete s.sepLabel
    editorHooks.metaChanged()
  }
  // פקודה מהרצועה: הסתרה והצגה של שמות המערכות / בחירת מפריד
  setSep(k) {
    setRuleStyle(docState.meta, k)
    editorHooks.metaChanged()
  }

  // ---------- כותרת צד בלחיצה בשוליים ----------
  sideSystem() {
    return docState.meta?.systems.find(s => s.role === 'side')
  }
  installMargin() {
    let line = null
    const marginZone = e => {
      if (!this.active || !docState.view) return null
      const pr = this.paper.getBoundingClientRect(),
        ratio = this.ratio()
      const left = this.sideLeftAt((e.clientY - pr.top) / ratio)
      this.ghost.dataset.side = left ? 'l' : 'r'
      if (!left) {
        const inn = parseFloat(this.paper.style.getPropertyValue('--pw-in')) * ratio
        if (!(e.clientX < pr.right && e.clientX > pr.right - inn + 4)) return null
      } else {
        const out = parseFloat(this.paper.style.getPropertyValue('--pw-out')) * ratio
        if (!(e.clientX > pr.left && e.clientX < pr.left + out - 4)) return null
      }
      if (e.target.closest?.('.pw-w, .pw-side')) return null
      const cr = docState.view.dom.getBoundingClientRect()
      const hit = docState.view.posAtCoords({ left: cr.right - 3, top: e.clientY })
      if (!hit) return null
      const c = docState.view.coordsAtPos(hit.pos)
      if (Math.abs((c.top + c.bottom) / 2 - e.clientY) > c.bottom - c.top) return null
      return { pos: hit.pos, y: (c.top - pr.top) / ratio }
    }
    this.paper.addEventListener('mousemove', e => {
      if (!this.sideSystem()) {
        this.ghost.classList.remove('show')
        return
      }
      line = marginZone(e)
      this.ghost.classList.toggle('show', !!line)
      if (line) this.ghost.style.top = line.y + 'px'
    })
    this.paper.addEventListener('mouseleave', () => this.ghost.classList.remove('show'))
    this.ghost.addEventListener('mousedown', e => {
      e.preventDefault()
      e.stopPropagation()
      const s = this.sideSystem()
      if (!line || !s) return
      this.addSide(line.pos)
    })
  }
  addSide(pos) {
    const s = this.sideSystem()
    if (!s) {
      services.toast('אין בחיבור מערכת בתפקיד "כותרת צד"')
      return false
    }
    const view = docState.view
    view.focus()
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos), 1)))
    return createNote(view, s.id)
  }

  // חץ למעלה/למטה בגוף ליד גבול עמוד: הדפדפן לא יודע לדלג על הגבול (קופץ לקצה המסמך), ולכן מדלגים כאן
  vertical(view, e) {
    if (!this.active || view !== docState.view || e.altKey || e.ctrlKey || e.metaKey) return false
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false
    const down = e.key === 'ArrowDown'
    const sel = view.state.selection
    let cur
    try {
      cur = view.coordsAtPos(sel.head, down ? 1 : -1)
    } catch (err) {
      return false
    }
    if (this.goalX == null || this.goalHead !== sel.head) this.goalX = cur.left
    const lh = Math.max(4, cur.bottom - cur.top)
    const y = down ? cur.bottom + lh * 0.6 : cur.top - lh * 0.6
    const w = [...view.dom.querySelectorAll('.pw-w')]
      .map(x => x.getBoundingClientRect())
      .find(r => y >= r.top - 1 && y <= r.bottom + 1)
    if (!w) {
      this.goalX = null
      return false
    }
    const ty = down ? w.bottom + lh * 0.6 : w.top - lh * 0.6
    const hit = view.posAtCoords({ left: this.goalX, top: ty })
    let pos = hit ? hit.pos : down ? view.state.doc.content.size : 0
    const doc = view.state.doc
    pos = Math.max(0, Math.min(pos, doc.content.size))
    const $p = doc.resolve(pos)
    const next = $p.parent.inlineContent
      ? TextSelection.create(doc, e.shiftKey ? sel.anchor : pos, pos)
      : TextSelection.near($p, down ? 1 : -1)
    view.dispatch(view.state.tr.setSelection(next).scrollIntoView())
    this.goalHead = next.head
    return true
  }

  // מקשי חיצים בגוף לא פותחים ביאור (רק בוחרים את הציון); לחיצה או קיצור פותחים
  installArrowWatch() {
    this.arrowAt = 0
    document.addEventListener(
      'keydown',
      e => {
        if (e.key.startsWith('Arrow')) this.arrowAt = performance.now()
      },
      true
    )
  }
  fromArrow() {
    return performance.now() - this.arrowAt < 120
  }
}
