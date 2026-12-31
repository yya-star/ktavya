// עיצוב אישי של הסרגל – לשוניות, קבוצות, תפריטים נפתחים, שם וסמל לכל כפתור.
// ההתאמות נשמרות בנפרד מהסרגל המקורי (userPrefs.prefs.ribbonCustom), והסרגל שמוצג מחושב מהשניים יחד.
// פקודה חדשה שתתווסף בגרסה עתידית לקבוצה ששונתה – נכנסת לסוף הקבוצה (לפי base: מה שהיה בקבוצה בזמן ההתאמה).
// מבנה prefs.ribbonCustom:
//   tabOrder: [tabId]                       סדר הלשוניות
//   tabs:    { tabId: { name, hidden } }     שם ומצב של לשונית (קיימת או חדשה)
//   newTabs: [tabId]                         לשוניות שהמשתמש הוסיף ('u_…')
//   groups:  { gid: { name, tab, items, base } }   items/base: אסימונים – 'cmd:mode', '|', '@special', 'm:<menuId>'
//   newGroups: [gid]                         קבוצות שהמשתמש הוסיף
//   menus:   { mid: { name, icon, big, items, base } }   תפריט נפתח (items: מזהי פקודות ו־'-')
//   labels:  { cmdId: { name, icon } }       שם וסמל אישיים לכפתור
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { svg, fluentIcon } from '../../icons.js'
import { commands } from '../../../commands/registry.js'
import { RIBBON } from './tabs.js'
import { ribbonSource } from './places.js'
import { arrangedTabs } from './arrangement.js'
import { pluginRibbonTab } from '../../../plugins/commands.js'

export const custom = () => {
  const p = userPrefs.prefs
  if (!p.ribbonCustom || typeof p.ribbonCustom !== 'object') p.ribbonCustom = {}
  const c = p.ribbonCustom
  for (const k of ['tabs', 'groups', 'menus', 'labels']) if (!c[k] || typeof c[k] !== 'object') c[k] = {}
  for (const k of ['newTabs', 'newGroups']) if (!Array.isArray(c[k])) c[k] = []
  return c
}
export const newId = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

// מזהה קבוע לתפריט נפתח מקורי: הקבוצה + שם התפריט
export const menuIdOf = (g, it) => it.mid || g.id + '/' + it.menu

const base = () => ribbonSource(userPrefs.prefs)

// כל התפריטים המקוריים: mid → { name, icon, big, items, group }
let defMenus = null,
  menusOf = null
export function defaultMenus() {
  if (defMenus && menusOf === base()) return defMenus
  menusOf = base()
  defMenus = new Map()
  for (const t of menusOf)
    for (const g of t.groups)
      for (const it of /** @type {any[]} */ (g.items))
        if (typeof it === 'object')
          defMenus.set(menuIdOf(g, it), {
            name: it.menu,
            icon: it.icon,
            big: it.big,
            named: it.named,
            notes: !!it.notes, // הסבר מתחת לכל פריט
            short: it.short, // בלי השם ברצועה: הסמל לבדו מוכר
            items: it.items,
            group: g.id
          })
  return defMenus
}
// הקבוצות המקוריות: gid → { group, tab }
let defGroups = null,
  groupsOf = null
export function defaultGroups() {
  if (defGroups && groupsOf === base()) return defGroups
  groupsOf = base()
  defGroups = new Map()
  for (const t of groupsOf) for (const g of t.groups) defGroups.set(g.id, { group: g, tab: t.id })
  return defGroups
}

export const tokenOf = (g, it) => (typeof it === 'object' ? 'm:' + menuIdOf(g, it) : it)
export const keyOf = tok => (tok === '|' ? '|' : tok.startsWith('m:') || tok.startsWith('@') ? tok : tok.split(':')[0])
export const defaultTokens = g => g.items.map(it => tokenOf(g, it))

