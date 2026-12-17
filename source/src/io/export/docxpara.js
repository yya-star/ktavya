// @ts-check
// מאפייני פסקה של Word שנוספו בכתביא – משותף ל־io/export/docx.js ול־word/wordmode/write.js (לפי הסדר של CT_PPr)
export const widowXml = a =>
  a.widow === false ? '<w:widowControl w:val="0"/>' : a.widow === true ? '<w:widowControl/>' : '' // אחרי pageBreakBefore
export const lineMinAttr = a => `w:line="${Math.round(a.lineMin * 20)}" w:lineRule="atLeast"` // ריווח שורות "לפחות"
export const afterIndXml = a =>
  (a.ctxSpace != null ? (a.ctxSpace ? '<w:contextualSpacing/>' : '<w:contextualSpacing w:val="0"/>') : '') +
  (a.mirror ? '<w:mirrorIndents/>' : '') // אחרי ind
export const outlineXml = a => (a.outline ? `<w:outlineLvl w:val="${Math.min(8, Math.max(0, a.outline - 1))}"/>` : '') // אחרי jc
