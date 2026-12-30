// חלונית סגנונות (בחלונית הצד): סגנונות פסקה, כותרות וסגנונות תו בלחיצה,
// והחלת סגנון על כל מקום שבו מופיעה מילה (למשל "סעיף").
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { cssFont } from '../../doc/schema.js'
import { setStyle, runCommand, toggleTextStyle } from '../../commands.js'
import { TextScanner } from '../../editor/textops.js'
import { editStyleCard } from './stylecard.js'
import { GROUPS, styleCatalog, matchesSearch } from './stylecatalog.js'
import { styleListNavigation } from './stylelistnav.js'
import { editTextStyle } from './textstyle.js'
import { textStyles } from '../../doc/textstyles.js'
import { selectStyle, styleKeyOf } from '../../editor/styleselect.js'
import { isHeadingKey } from '../../doc/stylebook.js'
import { openStyleMenu } from './stylemenu.js'
import { editSystemStyle } from './notestyles.js'

const CHAR_IDS = ['dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note']

export class StylesPane {
  constructor() {
    this.find = { query: '', style: 'p:seif', word: true, atStart: true, ...(userPrefs.prefs.styleFind || {}) }
  }

  // כל הסגנונות לבחירה: [מפתח, שם, תיאור לסגנון]
  styleOptions() {
    const S = docState.meta.styles,
      out = []
    for (const [id, st] of Object.entries(S.para))
      if (id !== 'note') out.push(['p:' + id, st.name, { kind: 'para', id }])
    for (const lv of [1, 2, 3, 4]) out.push(['h:' + lv, 'כותרת ' + lv, { kind: 'heading', level: lv }])
    for (const id of CHAR_IDS) if (S.chars[id]) out.push(['c:' + id, 'תו: ' + S.chars[id].name, { kind: 'char', id }])
    if (!docState.meta.word)
      for (const t of textStyles(docState.meta))
        out.push(['t:' + t.id, 'טקסט: ' + t.name, { kind: 'char', text: t.id }])
    return out
  }

  current() {
    const $f = docState.view.state.selection.$from
    for (let d = $f.depth; d >= 0; d--) {
      const n = $f.node(d)
      if (!n.isTextblock) continue
      const key = styleKeyOf(n) || ''
      return isHeadingKey(key) ? 'h:' + key[1] : 'p:' + key
    }
    return null
  }

