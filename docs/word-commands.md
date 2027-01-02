# כל הפקודות במסמך Word פתוח: שמירה, פתיחה מחדש וביטול

452 פקודות הורצו על 14 מסמכי דוגמה, 25,923 הרצות: הסמן בתוך מילה, חלק מפסקה, כמה פסקאות, תא של טבלה, הערה, תמונה, ובחמישה מהמסמכים גם בתוך הערה פתוחה. אחרי כל פקודה המסמך נשמר, נפתח מחדש והושווה (טקסט, שדות, קישורים, סימניות, הערות, תמונות, עיצוב), ואחר כך בוטלה הפקודה. **ביטול אחד החזיר את המסמך ואת כל חלקי הקובץ כמו שהיו, בכל ההרצות.** מה שתוקן: [`log/2027-01-02-word-all-commands.md`](log/2027-01-02-word-all-commands.md).

לא נבדק ב־Word עצמו.

## מה שראוי לדעת

| פקודות | התוצאה |
| --- | --- |
| שורה חדשה בתוך הפסקה `hard_break`, טאב `tab`, תאריך ושעה `insert_datetime`, מקף אופציונלי `soft_hyphen`, נו"ן הפוכה (׆) `nun_inverted`, התאריך של היום `insert_date`, קו אמצעי `en_dash`, השעה עכשיו `insert_time`, רווח קשיח `nbsp`, קו ארוך `em_dash`, מקף קשיח `nb_hyphen`, שלוש נקודות `ellipsis` | החליפה את מה שסומן, עם השדה או התמונה שהיו בו, כמו הקלדה |
| מחיקת כל ההערות `comment_delete_all`, דחיית כל השינויים `change_reject_all`, טבלה: מחיקת הטבלה `table_delete`, הסרת תוכן העניינים `toc_remove`, קבלת השינוי `change_accept`, טבלה: מחיקת תאים `table_delcells`, מחיקת ההערה שבסמן `comment_delete`, דחיית השינוי `change_reject`, טבלה: מחיקת שורה `table_delrow`, קבלת כל השינויים `change_accept_all`, טבלה: מחיקת עמודה `table_delcol` | מוחקת: מה שנמחק יורד מהקובץ |
| קו כפול `divider_double`, מפריד תווית ממוסגרת `divider_label`, מפריד מעוטר ❦ `divider_ornament`, מפריד מעוין וקו דק `divider_diamond`, מפריד פסים כפולים `divider_bars`, מפריד כוכבים ✻ ✻ ✻ `divider_stars`, מפריד עלי דפוס `divider_leaves`, גלריית מפרידים ועיטורים `divider_caption`, קו מפריד `divider_line`, מפריד שרשרת פנינים `divider_pearls` | נשמרת. אחרי פתיחה מחדש זו פסקה עם אותו סימן, ולא קו שרושם מכיר |
| מעבר טור `column_break` | נשמרת. אחרי פתיחה מחדש המעבר מוצג בעורך כמעבר שורה, והוא נשאר בקובץ מעבר טור |
| תיבת טקסט `text_box`, כתב מעוצב `word_art`, תרשים `chart_insert`, צורה `shape_insert` | נשמרת כציור של Word. אחרי פתיחה מחדש זה אובייקט, ולא ציור שנפתח בחלון העריכה של רושם |
| הוספת כיתוב `caption_add` | נשמרת כשדה של Word |
| מרקר `highlight_pen` | צבע שאין לו מרקר ב־Word נכתב כהצללה באותו צבע |
| הקטנת הגופן `font_shrink`, הגדלת הגופן `font_grow` | נשמרת. גופן וגודל בתוך הערה נשארים בקובץ, והעורך אינו מציג אותם אחרי פתיחה מחדש |
| הגדלת סוגריים `brackets_larger`, הקטנת סוגריים `brackets_smaller` | נשמרת כגודל אות |
| סוגריים ← הערות `brackets_to_notes` | נשמרת. הפניה שמוצגת בסוגריים, כמו (א), נחשבת לסוגריים ואינה שדה עוד |
| הערות ← סוגריים `notes_to_brackets` | נשמרת, עם השדות שבהערה. הציון יורד בכוונה |
| הערות שוליים והערות סוף `footnote_dialog` | נשמרת. הקשר בין ההערה למילים שסומנו אינו נשמר: אין לו מקום בקובץ Word |
| היפוך אופקי של התמונה `image_flip_h`, יישור התמונה לשמאל `image_align_left`, חיתוך התמונה: ריבוע (1:1) `image_crop_1_1`, חיתוך התמונה: לאורך 2:3 `image_crop_2_3`, סגנון תמונה: קו דק `image_look_thin`, סגנון תמונה: צל `image_look_shadow`, צבע התמונה: גווני אפור `image_tone_gray`, היפוך אנכי של התמונה `image_flip_v`, חיתוך התמונה: לרוחב 3:2 `image_crop_3_2`, חיתוך התמונה: לאורך 3:4 `image_crop_3_4`, סגנון תמונה: מסגרת כפולה `image_look_frame`, סגנון תמונה: שוליים לבנים `image_look_matte`, צבע התמונה: שחור־לבן `image_tone_bw`, איפוס המראה והגודל של התמונה `image_reset_size`, עיגון תמונה: בראש העמוד `image_anchor_top`, סיבוב התמונה 90° ימינה `image_rotate_right`, יישור התמונה לימין `image_align_right`, תמונה בשורה עם הטקסט `image_inline`, חיתוך התמונה: לרוחב 4:3 `image_crop_4_3`, חיתוך התמונה לאליפסה או לעיגול `image_crop_ellipse`, סגנון תמונה: מסגרת עבה `image_look_thick`, סגנון תמונה: כרטיס `image_look_card`, צבע התמונה: ספיה `image_tone_sepia`, עיגון תמונה: בתחתית העמוד `image_anchor_bottom`, סיבוב התמונה 90° שמאלה `image_rotate_left`, תמונה בשורה משלה `image_block`, חיתוך התמונה: לרוחב 16:9 `image_crop_16_9`, סגנון תמונה: פינות מעוגלות `image_look_rounded`, צבע התמונה: דהוי `image_tone_wash` | השינוי נשמר, וכל מה שלא השתנה נשאר כמו שהיה ב־Word: השם, הקישור, האפקטים והפסקה שסביב התמונה |
| מיון פסקאות ורשימות `sort_blocks`, העברת פסקה למעלה (עם הערותיה) `move_up`, העברת פסקה למטה (עם הערותיה) `move_down` | נשמרת. בפסקה שיש בה שדה שנמחק במעקב, השדה נשאר כטקסט מחוק |
| כותרת קטנה (רמה 4) `h4`, טבלה: הוספת עמודה מימין `table_col_before`, טבלה: פיצול הטבלה `table_split_table`, מקטע חדש: עמוד זוגי `section_even`, הצללת תאים `table_fill`, טבלה: התאמה לרוחב הדף `table_fit_window`, טבלה מהירה: רשימה בשתי עמודות `table_quick_list`, הצללת פסקה `para_shade`, מסגרת לפסקה `para_border_box`, קו משמאל לפסקה `para_border_left`, טבלה: גבולות חיצוניים `table_edge_outside`, טבלה: קו אלכסוני יורד `table_edge_down`, סגנון טבלה: שורות בפסים `table_opt_rows`, עדכון הסגנון לפי הבחירה `style_update`, כותרת ראשית (רמה 1) `h1`, הזזת הציון מילה קדימה (עם הביאור) `marker_fwd`, טבלה: הוספת עמודה משמאל `table_col`, מקטע חדש: עמוד אי־זוגי `section_odd`, שורת כותרת `table_header`, המרת טקסט לטבלה `text_to_table`, טבלה מהירה: מערכת שעות שבועית `table_quick_week`, טבלה: גבול ימני `table_edge_right`, טבלה: קו אלכסוני עולה `table_edge_up`, סגנון טבלה: עמודה ראשונה `table_opt_first`, כותרת משנה (רמה 2) `h2`, פסקה משמאל לימין (Ctrl+Shift שמאלי) `dir_ltr`, פיצול הערות לסוגים `notes_split`, טבלה: הוספת שורה מעל `table_row_before`, כיוון העמוד: לרוחב `orient_landscape`, מקטע חדש: העמוד הבא `section_next`, כל הטבלה: קווים לרוחב בלבד `table_borders_horiz`, טבלה מהירה 3×3 `table`, כותרת חוזרת עד השורה הנוכחית `table_header_through`, טבלה: המרה לטקסט `table_to_text`, טבלה מהירה: לוח החודש `table_quick_month`, טבלה: גבול שמאלי `table_edge_left`, טבלה: ללא גבול `table_edge_none`, סגנון טבלה: שורת כותרת `table_opt_header`, סגנון טבלה: עמודה אחרונה `table_opt_last`, אות פתיחה מוגדלת (הפעלה `dropcap`, כותרת סעיף (רמה 3) `h3`, טבלה: הוספת שורה מתחת `table_row`, טבלה: פיצול תאים `table_split`, מקטע חדש: רציף `section_cont`, טבלה `table_choose`, קו מימין לפסקה `para_border_right`, בלי גבול לפסקה `para_border_none`, טבלה: כל הגבולות `table_edge_all`, סגנון טבלה: שורת סיכום `table_opt_total`, סגנון טבלה: עמודות בפסים `table_opt_cols` | נשמרת. אחרי פתיחה מחדש אותו מראה רשום בעורך אחרת |

## נשמר, ואחרי פתיחה מחדש אותו דבר (139)

הפקודה שינתה את המסמך, ומה שנקרא מהקובץ זהה למה שהיה על המסך.

- **תווים:** ניקוי עיצוב התווים `clear_chars`, קו תחתון כפול `underline_double`, קו חוצה `mark_strike`, הסרת סימון (מקור, ציטוט, כתב רש״י…) `mark_clear`, הצללת טקסט `text_shade`, ניקוי עיצוב (תווים ופסקה) `clear_format`, אותיות רישיות קטנות (באנגלית) `caps_small`, הדגשה `mark_bold`, כתב עילי `mark_sup`, אותיות מתאר `mark_textoutline`, אותיות רישיות בלבד (באנגלית) `caps_all`, נטוי `mark_italic`, כתב תחתי `mark_sub`, צל לאותיות `mark_textshadow`, קו תחתון `mark_underline`, טקסט מוסתר (לא מודפס ולא נכנס לעימוד) `mark_hidden`, גבול לטקסט `text_border`
- **גופן:** אותיות קטנות באנגלית `case_lower`, החלפת רישיות לפי הסדר באנגלית `case_cycle`, אותיות גדולות באנגלית `case_upper`, היפוך רישיות באנגלית `case_swap`
- **פסקה:** יישור לשני הצדדים `align_justify`, הגדלת הזחה `indent_more`, ריווח רגיל `lh_1_55`, ריווח שורות 1.15 `ls_1_15`, ריווח שורות 3.0 `ls_3`, הוספת רווח אחרי הפסקה `space_after`, הזחה תלויה (מתחלף) `hanging_indent`, אות פתיחה בגובה 4 שורות `dropcap_4`, יישור לימין `align_right`, הקטנת הזחה `indent_less`, ריווח רחב `lh_1_9`, ריווח שורות 1.5 `ls_1_5`, ריווח שורות לפי הסגנון `ls_style`, ללא רווח בין הפסקאות `space_none`, פסקה מימין לשמאל (Ctrl+Shift ימני) `dir_rtl`, קו מתחת לפסקה `para_border_bottom`, קו מעל ומתחת לפסקה `para_border_topbottom`, ניקוי עיצוב הפסקה `clear_local`, מרכוז `align_center`, שמור עם הפסקה הבאה `keep_next`, ריווח כפול `lh_2_3`, ריווח שורות כפול (2.0) `ls_2`, ללא הזחה מיוחדת `indent_none`, אות פתיחה בגובה 2 שורות `dropcap_2`, איפוס כניסות ומרווחים לפי הסגנון `para_measure_reset`, קו מעל הפסקה `para_border_top`, קו בין הפסקאות `para_border_between`, יישור לשמאל `align_left`, ריווח צפוף `lh_1_2`, ריווח שורות יחיד (1.0) `ls_1`, ריווח שורות 2.5 `ls_2_5`, הוספת רווח לפני הפסקה `space_before`, הזחת שורה ראשונה (מתחלף) `first_indent`, אות פתיחה בגובה 3 שורות `dropcap_3`
- **רשימות:** רשימה באותיות עבריות `list_heb`, מספור עברי עם סוגר `list_heb_paren`, הגדרת תבנית מספור חדשה `list_format_new`, רשימה ממוספרת `list_num`, ביטול הרשימה `list_none`, הורדת רמה ברשימה `list_sink`, קביעת ערך המספור `list_value`, רשימה א׳ ב׳ ג׳ `list_hebg`, התחלת מספור מחדש `list_restart`, העלאת רמה ברשימה `list_lift`, הגדרת רשימה מרובת רמות `list_levels`, רשימת תבליטים `list_bullet`, מספור באותיות לטיניות `list_alpha`, התחלה מחדש מ־1 `list_from_one`, הגדרת תבליט חדש `list_bullet_new`, התאמת הכניסות של הרשימה `list_indents`
- **הפניות:** בתוכן העניינים: רמה 2 `toc_level_2`, בתוכן העניינים: רמה 3 `toc_level_3`, בתוכן העניינים: רמה 4 `toc_level_4`, בתוכן העניינים: רמה 1 `toc_level_1`
- **כותרות:** כותרת: הורדה ברמה אחת `heading_demote`, העברת הפרק למעלה `section_up`, העברת הפרק למטה `section_down`, כותרת: העלאה ברמה אחת `heading_promote`
- **הוספה:** מעבר עמוד `page_break`, החלפה בין תו לקוד יוניקוד `unicode_toggle`
- **ליטוש:** התחלה בעמוד חדש `pl_break`, לא לפצל את הפסקה בין עמודים `pl_keep`, צמודה לפסקה הבאה `pl_keepnext`
- **טבלה:** טבלה: העברת העמודה שמאלה `table_move_left`, כל הטבלה: גבולות חיצוניים `table_borders_outer`, יישור הטבלה למרכז `table_align_center`, טבלה: שורה יכולה להימשך לעמוד הבא `table_row_split`, טבלה: גבול עליון `table_edge_top`, טקסט בתא: למעלה לשמאל `table_place_top_left`, טקסט בתא: למטה לימין `table_place_bottom_right`, טבלה: העברת השורה למעלה `table_move_up`, כל הטבלה: גבולות פנימיים `table_borders_inner`, יישור בתא: באמצע `table_valign_middle`, יישור הטבלה לשמאל `table_align_end`, ניקוי עיצוב הטבלה `table_look_clear`, טקסט בתא: באמצע לימין `table_place_middle_right`, טקסט בתא: למטה למרכז `table_place_bottom_center`, טבלה: העברת השורה למטה `table_move_down`, יישור בתא: למטה `table_valign_bottom`, טקסט בתא: למעלה לימין `table_place_top_right`, טקסט בתא: באמצע למרכז `table_place_middle_center`, טקסט בתא: למטה לשמאל `table_place_bottom_left`, טבלה: העברת העמודה ימינה `table_move_right`, כל הטבלה: כל הגבולות `table_borders_all`, כל הטבלה: בלי גבולות `table_borders_none`, יישור הטבלה לימין `table_align_start`, טבלה: התאמה לתוכן `table_fit_contents`, פיזור שורות `table_even_rows`, טבלה: גבול תחתון `table_edge_bottom`, טקסט בתא: למעלה למרכז `table_place_top_center`, טקסט בתא: באמצע לשמאל `table_place_middle_left`, כיוון הטקסט בתא `table_turn`
- **עימוד:** מידות עמוד ושוליים `standard_page`
- **פריסה:** טורים לחיבור: שני טורים `doc_cols_2`, טורים לחיבור: שלושה טורים `doc_cols_3`, הגדרת עמוד `page_setup`, טורים לחיבור: טור אחד `doc_cols_1`
- **מספר עמוד:** עיצוב מספרי עמודים `pagenum_format`
- **סימן מים:** סימן מים: לדוגמה `watermark_sample`, סימן מים: טיוטה `watermark_draft`, סימן מים: לא להעתקה `watermark_nocopy`, סימן מים: סודי `watermark_secret`, סימן מים: דחוף `watermark_urgent`, סימן מים: העתק `watermark_copy`, סימן מים מותאם `watermark_custom`
- **מספרי שורות:** אפשרויות מספור שורות `line_numbers_options`, מספרי שורות: רציף בכל החיבור `line_numbers_cont`, ללא מספור שורות לפסקה זו `line_numbers_skip`, מספרי שורות: מתחיל מחדש בכל עמוד `line_numbers_page`, מספרי שורות: מתחיל מחדש בכל מקטע `line_numbers_section`
- **סקירה:** סימון ההערה כטופלה `comment_done`, מעקב אחר שינויים `track_changes`
- **רקע העמוד:** צבע עמוד `page_color`, גבולות עמוד `page_borders`
- **הערות:** המרת כל הערות השוליים להערות סוף `notes_to_end`, הזזת הציון מילה אחורה (עם הביאור) `marker_back`, המרת כל הערות הסוף להערות שוליים `notes_to_foot`
- **תמונה:** יישור התמונה למרכז `image_align_center`

## פותח חלון (58)

הורץ עם הכפתור הראשי של החלון בלי למלא בו דבר, ולא השתנה כלום. מה שעושים בחלונות עצמם לא נבדק כאן.

- **הוספה:** כיתוב לתמונה `image_caption`, תווים מיוחדים (מקף, גרשיים, פסק, רווח קשיח…) `special_chars`, סמל `symbol`, מאפייני תמונה `image_props`, קטעים מוכנים `autotext`, חיתוך תמונה `image_crop`, שמירת הבחירה כקטע מוכן `autotext_save`
- **סקירה:** רשימות החלפה `replace_lists`, הערה חדשה `comment_add`, תשובה להערה `comment_reply`, סימניות בחיבור `bookmarks`, ספירת מילים ותווים `word_count`
- **פריסה:** פרק שמתחיל נמוך בעמוד `heading_drop`, טורים נוספים `columns_dialog`, הטקסט לגובה העמוד `text_height`, טורים לכל החיבור `columns_document`
- **פסקה:** הגדרות פסקה `para_dialog`, גבולות והצללה `borders_dialog`, אפשרויות ריווח שורות ופסקה `ls_options`, טאבים `tabs_dialog`
- **עימוד:** כותרת עליונה ותחתונה `header_footer`, בדיקת דף: טבלאות ותמונות גדולות מדי `check_page_objects`, התאמה למספר עמודים `fit_n_pages`
- **הפניות:** הפניה צולבת `xref`, רשימת איורים וטבלאות `figures_toc`, קישור `link`, מפתח עניינים `index_insert`, רשימת מקורות `sources_list`, הוספת ציטוט ממקור `cite_insert`, אפשרויות תוכן העניינים `toc_options`, ניהול מקורות `sources_manage`
- **טבלה:** שולי התא `table_margins`, סגנונות טבלה `table_styles`, טבלה: נוסחה `table_formula`, מאפייני טבלה `table_props`, גבולות והצללה בטבלה `table_borders_dialog`
- **תמונה:** מסגרת וצל לתמונה `image_frame`, תיקוני צבע לתמונה `image_adjust`, גודל התמונה `image_size`, דחיסת תמונות `image_compress`, טקסט חלופי לתמונה `image_alt`
- **הערות:** גופן שמות המדורים (מעל ההערות) `note_title_font`, סגנון ← הערות `style_to_notes`, סימן משלה להערה `note_mark`
- **עריכה:** קביעת ברירת המחדל להדבקה `paste_default`
- **סגנונות:** גוף וביאורים `body_notes`, העתקת סגנונות מחיבור אחר `styles_organizer`, מנהל הסגנונות `style_manager`, סגנון חדש מהפסקה (שם, והעיצוב נלקח מהפסקה) `style_new`
- **יישום:** תיקון אוטומטי `autocorrect`, עזרה וקיצורי מקלדת `help`
- **תצוגה:** גודל התצוגה `zoom_dialog`, מעבר אל עמוד, כותרת, ביאור ועוד `goto_page`
- **עיצוב תורני:** מה זה כל אפשרויות ההדגשה בתחילת הפסקה? `dibur_help`
- **תווים:** גופן `font_dialog`
- **כותרות העמוד:** עריכת הכותרת העליונה `header_edit`, עריכת הכותרת התחתונה `footer_edit`
- **עיצוב:** כלי טקסט עברי: גרשיים, מקף, הסרת ניקוד או טעמים, רווחים `text_tools`

## לא משנה את המסמך במקומות שנבדקו (126)

תצוגה, ניווט ובחירה, או פקודה שאין לה מה לעשות במקומות האלה.

- **סגנונות:** סגנון טקסט חדש (למילים בתוך פסקה; העיצוב נלקח מהטקסט המסומן) `text_style_new`, חלונית סגנונות `styles_pane`, חשיפת עיצוב `format_reveal`
- **רשימות:** המשך המספור הקודם `list_continue`
- **הפניות:** עדכון תוכן העניינים `toc_update`, סימון ערך למפתח `index_mark`, רשימת איורים `figures_list`, לא להציג בתוכן העניינים `toc_level_0`, הסרת קישור `link_remove`, מראי המקומות שבחיבור `source_refs`
- **הוספה:** תוכן עניינים `toc`, הוספת קטע מוכן לפי השם שהוקלד `autotext_expand`, מעבר מקטע `section_break`, תמונה `image`, עיגון תמונה: עם הפסקה `image_anchor_para`, מאפייני המקטע `section_edit`, עריכת המפריד (כיתוב, צורה וצבע) `divider_edit`
- **הערות:** ביאורים נפתחים: מרחפת `note_edit_popup`, פתיחה/סגירה של הביאור (או של הביאורים בבחירה) `note_fold`, ביאור קודם `note_prev`, סימנים ורשימה ← הערות `typed_to_notes`, ביאורים נפתחים: בזרימה `note_edit_inline`, פתיחת כל הביאורים `note_open_all`, ביאור הבא מאותה מערכת `note_next_same`, ביאורים נפתחים: מתחת לפסקה `note_edit_paragraph`, סגירת כל הביאורים `note_close_all`, ביאור קודם מאותה מערכת `note_prev_same`, ביאורים נפתחים: מתחת לשורה `note_edit_line`, ביאורים נפתחים: חלונית בתחתית החלון `note_edit_panel`, פתיחה/סגירה לפי סוג ביאור `note_fold_type`, ביאור הבא `note_next`, חזרה מהביאור לטקסט `note_close`, חזרה לציון `back_to_anchor`
- **עריכה:** בחירת הכול `select_all`, העתקה `copy`, בחירת טקסט בעיצוב דומה `select_similar`, מצב דריסה `overtype`, רשימת האובייקטים (תמונות, צורות וטבלאות) `select_objects`
- **תצוגה:** תצוגת דפים בכתיבה `write_pages`, הסתרת חלוניות (כתיבה ממוקדת) `focus_mode`, עמוד הבא `page_next`, עמודים זה לצד זה `spread`, התאמת העמוד לרוחב `fit_pages`, מאפיינים `selection_properties`, רוחב העמוד `zoom_width`, פריסת Word (מה שרואים זה מה שמודפס) `print_layout`, הגדלת תצוגה `zoom_in`, סנכרון עם הסמן `sync_page`, רוחב הטקסט `zoom_text`, הצגת סימני עיצוב (¶) `show_marks`, הצגה/הסתרה של חלונית הצד `outline`, הקטנת תצוגה `zoom_out`, חזרה למקום הקודם `nav_back`, הקטנת העמודים `page_smaller`, קווי רשת `view_grid`, תצוגה ב־100% `zoom_100`, מצב קריאה `read_mode`, תצוגת Word (כתיבה) `view_write`, סרגל `view_ruler`, התאמה לרוחב `zoom_fit`, עמוד קודם `page_prev`, הגדלת העמודים `page_larger`, עמוד אחד שלם `zoom_page`, מעבר לאזור הבא בחלון `next_pane`
- **עימוד:** עיצוב כותרת הצד הזו `side_this`
- **עיצוב תורני:** אות רגילה `letter_normal`
- **פריסה:** יוצר תבניות עימוד `layout_wizard`, יוצר תבניות – החלון החדש `layout_maker`, כיוון העמוד: לאורך `orient_portrait`, עיצוב החיבור `design_form`, יישור טורים `columns_align`, תבנית למסמך הנוכחי `layout_doc_template`, שמירת העימוד כתבנית `layout_save_mine`, ייבוא תבנית עימוד `layout_import_mine`
- **סקירה:** השינוי הקודם `change_prev`, תצוגת שינויים: מקורי `track_view_original`, בדיקת איות `spellcheck`, חיפוש והחלפה `find`, הערות מגיה `comment_list`, הצגת סימון ההערות בטקסט `comment_marks`, רשימת השינויים `changes_pane`, הדפסה בלי סימוני שינויים `track_print_final`, הצעות איות `spell_suggest`, ביאורים שעוגנם נמחק `orphans`, ההערה הקודמת `comment_prev`, תצוגת שינויים: כל הסימונים `track_view_all`, עצירת ההקראה `read_aloud_stop`, החלפה `replace`, ההערה הבאה `comment_next`, מחיקת ההערות שטופלו `comment_delete_done`, השינוי הבא `change_next`, תצוגת שינויים: ללא סימונים `track_view_final`
- **סימן מים:** הסרת סימן המים `watermark_remove`
- **מספרי שורות:** מספרי שורות: ללא `line_numbers_none`
- **טבלה:** יישור בתא: למעלה `table_valign_top`, טבלה: בחירת עמודה `table_select_col`, מברשת גבולות `table_border_paint`, טבלה: בחירת שורה `table_select_row`, טבלה: רוחב עמודות קבוע `table_fit_fixed`, טבלה: גבולות פנימיים `table_edge_inside`, הצגת קווי רשת `table_gridlines`, טבלה: מיזוג תאים `table_merge`, טבלה: בחירת הטבלה `table_select_all`, פיזור עמודות `table_even`, טבלה: גבול אופקי פנימי `table_edge_insideh`, טבלה: בחירת תא `table_select_cell`, טבלה: גבול אנכי פנימי `table_edge_insidev`
- **תמונה:** איפוס מראה התמונה `image_reset`, תמונה בתוך השורה `image_here`, סגנון תמונה: בלי מסגרת `image_look_none`, צבע התמונה: צבע מקורי `image_tone_none`, עריכת הצורה `object_edit`
- **תווים:** מברשת עיצוב (העתקת עיצוב לטקסט אחר) `format_painter`, כתיבה בעיצוב קבוע (לא לפי הטקסט שליד) `fixed_format`, העתקת עיצוב `format_copy`, הדבקת עיצוב `format_paste`
- **פסקה:** בחירת כל הטקסט בסגנון של הפסקה הזו `select_style`, עיצוב לפי סוג תוכן (כל הטקסט הראשי `format_by_type`, הסרת הצללת פסקה `para_shade_clear`, עיצוב מילה ראשונה `lead_design`
- **ביאורים:** רשימת ביאורים `notes_list`
- **גופן:** אות ראשונה גדולה בכל מילה באנגלית `case_title`, רישיות משפט באנגלית `case_sentence`
- **יישום:** כפתורי הוספת ביאור בצד ימין של הסרגל `notes_side`
- **רקע העמוד:** להדפיס את צבע העמוד `page_color_print`
- **כותרות:** בחירת הפרק `section_select`

## לא הורץ (82)

פקודות של קובץ, הדבקה, חיבורים, עלון ועזרה, שיש להן בדיקות משלהן או שאינן נוגעות בתוכן: `note_delete`, `undo`, `redo`, `palette`, `save`, `save_as`, `close_tab`, `doc_next`, `doc_prev`, `exit_app`, `open`, `new`, `new_leaflet`, `new_ad`, `sample`, `snapshot`, `versions`, `template_save`, `recent_files`, `library`, `export_html`, `export_txt`, `export_md`, `print`, `settings`, `cut`, `paste`, `paste_keep`, `paste_match`, `paste_text`, `paste_special`, `clip_history`, `error_report`, `transfer`, `queries`, `extensions`, `plugins`, `backup`, `restore`, `compare`, `merge_docx`, `import_codes`, `whats_new`, `tour`, `print_preview`, `preflight`, `print_ready`, `print_ways`, `print_options`, `print_booklet`, `print_write_pages`, `compare_docs`, `combine_docs`, `image_replace`, `image_save`, `repeat_last`, `full_screen`, `undo_list`, `read_aloud`, `doc_props`, `user_name`, `doc_inspect`, `doc_final`, `save_type`, `export_pdf`, `export_rtf`, `insert_file`, `guide_pro`, `guide_keys`, `guide_notes`, `guide_shape`, `guide_lead`, `guide_word`, `guide_print`, `guide_lost`, `guide_types`, `guide_book`, `guide_text`, `guide_parts`, `guide_press`, `guide_safe`, `guide_mine`.

## חסום במסמך Word (153)

הרשימה `WORD_OFF` ב־`word/wordmode.js`; פתיחתן היא פריט ב31 בתור.
