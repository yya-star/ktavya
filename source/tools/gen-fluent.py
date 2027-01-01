"""Builds src/ui/fluentset.js – the Fluent System Icons used by the Office look.

usage: python tools/gen-fluent.py <@fluentui/svg-icons package dir> src/ui/fluentset.js
(npm pack @fluentui/svg-icons; tar xzf). Only the icons listed in CMD/UI are copied.

Commands not listed keep the classic icon or glyph: alignments and indents, and the
commands whose glyph is part of the meaning (opening letter, seif numbering, dividers...).
"""
import json, re, sys
from pathlib import Path

pkg = Path(sys.argv[1])
version = json.loads((pkg / 'package.json').read_text(encoding='utf-8'))['version']
icons = pkg / 'icons'

# command id -> Fluent icon name (without size/style suffix)
CMD = {
    # insert and page layout
    'table_choose': 'table', 'title_page_blank': 'document_one_page', 'columns_document': 'text_column_two', 'para_border_box': 'square', 'page_setup': 'document',
    # file
    'new': 'document_add', 'open': 'folder_open', 'recent_files': 'history', 'save': 'save', 'save_as': 'save_copy',
    'template_save': 'document_save', 'sample': 'book_open', 'library': 'library', 'merge_docx': 'document_multiple', 'import_codes': 'code',
    'close_tab': 'dismiss', 'exit_app': 'power', 'snapshot': 'bookmark_add', 'versions': 'history',
    'compare': 'document_one_page_multiple', 'backup': 'arrow_download', 'restore': 'arrow_upload',
    'print_ready': 'print', 'print': 'print', 'print_write_pages': 'print', 'print_book_pages': 'print',
    'print_press': 'print', 'print_booklet': 'book_open', 'print_preview': 'document_search',
    'preflight': 'task_list_square_ltr', 'fit_n_pages': 'document_fit', 'proof_review': 'document_checkmark',
    'export_docx': 'document_arrow_right', 'export_html': 'code', 'export_md': 'document_text', 'export_txt': 'document',
    # home
    'paste': 'clipboard_paste', 'cut': 'cut', 'copy': 'copy', 'undo': 'arrow_undo', 'redo': 'arrow_redo',
    'mark_bold': 'text_bold', 'mark_italic': 'text_italic', 'mark_underline': 'text_underline',
    'dir_rtl': 'text_direction_horizontal_rtl', 'dir_ltr': 'text_direction_horizontal_ltr',
    'font_grow': 'font_increase', 'font_shrink': 'font_decrease', 'mark_strike': 'text_strikethrough',
    'mark_sub': 'text_subscript', 'mark_sup': 'text_superscript', 'format_painter': 'paint_brush',
    'format_copy': 'paint_brush', 'format_paste': 'paint_brush', 'font_dialog': 'text_font',
    'clear_format': 'text_clear_formatting', 'clear_local': 'eraser', 'show_marks': 'text_paragraph',
    'para_dialog': 'text_paragraph_direction', 'move_up': 'arrow_up', 'move_down': 'arrow_down',
    'list_bullet': 'text_bullet_list_rtl', 'list_num': 'text_number_list_rtl', 'format_by_type': 'text_edit_style',
    'indent_less': 'text_indent_decrease_rtl', 'indent_more': 'text_indent_increase_rtl', 'styles_pane': 'text_font',
    # torah / headings (general ones only)
    'notes_form': 'book_open', 'style_by_word': 'text_change_case', 'brackets': 'braces', 'text_tools': 'text_edit_style',
    'h1': 'text_header_1', 'h2': 'text_header_2', 'h3': 'text_header_3', 'h4': 'text_header_4',
    'style_body': 'text_paragraph', 'heading_nonum': 'text_number_list_rtl',
    # insert
    'table': 'table', 'image': 'image', 'toc': 'text_bullet_list_rtl', 'image_props': 'image_edit', 'image_crop': 'crop',
    'image_caption': 'image_alt_text', 'image_wrap': 'text_wrap', 'image_anchor_para': 'image',
    'image_anchor_top': 'document_header', 'image_anchor_bottom': 'document_footer', 'page_break': 'document_page_break',
    'section_break': 'document_split_hint', 'column_break': 'text_column_two', 'hard_break': 'arrow_enter_left',
    'special_chars': 'text_asterisk', 'link': 'link', 'xref': 'document_link', 'bookmarks': 'bookmark',
    'index_mark': 'bookmark', 'index_insert': 'text_bullet_list_rtl', 'toc_options': 'settings', 'link_remove': 'link_dismiss',
    'table_row': 'table_insert_row', 'table_col': 'table_insert_column', 'table_delrow': 'table_delete_row',
    'table_delcol': 'table_delete_column', 'table_merge': 'table_cells_merge', 'table_split': 'table_cells_split',
    'table_delete': 'table_dismiss',
    # notes
    'view_notes': 'note', 'transfer': 'arrow_swap', 'note_delete': 'delete', 'orphans': 'comment_error',
    'note_prev': 'arrow_right', 'note_next': 'arrow_left', 'note_prev_same': 'comment_arrow_right',
    'note_next_same': 'comment_arrow_left', 'marker_back': 'arrow_right', 'marker_fwd': 'arrow_left',
    'note_edit_popup': 'window_apps', 'note_edit_inline': 'text_continuous', 'note_edit_panel': 'panel_left',
    'note_fold': 'chevron_down_up', 'write_pages': 'document_one_page', 'side_heading': 'panel_right_expand',
    'systems_settings': 'options',
    # layout
    'chapter_tpl': 'book_template', 'layout_trial': 'document_search', 'cols_1': 'text_column_one',
    'cols_2': 'text_column_two', 'cols_3': 'text_column_three', 'columns_dialog': 'text_column_two',
    'header_footer': 'document_header_footer', 'fill_page': 'document_fit', 'loose_map': 'text_density',
    'pl_break': 'document_page_break', 'pl_lock': 'lock_closed', 'pl_unlock': 'lock_open', 'pl_keep': 'link',
    'pl_keepnext': 'link', 'layout_settings': 'settings',
    # review
    'find': 'search', 'replace': 'text_replace', 'comment_add': 'comment_add', 'comment_list': 'comment_multiple', 'comment_delete': 'comment_dismiss',
    'query': 'document_question_mark', 'queries': 'clipboard_task_list', 'word_count': 'text_word_count',
    'extensions': 'puzzle_piece',
    # view
    'view_write': 'edit', 'view_split': 'panel_left', 'view_onpage': 'document_edit', 'view_pages': 'document_one_page',
    'print_layout': 'print', 'write_flow': 'text_continuous', 'pages_panel': 'panel_left', 'outline': 'panel_right',
    'focus_mode': 'full_screen_maximize', 'zoom_out': 'zoom_out', 'zoom_in': 'zoom_in', 'zoom_fit': 'arrow_fit',
    'page_prev': 'chevron_right', 'page_next': 'chevron_left', 'goto_page': 'document_arrow_left',
    'page_smaller': 'zoom_out', 'page_larger': 'zoom_in', 'fit_pages': 'arrow_fit', 'palette': 'search',
    'help': 'question_circle', 'whats_new': 'megaphone', 'tour': 'map', 'settings': 'settings',
    # leaflet
    'new_leaflet': 'news', 'ly_text': 'textbox', 'ly_image': 'image', 'ly_rect': 'square', 'ly_ellipse': 'circle',
    'ly_line': 'line', 'ly_link': 'link', 'ly_unlink': 'link_dismiss', 'ly_dup': 'copy', 'ly_lock': 'lock_closed',
    'ly_delete': 'delete', 'ly_zoom_in': 'zoom_in', 'ly_zoom_out': 'zoom_out', 'ly_zoom_fit': 'arrow_fit',
}
# old glyphs in ribbon menus -> Fluent icon
GLYPH = {'🖨': 'print', '⇪': 'arrow_export_rtl', '☰': 'panel_right', '📖': 'book_open', '✿': 'document_multiple'}
# interface controls (title bar, launchers)
UI = {'up': 'chevron_up', 'down': 'chevron_down', 'all': 'chevron_double_down', 'spacing': 'text_line_spacing', 'search': 'search', 'launcher': 'arrow_up_left', 'more': 'chevron_down', 'back': 'arrow_right', 'file': 'document', 'marker': 'highlight', 'select': 'cursor', 'borders': 'border_all', 'notebook': 'notebook'}


