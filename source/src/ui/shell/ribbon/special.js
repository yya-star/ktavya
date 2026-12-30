import { wordCommandLimit } from '../../../commands/availability.js'
import { activeCommand, currentBlock, currentStyle } from './selection.js'
// פקדים מיוחדים (גופן, גודל, צבעים, סגנון...) ועדכון מצב הכפתורים
import { showSystemNotes } from '../notelist.js'
import { paragraphActions, measureGroup, updateParagraphControls } from './paragraph.js'
import { PRINT_TPL, PRINT_TPL_NAME, plPrintPages, BASIC_TPL, BASIC_TPL_NAME, plBasic } from '../../pages/printlayout.js'
import { el, HEADING_FORMATS } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { editorHooks } from '../../../ctx/editor.js'
import { events } from '../../../ctx/events.js'
import { fillMyOptions, currentTemplateKey } from '../../dialogs/mylayouts.js'
import { commands, runCommand, setMarkAttr, removeMarkType, setStyle, setHeadingDeco } from '../../../commands.js'
import { schema } from '../../../doc/schema.js'
import { fontSelect } from '../../../doc/fonts.js'
import { PAGE_FORMATS } from '../../../doc/pagenumbers.js'
import { fillStyleSelect } from '../../styles/stylelist.js'
import { HEADING_DECOS, pageSizes, templateList, BOOK_SPACING, bookSpacingOf } from '../../../doc/model.js'
import { menu } from '../../dom.js'
import { notesSideItem } from './notes-side.js'
import { officeLook, uiIcon } from '../../icons.js'
import { styleGallery } from './stylegallery.js'
import { officeRibbon } from './places.js'
import { selectedFont } from '../../fontselection.js'
import { sizeBox } from './sizebox.js'
import { headingNumberDialog } from '../../styles/headingnumber.js'
import { paintButton } from './paint.js'
import { highlighter } from '../../../commands/highlightpen.js'
import { textFxButton } from './textfx.js'
import { blocksButton, symbolsButton } from './typingtools.js'
import { headingButton } from './headingtools.js'
import { TORANI_TOOLS } from './toranitools.js'
import { updateChecks } from './checktools.js'
import { PICTURE_TOOLS } from './picturetools.js'
import { pageColorButton } from './pagecolor.js'
import { DESIGN_TOOLS } from './designtools.js'
import { HEADER_TOOLS } from './headertools.js'
import { showTableSize, tableSizeBox } from './tablesize.js'
import { showTableDesign, TABLE_TOOLS } from './tabledesign.js'
import { markShapes, shapeGallery } from './shapetools.js'
import { shownSystems } from '../../../doc/notetypes.js'
import { familiarUi } from '../visual-flags.js'
import { MARGIN_MENU, applyMarginPreset, marginPresetOf } from '../../dialogs/margins.js'

const densityButton = () => /** @type {HTMLButtonElement | null} */ (document.querySelector('[data-density]'))

