// @ts-check
// פריסת הציורים (EMF, ‏WMF) שבקובץ הישן מכווצים
/** @typedef {import('./pictures.js').Picture} Picture */

/** @param {Uint8Array} bytes */
async function inflate(bytes) {
  const stream = new Blob([/** @type {any} */ (bytes)]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** הקובץ השלם של התמונה, או null כשהנתונים פגומים @param {Picture} picture */
export async function unpacked({ data, packed, head }) {
  try {
    const body = packed ? await inflate(data) : data
    if (!body.length) return null
    if (!head) return body
    const out = new Uint8Array(head.length + body.length)
    out.set(head)
    out.set(body, head.length)
    return out
  } catch {
    return null
  }
}
