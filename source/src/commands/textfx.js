// @ts-check
// מסגרת, הצללה, מתאר וצל לטקסט המסומן (doc/textfx.js). התפריט שלהם ברצועה – ui/shell/ribbon/textfx.js.
import { toggleMark } from 'prosemirror-commands'
import { schema } from '../doc/schema.js'
import { def, markActive, run } from './registry.js'

const M = schema.marks
const letter = style => `<span class="sym-ic" style="${style}">א</span>`
for (const [id, mark, name, icon, desc] of [
  ['text_border', 'textborder', 'גבול לטקסט', letter('outline:1px solid currentColor'), 'קו מסביב למילים המסומנות'],
  ['text_shade', 'textshade', 'הצללת טקסט', letter('background:#d0d0d0;color:#222'), 'רקע למילים המסומנות'],
  [
    'mark_textoutline',
    'textoutline',
    'אותיות מתאר',
    letter('-webkit-text-stroke:.7px currentColor;-webkit-text-fill-color:transparent;font-weight:700'),
    'רק קו המתאר של האותיות'
  ],
  ['mark_textshadow', 'textshadow', 'צל לאותיות', letter('text-shadow:1px 1px 0 #a8a8a8;font-weight:700'), '']
])
  def(id, name, 'תווים', run(toggleMark(M[mark])), { icon, desc, active: state => markActive(state, M[mark]) })
