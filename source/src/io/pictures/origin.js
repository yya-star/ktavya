// @ts-check
// מאיזה קובץ צוירה תמונה: שדה טקסט בתוך ה־PNG, עם האורך והטביעה של הקובץ. נשמר עם התמונה גם בטיוטה ובחיבור של רושם
const KEY = 'roshem-origin'
// שדה הטקסט עומד מיד אחרי הכותרת: 8 בתים של חתימה ו־25 של IHDR
const AT = 33

/** @type {Uint32Array | null} */
let table = null
/** @param {Uint8Array} bytes */
function crc32(bytes) {
  table ||= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
    return n >>> 0
  })
  let c = 0xffffffff
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
/** @param {Uint8Array} file */
export const fingerprint = file => file.length.toString(36) + '-' + crc32(file).toString(36)

/** @param {string} src כתובת data של PNG @param {Uint8Array} file */
export function stamp(src, file) {
  const [head, body] = src.split(','),
    png = Uint8Array.from(atob(body), c => c.charCodeAt(0)),
    text = new TextEncoder().encode('tEXt' + KEY + '\0' + fingerprint(file)),
    chunk = new Uint8Array(text.length + 8),
    v = new DataView(chunk.buffer)
  v.setUint32(0, text.length - 4)
  chunk.set(text, 4)
  v.setUint32(4 + text.length, crc32(text))
  const out = new Uint8Array(png.length + chunk.length)
  out.set(png.subarray(0, AT))
  out.set(chunk, AT)
  out.set(png.subarray(AT), AT + chunk.length)
  let bin = ''
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000))
  return head + ',' + btoa(bin)
}
/** הטביעה של הקובץ המקורי, או '' @param {Uint8Array} png */
export function originOf(png) {
  const text = new TextDecoder('latin1').decode(png.subarray(AT + 4, AT + 100))
  return text.startsWith('tEXt' + KEY + '\0')
    ? text.slice(5 + KEY.length, 4 + new DataView(png.buffer, png.byteOffset + AT).getUint32(0))
    : ''
}
