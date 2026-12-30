// @ts-check
// Both DOCX paths use the same named Word palette.
const HL_BACK = {
  '#fff2a8': 'yellow',
  '#c8f0c0': 'green',
  '#c4eef5': 'cyan',
  '#f5c8ef': 'magenta',
  '#c9d8ff': 'blue',
  '#ffc9c9': 'red',
  '#efe0a0': 'darkYellow',
  '#e6e6e6': 'lightGray',
  '#cfcfcf': 'darkGray'
}

export const wordHighlight = color => (Object.hasOwn(HL_BACK, color) ? HL_BACK[color] : 'yellow')
