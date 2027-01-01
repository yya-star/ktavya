// תוספי עורך: מזהים יציבים, מספור, דיבור המתחיל, סל הערות יתומות
import { leadStop } from '../doc/leadto.js'
import { hangOf } from '../doc/hangindent.js'
import { Plugin, PluginKey } from 'prosemirror-state'
import { ReplaceStep } from 'prosemirror-transform'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { isHistoryTransaction } from 'prosemirror-history'
import { openingDrops } from '../doc/pagerules.js'
import { newId, formatNumber, headingNumber, PARA_NUM_FORMATS } from '../util.js'
import { itemAttrs, listLabels } from '../doc/listlabels.js'
import { docState } from '../ctx/doc.js'
import { headLook } from '../shared/ornaments/data/heads.js'
import { events } from '../ctx/events.js'
import { cssFont } from '../doc/schema.js'
import { startOf } from '../doc/notenumbers.js'
import { isShownOut } from './track/display.js'

// ---------- מזהים יציבים ----------
const ID_TYPES = new Set([
  'paragraph',
  'heading',
  'ordered_list',
  'bullet_list',
  'blockquote',
  'divider',
  'page_break',
  'section_break',
  'column_break',
  'index_block',
  'toc',
  'bib_block',
  'image',
  'title_page',
  'note'
])

export function fixIds(doc, tr) {
  const seen = new Set()
  let changed = false
  doc.descendants((node, pos) => {
    if (!ID_TYPES.has(node.type.name)) return true
    const id = node.attrs.id
    if (!id || seen.has(id)) {
      const nid = newId(node.type.name === 'note' ? 'n' : 'b')
      tr.setNodeMarkup(pos, null, { ...node.attrs, id: nid })
      seen.add(nid)
      changed = true
    } else seen.add(id)
    return true
  })
  return changed
}

export const idPlugin = new Plugin({
  key: new PluginKey('ids'),
  appendTransaction(trs, oldState, newState) {
    if (!trs.some(t => t.docChanged)) return null
    if (trs.every(t => !t.docChanged || simpleTextChange(t))) return null
    const tr = newState.tr
    if (fixIds(newState.doc, tr)) return tr.setMeta('addToHistory', true)
    return null
  }
})

// ---------- מספור ----------
export const numKey = new PluginKey('numbering')

// חישוב כל המספורים במסמך: ציוני הערות, כותרות, רשימות
export function computeNumbering(doc, meta) {
  const systems = new Map(meta.systems.map(s => [s.id, s]))
  const counters = {}
  // סוג שנספר יחד עם אחר: הסגנונות של הערות השוליים במסמך Word (word/wordmode/notesystems.js)
  const seriesOf = s => systems.get(s?.series) || s
  // המספר הבא במערכת; start – המספר הראשון, גם אחרי איפוס
  const count = s => (counters[s.id] = (counters[s.id] ?? startOf(s) - 1) + 1)
  const restart = when => {
    for (const s of meta.systems) if (when(seriesOf(s).reset || '')) delete counters[s.id]
  }
  const labels = new Map() // nid -> {mark, label, n, sys, parent}
  const heads = new Map() // bid -> prefix
  const order = [] // סדר ההערות במסמך
  const hc = [0, 0, 0, 0, 0]
  const hs = meta.styles.heading
  const hier = meta.styles.headingNumbering && meta.styles.headingNumbering.hier
  // סעיפים ממוספרים לפי סגנון הפסקה
  const paras = new Map(),
    pc = {}
  const paraStyles = Object.entries(meta.styles.para || {}).filter(
    ([, st]) => st && st.num && st.num !== 'none' && PARA_NUM_FORMATS[st.num]
  )
  const numbered = new Map(paraStyles)

  function walk(node, parentNote) {
    node.forEach(child => {
      if (child.type.name === 'heading') {
        const lv = child.attrs.level
        const fmt = hier ? 'hier' : (hs[lv] && hs[lv].num) || 'none'
        if (child.attrs.numbered !== false && fmt !== 'none') {
          hc[lv]++
          for (let i = lv + 1; i < hc.length; i++) hc[i] = 0
          const path = hc.slice(1, lv + 1).map(x => x || 1)
          const pre = headingNumber(hier ? { num: 'hier' } : hs[lv], hc[lv], path)
          if (child.attrs.id) heads.set(child.attrs.id, pre)
        } else {
          for (let i = lv + 1; i < hc.length; i++) hc[i] = 0
        }
        for (const [id, st] of numbered) if (lv <= (st.numReset || 4)) pc[id] = 0
        // איפוס מספור הערות לפי כותרת
        restart(r => r.startsWith('h') && lv <= +r.slice(1))
      }
      if (child.type.name === 'section_break') restart(r => r === 'section')
      if (isShownOut(child)) return // נמחק במעקב, בתצוגה בלי סימונים
      if (child.type.name === 'note') {
        const s = seriesOf(systems.get(child.attrs.sys)) || { id: child.attrs.sys, markFmt: 'num', labelFmt: 'num' }
        // הערה עם סימן משלה לא נספרת, כמו ב־Word
        const { mark } = child.attrs,
          n = mark ? counters[s.id] || 0 : count(s)
        labels.set(child.attrs.id, {
          n,
          sys: child.attrs.sys,
          parent: parentNote,
          mark: mark || formatNumber(s.markFmt, n, s.prefix, s.suffix),
          label: mark || formatNumber(s.labelFmt || s.markFmt, n, s.prefix, s.suffix)
        })
        order.push(child.attrs.id)
        walk(child, child.attrs.id)
        return
      }
      if (
        child.type.name === 'paragraph' &&
        !parentNote &&
        node.type.name === 'doc' &&
        numbered.size &&
        child.attrs.numbered !== false
      ) {
        const sid = child.attrs.style || meta.settings?.defaultStyle || 'body',
          st = numbered.get(sid)
        if (st && child.content.size) {
          pc[sid] = (pc[sid] || 0) + 1
          if (child.attrs.id) paras.set(child.attrs.id, PARA_NUM_FORMATS[st.num].f(pc[sid]))
        }
      }
      if (!child.isLeaf && !child.isTextblock) walk(child, parentNote)
      else if (child.isTextblock) walk(child, parentNote)
    })
  }
  walk(doc, null)
  return { labels, heads, order, paras, drops: openingDrops(doc, meta) }
}

