// @ts-check
// הקווים שנקבעו לתאים כשהמבנה משתנה. בהוספה: קו המסגרת נשאר בקצה הטבלה, והתאים החדשים מקבלים את הקו הפנימי.
// במיזוג: כל צד מקבל את הקו של התא שהיה שם
import { cleanEdges } from './tableedges.js'

const withEdges = (cell, change) =>
  (cell.node = cell.node.type.create(
    { ...cell.node.attrs, edges: cleanEdges({ ...cell.node.attrs.edges, ...change }) },
    cell.node.content
  ))

/** @param {any} like התא שהעיצוב שלו מועתק @param {any[]} added התאים החדשים, מהקרוב אליו לרחוק
 * @param {[string, string]} sides הצד הרחוק מהם והצד הקרוב אליהם @param {{ away: boolean, toward: boolean }} atEnd
 * האם התא נמצא בקצה הטבלה בצד הרחוק ובצד הקרוב */
export function spreadEdges(like, added, [far, near], atEnd) {
  const { edges } = like.node.attrs
  if (!edges || !added.length) return
  const outward = edges[near],
    inside = !atEnd.toward ? outward : atEnd.away ? undefined : edges[far]
  withEdges(like, { [near]: inside })
  for (const cell of added) withEdges(cell, { [far]: inside, [near]: cell === added.at(-1) ? outward : inside })
}

/** הקווים של תא שממזג את כל התאים מ־first עד last */
export const joinEdges = (first, last) => {
  const { edges } = last.node.attrs
  return cleanEdges({ ...first.node.attrs.edges, bottom: edges?.bottom, end: edges?.end })
}
