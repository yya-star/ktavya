// בשבירת עמוד חוזרות רק שורות כותרת שלמות ורצופות מתחילת הטבלה.
export function tableHeaderCount(table) {
  let count = 0
  for (let i = 0; i < table.childCount; i++) {
    const row = table.child(i)
    if (!row.childCount) break
    for (let j = 0; j < row.childCount; j++) {
      if (row.child(j).type.name !== 'table_header') return count
    }
    count++
  }
  return count
}
