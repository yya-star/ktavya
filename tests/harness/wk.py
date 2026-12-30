"""Local WebKitGTK acceptance runner with an isolated test profile."""
import ctypes as C,ctypes.util,os,time,json,sys
from pathlib import Path
os.environ.setdefault('DISPLAY','127.0.0.1:51')
os.environ.setdefault('XAUTHORITY',str(Path('work/xauth').resolve()))
os.environ.setdefault('WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS','1')
os.environ.setdefault('WEBKIT_DISABLE_COMPOSITING_MODE','1')
os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE','1')
def lib(name): return C.CDLL(ctypes.util.find_library(name))
gtk,wk,jsc=lib('gtk-3'),lib('webkit2gtk-4.1'),lib('javascriptcoregtk-4.1')
ptr=C.c_void_p;ci=C.c_int;cs=C.c_char_p
def fn(lib,name,ret,*args):
 f=getattr(lib,name);f.argtypes=args;f.restype=ret;return f
tick=fn(gtk,'gtk_main_iteration_do',ci,ci)
def wait(sec):
 t=time.monotonic()+sec
 while time.monotonic()<t:tick(0);time.sleep(.003)
fn(gtk,'gtk_init',None,ptr,ptr)(None,None)
win=fn(gtk,'gtk_window_new',ptr,ci)(0); view=fn(wk,'webkit_web_view_new',ptr)()
fn(gtk,'gtk_window_set_default_size',None,ptr,ci,ci)(win,1366,768)
fn(gtk,'gtk_container_add',None,ptr,ptr)(win,view)
fn(gtk,'gtk_widget_show_all',None,ptr)(win)
load=fn(wk,'webkit_web_view_load_uri',None,ptr,cs)
run=fn(wk,'webkit_web_view_evaluate_javascript',None,ptr,cs,C.c_long,cs,cs,ptr,ptr,ptr)
finish=fn(wk,'webkit_web_view_evaluate_javascript_finish',ptr,ptr,ptr,ptr)
tostr=fn(jsc,'jsc_value_to_string',cs,ptr)
def js(expr):
 ret=[]
 @C.CFUNCTYPE(None,ptr,ptr,ptr)
 def cb(obj,res,data):
  val=finish(obj,res,None);ret.append(tostr(val).decode() if val else 'null')
 code='JSON.stringify((()=>{try{return ('+expr+')}catch(e){return {ERROR:String(e)}}})())'
 run(view,code.encode(),-1,None,None,None,cb,None)
 while not ret:tick(1)
 return json.loads(ret[0]) if ret[0]!='undefined' else None
def open_page(p):
 load(view,Path(p).resolve().as_uri().encode());wait(.6)
 for _ in range(100):
  if js('!!window.__ky?.ready'):return
  wait(.03)
 print('BOOT STATE',js('document.body?.innerText.slice(0,400)'),js('window.errLog||[]'));raise RuntimeError('not ready')
if __name__=='__main__':
 open_page(sys.argv[1]);print(js('document.body.innerText.slice(0,500)'))
def do(s): return js('(()=>{'+s+'})()')
def until(expr,seconds=10):
 t=time.monotonic()+seconds
 while time.monotonic()<t:
  v=js(expr)
  if v and not(isinstance(v,dict) and 'ERROR'in v):return v
  wait(.05)
 raise AssertionError('timeout: '+expr[:150]+' '+str(v)[:160])
xlib=lib('X11');xtst=lib('Xtst')
xd=fn(xlib,'XOpenDisplay',ptr,cs)(os.environ['DISPLAY'].encode())
keycode=fn(xlib,'XKeysymToKeycode',ci,ptr,C.c_ulong);sym=fn(xlib,'XStringToKeysym',C.c_ulong,cs)
keyevent=fn(xtst,'XTestFakeKeyEvent',ci,ptr,ci,ci,C.c_ulong);flush=fn(xlib,'XFlush',ci,ptr)
def key(*names):
 keys=[keycode(xd,sym(x.encode())) for x in names]
 for k in keys:keyevent(xd,k,1,0)
 for k in keys[::-1]:keyevent(xd,k,0,0)
 flush(xd);wait(.1)
def click(sel):
 pt=js('(()=>{const el=document.querySelector('+json.dumps(sel)+');el.scrollIntoView({block:"nearest",inline:"nearest"});const b=el.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()')
 fn(xtst,'XTestFakeMotionEvent',ci,ptr,ci,ci,ci,C.c_ulong)(xd,-1,int(pt[0]),int(pt[1]),0)
 bt=fn(xtst,'XTestFakeButtonEvent',ci,ptr,ci,ci,C.c_ulong)
 bt(xd,1,1,0);bt(xd,1,0,0);flush(xd);wait(.12)
