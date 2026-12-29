// בניית העמודים, מספרי עמוד וכותרות עליונות
import { MM, gematria } from '../../util.js'
import { shownCSS } from '../pagecss.js'
import { ruleStyle, toraniRuleStyle, sideConf, sideIsLeft, styleSide } from '../../doc/notelook.js'
import { geometry, sectionSide } from './measure.js'
import { windowClone } from './lines.js'
import { NUM_H } from '../../doc/hfedges.js'
import { hfFontStyle } from '../../doc/headers.js'

// ---------- בניית עמודים ----------
export function buildPages(meta, M, pages, container, opts = {}) {
  const L = meta.layout,
    P = L.page
  container.innerHTML = ''
  const style = document.createElement('style')
  style.textContent = shownCSS(meta)
  container.append(style)
  // מספרי עמודים לתוכן העניינים
  const headPage = new Map()
  for (const h of M.heads) {
    const i = pages.findIndex(p => h.top >= p.y0 - 0.5 && h.top < p.y1 - 0.5)
    if (i >= 0) headPage.set(h.id, i)
  }
  M.body.querySelectorAll('.tocp').forEach(t => {
    const i = headPage.get(t.dataset.target)
    t.textContent = i != null ? pageLabel(meta, i) : ''
  })
  const out = []
  pages.forEach((pg, i) => {
    const geom = geometry(meta, i)
    const page = document.createElement('div')
    page.className = 'page ' + (geom.odd ? 'odd' : 'even')
    page.dataset.page = i
    page.style.width = geom.pw + 'px'
    page.style.height = geom.ph + 'px'
    // צדדים
    const sidesHere = M.streams.filter(s => s.isSide)
    let rightOff = geom.mR,
      leftOff = geom.mL
    const sideLayout = []
    for (const s of sidesHere) {
      const side = sectionSide(s.sec, geom)
      if (side === 'right') {
        sideLayout.push({ s, right: rightOff })
        rightOff += M.sideW + M.sideGap
      } else {
        sideLayout.push({ s, left: leftOff })
        leftOff += M.sideW + M.sideGap
      }
    }
    const bodyH = pg.y1 - pg.y0
    let areaH = bodyH
    for (const { s } of sideLayout) {
      const [a, b] = pg.secs.get(s) || [0, 0]
      if (b > a) areaH = Math.max(areaH, (s.sec.showTitle ? s.lh * 1.15 : 0) + (b - a) * s.lh)
    }
    // גוף
    if (bodyH > 0) {
      const win = windowClone(M.body, pg.y0, pg.y1, M.bodyW)
      win.style.top = geom.top + 'px'
      win.style.right = rightOff + 'px'
      win.classList.add('bodywin')
      page.append(win)
    }
    // פירושי צד
    for (const place of sideLayout) {
      const s = place.s
      const [a, b] = pg.secs.get(s) || [0, 0]
      if (b <= a) continue
      let y = geom.top
      if (s.sec.showTitle) {
        const title = document.createElement('div')
        title.className = 'sec-title'
        title.textContent = s.sec.title + (s.sec.contMark && !startsNote(s, a) ? ' (המשך)' : '')
        title.style.cssText = `position:absolute;top:${y}px;width:${s.w}px;${place.right != null ? 'right:' + place.right : 'left:' + place.left}px;height:${s.lh * 1.15}px;font-size:${s.sec.fontSize}pt`
        page.append(title)
        y += s.lh * 1.15
      }
      const win = windowClone(s.el, a * s.lh, b * s.lh, s.w, s)
      win.style.top = y + 'px'
      if (place.right != null) win.style.right = place.right + 'px'
      else win.style.left = place.left + 'px'
      page.append(win)
    }
    // מדורים בתחתית
    const bottomStreams = M.streams.filter(s => !s.isSide && !s.margin)
    let y = geom.top + areaH
    const anyBottom = bottomStreams.some(s => {
      const range = pg.secs.get(s)
      return range && range[1] > range[0]
    })
    if (anyBottom) {
      y += (L.notesGap || 3) * MM
      const rule = document.createElement('div')
      rule.className = 'notes-rule'
      const ruleKind = meta.systems.some(
        s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel
      )
        ? 'none'
        : toraniRuleStyle(meta)
      rule.dataset.k = ruleKind
      const ruleW = ['full', 'thickthin', 'orn', 'stars', 'dots'].includes(ruleKind)
        ? geom.cw
        : geom.cw * (L.ruleWidth || 0.33)
      rule.style.cssText = `top:${y - ((L.notesGap || 3) * MM) / 2}px;right:${geom.mR + (ruleKind === 'short' ? 0 : (geom.cw - ruleW) / 2)}px;width:${ruleW}px`
      page.append(rule)
      // קבוצות
      const groups = []
      for (const s of bottomStreams) {
        if (s.sec.sideBySide && groups.length) groups[groups.length - 1].push(s)
        else groups.push([s])
      }
      let firstGroup = true
      for (const grp of groups) {
        let groupH = 0,
          x = geom.mR
        for (const s of grp) {
          const [a, b] = pg.secs.get(s) || [0, 0]
          const width = geom.cw * (s.sec.widthFrac || 1)
          if (b > a) {
            if (!firstGroup && s === grp[0]) y += 2 * MM
            let colTop = y
            if (s.sec.showTitle) {
              const title = document.createElement('div')
              title.className = 'sec-title'
              title.textContent = s.sec.title + (s.sec.contMark && !startsNote(s, a) ? ' (המשך)' : '')
              title.style.cssText = `position:absolute;top:${colTop}px;right:${x}px;width:${width}px;height:${s.lh * 1.15}px;font-size:${s.sec.fontSize}pt`
              page.append(title)
              colTop += s.lh * 1.15
            }
            const lineCount = b - a
            const per = Math.ceil(lineCount / s.cols)
            for (let col = 0; col < s.cols; col++) {
              const colFrom = a + col * per,
                colTo = Math.min(b, colFrom + per)
              if (colTo <= colFrom) continue
              const win = windowClone(s.el, colFrom * s.lh, colTo * s.lh, s.w, s)
              win.style.top = colTop + 'px'
              win.style.right = x + col * (s.w + s.gap) + 'px'
              page.append(win)
              if (col > 0 && s.sec.colRule !== false) {
                const colRule = document.createElement('div')
                colRule.className = 'col-rule'
                colRule.style.cssText = `top:${colTop}px;height:${per * s.lh}px;right:${x + col * (s.w + s.gap) - s.gap / 2}px`
                page.append(colRule)
              }
            }
            groupH = Math.max(groupH, colTop - y + per * s.lh)
            firstGroup = false
          }
          x += width + (grp.length > 1 ? 4 * MM : 0)
        }
        y += groupH
      }
      if (y > geom.top + geom.ch + 2) M.issues.push({ kind: 'overflow', page: i, msg: 'חריגה בגובה המדורים' })
    }
    // כותרות צד
    for (const s of M.streams.filter(s => s.margin)) {
      const sys = meta.systems.find(x => (s.sec.systems || []).includes(x.id)) || {}
      const look = sideConf(meta, { parity: (i + 1) % 2 === 1 ? 'odd' : 'even', sys })
      const leftSide = sideIsLeft(look.side, geom.spineRight)
      let lastBottom = 0
      for (const mk of M.markers) {
        if (mk.y < pg.y0 || mk.y >= pg.y1) continue
        const ids = (M.descendants.get(mk.id) || [mk.id]).filter(
          id => M.noteInfo.get(id) && M.noteInfo.get(id).st === s
        )
        for (const id of ids) {
          const src = s.el.querySelector(`.sn[data-nid="${id}"]`)
          if (!src) continue
          const note = src.cloneNode(true)
          note.classList.add('margin-note', 'ky-doc', 'pv')
          let top = geom.top + (mk.y - pg.y0) - s.lh / 2
          top = Math.max(top, lastBottom + 2)
          // הרוחב – השוליים שבצד של הכותרת
          const noteW = Math.max(40, (leftSide ? geom.mL : geom.mR) - 4 * MM)
          note.style.cssText = `position:absolute;top:${top}px;width:${noteW}px;${leftSide ? 'left:' + 3 * MM : 'right:' + 3 * MM}px;font-size:${s.sec.fontSize}pt;line-height:${s.lh}px;font-family:"${s.sec.font}","Noto Serif Hebrew",serif`
          note.dataset.side = leftSide ? 'l' : 'r'
          const own = src.closest('[data-look]')?.dataset.look || src.dataset.look
          let ownLook = null
          try {
            ownLook = own ? JSON.parse(own) : null
          } catch (e) {}
          styleSide(note, ownLook ? { ...look, ...ownLook } : look, sys.color || '#555')
          page.append(note)
          const noteH = measureHeight(note, s)
          lastBottom = top + noteH
          if (lastBottom > geom.ph - 4 * MM) M.issues.push({ kind: 'margin', page: i, msg: 'כותרת צד חורגת מהעמוד' })
        }
      }
    }
    // כותרת רצה ומספר עמוד
    if (P.header) {
      const txt = headerText(meta, M, pg)
      if (txt) {
        const head = document.createElement('div')
        head.className = 'phead' + (P.headerRule ? ' rule' : '')
        head.style.cssText = `top:${P.headerEdge != null ? P.headerEdge * MM : Math.max(4 * MM, geom.top - 11 * MM)}px;right:${geom.mR}px;width:${geom.cw}px`
        Object.assign(head.style, hfFontStyle(P))
        const headText = document.createElement('span')
        headText.textContent = txt
        head.append(headText)
        if (P.pageNum && P.pageNum.startsWith('top')) {
          const num = document.createElement('span')
          num.className = 'phnum'
          num.textContent = pageNumText(meta, i)
          head.append(num)
        }
        page.append(head)
      }
    }
    if (P.pageNum && P.pageNum.startsWith('bottom')) {
      const num = document.createElement('div')
      num.className = 'pnum'
      num.textContent = pageNumText(meta, i)
      const outer = P.pageNum === 'bottom-outer'
      num.style.cssText =
        `top:${P.footerEdge != null ? geom.ph - (P.footerEdge + NUM_H) * MM : geom.ph - geom.bottom + 5 * MM}px;` +
        (outer
          ? geom.spineRight
            ? `left:${geom.mL}px`
            : `right:${geom.mR}px`
          : `right:0;width:100%;text-align:center`)
      Object.assign(num.style, hfFontStyle(P))
      page.append(num)
    }
    container.append(page)
    out.push(page)
  })
  return out
}

