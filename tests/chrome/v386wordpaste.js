const { externalPasteHTML } = await import('ky/src/editor/pastehtml.js')
const out = []
for (const space of ['', ' ', '\n\t']) {
  const attrs = ['font-family:Arial', 'font-size:11pt', 'mso-bidi-font-family:David', 'mso-bidi-font-size:16pt']
    .map(t => t.replace(':', space + ':' + space))
    .join(';' + space)
  const html = '<p><span style="' + attrs + '">עברית</span></p>'
  const doc = new DOMParser().parseFromString(externalPasteHTML(html), 'text/html')
  out.push([
    doc.querySelector('[data-font]')?.dataset.font,
    doc.querySelector('[data-size]')?.dataset.size,
    doc.body.textContent
  ])
}
return out
