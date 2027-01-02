//! The pages of a Word document for the browser: reads a docx, lays it out as Word does, draws a
//! page, and tells where a letter stands. A position is a paragraph (`path`) and an offset in
//! UTF-16 units, as JavaScript counts them.

use std::collections::HashMap;
use std::sync::Arc;

use wasm_bindgen::prelude::*;
use wordcraft_doc::{Block, Blocks, CharProps, Document, InlineObject, Paragraph, Path, Pos, StoryRef};
use wordcraft_layout::{DocLayout, LayoutCache, LayoutOptions, layout, retype};

#[wasm_bindgen(js_name = addFont)]
pub fn add_font(bytes: Vec<u8>) -> usize {
    // Web fonts too: the editor's own fonts are woff2
    wordcraft_fonts::decode_font_file(&bytes).map_or(0, |b| wordcraft_fonts::FontDb::global().add_font(b))
}

#[wasm_bindgen(js_name = hasFont)]
pub fn has_font(family: &str) -> bool {
    wordcraft_fonts::FontDb::global().has_family(family)
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Engine {
    doc: Document,
    cache: LayoutCache,
    laid: DocLayout,
    /// The pages are of the document as it is now.
    fresh: bool,
    /// The pages that changed since they were last asked about; `None` for all of them.
    changed: Option<Vec<u32>>,
}

#[wasm_bindgen]
impl Engine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Engine {
        Engine::default()
    }

    /// Take a new state of the document. A paragraph that did not change keeps its layout.
    pub fn open(&mut self, docx: &[u8]) -> Result<(), JsError> {
        let mut doc = wordcraft_docx::read(docx).map_err(|e| JsError::new(&format!("{e:?}")))?;
        unnumber_section_ends(&mut doc.body);
        keep_same(&self.doc.body, &mut doc.body);
        for (id, part) in &mut doc.parts {
            if let Some(old) = self.doc.parts.get(id).filter(|p| p.kind == part.kind) {
                keep_same(&old.blocks, &mut part.blocks);
            }
        }
        self.doc = doc;
        self.fresh = false;
        Ok(())
    }

    /// Lay out, and return the width, height and shown number of every page.
    pub fn layout(&mut self) -> Vec<f32> {
        if !self.fresh {
            self.laid = layout(&self.doc, &mut self.cache, &LayoutOptions::default());
            self.fresh = true;
            match (self.cache.changed_pages(), &mut self.changed) {
                (Some(pages), Some(all)) => all.extend(pages.map(|p| p as u32)),
                _ => self.changed = None,
            }
        }
        self.laid.pages.iter().flat_map(|p| [p.w, p.h, p.number as f32]).collect()
    }

    /// The first pages of a long document, before the whole is laid out: of its first `blocks`
    /// only. [`Engine::layout`] then uses what was measured here.
    pub fn begin(&mut self, blocks: usize) -> Vec<f32> {
        let mut doc = self.doc.clone();
        doc.body.truncate(blocks);
        self.laid = layout(&doc, &mut self.cache, &LayoutOptions::default());
        self.fresh = false;
        self.laid.pages.iter().flat_map(|p| [p.w, p.h, p.number as f32]).collect()
    }

    /// The pages that are not as they were at the last call, or nothing when all may have changed.
    pub fn changed(&mut self) -> Option<Vec<u32>> {
        self.changed.replace(Vec::new())
    }

    /// After new fonts: nothing measured with the old ones stays.
    #[wasm_bindgen(js_name = forget)]
    pub fn forget(&mut self) {
        self.cache = LayoutCache::default();
        self.fresh = false;
    }

    /// The fonts the text asks for and did not get.
    #[wasm_bindgen(js_name = missingFonts)]
    pub fn missing_fonts(&self) -> Vec<String> {
        self.laid.substituted_fonts().into_iter().map(|(f, _)| f).collect()
    }

    /// The paragraphs of the body in reading order: `[[path, text, objects], …]`. Every object in
    /// the text is U+FFFC, and `objects` tells what each of them shows: a picture or a note mark
    /// U+FFFC again, a field its result, and a bookmark nothing.
    pub fn paragraphs(&self) -> String {
        let mut out = Vec::new();
        each_para(&self.doc.body, &mut Vec::new(), &mut |path, p| out.push(serde_json::json!([path, p.text, p.objects.iter().map(shown).collect::<Vec<_>>()])));
        serde_json::Value::from(out).to_string()
    }

    /// Put `text` in place of the `del` units at `off`, in the look of the letter that ends at
    /// `like_off` of the paragraph `like`. False when it cannot be done here: an object stands in
    /// what is deleted.
    pub fn edit(&mut self, path: &[u32], off: usize, del: usize, text: &str, like: &[u32], like_off: usize) -> bool {
        let Some(pos) = self.pos(like, like_off) else { return false };
        let Some(props) = self.doc.para(pos.story, &pos.path).map(|p| look_at(p, pos.off)) else { return false };
        let path = Path(path.to_vec());
        let Ok(p) = self.doc.para_mut(StoryRef::Body, &path) else { return false };
        let rev = p.rev;
        let (Some(a), Some(b)) = (byte_at(&p.text, off), byte_at(&p.text, off + del)) else { return false };
        // The first letter in a paragraph that only ends its section gives it a number again
        if p.text[a..b].contains('\u{fffc}') || ends_section_only(p) {
            return false;
        }
        let done = (a == b || p.delete(a, b).is_ok()) && (text.is_empty() || p.insert_text(a, text, &props).is_ok());
        // A letter that leaves the lines as they are changes its own paragraph only
        let pages = if self.fresh { retype(&self.doc, &mut self.cache, &LayoutOptions::default(), &mut self.laid, &path, rev) } else { None };
        self.fresh = pages.is_some();
        if let (Some(pages), Some(all)) = (pages, &mut self.changed) {
            all.extend(pages.into_iter().map(|p| p as u32));
        }
        done
    }

    /// The same in the note at place `nth` in the text, whose text is `had`. Offsets count from
    /// the note's first letter, and one for the end of each of its paragraphs. False also when the
    /// note here has another text.
    #[wasm_bindgen(js_name = editNote)]
    pub fn edit_note(&mut self, nth: usize, had: &str, off: usize, del: usize, text: &str, like: usize) -> bool {
        let Some(id) = self.notes().nth(nth) else { return false };
        let Some(part) = self.doc.parts.get(&id) else { return false };
        let Some(paras) = part.blocks.iter().map(|b| b.as_para().map(|p| p.text.as_str())).collect::<Option<Vec<_>>>() else { return false };
        // The mark and a space stand before the text
        let whole = paras.join("\n");
        let Some(lead) = whole.strip_suffix(had).filter(|l| l.chars().all(|c| c == '\u{fffc}' || c.is_whitespace())) else { return false };
        let lead = lead.encode_utf16().count();
        let spot = |mut at: usize| {
            for (i, t) in paras.iter().enumerate() {
                let n = t.encode_utf16().count();
                if at <= n {
                    return Some((i, byte_at(t, at)?));
                }
                at -= n + 1;
            }
            None
        };
        let (Some((i, a)), Some((end, b)), Some((k, like))) = (spot(lead + off), spot(lead + off + del), spot(lead + like)) else { return false };
        let Some(props) = part.blocks.get(k).and_then(|b| b.as_para()).map(|p| look_at(p, like)) else { return false };
        if i != end || paras[i][a..b].contains('\u{fffc}') {
            return false;
        }
        let Ok(p) = self.doc.para_mut(StoryRef::Part(id), &Path::top(i)) else { return false };
        self.fresh = false;
        (a == b || p.delete(a, b).is_ok()) && (text.is_empty() || p.insert_text(a, text, &props).is_ok())
    }

    /// Enter: the paragraph ends at `off`, and the rest of it is a new one after it. False when it
    /// cannot be done here.
    pub fn split(&mut self, path: &[u32], off: usize) -> bool {
        let Some(pos) = self.pos(path, off) else { return false };
        if self.doc.para(pos.story, &pos.path).is_none_or(|p| p.section.is_some()) {
            return false;
        }
        self.fresh = false;
        self.doc.split_paragraph(&pos).is_ok()
    }

    /// The paragraph after this one continues it, in the look of this one. False when it cannot be
    /// done here.
    pub fn join(&mut self, path: &[u32]) -> bool {
        let (path, story) = (Path(path.to_vec()), StoryRef::Body);
        let next = path.with_last(path.last() + 1);
        let Some(p) = self.doc.para(story, &path) else { return false };
        let Some(n) = self.doc.para(story, &next) else { return false };
        if p.section.is_some() || n.section.is_some() {
            return false;
        }
        let rest = n.clone();
        self.fresh = false;
        self.doc.remove_block(story, &next).is_ok() && self.doc.para_mut(story, &path).map(|p| p.append(rest)).is_ok()
    }

    /// The place in the text nearest to a point of a page: `{path, off, note}`. `note` is the place
    /// of a note in the text, counted from 0, when the point is in the note and not in the body.
    pub fn hit(&self, page: usize, x: f32, y: f32) -> Option<String> {
        let story = match self.laid.story_at(page, x, y) {
            Some(StoryRef::Part(id)) if self.note_index(id).is_some() => StoryRef::Part(id),
            _ => StoryRef::Body,
        };
        let pos = self.laid.hit(page, x, y, story)?;
        let note = if let StoryRef::Part(id) = story { self.note_index(id) } else { None };
        let text = &self.doc.para(story, &pos.path)?.text;
        // In a note of several paragraphs the offset counts the paragraphs before this one too
        let before: usize = match story {
            StoryRef::Part(id) => self.doc.parts.get(&id)?.blocks.iter().take(pos.path.last()).filter_map(|b| b.as_para()).map(|p| p.text.encode_utf16().count() + 1).sum(),
            StoryRef::Body => 0,
        };
        Some(serde_json::json!({ "path": pos.path.0, "off": before + units(text, pos.off), "note": note }).to_string())
    }

    /// The picture, shape or text box of the body that a press grabs. `inside` tells that the press
    /// is on the text of a text box, which grabs it only at its border. `origin` is the place that
    /// offsets from the column and the paragraph are counted from.
    pub fn object(&self, page: usize, x: f32, y: f32) -> Option<String> {
        const EDGE: f32 = 4.0;
        let grabbed = self.laid.object_at(page, x, y, EDGE);
        let inside = grabbed.is_none();
        let o = grabbed.or_else(|| self.laid.find_object_on_page(page, |o| o.story == StoryRef::Body && o.text_box.is_some() && o.rect.contains(o.unspin(x, y))))?;
        self.object_json(&o, inside)
    }

    /// The same of the object at a place in the text, or nothing when no object stands there.
    #[wasm_bindgen(js_name = objectAt)]
    pub fn object_at(&self, path: &[u32], off: usize, near: usize) -> Option<String> {
        let o = self.laid.object(&self.pos(path, off)?, near)?;
        self.object_json(&o, false)
    }

    /// Page, x, top and height of the caret. `near` is the page to prefer, for a repeated heading.
    pub fn caret(&self, path: &[u32], off: usize, near: usize) -> Option<Vec<f32>> {
        let c = self.laid.caret_on(&self.pos(path, off)?, near)?;
        Some(vec![c.page as f32, c.x, c.top, c.height])
    }

    /// The marked text: page, x, y, width and height of each piece.
    pub fn marked(&self, from: &[u32], a: usize, to: &[u32], b: usize) -> Vec<f32> {
        let (Some(a), Some(b)) = (self.pos(from, a), self.pos(to, b)) else { return Vec::new() };
        self.laid.selection_rects(&self.doc, &a, &b, 0).into_iter().flat_map(|(p, r)| [p as f32, r.x, r.y, r.w, r.h]).collect()
    }

    /// The place one line up or down, at `x` of the page when one is given: `{path, off, x, page}`.
    pub fn line(&self, path: &[u32], off: usize, x: Option<f32>, down: bool, near: usize) -> Option<String> {
        let (pos, x, page) = self.laid.vertical(&self.pos(path, off)?, x, if down { 1 } else { -1 }, near)?;
        let off = units(&self.doc.para_at(&pos)?.text, pos.off);
        Some(serde_json::json!({ "path": pos.path.0, "off": off, "x": x, "page": page }).to_string())
    }

    /// The offsets where the line of a place begins and ends.
    #[wasm_bindgen(js_name = lineEnds)]
    pub fn line_ends(&self, path: &[u32], off: usize, near: usize) -> Option<Vec<usize>> {
        let pos = self.pos(path, off)?;
        let (a, b) = self.laid.line_bounds(&pos, near)?;
        let text = &self.doc.para_at(&pos)?.text;
        Some(vec![units(text, a.off), units(text, b.off)])
    }

    /// A page as RGBA, row by row. The paper covers it, so nothing in it is transparent.
    pub fn draw(&self, page: usize, scale: f32) -> Option<Drawn> {
        let r = wordcraft_render::render_page(&self.doc, self.laid.pages.get(page)?, scale, &Default::default());
        Some(Drawn { width: r.width, height: r.height, pixels: r.pixels })
    }

    /// The pages as a PDF for printing, with real text and vector drawings, as `draw` shows them.
    pub fn pdf(&self, title: String) -> Result<Vec<u8>, JsError> {
        let opts = wordcraft_pdf::PdfOptions { title: Some(title), include_markup: true, ..Default::default() };
        wordcraft_pdf::export_layout(&self.doc, &self.laid, &opts).map_err(|e| JsError::new(&e.to_string()))
    }
}

