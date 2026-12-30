// שינוי מאפיין אחד במאפיינים המקוריים של Word, בלי לגעת בשאר
// Only the direct child is edited. Never rewrite a historical tracked-change
// snapshot, and preserve theme/border metadata when the displayed value is unchanged.
export function property(xml, container, tag, value, following) {
  if (!xml) return value ? `<w:${container}>${value}</w:${container}>` : ''
  const index = xml.indexOf('<w:' + container + 'Change')
  const head = index < 0 ? xml : xml.slice(0, index)
  const tail = xml.slice(head.length)
  const pattern = new RegExp('<w:' + tag + '\\b[^>]*?(?:/>|>[\\s\\S]*?</w:' + tag + '>)')
  if (pattern.test(head)) return head.replace(pattern, value) + tail
  if (!value) return xml
  if (/^<w:\w+\b[^>]*\/>$/.test(xml)) return xml.slice(0, -2) + '>' + value + '</w:' + container + '>'
  const pos = head.search(new RegExp('<w:(?:' + following + ')\\b|</w:' + container + '>'))
  if (pos < 0 && !tail) throw Error('לא ניתן לשנות את עיצוב הטבלה במבנה Word זה.')
  return pos < 0 ? head + value + tail : head.slice(0, pos) + value + head.slice(pos) + tail
}
