// @ts-check
// הגלריה של המפרידים: הצורות הוותיקות והעיטורים מהספרייה, בקבוצות, כל אחד מצויר כמו שהוא נראה בחיבור (gallery.js)
import { DOMSerializer } from 'prosemirror-model'
import { DIVIDER_LOOKS } from '../doc/dividers.js'
import { schema } from '../doc/schema.js'
import { dividerArt } from '../shared/ornaments/dividerart.js'
import { ornamentsOf } from '../shared/ornaments/registry.js'
import { el } from '../util.js'
import { gallery } from './gallery.js'
import { ownBar, ownOrnaments } from './ownornaments.js'

/** הגובה במ״מ קובע אם מפריד דק, בינוני או עשיר */
const heightOf = rec => ((rec.size || 60) * rec.box[1]) / rec.box[0]
const weigh = (min, max) => () =>
  ornamentsOf('divider')
    .filter(r => r.kind !== 'frame' && heightOf(r) >= min && heightOf(r) < max)
    .map(r => [r.id, r.name])
const kind = k => () => ornamentsOf(k).map(r => [r.id, r.name])
/** @type {[string, string, () => string[][]][]} */
const GROUPS = [
  ['own', 'העיטורים שלי', () => ownOrnaments().map(r => [r.id, r.name])],
  ['classic', 'פשוטים', () => DIVIDER_LOOKS.map(([k, name]) => [k, name])],
  ['thin', 'דקים', weigh(0, 6)],
  ['medium', 'בינוניים', weigh(6, 13)],
  ['rich', 'עשירים', weigh(13, Infinity)],
  ['tail', 'עיטורי סיום', kind('tailpiece')],
  ['head', 'עיטורי ראש', kind('headpiece')],
  ['medallion', 'מדליונים', kind('medallion')]
]

/** המפריד כמו שהוא בחיבור @param {Record<string, any>} attrs @returns {Node} */
export const drawDivider = attrs =>
  DOMSerializer.fromSchema(schema).serializeNode(schema.nodes.divider.create({ id: 'preview', ...attrs }))

// המדליון מצויר עם אות, כי זה מה שהוא נועד לו
const sample = kind =>
  el(
    'span',
    { class: 'dv-sample ky-doc', dir: 'rtl' },
    drawDivider({ kind, caption: dividerArt(kind)?.kind === 'medallion' ? 'א' : '' })
  )

const shelves = () =>
  GROUPS.map(([id, name, list]) => ({
    ...{ id, name },
    cards: list().map(([kind, title]) => ({ id: kind, name: title, draw: () => sample(kind) }))
  }))

/** @param {{ value: string, onPick: (kind: string) => void, onAccept: () => void }} how */
export function dividerGallery({ value, onPick, onAccept }) {
  const pick = kind => {
      value = kind
      onPick(kind)
      own.show()
    },
    all = gallery({ shelves: shelves(), look: 'dividers', label: 'צורת המפריד', value, onPick: pick, onAccept }),
    own = ownBar({
      now: () => value,
      changed: added => {
        all.fill(shelves())
        if (added) {
          all.mark(added)
          pick(added)
        }
        all.reveal()
      }
    })
  return { ...all, own: own.el }
}