def paste(s):
 atom=fn(lib('gdk-3'),'gdk_atom_intern',ptr,cs,ci)(b'CLIPBOARD',0)
 cb=fn(gtk,'gtk_clipboard_get',ptr,ptr)(atom)
 fn(gtk,'gtk_clipboard_set_text',None,ptr,cs,ci)(cb,s.encode(),-1)
 key('Control_L','v')
def focus_window():
 gdk=lib('gdk-3');winptr=fn(gtk,'gtk_widget_get_window',ptr,ptr)(win)
 fn(gdk,'gdk_window_focus',None,ptr,C.c_uint32)(winptr,0)
 fn(gtk,'gtk_widget_grab_focus',None,ptr)(view);wait(.1)
def screenshot(path):
 gdk=lib('gdk-3');w=fn(gtk,'gtk_widget_get_window',ptr,ptr)(win)
 snap=fn(gdk,'gdk_pixbuf_get_from_window',ptr,ptr,ci,ci,ci,ci)(w,0,0,js('innerWidth'),js('innerHeight'))
 fn(lib('gdk_pixbuf-2.0'),'gdk_pixbuf_savev',ci,ptr,cs,cs,ptr,ptr,ptr)(snap,str(path).encode(),b'png',None,None,None)
def print_pdf(path):
 op=fn(wk,'webkit_print_operation_new',ptr,ptr)(view)
 settings=fn(gtk,'gtk_print_settings_new',ptr)()
 put=fn(gtk,'gtk_print_settings_set',None,ptr,cs,cs)
 put(settings,b'printer',b'Print to File');put(settings,b'output-uri',Path(path).resolve().as_uri().encode());put(settings,b'output-file-format',b'pdf')
 fn(wk,'webkit_print_operation_set_print_settings',None,ptr,ptr)(op,settings)
 page=fn(gtk,'gtk_page_setup_new',ptr)()
 size=js('[__ky.meta.layout.page.w,__ky.meta.layout.page.h]')
 paper=fn(gtk,'gtk_paper_size_new_custom',ptr,cs,cs,C.c_double,C.c_double,ci)(b'ktav',b'Ktav',size[0],size[1],3)
 fn(gtk,'gtk_page_setup_set_paper_size',None,ptr,ptr)(page,paper)
 for side in ['top','left','right','bottom']:fn(gtk,'gtk_page_setup_set_'+side+'_margin',None,ptr,C.c_double,ci)(page,0,3)
 fn(wk,'webkit_print_operation_set_page_setup',None,ptr,ptr)(op,page)
 fn(wk,'webkit_print_operation_print',None,ptr)(op)
 for i in range(60):
  wait(.1)
  if Path(path).exists() and Path(path).read_bytes()[-6:].strip()==b'%%EOF':return True
 return False
# File chooser and download are connected to the platform signals so the app
# runs its normal open/save actions. All paths belong to this isolated test.
callbacks=[]
gobj=lib('gobject-2.0')
def signal(obj,name,func):
 callbacks.append(func)
 fn(gobj,'g_signal_connect_data',C.c_ulong,ptr,cs,ptr,ptr,ptr,ci)(obj,name.encode(),func,None,None,0)
download_target=None
open_target=None
@C.CFUNCTYPE(ci,ptr,cs,ptr)
def destination(d,name,userdata):
 if download_target:
  fn(wk,'webkit_download_set_allow_overwrite',None,ptr,ci)(d,1)
  fn(wk,'webkit_download_set_destination',None,ptr,cs)(d,Path(download_target).resolve().as_uri().encode())
  return 1
 return 0
@C.CFUNCTYPE(None,ptr,ptr,ptr)
def download(ctx,d,userdata):signal(d,'decide-destination',destination)
@C.CFUNCTYPE(ci,ptr,ptr,ptr)
def chooser(v,request,userdata):
 if not open_target:return 0
 names=(cs*2)(str(Path(open_target).resolve()).encode(),None)
 fn(wk,'webkit_file_chooser_request_select_files',None,ptr,C.POINTER(cs))(request,names)
 return 1
signal(fn(wk,'webkit_web_view_get_context',ptr,ptr)(view),'download-started',download)
signal(view,'run-file-chooser',chooser)
