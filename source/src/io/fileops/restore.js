// @ts-check
import { services } from '../../ctx/services.js'
import { newId } from '../../util.js'
import { disk, DiskHandle } from '../disk.js'
import { parseFile } from '../storage.js'
import { restorePlace } from '../../editor/place.js'
import { makeTab } from './tabs.js'

/** @typedef {{lastModified:number, size:number}} FileStamp */
/** @typedef {{docId:string, json:string, modified:string, title:string, fileName?:string, filePath?:string, dirtyFile?:boolean, textSig?:string, fileStamp?:FileStamp, wordHash?:string, locked?:boolean, away?:import('./inuse.js').Away}} DraftRecord */

// הטיוטה מתארת את העריכות. רק הבסיס שנרשם בפתיחה מתאר את הקובץ שנפתח.
/** @param {string} docId @param {DraftRecord} draft */
export function restoreDraftTab(docId, draft) {
  const p = parseFile(draft.json)
  if (p.copyOnly) services.alert?.('unknown:' + docId, p.warnings.at(-1), [], { tab: null })
  const handle = !p.copyOnly && disk.on && draft.filePath ? new DiskHandle(draft.filePath, draft.fileName) : null
  const tab = makeTab(p.doc, p.meta, {
    docId: p.copyOnly ? newId('d') : docId,
    orphans: p.orphans,
    fileName: p.copyOnly ? null : draft.fileName,
    dirty: p.copyOnly || draft.dirtyFile,
    restored: true,
    handle,
    textSig: handle && draft.textSig,
    fileStamp: handle && draft.fileStamp,
    wordHash: handle && draft.wordHash,
    locked: !p.copyOnly && draft.locked,
    wordPkg: p.wordPkg,
    wordFile: p.wordFile
  })
  if (disk.on && !p.copyOnly && draft.away) tab.away = draft.away
  return restorePlace(tab)
}
