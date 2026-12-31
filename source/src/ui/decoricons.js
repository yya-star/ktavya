// הסמלים של רקע העמוד, מספרי השורות וקווי הרשת
import { icon } from './svgicon.js'

const PAGE = '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/>'
const CROSS = '<path d="M14.5 15.5l5 5M19.5 15.5l-5 5"/>'
const ROWS = '<path d="M3 6h11M3 12h11M3 18h11"/>'

export const DECOR_ICONS = {
  watermark: icon(PAGE + '<path d="M8 17.5l8.5-11M10.5 18l6-7.7M7.5 14l5.8-7.5" stroke-width="1.4" opacity=".75"/>'),
  watermarkOff: icon(
    '<path d="M12 21.5H5.5A1.5 1.5 0 0 1 4 20V4a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 4v8"/>' + CROSS
  ),
  color: icon(
    PAGE +
      '<path d="M4 13h16v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 20z" fill="currentColor" opacity=".35" stroke="none"/><path d="M4 13h16"/>'
  ),
  // דף שער: כתר, ותחתיו שם הספר והמחבר
  title: icon(PAGE + '<path d="M8.6 10l-.8-4.3 2.5 1.8L12 5l1.7 2.5 2.5-1.8-.8 4.3zM7.5 14h9M9.8 17.8h4.4"/>'),
  border: icon(PAGE + '<rect x="7.2" y="5.7" width="9.6" height="12.6"/>'),
  lines: icon(
    ROWS +
      '<path d="M19 4l1.5-1v5M18.5 11q2.5-1 2.3.6T18.5 14.6h2.7M18.6 17q2.6-.7 2.4.8t-1.4 1q1.6 0 1.5 1.2T18.5 21" stroke-width="1.3"/>'
  ),
  linesOff: icon(ROWS + '<path d="M17.5 9.5l4.5 5M22 9.5l-4.5 5"/>'),
  grid: icon('<path d="M3.5 3.5h17v17h-17zM3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>')
}
