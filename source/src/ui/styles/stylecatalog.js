import { docState } from '../../ctx/doc.js'
import { describeTextStyle, textStyles } from '../../doc/textstyles.js'
import { styleEntries, describe } from './stylelist.js'
import { describeSystem } from './notestyles.js'

export const GROUPS = [
  ['all', 'כל הסגנונות'],
  ['para', 'פסקאות'],
  ['heading', 'כותרות'],
  ['notes', 'ביאורים'],
  ['char', 'תווים']
]
export function styleCatalog() {
  const meta = docState.meta,
    S = meta.styles
  const all = styleEntries().map(e => ({ ...e, key: e.kind + ':' + e.id, group: e.kind }))
  const usedC = new Set()
  const notes = new Map()
  let lead = false
  docState.view.state.doc.descendants(n => {
    if (n.isText) for (const m of n.marks) usedC.add(m.type.name === 'wchar' ? 't:' + m.attrs.id : m.type.name)
    if (n.type.name === 'note') notes.set(n.attrs.sys, (notes.get(n.attrs.sys) || 0) + 1)
    if (n.type.name === 'paragraph') {
      const st = S.para[n.attrs.style || meta.settings.defaultStyle || 'body']
      if ((n.attrs.lead ?? st?.lead) || (n.attrs.leadEnd ?? st?.leadEnd)) lead = true
    }
  })
  if (!meta.word) {
    if (S.para.note)
      all.push({
        key: 'notes:body',
        group: 'notes',
        kind: 'para',
        id: 'note',
        name: 'גוף הביאורים',
        st: S.para.note,
        used: notes.size > 0,
        desc: describe(S.para.note)
      })
    for (const sys of meta.systems || [])
      all.push({
        key: 'notes:' + sys.id,
        group: 'notes',
        kind: 'system',
        id: sys.id,
        name: sys.name || sys.id,
        st: sys,
        used: notes.has(sys.id),
        desc: [describeSystem(sys), (notes.get(sys.id) || 0) + ' ביאורים'].filter(Boolean).join(' · ')
      })
  }
  for (const [id, st] of Object.entries(S.chars || {}))
    all.push({
      key: 'char:' + id,
      group: 'char',
      kind: 'char',
      id,
      name: st.name || id,
      st,
      used: id === 'lead' ? lead : usedC.has(id),
      desc: [st.font || 'גופן הפסקה', Math.round((st.scale || 1) * 100) + '%', st.bold ? 'מודגש' : '']
        .filter(Boolean)
        .join(' · ')
    })
  if (!meta.word)
    for (const { id, name, st } of textStyles(meta))
      all.push({
        key: 'text:' + id,
        group: 'char',
        kind: 'text',
        id,
        name,
        st,
        used: usedC.has('t:' + id),
        desc: describeTextStyle(st)
      })
  return all
}
export function matchesSearch(entry, query) {
  const group = GROUPS.find(x => x[0] === entry.group)?.[1]
  const hay = [entry.name, entry.desc, entry.st.font, group].join(' ').toLocaleLowerCase()
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .every(word => hay.includes(word))
}
