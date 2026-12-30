#!/usr/bin/env python3
# סידור קבצי העיצוב לפי נושא במקום לפי גרסה, בלי לשנות את הקסקדה.
# כל כלל מקבל נושא לפי הסלקטור. כלל שהעברה לנושא מוקדם הייתה מקדימה אותו לפני כלל קודם שעלול להתנגש בו
# (אותה תכונה, ואותו אלמנט אפשרי בחלק האחרון של הסלקטור) – נשאר בנושא של הכלל הקודם, כך שהסדר ביניהם נשמר.
# שימוש: python3 tools/css-topics.py src/styles  (כותב את הקבצים החדשים ומוחק את הישנים; README נכתב ביד)
# אחרי הרצה מלאה – גם --split07 (קובץ 07 אחד מפוצל לחמישה לפי נושא)
import re, sys, glob, os, collections, json, hashlib

TOPICS = [
  ('01-base', 'בסיס: משתנים, גופן, כפתורים ושדות, אייקונים', [r'^:root', r'^html', r'^body\b', r'^\*', r'^\.btn\b', r'^button\b', r'^input', r'^select', r'^svg\.ki', r'\.ki\b', r'^\.hint\b', r'^a\b', r'^@font-face', r'^@keyframes']),
  ('02-shell', 'מעטפת: שורת כותרת, לשוניות מסמכים, סרגל, שורת מצב, חלוניות צד', [r'\.titlebar', r'\.doctab', r'\.qa\b', r'\.qa-', r'\.tb-btn', r'\.brand', r'\.newtab', r'\.savestate', r'\.rb\b', r'\.rgroup', r'\.rtab', r'\.ribbon', r'\.rsep', r'\.status', r'\.seg\b', r'\.wl-toggle', r'\.outline', r'\.ol-', r'\.side', r'\.sp-', r'\.workspace', r'\.ws-', r'\.pane', r'\.split', r'\.notestrip', r'\.ns-', r'\.word-bar', r'\.alertbar', r'\.banner', r'\.hgal', r'\.sty-', r'\.alert-bar', r'\.side-handle', r'\.pages-handle', r'\.desk-', r'\.main\b', r'\.zoomv', r'\.leaf-pane', r'\.text-tools', r'\.np-', r'^@media ?\(max-width', r'^@media screen']),
  ('03-editor', 'העורך: פסקאות, ביאורים, הערות מגיה, קישורים, טאבים, הזחות, אות פתיחה', [r'\.ky-doc', r'\.ProseMirror', r'\.blk\b', r'\.nref', r'\.nmark', r'\.note-', r'\.ky-cmt', r'\.ky-link', r'\.xref', r'\.tabch', r'\.smart-indent', r'\.dropcap', r'\.goblet', r'\.gb-', r'\.cs-', r'\.hnum', r'\.snum', r'\.sl\b', r'\.paper\b', r'\.editor']),
  ('04-pages', 'עמודי הספר: העימוד התורני, דף שער, תצוגה מקדימה', [r'\.page\b', r'\.page-', r'\.flow-', r'\.adaptive', r'\.pv-', r'\.pages(?![-\w])', r'\.titlepage', r'\.tp-', r'\.notes-rule', r'\.book', r'\.spread', r'\.onpage', r'\.op-', r'\.pv\b', r'\.bk-', r'\.box-runs', r'\.sh\b', r'\.sh-']),
  ('05-pagewrite', 'דפים בכתיבה ופריסת הדפסה', [r'\.pw-', r'\.pw\b', r'\.standard-sheet', r'\.pl-', r'table\.pw-headrep']),
  ('06-print', 'הדפסה', [r'^@media print', r'#print-root', r'\.print-', r'\.standard-print', r'\.press-', r'\.sheet-shell', r'\.shp-', r'\.pf-', r'\.pp-']),
  ('07-dialogs', 'חלונות, הגדרות, תפריטים, הודעות, פלטת פקודות', [r'\.dlg', r'\.frm', r'\.set-', r'\.rc-', r'\.uc-', r'\.sys-', r'\.sc-', r'\.menu', r'\.mi-', r'\.toast', r'\.palette', r'\.pal-', r'\.findbar', r'\.tab2', r'\.tplcard', r'\.tour', r'\.imgd', r'\.dv-', r'\.qa-cust', r'\.rib-cust', r'\.sec-card', r'\.layout-busy']),
  ('08-word-leaflet', 'מצב Word ועלונים', [r'\.word-', r'\.wm-', r'\.lf-', r'\.leaflet', r'\.ly-']),
]
ORDER = [t[0] for t in TOPICS] + ['10-misc']