// האסימונים של קבוצה: המותאמים, ובסופם פריטים מקוריים חדשים שלא היו בזמן ההתאמה ולא הועברו למקום אחר
function matchesSnapshot(group) {
  return (
    Array.isArray(group.items) &&
    Array.isArray(group.base) &&
    group.items.length === group.base.length &&
    group.items.every((token, i) => token === group.base[i])
  )
}
export const groupTokens = gid => allTokens(gid).filter(tok => !tok.startsWith('m:') || menuKnown(tok.slice(2)))
/** תפריט שהיה בסרגל בגרסה קודמת, ונשאר רק בקבוצה שהותאמה אז, לא מוצג ריק */
const menuKnown = mid => defaultMenus().has(mid) || !!custom().menus[mid]?.items
function allTokens(gid) {
  const c = custom(),
    cg = c.groups[gid],
    dg = defaultGroups().get(gid)
  const def = dg ? defaultTokens(dg.group) : []
  if (!cg?.items) return def
  // Older profiles snapshot a whole group even when only its label was
  // changed. Rebase those snapshots without mutating saved preferences.
  if (dg && matchesSnapshot(cg)) return def
  const base = new Set((cg.base || def).map(keyOf)),
    used = usedKeys()
  return [...cg.items, ...def.filter(t => t !== '|' && !base.has(keyOf(t)) && !used.has(keyOf(t)))]
}
export function menuItems(mid) {
  const c = custom(),
    cm = c.menus[mid],
    dm = defaultMenus().get(mid)
  const def = dm ? dm.items : []
  if (!cm?.items) return def
  const base = new Set(cm.base || def),
    used = usedKeys()
  return [...cm.items, ...def.filter(id => id !== '-' && !base.has(id) && !used.has(id))]
}
// כל מה שכבר מופיע בקבוצות ותפריטים מותאמים (כדי שפריט שהועבר לא יחזור למקומו המקורי)
function usedKeys() {
  const c = custom(),
    s = new Set()
  for (const g of Object.values(c.groups)) for (const t of g.items || []) s.add(keyOf(t))
  for (const m of Object.values(c.menus)) for (const id of m.items || []) s.add(id)
  return s
}

export function menuObject(mid) {
  const c = custom(),
    cm = c.menus[mid] || {},
    dm = defaultMenus().get(mid) || {}
  return {
    menu: cm.name || dm.name || 'תפריט',
    icon: cm.icon ?? dm.icon ?? '',
    big: cm.big ?? dm.big ?? true,
    named: !!dm.named,
    ...(dm.notes ? { notes: true } : {}),
    ...(dm.short ? { short: true } : {}),
    items: menuItems(mid),
    mid
  }
}

// הלשוניות כפי שהן מוצגות (כולל מוסתרות – hidden מסומן)
export function effectiveTabs() {
  const c = custom(),
    dg = defaultGroups(),
    source = base()
  const known = source.map(t => t.id)
  const ids = [...(c.tabOrder || []).filter(id => known.includes(id) || c.newTabs.includes(id))]
  for (const id of [...known, ...c.newTabs]) if (!ids.includes(id)) ids.push(id)
  const tabs = ids.map(id => {
    const t = source.find(x => x.id === id) || { id, name: 'לשונית חדשה', groups: [], user: true }
    const ct = c.tabs[id] || {}
    const gids = []
    for (const g of t.groups) if (!c.groups[g.id]?.tab || c.groups[g.id].tab === id) gids.push(g.id)
    for (const [gid, cg] of Object.entries(c.groups))
      if (cg.tab === id && !gids.includes(gid) && (dg.has(gid) || c.newGroups.includes(gid))) gids.push(gid)
    const groups = gids.map(gid => {
      const d = dg.get(gid)?.group,
        cg = c.groups[gid] || {}
      const items = groupTokens(gid).map(tok => (tok.startsWith('m:') ? menuObject(tok.slice(2)) : tok))
      return {
        id: gid,
        displayOrder: d?.displayOrder,
        compactPriority: d?.compactPriority,
        name: cg.name || d?.name || 'קבוצה חדשה',
        items,
        user: !d
      }
    })
    return { ...t, name: ct.name || t.name, hidden: !!ct.hidden, groups, user: 'user' in t && !!t.user }
  })
  return arrangedTabs(tabs, userPrefs.prefs, c)
}
export const visibleTabs = () => {
  const tabs = effectiveTabs().filter(t => !t.hidden && (!('when' in t) || !t.when || t.when()))
  // לשונית התוספים – בסוף, מחוץ לעיצוב האישי (נבנית מחדש מהתוספים הפעילים)
  const plugins = pluginRibbonTab()
  return plugins ? [...tabs, plugins] : tabs
}

// שם וסמל אישיים לפקודה
export const labelOf = id => custom().labels[id] || {}
// סמל מהספרייה: svg:<שם> (Lucide), fl:<שם> (אייקוני אופיס), cmd:<פקודה> (הסמל שצויר לפקודה – למשל ב מודגשת או סמלי היישור).
// נשמר רק שם, לא HTML – לכן גם מקובץ עיצוב ממשק שמייבאים אי אפשר להכניס קוד
export const isLibIcon = s => typeof s === 'string' && /^(svg|fl|cmd):/.test(s)
export function iconHtml(s) {
  if (!s) return ''
  if (s.startsWith('svg:')) return svg(s.slice(4))
  if (s.startsWith('fl:')) return fluentIcon(s.slice(3))
  if (s.startsWith('cmd:')) {
    const ic = commands.get(s.slice(4))?.icon
    return typeof ic === 'string' ? ic : ''
  }
  const d = document.createElement('span')
  d.textContent = s
  return d.innerHTML
}