  // עיצוב חדש, כמו חלונית הסגנונות של Word – רשימה אחת נקייה: שם הסגנון בגופן שלו, הסגנון הנוכחי מסומן,
  // עריכה בכפתור קטן שמופיע במעבר עכבר. התיאור (גופן, גודל, יישור) בחלונית קטנה במעבר עכבר. החלה לפי מילה – מקופלת למטה.
  render(tools, body) {
    tools.style.display = 'none'
    const S = docState.meta.styles,
      cur = this.current()
    const search = el('input', {
      type: 'search',
      class: 'sp-search',
      'aria-label': 'חיפוש סגנון',
      placeholder: 'חיפוש סגנון',
      value: this.query || ''
    })
    const usedOnly = el('input', { type: 'checkbox', checked: this.usedOnly ? true : null })
    const list = el('div', { class: 'sp-list', role: 'listbox', 'aria-label': 'סגנונות' })
    const visual = userPrefs.prefs.visualStyles !== false
    const data = styleCatalog().filter(e => e.kind !== 'char' || CHAR_IDS.includes(e.id))
    const filter = el(
      'select',
      { class: 'sp-kind-filter', 'aria-label': 'סוג סגנון' },
      ...GROUPS.map(([id, name]) => el('option', { value: id }, name))
    )
    filter.value = this.group || 'all'
    const count = el('span', { class: 'sp-count', role: 'status' })
    const navigate = styleListNavigation(list, search, '.sp-row', '.cur')
    const sample = st => ({
      fontFamily: st?.font ? cssFont(st.font) : null,
      fontSize: Math.max(11, Math.min(16, (st?.size || 13) * 0.95)) + 'pt',
      fontWeight: st?.bold ? 700 : null,
      fontStyle: st?.italic ? 'italic' : null,
      color: st?.color || null
    })
    const row = (key, name, st, desc, kind, run, edit) => {
      const isCur = key === cur
      const r = el('div', {
        class: 'sp-row' + (isCur ? ' cur' : ''),
        role: 'option',
        'aria-selected': String(isCur),
        tabindex: '-1',
        'data-key': key,
        title: name + (desc ? '\n' + desc : '')
      })
      r.append(
        el('span', { class: 'sp-name', style: sample(st) }, name),
        el('span', { class: 'sp-kind', 'aria-hidden': 'true' }, kind)
      )
      if (edit)
        r.append(
          el(
            'button',
            {
              type: 'button',
              class: 'sp-edit',
              title: 'עריכת ' + name,
              'aria-label': 'עריכת ' + name,
              onmousedown: e => {
                e.preventDefault()
                e.stopPropagation()
              },
              onclick: e => {
                e.stopPropagation()
                edit()
              }
            },
            '✎'
          )
        )
      r.addEventListener('mousedown', e => e.preventDefault())
      r.addEventListener('click', run)
      return r
    }
    const paint = () => {
      this.query = search.value
      this.usedOnly = usedOnly.checked
      this.group = filter.value
      const shown = data.filter(
        e =>
          (!this.usedOnly || e.used) &&
          (!visual || this.group === 'all' || e.group === this.group) &&
          matchesSearch(e, this.query)
      )
      const focused = list.contains(document.activeElement)
        ? document.activeElement.closest('.sp-row')?.dataset.key
        : null
      const paras = shown.filter(e => e.group === 'para'),
        heads = shown.filter(e => e.group === 'heading')
      const mk = e =>
        row(
          e.kind === 'heading' ? 'h:' + e.id.slice(1) : 'p:' + e.id,
          e.name,
          e.kind === 'heading' ? { ...e.st, bold: e.st.bold !== false } : e.st,
          e.desc,
          '¶',
          () => setStyle(e.id),
          () => editStyleCard(e)
        )
      // כפתור "בחירת כל הטקסט בסגנון" בכל שורה
      const mkSel = e => {
        const r = mk(e)
        r.addEventListener('contextmenu', ev => openStyleMenu(e, ev))
        r.insertBefore(
          el(
            'button',
            {
              type: 'button',
              class: 'sp-edit sp-selall',
              title: 'בחירת כל הטקסט בסגנון ' + e.name,
              'aria-label': 'בחירת כל הטקסט בסגנון ' + e.name,
              onmousedown: ev => {
                ev.preventDefault()
                ev.stopPropagation()
              },
              onclick: ev => {
                ev.stopPropagation()
                selectStyle(e.kind === 'heading' ? 'h' + e.id.slice(1) : e.id)
              }
            },
            '⊞'
          ),
          r.querySelector('.sp-edit')
        )
        return r
      }
      list.replaceChildren()
      const section = (label, entries, make) => {
        if (entries.length) list.append(el('div', { class: 'sp-sec' }, label), ...entries.map(make))
      }
      if (visual) {
        section('פסקאות', paras, mkSel)
        section('כותרות', heads, mkSel)
      } else list.append(...paras.map(mkSel), ...heads.map(mkSel))
      section(
        'ביאורים',
        shown.filter(e => e.group === 'notes'),
        e => {
          const system = e.kind === 'system'
          const edit = system ? () => editSystemStyle(e.st) : () => editStyleCard(e)
          const st = system ? { ...S.para.note, color: e.st.color } : e.st
          return row('n:' + (system ? e.id : 'body'), e.name, st, e.desc, system ? '✱' : '¶', edit, edit)
        }
      )
      const chars = shown.filter(e => e.group === 'char')
      section(
        visual ? 'תווים' : 'לטקסט מסומן',
        [...chars.filter(e => e.kind === 'text'), ...chars.filter(e => e.kind === 'char')],
        e =>
          e.kind === 'text'
            ? row(
                't:' + e.id,
                e.name,
                e.st,
                e.desc,
                'a',
                () => toggleTextStyle(e.id),
                () => editTextStyle(e.id)
              )
            : row('c:' + e.id, e.name, { ...e.st, size: 13 }, e.desc, 'a', () => runCommand('mark_' + e.id), null)
      )
      count.textContent = shown.length + ' מתוך ' + data.length + ' סגנונות'
      if (!shown.length) list.append(el('p', { class: 'sp-empty', role: 'status' }, 'לא נמצאו סגנונות'))
      navigate(focused)
    }
    search.oninput = usedOnly.onchange = filter.onchange = paint
    paint()
    body.append(
      el('div', { class: 'sp-top' }, search, el('label', { class: 'sp-used' }, usedOnly, 'רק בשימוש')),
      visual ? el('div', { class: 'sp-filter-bar' }, filter, count) : null,
      list,
      el(
        'div',
        { class: 'sp-foot' },
        el(
          'button',
          {
            type: 'button',
            class: 'sp-link',
            onmousedown: e => e.preventDefault(),
            onclick: () => runCommand('style_new'),
            title: 'סגנון חדש לפי העיצוב של הפסקה שבה הסמן'
          },
          '＋ סגנון חדש'
        ),
        docState.meta.word
          ? ''
          : el(
              'button',
              {
                type: 'button',
                class: 'sp-link',
                onmousedown: e => e.preventDefault(),
                onclick: () => runCommand('text_style_new'),
                title: 'סגנון למילים בתוך פסקה, לפי העיצוב של הטקסט המסומן'
              },
              '＋ סגנון טקסט'
            ),
        el('button', { type: 'button', class: 'sp-link', onclick: () => runCommand('style_manager') }, 'ניהול סגנונות'),
        el('button', { type: 'button', class: 'sp-link', onclick: () => services.ui.brackets() }, 'סוגריים')
      ),
      this.findBox()
    )
  }