impl Engine {
    fn object_json(&self, o: &wordcraft_layout::hit::ObjectHit, inside: bool) -> Option<String> {
        let text = &self.doc.para(o.story, &o.path)?.text;
        let r = o.rect;
        Some(
            serde_json::json!({
                "path": o.path.0, "off": units(text, o.off), "page": o.page, "inside": inside, "floating": o.floating(),
                "rect": [r.x, r.y, r.w, r.h], "origin": [o.origin.x, o.origin.y], "box": o.text_box.is_some(),
            })
            .to_string(),
        )
    }
}

#[wasm_bindgen]
pub struct Drawn {
    pub width: u32,
    pub height: u32,
    pixels: Vec<u8>,
}

#[wasm_bindgen]
impl Drawn {
    /// Once: the pixels are handed over, not copied.
    pub fn take(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.pixels)
    }
}

impl Engine {
    fn pos(&self, path: &[u32], off: usize) -> Option<Pos> {
        let path = Path(path.to_vec());
        let off = byte_at(&self.doc.para(StoryRef::Body, &path)?.text, off)?;
        Some(Pos { story: StoryRef::Body, path, off })
    }

    /// The notes the text refers to, in order.
    fn notes(&self) -> impl Iterator<Item = u32> {
        let mut ids = Vec::new();
        each_para(&self.doc.body, &mut Vec::new(), &mut |_, p| {
            ids.extend(p.objects.iter().filter_map(|o| if let InlineObject::NoteRef { id, .. } = o { Some(*id) } else { None }));
        });
        ids.into_iter()
    }

