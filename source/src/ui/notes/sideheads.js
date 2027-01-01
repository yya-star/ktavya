// עיצוב כותרות הצד ומפריד ההערות, עם תצוגה מקדימה חיה.
// השינויים חלים מיד על החיבור; "ביטול" מחזיר את מה שהיה.
import { findNote } from '../../editor/notes/find.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { fontSelect } from '../../doc/fonts.js'
import {
  RULE_STYLES,
  ruleStyle,
  setRuleStyle,
  SIDE_PLACES,
  SIDE_LOOKS,
  SIDE_ALIGN,
  SIDE_HEIGHTS,
  SIDE_COLORS,
  sideConf,
  setSideConf,
  sideIsLeft,
  styleSide,
  sideMarginKeys,
  isSideHead,
  sideSource
} from '../../doc/notelook.js'
import { NodeSelection } from 'prosemirror-state'
import { row } from '../dialogs/controls.js'

// כותרת הצד שהסמן בה (עורך פתוח או ציון נבחר)
export function currentSideNote() {
  const isSide = n => n && n.type.name === 'note' && isSideHead(docState.sys(n.attrs.sys))
  const inner = docState.activeInner?.node
  if (isSide(inner)) return inner.attrs.id
  const sel = docState.view?.state.selection
  if (sel instanceof NodeSelection && isSide(sel.node)) return sel.node.attrs.id
  const $p = sel?.$head
  if ($p && isSide($p.nodeBefore)) return $p.nodeBefore.attrs.id
  if ($p && isSide($p.nodeAfter)) return $p.nodeAfter.attrs.id
  return null
}
// זוגיות העמוד שבו הסמן (בתצוגת העמודים); null אם לא ידוע
function caretParity() {
  const r = services.pv?.state?.result
  if (!r) return null
  const $f = docState.view.state.selection.$from
  for (let d = $f.depth; d > 0; d--) {
    const id = $f.node(d).attrs.id
    if (!id) continue
    const i = r.pageOf ? r.pageOf(id) : r.els.findIndex(p => p.querySelector(`[data-bid="${id}"]`))
    if (i != null && i >= 0) return (i + 1) % 2 === 1 ? 'odd' : 'even'
  }
  return null
}

/** @param {string} side */
export function placeSideHeads(side) {
  setSideConf(docState.meta, { side })
  editorHooks.metaChanged()
}

/** מה שאפשר לשנות מכותרת הצד עצמה: בלחיצה ימנית עליה, ובכפתור שבסרגל ההערות בזמן שהיא פתוחה
 * @param {string} noteId */
export const sideHeadItems = noteId => [
  { label: 'עיצוב הכותרת הזו…', run: () => sideHeadsDialog('this', { noteId, scope: 'note' }) },
  { label: 'עיצוב כל כותרות הצד…', run: () => sideHeadsDialog('side', { noteId }) },
  { label: 'הרחבת המקום של כותרות הצד…', run: () => sideHeadsDialog('width', { noteId }) },
  {
    label: 'מקום בעמוד',
    sub: SIDE_PLACES.map(([id, label]) => ({
      label,
      checked: sideConf(docState.meta).side === id,
      run: () => placeSideHeads(id)
    }))
  }
]

// השדה שמקבל את המיקוד בפתיחת החלון, לפי מה שביקשו
const FOCUS = {
  rule: 'select[aria-label="סגנון מפריד ההערות"]',
  width: 'input[aria-label="רוחב השוליים של כותרות הצד"]'
}
const PREVIEW_PAGE = 300 // רוחב הדף בתצוגה המקדימה, בפיקסלים

const PREVIEW_TEXT = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה. '

