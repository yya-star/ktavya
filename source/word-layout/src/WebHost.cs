using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Roshem.Word {
// WebView2 without its SDK: the installed runtime is loaded directly and its COM methods are called by their place
// in the interface. Only what the pane needs is here. Everything runs on the thread of the window.
internal sealed class WebHost:Control {
    const string Host="roshem.engine";
    [ComVisible(true),ComImport,Guid("4E8A3389-C9D8-4BD2-B6B5-124FEE6CC14D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEnvironmentDone{[PreserveSig]int Invoke(int error,IntPtr made);}
    [ComVisible(true),ComImport,Guid("6C4819F3-C9B7-4260-8127-C9F5BDE7F68C"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IControllerDone{[PreserveSig]int Invoke(int error,IntPtr made);}
    [ComVisible(true),ComImport,Guid("57213F19-00E6-49FA-8E07-898EA01ECBD2"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMessage{[PreserveSig]int Invoke(IntPtr view,IntPtr args);}
    [ComVisible(true),ComImport,Guid("79E0AEA4-990B-42D9-AA1D-0FCC2E5BC7F1"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFailed{[PreserveSig]int Invoke(IntPtr view,IntPtr args);}
    [ComVisible(true),ComImport,Guid("5C4889F0-5EF6-4C5A-952C-D8F1B92D0574"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAnswer{[PreserveSig]int Invoke(int error,IntPtr json);}
    // The runtime holds the handlers, so an error in one of them must not pass into it.
    sealed class Handler:IEnvironmentDone,IControllerDone{
        internal Action<int,IntPtr> Do;
        public int Invoke(int error,IntPtr made){try{Do(error,made);}catch(Exception){}return 0;}
    }
    sealed class Listener:IMessage,IFailed{
        internal Action<IntPtr> Do;
        public int Invoke(IntPtr view,IntPtr args){try{Do(args);}catch(Exception){}return 0;}
    }
    sealed class Answer:IAnswer{
        internal Action<string> Do;
        public int Invoke(int error,IntPtr json){try{Do(error<0?null:Marshal.PtrToStringUni(json));}catch(Exception){}return 0;}
    }
    [StructLayout(LayoutKind.Sequential)] struct Box{public int Left,Top,Right,Bottom;}
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int CreateEnvironment(int any,int kind,[MarshalAs(UnmanagedType.LPWStr)]string data,IntPtr options,[MarshalAs(UnmanagedType.Interface)]IEnvironmentDone done);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int CreateController(IntPtr self,IntPtr window,[MarshalAs(UnmanagedType.Interface)]IControllerDone done);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Plain(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetObject(IntPtr self,out IntPtr value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int PutNumber(IntPtr self,int value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int PutBox(IntPtr self,Box value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int PutText(IntPtr self,[MarshalAs(UnmanagedType.LPWStr)]string value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Listen(IntPtr self,[MarshalAs(UnmanagedType.Interface)]IMessage handler,out long token);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Watch(IntPtr self,[MarshalAs(UnmanagedType.Interface)]IFailed handler,out long token);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int MapFolder(IntPtr self,[MarshalAs(UnmanagedType.LPWStr)]string host,[MarshalAs(UnmanagedType.LPWStr)]string folder,int access);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Ask(IntPtr self,[MarshalAs(UnmanagedType.LPWStr)]string method,[MarshalAs(UnmanagedType.LPWStr)]string json,[MarshalAs(UnmanagedType.Interface)]IAnswer done);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr LoadLibrary(string path);
    [DllImport("kernel32.dll",CharSet=CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module,string name);
    static readonly Guid environment=new Guid("B96D755E-0319-4E92-A296-23436F46A1FC"),view3=new Guid("A0D6DF20-3B92-416D-AA0C-437A9C727857"),view16=new Guid("0EB34DC9-9F91-41E1-8639-95CD5943906B");

    static T Slot<T>(IntPtr it,int place){
        IntPtr table=Marshal.ReadIntPtr(it);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(table,place*IntPtr.Size),typeof(T));
    }
    static void Check(int code){if(code<0)Marshal.ThrowExceptionForHR(code);}
    static void With(IntPtr it,Guid kind,Action<IntPtr> use){
        IntPtr other;Check(Marshal.QueryInterface(it,ref kind,out other));
        try{use(other);}finally{Marshal.Release(other);}
    }
    // The library of the newest installed runtime, or null.
    internal static string Runtime(){
        foreach(var root in new[]{Microsoft.Win32.RegistryHive.LocalMachine,Microsoft.Win32.RegistryHive.CurrentUser}){
            try{
                using(var hive=Microsoft.Win32.RegistryKey.OpenBaseKey(root,Microsoft.Win32.RegistryView.Registry32))
                using(var key=hive.OpenSubKey(@"Software\Microsoft\EdgeUpdate\ClientState\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}")){
                    string folder=key==null?null:key.GetValue("EBWebView") as string;
                    if(String.IsNullOrEmpty(folder))continue;
                    string file=Path.Combine(folder,"EBWebView",IntPtr.Size==8?"x64":"x86","EmbeddedBrowserWebView.dll");
                    if(File.Exists(file))return file;
                }
            }catch(Exception){/* Try the next place. */}
        }
        return null;
    }
    readonly string folder,data;
    readonly List<object> alive=new List<object>();
    IntPtr controller,view;
    bool closed;
    internal Action<string> Message;
    internal Action<string> Failed;
    internal bool Ready{get{return view!=IntPtr.Zero;}}
    internal WebHost(string pages,string userData){
        folder=pages;data=userData;
        SetStyle(ControlStyles.Selectable,true);BackColor=Color.FromArgb(222,229,238);
    }
    internal void Open(){
        try{
            string file=Runtime();
            if(file==null)throw new InvalidOperationException("רכיב WebView2 של Windows אינו מותקן.");
            IntPtr module=LoadLibrary(file),call=module==IntPtr.Zero?IntPtr.Zero:GetProcAddress(module,"CreateWebViewEnvironmentWithOptionsInternal");
            if(call==IntPtr.Zero)throw new InvalidOperationException("לא ניתן לטעון את רכיב WebView2.");
            Directory.CreateDirectory(data);
            var create=(CreateEnvironment)Marshal.GetDelegateForFunctionPointer(call,typeof(CreateEnvironment));
            var done=new Handler{Do=Environment};alive.Add(done);
            Check(create(1,0,data,IntPtr.Zero,done));
        }catch(Exception e){Fail(e);}
    }
    void Fail(Exception e){
        if(!closed&&Failed!=null)Failed(e.GetBaseException().Message);
    }
    void Environment(int error,IntPtr made){
        if(closed)return;
        try{
            Check(error);
            var done=new Handler{Do=Opened};alive.Add(done);
            With(made,environment,e=>Check(Slot<CreateController>(e,3)(e,Handle,done)));
        }catch(Exception e){Fail(e);}
    }
    void Opened(int error,IntPtr made){
        try{
            if(closed){if(made!=IntPtr.Zero)Slot<Plain>(made,24)(made);return;}
            Check(error);
            Marshal.AddRef(made);controller=made;
            Check(Slot<GetObject>(made,25)(made,out view));
            IntPtr settings;Check(Slot<GetObject>(view,3)(view,out settings));
            // Scripts of the page itself are needed. Dialogs, status bar, developer tools, menus and page zoom are not.
            foreach(int place in new[]{8,10,12,14,18})Slot<PutNumber>(settings,place)(settings,0);
            Marshal.Release(settings);
            long token;
            var listener=new Listener{Do=Received};alive.Add(listener);
            Check(Slot<Listen>(view,34)(view,listener,out token));
            var watcher=new Listener{Do=delegate{Fail(new InvalidOperationException("רכיב WebView2 נסגר."));}};alive.Add(watcher);
            Check(Slot<Watch>(view,25)(view,watcher,out token));
            // Only the installed folder, and nothing from the network (see the policy in pane.html).
            With(view,view3,v=>Check(Slot<MapFolder>(v,71)(v,Host,folder,0)));
            Fit();
            Check(Slot<PutText>(view,5)(view,"https://"+Host+"/index.html"));
        }catch(Exception e){Fail(e);}
    }
    void Received(IntPtr args){
        if(closed)return;
        IntPtr text;Check(Slot<GetObject>(args,4)(args,out text));
        string value=Marshal.PtrToStringUni(text);Marshal.FreeCoTaskMem(text);
        // Out of the call of the runtime, so the pane may open a window or close this one.
        if(IsHandleCreated)BeginInvoke((MethodInvoker)delegate{if(!closed&&Message!=null)Message(value);});
    }
    internal void Send(string json){if(Ready)Check(Slot<PutText>(view,32)(view,json));}
    // A command of the developer protocol. The answer is JSON, or null after a failure.
    internal void Command(string method,string args,Action<string> after){
        Answer done=null;
        done=new Answer{Do=delegate(string answer){
            alive.Remove(done);
            if(IsHandleCreated)BeginInvoke((MethodInvoker)delegate{if(!closed)after(answer);});
        }};
        alive.Add(done);
        Check(Slot<Ask>(view,36)(view,method,args,done));
    }
    // The print window of Windows. The one of the browser does not fit into a narrow pane.
    internal void Print(){With(view,view16,v=>Check(Slot<PutNumber>(v,114)(v,1)));}
    void Fit(){
        if(controller==IntPtr.Zero)return;
        Slot<PutBox>(controller,6)(controller,new Box{Right=Math.Max(1,ClientSize.Width),Bottom=Math.Max(1,ClientSize.Height)});
        Slot<PutNumber>(controller,4)(controller,Visible?1:0);
    }
    protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);Fit();}
    protected override void OnVisibleChanged(EventArgs e){base.OnVisibleChanged(e);if(!closed)Fit();}
    void Shut(){
        if(closed)return;
        closed=true;
        if(controller!=IntPtr.Zero)Slot<Plain>(controller,24)(controller);
        if(view!=IntPtr.Zero)Marshal.Release(view);
        if(controller!=IntPtr.Zero)Marshal.Release(controller);
        view=controller=IntPtr.Zero;
    }
    protected override void OnHandleDestroyed(EventArgs e){Shut();base.OnHandleDestroyed(e);}
    protected override void Dispose(bool disposing){if(disposing)Shut();base.Dispose(disposing);}
}
}
