// "הגדרות עימוד": כל מה שקובע איך הספר נראה, בחלון אחד לפי נושאים, ולידו ציור של שני עמודים שמתעדכן מיד.
// השורות עצמן הן של הגדרות › עימוד ומדורים (settings/layout.js), ולכן החיפוש בהגדרות מוצא אותן גם שם.
import { el } from '../../util.js'
import { officeRibbon } from '../shell/ribbon/places.js'
import { appendLayoutRows, lockRows } from './settings/layoutgroups.js'
import { layoutModeRows } from './settings/write.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { templateLayout } from '../../doc/model.js'
import { runCommand } from '../../commands.js'
import { dialog } from '../dom.js'
import { plBasic, plPrintPages } from '../pages/printlayout.js'
import { PAGE_SHAPES, shapeCards } from '../shell/pageshapes.js'
import { currentShape, TEMPLATE_SHAPES } from '../shell/ribbon/shapetools.js'
import { layoutSketch } from './layoutsketch.js'
import { myLayoutCards } from './mylayouts.js'
import { enginePicker, layoutRows } from './settings/layout.js'
import { noteSections } from './settings/noteSections.js'
import { productionProfiles } from './settings/productionProfiles.js'
import { settingsRollback } from './settings.js'

const TOPICS = [
  ['shape', 'צורת הדף', 'רגיל, משנה ברורה, גמרא', 'בוחרים איך הדף בנוי. הטקסט וההערות לא משתנים.'],
  ['page', 'העמוד', 'גודל, שוליים, כריכה', 'גודל הדף והרווח שמסביב לטקסט.'],
  ['heads', 'כותרות ומספרי עמודים', 'מה כתוב למעלה ולמטה', 'מספר העמוד, והשורה שבראש כל עמוד.'],
  ['text', 'הטקסט והפרקים', 'טורים, פתיחת פרק', 'טורים, ואיפה מתחיל פרק חדש.'],
  ['notes', 'ההערות בדף', 'רווח, קו מפריד, כותרות צד', 'הרווח והמפריד בין הטקסט להערות.'],
  ['sections', 'מדורים', 'איפה כל סוג הערה עומד', 'מדור הוא המקום בדף שבו עומדות ההערות מאותו סוג.'],
  ['output', 'הפקה', 'פרופילים ומנוע העימוד', 'מה יוצג ויודפס, ובאיזה מנוע נעשה העימוד.']
]
// הנושא שהיה פתוח בפעם הקודמת, עד סגירת התוכנה
let last = 'shape'

