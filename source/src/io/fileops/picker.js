// @ts-check
/** @typedef {{name:string, getFile:()=>Promise<File>, createWritable:()=>Promise<FileSystemWritableFileStream>,isSameEntry?:(other:object)=>Promise<boolean>}} PickedFile */
/** @typedef {{showSaveFilePicker?:(options:object)=>Promise<PickedFile>,showOpenFilePicker?:(options:object)=>Promise<PickedFile[]>}} Pickers */
export const FSA = /** @type {Window & Pickers} */ (window)

export function safeName(s) {
  return (s || 'חיבור').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80)
}
