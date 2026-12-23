// מנוע העימוד של ״רושם״ – חזית.
// שיטה: גוף החיבור וכל מדור הערות מוצגים פעם אחת כ״זרם״ רציף ברוחב הטור שלהם.
// העמודים הם חלונות חיתוך לתוך הזרמים, בגבולות שורה, כך ששבירת השורות והיישור זהים לחלוטין
// בכל מקום, והמדידה נעשית פעם אחת.
//   serialize – סידור המסמך ל־DOM · measure – גיאומטריה, זרמים ומדידה · paginate – חלוקה לעמודים
//   choose – בחירה בין המנוע הזה למנוע השורות (lines)
//   pages – בניית עמודים, מספרי עמוד, כותרות · lines – מיקומי שורות וחלונות · api – layoutDocument ומקטעי פרקים
export * from './engine/serialize.js'
export * from './engine/measure.js'
export * from './engine/paginate.js'
export * from './engine/pages.js'
export * from './engine/lines.js'
export * from './engine/api.js'
export { layoutDocument } from './choose.js'
