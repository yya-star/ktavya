// @ts-check
// חלון הכותרות של מסמך Word: הכותרת העליונה או התחתונה כמו שהיא בקובץ, עם כל מה שיש בה, בעורך קטן משלה.
// כל כותרת נערכת בנפרד (word/wordmode/headParts.js), והשינויים נכנסים למסמך רק ב"אישור".
import { baseKeymap, toggleMark } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { EditorState, Plugin, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { fieldNode } from '../../doc/pagefield.js'
import { schema } from '../../doc/schema.js'
import { el } from '../../util.js'
import { shownFields } from '../../word/wordmode/contentPatch.js'
import { toBase64 } from '../../word/wordmode/headLinks.js'
import { headSlots, openHead, writeHead } from '../../word/wordmode/headParts.js'
import { headSlice } from '../../word/wordmode/headPaste.js'
import { wordCSS } from '../../word/wordmode/view.js'
import { dialog } from '../dom.js'

/** @typedef {import('../../word/wordmode/headParts.js').Slot} Slot */
const PARTS = { header: 'כותרת עליונה', footer: 'כותרת תחתונה' },
  TYPES = { default: '', first: 'עמוד ראשון', even: 'עמודים זוגיים' },
  FIELDS = { PAGE: 'מספר העמוד', NUMPAGES: 'מספר העמודים', SECTIONPAGES: 'מספר העמודים במקטע', DATE: 'תאריך' }

/** @param {Slot} slot @param {number} sections */
const nameOf = ({ part, type, section, isNew }, sections) =>
  [PARTS[part], TYPES[type], sections > 1 && !isNew ? `מקטע ${section + 1}` : ''].filter(Boolean).join(' · ')

/** השדות שבקובץ (מספר עמוד, תאריך): מוצגים ברקע אפור, ונמחקים בשלמותם, כי חצי שדה אינו מספר
 * @param {any} head @param {any} doc */
function fieldsPlugin(head, doc) {
  const rootTag = `<w:document${/^<w:\w+([^>]*)>/.exec(head.root)?.[1] || ''}>`,
    /** @type {any[]} */
    found = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return !node.isLeaf
    const rec = head.pkg.orig[node.attrs.id]
    if (!rec || !/fldChar|fldSimple/.test(rec[1])) return false
    for (const { from, to, code } of shownFields(rec[1], node, rootTag)) {
      const name = FIELDS[code.trim().split(/\s/)[0].toUpperCase()] || 'שדה'
      found.push(
        Decoration.inline(pos + 1 + from, pos + 1 + to, { class: 'wh-field', title: name }, { size: to - from })
      )
    }
    return false
  })
  /** @type {Plugin<DecorationSet>} */
  const plugin = new Plugin({
    state: {
      init: () => DecorationSet.create(doc, found),
      apply: (tr, set) => set.map(tr.mapping, tr.doc)
    },
    props: {
      decorations: state => plugin.getState(state),
      // בתוך שדה כותבים אחריו
      handleTextInput(view, from, to, text) {
        const inside =
          from === to &&
          plugin
            .getState(view.state)
            .find(from, from)
            .find(d => d.from < from && from < d.to)
        if (!inside) return false
        view.dispatch(view.state.tr.insertText(text, inside.to))
        return true
      }
    },
    appendTransaction(trs, old, state) {
      if (!trs.some(tr => tr.docChanged)) return null
      const broken = plugin
        .getState(state)
        .find()
        .filter(d => d.to - d.from !== d.spec.size)
      if (!broken.length) return null
      const { tr } = state
      for (const d of broken.reverse()) tr.delete(d.from, d.to)
      return tr
    }
  })
  return plugin
}

const align = value => (state, dispatch) => {
  const { from, to } = state.selection,
    { tr } = state
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) tr.setNodeMarkup(pos, null, { ...node.attrs, align: value })
    return !node.isTextblock
  })
  dispatch(tr)
}
const put = nodes => (state, dispatch) => {
  if (state.selection.$from.parent.inlineContent)
    dispatch(state.tr.replaceWith(state.selection.from, state.selection.to, nodes()))
}

