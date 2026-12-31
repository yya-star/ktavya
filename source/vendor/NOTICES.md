# Third-party components

The JS runtime and embedded fonts are local copies from the supplied application assets. The lockfile records the supplied source project dependency versions. No registry access is needed to build or use the application.

## Embedded font notices

### Frank Ruhl Libre

Copyright 2015 The Frank Ruhl Libre Project Authors (https://github.com/fontef/frankruhllibre)

https://scripts.sil.org/OFL

### David Libre

Copyright 2016 The David Libre Project Authors (https://github.com/meirsadan/david-libre), with reserved font name "Hadash", "Gentium" and 'SIL'.

https://openfontlicense.org/

### Noto Serif Hebrew

Copyright 2022 The Noto Project Authors (https://github.com/notofonts/hebrew)

https://openfontlicense.org

### Noto Rashi Hebrew

Copyright 2022 The Noto Project Authors (https://github.com/notofonts/hebrew)

https://openfontlicense.org

### Mekorot

Copyright 2021 The Mekorot Project Authors (https://github.com/googlefonts/mekorot)

https://openfontlicense.org

Full font license text is in OFL-1.1.txt (Mekorot: mekorot-OFL.txt).

### Taamey Frank CLM

Copyright (C) 2010 by Yoram Gnat, Culmus project (https://culmus.sourceforge.io/taamim/).

GNU General Public License version 2 (GPL-2.0.txt), with the font exception in fonts-src/taamey-frank-clm/LICENSE: a document that embeds the font is not by itself covered by the GPL. The fonts are embedded unmodified (converted to WOFF2); their FontForge sources are in fonts-src/taamey-frank-clm/.

## JavaScript dependencies

| Package | Locked version | License in lockfile |
|---|---|---|
| esbuild | 0.28.2 | MIT |
| fflate | 0.8.3 | MIT |
| orderedmap | 2.1.1 | MIT |
| prosemirror-commands | 1.7.2 | MIT |
| prosemirror-dropcursor | 1.8.4 | MIT |
| prosemirror-gapcursor | 1.4.1 | MIT |
| prosemirror-history | 1.5.2 | MIT |
| prosemirror-keymap | 1.2.3 | MIT |
| prosemirror-model | 1.25.13 | MIT |
| prosemirror-schema-list | 1.6.1 | MIT |
| prosemirror-state | 1.4.4 | MIT |
| prosemirror-tables | 1.8.5 | MIT |
| prosemirror-transform | 1.12.7 | MIT |
| prosemirror-view | 1.44.0 | MIT |
| rope-sequence | 1.3.4 | MIT |
| w3c-keyname | 2.2.8 | MIT |

`runtime.js` differs from the packages above in two places, both in pasting a table into a table with merged cells (prosemirror-tables, `copypaste.ts`; checked by `tests/chrome/v393editing.js`):

- `isolateHorizontal`: the second half of a split cell is inserted at `map.positionAt(top, cellLeft, table) + start`. Without the start of the table it lands in earlier text.
- `insertCells`: the selection after the paste ends at `map.map[(bottom - 1) * map.width + right - 1]`, the cell that covers the last corner, so a pasted merged cell there does not throw.

## MIT License

ProseMirror packages and associated utilities are by Marijn Haverbeke and contributors. fflate is by Arjun Barrett. Copyright remains with the respective authors. The license file of each package: vendor/runtime-LICENSE.txt.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
## Moveable 0.53.0 (מ־3.0, לגרירה, שינוי גודל וסיבוב של מסגרות בעלון)

Copyright (c) 2019 Daybrush. MIT License (vendor/moveable-LICENSE.txt). https://github.com/daybrush/moveable

## Floating UI 1.8.0 (מ־3.0, מיקום תפריטים וחלוניות צפים בתוך המסך)

Copyright (c) 2021-present Floating UI contributors. MIT License (vendor/floating-ui-LICENSE.txt). https://github.com/floating-ui/floating-ui

## SortableJS 1.15.7 (מ־3.0, גרירה לסידור רשימות)

Copyright (c) 2019 All contributors to Sortable. MIT License (vendor/sortablejs-LICENSE.txt). https://github.com/SortableJS/Sortable

## Fuse.js 7.5.0 (מ־3.0, חיפוש סלחני בפלטת הפקודות F2)

Copyright (c) Kiro Risk. Apache License 2.0 (vendor/fuse-LICENSE.txt). https://github.com/krisk/Fuse

## Fluent System Icons (@fluentui/svg-icons 1.1.348, אייקונים במראה אופיס)

Copyright (c) 2020 Microsoft Corporation. MIT License (vendor/fluent-LICENSE.txt). https://github.com/microsoft/fluentui-system-icons — 129 אייקונים בלבד, ב־src/ui/fluentset*.js (נוצר ב־tools/gen-fluent.py). במראה הקלאסי ובאייקוני היישור וההזחה – האייקונים של Lucide ושל כתביא.

## Lucide (lucide-static 1.89.0, מ־3.26, אייקוני SVG בסרגל, בסרגל הגישה המהירה ובשורת המצב)

Copyright (c) Lucide Icons and Contributors; האייקונים שמקורם ב־Feather: (c) 2013-present Cole Bemis, MIT. Lucide: ISC License. שני הרישיונות ב־vendor/lucide-LICENSE.txt. https://lucide.dev — 81 אייקונים בלבד, ב־src/ui/iconset.js (נוצר ב־tools/gen-icons.py).
