// @ts-check
// חיבור שנשמר לפני שהרווח בין טורי ההערות הושווה לגוף: הודעה מעל המסמך, עם החזרה למצב שהיה (doc/notecolgap.js)
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { syncMoves } from '../../doc/notecolgap.js'
import { colsFor } from '../../doc/sections.js'
import { docGap } from '../dialogs/gapsync.js'
import { plBasic, printLayoutOn } from '../pages/printlayout.js'

const MESSAGE = 'הרווח בין טורי ההערות בחיבור הזה הושווה לרווח שבין טורי הגוף.'

/** @type {WeakSet<object>} */
const seen = new WeakSet()
function check() {
  const { tab, meta, view } = docState
  if (!tab || !meta || !view || seen.has(tab)) return
  seen.add(tab)
  if (!syncMoves(view.state.doc, meta, { print: printLayoutOn(meta), basic: plBasic(meta), colsOf: colsFor })) return
  const choose = on => () => {
    if (docState.tab !== tab) return
    docGap(docState.meta).set(on, null)
    editorHooks.metaChanged()
  }
  const actions = [
    { label: 'החזרה למצב שהיה', run: choose(false) },
    { label: 'להשאיר כך', run: choose(true) }
  ]
  services.alert?.('notegap:' + tab.docId, MESSAGE, actions, { tab, kind: 'info' })
}

export const installGapBar = () => events.on('tab', check)