// כותבים את הקבוצה כולה כמותאמת (לפני שינוי בה)
export function touchGroup(gid) {
  const c = custom()
  const cg = c.groups[gid] || (c.groups[gid] = {})
  if (!cg.items || (matchesSnapshot(cg) && defaultGroups().has(gid))) {
    const d = defaultGroups().get(gid)
    cg.items = groupTokens(gid)
    cg.base = d ? defaultTokens(d.group) : []
  }
  return cg
}
export function touchMenu(mid) {
  const c = custom()
  const cm = c.menus[mid] || (c.menus[mid] = {})
  if (!cm.items) {
    const d = defaultMenus().get(mid)
    cm.items = menuItems(mid)
    cm.base = d ? [...d.items] : []
  }
  return cm
}

// מוצאים איפה פריט נמצא: { kind: 'group'|'menu', id, index }
export function locate(key) {
  for (const t of effectiveTabs())
    for (const g of t.groups) {
      const toks = groupTokens(g.id)
      const i = toks.findIndex(x => keyOf(x) === key)
      if (i >= 0) return { kind: 'group', id: g.id, index: i }
      for (const tok of toks)
        if (tok.startsWith('m:')) {
          const j = menuItems(tok.slice(2)).indexOf(key)
          if (j >= 0) return { kind: 'menu', id: tok.slice(2), index: j }
        }
    }
  return null
}
// הוצאת פריט ממקומו. מחזיר את האסימון (עם גודל הכפתור)
export function takeOut(where) {
  if (!where) return null
  if (where.kind === 'group') {
    const g = touchGroup(where.id)
    return g.items.splice(where.index, 1)[0]
  }
  const m = touchMenu(where.id)
  return m.items.splice(where.index, 1)[0]
}
// הכנסת פריט: לקבוצה – אסימון ('cmd:mode', 'm:…', '|'); לתפריט – רק פקודות ('-' לקו)
export function putIn(kind, id, index, tok) {
  if (kind === 'group') {
    const g = touchGroup(id)
    g.items.splice(index < 0 ? g.items.length : index, 0, tok)
    return
  }
  if (tok.startsWith('m:')) {
    // תפריט בתוך תפריט: מפרקים אותו לתוכו
    const items = menuItems(tok.slice(2))
    const m = touchMenu(id)
    m.items.splice(index < 0 ? m.items.length : index, 0, ...items)
    return
  }
  const m = touchMenu(id)
  m.items.splice(index < 0 ? m.items.length : index, 0, tok === '|' ? '-' : keyOf(tok))
}
// העברה מכל מקום לכל מקום
export function moveTo(key, kind, id, index = -1) {
  const from = locate(key)
  let tok = from ? takeOut(from) : key
  if (from && from.kind === 'menu') tok = tok === '-' ? '|' : tok + ':lbl'
  if (from && from.kind === kind && from.id === id && index > from.index) index--
  putIn(kind, id, index, tok)
}
// פירוק תפריט: הפקודות שבו נכנסות לקבוצה במקומו, ככפתורים עם שם
export function explodeMenu(gid, mid) {
  const g = touchGroup(gid),
    i = g.items.indexOf('m:' + mid)
  if (i < 0) return
  const items = menuItems(mid).map(x => (x === '-' ? '|' : x + ':lbl'))
  g.items.splice(i, 1, ...items)
  const cm = touchMenu(mid)
  cm.items = []
}
export function addMenu(gid, name) {
  const mid = newId('um_'),
    c = custom()
  c.menus[mid] = { name: name || 'תפריט חדש', icon: '', big: true, items: [], base: [] }
  touchGroup(gid).items.push('m:' + mid)
  return mid
}
export function addGroup(tabId, name) {
  const gid = newId('ug_'),
    c = custom()
  c.groups[gid] = { name: name || 'קבוצה חדשה', tab: tabId, items: [], base: [] }
  c.newGroups.push(gid)
  return gid
}
export function addTab(name) {
  const id = newId('ut_'),
    c = custom()
  c.newTabs.push(id)
  c.tabs[id] = { name: name || 'לשונית חדשה' }
  c.tabOrder = effectiveTabs().map(t => t.id)
  return id
}
export function removeGroup(gid) {
  const c = custom()
  if (c.newGroups.includes(gid)) {
    c.newGroups = c.newGroups.filter(x => x !== gid)
    delete c.groups[gid]
  }
}
export function removeTab(id) {
  const c = custom()
  if (!c.newTabs.includes(id)) return
  for (const [gid, g] of Object.entries(c.groups))
    if (g.tab === id) {
      if (c.newGroups.includes(gid)) removeGroup(gid)
      else delete g.tab
    }
  c.newTabs = c.newTabs.filter(x => x !== id)
  delete c.tabs[id]
  if (c.tabOrder) c.tabOrder = c.tabOrder.filter(x => x !== id)
}
// איפוס לשונית אחת: הקבוצות המקוריות שלה חוזרות אליה ולמצבן המקורי
export function resetTab(id) {
  const c = custom(),
    t = RIBBON.find(x => x.id === id) || base().find(x => x.id === id)
  if (!t) return
  delete c.tabs[id]
  // לפי ההגדרה המלאה, כדי לאפס גם קבוצות שהסידור הקבוע מאחד
  for (const g of t.groups) {
    for (const it of g.items) if (typeof it === 'object') delete c.menus[menuIdOf(g, it)]
    delete c.groups[g.id]
  }
  for (const [gid, g] of Object.entries(c.groups)) if (g.tab === id && !c.newGroups.includes(gid)) delete g.tab
  if (userPrefs.prefs.ribbon?.order) delete userPrefs.prefs.ribbon.order[id]
}
export function resetAll() {
  userPrefs.prefs.ribbonCustom = {}
  userPrefs.prefs.ribbon = { hidden: [], order: {} }
}
export function saveCustom() {
  userPrefs.savePrefs()
  events.emit('ribbon')
  events.emit('qa')
}

