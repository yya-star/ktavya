// @ts-check
// אבני הבניין של קובץ RTF: תווים, טבלת הצבעים ותמונה

/** טקסט בתווים שמותרים ב־RTF: כל מה שאינו לטיני – ‎\uN?, גם תווים מחוץ למישור הבסיסי (שתי יחידות) @param {string} text */
export function rtfText(text) {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i],
      code = text.charCodeAt(i)
    if (c === '\\' || c === '{' || c === '}') out += '\\' + c
    else if (c === '\t') out += '\\tab '
    else if (c === '\n') out += '\\line '
    else if (c === '\u00a0') out += '\\~'
    else if (c === '\u2011') out += '\\_'
    else if (c === '\u00ad') out += '\\-'
    else if (code < 32) continue
    else if (code < 127) out += c
    else out += `\\u${code > 32767 ? code - 65536 : code}?`
  }
  return out
}

/** טבלת הצבעים נבנית תוך כדי הכתיבה; הראשון (0) הוא "אוטומטי" */
export function rtfColors() {
  /** @type {string[]} */
  const used = []
  return {
    /** @param {string} word @param {string} color #rrggbb */
    ref(word, color) {
      const hex = /^#([0-9a-f]{6})$/i.exec(color || '')?.[1].toLowerCase()
      if (!hex) return ''
      if (!used.includes(hex)) used.push(hex)
      return `\\${word}${used.indexOf(hex) + 1}`
    },
    table() {
      const channel = (hex, at) => parseInt(hex.slice(at, at + 2), 16)
      return `{\\colortbl;${used.map(h => `\\red${channel(h, 0)}\\green${channel(h, 2)}\\blue${channel(h, 4)};`).join('')}}`
    }
  }
}

/** תמונת PNG או JPEG כ־hex; תמונה מסוג אחר – הכיתוב או התיאור שלה @param {any} attrs @param {number} textWidth ב־twips */
export function rtfPicture(attrs, textWidth) {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/s.exec(attrs.src || '')
  if (!m) return rtfText('[תמונה' + (attrs.alt || attrs.caption ? ': ' + (attrs.alt || attrs.caption) : '') + ']')
  const bytes = atob(m[2])
  const at = i => bytes.charCodeAt(i)
  let size = [4, 3]
  if (m[1] === 'png') size = [16, 20].map(i => at(i) * 0x1000000 + at(i + 1) * 0x10000 + at(i + 2) * 256 + at(i + 3))
  else
    for (let i = 2; i < bytes.length - 9;) {
      const kind = at(i + 1)
      if (at(i) === 0xff && kind >= 0xc0 && kind <= 0xc3) {
        size = [at(i + 7) * 256 + at(i + 8), at(i + 5) * 256 + at(i + 6)]
        break
      }
      i += 2 + at(i + 2) * 256 + at(i + 3)
    }
  const width = Math.round((textWidth * (attrs.width || 60)) / 100),
    height = Math.round((width * size[1]) / size[0])
  let hex = ''
  for (let i = 0; i < bytes.length; i++) hex += at(i).toString(16).padStart(2, '0')
  return `{\\pict\\${m[1] === 'png' ? 'pngblip' : 'jpegblip'}\\picw${size[0]}\\pich${size[1]}\\picwgoal${width}\\pichgoal${height}\n${hex.replace(/.{1,128}/g, '$&\n')}}`
}