// טווח המילים הפותחות של פסקה (בתוך התוכן)
export function leadRange(node, n, until) {
  if (!n && !until) return null
  let text = ''
  node.forEach(child => {
    text += child.isText ? child.text : child.type.name === 'hard_break' ? ' ' : '￼'
  })
  if (!text.trim()) return null
  let end = -1
  if (until) {
    end = leadStop(text, until)
  }
  if (end < 0 && n) {
    let i = 0,
      words = 0
    while (i < text.length && /\s/.test(text[i])) i++
    while (i < text.length && words < n) {
      while (i < text.length && !/\s/.test(text[i])) i++
      words++
      if (words < n) while (i < text.length && /\s/.test(text[i])) i++
    }
    end = i
  }
  if (end <= 0) return null
  // המרה ממיקום טקסט למיקום במסמך
  let tpos = 0,
    from = null,
    to = null
  node.forEach((child, off) => {
    if (to != null) return
    const len = child.isText ? child.text.length : 1
    if (from == null) from = off
    if (tpos + len >= end) {
      to = off + (child.isText ? end - tpos : child.nodeSize)
    }
    tpos += len
  })
  if (to == null) to = node.content.size
  return { from: 0, to }
}

export function styleOf(meta, node) {
  const st = meta.styles.para
  if (node.type.name === 'paragraph') return st[node.attrs.style || meta.settings.defaultStyle || 'body'] || st.body
  return null
}

// דיבור המתחיל של פסקה: מספר מילים ו/או עד נקודה. פסקה שקבעה מספר מילים (גם 0) גוברת על הסגנון כולו
export function leadOf(meta, node) {
  const st = styleOf(meta, node) || {}
  const own = node.attrs.lead != null
  return { n: own ? node.attrs.lead : st.lead || 0, until: node.attrs.leadEnd ?? (own ? null : st.leadEnd || null) }
}

// עיצוב הדיבור המתחיל: סגנון התו "מילה פותחת", ומה שסגנון הפסקה קבע לעצמו (leadFmt: bold, font, scale) גובר
export function leadLook(meta, node) {
  const base = meta.styles.chars?.lead || { bold: true }
  const own = styleOf(meta, node)?.leadFmt || {}
  return { bold: own.bold ?? !!base.bold, font: own.font || base.font || '', scale: own.scale || base.scale || 1 }
}
// רק מה שהסגנון קבע לעצמו – מעל סגנון התו הכללי (.lead ב־doc/docstyles.js)
export function leadCss(meta, node) {
  const own = styleOf(meta, node)?.leadFmt
  if (!own) return ''
  const r = []
  if (own.bold != null) r.push('font-weight:' + (own.bold ? 700 : 400))
  if (own.font) r.push(`font-family:${cssFont(own.font)}, "Noto Serif Hebrew", serif`)
  if (own.scale && own.scale !== 1) r.push(`font-size:${own.scale}em`)
  return r.join(';')
}

