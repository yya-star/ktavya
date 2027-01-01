"""Build the Wails launcher from the Ktavya source tree. Python 3.10+, Go 1.26.12+."""
import argparse, hashlib, os, pathlib, re, shutil, subprocess, sys, tempfile
import wails_adapter
P = pathlib.Path
here = P(__file__).resolve().parent
sys.path.insert(0, str(here.parent / 'tools'))
import third_party, version_resource
version = re.search(r'appVersion = "([^"]+)"', (here / 'host.go').read_text(encoding='utf-8')).group(1)
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--source', type=P, default=here.parent)
p.add_argument('--out', type=P, default=here.parent.parent / 'out' / 'wails')
p.add_argument('--test', action='store_true')
p.add_argument('--check', action='store_true', help='Run Go race tests and Chromium comparisons (Linux)')
p.add_argument('--probe',action='store_true',help='Build the local integration harness (Linux)')
p.add_argument('--nsis',action='store_true')
args = p.parse_args()
if args.check:
    args.probe = True
    if not os.getenv('TEST_CHROME'): p.error('--check requires TEST_CHROME')
if args.probe:
    args.test = True
    if sys.platform != 'linux': p.error('--probe requires Linux')
src, out = args.source.resolve(),args.out.resolve()
old = src / 'windows-exe-go'
if not (src/'build.py').exists() or not (old/'server.go').is_file():
    sys.exit('Pass --source PATH to the Ktavya source directory')
if out.is_relative_to(src): sys.exit('Output must be outside source')


def check_bridge():
    """bridge.js reaches into editor modules; fail the build, not the user, when one moves."""
    text = (here / 'bridge.js').read_text(encoding='utf-8')
    for names, mod in re.findall(r"import\s*\{([^}]*)\}\s*from\s*'ky/(src/[^']+)'", text):
        f = src / mod
        if not f.is_file():
            sys.exit(f'bridge.js: {mod} is missing')
        code = f.read_text(encoding='utf-8')
        for name in (n.strip() for n in names.split(',') if n.strip()):
            decl = rf'export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+{name}\b'
            listed = rf'export\s*\{{[^}}]*\b{name}\b[^}}]*\}}'
            if not (re.search(decl, code) or re.search(listed, code)):
                sys.exit(f'bridge.js: {mod} no longer exports {name}')


def linked_folders():
    """Folders of the Go packages that are linked into the Windows launcher."""
    listed = subprocess.run(['go','list','-mod=vendor','-tags=production','-deps','-f','{{if .Module}}{{.Dir}}{{end}}','.'],
        cwd=work, env=env, check=True, capture_output=True, text=True, encoding='utf-8').stdout
    return [folder for folder in listed.splitlines() if folder]


check_bridge()
notices = third_party.write()  # here/THIRD-PARTY.txt, which both installers take
out.mkdir(parents=True,exist_ok=True)
env=dict(os.environ,GOWORK='off',GOTOOLCHAIN='local',CGO_ENABLED='0',GOFLAGS='')
if args.check:
    env['KTAVYA_PDF_BROWSER'] = str(here/'tools/pdf-test.cjs')
    env.pop('FLOW_ONLY',None)
    env.pop('LAYOUT_ONLY',None)
def run(*cmd, **overrides):
    subprocess.run(cmd, cwd=work, env={**env, **overrides}, check=True)
with tempfile.TemporaryDirectory(prefix='ktavya-w3-') as folder:
    work=P(folder)
    for pat in ('*.go','*.syso','go.mod','go.sum','bridge.js'):
        for f in here.glob(pat): shutil.copyfile(f,work/f.name)
    syso = work/'rsrc_windows_amd64.syso'
    version_resource.add_version(syso,syso,version)
    for name in ('server','bigwrite','bigwrite_test','backup','backup_test','folder','folder_windows','folder_other','folder_test','inuse','inuse_windows','inuse_other','inuse_test','inuse_windows_test','notebooks','notebooks_windows','notebooks_other','notebooks_test','notebooks_windows_test','notebooks_move','notebooks_move_test','notebooks_trash','notebooks_trash_windows','notebooks_trash_test','notebooks_trash_windows_test','fonts','migrate','pdf','hide_other','hide_windows','replace_other','replace_windows','replace_windows_test','resetprefs','plugins','templates','templates_test','useritems','useritems_test','server_test','pdf_test','plugins_test','word-pages','word-pages_test'):
        shutil.copyfile(old/(name+'.go'),work/(name+'.go'))
    for name in ('word-pages.wasm.gz','word-pages-glue.js','word-pages-worker.js'): shutil.copyfile(old/name,work/name)
    run(sys.executable,src/'build.py',work/'KtavYad.html')
    if args.test:
        run('go','test','-tags=hosttest','-count=1','-v','./...')
        # The original browser profile test is only meaningful in the original launcher.
        orig=work/'original'
        shutil.copytree(old,orig)
        shutil.copyfile(work/'KtavYad.html',orig/'KtavYad.html')
        run('go','-C',orig,'test','-count=1','-v','./...')
    if args.probe:
        run('go','-C',orig,'build','-buildvcs=false','-o',out/'original','.')
        run('go','build','-tags=probe','-o',out/'probe','.')
    if args.test: shutil.rmtree(orig)
    if args.check:
        run('go','test','-race','-tags=hosttest','-count=1','-v','./...',CGO_ENABLED='1')
        run('node',here/'tools/check.cjs',out/'probe',out/'original',src.parent)
    env.update(GOOS='windows',GOARCH='amd64')
    run('go','mod','vendor')
    run('go','mod','verify')
    unlisted = third_party.unlisted(notices, linked_folders(), (work/'vendor').resolve())
    if unlisted: sys.exit('Not in THIRD-PARTY.txt: ' + ', '.join(unlisted))
    wails_adapter.install(work)
    run('go','vet','-mod=vendor','-tags=production','.')
    exe=out/f'Ktavya-{version}-Wails3.exe'
    run('go','build','-mod=vendor','-tags=production',
        '-buildvcs=false','-trimpath','-ldflags=-H windowsgui -s -w','-o',exe,'.')
    if version_resource.details(exe.read_bytes()).get('FileVersion') != version: sys.exit('The program has no version details')
    print(exe.name,exe.stat().st_size,hashlib.sha256(exe.read_bytes()).hexdigest())
    if args.nsis:
        flags='/D' if os.name=='nt' else '-D'
        run('makensis',flags+'APP='+str(exe),flags+'VERSION='+version,
            flags+'OUTPUT='+str(out/f'Ktavya-{version}-Wails3-Setup.exe'),here/'setup.nsi')