def parse(txt):
  out, i, n, pend = [], 0, len(txt), ''
  while i < n:
    if txt.startswith('/*', i):
      j = txt.index('*/', i) + 2; pend += txt[i:j] + '\n'; i = j; continue
    if txt[i].isspace(): i += 1; continue
    j = txt.index('{', i); depth = 1; k = j + 1
    while depth:
      if txt.startswith('/*', k): k = txt.index('*/', k) + 2; continue
      c = txt[k]; depth += c == '{'; depth -= c == '}'; k += 1
    out.append({'pre': pend, 'text': txt[i:k]}); pend = ''; i = k
  return out, pend

def selectors(rule):
  head = rule.split('{', 1)[0].strip()
  if head.startswith('@media') or head.startswith('@supports'):
    inner = rule[rule.index('{') + 1:rule.rindex('}')]
    return [s for r in parse(inner)[0] for s in selectors(r['text'])[0]], head
  return [s.strip() for s in head.split(',')], head

def props(rule):
  body = rule[rule.index('{'):]
  return set(m.group(1).strip().lower() for m in re.finditer(r'[{;]\s*([-a-zA-Z]+)\s*:', body))

def last_tokens(sel):
  part = re.split(r'\s*[ >+~]\s*', re.sub(r'\([^)]*\)', '', sel).strip())[-1]
  toks = set(re.findall(r'[.#][-\w]+', part)) | set('[' + a for a in re.findall(r'\[([-\w]+)', part))
  tag = re.match(r'^[a-zA-Z][\w-]*', part)
  pe = re.findall(r'::?(before|after|placeholder|selection|marker)', part)
  return toks, (tag.group(0).lower() if tag else None), set(pe)

# צירופי מחלקות שנאספו מהתוכנה עצמה (node tools/css-check.js <html> --classes tools/css-classes.json)
_CLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'css-classes.json')
CLASS_SETS = [set('.' + c for c in s.split()) for s in json.load(open(_CLS, encoding='utf-8'))] if os.path.exists(_CLS) else []
def co_occur(classes):
  # רק מחלקות (לא #id) – כולן על אלמנט אחד שנראה בתוכנה
  cs = {c for c in classes if c[0] == '.'}
  return len(cs) > 1 and any(cs <= s for s in CLASS_SETS)

# זוגות כללים שחלים על אותו אלמנט באחד המצבים של התוכנה (node tools/css-check.js <html> --comatch <selectors> tools/css-comatch.json)
def rule_key(r): return hashlib.sha1(r['text'].encode('utf-8')).hexdigest()[:12]
_CM = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'css-comatch.json')
COMATCH = set(json.load(open(_CM, encoding='utf-8'))) if os.path.exists(_CM) else set()

def may_meet(a, b):
  # כלל הדפסה מול כלל מסך: מתנגשים רק כשיש מחלקה משותפת בחלק האחרון (ההתאמה הרחבה גררה כמעט הכול)
  strict = a.get('print') != b.get('print')
  for sa in a['sels']:
    ta, ga, pa = last_tokens(sa)
    for sb in b['sels']:
      tb, gb, pb = last_tokens(sb)
      if pa != pb: continue
      if ga and gb and ga != gb: continue
      ca = {t for t in ta if t[0] in '.#'}; cb = {t for t in tb if t[0] in '.#'}
      if ca & cb: return True
      # מחלקות שונות שמופיעות יחד על אותו אלמנט בתוכנה (למשל select.rsel.tpl-sel) – tools/css-classes.json
      if ca and cb and co_occur(ca | cb): return True
      if strict: continue
      # בלי מחלקה באחד מהם: מתנגשים רק אם זה אותו תג (או בלי תג), ושני הסלקטורים חולקים מחלקה כלשהי בהקשר (או שאחד מהם בלי הקשר)
      if (not ca or not cb) and (ga == gb or not ga or not gb):
        xa, xb = set(re.findall(r'\.[-\w]+', sa)), set(re.findall(r'\.[-\w]+', sb))
        if not xa or not xb or xa & xb: return True
  # כללים שנמצאו בפועל על אותו אלמנט בתוכנה (‎.frm … ‎.sf-pair input) – tools/css-comatch.json
  return rule_key(a) + ' ' + rule_key(b) in COMATCH or rule_key(b) + ' ' + rule_key(a) in COMATCH

