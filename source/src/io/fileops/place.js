// @ts-check
// שמירת קובץ שיוצא במקום שהמשתמש בוחר, כשהדפדפן או התוכנה המותקנת נותנים חלון שמירה; אחרת – הורדה רגילה
import { canFS, downloadBlob } from '../storage.js'
import { toast } from '../../ui/dom.js'
import { FSA } from './picker.js'

/** @param {string} name עם הסיומת @param {Blob} blob @param {string} about שם סוג הקובץ @returns {Promise<boolean>} */
export async function placeFile(name, blob, about) {
  if (!canFS() || !FSA.showSaveFilePicker) {
    downloadBlob(name, blob)
    toast('הקובץ נשלח להורדה: ' + name)
    return true
  }
  const ext = /\.\w+$/.exec(name)?.[0] || '.txt'
  try {
    const target = await FSA.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: about, accept: { [blob.type.split(';')[0]]: [ext] } }]
    })
    const out = await target.createWritable()
    await out.write(blob)
    await out.close()
    toast('נשמר: ' + target.name)
    return true
  } catch (e) {
    const error = /** @type {Error} */ (e)
    if (error.name === 'AbortError') return false
    toast('השמירה במקום שנבחר נכשלה (' + error.message + '). הקובץ נשלח להורדה.')
    downloadBlob(name, blob)
    return true
  }
}
