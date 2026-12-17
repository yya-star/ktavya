export const shortDateTime = iso => {
  try {
    return new Date(iso).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return ''
  }
}
