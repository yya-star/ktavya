#!/usr/bin/env bash
# Builds the page engine of "עמודי Word" and puts it beside the launcher (windows-exe-go).
# Needs git, rust with the wasm32-unknown-unknown target, python and wasm-bindgen 0.2.129.
#   ./build.sh [folder for WordCraft]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=${1:-$(mktemp -d)}
out=$here/../windows-exe-go
commit=$(cat "$here/commit.txt")

if [ ! -e "$work/Cargo.toml" ]; then
  git init -q "$work"
  git -C "$work" fetch -q --depth 1 https://github.com/storytold/wordcraft "$commit"
  git -C "$work" checkout -q FETCH_HEAD
  git -C "$work" apply "$here/engine.patch"
  mkdir "$work/apps/word-pages"
  cp -r "$here/Cargo.toml" "$here/src" "$work/apps/word-pages/"
fi
work=$(cd "$work" && pwd)

# The fonts of the user come from the launcher, so the optional font and language packs stay out.
unset CRAFT_FONTS_DIR CRAFT_I18N_DIR
export CARGO_TARGET_DIR=${CARGO_TARGET_DIR:-$work/target}
export CARGO_PROFILE_RELEASE_LTO=off
export CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS="--cfg getrandom_backend=\"wasm_js\" -C target-feature=+simd128 --remap-path-prefix=$work=wordcraft --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo"
cd "$work"
cargo build --release -p word-pages --target wasm32-unknown-unknown
made=$CARGO_TARGET_DIR/word-pages
wasm-bindgen --target no-modules --no-typescript --remove-name-section --remove-producers-section \
  --out-name glue --out-dir "$made" "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/word_pages.wasm"
cp "$made/glue.js" "$out/word-pages-glue.js"
gzip -9nc "$made/glue_bg.wasm" > "$out/word-pages.wasm.gz"
python3 "$here/licenses.py" "$work"
