// @ts-check
/** @typedef {{name:string, getFile:()=>Promise<File>, createWritable:()=>Promise<FileSystemWritableFileStream>,isSameEntry?:(other:object)=>Promise<boolean>}} PickedFile */
/** @typedef {{showSaveFilePicker?:(options:object)=>Promise<PickedFile>,showOpenFilePicker?:(options:object)=>Promise<PickedFile[]>}} Pickers */
export const FSA = /** @type {Window & Pickers} */ (window)

/** הסיומת של קובץ רושם: עלון נשמר כ־‎.alon וחיבור כ־‎.ktav. המבנה הפנימי זהה, ולפיו רושם פותח @param {any} meta */
export const ownExt = meta => (meta?.leaflet ? '.alon' : '.ktav')

export function safeName(s) {
  return (s || 'חיבור').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80)
}