def load(name):
    for size in (20, 24, 16):
        f = icons / f'{name}_{size}_regular.svg'
        if f.exists():
            s = f.read_text(encoding='utf-8')
            box = re.search(r'viewBox="0 0 (\d+) (\d+)"', s).group(1)
            paths = re.findall(r'<path[^>]* d="([^"]+)"', s)
            return [int(box), paths]
    return None


names = sorted(set(CMD.values()) | set(GLYPH.values()) | set(UI.values()))
shapes, missing = {}, []
for n in names:
    shape = load(n)
    if shape:
        shapes[n] = shape
    else:
        missing.append(n)
if missing:
    sys.exit('missing icons: ' + ', '.join(missing))

head = [
    f'// Fluent System Icons (@fluentui/svg-icons {version}), Copyright (c) 2020 Microsoft Corporation, MIT License –',
    '// see vendor/fluent-LICENSE.txt. Generated by tools/gen-fluent.py; do not edit by hand.',
]
out = Path(sys.argv[2])
NL = chr(10)
# the shapes are split so that no file passes the 40KB limit
parts, cur = [], {}
for n in names:
    cur[n] = shapes[n]
    if len(json.dumps(cur, separators=(',', ':'))) > 30000:
        parts.append(cur)
        cur = {}
if cur:
    parts.append(cur)
imports = []
for i, part in enumerate(parts, 1):
    f = out.with_name(f'{out.stem}-{i}.js')
    lines = head + ['export const SHAPES = ' + json.dumps(part, separators=(',', ':'))]
    f.write_text(NL.join(lines) + NL, encoding='utf-8', newline='')
    imports.append(f"import {{ SHAPES as S{i} }} from './{f.name}'")
body = imports + [
    'export const FLUENT = { ' + ', '.join(f'...S{i}' for i in range(1, len(parts) + 1)) + ' }',
    'export const FLUENT_CMD = ' + json.dumps(CMD, ensure_ascii=False, separators=(',', ':')),
    'export const FLUENT_GLYPH = ' + json.dumps(GLYPH, ensure_ascii=False, separators=(',', ':')),
    'export const FLUENT_UI = ' + json.dumps(UI, separators=(',', ':')),
]
out.write_text(NL.join(head + body) + NL, encoding='utf-8', newline='')
print(len(shapes), 'icons for', len(CMD), 'commands in', len(parts), 'files')