export function special(kind, g) {
  if (TORANI_TOOLS[kind]) return TORANI_TOOLS[kind](g)
  if (PICTURE_TOOLS[kind]) return PICTURE_TOOLS[kind]()
  if (HEADER_TOOLS[kind]) return HEADER_TOOLS[kind]()
  if (kind === 'tablesize') return tableSizeBox()
  if (TABLE_TOOLS[kind]) return TABLE_TOOLS[kind]()
  if (DESIGN_TOOLS[kind]) return DESIGN_TOOLS[kind]()
  if (kind === 'paragraphActions') return paragraphActions()
  if (kind === 'measureGroup') return measureGroup()
  if (kind === 'hnum_button' || kind === 'hgallery_button')
    return headingButton(kind === 'hnum_button' ? 'hnum' : 'hgallery', name => special(name, g))
  const view = () => docState.activeView()
  if (kind === 'density') {
    const button = el(
      'button',
      {
        class: 'rb lblb' + (userPrefs.prefs.compactRibbon ? ' on' : ''),
        'aria-pressed': String(userPrefs.prefs.compactRibbon),
        title: 'החלפה בין סרגל קומפקטי לסרגל מרווח',
        onclick: () => {
          userPrefs.prefs.compactRibbon = !userPrefs.prefs.compactRibbon
          userPrefs.savePrefs()
          events.emit('ribbon')
          densityButton()?.focus()
        },
        'data-density': 'true'
      },
      el('span', { class: 'lbl' }, 'סרגל קומפקטי')
    )
    return button
  }
  if (kind === 'font') {
    // מוטמעים, עבריים, כל הגופנים המותקנים
    const s = fontSelect({ empty: 'גופן…', attrs: { class: 'rsel', title: 'גופן', 'data-k': 'font' } })
    if (officeRibbon(userPrefs.prefs)) {
      s.title = 'גופן (Ctrl+Shift+F)'
      s.setAttribute('aria-label', 'גופן')
      s.setAttribute('aria-keyshortcuts', 'Control+Shift+F')
    }
    s.addEventListener('change', () => {
      if (s.value) setMarkAttr(schema.marks.font, { family: s.value })
      else removeMarkType(schema.marks.font)
      view().focus()
    })
    return s
  }
  if (kind === 'size') {
    const office = officeRibbon(userPrefs.prefs)
    const box = sizeBox({
      office,
      apply: value => {
        const raw = String(value).trim().replace(',', '.')
        const v = office ? (/^(?:[0-9]+[.]?[0-9]*|[.][0-9]+)$/.test(raw) ? Number(raw) : NaN) : parseFloat(raw)
        if (!String(value).trim()) removeMarkType(schema.marks.size)
        else if (v >= 1 && v <= 400) setMarkAttr(schema.marks.size, { pt: Math.round(v * 2) / 2 })
        else {
          services.toast('גודל הגופן: מספר בין 1 ל־400 נקודות.')
          return false
        }
        view().focus()
        return true
      },
      cancel: () => view().focus()
    })
    return box
  }
  if (kind === 'color' || kind === 'highlight') return paintButton(kind)
  if (kind === 'textfx') return textFxButton()
  if (kind === 'symbols') return symbolsButton()
  if (kind === 'autotext') return blocksButton()
  if (kind === 'pagecolor') return pageColorButton()
  if (kind === 'lh') {
    // ריווח שורות ופסקה כמו ב־Word (יחיד, 1.15, 1.5, כפול…; רווח לפני/אחרי; אפשרויות)
    const b = officeLook()
      ? el(
          'button',
          { class: 'rb lblb has-menu ls-btn icon-only', title: 'ריווח שורות ופסקאות', 'data-k': 'lh' },
          el('span', { class: 'ic-s', html: uiIcon('spacing') }),
          el('span', { class: 'lbl' }, 'ריווח'),
          el('span', { class: 'mchev' }, '▾')
        )
      : el(
          'button',
          { class: 'rb lblb has-menu ls-btn', title: 'ריווח שורות ופסקאות', 'data-k': 'lh' },
          el('span', { class: 'lbl' }, '↕ ריווח ▾')
        )
    b.addEventListener('mousedown', e => e.preventDefault())
    const item = (id, label) => {
      const c = commands.get(id)
      if (!c || userPrefs.prefs.ribbon.hidden.includes(id)) return null
      const on = activeCommand(c, docState.view?.state)
      return {
        label: label || c.name.replace(/^ריווח שורות /, ''),
        checked: label ? undefined : on,
        title: c.desc || '',
        commandId: id,
        run: () => runCommand(id)
      }
    }
    const spaced = id => activeCommand(commands.get(id), docState.view?.state)
    b.addEventListener('click', () =>
      menu(
        b,
        [
          // הסדר של Word: הערכים, האפשרויות, והוספה או הסרה של הרווח לפני הפסקה ואחריה
          { label: 'ריווח שורות', cls: 'mhead' },
          ...['ls_1', 'ls_1_15', 'ls_1_5', 'ls_2', 'ls_2_5', 'ls_3', 'ls_style'].map(id => item(id)),
          '-',
          item('ls_options', 'אפשרויות מרווח שורות…'),
          '-',
          item('space_before', (spaced('space_before') ? 'הסרת' : 'הוספת') + ' רווח לפני הפסקה'),
          item('space_after', (spaced('space_after') ? 'הסרת' : 'הוספת') + ' רווח אחרי הפסקה'),
          item('space_none')
        ].filter(Boolean)
      )
    )
    return b
  }
  if (kind === 'shapegallery') return shapeGallery(() => special('template'))
  if (kind === 'styles' && officeLook()) return styleGallery()
  if (kind === 'styles' || kind === 'template') {
    const style = kind === 'styles'
    const label = style ? 'סגנון בגוף החיבור' : 'תבנית עמוד'
    const select = el('select', { class: 'rsel', 'aria-label': label, 'data-k': kind })
    // סגנונות – בשימוש במסמך / עוד סגנונות, שמות בעברית, תיאור בריחוף, ו"סגנון חדש מהפסקה"
    if (style) {
      fillStyleSelect(select)
      let last = null
      const refresh = () => {
        const v = select.value
        fillStyleSelect(select, v)
      }
      select.addEventListener('mousedown', refresh)
      select.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' && e.altKey) refresh()
      })
      select.addEventListener('focus', () => {
        last = select.value
      })
      select.onchange = () => {
        if (select.value === '__new') {
          select.value = last || ''
          runCommand('style_new')
          return
        }
        setStyle(select.value)
      }
    } else {
      if (!docState.meta?.word && !docState.meta?.leaflet)
        select.append(
          el('option', { value: PRINT_TPL }, PRINT_TPL_NAME),
          el('option', { value: BASIC_TPL }, BASIC_TPL_NAME)
        )
      for (const [id, name] of templateList().map(([k, v]) => [k, v.name]))
        select.append(el('option', { value: id }, name))
      fillMyOptions(select)
      select.value = plPrintPages() ? PRINT_TPL : plBasic() ? BASIC_TPL : currentTemplateKey(docState.meta) || 'mb'
      select.onchange = () => services.ui.setTemplate(select.value)
    }
    return el('label', { class: 'labeled-control' }, el('span', { class: 'lc-text' }, label), select)
  }
  if (kind === 'notes' || kind === 'notesbig') {
    const systems = docState.meta ? shownSystems(docState.meta) : []
    const picker = el('select', { 'aria-label': 'מערכת לביאור מהיר' })
    for (const sys of systems) picker.append(el('option', { value: sys.id }, sys.name))
    picker.value = systems.find(s => s.id === userPrefs.prefs.quickNoteSystem)?.id || systems[0]?.id || ''
    const add = el(
      'button',
      { class: 'rb lblb', disabled: !systems.length },
      familiarUi() ? 'הוספת הערה' : 'הוסף ביאור'
    )
    add.onmousedown = e => e.preventDefault()
    add.onclick = () => runCommand('note:' + picker.value)
    picker.onchange = () => {
      userPrefs.prefs.quickNoteSystem = picker.value
      userPrefs.savePrefs()
      add.focus()
    }
    const split = el('div', { class: 'note-split' }, add, picker)
    split.addEventListener('contextmenu', e => {
      e.preventDefault()
      menu({ x: e.clientX, y: e.clientY }, [
        { label: 'רשימת ביאורים במערכת שנבחרה', run: () => showSystemNotes(picker.value) },
        notesSideItem(),
        { label: 'התאמת הסרגל…', run: () => services.ui.settings('ui') }
      ])
    })
    return split
  }
  if (kind === 'hgallery') {
    const wrap = el('div', { class: 'hgal' })
    for (const [d, n] of Object.entries(HEADING_DECOS)) {
      const it = el(
        'div',
        { class: 'hgal-item ky-doc', title: 'עיצוב כותרת: ' + n + ' (לחיצה ימנית: קביעה כברירת מחדל לרמה)' },
        el('div', { class: 'hd deco-' + d, style: { fontSize: '12.5px' } }, n.split(' ')[0])
      )
      it.addEventListener('mousedown', e => e.preventDefault())
      it.addEventListener('click', () => setHeadingDeco(d))
      it.addEventListener('contextmenu', e => {
        e.preventDefault()
        menu(
          { x: e.clientX, y: e.clientY },
          [1, 2, 3, 4].map(l => ({
            label: 'ברירת מחדל לכותרות רמה ' + l,
            run: () => {
              docState.meta.styles.heading[l].deco = d
              editorHooks.metaChanged()
            }
          }))
        )
      })
      wrap.append(it)
    }
    return wrap
  }
  if (kind === 'hnum') {
    const wrap = el('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'auto auto auto auto',
        gap: '3px 5px',
        alignItems: 'center',
        fontSize: '11.5px'
      }
    })
    for (const l of [1, 2, 3, 4]) {
      const s = el('select', { class: 'rsel', style: { height: '22px', fontSize: '12px' } })
      for (const [k, f] of Object.entries(HEADING_FORMATS))
        if (k !== 'hier') s.append(el('option', { value: k }, f.name))
      s.value = docState.meta ? docState.meta.styles.heading[l].num : 'none'
      s.addEventListener('change', () => {
        if (s.value === 'custom')
          return headingNumberDialog(l, () => (s.value = docState.meta.styles.heading[l].num || 'none'))
        docState.meta.styles.heading[l].num = s.value
        editorHooks.metaChanged()
      })
      wrap.append(el('span', {}, 'רמה ' + l), s)
    }
    const hier = el(
      'label',
      { style: { gridColumn: 'span 4' } },
      el('input', {
        type: 'checkbox',
        checked: docState.meta && docState.meta.styles.headingNumbering.hier ? true : null,
        onchange: e => {
          docState.meta.styles.headingNumbering.hier = e.target.checked
          editorHooks.metaChanged()
        }
      }),
      ' מספור היררכי 1.1'
    )
    wrap.append(hier)
    return wrap
  }
  if (kind === 'pagesize') {
    const s = el('select', { class: 'rsel', title: 'גודל עמוד' })
    const sizes = pageSizes(docState.meta?.layout.page)
    for (const k of Object.keys(sizes)) s.append(el('option', { value: k }, k))
    s.append(el('option', { value: '…' }, 'גודל מותאם אישית…'))
    const page = docState.meta?.layout.page
    s.value = page?.size || 'A4'
    s.addEventListener('change', () => {
      if (!page || page !== docState.meta?.layout.page) return
      if (s.value === '…') {
        s.value = page.size
        runCommand('page_setup')
        return
      }
      const [w, h] = sizes[s.value]
      Object.assign(docState.meta.layout.page, { size: s.value, w, h })
      editorHooks.metaChanged()
    })
    return el('label', { class: 'lbl', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, 'עמוד', s)
  }
  if (kind === 'margins') {
    // כמו "שוליים" ב־Word: שוליים מוכנים, או חלון לשוליים מותאמים (ui/dialogs/margins.js)
    const s = el('select', { class: 'rsel', title: 'שוליים', 'aria-label': 'שוליים' })
    const cur = docState.meta ? marginPresetOf(docState.meta.layout.page) : ''
    for (const [n] of MARGIN_MENU) s.append(el('option', { value: n }, n))
    if (!cur) s.append(el('option', { value: '' }, 'מותאמים'))
    s.append(el('option', { value: '…' }, 'שוליים מותאמים…'))
    s.value = cur
    s.addEventListener('change', () => {
      if (s.value === '…') {
        s.value = cur
        runCommand('standard_page')
      } else applyMarginPreset(s.value)
    })
    return el('label', { class: 'lbl', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, 'שוליים', s)
  }
  if (kind === 'pagenum') {
    const s = el('select', { class: 'rsel', title: 'מספור עמודים' })
    for (const [k, n] of [
      ['bottom-center', 'מספר למטה במרכז'],
      ['bottom-outer', 'מספר למטה בצד החיצוני'],
      ['bottom-inner', 'מספר למטה בצד הפנימי'],
      ['top-center', 'מספר למעלה במרכז'],
      ['top-outer', 'מספר למעלה בצד החיצוני'],
      ['', 'ללא מספר']
    ])
      s.append(el('option', { value: k }, n))
    s.value = docState.meta ? docState.meta.layout.page.pageNum || '' : ''
    s.addEventListener('change', () => {
      docState.meta.layout.page.pageNum = s.value
      editorHooks.metaChanged()
    })
    const f = el('select', { class: 'rsel', title: 'סוג המספרים' })
    for (const [k, { name }] of Object.entries(PAGE_FORMATS)) f.append(el('option', { value: k }, name))
    f.value = docState.meta ? docState.meta.layout.page.pageNumFmt : 'heb'
    f.addEventListener('change', () => {
      docState.meta.layout.page.pageNumFmt = f.value
      editorHooks.metaChanged()
    })
    // קישוט למספר העמוד
    const o = el('select', { class: 'rsel', title: 'קישוט מספר העמוד' })
    for (const [k, n] of [
      ['', 'א'],
      ['dash', '– א –'],
      ['dots', '• א •'],
      ['diamond', '◆ א ◆'],
      ['leaf', '❦ א ❧'],
      ['star', '✶ א ✶'],
      ['tilde', '~ א ~'],
      ['paren', '(א)'],
      ['bracket', '[א]']
    ])
      o.append(el('option', { value: k }, n))
    o.value = docState.meta?.layout.page.pageNumOrn || ''
    o.addEventListener('change', () => {
      docState.meta.layout.page.pageNumOrn = o.value
      editorHooks.metaChanged()
    })
    return el('div', { style: { display: 'flex', gap: '3px' } }, s, f, o)
  }
  if (kind === 'header') {
    const s = el('select', { class: 'rsel', title: 'כותרת רצה' })
    for (const [k, n] of [
      ['auto', 'כותרת רצה: הפרק הנוכחי'],
      ['book', 'כותרת רצה: שם הספר / הפרק'],
      ['title', 'כותרת רצה: שם החיבור'],
      ['none', 'ללא כותרת רצה']
    ])
      s.append(el('option', { value: k }, n))
    const P = docState.meta ? docState.meta.layout.page : {}
    s.value = P.header === false ? 'none' : P.headerText || 'auto'
    s.addEventListener('change', () => {
      if (s.value === 'none') P.header = false
      else {
        P.header = true
        P.headerText = s.value
      }
      editorHooks.metaChanged()
    })
    return s
  }
  if (kind === 'bookspacing') {
    // ריווח הספר (גוף, ביאורים ומדורים) בבחירה אחת
    const s = el('select', {
      class: 'rsel',
      title: 'ריווח השורות והפסקאות של כל החיבור (הסגנונות והמדורים)',
      'data-k': 'bookspacing'
    })
    const cur = docState.meta ? bookSpacingOf(docState.meta) : 'sefer'
    if (!cur) s.append(el('option', { value: '' }, 'ריווח: מותאם אישית'))
    for (const [k, v] of Object.entries(BOOK_SPACING)) s.append(el('option', { value: k }, 'ריווח: ' + v.name))
    s.append(el('option', { value: 'own' }, 'התאמה אישית: שורות, מילים ופסקאות…'))
    s.value = cur
    s.addEventListener('change', () => {
      if (s.value === 'own') {
        s.value = cur
        runCommand('format_by_type')
      } else if (s.value) runCommand('book_spacing_' + s.value)
    })
    return s
  }
  if (kind === 'profile') {
    const s = el('select', { class: 'rsel', title: 'פרופיל הפקה – אילו מדורים יוצגו' })
    for (const p of docState.meta ? docState.meta.profiles : [])
      s.append(el('option', { value: p.id }, 'פרופיל: ' + p.name))
    s.value = docState.meta ? docState.meta.profile : 'full'
    s.addEventListener('change', () => {
      docState.meta.profile = s.value
      editorHooks.metaChanged()
    })
    return s
  }
  if (kind === 'theme') {
    const s = el('select', { class: 'rsel', title: 'ערכת צבעים' })
    for (const [k, n] of [
      ['light', 'בהיר'],
      ['sepia', 'קלף'],
      ['dark', 'כהה']
    ])
      s.append(el('option', { value: k }, 'ערכה: ' + n))
    s.value = userPrefs.prefs.theme
    s.addEventListener('change', () => {
      userPrefs.prefs.theme = s.value
      userPrefs.savePrefs()
      services.applyTheme()
    })
    return s
  }
  return null
}

export function updateActive() {
  updateParagraphControls()
  const v = docState.view
  if (!v) return
  const state = docState.activeView().state
  /** @type {NodeListOf<HTMLElement>} */
  const commandButtons = document.querySelectorAll(':is(.ribbon, .minibar) [data-cmd]')
  commandButtons.forEach(b => {
    const c = commands.get(b.dataset.cmd)
    if (c && b.classList.contains('rb')) {
      const limit = wordCommandLimit(c.id, docState)
      if (limit && !b.dataset.originalTitle) b.dataset.originalTitle = b.title
      if (limit) b.title = limit
      else if (b.dataset.originalTitle) {
        b.title = b.dataset.originalTitle
        delete b.dataset.originalTitle
      }
      b.classList.toggle('studio-limited', !!limit)
    }
    if (c && c.active && !b.dataset.check) {
      try {
        const on = !!c.active(c.group === 'פסקה' || c.group === 'ליטוש' ? v.state : state)
        b.classList.toggle('on', on)
        b.setAttribute('aria-pressed', String(on))
      } catch (e) {}
    }
  })
  for (const b of document.querySelectorAll('[data-paint=highlight]'))
    b.setAttribute('aria-pressed', String(!!highlighter.on))
  markShapes()
  updateChecks()
  showTableSize()
  showTableDesign()
  // סגנון פסקה נוכחי
  const block = currentBlock()
  const cur = currentStyle(block)
  /** @type {NodeListOf<HTMLElement>} */
  const styleButtons = document.querySelectorAll(':is(.ribbon, .minibar) [data-style]')
  styleButtons.forEach(b => b.classList.toggle('on', b.dataset.style === cur))
  /** @type {NodeListOf<HTMLSelectElement>} */
  const stylePickers = document.querySelectorAll(':is(.ribbon, .minibar) select[data-k=styles]')
  stylePickers.forEach(s => {
    s.value = cur || ''
    s.disabled = !!docState.activeInner
  })
  // גופן וגודל נוכחיים
  if (!document.querySelector(':is(.ribbon, .minibar) :is([data-k=font], [data-k=size])')) return
  const office = officeRibbon(userPrefs.prefs)
  const { family, pt } = selectedFont(state, block, office)
  /** @type {NodeListOf<HTMLSelectElement>} */
  const fontPickers = document.querySelectorAll(':is(.ribbon, .minibar) select[data-k=font]')
  fontPickers.forEach(s => {
    if (family && ![...s.options].some(o => o.value === family)) s.append(el('option', { value: family }, family))
    s.value = family
    if (office && !family) s.selectedIndex = -1
  })
  /** @type {NodeListOf<HTMLInputElement>} */
  const sizeFields = document.querySelectorAll(':is(.ribbon, .minibar) [data-k=size]')
  sizeFields.forEach(s => {
    s.dataset.currentSize = String(pt)
    if (s !== document.activeElement) s.value = String(pt)
  })
}