// ייצוא וייבוא: הסרגל, ההסתרות, הסדר וסרגל הגישה המהירה
export const exportData = () => ({
  kind: 'ktavya-ui',
  v: 1,
  ribbonCustom: custom(),
  ribbon: userPrefs.prefs.ribbon,
  qa: userPrefs.prefs.qa
})
export function importData(o) {
  if (
    !o ||
    o.kind !== 'ktavya-ui' ||
    !o.ribbonCustom ||
    Array.isArray(o.ribbonCustom) ||
    typeof o.ribbonCustom !== 'object'
  )
    throw Error('הקובץ אינו קובץ עיצוב ממשק של רושם')
  const incoming = JSON.parse(JSON.stringify(o.ribbonCustom))
  for (const field of ['groups', 'menus', 'tabs', 'labels']) {
    const items = incoming[field] ?? {}
    if (typeof items !== 'object' || Array.isArray(items)) throw Error('מבנה קבוצות הסרגל אינו תקין')
    for (const value of Object.values(items)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('פריט הסרגל אינו תקין')
      for (const key of ['items', 'base']) {
        const list = value[key]
        if (list != null && (!Array.isArray(list) || list.some(id => typeof id !== 'string')))
          throw Error('רשימת הפקודות אינה תקינה')
      }
    }
  }
  for (const key of ['newTabs', 'newGroups', 'tabOrder']) {
    const ids = incoming[key]
    if (ids != null && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')))
      throw Error('סדר הלשוניות אינו תקין')
  }
  const order = o.ribbon?.order
  if (
    order &&
    (typeof order !== 'object' ||
      Array.isArray(order) ||
      Object.values(order).some(ids => !Array.isArray(ids) || ids.some(id => typeof id !== 'string')))
  )
    throw Error('סדר הקבוצות אינו תקין')
  userPrefs.prefs.ribbonCustom = incoming
  // שמות וסמלים אישיים מקובץ שמישהו שלח – רק טקסט קצר
  const txt = (v, n) => (typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, n) : undefined)
  const L = userPrefs.prefs.ribbonCustom.labels
  const M = userPrefs.prefs.ribbonCustom.menus
  if (M && typeof M === 'object')
    for (const k of Object.keys(M)) {
      const v = M[k]
      if (!v || typeof v !== 'object') {
        delete M[k]
        continue
      }
      if ('icon' in v) {
        const ic = txt(v.icon, 60)
        if (ic) v.icon = ic
        else delete v.icon
      }
      if ('name' in v && typeof v.name !== 'string') delete v.name
      else if (v.name) v.name = txt(v.name, 80)
    }
  if (L && typeof L === 'object')
    for (const k of Object.keys(L)) {
      const v = L[k]
      if (!v || typeof v !== 'object') {
        delete L[k]
        continue
      }
      L[k] = {
        ...(txt(v.name, 80) ? { name: txt(v.name, 80) } : {}),
        ...(txt(v.icon, 60) ? { icon: txt(v.icon, 60) } : {})
      }
    }
  if (o.ribbon && Array.isArray(o.ribbon.hidden))
    userPrefs.prefs.ribbon = {
      hidden: o.ribbon.hidden.filter(x => typeof x === 'string'),
      order: o.ribbon.order && typeof o.ribbon.order === 'object' ? o.ribbon.order : {}
    }
  if (Array.isArray(o.qa)) userPrefs.prefs.qa = o.qa.filter(x => typeof x === 'string')
  custom()
}
