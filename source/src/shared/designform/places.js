// © רושם
// @ts-check
// "מי עומד איפה": ציור קטן של הדף, ולכל מקום בו רשימה של המפרשים. מקום תפוס – השניים מתחלפים

const AREAS = { side: 'בצדי הטקסט', bottom: 'בתחתית העמוד, מלמעלה למטה', margin: 'בשוליים', end: 'בסוף החיבור' }
const SIDE = { inner: 'הצד הפנימי', outer: 'הצד החיצוני' },
  MARGIN = { inner: 'השול הפנימי', outer: 'השול החיצוני' }

/**
 * @param {any} groupsApi הסידור בקבוצות של המנוע: assign, groupsOf, joinPair, moveGroup, slotsOf, splitPair, startGroups, swapPair
 * @param {any} el @param {any} L העתק של העימוד, שמותר לשנות אותו @param {(sec: any) => { name: string, color: string } | null} who המפרש שבמדור; null – מדור שאינו של המשתמש
 * @param {string} chosen המדור שההגדרות שלו מוצגות @param {{ choose: (sec: any) => void, done: () => void }} on done – הסידור ב־L השתנה
 */
export function buildPlaces(groupsApi, el, L, who, chosen, on) {
  const { assign, groupsOf, joinPair, moveGroup, slotsOf, splitPair, startGroups, swapPair } = groupsApi
  const sided = ['gemara', 'sa'].includes(L.template),
    mine = L.sections.filter(who),
    slots = slotsOf(L).filter(x => (!x.section || who(x.section)) && (sided || x.area !== 'side')),
    act = fn => () => {
      fn()
      on.done()
    }
  const at = (area, test) => slots.filter(x => x.area === area && x.section && test(x)).map(x => x.section)
  const list = slot => {
    const s = el(
      'select',
      {},
      el(
        'option',
        { value: '' },
        slot.section ? (slot.area === 'bottom' ? 'בלי – לא יודפס' : 'בלי – יעבור לתחתית') : 'פנוי'
      ),
      mine.map(x => el('option', { value: x.id }, who(x).name))
    )
    s.value = slot.section?.id || ''
    s.onchange = act(() => {
      const sec = mine.find(x => x.id === s.value) || null
      // הזוג של משנה ברורה קבוע בתבנית, עד שהתחתית מסודרת בקבוצות
      if (L.template === 'mb' && slot.section && sec && [slot.section, sec].some(x => x.position === 'bottom')) begin(L)
      assign(L, slot, sec)
    })
    return s
  }
  const tool = (sign, title, run) =>
    el('button', { type: 'button', class: 'place-tool', title, 'aria-label': title, onclick: act(run) }, sign)

  // סדר וזוגות. בלי קבוצות התבנית מסדרת את התחתית בעצמה, והקבוצות מתחילות ממה שהיא הציגה
  const begin = L => {
    if (groupsOf(L)) return
    L.body.laneBySection = false
    startGroups(L)
  }
  const grouped = fn => () => {
    begin(L)
    fn()
  }
  const preview = structuredClone(L)
  begin(preview)
  const groups = (groupsOf(preview) || []).filter(g => g.every(who)),
    groupOf = id => groups.findIndex(g => g.some(s => s.id === id))
  const tools = sec => {
    const i = groupOf(sec.id),
      g = groups[i],
      next = groups[i + 1]
    if (i < 0) return []
    const first = g[0].id === sec.id
    return [
      first &&
        i > 0 &&
        tool(
          '▲',
          'למעלה',
          grouped(() => moveGroup(L, sec.id, -1))
        ),
      first &&
        next &&
        tool(
          '▼',
          'למטה',
          grouped(() => moveGroup(L, sec.id, 1))
        ),
      first &&
        g.length === 1 &&
        next?.length === 1 &&
        tool(
          '◫',
          `זה לצד זה עם ${who(next[0]).name}`,
          grouped(() => joinPair(L, sec.id, next[0].id))
        ),
      first &&
        g.length === 2 &&
        tool(
          '⇄',
          'להחליף בין הימני לשמאלי',
          grouped(() => swapPair(L, sec.id))
        ),
      first &&
        g.length === 2 &&
        tool(
          '☰',
          'כל אחד לכל הרוחב',
          grouped(() => splitPair(L, sec.id))
        )
    ].filter(Boolean)
  }

  const label = (slot, n) =>
      slot.area === 'side'
        ? SIDE[slot.position]
        : slot.area === 'margin'
          ? slot.section || !at('margin', x => x.margin === slot.margin).length
            ? MARGIN[slot.margin]
            : 'להוסיף שם'
          : slot.section
            ? String(n)
            : 'להוסיף',
    bottom = groups.flat().map(s => s.id),
    rows = area => {
      const all = slots.filter(x => x.area === area)
      // לפי הסדר שבו הם מוצגים, כדי שבני זוג יעמדו יחד
      if (area === 'bottom')
        all.sort(
          (a, b) => (a.section ? bottom.indexOf(a.section.id) : 99) - (b.section ? bottom.indexOf(b.section.id) : 99)
        )
      return all
    }
  const areas = Object.entries(AREAS).map(([area, name]) => {
    const all = rows(area)
    if (!all.length) return null
    let n = 0
    return el(
      'div',
      { class: 'place-area' },
      el('h4', {}, name),
      all.map(slot => {
        const at = label(slot, ++n),
          pick = list(slot)
        pick.setAttribute('aria-label', `${name}: ${at}`)
        const pair = slot.section && area === 'bottom' && groups[groupOf(slot.section.id)]?.length === 2
        return el(
          'div',
          { class: 'place-row' + (pair ? ' paired' : ''), 'data-area': area },
          el('span', {}, at),
          pick,
          area === 'bottom' && slot.section ? tools(slot.section) : null
        )
      })
    )
  })

  // הציור: מה שעומד בכל מקום, בצבע של המפרש. לחיצה פותחת את ההגדרות שלו
  const box = (sec, cls) => {
    if (!sec) return null
    const { name, color } = who(sec),
      b = el(
        'button',
        {
          type: 'button',
          class: 'map-box ' + cls,
          title: 'ההגדרות של ' + name,
          'aria-pressed': String(sec.id === chosen),
          onclick: () => on.choose(sec)
        },
        name
      )
    b.style.setProperty('--of', color)
    return b
  }
  const side = k => at('side', x => x.position === k).map(s => box(s, 'map-side')),
    margin = k => at('margin', x => x.margin === k)
  const column = k =>
    margin(k).length
      ? el(
          'div',
          { class: 'map-margin' },
          margin(k).map(s => box(s, 'map-note'))
        )
      : null
  const map = el(
    'div',
    { class: 'page-map' },
    column('inner'),
    el(
      'div',
      { class: 'map-page' },
      el('div', { class: 'map-top' }, side('inner'), el('div', { class: 'map-text' }, 'הטקסט'), side('outer')),
      groups.map(g =>
        el(
          'div',
          { class: 'map-row' },
          g.map(s => box(s, 'map-note'))
        )
      )
    ),
    column('outer')
  )
  const off = mine.filter(s => s.position === 'hidden').map(s => who(s).name)
  return [map, ...areas, off.length ? el('p', { class: 'hint' }, 'לא מודפסים: ' + off.join(', ')) : null]
}

/** הסידור של עימוד, כדי לשמור אותו @param {any} L @param {Map<string, string>} keys המזהה של המדור ← התפקיד של המפרש */
export const pageOf = (L, keys) => ({
  order: L.sections.map(s => keys.get(s.id)).filter(Boolean),
  pairs: L.groups ? L.groups.pairs.map(two => two.map(id => keys.get(id))).filter(two => two.every(Boolean)) : null
})
