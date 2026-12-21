// @ts-check
// חלון הכתיבה כמו ש־Word יציג (prefs.writeView, styles/24-wordview.css). Word לא יודע ליישר טורים, ולכן בחלון
// הכתיבה הם לא מיושרים; היישור המדויק – בחלונית העימוד ובהדפסה, על עותק של כל עמוד (sheetalign.js).
import { userPrefs } from '../../ctx/prefs.js'

export const wordView = () => userPrefs.prefs.writeView === 'word'

/** האם "יישור טורים" חל על דפי הכתיבה של הלשונית
 * @param {any} pw @param {any} tab */
export const writeAligned = (pw, tab) => !wordView() && !!pw.alignCss?.has(tab)