    fn note_index(&self, part: u32) -> Option<usize> {
        self.notes().position(|id| id == part)
    }
}

/// Blocks of `new` that are equal to one of `old` become that one, so that what is kept for it in
/// the layout cache (by its revision) still serves. Equal blocks are matched in order.
fn keep_same(old: &Blocks, new: &mut Blocks) {
    let mut start = 0;
    while start < old.len() && start < new.len() && old[start] == new[start] {
        new[start] = old[start].clone();
        start += 1;
    }
    let (mut i, mut j) = (old.len(), new.len());
    while i > start && j > start && old[i - 1] == new[j - 1] {
        i -= 1;
        j -= 1;
        new[j] = old[i].clone();
    }
    // Changes in several places: by the text of the paragraph
    let mut by_text: HashMap<&str, Vec<&Arc<Block>>> = HashMap::new();
    for b in old[start..i].iter().rev() {
        by_text.entry(text_of(b)).or_default().push(b);
    }
    for b in &mut new[start..j] {
        let Some(same) = by_text.get_mut(text_of(b)) else { continue };
        if let Some(k) = same.iter().rposition(|o| **o == *b) {
            let kept = same.remove(k).clone();
            *b = kept;
        }
    }
}

/// A paragraph with nothing in it that is there for its section break.
fn ends_section_only(p: &Paragraph) -> bool {
    p.section.is_some() && p.text.chars().all(|c| c == '\u{fffc}') && p.objects.iter().all(|o| shown(o).is_empty())
}

