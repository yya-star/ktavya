import re,json,sys
# usage: python3 tools/gen-icons.py <lucide-static package dir> src/ui/iconset.js   (npm pack lucide-static; tar xzf)
D=sys.argv[1].rstrip('/')+'/icons/'
CMD={'open':'folder-open','save':'save','save_as':'save-all','new':'file-plus','recent_files':'history','sample':'book-open','library':'archive','template_save':'layout-template','snapshot':'bookmark-plus','versions':'clock',
'print':'printer','print_press':'printer-check','print_ready':'compass','print_preview':'scan-eye','preflight':'list-checks','fit_n_pages':'ruler','print_book_pages':'printer','print_write_pages':'printer',
'cut':'scissors','paste':'clipboard-paste','copy':'copy','undo':'undo-2','redo':'redo-2','format_painter':'paintbrush','format_copy':'paintbrush','format_paste':'paintbrush',
'find':'search','replace':'replace','comment_add':'message-square-plus','comment_list':'messages-square','comment_delete':'message-square-x','note_delete':'trash-2',
'image':'image-plus','image_props':'image','image_crop':'crop','image_caption':'captions','title_page':'book-open','title_page_plain':'file-text','title_page_frame':'frame','title_page_gate':'door-open','title_page_full':'scroll-text','title_page_memorial':'flame',
'pl_lock':'lock','pl_unlock':'lock-open','link':'link','link_remove':'unlink','xref':'arrow-up-right','toc':'table-of-contents','index_insert':'book-a','toc_options':'settings-2',
'settings':'settings','layout_settings':'sliders-horizontal','systems_settings':'sliders-vertical','outline':'panel-right','view_write':'pencil','view_split':'columns-2','view_onpage':'pen-line',
'zoom_in':'zoom-in','zoom_out':'zoom-out','zoom_fit':'scan','fit_pages':'scan','focus_mode':'maximize','queries':'square-check','orphans':'triangle-alert','error_report':'bug','check_page_objects':'triangle-alert',
'style_by_word':'text-search','para_dialog':'pilcrow','styles_pane':'pilcrow','font_dialog':'type','notes_form':'layout-list','just_ladder':'align-justify','section_edit':'pencil-line','divider_edit':'pencil',
'new_leaflet':'newspaper','new_ad':'mail','ly_image':'image-plus','ly_link':'link','ly_unlink':'unlink','ly_front':'arrow-up','ly_back':'arrow-down','ly_delete':'trash-2','ly_lock':'lock','ly_zoom_in':'zoom-in','ly_zoom_out':'zoom-out','ly_zoom_fit':'scan','ly_continue':'corner-down-left',
'table':'table','table_row':'rows-2-plus-bottom','table_col':'columns-2-plus-left','table_merge':'table-cells-merge','table_split':'table-cells-split','table_delete':'grid-2x2-x',
'page_break':'separator-horizontal','image_anchor_bottom':'arrow-down-to-line','view_notes':'layout-list'}
# אייקונים של תפריטים בסרגל (M(...)) ושל שורת המצב, לפי הסימן שהיה
GLY={'🖨':'printer','⇪':'file-output','☰':'panel-right'}
EXTRA=['ellipsis','file','align-justify']
names=sorted(set(CMD.values())|set(GLY.values())|set(EXTRA))
out={}
for n in names:
  s=open(D+n+'.svg').read()
  inner=re.search(r'<svg[^>]*>(.*)</svg>',s,re.S).group(1)
  inner=re.sub(r'\s+',' ',inner).replace(' />','/>').strip()
  out[n]=inner
js=['// 3.26: ערכת אייקונים אחידה (Lucide, רישיון ISC – ראו vendor/lucide-LICENSE.txt). נוצר ב־tools/gen-icons.py; לא לערוך ביד.',
'// ICONS: שם → תוכן ה־SVG; CMD_ICONS: פקודה → שם; GLYPH_ICONS: סימן ישן (בתפריטי הסרגל) → שם',
'export const ICONS = '+json.dumps(out,ensure_ascii=False,indent=0),
'export const CMD_ICONS = '+json.dumps(CMD,ensure_ascii=False),
'export const GLYPH_ICONS = '+json.dumps(GLY,ensure_ascii=False)]
open(sys.argv[2],'w').write('\n'.join(js)+'\n')
print(len(out),'icons')