def topic_of(head):
  # עיצוב לערכה הכהה נשאר בנושא של מה שהוא מעצב (כל ערכה כהה במקום אחד הייתה משנה את סדר הקסקדה)
  head = re.sub(r'(body)?(:not\([^)]*\))*\.theme-(dark|sepia)\s*', '', head).strip() or 'body'
  for name, _, pats in TOPICS:
    if any(re.search(p, head) for p in pats): return name
  return '07-dialogs'   # השאר הם בעיקר תוכן של חלונות (כרטיסים, שורות, תצוגות מקדימות)

def main(d):
  files = sorted(glob.glob(os.path.join(d, '*.css')))
  allr = []
  for f in files:
    rs, tail = parse(open(f, encoding='utf-8').read())
    for r in rs:
      r['sels'], head = selectors(r['text']); r['props'] = props(r['text']); r['topic'] = topic_of(head); r['src'] = os.path.basename(f); r['print'] = head.startswith('@media print')
      allr.append(r)
  rank = lambda r: ORDER.index(r['topic'])
  # מעבר אחד לפי הסדר: כלל לא עובר לפני כלל קודם שעלול להתנגש בו (הנושא של הקודם כבר סופי)
  moved = 0
  for j, b in enumerate(allr):
    for a in allr[:j]:
      if rank(a) > rank(b) and a['props'] & b['props'] and may_meet(a, b):
        b['topic'] = a['topic']; moved += 1
  groups = collections.OrderedDict((t, []) for t in ORDER)
  for r in allr: groups[r['topic']].append(r)
  desc = {t[0]: t[1] for t in TOPICS}; desc['10-misc'] = 'שונות'
  for f in files: os.remove(f)
  for t, rs in groups.items():
    if not rs: continue
    with open(os.path.join(d, t + '.css'), 'w', encoding='utf-8') as fh:
      fh.write('/* ' + desc[t] + ' (סודר לפי נושא – tools/css-topics.py) */\n')
      for r in rs: fh.write(r['pre'] + r['text'] + '\n')
  print('rules', len(allr), 'kept-in-place', moved, {t: len(v) for t, v in groups.items()})

# עיצוב החלונות (07) לפי נושא, במקום חיתוך באמצע לפי גודל (07-dialogs + 07b-dialogs-2).
# אותה שיטה: כלל לא עובר לפני כלל קודם שעלול להתנגש בו. השמות 07a…07e נשארים בין 06 ל־08 בסדר המיון של build.py.
# הסדר נבחר מתוך 120 הסדרים האפשריים לפי מספר הכללים שנשארים מחוץ לנושא שלהם. החלונות הכלליים אחרונים –
# כללים כלליים (כפתור, תפריט, טופס) שבאו אחרי כללים ספציפיים נשארים אחריהם.
# שימוש: python tools/css-topics.py src/styles --split07   (קורא את כל קבצי 07*, כותב 07a…07e ומוחק את הישנים)
SUB07 = [
  ('07a-settings', 'הגדרות והתאמת הממשק: הגדרות, מערכות ביאורים, קיצורים, סרגל וגישה מהירה, ערכות', [r'\.set-', r'\.rc-', r'\.uc-', r'\.sys-', r'\.sysdrop', r'\.sf-', r'\.sc-', r'\.rib-', r'\.qa-cust', r'\.keyin', r'\.chip', r'\.compact-']),
  ('07b-pages', 'עמודים ועימוד: תצוגת העמודים, ניסוי עימוד, התאמה לעמודים, הכנה להדפסה, מפת עמודים', [r'\.pages-', r'\.pf\b', r'\.pf-', r'\.pp-', r'\.fit\b', r'\.fit-', r'\.layout-', r'\.flow-', r'\.page-', r'\.pl-', r'\.blank-', r'\.bk-', r'\.box-', r'\.lm-', r'\.trial-', r'\.pr-', r'#print-root', r'^@media print']),
  ('07c-files', 'קבצים: מסמך חדש ותבניות, דוגמאות, גרסאות, איחוד וייבוא Word, חלונית עבודה', [r'\.newdoc-', r'\.tplcard', r'\.example-', r'\.rev-', r'\.merge-', r'\.docx-', r'\.query-', r'\.rsel\b']),
  ('07d-format', 'עיצוב ותוכן: סגנונות, גופנים, צורת ביאורים, טורים, מקטעים, טבלאות, תמונות, מפרידים, הפניות, הערות מגיה, כותרות', [r'\.style-', r'\.fp-', r'\.nf-', r'\.cols-', r'\.sec-', r'\.tbl\b', r'\.special-', r'\.imgd', r'\.crop-', r'\.dv-', r'\.ref-', r'\.cmt-', r'\.marker-', r'\.hdr-', r'\.br-', r'\.series-', r'\.brackets-', r'\.wo-', r'\.note-', r'\.writing-', r'\.next-']),
  ('07e-dialogs', 'חלונות: מסגרת, טפסים, לשוניות פנימיות, תפריטים, הודעות, פלטת פקודות, חיפוש, סיור', [r'\.dlg', r'\.frm', r'\.tab2', r'\.tabs2', r'\.tabs-', r'\.inner-', r'\.chk\b', r'\.btn\b', r'\.toast', r'\.menu', r'\.mi\b', r'\.mi-', r'\.palette', r'\.pal-', r'\.findbar', r'\.tour', r'\.whatsnew', r'\.swatch', r'\.sort-', r'\.paste-', r'\.alert-', r'\.scope']),
]

