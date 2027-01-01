// Loaded only by the desktop host, after the original import map.
import { disk, diskApi, DiskHandle, ls } from 'ky/src/io/disk.js'
import { exitApp } from 'ky/src/io/fileops/tabs.js'
import { saving } from 'ky/src/io/fileops/save.js'
import { runtime } from 'ky/src/ctx/runtime.js'
import { docState } from 'ky/src/ctx/doc.js'
import { store } from 'ky/src/io/storage.js'
import { rememberPlace } from 'ky/src/editor/place.js'
import { installWindowFrame } from 'ky/src/ui/shell/windowframe.js'

installWindowFrame({
  own: !!document.querySelector('script[data-frame=own]'),
  act: (action, on = false) => diskApi('/_shell/window', { action, on }),
  post: message => window.chrome?.webview?.postMessage(message)
})

async function choose(kind, name) {
  if (!disk.on) throw new Error('אין חיבור לשירות השמירה')
  const pick = await diskApi('/_shell/pick', { kind, name })
  if (pick.cancelled) throw new DOMException('בוטל', 'AbortError')
  const handle = new DiskHandle(pick.path, pick.name)
  const read = handle.getFile.bind(handle)
  // The original save pipeline inspects a target twice before writing.
  // Simulate an empty new file without truncating/creating the target on selection.
  if (pick.fresh)
    handle.getFile = async () => {
      try {
        const file = await read()
        handle.getFile = read
        return file
      } catch (e) {
        if (e.status !== 404) throw e
        return new File([], pick.name, { lastModified: 0 })
      }
    }
  handle.isSameEntry = async other => !!other?.disk && other.path.toLowerCase() === handle.path.toLowerCase()
  return handle
}
// התיקייה של העותק הנוסף (io/foldercopy.js): חלון הבחירה של Windows, ופתיחה בסייר הקבצים
window.roshemFolder = {
  choose: async (view = false) => !(await diskApi('/_shell/pick', { kind: view ? 'folder-view' : 'folder' })).cancelled,
  show: () => diskApi('/_shell/folder', {})
}
window.showOpenFilePicker = async () => [await choose('open', '')]
window.showSaveFilePicker = async opts => {
  const name = opts.suggestedName
  const kind = Object.values(opts.types[0].accept)[0][0]
  return choose(kind, name)
}

// One transaction for both the native X and the editor's File > Exit.
// exitApp calls window.close() itself, so the guard must precede the first await.
let closing = false
async function closeEditor(id) {
  if (closing) return
  closing = true
  let committed = false
  try {
    if (!runtime.ready || !disk.on || disk.stale) throw new Error('אין חיבור תקין בין העורך למפעיל')
    if (id && !(await exitApp())) return

    document.body.inert = true
    const revisions = new Map(docState.tabs.map(tab => [tab, tab.revision]))
    if (!id) ({ id } = await diskApi('/_shell/menu', {}))
    rememberPlace()
    for (let i = 0; i < 6; i++) {
      const job = ls.flush()
      if (!job) break
      await job
      if (disk.writeError) break
    }
    const changed =
      revisions.size !== docState.tabs.length ||
      docState.tabs.some(
        tab => !revisions.has(tab) || revisions.get(tab) !== tab.revision || tab.draftDirty || saving.has(tab)
      )
    if (!disk.on || disk.stale || !store.available || disk.writeError || changed || ls.flush()) {
      throw new Error('המסמך השתנה או שכתיבת הטיוטות וההגדרות לא הושלמה')
    }
    await diskApi('/_shell/close', { id, approve: true })
    committed = true
  } catch (e) {
    alert('הסגירה בוטלה. ' + e.message)
  } finally {
    if (!committed) {
      if (id) await diskApi('/_shell/close', { id, approve: false }).catch(() => {})
      document.body.inert = false
      runtime.exiting = false
      closing = false
    }
  }
}
window.__ktavyaBeforeClose = id => id && closeEditor(id)
window.close = () => {
  if (runtime.exiting) return closeEditor()
}

window.addEventListener(
  'drop',
  e => {
    const files = Array.from(e.dataTransfer?.files || []).filter(f => /\.(ktav|alon|docx|txt|json|md|html?)$/i.test(f.name))
    if (!files.length || !e.isTrusted || !window.chrome?.webview?.postMessageWithAdditionalObjects) return
    try {
      window.chrome.webview.postMessageWithAdditionalObjects('file:drop:' + e.clientX + ':' + e.clientY, files)
      e.preventDefault()
      e.stopImmediatePropagation()
    } catch {
      /* The existing document drop listener can still open the file as a copy. */
    }
  },
  true
)

// This page has its own import map and does not load /wails/runtime.js.
// Release queued ExecJS calls only once the native close handler exists.
window.chrome?.webview?.postMessage('wails:runtime:ready')