  // החלת סגנון לפי מילה
  findBox() {
    const f = this.find
    const save = () => {
      userPrefs.prefs.styleFind = f
      userPrefs.savePrefs()
    }
    const q = el('input', {
      type: 'text',
      class: 'sty-q',
      placeholder: 'מילה או צירוף, למשל: סעיף',
      value: f.query
    })
    q.addEventListener('input', () => {
      f.query = q.value
      save()
      preview()
    })
    q.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        apply()
      }
    })
    const s = el('select', { 'aria-label': 'סגנון להחלה' })
    for (const [k, n] of this.styleOptions()) s.append(el('option', { value: k }, n))
    s.value = f.style
    s.onchange = () => {
      f.style = s.value
      save()
      preview()
    }
    const chk = (k, label) =>
      el(
        'label',
        { class: 'chk' },
        el('input', {
          type: 'checkbox',
          checked: f[k] || null,
          onchange: e => {
            f[k] = e.target.checked
            save()
            preview()
          }
        }),
        label
      )
    const count = el('div', { class: 'hint', role: 'status' })
    const target = () => (this.styleOptions().find(o => o[0] === f.style) || [])[2]
    const run = () => {
      const style = target()
      if (!style || !f.query.trim()) return null
      return TextScanner.applyStyleToMatches(docState.view.state, {
        query: f.query.trim(),
        style,
        word: f.word,
        atStart: f.atStart
      })
    }
    const preview = () => {
      const r = run()
      count.textContent = !r ? '' : r.n ? `יוחל על ${r.n} ${target().kind === 'char' ? 'מופעים' : 'פסקאות'}` : 'לא נמצא'
    }
    const apply = () => {
      const r = run()
      if (!r || !r.n) {
        services.toast('לא נמצא מקום להחיל עליו את הסגנון')
        return
      }
      docState.view.dispatch(r.tr.scrollIntoView())
      services.toast(`הסגנון הוחל על ${r.n} ${target().kind === 'char' ? 'מופעים' : 'פסקאות'} (Ctrl+Z מבטל)`)
      preview()
    }
    preview()
    const box = el(
      'details',
      { class: 'sty-find sp-find' },
      el('summary', {}, 'החלת סגנון לפי מילה'),
      q,
      s,
      el('div', { class: 'sty-opts' }, chk('atStart', 'רק בתחילת פסקה'), chk('word', 'מילה שלמה')),
      el('button', { class: 'btn pri sm', onclick: apply }, 'החלה'),
      count
    )
    box.open = !!userPrefs.prefs.styleFindOpen
    box.addEventListener('toggle', () => {
      userPrefs.prefs.styleFindOpen = box.open
      userPrefs.savePrefs()
    })
    return box
  }
}
