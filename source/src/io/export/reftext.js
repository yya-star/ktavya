// @ts-check
// תוכן עניינים, מפתח, הפניות, כיתובים ורשימת מקורות בקובץ בלי עמודים (HTML, טקסט ו־Markdown). במקום מספר עמוד:
// ב־HTML קישור למקום עצמו, ובטקסט – הסימן או הכותרת שהערך נמצא בהם.
import { isField } from '../../doc/fieldids.js'
import { collectIndex, uniq } from '../../doc/indexdata.js'
import { entriesFor, tocEntries } from '../../doc/tocentries.js'
import { listTargets } from '../../doc/targets.js'
import { fieldText } from '../../doc/plaintext.js'

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {any} num computeNumbering */
export function textRefs(doc, meta, num) {
  /** @type {Map<string, any> | null} */
  let targets = null
  const target = id => (targets ||= new Map(listTargets(doc, meta).map(t => [t.id, t]))).get(id)
  /** @type {any[] | null} */
  let index = null
  const terms = () => (index ||= collectIndex(doc, meta))
  const entries = tocEntries(doc, meta, num)

  /** מה שכתוב במקום רכיב שהתוכנה ממלאת; null – רכיב אחר @param {any} n @returns {string | null} */
  function inline(n) {
    if (n.type.name !== 'xref' || n.attrs.show !== 'page') return fieldText(n)
    const t = target(n.attrs.to)
    return [t ? t.num || t.text : '?', n.attrs.cache].filter(Boolean).join(' ')
  }
  /** השורות של בלוק, והעומק של כל אחת; null – בלוק אחר @param {any} n @returns {{ title: string, rows: { text: string, depth: number }[] } | null} */
  function block(n) {
    const a = n.attrs
    if (n.type.name === 'bib_block') return { title: a.title, rows: a.cache.map(text => ({ text, depth: 0 })) }
    if (n.type.name === 'toc')
      return {
        title: a.title,
        rows: entriesFor(a, entries).map(e => ({ text: e.text, depth: e.level - 1 }))
      }
    if (n.type.name !== 'index_block') return null
    const line = (name, { see, refs }) => {
      const places = uniq(refs.map(r => r.seif).filter(Boolean)).join(', ')
      return see ? `${name}, ראה ${see}` : places ? `${name}: ${places}` : name
    }
    return {
      title: a.title,
      rows: terms().flatMap(t => [
        { text: line(t.term, t), depth: 0 },
        ...t.subs.map(s => ({ text: line(s.sub, s), depth: 1 }))
      ])
    }
  }
  return { inline, block, target, terms, entries }
}

const anchor = id => 'b-' + id
/** הופך את השורות, ההפניות והקישורים שבדף לקישורים למקום עצמו @param {HTMLElement} body
 * @param {ReturnType<typeof textRefs>} refs */
export function linkRefs(body, refs) {
  // סימוני המפתח נחוצים רק לבניית המפתח
  for (const el of body.querySelectorAll('.ixe')) el.remove()
  const used = new Set()
  const link = (id, text) => {
    used.add(id)
    return Object.assign(document.createElement('a'), { href: '#' + anchor(id), textContent: text })
  }
  for (const row of /** @type {NodeListOf<HTMLElement>} */ (body.querySelectorAll('.toc-row'))) {
    const label = row.querySelector('.toc-t')
    row.replaceChildren(link(row.dataset.target, label?.textContent || ''))
  }
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (body.querySelectorAll('.ix-pages[data-bids]'))) {
    const term = el.previousElementSibling?.textContent || '',
      found = refs
        .terms()
        .flatMap(t => [{ name: t.term, refs: t.refs }, ...t.subs.map(s => ({ name: s.sub, refs: s.refs }))]),
      bids = (el.dataset.bids || '').split(' ').filter(Boolean),
      seif = new Map((found.find(t => t.name === term)?.refs || []).map(r => [r.bid, r.seif]))
    el.replaceChildren()
    uniq(bids).forEach((bid, i) => el.append(', ', link(bid, seif.get(bid) || String(i + 1))))
  }
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (body.querySelectorAll('.xref[data-to]'))) {
    const id = el.dataset.to || '',
      t = refs.target(id),
      page = el.dataset.show === 'page',
      text = page ? [t ? t.num || t.text : '?', el.dataset.post].filter(Boolean).join(' ') : el.textContent || ''
    el.removeAttribute('title')
    if (isField(id)) el.remove()
    else if (!t || el.dataset.nolink) el.textContent = text
    else el.replaceChildren(link(id, text))
  }
  for (const a of /** @type {NodeListOf<HTMLAnchorElement>} */ (body.querySelectorAll('a.ky-link'))) {
    const { to, href } = a.dataset
    if (to) used.add(to)
    if (to || href) a.href = to ? '#' + anchor(to) : href || ''
    if (to) a.removeAttribute('title')
  }
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (body.querySelectorAll('[data-bid]')))
    if (used.has(el.dataset.bid) && !el.id) el.id = anchor(el.dataset.bid)
  // ביאור: העוגן הוא הציון שלו (r-…)
  for (const a of /** @type {NodeListOf<HTMLAnchorElement>} */ (body.querySelectorAll('a[href^="#b-"]'))) {
    const note = 'r-' + a.hash.slice(3)
    if (!body.querySelector(`[id="${a.hash.slice(1)}"]`) && body.querySelector(`[id="${note}"]`)) a.href = '#' + note
  }
}
/** הכללים של הבלוקים האלה בקובץ HTML, שאין בו את העיצוב של התוכנה */
export const REFS_CSS = `
.ky-doc .toc{border:1px solid #ddd;padding:8px 14px;margin:.6em 0}.ky-doc :is(.toc-title,.ix-title,.bib-title){text-align:center;font-weight:700;font-size:1.2em;margin-bottom:.4em}
.ky-doc .toc-l2{padding-inline-start:1.2em}.ky-doc .toc-l3{padding-inline-start:2.4em}.ky-doc .toc-l4{padding-inline-start:3.6em}
.ky-doc :is(.toc-row,.xref,.ix-pages) a{color:inherit;text-decoration:none}.ky-doc :is(.toc-row,.xref,.ix-pages) a:hover{text-decoration:underline}
.ky-doc .ix-name{font-weight:700}.ky-doc .ix-sub{padding-inline-start:1.2em}.ky-doc .ix-letter{font-weight:700;font-size:1.15em;margin-top:.5em}.ky-doc :is(.ix-term,.ix-sub,.ix-group){break-inside:avoid}
.ky-doc .bib-row{padding-inline-start:1.5em;text-indent:-1.5em;margin-bottom:.25em}.ky-doc figure.img.cap-above figcaption{margin:0 0 .3em}`
