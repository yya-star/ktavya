// השיטות שמצטרפות ל־PageWrite מקובצי החלקים (composeParts ב־pagewrite.js) – כדי שבדיקת ה־types תכיר אותן
import type { PWMeasure } from '../../source/src/ui/pages/pagewrite/measure.js'
import type { PWSides } from '../../source/src/ui/pages/pagewrite/sides.js'
import type { PWRender } from '../../source/src/ui/pages/pagewrite/render.js'
import type { PWLive } from '../../source/src/ui/pages/pagewrite/live.js'
import type { PWMargin } from '../../source/src/ui/pages/pagewrite/margin.js'

declare module '../../source/src/ui/pages/pagewrite.js' {
  interface PageWrite extends PWMeasure, PWSides, PWRender, PWLive, PWMargin {}
}