/** @param {'header' | 'footer'} part הכותרת שנפתחת ראשונה */
export async function wordHeadsDialog(part) {
  const { tab } = docState,
    word = tab.meta.word
  let firstHead = word.firstHead
  /** מה שנערך בחלון, לפי הקובץ @type {Map<string, { slot: Slot, head: any, state: any, was: any }>} */
  const open = new Map()
  /** @type {EditorView | null} */
  let view = null
  let current = ''
  const view0 = { meta: { ...tab.meta, word: { ...word } }, wordPkg: tab.wordPkg }
  let all
  try {
    all = await headSlots(view0)
  } catch (e) {
    services.logError?.(e, 'wordheads')
    return void services.toast('לא ניתן לקרוא את הכותרות של המסמך הזה.')
  }
  if (docState.tab !== tab) return

  const list = el('select', { 'aria-label': 'איזו כותרת', onchange: () => show(list.value) }),
    first = el('input', { type: 'checkbox', onchange: () => changeFirst() }),
    mount = el('div', { class: 'wh-page' }),
    css = el('style', {}),
    hint = el('p', { class: 'hint' })
  const act = (label, title, run, cls = '') =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm ' + cls,
        title,
        onmousedown: e => e.preventDefault(),
        onclick: () => {
          if (!view) return
          run(view.state, view.dispatch)
          view.focus()
        }
      },
      label
    )
  const tools = el(
    'div',
    { class: 'wh-tools' },
    act('B', 'הדגשה', toggleMark(schema.marks.bold), 'wh-b'),
    act('I', 'נטוי', toggleMark(schema.marks.italic), 'wh-i'),
    act('ימין', 'יישור לימין', align('right')),
    act('מרכז', 'יישור למרכז', align('center')),
    act('שמאל', 'יישור לשמאל', align('left')),
    act(
      'מספר העמוד',
      'שדה שמציג את מספר העמוד',
      put(() => [fieldNode('page')])
    ),
    act(
      'עמוד X מתוך Y',
      'מספר העמוד ומספר העמודים במסמך',
      put(() => [schema.text('עמוד '), fieldNode('page'), schema.text(' מתוך '), fieldNode('pages')])
    )
  )

  const keep = () => {
    const at = open.get(current)
    if (at && view) at.state = view.state
  }
  const fill = () => {
    list.replaceChildren(
      ...all.slots.map(s => el('option', { value: s.path }, nameOf(s, all.sections) + (s.isNew ? ' (חדשה)' : '')))
    )
    first.checked = all.first
  }
  /** @param {string} path */
  async function show(path) {
    keep()
    view?.destroy()
    view = null
    current = path
    list.value = path
    mount.replaceChildren()
    const slot = all.slots.find(s => s.path === path)
    let at = open.get(path)
    if (!at) {
      try {
        const head = await openHead(tab, slot)
        const state = EditorState.create({
          doc: head.doc,
          plugins: [
            fieldsPlugin(head, head.doc),
            history(),
            keymap({
              'Mod-z': undo,
              'Mod-y': redo,
              'Mod-b': toggleMark(schema.marks.bold),
              'Mod-i': toggleMark(schema.marks.italic),
              Tab: (s, dispatch) => {
                dispatch?.(s.tr.insertText('\t'))
                return true
              }
            }),
            keymap(baseKeymap)
          ]
        })
        at = { slot, head, state, was: state.doc }
        open.set(path, at)
      } catch (e) {
        services.logError?.(e, 'wordheads')
        hint.textContent = 'את הכותרת הזו אי אפשר לערוך כאן. היא נשמרת בקובץ כמו שהיא.'
        return
      }
    }
    if (current !== path) return
    css.textContent = wordCSS(at.head.meta, '.wh-page')
    hint.textContent = slot.isNew
      ? 'במסמך אין עדיין כותרת כזו. היא תתווסף אם תכתבו בה משהו.'
      : 'שדות, כמו מספר העמוד, מוצגים ברקע אפור ומתעדכנים לפי העמוד.'
    view = new EditorView(mount, {
      state: at.state,
      transformPasted: pasted => {
        const { slice, left } = headSlice(pasted, at.head.pkg)
        if (left.length) services.toast('לא הודבקו בכותרת: ' + left.join(', ') + '.')
        return slice
      },
      attributes: { class: 'ky-doc', dir: 'rtl', 'aria-label': nameOf(slot, all.sections) }
    })
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)))
    view.focus()
  }
  async function changeFirst() {
    firstHead = first.checked
    view0.meta.word.firstHead = firstHead
    all = await headSlots(view0)
    fill()
    const next =
      (firstHead && all.slots.find(s => s.part === partNow() && s.type === 'first')) ||
      all.slots.find(s => s.path === current) ||
      all.slots[0]
    await show(next.path)
  }
  const partNow = () => open.get(current)?.slot.part || part

  async function apply() {
    keep()
    const heads = { ...word.heads },
      headRels = { ...word.headRels },
      /** @type {Record<string, string>} */
      files = {}
    let changed = firstHead !== word.firstHead
    for (const [path, { head, state, was }] of open) {
      if (state.doc.eq(was)) continue
      const made = await writeHead(head, state.doc)
      heads[path] = made.xml
      if (made.rels) headRels[path] = made.rels
      for (const [name, data] of Object.entries(made.media)) files[name] = toBase64(data)
      changed = true
    }
    if (docState.tab !== tab || !changed) return
    // כותרת ראשונה שנוספה בלי תוכן: העמוד הראשון בלי כותרת
    // הקבצים נשארים גם אחרי ביטול, כדי שביצוע חוזר ימצא אותם
    if (Object.keys(files).length) tab.wordPkg.headFiles = { ...tab.wordPkg.headFiles, ...files }
    tab.meta.word = {
      ...tab.meta.word,
      heads,
      ...(Object.keys(headRels).length ? { headRels } : {}),
      ...(firstHead == null ? {} : { firstHead })
    }
    editorHooks.metaChanged()
  }

  dialog({
    title: 'כותרות המסמך',
    size: 'mid',
    body: el(
      'div',
      { class: 'wh-dlg' },
      css,
      el('div', { class: 'wh-top' }, list, el('label', {}, first, ' כותרת אחרת בעמוד הראשון')),
      tools,
      mount,
      hint
    ),
    focus: () => view?.dom || list,
    onClose: () => view?.destroy(),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: async () => {
          try {
            await apply()
          } catch (e) {
            services.logError?.(e, 'wordheads')
            services.toast('הכותרת לא נשמרה: ' + /** @type {Error} */ (e.message || ''))
            return false
          }
        }
      },
      { label: 'ביטול' }
    ]
  })
  fill()
  await show((all.slots.find(s => s.part === part && !s.isNew) || all.slots.find(s => s.part === part)).path)
}
