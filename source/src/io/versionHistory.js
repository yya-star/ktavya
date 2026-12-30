// @ts-check
// ברשימה נשמרים רק פרטי התצוגה. גודל הטקסט ב־UTF-8 אינו כולל את מעטפת האחסון.
export function versionSummary({ vid, docId, kind, time, label, json }) {
  return { vid, docId, kind, time, label, size: json.length, bytes: new Blob([json]).size }
}

export async function selectedVersion(store, summary, docId) {
  const rec = summary.json === undefined ? await store.getVersion(summary.vid) : summary
  if (!rec || rec.docId !== docId || rec.vid !== summary.vid || typeof rec.json !== 'string')
    throw new Error('הגרסה שנבחרה אינה זמינה.')
  return rec
}
