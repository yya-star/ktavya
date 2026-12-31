// @ts-check
import { disk, DiskHandle } from '../disk.js'
import { parseFile } from '../storage.js'
import { restorePlace } from '../../editor/place.js'
import { makeTab } from './tabs.js'

/** @typedef {{lastModified:number, size:number}} FileStamp */
/** @typedef {{docId:string, json:string, modified:string, title:string, fileName?:string, filePath?:string, dirtyFile?:boolean, textSig?:string, fileStamp?:FileStamp, wordHash?:string}} DraftRecord */

// הטיוטה מתארת את העריכות. רק הבסיס שנרשם בפתיחה מתאר את הקובץ שנפתח.
/** @param {string} docId @param {DraftRecord} draft */
export function restoreDraftTab(docId, draft) {
  const p = parseFile(draft.json)
  const handle = disk.on && draft.filePath ? new DiskHandle(draft.filePath, draft.fileName) : null
  return restorePlace(
    makeTab(p.doc, p.meta, {
      docId,
      orphans: p.orphans,
      fileName: draft.fileName,
      dirty: draft.dirtyFile,
      restored: true,
      handle,
      textSig: handle && draft.textSig,
      fileStamp: handle && draft.fileStamp,
      wordHash: handle && draft.wordHash,
      wordPkg: p.wordPkg,
      wordFile: p.wordFile
    })
  )
}
