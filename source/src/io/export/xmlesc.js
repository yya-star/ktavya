// @ts-check
// בריחת XML לכל כותבי ה־DOCX (io/export/docx*.js)
// עותק אחד לכל הכותבים (גם word/wordlists.js ו־word/wordmode/*), ומסנן תווים שאסורים ב־XML 1.0:
// תווי בקרה, ‎￾/￿ ו־surrogate בודד. תו אחד כזה – ו־Word לא פותח את הקובץ ("תוכן לא קריא").
// מעבר עמוד (\f, נפוץ בהעתקה מ־PDF) ומעבר שורה של Word (\v) הופכים לרווח, כדי שהמילים משני הצדדים לא יתחברו.
// cleanXmlText משמש גם בהדבקה (editor/paste.js), כך שתווים כאלה לא נכנסים למסמך מלכתחילה.
const BAD_XML = /[\x00-\x08\x0E-\x1F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g
export const cleanXmlText = s =>
  String(s)
    .replace(/ ?[\v\f]+ ?/g, ' ')
    .replace(BAD_XML, '')
export const X = s =>
  cleanXmlText(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
