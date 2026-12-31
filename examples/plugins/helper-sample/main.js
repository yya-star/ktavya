// כל שינוי בבחירה נשלח לחלק המקומי (helper.exe), והתשובה מוצגת
const out = document.getElementById('out')
ktavya.on('selection', async ({ text, empty }) => {
  if (empty) return (out.textContent = '(בוחרים טקסט בחיבור)')
  try {
    const r = await ktavya.helper.call('count', { text })
    out.textContent = r.words + ' מילים'
  } catch (e) {
    out.textContent = 'שגיאה: ' + e.message
  }
})
