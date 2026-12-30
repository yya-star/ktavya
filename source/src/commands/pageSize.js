import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { def } from './registry.js'
import { editPageSize } from '../ui/dialogs/pageSize.js'

function pageSetup() {
  return editPageSize(docState.meta, () => editorHooks.metaChanged())
}

def('page_setup', 'כיוון ומידות העמוד…', 'פריסה', pageSetup, { icon: '▭', short: 'הגדרת עמוד' })
