"""Assemble x86-64 AT&T assembly directly as a Windows COFF object with LLVM."""
import ctypes as C
import ctypes.util
from pathlib import Path

def assemble(source, path):
    library = next((x for n in ['LLVM-19','LLVM-18','LLVM-17','LLVM'] if (x:=C.util.find_library(n))), None)
    llvm = C.CDLL(library)
    ptr, string, num = C.c_void_p, C.c_char_p, C.c_int
    def call(name, result, types, *args):
        f = getattr(llvm,name)
        f.restype, f.argtypes = result, types
        return f(*args)
    for part in ['TargetInfo','Target','TargetMC','AsmPrinter','AsmParser']:
        call('LLVMInitializeX86'+part,None,[])
    m=call('LLVMModuleCreateWithName',ptr,[string],b'launcher')
    text=source.encode()
    call('LLVMSetModuleInlineAsm2',None,[ptr,string,C.c_size_t],m,text,len(text))
    triple=b'x86_64-pc-windows-msvc'
    call('LLVMSetTarget',None,[ptr,string],m,triple)
    target,err=ptr(),string()
    if call('LLVMGetTargetFromTriple',num,[string,C.POINTER(ptr),C.POINTER(string)],triple,C.byref(target),C.byref(err)):
        raise ValueError(err.value)
    machine=call('LLVMCreateTargetMachine',ptr,[ptr,string,string,string,num,num,num],target,triple,b'generic',b'',2,0,0)
    if call('LLVMTargetMachineEmitToFile',num,[ptr,ptr,string,num,C.POINTER(string)],machine,m,str(Path(path).resolve()).encode(),1,C.byref(err)):
        raise ValueError(err.value)
