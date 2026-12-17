"""Two Windows-only hooks in the disposable vendor directory, never in GOMODCACHE."""
from pathlib import Path
import hashlib

MODULE = "github.com/wailsapp/wails/v3"
WINDOWS_SHA256 = "0d4bf4d74f720c45e2630a9fe249eaf3a27c5428b18568201ead5a4d612eca05"


def install(work: Path):
    target = work / "vendor" / MODULE / "pkg/application/webview_window_windows.go"
    text = target.read_text(encoding="utf-8")
    if hashlib.sha256(text.encode()).hexdigest() != WINDOWS_SHA256:
        raise ValueError("Unexpected Wails Windows code. Review routing and native file drops first.")
    # Keep the actual URL and file policies in host.go, where they can be unit tested.
    hooks = {
        '!strings.HasPrefix(reqUri.Host, "wails.localhost")':
            'KtavyaRoute == nil || !KtavyaRoute(reqUri)',
        'w.parent.InitiateFrontendDropProcessing(filenames, webviewX, webviewY)':
            '''if source, err := args.GetSource(); err == nil && w.parent.options.EnableFileDrop && KtavyaDrop != nil {
            go KtavyaDrop(source, filenames)
        }''',
    }
    for old, new in hooks.items():
        if text.count(old) != 1:
            raise ValueError("Ambiguous Windows hook: " + old)
        text = text.replace(old, new)
    target.write_text(text + """
// Installed once, before creation of the Ktavya window.
var KtavyaRoute func(*url.URL) bool
var KtavyaDrop func(string, []string)
""", encoding="utf-8")
