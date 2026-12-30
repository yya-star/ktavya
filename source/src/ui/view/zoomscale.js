// @ts-check
// סולם הזום המשותף: הגבולות, המחוון של שורת המצב (100% באמצע, כמו ב־Word) והאחוזים המוכנים

export const ZOOM_MIN = 0.2,
  ZOOM_MAX = 5
export const ZOOM_PRESETS = [2, 1.5, 1, 0.75, 0.5]
// המחוון: מהקצה ועד האמצע הקטנה עד SLIDE_LOW, ומהאמצע הגדלה עד SLIDE_HIGH
const SLIDE_LOW = 0.2,
  SLIDE_HIGH = 3

/** @param {number} z */
export const clampZoom = z => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z * 100) / 100))
/** @param {number} z */
export const percent = z => Math.round(z * 100) + '%'
/** מקום במחוון (‎-100 עד 100) לזום @param {number} at */
export const sliderZoom = at => clampZoom(at < 0 ? 1 + (at / 100) * (1 - SLIDE_LOW) : 1 + (at / 100) * (SLIDE_HIGH - 1))
/** @param {number} z */
export const zoomSlider = z =>
  Math.round(100 * (z < 1 ? Math.max(-1, (z - 1) / (1 - SLIDE_LOW)) : Math.min(1, (z - 1) / (SLIDE_HIGH - 1))))
