// @ts-check
// רקע העמוד בשמירה של מסמך Word: רק מה ששונה ברושם נכתב, וכל השאר נשאר כמו במקור. גבולות ומספרי שורות נכתבים
// בכל המקטעים, כי ברושם הם של כל המסמך; סימן מים – בכותרות העליונות (headerMark.js)
import { strToU8 } from 'fflate'
import { decorMarks, decorOf } from '../../doc/pagedecor.js'
import { backgroundXml, bordersXml, decorSettings, lineNumbersXml } from '../../io/export/docxdecor.js'
import { patchWatermark } from './headerMark.js'
import { eachSection, setInSection } from './sections.js'

// מה שבא לפני כל הגדרה ב־settings.xml
const BEFORE_DISPLAY =
  'writeProtection view zoom removePersonalInformation removeDateAndTime doNotDisplayPageBoundaries'.split(' ')
const BEFORE_AROUND = [
  ...BEFORE_DISPLAY,
  ...'displayBackgroundShape printPostScriptOverText printFractionalCharacterWidth printFormsData'.split(' '),
  ...'embedTrueTypeFonts embedSystemFonts saveSubsetFonts saveFormsData mirrorMargins alignBordersAndEdges'.split(' ')
]

/** @param {string} settings @param {string[]} names מה להסיר @param {string} xml מה להוסיף @param {string[]} before */
function setSetting(settings, names, xml, before) {
  const plain = settings.replace(new RegExp(`<w:(?:${names.join('|')})\\b[^>]*/>`, 'g'), '')
  if (!xml) return plain
  const head = new RegExp(`^[\\s\\S]*?<w:settings\\b[^>]*>(?:\\s*<w:(?:${before.join('|')})\\b[^>]*/>)*`)
  return plain.replace(head, start => start + xml)
}

/** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o files משתנה במקום */
export function patchDecor({ files, text, meta }) {
  const now = decorOf(meta),
    // טיוטה מגרסה קודמת לא זוכרת מה היה במקור, ושם נכתב רק מה שנקבע ברושם
    was = meta.word.decor || {},
    changed = new Set(
      Object.entries(decorMarks(now)).flatMap(([part, mark]) => (mark === (was[part] || '') ? [] : [part]))
    )
  if (!changed.size) return
  let xml = text('word/document.xml') || '',
    settings = text('word/settings.xml')
  const decor = decorSettings(meta)
  // מסמך בלי מאפייני מקטע כלל
  if (!/<w:sectPr\b/.test(xml)) xml = xml.replace(/(?=<\/w:body>(?![\s\S]*<\/w:body>))/, '<w:sectPr></w:sectPr>')
  if (changed.has('border')) {
    xml = eachSection(xml, (s, i) => setInSection(s, 'pgBorders', bordersXml(now.border, i === 0)))
    settings &&= setSetting(
      settings,
      ['bordersDoNotSurroundHeader', 'bordersDoNotSurroundFooter'],
      decor.around,
      BEFORE_AROUND
    )
  }
  if (changed.has('lines'))
    xml = eachSection(xml, (s, i) => setInSection(s, 'lnNumType', lineNumbersXml(now.lines, i === 0)))
  if (changed.has('color')) {
    xml = xml
      .replace(/<w:background\b[^>]*?(?:\/>|>[\s\S]*?<\/w:background>)/, '')
      .replace(/<w:body\b/, body => backgroundXml(meta) + body)
    settings &&= setSetting(settings, ['displayBackgroundShape'], decor.display, BEFORE_DISPLAY)
  }
  files['word/document.xml'] = strToU8(xml)
  if (settings) files['word/settings.xml'] = strToU8(settings)
  if (changed.has('mark')) patchWatermark({ files, text, meta })
}
