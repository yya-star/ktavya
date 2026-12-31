// חלון "צבע עמוד": צבע לרקע של כל העמודים, והאם להדפיס אותו
import { applyDecor } from '../../commands/pagedecor.js'
import { docState } from '../../ctx/doc.js'
import { decorOf } from '../../doc/pagedecor.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { swatches } from '../swatches.js'
import { hint } from './actionForm.js'
import { chk, row } from './controls.js'
import { colorField } from './colorfield.js'
import { decorPreview, withPreview } from './decorpreview.js'

export function pageColorDialog() {
  const now = decorOf(docState.meta).color,
    draft = { c: now?.c || swatches.at(-1)[0], print: !!now?.print },
    preview = decorPreview(() => ({ color: draft }))
  const set = change => {
    Object.assign(draft, change)
    preview.draw()
  }
  dialog({
    title: 'צבע עמוד',
    size: 'office-tools decor-dlg',
    body: withPreview(
      el(
        'div',
        {},
        el(
          'div',
          { class: 'frm' },
          ...row(
            'צבע',
            colorField(draft.c, c => set({ c }), swatches)
          ),
          ...row(
            'להדפיס את צבע העמוד',
            chk(draft.print, print => set({ print }))
          )
        ),
        hint('הצבע מוצג על המסך בכל העמודים. בלי הסימון הדף מודפס על רקע לבן, כמו ב־Word.')
      ),
      preview
    ),
    buttons: [
      { label: 'אישור', cls: 'pri', click: () => applyDecor('color', { ...draft }) },
      ...(now ? [{ label: 'ללא צבע', click: () => applyDecor('color', null) }] : []),
      { label: 'ביטול' }
    ]
  })
  preview.draw()
}