function blockDecos(node, pos, meta, decos) {
  const indent2 = node.attrs.indent2 ?? styleOf(meta, node)?.indent2
  if (hangOf(indent2)) {
    // ליד אות פתיחה השורות כבר נכנסות פנימה
    if (!node.attrs.dropcap)
      decos.push(
        Decoration.node(pos, pos + node.nodeSize, { class: 'hang-indent', 'data-hang': indent2 }, { lead: true })
      )
  } else if (indent2) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'smart-indent' }, { lead: true }))
  const { n, until } = leadOf(meta, node)
  const r = leadRange(node, n, until)
  if (r && r.to > r.from) {
    const css = leadCss(meta, node)
    decos.push(
      Decoration.inline(pos + 1 + r.from, pos + 1 + r.to, css ? { class: 'lead', style: css } : { class: 'lead' }, {
        lead: true
      })
    )
  }
  if (node.attrs.dropcap) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'dropcap' }, { lead: true }))
}

// שינוי טקסט פשוט (הקלדה/מחיקה בתוך פסקה) – אינו משנה מספור
export function simpleTextChange(tr) {
  if (!tr.steps.length) return false
  for (let i = 0; i < tr.steps.length; i++) {
    const st = tr.steps[i]
    if (!(st instanceof ReplaceStep)) return false
    if (st.slice.openStart || st.slice.openEnd) return false
    let onlyText = true
    st.slice.content.forEach(n => {
      if (!n.isText) onlyText = false
    })
    if (!onlyText) return false
    if (st.to > st.from) {
      const d = tr.docs[i]
      const $a = d.resolve(st.from),
        $b = d.resolve(st.to)
      if (!$a.sameParent($b)) return false
      let bad = false
      d.nodesBetween(st.from, st.to, (n, p) => {
        if (p >= st.from && !n.isText) bad = true
        return !bad
      })
      if (bad) return false
    }
  }
  return true
}

function buildDecos(doc, meta, num) {
  const decos = []
  for (const item of listLabels(doc)) decos.push(Decoration.node(item.pos, item.pos + item.size, itemAttrs(item)))
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const pre = num.heads.get(node.attrs.id),
        drop = num.drops.get(node.attrs.id)
      // עיטור מצויר שבא מהסגנון נראה גם בכתיבה (הצורות הישנות – רק בעימוד, כמו תמיד)
      const deco = !node.attrs.deco && meta.styles.heading[node.attrs.level]?.deco
      if (headLook(deco)) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'deco-' + deco }))
      if (drop) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'opens-low', style: `--drop:${drop}mm` }))
      if (pre) {
        decos.push(
          Decoration.widget(
            pos + 1,
            () => {
              const s = document.createElement('span')
              s.className = 'hnum'
              s.textContent = pre
              s.contentEditable = 'false'
              return s
            },
            { side: -1, key: 'h' + pre, ignoreSelection: true }
          )
        )
      }
      return false
    }
    if (node.type.name === 'paragraph') {
      const sn = num.paras && num.paras.get(node.attrs.id)
      if (sn)
        decos.push(
          Decoration.widget(
            pos + 1,
            () => {
              const s = document.createElement('span')
              s.className = 'hnum snum'
              s.textContent = sn
              s.contentEditable = 'false'
              return s
            },
            { side: -1, key: 's' + sn, ignoreSelection: true }
          )
        )
      blockDecos(node, pos, meta, decos)
      return false
    }
    if (node.type.name === 'note') return false
    return true
  })
  return DecorationSet.create(doc, decos)
}

