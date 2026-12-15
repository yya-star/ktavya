// הגדרות › ממשק וסרגל › התאמת הסרגל (הוצא מ־ui.js ועוצב מחדש)
// עיצוב אישי מלא – לשוניות (הוספה, שם, הסתרה, סדר), קבוצות (הוספה, שם, העברה ללשונית), כפתורים ותפריטים נפתחים
// (גרירה בין קבוצות ותפריטים, שם, סמל, גודל, פירוק תפריט), איפוס, ייצוא וייבוא, וערכות עיצוב שמורות.
// המודל – ui/shell/ribbon/custom.js. ערכות העיצוב – ribbonsets.js.
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { makeSortable, makeShared, moveItem } from '../../sortable.js'
import { commands } from '../../../commands.js'
import { cmdIcon } from '../../icons.js'
import { scope } from '../controls.js'
import { moduleOn } from '../../../app/modules.js'
import { confirmDlg, promptDlg, toast } from '../../dom.js'
import * as C from '../../shell/ribbon/custom.js'
import { cmdName, editCommandDlg, editMenuDlg, moveDlg, pickCommand } from '../uicust.js'
import { ribbonSets } from './ribbonsets.js'

let curTab = null // הלשונית שמוצגת (נשמרת בין ציורים)
const opened = new Set() // קבוצות פתוחות באקורדיון

const SPECIAL = {
  font: 'בורר גופן',
  size: 'בורר גודל',
  color: 'צבע טקסט',
  highlight: 'סימון',
  styles: 'סגנונות',
  lh: 'ריווח שורות',
  notes: 'כפתורי ביאורים',
  notesbig: 'כפתורי ביאורים',
  template: 'תבנית עימוד',
  hgallery: 'גלריית כותרות',
  hnum: 'מספור כותרות',
  header: 'כותרת עליונה',
  pagenum: 'מספרי עמודים',
  pagesize: 'גודל עמוד',
  bookspacing: 'ריווח הספר',
  density: 'צפיפות',
  theme: 'ערכת צבעים',
  profile: 'פרופיל'
}
const tokName = tok =>
  tok === '|' || tok === '-'
    ? '— קו מפריד —'
    : tok.startsWith('@')
      ? (SPECIAL[tok.slice(1)] || tok.slice(1)) + ' (פקד מיוחד)'
      : cmdName(tok.split(':')[0])
const SIZE = { big: 'גדול', lbl: 'קטן', '': 'סמל' }