def split07(d):
  files = sorted(f for f in glob.glob(os.path.join(d, '07*.css')))
  allr = []
  for f in files:
    rs, tail = parse(open(f, encoding='utf-8').read())
    for r in rs:
      # כותרת הקובץ הישן לא עוברת לקובץ החדש
      r['pre'] = re.sub(r'/\*[^*]*(tools/css-topics\.py|פוצל מ־07-dialogs)[^*]*\*/\n', '', r['pre'])
      r['sels'], head = selectors(r['text']); r['props'] = props(r['text']); r['print'] = head.startswith('@media print')
      h = re.sub(r'(body)?(:not\([^)]*\))*\.theme-(dark|sepia)\s*', '', head).strip() or 'body'
      r['topic'] = next((n for n, _, pats in SUB07 if any(re.search(p, h) for p in pats)), '07e-dialogs')
      allr.append(r)
  order = [t[0] for t in SUB07]; rank = lambda r: order.index(r['topic'])
  moved = 0
  for j, b in enumerate(allr):
    for a in allr[:j]:
      if rank(a) > rank(b) and a['props'] & b['props'] and may_meet(a, b):
        b['topic'] = a['topic']; moved += 1
  groups = collections.OrderedDict((t, []) for t in order)
  for r in allr: groups[r['topic']].append(r)
  for f in files: os.remove(f)
  for t, desc in ((t[0], t[1]) for t in SUB07):
    with open(os.path.join(d, t + '.css'), 'w', encoding='utf-8') as fh:
      fh.write('/* ' + desc + ' (לפי נושא – tools/css-topics.py --split07) */\n')
      for r in groups[t]: fh.write(r['pre'] + r['text'] + '\n')
  print('rules', len(allr), 'kept-in-place', moved, {t: len(v) for t, v in groups.items()})

def dump07(d, out):
  # הסלקטורים של כל כלל בקובצי 07 – לאיסוף הזוגות שחלים על אותו אלמנט (css-check.js --comatch)
  rules = []
  for f in sorted(glob.glob(os.path.join(d, '07*.css'))):
    for r in parse(open(f, encoding='utf-8').read())[0]:
      rules.append([rule_key(r), selectors(r['text'])[0]])
  json.dump(rules, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
  print(len(rules), 'rules ->', out)

if __name__ == '__main__':
  if '--dump07' in sys.argv: dump07(sys.argv[1], sys.argv[sys.argv.index('--dump07') + 1]); sys.exit()
  if '--split07' in sys.argv: split07([a for a in sys.argv[1:] if not a.startswith('--')][0] if len(sys.argv) > 2 else 'src/styles')
  else: main(sys.argv[1] if len(sys.argv) > 1 else 'src/styles')
