// רושם – ניסוי Word: "שמירה בשם" מציעה את שני הפורמטים; הפורמט נקבע לפי הקובץ שנבחר, ושמירה רגילה אחריה ממשיכה בו
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const e = example('writing')
const tab = F.makeTab(e.doc, e.meta)
F.addTab(tab)
await w(300)
const mk = name => {
  let bytes = new Uint8Array(),
    stamp = 1
  const h = {
    name,
    bytes: () => bytes,
    getFile: async () => new File([bytes], name, { lastModified: stamp }),
    createWritable: async () => ({
      write: async d => {
        bytes = new Uint8Array(await new Response(d).arrayBuffer())
        stamp++
      },
      close: async () => {}
    })
  }
  return h
}
const o = {}
let next = mk('א.docx'),
  types = null
window.showSaveFilePicker = async opts => {
  types = opts.types.map(t => Object.values(t.accept)[0][0])
  return next
}
await F.saveAs()
o.firstTypes = types
o.docx = next.bytes()[0] === 0x50
next = mk('ב.ktav')
await F.saveAs()
o.asTypes = types
const ktav = next
o.ktav = new TextDecoder().decode(ktav.bytes()).trim().startsWith('{')
o.fileName = tab.fileName
// שמירה רגילה – לאותו ‎.ktav
F.switchTab(tab)
await w(100)
await F.save()
o.againKtav = new TextDecoder().decode(ktav.bytes()).trim().startsWith('{')
return o
