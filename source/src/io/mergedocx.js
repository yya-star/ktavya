// @ts-check
// איחוד כמה מסמכי Word לחיבור אחד. הסדר הראשוני לפי המספר שבשם הקובץ – ספרות או אותיות (סימן יב, סימן יג...),
// ואפשר לשנות אותו בחלון. אפשר להוסיף את שם הקובץ ככותרת ועמוד חדש בין הקבצים.
import { services } from '../ctx/services.js'
import { el, newId } from '../util.js'
import { dialog } from '../ui/dom.js'
import { schema } from '../doc/schema.js'
import { adoptTextStyles, textStyleOf } from '../doc/textstyles.js'
import { carryOver } from '../editor/pastecarry.js'
import { readDocx } from './docx.js'
import { makeTab, addTab, metaFromDocx } from './fileops.js'
import { unlockWord } from './fileops/filepassword.js'

const VAL = {
  א: 1,
  ב: 2,
  ג: 3,
  ד: 4,
  ה: 5,
  ו: 6,
  ז: 7,
  ח: 8,
  ט: 9,
  י: 10,
  כ: 20,
  ך: 20,
  ל: 30,
  מ: 40,
  ם: 40,
  נ: 50,
  ן: 50,
  ס: 60,
  ע: 70,
  פ: 80,
  ף: 80,
  צ: 90,
  ץ: 90,
  ק: 100,
  ר: 200,
  ש: 300,
  ת: 400
}
// ערך גימטריה של מילה קצרה שכולה אותיות (עם או בלי גרשיים); אחרת null
export function hebValue(tok) {
  const t = tok.replace(/["'׳״]/g, '')
  if (!t || t.length > 5 || ![...t].every(c => VAL[c])) return null
  // מספר באותיות כתוב מהגדול לקטן (קכ״ג); יוצאים מהכלל ט״ו, ט״ז. מילה רגילה (מבוא, הקדמה) אינה מספר
  const v = [...t].map(c => VAL[c])
  for (let i = 1; i < v.length; i++)
    if (v[i] > v[i - 1] && !(v[i - 1] === 9 && (v[i] === 6 || v[i] === 7) && i === v.length - 1)) return null
  if (v.length >= 2 && v.at(-2) === 10 && (v.at(-1) === 5 || v.at(-1) === 6)) return null // יה / יו נכתבים ט״ו / ט״ז
  return v.reduce((s, x) => s + x, 0)
}
// מספר המיון מתוך שם קובץ: ספרות אם יש, אחרת המילה האחרונה שהיא מספר באותיות
export function nameOrder(name) {
  const base = name.replace(/\.(docx|txt)$/i, '')
  const d = base.match(/\d+/g)
  if (d) return +d.at(-1)
  const toks = base.split(/[\s_\-–.,()]+/).filter(Boolean)
  for (let i = toks.length - 1; i >= 0; i--) {
    const v = hebValue(toks[i])
    if (v != null) return v
  }
  return -1 // בלי מספר (מבוא, הקדמה): בראש הרשימה
}

/** בחירת כמה קבצים @param {string} accept @returns {Promise<File[]>} */
export function pickFiles(accept) {
  return new Promise(res => {
    const inp = el('input', { type: 'file', accept, multiple: true, style: { display: 'none' } })
    inp.onchange = () => {
      res([...inp.files])
      inp.remove()
    }
    document.body.append(inp)
    inp.click()
  })
}

/** רשימת קבצים שאפשר לשנות בה את הסדר. list משתנה במקום, ו־changed נקרא אחרי כל שינוי
 * @param {File[]} files @param {() => void} [changed] @param {(file: File) => Node} [extra] תוספת לשורה של כל קובץ */
export function fileOrder(files, changed, extra) {
  const list = [...files].sort((a, b) => nameOrder(a.name) - nameOrder(b.name) || a.name.localeCompare(b.name, 'he'))
  const ol = el('ol', { class: 'merge-list' })
  const render = () =>
    ol.replaceChildren(
      ...list.map((f, i) =>
        el(
          'li',
          {},
          el('span', { class: 'merge-name', title: f.name }, f.name),
          extra?.(f),
          el(
            'button',
            {
              class: 'btn sm',
              disabled: i === 0 || null,
              title: 'הזזה למעלה',
              onclick: () => {
                ;[list[i - 1], list[i]] = [list[i], list[i - 1]]
                render()
              }
            },
            '▲'
          ),
          el(
            'button',
            {
              class: 'btn sm',
              disabled: i === list.length - 1 || null,
              title: 'הזזה למטה',
              onclick: () => {
                ;[list[i + 1], list[i]] = [list[i], list[i + 1]]
                render()
              }
            },
            '▼'
          ),
          el(
            'button',
            {
              class: 'btn sm',
              title: 'הסרה מהרשימה',
              onclick: () => {
                list.splice(i, 1)
                render()
                changed?.()
              }
            },
            '✕'
          )
        )
      )
    )
  render()
  return { list, node: ol }
}

export async function mergeDocxDialog(files) {
  files = files || (await pickFiles('.docx'))
  if (!files?.length) return
  const { list, node: ol } = fileOrder(files)
  const opts = { heading: false, pageBreak: true }
  const cb = (k, label) =>
    el(
      'label',
      { class: 'chk' },
      el('input', {
        type: 'checkbox',
        checked: opts[k] || null,
        onchange: e => {
          opts[k] = e.target.checked
        }
      }),
      ' ' + label
    )
  dialog({
    title: 'איחוד מסמכי Word לחיבור אחד',
    body: el(
      'div',
      {},
      el('p', { class: 'hint' }, 'הסדר נקבע לפי המספר שבשם הקובץ (ספרות או אותיות, למשל "סימן יב"). אפשר לשנות בחצים.'),
      ol,
      el(
        'div',
        { style: { display: 'grid', gap: '4px', marginTop: '8px' } },
        cb('pageBreak', 'כל קובץ מתחיל בעמוד חדש'),
        cb('heading', 'שם הקובץ ככותרת בראש כל חלק')
      )
    ),
    buttons: [
      {
        label: 'איחוד',
        cls: 'pri',
        click: () => {
          mergeFiles(list, opts)
        }
      },
      { label: 'ביטול' }
    ]
  })
}

/** @param {File[]} files @param {{ heading?: boolean, pageBreak?: boolean }} [opts] */
export async function mergeFiles(files, opts = {}) {
  if (!files.length) return null
  const parts = []
  for (const f of files) {
    try {
      const unlocked = await unlockWord(f)
      if (!unlocked) return null
      parts.push({ name: f.name, r: await readDocx(await unlocked.file.arrayBuffer()) })
    } catch (e) {
      services.toast('לא ניתן לקרוא את "' + f.name + '": ' + (e.message || e))
      return null
    }
  }
  const { doc, meta } = joinDocs(parts, opts)
  const tab = makeTab(doc, meta, { dirty: true })
  addTab(tab)
  const warn = parts.flatMap(p => p.r.warnings || [])
  services.toast(
    'אוחדו ' +
      parts.length +
      ' מסמכים לחיבור אחד' +
      (warn.length ? ' · ' + [...new Set(warn)].slice(0, 3).join(' ') : ''),
    [],
    7000
  )
  return tab
}

/** חיבור אחד מכמה מסמכים שנקראו
 * @param {{ name: string, r: any }[]} parts @param {{ heading?: boolean, pageBreak?: boolean }} [opts] */
export function joinDocs(parts, { heading = false, pageBreak = true } = {}) {
  const first = parts[0].r
  const title =
    parts.length > 1 ? 'איחוד ' + parts.length + ' מסמכים' : first.title || parts[0].name.replace(/\.(docx|txt)$/i, '')
  const meta = metaFromDocx(title, first, !first.ktMeta)
  const sysIds = new Set(meta.systems.map(s => s.id))
  const fallback = meta.systems.find(s => !s.nestedOnly)?.id || meta.systems[0]?.id
  const blocks = []
  parts.forEach(({ name, r }, i) => {
    if (i > 0 && pageBreak && schema.nodes.page_break) blocks.push(schema.nodes.page_break.create())
    if (heading)
      blocks.push(
        schema.nodes.heading.create({ level: 1, id: newId('b') }, schema.text(name.replace(/\.(docx|txt)$/i, '')))
      )
    // בכל קובץ המזהים של סגנונות הטקסט מתחילים מחדש; סגנונות באותו שם מתאחדים
    const styleIds = i ? adoptTextStyles(meta, r.textStyles, Object.keys(r.textStyles || {})) : null
    if (i) carryOver(r.doc, meta, { sources: r.ktMeta?.settings?.sources, comments: r.comments })
    // ביאורים ממערכת שאין בחיבור המאוחד עוברים למערכת הראשונה
    const fix = node => {
      if (node.isText && styleIds) {
        const id = styleIds.get(textStyleOf(node.marks))
        return id ? node.mark(schema.marks.wchar.create({ id }).addToSet(node.marks)) : node
      }
      if (node.type.name === 'note' && !sysIds.has(node.attrs.sys))
        return node.type.create({ ...node.attrs, sys: fallback }, node.content.content.map(fix), node.marks)
      if (!node.childCount || node.isText) return node
      return node.copy(node.content.constructor.fromArray(node.content.content.map(fix)))
    }
    r.doc.forEach(n => blocks.push(fix(n)))
  })
  return { doc: schema.nodes.doc.create(null, blocks), meta }
}