export function layoutSettingsDialog(topic = last) {
  const { meta } = docState
  if (!meta) return null
  const organized = userPrefs.prefs.visualSettings !== false && officeRibbon(userPrefs.prefs)
  let tab = TOPICS.some(t => t[0] === topic) ? topic : 'shape'
  const rollback = settingsRollback(meta, true),
    engine = userPrefs.prefs.layoutEngine,
    newDocLayout = userPrefs.prefs.newDocLayout
  const nav = el('div', { class: 'set-nav', role: 'tablist', 'aria-label': 'נושאי העימוד' }),
    content = el('div', { class: 'set-content' }),
    preview = el('div', { class: 'ly-preview' }),
    grid = el('div', { class: 'set-grid ly-grid' }, nav, content, preview)
  let previewOn = organized ? matchMedia('(min-width: 1001px)').matches : true
  const picker =
    organized &&
    el(
      'select',
      { class: 'ly-topic-select', 'aria-label': 'נושאי העימוד' },
      ...TOPICS.map(([id, name]) => el('option', { value: id }, name))
    )
  const previewToggle =
    organized &&
    el('button', {
      class: 'btn ly-preview-toggle',
      type: 'button',
      onclick: () => {
        previewOn = !previewOn
        updatePreview()
      }
    })
  const modeLabel = organized && el('span', { class: 'ly-current' })
  const updatePreview = () => {
    if (!organized) return
    grid.classList.toggle('ly-preview-off', !previewOn)
    preview.hidden = !previewOn
    previewToggle.setAttribute('aria-pressed', String(previewOn))
    previewToggle.textContent = previewOn ? 'הסתרת המחשת הדף' : 'הצגת המחשת הדף'
    if (previewOn) drawPreview()
  }
  if (organized) {
    picker.onchange = () => open(picker.value)
    grid.prepend(el('div', { class: 'ly-toolbar' }, picker, modeLabel, previewToggle))
  }
  const nameOf = sec =>
    sec.title || (sec.systems || []).map(id => meta.systems.find(s => s.id === id)?.name).join(', ') || 'מדור'
  const colorOf = sec => meta.systems.find(s => sec.systems?.includes(s.id))?.color || ''
  // מסמך רגיל לא משתמש במדורים של התבנית ששמורה בחיבור, ולכן מצויר לפי העימוד הרגיל
  const isPlain = () => plPrintPages(meta) || plBasic(meta)
  const template = () => (isPlain() ? 'regular' : meta.layout.template)
  const plainSections = () => {
    const torani = meta.systems.filter(s => ['main', 'ext', 'source'].includes(s.role)).map(s => s.id)
    return templateLayout('regular', meta.systems).sections.filter(s => !s.systems?.some(id => torani.includes(id)))
  }
  const drawPreview = () => {
    const layout = isPlain() ? { ...meta.layout, template: 'regular', sections: plainSections() } : meta.layout
    if (organized) {
      modeLabel.textContent =
        PAGE_SHAPES.find(s => s.id === currentShape(meta))?.name || (meta.layout.mine ? 'תבנית אישית' : 'טקסט מקביל')
      if (!previewOn) return
    }
    preview.replaceChildren(el('strong', {}, 'שני עמודים זה מול זה'), layoutSketch(layout, nameOf, colorOf))
  }
  let relock = () => {}
  const changed = () => {
    editorHooks.metaChanged()
    drawPreview()
    relock()
  }
  const ctx = { meta, changed, ux: true, organized }

  function shapeTopic(body, rows) {
    const pick = id => {
      services.ui.setPageShape(id)
      draw()
    }
    const cards = shapeCards(pick, TEMPLATE_SHAPES),
      current = currentShape(meta)
    for (const card of cards) {
      const on = card.dataset.shape === current
      card.classList.toggle('on', on)
      card.setAttribute('aria-pressed', String(on))
    }
    const parallel = el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        'aria-pressed': String(current === 'parallel'),
        onclick: () => {
          services.ui.setTemplate('parallel')
          draw()
        }
      },
      'טקסט מקביל: ההערה הראשונה מול הטקסט'
    )
    const mine = el(
      'div',
      {},
      myLayoutCards(meta, key => services.ui.setTemplate(key), draw)
    )
    const fits = r => !r.only || r.only.includes(template())
    const create = el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        onclick: () => {
          d.close()
          runCommand('layout_wizard')
        }
      },
      'יצירת תבנית משלי…'
    )
    body.append(el('div', { class: 'ss-shapes' }, ...cards))
    body.append(
      el(
        'div',
        { class: 'frm' },
        ...layoutModeRows({
          meta,
          ux: true,
          changed: () => {
            changed()
            draw()
          }
        })
      )
    )
    if (organized) {
      body.append(
        el(
          'details',
          { class: 'ly-more ly-other-templates' },
          el('summary', {}, 'תבניות אישיות וצורות נוספות'),
          el('div', { class: 'ly-actions' }, parallel, create),
          mine
        )
      )
    } else body.append(el('p', {}, parallel, ' ', create), mine)
    const own = rows.filter(fits),
      others = rows.filter(r => !fits(r))
    const name = PAGE_SHAPES.find(s => s.id === current)?.name
    if (own.length)
      body.append(
        el('h4', {}, name ? 'התאמות ל"' + name + '"' : 'התאמות לצורה הזאת'),
        el('div', { class: 'frm' }, ...own.flatMap(r => r.nodes))
      )
    if (others.length)
      body.append(
        el(
          'details',
          { class: 'ly-more' },
          el('summary', {}, 'הגדרות של צורות דף אחרות'),
          el('div', { class: 'frm' }, ...others.flatMap(r => r.nodes))
        )
      )
  }

  const builders = {
    shape: shapeTopic,
    sections: body => {
      if (isPlain())
        body.append(
          el('p', { class: 'ly-note' }, 'הדף עכשיו רגיל. המדורים ישפיעו כשתבחרו צורת דף אחרת, למשל משנה ברורה.')
        )
      noteSections(body, draw, ctx)
    },
    output: body => {
      productionProfiles(body, draw, ctx)
      body.append(el('h4', {}, 'מנוע העימוד'), ...enginePicker(changed, draw))
    }
  }
  const plain = (body, rows) => appendLayoutRows(body, rows, template(), organized)

  function open(id) {
    tab = last = id
    draw()
    content.scrollTop = 0
  }
  function draw() {
    const y = content.scrollTop
    if (organized) picker.value = tab
    nav.replaceChildren(
      ...TOPICS.map(([id, name, sub]) =>
        el(
          'button',
          {
            type: 'button',
            class: 'tab2' + (id === tab ? ' active' : ''),
            role: 'tab',
            'aria-selected': String(id === tab),
            tabindex: id === tab ? '0' : '-1',
            'data-sub': sub,
            'data-topic': id,
            onclick: () => open(id)
          },
          name
        )
      )
    )
    const [, name, , about] = TOPICS.find(t => t[0] === tab),
      body = el('div', { class: 'set-topic' }),
      rows = layoutRows(ctx, draw).filter(r => r.topic === tab)
    relock = lockRows(rows, meta)
    ;(builders[tab] || plain)(body, rows)
    content.replaceChildren(el('h2', { class: 'set-title' }, name), el('p', { class: 'set-about' }, about), body)
    grid.classList.toggle('ly-wide', tab === 'sections')
    content.scrollTop = y
    if (organized) updatePreview()
    else drawPreview()
    if (organized && !previewOn) drawPreview()
  }
  nav.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step && !['Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const i = TOPICS.findIndex(t => t[0] === tab)
    open(
      TOPICS[e.key === 'Home' ? 0 : e.key === 'End' ? TOPICS.length - 1 : (i + step + TOPICS.length) % TOPICS.length][0]
    )
    nav.querySelector('.active').focus()
  })
  draw()

  const d = dialog({
    title: 'הגדרות עימוד',
    size: 'settings layout-dlg' + (organized ? ' layout-settings-modern' : ''),
    focus: () => (organized && matchMedia('(max-width: 820px)').matches ? picker : nav.querySelector('.active')),
    body: grid,
    buttons: [
      { label: 'סיום', cls: 'pri' },
      {
        label: 'שחזור המצב בפתיחה',
        click: () => {
          rollback()
          userPrefs.prefs.layoutEngine = engine
          userPrefs.prefs.newDocLayout = newDocLayout
          userPrefs.savePrefs()
          editorHooks.metaChanged()
        }
      }
    ]
  })
  d.box.querySelector('h2').after(el('span', { class: 'set-live-info' }, ' · השינויים חלים מיד'))
  return d
}