export function sideHeadsDialog(focus = 'side', opts = {}) {
  const meta = docState.meta
  if (!meta) return
  const S = meta.settings || (meta.settings = {}),
    side = sideSource(meta)
  const backup = {
    sideHead: side.sideHead ? { ...side.sideHead } : undefined,
    sideHeadOdd: side.sideHeadOdd ? { ...side.sideHeadOdd } : undefined,
    sideHeadEven: side.sideHeadEven ? { ...side.sideHeadEven } : undefined,
    noteRule: S.noteRule,
    pwSep: S.pwSep
  }
  // על מה חל העיצוב – כל העמודים, זוגיים/אי־זוגיים, או כותרת הצד הנוכחית בלבד
  const noteId = opts.noteId !== undefined ? opts.noteId : currentSideNote()
  const parityNow = caretParity()
  let scope = opts.scope || (noteId && focus === 'this' ? 'note' : 'all')
  const noteLook0 = noteId ? findLook(noteId) : null
  function findLook(id) {
    return findNote(docState.view.state.doc, id)?.node.attrs.look ?? null
  }
  function setNoteLook(patch, replace = false) {
    const v = docState.view
    const found = findNote(v.state.doc, noteId)
    if (!found) return
    const { node, pos } = found
    const look = replace ? patch : { ...(node.attrs.look || {}), ...patch }
    v.dispatch(
      v.state.tr.setNodeMarkup(pos, null, { ...node.attrs, look: look && Object.keys(look).length ? look : null })
    )
    paint()
  }
  const curConf = () =>
    scope === 'note'
      ? sideConf(meta, { look: findLook(noteId) })
      : scope === 'all'
        ? sideConf(meta)
        : sideConf(meta, { parity: scope })
  const ruleWidth0 = meta.layout.ruleWidth
  const page0 = { inner: meta.layout.page.inner, outer: meta.layout.page.outer }
  const sideSys = meta.systems.find(isSideHead)
  const marginKeys = () => sideMarginKeys(curConf().side, meta.layout.page.mirror)
  const marginWidth = () => meta.layout.page[marginKeys()[0]] || 0
  const changed = () => {
    editorHooks.metaChanged()
    paint()
  }
  const setSide = patch => {
    if (scope === 'note') {
      setNoteLook(patch)
      return
    }
    setSideConf(meta, patch, scope)
    changed()
  }

  const sel = (opts, val, on, label) => {
    const s = el('select', { 'aria-label': label })
    for (const [k, n] of opts) s.append(el('option', { value: k, selected: k === val ? true : null }, n))
    s.addEventListener('change', () => on(s.value))
    return s
  }

  // תצוגה מקדימה: עמוד קטן עם כותרת צד בשוליים ומפריד מעל ההערות
  const prev = el('div', { class: 'shp-page adaptive-page' })
  function paint() {
    const c = curConf(),
      k = ruleStyle(meta)
    const left = sideIsLeft(c.side, true)
    prev.dataset.rule = k
    prev.replaceChildren()
    const margin = el('div', { class: 'shp-margin', 'data-side': left ? 'l' : 'r' })
    const head = el('div', { class: 'flow-note' }, 'כותרת צד')
    styleSide(head, c, sideSys?.color || '#555')
    margin.append(head)
    const body = el('div', { class: 'shp-body' }, PREVIEW_TEXT.repeat(5))
    const notes = el(
      'div',
      { class: 'flow-notesbox' },
      el('div', { class: 'flow-band shp-notes' }, el('div', {}, el('b', {}, '(א) '), PREVIEW_TEXT))
    )
    prev.style.setProperty('--rw', Math.max(0.05, Math.min(1, meta.layout.ruleWidth || 0.33)) * 100 + '%')
    prev.append(margin, el('div', { class: 'shp-col' }, body, notes))
    prev.classList.toggle('shp-left', left)
    prev.style.setProperty('--shp-margin', (marginWidth() / (meta.layout.page.w || 210)) * PREVIEW_PAGE + 'px')
  }

  const pl = p => (p === 'odd' ? 'עמודים אי־זוגיים (ימניים)' : 'עמודים זוגיים (שמאליים)')
  const scopeOpts = [
    ['all', 'כל העמודים'],
    ['odd', pl('odd') + (parityNow === 'odd' ? ' – כמו העמוד הנוכחי' : '')],
    ['even', pl('even') + (parityNow === 'even' ? ' – כמו העמוד הנוכחי' : '')]
  ]
  if (noteId) scopeOpts.push(['note', 'רק כותרת הצד הנוכחית'])
  const scopeRow = el(
    'div',
    { class: 'frm' },
    ...row(
      'על מה להחיל',
      sel(
        scopeOpts,
        scope,
        v => {
          scope = v
          rebuild()
        },
        'על מה להחיל'
      )
    ),
    ...row(
      'מראה',
      el(
        'label',
        { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } },
        el('input', {
          type: 'checkbox',
          checked: sideConf(meta).mirror ? true : null,
          onchange: e => {
            setSideConf(meta, { mirror: e.target.checked })
            changed()
          }
        }),
        'בעמודים הזוגיים כותרת הצד עוברת לצד השני (ימין ↔ שמאל)'
      )
    ),
    el(
      'div',
      { class: 'frm-actions' },
      el(
        'button',
        {
          class: 'btn sm',
          title: 'העמודים הזוגיים והאי־זוגיים חוזרים לעיצוב של כל העמודים',
          onclick: () => {
            delete side.sideHeadOdd
            delete side.sideHeadEven
            changed()
            rebuild()
          }
        },
        'ביטול עיצוב זוגי/אי־זוגי'
      ),
      noteId
        ? el(
            'button',
            {
              class: 'btn sm',
              onclick: () => {
                setNoteLook(null, true)
                rebuild()
              }
            },
            'כותרת זו – כמו כולן'
          )
        : null,
      noteId
        ? el(
            'button',
            {
              class: 'btn sm',
              title: 'העיצוב של כותרת הצד הנוכחית יהיה ברירת המחדל לכל העמודים',
              onclick: () => {
                const l = findLook(noteId)
                if (l) {
                  setSideConf(meta, l)
                  changed()
                  setNoteLook(null, true)
                }
                rebuild()
              }
            },
            'עיצוב כותרת זו כברירת מחדל'
          )
        : null
    )
  )
  let form = buildForm()
  function rebuild() {
    const f = buildForm()
    form.replaceWith(f)
    form = f
    paint()
  }
  function buildForm() {
    const c0 = curConf()
    return el(
      'div',
      { class: 'frm' },
      el(
        'h4',
        { class: 'frm-sec' },
        scope === 'note' ? 'כותרת הצד הנוכחית' : scope === 'all' ? 'כותרות צד' : 'כותרות צד ב' + pl(scope)
      ),
      ...row(
        'מיקום',
        sel(
          SIDE_PLACES,
          c0.side,
          v => {
            setSide({ side: v })
            rebuild()
          },
          'מיקום כותרות הצד'
        )
      ),
      // שוליים רחבים יותר = יותר מילים בכל שורה של כותרת צד, וטקסט צר יותר בעמוד
      ...(scope === 'note'
        ? []
        : row(
            'רוחב השוליים (מ״מ)',
            el('input', {
              type: 'number',
              step: 1,
              min: 8,
              max: 80,
              'aria-label': 'רוחב השוליים של כותרות הצד',
              value: Math.round(marginWidth()),
              title:
                'השוליים שבצד של כותרות הצד. שוליים רחבים יותר – יותר מילים בכל שורה של כותרת צד, והטקסט בעמוד צר יותר',
              onchange: e => {
                const v = Math.max(8, Math.min(80, +e.target.value || 0))
                for (const k of marginKeys()) meta.layout.page[k] = v
                changed()
              }
            })
          )),
      // לכל כותרות הצד יחד – לא לעמוד זוגי/אי־זוגי ולא לכותרת אחת
      ...(scope === 'all'
        ? row(
            'גובה בעימוד',
            sel(SIDE_HEIGHTS, c0.at, v => setSide({ at: v }), 'גובה כותרות הצד בעימוד')
          )
        : []),
      ...row(
        'צורה',
        sel(SIDE_LOOKS, c0.look, v => setSide({ look: v }), 'צורת כותרות הצד')
      ),
      ...row(
        'יישור',
        sel(SIDE_ALIGN, c0.align, v => setSide({ align: v }), 'יישור כותרות הצד')
      ),
      ...row(
        'צבע',
        el(
          'div',
          { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
          sel(
            SIDE_COLORS.concat(SIDE_COLORS.some(x => x[0] === c0.color) ? [] : [[c0.color, 'מותאם']]),
            c0.color,
            v => setSide({ color: v }),
            'צבע כותרות הצד'
          ),
          el('input', {
            type: 'color',
            value: /^#/.test(c0.color) ? c0.color : '#7a3b16',
            title: 'צבע אחר',
            oninput: e => setSide({ color: e.target.value })
          })
        )
      ),
      ...row(
        'גופן',
        fontSelect({ empty: '(כמו המערכת)', current: c0.font }, v => setSide({ font: v }))
      ),
      ...row(
        'גודל (נק׳)',
        el('input', {
          type: 'number',
          step: 0.5,
          min: 0,
          max: 30,
          value: c0.size || '',
          placeholder: 'רגיל',
          onchange: e => setSide({ size: Math.max(0, +e.target.value || 0) })
        })
      ),
      ...row(
        'הדגשה',
        el(
          'label',
          { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } },
          el('input', {
            type: 'checkbox',
            checked: c0.bold ? true : null,
            onchange: e => setSide({ bold: e.target.checked })
          }),
          'אותיות מודגשות'
        )
      ),
      el('h4', { class: 'frm-sec' }, 'מפריד מעל ההערות'),
      ...row(
        'סגנון',
        sel(
          RULE_STYLES,
          ruleStyle(meta),
          v => {
            setRuleStyle(meta, v)
            changed()
          },
          'סגנון מפריד ההערות'
        )
      ),
      ...row(
        'אורך (חלק מהרוחב)',
        el('input', {
          type: 'number',
          step: 0.05,
          min: 0.05,
          max: 1,
          value: meta.layout.ruleWidth || 0.33,
          onchange: e => {
            meta.layout.ruleWidth = Math.max(0.05, Math.min(1, +e.target.value || 0.33))
            changed()
          }
        })
      )
    )
  }
  const hint = sideSys
    ? null
    : el('div', { class: 'hint' }, 'אין בחיבור מערכת בתפקיד "כותרת צד". אפשר להוסיף אותה בהגדרות › מערכות הערות.')
  dialog({
    title: 'עיצוב כותרות צד ומפריד ההערות',
    size: 'wide',
    focus: () => (FOCUS[focus] ? form.querySelector(FOCUS[focus]) : null),
    body: b => {
      b.append(
        scopeRow,
        el(
          'div',
          { class: 'shp-wrap' },
          form,
          el('div', { class: 'shp-side' }, el('div', { class: 'hint' }, 'תצוגה מקדימה'), prev)
        )
      )
      if (hint) b.append(hint)
      paint()
    },
    buttons: [
      { label: 'אישור', cls: 'pri' },
      {
        label: 'ביטול',
        click: () => {
          for (const [k, v] of Object.entries(backup)) {
            const at = k.startsWith('sideHead') ? side : S
            if (v === undefined) delete at[k]
            else at[k] = v
          }
          meta.layout.ruleWidth = ruleWidth0
          Object.assign(meta.layout.page, page0)
          editorHooks.metaChanged()
          if (noteId && JSON.stringify(findLook(noteId)) !== JSON.stringify(noteLook0)) setNoteLook(noteLook0, true)
        }
      }
    ]
  })
}
