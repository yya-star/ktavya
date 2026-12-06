/* Ktav Yad launcher for 64-bit Windows. No installer and no writes. */
#include <stddef.h>
typedef unsigned long long word;
typedef unsigned short WCHAR;
typedef unsigned int DWORD;
#define IMPORT(ret,name,args) extern ret name args
IMPORT(DWORD,GetModuleFileNameW,(void*,WCHAR*,DWORD));
IMPORT(DWORD,GetEnvironmentVariableW,(const WCHAR*,WCHAR*,DWORD));
IMPORT(DWORD,GetFileAttributesW,(const WCHAR*));
IMPORT(void,ExitProcess,(DWORD));
IMPORT(int,MessageBoxW,(void*,const WCHAR*,const WCHAR*,unsigned));
IMPORT(void*,ShellExecuteW,(void*,const WCHAR*,const WCHAR*,const WCHAR*,const WCHAR*,int));
IMPORT(int,UrlCreateFromPathW,(const WCHAR*,WCHAR*,DWORD*,DWORD));
#define CAP 32768
static WCHAR path[CAP], browser[CAP], uri[CAP], arguments[CAP];
static size_t length(const WCHAR *s) {size_t n=0;while(s[n])++n;return n;}
static int append(WCHAR *base,const WCHAR *tail) {
    size_t n=length(base), m=length(tail);
    if(n+m>=CAP)return 0;
    for(size_t i=0;i<=m;i++)base[n+i]=tail[i];
    return 1;
}
static int file_exists(const WCHAR *s) {
    DWORD a=GetFileAttributesW(s);return a!=0xffffffff && !(a&16);
}
void start(void) {
    DWORD n=GetModuleFileNameW(NULL,path,CAP);
    if(n==0 || n>=CAP)goto fail;
    while(n && path[n-1]!=L'\\')n--;
    path[n]=0;
    if(!append(path,L"KtavYad.html") || !file_exists(path))goto fail;
    DWORD size=CAP;
    if(UrlCreateFromPathW(path,uri,&size,0)>=0 && append(arguments,L"\"--app=") && append(arguments,uri) && append(arguments,L"\"")){
        const WCHAR *folders[]={L"ProgramFiles",L"ProgramFiles(x86)",L"LOCALAPPDATA"};
        const WCHAR *apps[]={L"\\Microsoft\\Edge\\Application\\msedge.exe",L"\\Google\\Chrome\\Application\\chrome.exe"};
        for(unsigned j=0;j<2;j++) for(unsigned i=0;i<3;i++){
            n=GetEnvironmentVariableW(folders[i],browser,CAP);
            if(n && n<CAP && append(browser,apps[j]) && file_exists(browser))
                if((word)ShellExecuteW(NULL,L"open",browser,arguments,NULL,1)>32)ExitProcess(0);
        }
    }
    if((word)ShellExecuteW(NULL,L"open",path,NULL,NULL,1)>32)ExitProcess(0);
fail:
    MessageBoxW(NULL,L"פתחו את KtavYad.html מהתיקייה שבה נמצא קובץ ההפעלה.",L"כתב יד",16);
    ExitProcess(1);
}