function measureHeight(el, s) {
  return Math.max(s.lh, el.offsetHeight || s.lh)
}

function startsNote(s, line) {
  if (line === 0) return true
  return !!(s.lineStarts && s.lineStarts.has(line))
}

// קישוט למספר העמוד (רק במספר שבעמוד עצמו, לא בתוכן העניינים)
export const PAGE_NUM_ORN = {
  '': ['', ''],
  dash: ['– ', ' –'],
  dots: ['• ', ' •'],
  diamond: ['◆ ', ' ◆'],
  leaf: ['❦ ', ' ❧'],
  star: ['✶ ', ' ✶'],
  paren: ['(', ')'],
  bracket: ['[', ']'],
  tilde: ['~ ', ' ~']
}
export function pageNumText(meta, i) {
  const [a, b] = PAGE_NUM_ORN[meta.layout.page.pageNumOrn || ''] || PAGE_NUM_ORN['']
  return a + pageLabel(meta, i) + b
}

export function pageLabel(meta, i) {
  const P = meta.layout.page,
    n = i + (P.firstPage || 1)
  // דף ועמוד, כמו בגמרא: ב. ב: ג.
  if (P.pageNumFmt === 'daf') return gematria((P.firstDaf || 2) + ((n - 1) >> 1)) + (n % 2 ? '.' : ':')
  return meta.layout.page.pageNumFmt === 'num' ? String(n) : gematria(n)
}

function headerText(meta, M, pg) {
  const P = meta.layout.page
  if (P.headerText && P.headerText !== 'auto' && P.headerText !== 'title') return P.headerText
  if (P.headerText === 'title') return meta.title || ''
  let h = null,
    first = null
  for (const x of M.heads) {
    if (x.level > 2) continue
    if (x.top <= pg.y0 + 1) h = x
    else if (x.top < pg.y1 && !first) first = x
  }
  const pick = h || first
  return pick ? pick.text : meta.title || ''
}
