// מריץ את כל בדיקות Chrome ומשווה כל תוצאה לתוצאה הצפויה ב־expected/<שם>.json
// usage: node run-all.js <KtavYad.html> [--update] [--only=a,b] [--jobs=3] [--shard=1/4] [--hosted]
//   --update   כותב את התוצאות הנוכחיות כתוצאות הצפויות (רק אחרי שבדקתם שהשינוי מכוון!)
//   --shard    רק חלק מהבדיקות: החלק הראשון מארבעה. יחד החלקים הם כל הבדיקות
//   --hosted   מחשב של GitHub: בדיקה שהתוצאה שלה שמורה לפי הגופנים והתוכנות של מחשב מסוים (expected/win32) רצה, ולא מושווית
// יציאה: 0 כשהכול עבר, 1 כשיש כישלון. דרושים Node.js, Chrome (CHROME=<נתיב> לשינוי) ו־puppeteer-core.
// לבדיקת Word מבחוץ (docxout): python3 עם python-docx ו־LibreOffice (soffice); בלעדיהם הבדיקה מסומנת SKIP.
// oo320: ONLYOFFICE (tests/tools/oo.sh, כלי בדיקה בלבד); בלעדיו – SKIP.
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  { execFileSync, spawn } = require('child_process')
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
const here = __dirname,
  fixdir = path.join(here, '..', 'fixtures'),
  expdir = path.join(here, 'expected')
const args = process.argv.slice(2),
  html = path.resolve(args.find(a => !a.startsWith('--')) || path.join(here, '..', '..', 'KtavYad.html'))
const opt = k => {
  const a = args.find(x => x.startsWith('--' + k))
  return a ? (a.includes('=') ? a.split('=')[1] : true) : null
}
const UPDATE = !!opt('update'),
  ONLY = opt('only') ? String(opt('only')).split(',') : null,
  JOBS = +(opt('jobs') || 3),
  HOSTED = !!opt('hosted'),
  [SHARD, SHARDS] = String(opt('shard') || '1/1')
    .split('/')
    .map(Number)
