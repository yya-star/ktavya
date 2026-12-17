// התאמה למספר עמודים – מחפש מקדם גודל כתב (ומעט ריווח שורות) שבו החיבור נכנס ב־N עמודים
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { clone, el } from '../../util.js'
import { layoutDocument } from '../../layout/layout.js'
import { dialog } from '../dom.js'

export const FIT_MIN = 0.86,
  FIT_MAX = 1.12
const r1 = v => Math.round(v * 10) / 10,
  r2 = v => Math.round(v * 100) / 100

// מחיל מקדם על עותק של הגדרות החיבור (סגנונות פסקה + מדורי ההערות)
export function scaledMeta(meta, f) {
  const m = clone(meta),
    lf = 1 + (f - 1) * 0.5
  for (const s of Object.values(m.styles?.para || {})) {
    if (+s.size) s.size = r1(s.size * f)
    if (+s.lh) s.lh = r2(Math.max(1, s.lh * lf))
  }
  for (const s of m.layout?.sections || []) {
    if (+s.fontSize) s.fontSize = r1(s.fontSize * f)
    if (+s.lh) s.lh = r2(Math.max(1, s.lh * lf))
  }
  return m
}

export async function countPages(meta, doc = docState.view.state.doc) {
  const measure = el('div', { style: { position: 'absolute', left: '-99999px', top: 0, visibility: 'hidden' } }),
    out = el('div', {})
  const root = services.pv?.measureRoot?.parentNode || document.body
  root.append(measure)
  try {
    return (await layoutDocument(doc, meta, measure, out)).pages.length
  } finally {
    measure.remove()
  }
}

// החיפוש: המקדם הגדול ביותר בטווח שבו מספר העמודים ≤ target
export async function findFit(target, progress = () => {}) {
  const base = docState.meta,
    doc = docState.view.state.doc
  const cache = new Map()
  const count = async f => {
    const k = f.toFixed(3)
    if (!cache.has(k)) {
      cache.set(k, await countPages(scaledMeta(base, f), doc))
      progress(f, cache.get(k))
    }
    return cache.get(k)
  }
  const now = await count(1)
  if (now === target) return { f: 1, pages: now, now }
  let lo, hi
  if (now > target) {
    lo = FIT_MIN
    hi = 1
    if ((await count(lo)) > target) return { f: null, pages: cache.get(lo.toFixed(3)), now, why: 'small' }
  } else {
    lo = 1
    hi = FIT_MAX
    if ((await count(hi)) <= target) return { f: hi, pages: cache.get(hi.toFixed(3)), now, why: 'big' }
  }
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2
    if ((await count(mid)) <= target) lo = mid
    else hi = mid
  }
  return { f: lo, pages: await count(lo), now }
}

export function applyFit(f) {
  const m = scaledMeta(docState.meta, f)
  docState.meta.styles = m.styles
  docState.meta.layout.sections = m.layout.sections
  editorHooks.metaChanged()
}

export function fitPagesDialog() {
  if (!docState.meta) return
  if (docState.meta.leaflet) {
    services.toast('התאמה למספר עמודים זמינה בחיבור (לא בעלון)')
    return
  }
  const cur = services.pv?.state.result?.pages.length || 0
  const input = el('input', {
    type: 'number',
    min: 1,
    step: 1,
    value: Math.max(1, cur ? cur - 1 : 1),
    style: { width: '5em' }
  })
  const status = el('p', { role: 'status', class: 'fit-status' }, cur ? `כעת: ${cur} עמודים.` : '')
  let busy = false
  const d = dialog({
    title: 'התאמה למספר עמודים',
    size: 'small',
    body: el(
      'div',
      { class: 'fit' },
      el(
        'p',
        {},
        'כתביא תקטין או תגדיל מעט את הכתב ואת ריווח השורות בכל החיבור (עד 14% פחות או 12% יותר) כדי שייכנס במספר העמודים שתבחרו. אפשר לבטל עם Ctrl+Z.'
      ),
      el('label', {}, 'מספר עמודים רצוי: ', input),
      status
    ),
    buttons: [
      {
        label: 'חישוב והחלה',
        cls: 'pri',
        close: false,
        click: async close => {
          if (busy) return false
          const n = Math.round(+input.value)
          if (!(n >= 1)) {
            status.textContent = 'בחרו מספר עמודים'
            return false
          }
          busy = true
          status.textContent = 'מחשב…'
          try {
            const r = await findFit(n, (f, p) => {
              status.textContent = `מנסה גודל ${Math.round(f * 100)}% → ${p} עמודים…`
            })
            if (r.f == null) {
              status.textContent = `גם בהקטנה המרבית החיבור תופס ${r.pages} עמודים. כדאי לקצר, להקטין שוליים או לשנות תבנית.`
              return false
            }
            if (r.f === 1) {
              status.textContent = `החיבור כבר תופס ${r.pages} עמודים.`
              return false
            }
            applyFit(r.f)
            services.toast(
              `הכתב הותאם (${Math.round(r.f * 100)}%): ${r.now} → ${r.pages} עמודים` +
                (r.why === 'big' ? ' (ההגדלה המרבית)' : '')
            )
            close(true)
          } catch (e) {
            status.textContent = 'החישוב נכשל: ' + e.message
            return false
          } finally {
            busy = false
          }
        }
      },
      { label: 'ביטול' }
    ]
  })
  return d
}