/// Word gives such a paragraph no list number, and the heading after it is not counted past it.
fn unnumber_section_ends(blocks: &mut Blocks) {
    for block in blocks.iter_mut() {
        if matches!(&**block, Block::Para(p) if ends_section_only(p))
            && let Block::Para(p) = Arc::make_mut(block)
        {
            p.props.numbering = Some(wordcraft_doc::props::NumRef { num: 0, level: 0 });
        }
    }
}

fn shown(o: &InlineObject) -> &str {
    match o {
        InlineObject::Image { .. } | InlineObject::Graphic { .. } | InlineObject::Shape { .. } | InlineObject::Group { .. } | InlineObject::NoteRef { .. } => "\u{fffc}",
        o => o.plain_text(),
    }
}

fn text_of(b: &Block) -> &str {
    b.as_para().map_or("", |p| &p.text)
}

fn each_para<'a>(blocks: &'a Blocks, path: &mut Vec<u32>, see: &mut dyn FnMut(&[u32], &'a Paragraph)) {
    for (i, b) in blocks.iter().enumerate() {
        path.push(i as u32);
        match &**b {
            Block::Para(p) => see(path, p),
            Block::Table(t) => {
                for (r, row) in t.rows.iter().enumerate() {
                    for (c, cell) in row.cells.iter().enumerate() {
                        path.extend([r as u32, c as u32]);
                        each_para(&cell.blocks, path, see);
                        path.truncate(path.len() - 2);
                    }
                }
            }
        }
        path.pop();
    }
}

/// The look typed text takes: of the letter before it, else of the one after it, else of the
/// paragraph mark.
fn look_at(p: &Paragraph, at: usize) -> CharProps {
    let mut start = 0;
    for r in &p.runs {
        let end = start + r.len;
        if at <= end && (at > start || at == 0) {
            return r.props.clone();
        }
        start = end;
    }
    p.mark.clone()
}

fn byte_at(text: &str, units: usize) -> Option<usize> {
    let mut n = 0;
    for (i, c) in text.char_indices() {
        if n >= units {
            return (n == units).then_some(i);
        }
        n += c.len_utf16();
    }
    (n == units).then_some(text.len())
}

fn units(text: &str, byte: usize) -> usize {
    text.get(..byte).map_or(0, |s| s.encode_utf16().count())
}