if (!(SHARD >= 1 && SHARD <= SHARDS)) throw Error('--shard=1/4')
if (HOSTED && UPDATE) throw Error('--hosted לא כותב תוצאות צפויות')
const CHROME = process.env.CHROME || '/usr/bin/google-chrome'
// הבדיקות: קובץ תרחיש (רץ בתוך הדף) עם משתנים גלובליים; node = סקריפט שרץ בעצמו
const S = (name, file, env = {}, extra = {}) => ({ name, file: file || name + '.js', env, ...extra })
// אותו תרחיש גם בהגדרות של התקנה חדשה, עם תוצאה שמורה משלו
const D = (name, extra) => S(name + '-now', name + '.js', {}, { defaults: true, ...extra })
const SUITE = [
  // הספריות המשותפות (Node בלבד)
  S('shared-gematria', null, {}, { node: true }),
  S('shared-items', null, {}, { node: true }),
  S('shared-typed', null, {}, { node: true }),
  S('shared-refs', null, {}, { node: true }),
  S('shared-ornaments', null, {}, { node: true }),
  S('shared-form', null, {}, { node: true }),
  S('take-shared', null, {}, { node: true }),
  // מנוע העימוד מקבל את ההגדרות, ולא קורא אותן בעצמו
  S('layout-rules', null, {}, { node: true }),
  S('v421rules', null, {}, { defaults: true }),
  // מה המשתמש רואה, בכל מנוע (docs/layout-look.md). טקסט מקביל עובר למנוע הקודם
  S('v422look', null, {}, { defaults: true, fallback: true }),
  S('shared-find', null, {}, { node: true }),
  // מסמכי הבדיקה המשותפים: היוצר (Node ו־Python), ופתיחה ושמירה ברושם
  S('shared-docs', null, {}, { node: true }),
  S('v408notedocs', null, {}, { defaults: true, notedocs: true }),
  S('v417notekinds', null, {}, { defaults: true, notedocs: true }),
  S('v422notekindmove', null, {}, { defaults: true, notedocs: true }),
  S('v423foreignnotes', null, {}, { defaults: true, notedocs: true }),
  S('v424splitnotes', null, {}, { defaults: true, notedocs: true }),
  S('v423wordnotes', null, {}, { defaults: true }),
  S('v418pagedrag', null, {}, { defaults: true }),
  S('v419deskmove', null, {}, { defaults: true }),
  S('v420ownart', null, {}, { defaults: true }),
  S('v421stylenotes', null, {}, { defaults: true }),
  // הרישיונות שבמתקינים (Node ו־Python)
  S('thirdparty', null, {}, { node: true }),
  S('exeversion', null, {}, { node: true }),
  S('openkinds', null, {}, { node: true }),
  // יסודות
  S('smoke'),
  S('cmds'),
  S('ribbon'),
  S('notes'),
  S('desk'),
  S('desk2'),
  S('review'),
  S('editing'),
  S('files'),
  S('compat', null, {}, { compat: true }),
  S('ex'),
  S('mb1'),
  S('tbl'),
  S('chap'),
  S('ind'),
  S('nt'),
  S('ui16'),
  S('ui'),
  S('settings', null, {}, { timeout: 600 }),
  S('rt'),
  S('foot'),
  S('keep'),
  S('keep2'),
  S('keep3'),
  S('find2'),
  S('findwindow'),
  S('pinch'),
  S('exd'),
  S('exh'),
  S('gap'),
  S('just'),
  S('just2'),
  S('br'),
  S('bidi'),
  S('set', null, {}, { legacyUX: ['uxSettings', 'uxNavigation'] }),
  S('band-gemara', 'band.js', { TPL: 'gemara' }),
  S('band-sa', 'band.js', { TPL: 'sa' }),
  S('band-parallel', 'band.js', { TPL: 'parallel' }),
  S('band-columns', 'band.js', { TPL: 'columns' }),
  S('texttools'),
  S('docx'),
  S('docx2'),
  S('img'),
  S('img-book', 'img.js', { HEAD: 'book', TPL: 'mb' }),
  S('imgdocx'),
  S('imgui'),
  S('polish'),
  S('fuzz22', null, { SEED: '7' }),
  S('exhg'),
  S('reuse', null, {}, { timeout: 600 }),
  S('tp'),
  S('docxtbl'),
  S('ui24'),
  S('startup', 'startup.js', {}, { node: true }),
  S('docxreal', null, {}, { fix: true }),
  S('v420olddoc', null, {}, { defaults: true, olddoc: true }),
  S('v427olddrawings', null, {}, { defaults: true, olddoc: true }),
  S('v428mergedcols', null, {}, { defaults: true }),
  S('docxout', null, {}, { post: 'docxcheck' }),
  S('keys', 'keys.js', {}, { node: true, timeout: 600 }),
  S('office26'),
  S('mbnone'),
  S('ideas26'),
  S('wordbridge'),
  S('fromword'),
  S('pagewrite'),
  S('pagewrite2'),
  S('inbox', 'inbox.js', {}, { node: true }),
  S('startup211', 'startup211.js', {}, { node: true }),
  S('v212', 'v212.js', {}, { node: true }),
  S('restore213', 'restore213.js', {}, { node: true }),
  S('v214', 'v214.js', {}, { node: true }),
  S('v215', 'v215.js', {}, { node: true }),
  S('leaflet30', 'leaflet30.js', {}, { node: true }),
  S('v414leafletfile', null, {}, { defaults: true }),
  S('v441barplace', null, {}, { defaults: true }),
  S('v443firstname', null, {}, { defaults: true }),
  S('v415leafletbar', null, {}, { defaults: true }),
  S('libs30', 'libs30.js', {}, { node: true }),
  S('v31', 'v31.js', {}, { node: true, timeout: 600 }),
  S('v32', null, {}, { defaults: true, fixv32: true }),
  S('v33', 'v33.js', {}, { node: true, timeout: 600 }),
  S('v34', 'v34.js', {}, { node: true, timeout: 600 }),
  S('v36', 'v36.js', {}, { node: true, timeout: 600 }),
  S('v37', 'v37.js', {}, { node: true, timeout: 600 }),
  S('v38', 'v38.js', {}, { node: true, timeout: 600 }),
  S('v39', 'v39.js', {}, { node: true, timeout: 300 }),
  S('onpage311', 'onpage311.js', {}, { node: true, timeout: 300 }),
  S('types', 'types.js', {}, { node: true, timeout: 300 }),
  S('server39', 'server39.js', {}, { node: true, timeout: 300 }),
  S('newfile', null, {}, { node: true, timeout: 300 }),
  S('server400wait', 'server400wait.js', {}, { node: true, timeout: 300 }),
  S('v411findfolder', null, {}, { node: true, timeout: 300 }),
  S('v420wordpages', null, {}, { node: true, timeout: 300 }),
  S('v421wordpane', null, {}, { node: true, timeout: 300 }),
  S('v423nearpages', null, {}, { node: true, timeout: 300 }),
  S('v423nearmixed', null, {}, { node: true, timeout: 300 }),
  S('v427parted', null, {}, { node: true, timeout: 120 }),
  S('v428wordprint', null, {}, { node: true, timeout: 300 }),
  S('v429wordcomments', null, {}, { node: true, timeout: 120 }),
  S('v429notecomments', null, {}, { node: true, timeout: 120 }),
  S('v434enterword', null, {}, { node: true, timeout: 120 }),
  S('v439wordlines', null, {}, { node: true, timeout: 120 }),
  S('v444tablefit', null, {}, { node: true, timeout: 120 }),
  S('v449windowback', null, {}, { node: true, defaults: true, timeout: 120 }),
  S('v449floattable', null, {}, { node: true, timeout: 120 }),
  S('v452formulawords', null, {}, { node: true, timeout: 120 }),
  S('v442wordwide', null, {}, { defaults: true, fixw: true }),
  S('v443convsections', null, {}, { defaults: true }),
  S('v444cuttable', null, {}, { node: true, timeout: 180 }),
  S('v436booktab', null, {}, { node: true, timeout: 120 }),
  S('v430wordtrack', null, {}, { node: true, timeout: 120 }),
  S('v430trackpages', null, {}, { node: true, timeout: 180 }),
  S('v450formulas', null, {}, { node: true, timeout: 180 }),
  S('v441sectionpages', null, {}, { node: true, timeout: 180 }),
  S('v431wordheads', null, {}, { node: true, timeout: 120 }),
  S('v431headpages', null, {}, { node: true, timeout: 120 }),
  S('v432worddraw', null, {}, { node: true, timeout: 120 }),
  S('v432drawpages', null, {}, { node: true, timeout: 120 }),
  S('v433wordtoc', null, {}, { node: true, timeout: 120 }),
  S('v433tocpages', null, {}, { node: true, timeout: 180 }),
  S('v446wordindex', null, {}, { node: true, timeout: 180 }),
  S('v435quickpages', null, {}, { node: true, timeout: 120 }),
  S('v455fasttype', null, {}, { node: true, timeout: 120 }),
  S('v415inuse', null, {}, { node: true, timeout: 300 }),
  S('v422notebooks', null, {}, { node: true, timeout: 300, defaults: true }),
  S('v423notebookmoves', null, {}, { node: true, timeout: 300, defaults: true }),
  S('v424notebooktrash', null, {}, { node: true, timeout: 300, defaults: true }),
  S('dirty313', 'dirty313.js', {}, { node: true, timeout: 300 }),
  S('anchor313', 'anchor313.js', {}, { node: true, timeout: 300 }),
  S('prefs313', 'prefs313.js', {}, { node: true, timeout: 300 }),
  S('keys314', 'keys314.js', {}, { node: true, timeout: 300 }),
  S('home315', 'home315.js', {}, { node: true, timeout: 300 }),
  S('v316', 'v316.js', {}, { node: true, timeout: 300 }),
  S('v317', 'v317.js', {}, { node: true, timeout: 300 }),
  S('v318', 'v318.js', {}, { node: true, timeout: 300 }),
  S('v319', 'v319.js', {}, { node: true, timeout: 300 }),
  S('v320', 'v320.js', {}, { node: true, timeout: 300 }),
  S('oo320', 'oo320.js', {}, { node: true, timeout: 600 }),
  S('v322', 'v322.js', {}, { node: true, timeout: 300 }),
  S('v324'),
  S('v325'),
  S('v327', 'v327.js', {}, { node: true, timeout: 300 }),
  S('v328', 'v328.js', {}, { node: true, timeout: 400 }),
  S('v329'),
  S('v330'),
  S('v331'),
  S('v332'),
  S('v333'),
  S('v334'),
  S('v335'),
  S('v336'),
  S('v337'),
  S('v420lone', null, {}, { defaults: true }),
  S('v338'),
  S('v338n'),
  S('v338x'),
  S('v338v', 'v338v.js', {}, { node: true, timeout: 300 }),
  S('v339'),
  S('v340w'),
  S('v341n'),
  S('v341a'),
  S('v341t'),
  S('v341c'),
  S('v341s'),
  S('v342w'),
  S('v342c'),
  S('v342p'),
  S('v342h'),
  S('v343c'),
  S('v343r'),
  S('v343l'),
  S('v343p'),
  S('v343b'),
  S('v344'),
  S('v345e'),
  S('v345'),
  S('v345l'),
  S('v345f'),
  S('v345w', null, {}, { fixw: true }),
  S('v348'),
  S('v348i', null, {}, { fixw: true }),
  S('v348f'),
  S('v349'),
  S('v349h'),
  S('v349m'),
  S('v350'),
  S('v351'),
  S('v352'),
  S('v353'),
  S('v356'),
  S('v356b'),
  S('v356c'),
  S('v356s'),
  S('v357d'),
  S('v357p'),
  S('v357u'),
  S('v357z'),
  S('v357c'),
  S('v357t'),
  S('v357r'),
  S('v357i'),
  S('v357h'),
  S('v358n'),
  S('v358g'),
  S('v358b'),
  S('v360'),
  S('v360s'),
  S('v360b'),
  S('v360f'),
  S('v360g'),
  S('v360l'),
  S('v361e'),
  S('v361f'),
  S('v361m'),
  S('v361x'),
  S('v361d'),
  S('v361n'),
  S('v361s'),
  S('v363i'),
  S('v363b'),
  S('v363z'),
  S('v363c'),
  S('v364t'),
  S('v364f'),
  S('v364n'),
  S('v365p'),
  S('v365q'),
  S('v365r'),
  S('v365b'),
  S('v365l'),
  S('v365w'),
  S('v365t'),
  S('v366m'),
  S('v366f'),
  S('v366c'),
  S('v367c'),
  S('v367h'),
  S('v367r'),
  S('v368a'),
  S('v368l'),
  S('v368p'),
  S('v369r'),
  S('v369d'),
  S('v371s'),
  S('v371e'),
  S('v372h'),
  S('v372c'),
  S('v372b'),
  S('v372n'),
  S('v372l'),
  S('v372t'),
  S('v372p'),
  S('v372d'),
  S('v373o'),
  S('v373c'),
  S('v373b'),
  S('v373r'),
  S('v374p'),
  S('v374c'),
  S('v375i'),
  S('v376f'),
  S('v376t'),
  S('v376p'),
  S('v376b'),
  S('v377l'),
  S('v377c'),
  S('v377r'),
  S('v377m'),
  S('v377e'),
  S('v377q'),
  S('v378f'),
  S('v378n'),
  S('v378c'),
  S('v378l'),
  S('v378b'),
  S('v378g'),
  S('v379a'),
  S('v379b'),
  S('v379c'),
  S('v379d'),
  S('v379e'),
  S('v412pagesketch'),
  S('v413places'),
  S('v379f'),
  S('v379g'),
  S('v379h'),
  S('v379i'),
  S('v379j'),
  S('v380a'),
  S('v380s'),
  S('v380t'),
  S('v380u'),
  S('v380v'),
  S('v380b', null, {}, { defaults: true }),
  S('v381a', null, {}, { defaults: true }),
  S('v381g'),
  S('v381f'),
  S('v381v'),
  S('v381c'),
  S('v381q'),
  S('v381e'),
  S('v381p'),
  S('v382r'),
  S('v382p'),
  S('v382n', null, {}, { defaults: true }),
  S('v383o', null, {}, { defaults: true }),
  S('v384c', null, {}, { defaults: true }),
  S('v384p', null, {}, { defaults: true }),
  S('v384g', null, {}, { defaults: true }),
  S('v384q'),
  S('v384r', null, {}, { defaults: true }),
  S('v384s', null, {}, { defaults: true }),
  S('v384t', null, {}, { defaults: true }),
  S('v385', null, {}, { defaults: true }),
  S('v386', null, {}, { defaults: true }),
  S('v386ux', null, {}, { defaults: true }),
  S('v386font', null, {}, { defaults: true }),
  S('v386settings', null, {}, { defaults: true }),
  S('v386noteslayout', null, {}, { defaults: true }),
  S('v386shrinkbound', null, {}, { defaults: true }),
  S('v386colgrid', null, {}, { defaults: true }),
  S('v392colrows', null, {}, { defaults: true }),
  S('v386stylesprefs', null, {}, { defaults: true }),
  S('v386styleworkspace', null, {}, { defaults: true }),
  S('v386menus', null, {}, { defaults: true }),
  S('v386compactgroups', null, {}, { defaults: true }),
  S('v386menufocus', null, {}, { defaults: true }),
  S('v386recentfiles', null, {}, { defaults: true }),
  S('v386printcomplete', null, {}, { defaults: true }),
  S('v386draftdeadline', null, {}, { defaults: true }),
  S('v386omit', null, {}, { defaults: true }),
  S('v386integrity', null, {}, { defaults: true }),
  S('v386wordlinks', null, {}, { defaults: true }),
  S('v386bookedges', null, {}, { defaults: true }),
  S('v386editing', null, {}, { defaults: true }),
  S('v386pluginreload', null, {}, { defaults: true }),
  S('v386wordcolors', null, {}, { defaults: true }),
  S('v386tallblocks', null, {}, { defaults: true }),
  S('v386extensions', null, {}, { defaults: true }),
  S('v386namefield', null, {}, { defaults: true }),
  S('v386backgrounddraft', null, {}, { defaults: true }),
  S('v386wordpaste', null, {}, { defaults: true }),
  S('v386fitpage', null, {}, { defaults: true }),
  S('v386history', null, {}, { defaults: true }),
  S('v419backups', null, {}, { defaults: true }),
  S('v419typing', null, {}, { defaults: true }),
  S('v420drafts', null, {}, { defaults: true }),
  S('v426objectmark', null, {}, { defaults: true }),
  S('v427pasteobjects', null, {}, { defaults: true }),
  S('v439untouched', null, {}, { defaults: true }),
  S('v440linkfield', null, {}, { defaults: true }),
  S('v448wordmarks', null, {}, { defaults: true }),
  S('v449wordmath', null, {}, { defaults: true }),
  S('v451wordcap', null, {}, { defaults: true }),
  S('v452wordlang', null, {}, { defaults: true }),
  S('v453wordwrap', null, {}, { defaults: true }),
  S('v454wordfields', null, {}, { defaults: true }),
  S('v455wordlook', null, {}, { defaults: true }),
  S('v455picturekeep', null, {}, { defaults: true }),
  S('v459picturealign', null, {}, { defaults: true }),
  S('v456typeafternote', null, {}, { defaults: true }),
  S('v457notelook', null, {}, { defaults: true }),
  S('v458columnbreak', null, {}, { defaults: true }),
  S('v459wordpassword', null, {}, { defaults: true, sealed: true }),
  S('v449wordkeep', null, {}, { defaults: true }),
  S('v450wordmoved', null, {}, { defaults: true }),
  S('v452wordcommands', null, {}, { defaults: true }),
  S('v441wordsections', null, {}, { defaults: true }),
  S('v423designform', null, {}, { defaults: true, fallback: true }),
  S('v421printask', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v421autosave', null, {}, { defaults: true }),
  S('v424foldercopy', null, {}, { defaults: true, fixw: true }),
  S('v425folderui', null, {}, { defaults: true }),
  S('v428copylock', null, {}, { defaults: true }),
  S('v436bigbackup', null, {}, { defaults: true }),
  S('v439headedit', 'v439headedit.js', {}, { node: true, defaults: true, timeout: 300 }), // עכבר אמיתי
  S('v443notepages', 'v443notepages.js', {}, { node: true, defaults: true, timeout: 300 }),
  S('v440slowstart', 'v440slowstart.js', {}, { node: true }),
  S('v422lostnotes', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v386warm', null, {}, { defaults: true }),
  S('v387stopped', null, {}, { defaults: true }),
  S('v387leak', null, {}, { defaults: true }),
  S('v387tpl'),
  S('v387find'),
  S('v387styletabs'),
  S('v387crash', 'v387crash.js', {}, { node: true, defaults: true, timeout: 300 }),
  S('v386n', null, {}, { fix: true }),
  S('v386t', null, {}, { fix: true }),
  S('v386p', null, {}, { fix: true }),
  S('v388pages'),
  S('v389'),
  S('v389p'),
  S('v389s'),
  S('v390'),
  S('v390n'),
  S('v390p'),
  S('v411sidemarks', null, {}, { defaults: true }),
  S('v412saved', null, {}, { defaults: true }),
  S('v413typed', null, {}, { defaults: true }),
  S('v414refs', null, {}, { defaults: true }),
  S('v415locks', null, {}, { defaults: true, fallback: true }),
  S('v416latenotes', null, {}, { defaults: true, fallback: true }),
  S('v391'),
  S('v392'),
  S('v392b', null, {}, { defaults: true }),
  S('v392c', null, {}, { defaults: true }),
  S('v391f'),
  S('v391b'),
  S('v391p'),
  S('v391coltables', null, {}, { defaults: true }),
  S('v392styles', null, {}, { defaults: true }),
  S('v392stylesets', null, {}, { defaults: true }),
  S('v392stylestools', null, {}, { defaults: true }),
  S('v392stylesword', null, {}, { defaults: true, fixw: true }),
  S('v392view', null, {}, { defaults: true }),
  S('v407chapters', null, {}, { defaults: true }),
  S('v392viewtree', null, {}, { defaults: true }),
  S('v392viewmode', null, {}, { defaults: true }),
  S('v392viewword', null, {}, { defaults: true, fix: true }),
  S('v392refs', null, {}, { defaults: true }),
  S('v392refsdlg', null, {}, { defaults: true }),
  S('v392refsdocx', null, {}, { defaults: true }),
  S('v392refsword', null, {}, { defaults: true, fixw: true }),
  S('v392refsbook', null, {}, { defaults: true, fallback: true }),
  S('v392page', null, {}, { defaults: true }),
  S('v392pagebook', null, {}, { defaults: true }),
  S('v392pagehead', null, {}, { defaults: true }),
  S('v392pagedocx', null, {}, { defaults: true }),
  S('v441headsconv', null, {}, { defaults: true }),
  S('v442savefree', null, {}, { node: true }),
  S('v392track', null, {}, { defaults: true }),
  S('v392trackdocx', null, {}, { defaults: true }),
  S('v392trackview', null, {}, { defaults: true }),
  S('v392trackrandom', null, {}, { defaults: true }),
  S('v392clip', null, {}, { defaults: true }),
  S('v392clipfmt', null, {}, { defaults: true }),
  S('v392clipword', null, {}, { defaults: true, fix: true }),
  S('v392typing', null, {}, { defaults: true }),
  S('v392typing2', null, {}, { defaults: true }),
  S('v392typing3', null, {}, { defaults: true }),
  S('v392para', null, {}, { defaults: true }),
  S('v392paratabs', null, {}, { defaults: true }),
  S('v392paramove', null, {}, { defaults: true }),
  S('v392paradlg', null, {}, { defaults: true }),
  S('v392paraword', null, {}, { defaults: true, fixw: true }),
  S('v392lists', null, {}, { defaults: true }),
  S('v392listsui', null, {}, { defaults: true }),
  S('v392listsword', null, {}, { defaults: true }),
  S('v392pics', null, {}, { defaults: true }),
  S('v392picsobj', null, {}, { defaults: true }),
  S('v392picsfile', null, {}, { defaults: true }),
  S('v392decor', null, {}, { defaults: true }),
  S('v392decorbook', null, {}, { defaults: true, fallback: true }),
  S('v392decordocx', null, {}, { defaults: true }),
  S('v392tables', null, {}, { defaults: true }),
  S('v392tables2', null, {}, { defaults: true }),
  S('v392tables3', null, {}, { defaults: true }),
  S('v392tables4', null, {}, { defaults: true, fixw: true }),
  S('v431wordtables', null, {}, { defaults: true, fixw: true }),
  S('v432wordlooks', null, {}, { defaults: true, fixw: true }),
  S('v441wordfaces', null, {}, { defaults: true, fixw: true }),
  S('v443notesettings', null, {}, { defaults: true }),
  S('v444noteconvert', null, {}, { defaults: true }),
  S('v445carrydecos', null, {}, { defaults: true }),
  S('v447spanpages', null, {}, { defaults: true }),
  S('v448printblank', null, {}, { defaults: true }),
  S('v452sametyped', null, {}, { defaults: true }),
  S('v453manynotes', null, {}, { defaults: true }),
  S('v392tablelook', null, {}, { defaults: true }),
  S('v392tablelook2', null, {}, { defaults: true }),
  S('v392tablelook3', null, {}, { defaults: true, fixw: true }),
  S('v392review', null, {}, { defaults: true }),
  S('v392reviewproof', null, {}, { defaults: true }),
  S('v392reviewinfo', null, {}, { defaults: true }),
  S('v392reviewlock', null, {}, { defaults: true }),
  S('v392reviewprint', null, {}, { defaults: true }),
  S('v392reviewfiles', null, {}, { defaults: true }),
  S('v392reviewcompare', null, {}, { defaults: true }),
  S('v393layout', null, {}, { defaults: true, fallback: true }),
  S('v393editing', null, {}, { defaults: true }),
  S('v393monkey', null, {}, { defaults: true, fallback: true, timeout: 600 }),
  S('v393code', null, {}, { defaults: true }),
  S('v440latestore', 'v440latestore.js', {}, { node: true, defaults: true }), // מאגר הטיוטות עונה באיחור
  S('v393mini', 'v393mini.js', {}, { node: true, defaults: true }), // עכבר אמיתי
  S('v393ux', null, {}, { defaults: true }),
  S('v394panefit', null, {}, { defaults: true }),
  S('v393integrity', null, {}, { defaults: true }),
  S('v394ornlib', null, {}, { defaults: true }),
  S('v394orntitle', null, {}, { defaults: true, fallback: true }),
  S('v394orndocx', null, {}, { defaults: true }),
  S('v394frames', null, {}, { defaults: true }),
  S('v394framesui', null, {}, { defaults: true }),
  S('v394piecesart', null, {}, { defaults: true, fallback: true }),
  S('v394piecesdocx', null, {}, { defaults: true }),
  S('v394piecesdlg', null, {}, { defaults: true }),
  S('v394pages', null, {}, { defaults: true }),
  S('v394heads', null, {}, { timeout: 300 }),
  S('v394headsdocx'),
  S('v394fitdocx', null, {}, { defaults: true }),
  S('v394fitpages', null, {}, { defaults: true, timeout: 300 }),
  S('v394fitui', null, {}, { defaults: true }),
  S('v394cells', null, {}, { defaults: true }),
  S('v394cellnotes', null, {}, { defaults: true }),
  S('linesquality', null, {}, { timeout: 600 }),
  S('v392w'),
  S('v392r'),
  S('v392l'),
  S('v392u'),
  S('v394shapes', null, {}, { defaults: true }),
  S('v394compare', null, {}, { defaults: true }),
  S('v394comparerandom', null, {}, { defaults: true, timeout: 300 }),
  S('v394small', null, {}, { defaults: true }),
  S('v394smallui', null, {}, { defaults: true }),
  S('v394inline', null, {}, { defaults: true }),
  S('v393find'),
  S('v400margins'),
  S('v401wordlayout', null, {}, { defaults: true }),
  S('v402wordconvert', null, {}, { defaults: true, fixw: true }),
  S('convertedbook', null, {}, { defaults: true, fixw: true }),
  S('v402wordcopy', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v403wordview', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v404wordrecord', null, {}, { defaults: true, fixw: true, shared: true, fallback: true }),
  S('v405wordchoices', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v407gotoline', null, {}, { defaults: true }),
  S('v409panespeed', null, {}, { defaults: true }),
  S('v410findscope', null, {}, { defaults: true }),
  S('v406wordprint', 'v406wordprint.js', {}, { node: true, defaults: true }),
  S('v446wordtableprint', 'v446wordtableprint.js', {}, { node: true, defaults: true }),
  // מסמך Word בטורים, כמו ב־Word, והפס הצהוב לפי סוג הקובץ
  S('v414wordcols', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v423tallnotes', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v433bigopen', null, {}, { defaults: true }),
  S('v434bigfind', null, {}, { defaults: true }),
  S('v435coldraw', null, {}, { defaults: true }),
  S('v436viewback', null, {}, { defaults: true }),
  S('v437colfirst', null, {}, { defaults: true }),
  S('v438longtype', null, {}, { defaults: true }),
  S('v418wordpics', null, {}, { defaults: true }),
  S('v421trackbulk', null, {}, { defaults: true }),
  S('v425sidemenu', null, {}, { defaults: true }),
  S('v426sidedrag', null, {}, { defaults: true }),
  S('v419wordnumbers', null, {}, { defaults: true }),
  S('v420lostpics', null, {}, { defaults: true }),
  S('v388same'),
  S('v380d'),
  S('v376s', 'v376s.js', {}, { node: true, defaults: true }),
  S('v376h', 'v376h.js', {}, { node: true, defaults: true }),
  S('ux-navigation'),
  S('ux-settings'),
  S('ux-notes'),
  S('ux-print'),
  S('ux-files'),
  S('ux-references'),
  S('visual-surfaces'),
  S('visual-commands'),
  S('visual-dialogs'),
  S('visual-ribbon'),
  S('visual-dialog-shell'),
  S('visual-layout-dialogs'),
  S('visual-note-dialogs'),
  S('visual-file-dialogs'),
  S('visual-popups'),
  S('v341p', 'v341p.js', {}, { node: true, timeout: 200 }),
  S('v338s', 'v338s.js', {}, { node: true, timeout: 400 }),
  // תרחישי עימוד ועריכה ותיקים בהגדרות ברירת המחדל
  ...['smoke', 'mb1', 'tbl', 'foot', 'keep', 'just', 'br', 'editing', 'notes'].map(n => D(n)),
  // בדוגמאות יש טקסט מקביל, ובפרקים תבנית לפרק: שניהם במנוע הקודם
  ...['chap', 'ex', 'exh'].map(n => D(n, { fallback: true })),
  S('v387cycles', null, {}, { node: true }),
  // מצב תאימות Word
  S('wordmode', null, {}, { fixw: true }),
  S('v394notekeep', null, {}, { defaults: true, fixw: true }),
  S('v394onpagespace', null, {}, { defaults: true }),
  S('v410pagegaps', null, {}, { defaults: true }),
  S('v410noteslines', null, {}, { defaults: true }),
  S('v410bodygap', null, {}, { defaults: true }),
  S('v414firstopen'),
  S('v410aligntpl', null, {}, { defaults: true }),
  S('v421respace', null, {}, { defaults: true }),
  S('v395gemara'),
  S('v409notegap', null, {}, { defaults: true }),
  S('v409templates'),
  S('v412foldedgroups', null, {}, { defaults: true }),
  S('v411lastlines', null, {}, { defaults: true, fallback: true }),
  S('v412printtemplate', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v414writelast', null, {}, { defaults: true }),
  S('v404leafletturn'),
  S('v413hangtext', null, {}, { defaults: true }),
  S('v410leafletmove', 'v410leafletmove.js', {}, { node: true }),
  S('v409viewswitch', null, {}, { defaults: true, fixw: true, fallback: true }),
  S('v410onpagekeys', null, {}, { node: true, defaults: true, timeout: 300 }),
  S('v422notesonpage', null, {}, { node: true, defaults: true, timeout: 300 })
]
// ---------- נרמול: מסירים מה שמשתנה מהרצה להרצה (זמנים, מזהים אקראיים, קבצים בקידוד base64) ----------
const DROP = new Set(['b64', 'ms', 't', 'time', 'dt', 'elapsed', 'files'])
function norm(x) {
  if (Array.isArray(x)) return x.map(norm)
  if (x && typeof x === 'object') {
    const o = {}
    for (const k of Object.keys(x)) if (!DROP.has(k)) o[k] = norm(x[k])
    return o
  }
  if (typeof x === 'string')
    return x
      .replace(/\d\d:\d\d(:\d\d)?/g, 'HH:MM')
      .replace(/\d+(\.\d+)?\s?(ms|מ״ש)\b/g, 'Nms')
      .replace(/data-bid\\?"?[:=]\\?"[0-9a-z]+/g, 'data-bid=ID')
      .replace(/\b(?=[0-9a-z]*\d[0-9a-z]*\d)[a-z]{0,3}[0-9a-z]{9,}\b/g, 'ID')
      .replace(/\/tmp\/[^\s"']+/g, '/tmp/…')
      .replace(/(pptr:evaluate|data:text\/javascript)[^\s)]*/g, '…')
  if (typeof x === 'number' && !Number.isInteger(x)) return Math.round(x * 10) / 10
  return x
}
function firstJSON(t) {
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '{' || t[i] === '[') {
      try {
        let depth = 0,
          inS = false,
          esc = false
        for (let j = i; j < t.length; j++) {
          const c = t[j]
          if (inS) {
            if (esc) esc = false
            else if (c === '\\') esc = true
            else if (c === '"') inS = false
            continue
          }
          if (c === '"') inS = true
          else if (c === '{' || c === '[') depth++
          else if (c === '}' || c === ']') {
            depth--
            if (!depth) return [JSON.parse(t.slice(i, j + 1)), t.slice(j + 1)]
          }
        }
      } catch (e) {}
    }
  }
  return [null, t]
}
// ---------- הרצה ----------
async function runScenario(browser, t) {
  const ctx = await browser.createBrowserContext(),
    p = await ctx.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e.message || e).split('\n')[0]))
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errs.push(m.text().slice(0, 200))
  })
  await p.evaluateOnNewDocument(() => {
    const ce = console.error
    console.error = (...a) => ce(...a.map(x => (x instanceof Error ? 'Error: ' + x.message : x)))
  })
  for (const [k, v] of Object.entries(t.env))
    await p.evaluateOnNewDocument(
      (k, v) => {
        window[k] = /^\d+$/.test(v) ? +v : v
      },
      k,
      v
    )
  // וחיבור חדש בעימוד תורני (הבדיקות הישנות נבנו עליו; v327 בודק את פריסת ההדפסה)
  // ברירת המחדל היא תצוגת דפים וסרגל ביאורים. הבדיקות הישנות נבנו על כתיבה רציפה בלי הסרגל – שומרים עליהן כך (v32 בודק את ברירת המחדל)
  if (!t.defaults)
    await p.evaluateOnNewDocument(
      (ENGINE, FILL) => {
        try {
          const k = 'ktav-studio-prefs',
            o = JSON.parse(localStorage.getItem(k) || '{}')
          if (!('writeLayout' in o)) o.writeLayout = 'flow'
          if (!('noteStrip' in o)) o.noteStrip = 'off'
          if (!('newDocLayout' in o)) o.newDocLayout = 'torani'
          // חלונית העימוד – כל החיבור, כמו לפני העימוד החלקי (v374p בודקת את ברירת המחדל)
          if (!('paneScope' in o)) o.paneScope = 'all'
          if (!('paneRefresh' in o)) o.paneRefresh = 'auto'
          // מנוע העימוד הקודם, שהתוצאות נבנו עליו. KY_ENGINE=lines מריץ את הבדיקות על מנוע השורות
          if (!('layoutEngine' in o)) o.layoutEngine = ENGINE
          // מילוי העמודים והזוג הצמוד (v378f בודקת אותם) – התוצאות השמורות הן בלעדיהם. KY_FILL=on – איתם
          if (!('bookFill' in o)) o.bookFill = FILL
          if (!('bookPair' in o)) o.bookPair = FILL
          if (!('noteGaps' in o)) o.noteGaps = FILL
          if (!('bookSides' in o)) o.bookSides = FILL
          // קיצור של סוג אחר בתוך ביאור חוזר לגוף, כמו קודם (v378n בודקת ביאור בתוך ביאור)
          // תבנית משנה ברורה בלי המראה החדש שלה (v380v בודקת אותו)
          if (!('mbLook' in o)) o.mbLook = 'off'
          // דפים או רציף – התצוגה האחרונה, בלי קשר לעימוד (v381a בודקת את ברירת המחדל)
          if (!('writeByKind' in o)) o.writeByKind = false
          if (!('noteInNote' in o)) o.noteInNote = 'off'
          // ישר למסמך, בלי מסך הפתיחה (v376s בודקת אותו)
          if (!('startScreen' in o)) o.startScreen = false
          // הסידור הקודם של חיבור חדש ומערכות הביאורים (v379a בודקת את הממשק המוכר)
          if (!('familiarUi' in o)) o.familiarUi = false
          localStorage.setItem(k, JSON.stringify(o))
        } catch (e) {}
      },
      process.env.KY_ENGINE || 'book',
      process.env.KY_FILL || 'off'
    )
  // בדיקות מלאי ישנות נשמרות להשוואה מדויקת במצב הקודם; בדיקות UX נפרדות בודקות את ברירות המחדל החדשות.
  if (t.legacyUX?.length)
    await p.evaluateOnNewDocument(keys => {
      const k = 'ktav-studio-prefs'
      try {
        const o = JSON.parse(localStorage.getItem(k) || '{}')
        for (const key of keys) o[key] = false
        localStorage.setItem(k, JSON.stringify(o))
      } catch {}
    }, t.legacyUX)
  if (t.fix) {
    const fix = {}
    for (const f of fs
      .readdirSync(fixdir)
      .filter(f => f.endsWith('.docx'))
      .sort())
      fix[f] = fs.readFileSync(path.join(fixdir, f)).toString('base64')
    await p.evaluateOnNewDocument(f => {
      window.FIX = f
    }, fix)
  }
  if (t.fixw) {
    const fix = {},
      d = path.join(fixdir, 'wordmode')
    for (const f of fs
      .readdirSync(d)
      .filter(f => f.endsWith('.docx'))
      .sort())
      fix[f] = fs.readFileSync(path.join(d, f)).toString('base64')
    await p.evaluateOnNewDocument(f => {
      window.FIXW = f
    }, fix)
  }
  // קובצי Word ישנים: קובצי fodt שלנו, שנשמרו כ־‎.doc ב־LibreOffice
  if (t.olddoc)
    await p.evaluateOnNewDocument(
      (text, drawings) => {
        window.OLDDOC = text
        window.OLDDRAWINGS = drawings
      },
      ...['old-word.doc', 'old-drawings.doc'].map(f => fs.readFileSync(path.join(fixdir, f)).toString('base64'))
    )
  // אותו מסמך בסיסמה ‎אבגד1, מוצפן בשני כלים אחרים: LibreOffice (Standard) ו־msoffcrypto-tool‏ (Agile)
  if (t.sealed)
    await p.evaluateOnNewDocument(
      (standard, agile) => {
        window.SEALED = { standard, agile }
      },
      ...['sealed/standard.docx', 'sealed/agile.docx'].map(f =>
        fs.readFileSync(path.join(fixdir, f)).toString('base64')
      )
    )
  // המפרטים ומסמכי הבדיקה המשותפים לשלוש התוכנות
  if (t.shared) {
    const files = {},
      d = path.join(here, '..', 'shared')
    for (const f of fs.readdirSync(d).filter(f => f.endsWith('.json')))
      files[f] = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))
    await p.evaluateOnNewDocument(f => {
      window.SHARED = f
    }, files)
  }
  if (t.fixv32) {
    const fix = {},
      d = path.join(fixdir, 'v32')
    for (const f of fs.readdirSync(d)) fix[f] = fs.readFileSync(path.join(d, f)).toString('base64')
    await p.evaluateOnNewDocument(f => {
      window.FIXV32 = f
    }, fix)
  }
  if (t.notedocs) {
    const d = path.join(here, '..', 'shared'),
      files = {}
    for (const f of fs.readdirSync(d).filter(f => f.endsWith('.docx')))
      files[f] = fs.readFileSync(path.join(d, f)).toString('base64')
    const expected = JSON.parse(fs.readFileSync(path.join(d, 'note-docs.json'), 'utf8'))
    await p.evaluateOnNewDocument(
      f => {
        window.NOTEDOCS = f
      },
      { expected, files }
    )
  }
  if (t.compat)
    await p.evaluateOnNewDocument(
      c => {
        window.COMPAT = c
      },
      JSON.parse(fs.readFileSync(path.join(fixdir, 'compat.json'), 'utf8'))
    )
  // settle(ms) – המתנה בתוך תרחיש: הזמן שביקשו, ואחריו עד שהדף פנוי. במחשב עמוס חלון או עימוד שהתחילו להיבנות
  // עדיין לא גמורים אחרי זמן קבוע. דף פנוי = ארבעה שעונים קצרים ברצף שלא איחרו; אחרי עשר שניות ממשיכים בכל מקרה
  await p.evaluateOnNewDocument(() => {
    const sleep = ms => new Promise(r => setTimeout(r, ms))
    window.settle = async ms => {
      await sleep(ms)
      const until = performance.now() + 10000
      for (let free = 0; free < 4 && performance.now() < until;) {
        const from = performance.now()
        await sleep(15)
        free = performance.now() - from < 35 ? free + 1 : 0
      }
    }
  })
  await p.goto('file://' + html)
  await opened(p, 2500)
  const code = fs.readFileSync(path.join(here, t.file), 'utf8')
  let res
  try {
    res = await Promise.race([
      p.evaluate(`(async()=>{${code}})()`),
      new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), (t.timeout || 300) * 1000))
    ])
  } catch (e) {
    res = { _threw: String(e.message).split('\n')[0] }
  }
  // בהגדרות ברירת המחדל מעבר למנוע הקודם הוא כשל, אלא אם התרחיש מצפה לו (fallback)
  const log = await p.evaluate(() => import('ky/src/layout/choose.js').then(m => m.engineLog)).catch(() => null)
  t.engines = log
  if (t.defaults && !t.fallback && log?.why.length) res = { _fallback: [...new Set(log.why)], _result: res }
  await ctx.close()
  if (t.post === 'docxcheck') res = postDocx(res)
  if (errs.length) res = { _result: res, _errors: errs.slice(0, 10) }
  return res
}
function runNode(t) {
  return new Promise(ok => {
    const c = spawn(
      process.execPath,
      [...(t.defaults ? [] : ['--require', path.join(here, 'old-start.js')]), path.join(here, t.file), html],
      { cwd: here, env: { ...process.env, CHROME } }
    )
    let o = ''
    c.stdout.on('data', d => (o += d))
    c.stderr.on('data', d => (o += d))
    const timer = setTimeout(() => c.kill(), (t.timeout || 300) * 1000)
    c.on('close', () => {
      clearTimeout(timer)
      const [j, rest] = firstJSON(o)
      let r = j ?? { _raw: o.slice(0, 400) }
      const m = rest.match(/ERRORS[\s\S]*/)
      if (m) r = { _result: r, _errors: m[0].slice(0, 400) }
      ok(r)
    })
  })
}
function postDocx(res) {
  if (!res || !res.files) return res
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kydocx-'))
  for (const [k, v] of Object.entries(res.files)) fs.writeFileSync(path.join(dir, k), Buffer.from(v, 'base64'))
  fs.writeFileSync(path.join(dir, 'probe.json'), JSON.stringify(res.probe))
  try {
    res.check = JSON.parse(
      execFileSync(
        process.platform === 'win32' ? 'python' : 'python3',
        [path.join(here, 'docxcheck.py'), dir, path.join(dir, 'probe.json')],
        { encoding: 'utf8', timeout: 600000 }
      )
    )
  } catch (e) {
    res.check = 'SKIP ' + String(e.message).split('\n')[0]
  }
  return res
}
/** הטבלה שמוצגת בדף של ההרצה ב־GitHub */
function summary(results, n) {
  const names = s =>
    results
      .filter(r => r.status === s)
      .map(r => '`' + r.t.name + '`')
      .join(', ') || '–'
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      `### חלק ${SHARD} מתוך ${SHARDS}: ${results.length} בדיקות`,
      '',
      '| תוצאה | כמה | אילו |',
      '|---|---|---|',
      `| עבר | ${n('PASS')} | |`,
      `| נפל | ${n('FAIL')} | ${names('FAIL')} |`,
      `| בלי תוצאה צפויה | ${n('NEW')} | ${names('NEW')} |`,
      `| לא הושוו כאן | ${n('LOCAL')} | ${names('LOCAL')} |`,
      `| דולג | ${n('SKIP')} | ${names('SKIP')} |`,
      '',
      ''
    ].join('\n')
  )
}
;(async () => {
  if (!fs.existsSync(html)) {
    console.error('HTML not found: ' + html + '\nבנו קודם: python ../../source/build.py /tmp/ky.html')
    process.exit(2)
  }
  fs.mkdirSync(expdir, { recursive: true })
  const T0 = Date.now() - 1000
  const list = SUITE.filter(t => !ONLY || ONLY.includes(t.name)).filter((_, i) => i % SHARDS === SHARD - 1)
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    protocolTimeout: 900000
  })
  const results = []
  let next = 0
  async function worker() {
    while (next < list.length) {
      const t = list[next++]
      const t0 = Date.now()
      let r
      try {
        r = t.node ? await runNode(t) : await runScenario(browser, t)
      } catch (e) {
        r = { _threw: String(e.message) }
      }
      // ב־Windows – expected/win32/<שם>.json אם קיים (בדיקות שתלויות בגופני המערכת: מיקומים בפיקסלים, קיפול הסרגל, רשימת גופנים)
      const efw = path.join(expdir, 'win32', t.name + '.json'),
        got = norm(r),
        ef = process.platform === 'win32' && fs.existsSync(efw) ? efw : path.join(expdir, t.name + '.json')
      let status
      if (got && got.skip === true)
        status = 'SKIP' // כלי חיצוני חסר (למשל ONLYOFFICE ב־oo320)
      else if (HOSTED && fs.existsSync(efw)) status = 'LOCAL'
      else if (UPDATE) {
        fs.writeFileSync(ef, JSON.stringify(got, null, 1) + '\n')
        status = 'UPDATED'
      } else if (!fs.existsSync(ef)) status = 'NEW'
      else status = JSON.stringify(JSON.parse(fs.readFileSync(ef, 'utf8'))) === JSON.stringify(got) ? 'PASS' : 'FAIL'
      results.push({ t, status, got, ef, sec: ((Date.now() - t0) / 1000).toFixed(0) })
      console.log(status.padEnd(8), t.name.padEnd(16), ((Date.now() - t0) / 1000).toFixed(0) + 's')
    }
  }
  await Promise.all(Array.from({ length: Math.min(JOBS, list.length) }, worker))
  // בדיקות שתלויות בתזמון (שרת אמיתי, סגירת חלון) נכשלות לפעמים רק בעומס של הרצה מלאה: עוד הרצה אחת, לבד, בסוף
  const TIMING = new Set(['v31', 'dirty313', 'server39', 'inbox'])
  if (!UPDATE)
    for (const res of results) {
      if (res.status !== 'FAIL' || !TIMING.has(res.t.name)) continue
      let r
      try {
        r = res.t.node ? await runNode(res.t) : await runScenario(browser, res.t)
      } catch (e) {
        r = { _threw: String(e.message) }
      }
      const got = norm(r)
      if (JSON.stringify(JSON.parse(fs.readFileSync(res.ef, 'utf8'))) !== JSON.stringify(got)) continue
      res.status = 'PASS'
      res.got = got
      console.log('PASS'.padEnd(8), res.t.name.padEnd(16), '(בהרצה חוזרת)')
    }
  // ב־Windows מחיקת הפרופיל הזמני של Chrome נכשלת לפעמים (EPERM, קובץ נעול) או נתקעת בניסיונות חוזרים – לא להפיל ולא לתקוע את הדוח
  try {
    await Promise.race([browser.close(), new Promise(r => setTimeout(r, 15000))])
  } catch (e) {
    console.log('note: browser.close: ' + String(e.message).split('\n')[0])
  }
  // ב־Windows הנתיבים /tmp/... בבדיקות הם D:\tmp\... – פרופילי Chrome של כל הרצה (כ־1GB). מוחקים את מה שנוצר בהרצה הזו
  // רק שמות שהבדיקות עצמן יוצרות (ud…-, ky…-) ושנוצרו בהרצה הזו – קובץ אחר שנוצר שם באותו זמן לא נמחק
  if (process.platform === 'win32') {
    const tdir = path.resolve('/tmp'),
      OURS = /^(ud|ky)[0-9a-z]*-/i
    try {
      for (const n of fs.readdirSync(tdir)) {
        if (!OURS.test(n)) continue
        const p = path.join(tdir, n)
        try {
          if (fs.statSync(p).birthtimeMs >= T0)
            fs.rmSync(p, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 })
        } catch {}
      }
    } catch {}
  }
  const bad = results.filter(r => r.status === 'FAIL' || r.status === 'NEW')
  for (const r of bad) {
    console.log('\n=== ' + r.status + ' ' + r.t.name + ' (' + r.t.file + ')')
    if (r.status === 'NEW') {
      console.log(JSON.stringify(r.got).slice(0, 600))
      continue
    }
    const a = JSON.stringify(JSON.parse(fs.readFileSync(r.ef, 'utf8')), null, 1).split('\n'),
      b = JSON.stringify(r.got, null, 1).split('\n')
    let shown = 0
    for (let i = 0; i < Math.max(a.length, b.length) && shown < 12; i++)
      if (a[i] !== b[i]) {
        console.log(
          '  line ' +
            (i + 1) +
            '\n   expected: ' +
            (a[i] ?? '').trim().slice(0, 160) +
            '\n   got:      ' +
            (b[i] ?? '').trim().slice(0, 160)
        )
        shown++
      }
    const fail = path.join(os.tmpdir(), 'ky-got-' + r.t.name + '.json')
    fs.writeFileSync(fail, JSON.stringify(r.got, null, 1))
    console.log('  full result: ' + fail)
  }
  const n = s => results.filter(r => r.status === s).length
  if (process.env.GITHUB_STEP_SUMMARY) summary(results, n)
  console.log(
    `\n${results.length} tests: ${n('PASS')} pass, ${n('FAIL')} fail, ${n('NEW')} new${n('SKIP') ? ', ' + n('SKIP') + ' skipped' : ''}${n('LOCAL') ? ', ' + n('LOCAL') + ' not compared here' : ''}${UPDATE ? ', ' + n('UPDATED') + ' updated' : ''}`
  )
  const group = (name, pick) => {
    const list = results.filter(r => pick(r.t)),
      sum = k => list.reduce((a, r) => a + (r.t.engines?.[k] || 0), 0),
      ok = list.filter(r => r.status === 'PASS').length
    if (list.length)
      console.log(`  ${name}: ${ok}/${list.length} pass; layouts: ${sum('lines')} lines, ${sum('book')} book`)
  }
  group('new install settings', t => !t.node && t.defaults && !t.fallback)
  group('new install, expected fallback', t => !t.node && t.defaults && t.fallback)
  group('older settings', t => !t.node && !t.defaults)
  group('launcher and tools', t => t.node)
  process.exit(bad.length && !UPDATE ? 1 : 0)
})()
