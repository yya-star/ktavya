#!/bin/bash
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
html="${1:-$here/../KtavYad.html}"
html="$(realpath "$html")"
test -s "$html"
run_area="$(mktemp -d)"
mkdir -p "$run_area/work" "$run_area/project/examples" "$run_area/project/evidence"
cp "$here"/harness/* "$run_area/work/"
cd "$run_area"
for suite in qa behavior advanced edges detail proof; do
    bash work/test.sh "work/$suite.py" "$html" > "$suite.log" 2>&1 || { cat "$suite.log"; exit 1; }
    cat "$suite.log"
done
echo "Test logs, fixtures and PDFs: $run_area"
