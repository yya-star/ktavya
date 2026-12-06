"""Build the small Windows x64 launcher with Linux GNU GCC and binutils."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import sys
import re
from windows_object import assemble

source = Path(__file__).resolve().with_name('launcher.c')
output = Path(sys.argv[1] if len(sys.argv) > 1 else 'Start-KtavYad.exe').resolve()
imports = {'kernel32':['GetModuleFileNameW','GetEnvironmentVariableW','GetFileAttributesW','ExitProcess'],
           'user32':['MessageBoxW'],'shell32':['ShellExecuteW'],'shlwapi':['UrlCreateFromPathW']}
with TemporaryDirectory() as directory:
    root = Path(directory)
    def invoke(*args):
        run(args,cwd=root,check=True)
    # Generate PE import libraries from known public Windows API exports.
    # Temporary stubs are used by the linker only. Windows provides the real DLLs.
    for dll, names in imports.items():
        (root/'exports.s').write_text('.text\n' + ''.join(f'.global {n}\n{n}: ret\n' for n in names))
        invoke('as','--64','exports.s','-o','exports.o')
        invoke('objcopy','-O','pe-x86-64','exports.o','exports.obj')
        (root/'exports.def').write_text(f'LIBRARY {dll}.dll\nEXPORTS\n'+'\n'.join(names)+'\n')
        invoke('ld','-mi386pep','--dll','--entry','0','--out-implib',dll+'.a','exports.def','exports.obj','-o',dll+'.dll')
    invoke('gcc','-S','-Os','-fshort-wchar','-mabi=ms','-mno-red-zone','-fno-ident','-ffreestanding',
           '-fPIE','-fno-stack-protector','-fno-asynchronous-unwind-tables',str(source),'-o','main.s')
    asm = []
    for line in (root/'main.s').read_text().splitlines():
        op=line.strip()
        if op.startswith(('.type','.size','.local','.file')) or '.note.GNU-stack' in op:
            continue
        if op.startswith('.section') and '.rodata' in op:
            line='.section .rdata,"dr"'
        elif op.startswith('.comm'):
            name,size,_ = op.split()[1].split(',')
            line=f'.bss\n.p2align 5\n{name}: .zero {size}'
        asm.append(line.replace('@PLT',''))
    assemble('\n'.join(asm), root/'main.obj')
    invoke('ld','-mi386pep','--no-insert-timestamp','--subsystem','windows','--entry','start',
           '-s','main.obj',*[dll+'.a' for dll in imports],'-o',str(output))