export function ribbonCustomizer(c, redraw) {
  const p = userPrefs.prefs
  const save = () => {
    C.saveCustom()
    redraw()
  }
  const toggleHidden = (id, hide) => {
    p.ribbon.hidden = p.ribbon.hidden.filter(x => x !== id)
    if (hide) p.ribbon.hidden.push(id)
    save()
  }
  const cu = C.custom()
  const tabs = C.effectiveTabs().filter(t => t.id !== 'leaflet' || moduleOn('leaflet')) // לשונית העלון רק כשהמודול פעיל
  if (!tabs.some(t => t.id === curTab)) curTab = tabs[0]?.id

  c.append(el('h4', { style: { margin: '12px 0 6px' } }, 'התאמת הסרגל ', scope('me')))
  c.append(
    el(
      'div',
      { class: 'hint' },
      'אפשר להוסיף לשוניות, קבוצות ותפריטים נפתחים, לגרור כפתורים בין קבוצות ותפריטים, ולשנות לכל כפתור שם, סמל וגודל. לחיצה ימנית על כפתור בסרגל מציעה את אותן פעולות. "איפוס" מחזיר את הסרגל המקורי.'
    )
  )
  ribbonSets(c, save)

  // לשוניות: גרירה לסידור, לשונית מוסתרת מעומעמת
  const strip = el(
    'div',
    { class: 'rc-tabs', role: 'tablist' },
    ...tabs.map(t =>
      el(
        'button',
        {
          class: 'rc-tab' + (t.id === curTab ? ' active' : '') + (t.hidden ? ' off' : ''),
          role: 'tab',
          'data-tab': t.id,
          'aria-selected': String(t.id === curTab),
          onclick: () => {
            curTab = t.id
            redraw()
          }
        },
        t.name
      )
    )
  )
  makeSortable(strip, {
    draggable: '.rc-tab:not(.rc-add)',
    onMove: (a, b) => {
      const ids = tabs.map(t => t.id)
      moveItem(ids, a, b)
      cu.tabOrder = [
        ...ids,
        ...C.effectiveTabs()
          .map(t => t.id)
          .filter(x => !ids.includes(x))
      ]
      save()
    }
  })
  strip.append(
    el(
      'button',
      {
        class: 'rc-tab rc-add',
        title: 'לשונית חדשה',
        onclick: async () => {
          const n = await promptDlg('לשונית חדשה', 'שם הלשונית', 'שלי')
          if (n) {
            curTab = C.addTab(n.trim())
            save()
          }
        }
      },
      '+ לשונית'
    )
  )
  c.append(strip)

  const t = tabs.find(x => x.id === curTab)
  if (!t) return
  const ct = cu.tabs[t.id] || {}
  c.append(
    el(
      'div',
      { class: 'rc-tabbar' },
      el(
        'label',
        {},
        'שם: ',
        el('input', {
          type: 'text',
          class: 'rc-tabname',
          value: t.name,
          onchange: e => {
            const v = e.target.value.trim()
            cu.tabs[t.id] = { ...ct, name: v || undefined }
            if (!v) delete cu.tabs[t.id].name
            save()
          }
        })
      ),
      el(
        'label',
        {},
        el('input', {
          type: 'checkbox',
          checked: t.hidden ? null : true,
          onchange: e => {
            cu.tabs[t.id] = { ...ct, hidden: !e.target.checked }
            save()
          }
        }),
        ' מוצגת'
      ),
      el(
        'button',
        {
          class: 'btn sm',
          onclick: async () => {
            const n = await promptDlg('קבוצה חדשה', 'שם הקבוצה', 'קבוצה')
            if (n) {
              opened.add(C.addGroup(t.id, n.trim()))
              save()
            }
          }
        },
        '+ קבוצה'
      ),
      t.user
        ? el(
            'button',
            {
              class: 'btn sm danger',
              onclick: async () => {
                if (
                  await confirmDlg(
                    'מחיקת לשונית',
                    'למחוק את הלשונית "' + t.name + '"? הקבוצות המקוריות שבה יחזרו למקומן.',
                    'מחיקה',
                    true
                  )
                ) {
                  C.removeTab(t.id)
                  curTab = null
                  save()
                }
              }
            },
            'מחיקת הלשונית'
          )
        : el(
            'button',
            {
              class: 'btn sm',
              onclick: () => {
                C.resetTab(t.id)
                save()
              }
            },
            'איפוס הלשונית'
          )
    )
  )

  // קבוצות: אקורדיון, גרירה לסידור
  const order = (p.ribbon.order[t.id] =
    p.ribbon.order[t.id] && p.ribbon.order[t.id].length ? p.ribbon.order[t.id] : t.groups.map(g => g.id))
  const gs = [...t.groups].sort((a, b) => {
    const ia = order.indexOf(a.id),
      ib = order.indexOf(b.id)
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)
  })
  const box = el('div', { class: 'rc-acc' })
  makeSortable(box, {
    handle: '.rc-ghandle',
    draggable: '.rc-grp',
    onMove: (a, b) => {
      const ids = gs.map(g => g.id)
      moveItem(ids, a, b)
      order.splice(0, order.length, ...ids)
      save()
    }
  })
  const allTabs = C.effectiveTabs()
  gs.forEach((g, gi) => {
    const toks = C.groupTokens(g.id),
      hidden = p.ribbon.hidden.includes(g.id),
      open = opened.has(g.id)
    const head = el(
      'div',
      { class: 'rc-head' },
      el('span', { class: 'sc-drag rc-ghandle', title: 'גרירה לשינוי הסדר' }, '⠿'),
      el('input', {
        type: 'checkbox',
        'aria-label': 'הצגת הקבוצה ' + g.name,
        checked: hidden ? null : true,
        onchange: e => toggleHidden(g.id, !e.target.checked)
      }),
      el(
        'button',
        {
          class: 'rc-name',
          'aria-expanded': String(open),
          onclick: () => {
            open ? opened.delete(g.id) : opened.add(g.id)
            redraw()
          }
        },
        el('span', { class: 'rc-caret' }, open ? '▾' : '◂'),
        g.name,
        el('small', {}, ` ${toks.filter(x => x !== '|').length}`)
      ),
      el(
        'button',
        {
          class: 'btn sm',
          title: 'שינוי שם הקבוצה',
          onclick: async () => {
            const n = await promptDlg('שם הקבוצה', 'שם', g.name)
            if (n != null) {
              const cg = (cu.groups[g.id] = cu.groups[g.id] || {})
              if (n.trim()) cg.name = n.trim()
              else delete cg.name
              save()
            }
          }
        },
        '✎'
      ),
      el(
        'select',
        {
          class: 'rc-gtab',
          title: 'העברת הקבוצה ללשונית אחרת',
          'aria-label': 'לשונית',
          onchange: e => {
            ;(cu.groups[g.id] = cu.groups[g.id] || {}).tab = e.target.value
            save()
          }
        },
        ...allTabs.map(x => el('option', { value: x.id, selected: x.id === t.id ? true : null }, x.name))
      ),
      el(
        'button',
        {
          class: 'btn sm',
          title: 'הזזה למעלה',
          disabled: gi ? null : true,
          onclick: () => {
            const ids = gs.map(g => g.id)
            moveItem(ids, gi, gi - 1)
            order.splice(0, order.length, ...ids)
            save()
          }
        },
        '▲'
      ),
      g.user
        ? el(
            'button',
            {
              class: 'btn sm danger',
              title: 'מחיקת הקבוצה',
              onclick: () => {
                C.removeGroup(g.id)
                save()
              }
            },
            '✕'
          )
        : null
    )
    const grp = el('div', { class: 'rc-grp' + (hidden ? ' off' : ''), 'data-g': g.id }, head)
    if (open) grp.append(groupBody(g, toks))
    box.append(grp)
  })
  c.append(box)

  // רשימת הכפתורים של קבוצה (פתוחה), עם תפריטים נפתחים בתוכה
  function groupBody(g, toks) {
    const list = el('div', { class: 'rc-ilist', 'data-kind': 'group', 'data-id': g.id })
    toks.forEach((tok, ti) => {
      const key = C.keyOf(tok)
      if (tok.startsWith('m:')) {
        list.append(menuRow(g, tok.slice(2)))
        return
      }
      const id = key,
        cmd = commands.get(id),
        isCmd = !tok.startsWith('@') && tok !== '|'
      const lab = isCmd ? C.labelOf(id) : {}
      list.append(
        el(
          'div',
          {
            class: 'rc-it' + (isCmd && p.ribbon.hidden.includes(id) ? ' off' : '') + (isCmd && !cmd ? ' gone' : ''),
            'data-key': key
          },
          el('span', { class: 'sc-drag', title: 'גרירה – גם לקבוצה או לתפריט אחר' }, '⠿'),
          isCmd
            ? el('input', {
                type: 'checkbox',
                title: 'מוצג',
                checked: p.ribbon.hidden.includes(id) ? null : true,
                onchange: e => toggleHidden(id, !e.target.checked)
              })
            : el('span', { class: 'rc-sp' }),
          el('span', { class: 'rc-ic', html: isCmd ? (lab.icon ? C.iconHtml(lab.icon) : cmdIcon(cmd)) : '' }),
          el('span', { class: 'rc-nm' }, tokName(tok)),
          isCmd ? el('small', { class: 'rc-sz' }, SIZE[tok.split(':')[1] || ''] || '') : null,
          isCmd && cmd
            ? el('button', { class: 'btn sm', title: 'שם, סמל וגודל', onclick: () => editCommandDlg(id, g.id) }, '✎')
            : null,
          tok !== '|'
            ? el(
                'button',
                { class: 'btn sm', title: 'העברה לקבוצה או לתפריט אחר', onclick: () => moveDlg(key, tokName(tok)) },
                '⇄'
              )
            : null,
          el(
            'button',
            {
              class: 'btn sm danger',
              title: 'הסרה מהקבוצה',
              onclick: () => {
                C.takeOut({ kind: 'group', id: g.id, index: ti })
                save()
              }
            },
            '✕'
          )
        )
      )
    })
    makeShared(list, { group: 'rc-items', handle: '.sc-drag', onEnd: dropped })
    return el(
      'div',
      { class: 'rc-gbody' },
      list,
      el(
        'div',
        { class: 'rc-adds' },
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () =>
              pickCommand('הוספת פקודה לקבוצה "' + g.name + '"', id => {
                C.touchGroup(g.id).items.push(id + ':lbl')
                save()
              })
          },
          '+ פקודה'
        ),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: async () => {
              const n = await promptDlg('תפריט נפתח חדש', 'שם התפריט', 'תפריט')
              if (n) {
                C.addMenu(g.id, n.trim())
                save()
              }
            }
          },
          '+ תפריט נפתח'
        ),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              C.touchGroup(g.id).items.push('|')
              save()
            }
          },
          '+ קו מפריד'
        )
      )
    )
  }

  function menuRow(g, mid) {
    const m = C.menuObject(mid)
    const items = el('div', { class: 'rc-ilist rc-mlist', 'data-kind': 'menu', 'data-id': mid })
    m.items.forEach((id, i) => {
      const cmd = commands.get(id),
        lab = id === '-' ? {} : C.labelOf(id)
      items.append(
        el(
          'div',
          { class: 'rc-it' + (id !== '-' && !cmd ? ' gone' : ''), 'data-key': id },
          el('span', { class: 'sc-drag', title: 'גרירה – גם החוצה לקבוצה' }, '⠿'),
          el('span', { class: 'rc-ic', html: id === '-' ? '' : lab.icon ? C.iconHtml(lab.icon) : cmdIcon(cmd) }),
          el('span', { class: 'rc-nm' }, tokName(id)),
          cmd ? el('button', { class: 'btn sm', title: 'שם וסמל', onclick: () => editCommandDlg(id) }, '✎') : null,
          id !== '-'
            ? el('button', { class: 'btn sm', title: 'העברה', onclick: () => moveDlg(id, tokName(id)) }, '⇄')
            : null,
          el(
            'button',
            {
              class: 'btn sm danger',
              title: 'הסרה מהתפריט',
              onclick: () => {
                C.touchMenu(mid).items.splice(i, 1)
                save()
              }
            },
            '✕'
          )
        )
      )
    })
    makeShared(items, { group: 'rc-items', handle: '.sc-drag', onEnd: dropped })
    return el(
      'div',
      { class: 'rc-it rc-menu', 'data-key': 'm:' + mid },
      el(
        'div',
        { class: 'rc-mhead' },
        el('span', { class: 'sc-drag', title: 'גרירה' }, '⠿'),
        el('span', { class: 'rc-sp' }),
        el('span', { class: 'rc-ic', html: C.iconHtml(m.icon) || '▾' }),
        el('span', { class: 'rc-nm' }, m.menu + ' ▾ ', el('small', {}, '(תפריט נפתח)')),
        el('button', { class: 'btn sm', title: 'שם, סמל וגודל', onclick: () => editMenuDlg(mid) }, '✎'),
        el(
          'button',
          {
            class: 'btn sm',
            title: 'פירוק: כל הפקודות שבתפריט יוצאות לכפתורים בקבוצה',
            onclick: () => {
              C.explodeMenu(g.id, mid)
              save()
            }
          },
          'פירוק'
        ),
        el('button', { class: 'btn sm', title: 'העברה לקבוצה אחרת', onclick: () => moveDlg('m:' + mid, m.menu) }, '⇄'),
        el(
          'button',
          {
            class: 'btn sm danger',
            title: 'הסרת התפריט מהקבוצה',
            onclick: () => {
              const g2 = C.touchGroup(g.id),
                i = g2.items.indexOf('m:' + mid)
              if (i >= 0) g2.items.splice(i, 1)
              save()
            }
          },
          '✕'
        )
      ),
      items,
      el(
        'div',
        { class: 'rc-adds' },
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () =>
              pickCommand('הוספת פקודה לתפריט "' + m.menu + '"', id => {
                C.touchMenu(mid).items.push(id)
                save()
              })
          },
          '+ פקודה לתפריט'
        ),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              C.touchMenu(mid).items.push('-')
              save()
            }
          },
          '+ קו'
        )
      )
    )
  }

  // סוף גרירה: באותה רשימה – סידור; לרשימה אחרת – העברה (מתפריט לקבוצה הכפתור יוצא עם שם)
  function dropped(e) {
    const from = e.from.dataset,
      to = e.to.dataset,
      key = e.item.dataset.key
    if (from.kind === to.kind && from.id === to.id) {
      if (e.oldIndex === e.newIndex) return
      const arr = from.kind === 'group' ? C.touchGroup(from.id).items : C.touchMenu(from.id).items
      moveItem(arr, e.oldIndex, e.newIndex)
      save()
      return
    }
    if (to.kind === 'menu' && (key.startsWith('@') || key.startsWith('m:'))) {
      toast(
        key.startsWith('@')
          ? 'פקד מיוחד לא נכנס לתפריט נפתח'
          : 'תפריט לא נכנס לתוך תפריט. אפשר לפרק אותו ואז לגרור את הפקודות.'
      )
      redraw()
      return
    }
    let tok = C.takeOut({ kind: from.kind, id: from.id, index: e.oldIndex })
    if (tok == null) {
      redraw()
      return
    }
    if (from.kind === 'menu') tok = tok === '-' ? '|' : tok + ':lbl'
    C.putIn(to.kind, to.id, e.newIndex, tok)
    save()
  }

  // איפוס, ייצוא וייבוא
  c.append(
    el(
      'div',
      { class: 'rc-foot' },
      el(
        'button',
        {
          class: 'btn',
          onclick: async () => {
            if (
              await confirmDlg(
                'איפוס הממשק',
                'להחזיר את כל הסרגל וסרגל הגישה המהירה למצב המקורי? כל ההתאמות יימחקו (ערכות העיצוב השמורות נשארות).',
                'איפוס',
                true
              )
            ) {
              C.resetAll()
              delete p.qa
              curTab = null
              save()
            }
          }
        },
        'איפוס כל הממשק לברירת המחדל'
      ),
      el(
        'button',
        {
          class: 'btn',
          onclick: () => {
            const blob = new Blob([JSON.stringify(C.exportData(), null, 1)], { type: 'application/json' })
            const a = el('a', { href: URL.createObjectURL(blob), download: 'ktavya-interface.json' })
            document.body.append(a)
            a.click()
            a.remove()
          }
        },
        'ייצוא העיצוב לקובץ'
      ),
      el(
        'button',
        {
          class: 'btn',
          onclick: () => {
            const inp = el('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } })
            inp.onchange = async () => {
              try {
                C.importData(JSON.parse(await inp.files[0].text()))
                curTab = null
                save()
                toast('עיצוב הממשק נטען')
              } catch (err) {
                toast(err.message || 'הקובץ לא נקרא')
              }
              inp.remove()
            }
            document.body.append(inp)
            inp.click()
          }
        },
        'ייבוא עיצוב מקובץ'
      )
    )
  )
}
