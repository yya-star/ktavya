// @ts-check
// "ביטוי רגולרי" בחיפוש, במקביל ל"תווים כלליים" של Word: רשימת הסימנים עם הסבר, ובהחלפה – הקבוצות שנמצאו ($1, $2…)

/** @type {Array<[string, Array<[string, string]>]>} */
export const FIND_WILD = [
  [
    'תו אחד',
    [
      ['.', 'תו כלשהו'],
      ['\\d', 'ספרה'],
      ['[א-ת]', 'אות עברית'],
      ['\\s', 'רווח'],
      ['[אבג]', 'אחד מהתווים'],
      ['[^אבג]', 'כל תו חוץ מאלה']
    ]
  ],
  [
    'כמה פעמים',
    [
      ['+', 'אחת או יותר'],
      ['*', 'אפס או יותר'],
      ['?', 'אולי'],
      ['{2,3}', 'משתיים עד שלוש']
    ]
  ],
  [
    'מקום וקבוצות',
    [
      ['^', 'תחילת הפסקה'],
      ['$', 'סוף הפסקה'],
      ['|', 'או'],
      ['()', 'קבוצה, ל־$1 בהחלפה'],
      ['\\', 'הסימן שאחריו כפשוטו']
    ]
  ]
]
/** @type {Array<[string, Array<[string, string]>]>} */
export const REPLACE_WILD = [
  [
    'מה שנמצא',
    [
      ['$1', 'הקבוצה הראשונה'],
      ['$2', 'הקבוצה השנייה'],
      ['$&', 'כל הטקסט שנמצא'],
      ['$$', 'התו $']
    ]
  ]
]

/** הטקסט להחלפה, אחרי שהקבוצות שבסוגריים נכנסו במקומן. גם \1, כמו ב־Word. קבוצה שאין כזאת נשארת כמו שנכתבה
 * @param {string} text @param {string[]} groups כל מה שנמצא, ואחריו כל קבוצה */
export const fillGroups = (text, groups) =>
  text.replace(/\$(\$|&|\d{1,2})|\\(\d)/g, (all, dollar, back) => {
    if (dollar === '$') return '$'
    if (dollar === '&') return groups[0]
    const n = Number(back ?? dollar)
    if (n < groups.length) return groups[n] ?? ''
    // $12 כשיש רק קבוצה אחת: $1 ואחריו 2
    const first = Number(String(dollar || '')[0])
    return dollar?.length === 2 && first && first < groups.length ? (groups[first] ?? '') + dollar[1] : all
  })