export const numberingPlugin = new Plugin({
  key: numKey,
  state: {
    init(_, state) {
      if (!docState.meta) return { num: { labels: new Map(), heads: new Map(), order: [] }, decos: DecorationSet.empty }
      const num = computeNumbering(state.doc, docState.meta)
      docState.labels = num.labels
      docState.labelsHeads = num.heads
      return { num, decos: buildDecos(state.doc, docState.meta, num) }
    },
    apply(tr, value, old, state) {
      if (!tr.docChanged && !tr.getMeta('metaChanged')) return value
      if (!docState.meta) return value
      if (!tr.getMeta('metaChanged') && simpleTextChange(tr)) {
        // מיפוי הקישוטים ועדכון הדיבור המתחיל רק בפסקאות שהשתנו
        let decos = value.decos.map(tr.mapping, state.doc)
        const touched = new Map()
        tr.steps.forEach((stp, i) => {
          let from = stp.from,
            to = stp.from + stp.slice.size
          for (let j = i + 1; j < tr.steps.length; j++) {
            from = tr.steps[j].getMap().map(from, -1)
            to = tr.steps[j].getMap().map(to, 1)
          }
          const $f = state.doc.resolve(Math.min(from, state.doc.content.size))
          for (let d = $f.depth; d > 0; d--) {
            const nd = $f.node(d)
            if (nd.type.name === 'paragraph') {
              touched.set($f.before(d), nd)
              break
            }
            if (nd.type.name === 'note' || nd.type.name === 'heading') break
          }
        })
        for (const [pos, node] of touched) {
          // find מחזיר גם קישוטים שרק נוגעים בגבול – כמו ההזחה של הפסקה הקודמת, שנמחקה בזמן הקלדה בפסקה שאחריה. רק של הפסקה הזו
          const old = decos
            .find(pos, pos + node.nodeSize, spec => spec.lead)
            .filter(d => d.from >= pos && d.to <= pos + node.nodeSize)
          if (old.length) decos = decos.remove(old)
          const add = []
          blockDecos(node, pos, docState.meta, add)
          if (add.length) decos = decos.add(state.doc, add)
        }
        return { num: value.num, decos }
      }
      const num = computeNumbering(state.doc, docState.meta)
      docState.labels = num.labels
      docState.labelsHeads = num.heads
      return { num, decos: buildDecos(state.doc, docState.meta, num) }
    }
  },
  props: {
    decorations(state) {
      return this.getState(state).decos
    }
  },
  view() {
    let last = null
    return {
      update(view) {
        const st = numKey.getState(view.state)
        if (st && st.num !== last) {
          last = st.num
          refreshNoteLabels()
        }
      }
    }
  }
})

export function refreshNoteLabels(root = document) {
  root.querySelectorAll('.nref').forEach(el => {
    const l = docState.labels.get(el.dataset.nid)
    const lab = el.querySelector(':scope > .nl')
    if (!lab) return
    const txt = l ? l.mark : ''
    const want = txt || '◦'
    if (lab.textContent !== want) lab.textContent = want
    if (lab.classList.contains('nomark') !== !txt) lab.classList.toggle('nomark', !txt)
  })
}

// ---------- סל הערות יתומות ----------
export const orphanKey = new PluginKey('orphans')

export const orphanPlugin = new Plugin({
  key: orphanKey,
  state: {
    init(config) {
      return { bin: (config && config.orphans) || [] }
    },
    apply(tr, value, oldState, newState) {
      const m = tr.getMeta(orphanKey)
      if (m && m.set) return { bin: m.set }
      if (!tr.docChanged) return value
      let bin = value.bin
      // הערות שחזרו (למשל ע״י ביטול) יוצאות מהסל
      if (bin.length) {
        const ids = new Set(bin.map(b => b.id))
        const present = new Set()
        newState.doc.descendants(n => {
          if (n.type.name === 'note' && ids.has(n.attrs.id)) present.add(n.attrs.id)
          return true
        })
        if (present.size) bin = bin.filter(b => !present.has(b.id))
      }
      if (tr.getMeta('explicitDelete') || isHistoryTransaction(tr) || tr.getMeta('uiEvent') === 'cut')
        return bin === value.bin ? value : { bin }
      // איסוף הערות שנמחקו בעקיפין
      const removed = []
      tr.steps.forEach((step, i) => {
        const d = tr.docs[i]
        step.getMap().forEach((from, to) => {
          if (to <= from) return
          d.nodesBetween(from, to, (node, pos) => {
            if (node.type.name === 'note') {
              if (pos >= from && pos + node.nodeSize <= to) {
                removed.push(node)
                return false
              }
              return true
            }
            return true
          })
        })
      })
      if (!removed.length) return bin === value.bin ? value : { bin }
      const still = new Set()
      newState.doc.descendants(n => {
        if (n.type.name === 'note') still.add(n.attrs.id)
        return true
      })
      const lost = removed.filter(n => !still.has(n.attrs.id) && n.content.size > 0)
      if (!lost.length) return bin === value.bin ? value : { bin }
      const now = new Date().toISOString()
      const add = lost.map(n => ({
        id: n.attrs.id,
        sys: n.attrs.sys,
        json: n.toJSON(),
        text: n.textContent.slice(0, 200),
        time: now
      }))
      const unique = [...new Map(add.map(x => [x.id, x])).values()]
      setTimeout(() => events.emit('orphans', unique), 0)
      return { bin: [...bin.filter(b => !add.some(a => a.id === b.id)), ...unique] }
    }
  }
})
