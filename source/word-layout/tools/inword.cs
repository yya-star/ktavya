using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// The pane against a Word of its own, hidden, with a copy of the document: the switch between the two engines,
// page turns, the caret and a click that selects in Word. Usage: inword.exe <RoshemWord.dll> <docx>
class InWord {
    const BindingFlags All=BindingFlags.Instance|BindingFlags.Static|BindingFlags.NonPublic|BindingFlags.Public;
    static object Get(object o,string n){var f=o.GetType().GetField(n,All);return f!=null?f.GetValue(o):o.GetType().GetProperty(n,All).GetValue(o,null);}
    static object Call(object o,string n,params object[] a){
        var m=o.GetType().GetMethods(All).First(x=>x.Name==n&&x.GetParameters().Length>=a.Length&&x.GetParameters().Skip(a.Length).All(p=>p.IsOptional)&&
            x.GetParameters().Zip(a,(p,v)=>v==null||p.ParameterType.IsInstanceOfType(v)).All(t=>t));
        return m.Invoke(o,m.GetParameters().Select((p,i)=>i<a.Length?a[i]:p.DefaultValue).ToArray());
    }
    static bool Until(Func<bool> ok,int ms=25000){
        var w=Stopwatch.StartNew();
        while(!ok()){if(w.ElapsedMilliseconds>ms)return false;Application.DoEvents();Thread.Sleep(10);}
        return true;
    }
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
    static int failed;
    static void Require(bool ok,string what){Console.WriteLine((ok?"ok    ":"FAIL  ")+what);if(!ok)failed++;}
    [STAThread]
    static int Main(string[] args){
        Console.OutputEncoding=System.Text.Encoding.UTF8;
        var dll=Assembly.LoadFrom(args[0]);
        string copy=Path.Combine(Path.GetTempPath(),"roshem-check-"+Guid.NewGuid().ToString("N")+".docx");
        File.Copy(args[1],copy);
        // Another Word may be open with somebody's work. Only one that started here is used and closed.
        var before=Process.GetProcessesByName("WINWORD").Select(p=>p.Id).ToArray();
        bool own=false;
        dynamic word=Activator.CreateInstance(Type.GetTypeFromProgID("Word.Application"));
        Form form=null;
        try{
            if((int)word.Documents.Count!=0)throw new InvalidOperationException("Word is in use");
            // The window of an empty document tells the process before anything is opened.
            dynamic blank=word.Documents.Add();
            uint process;GetWindowThreadProcessId(new IntPtr((int)word.ActiveWindow.Hwnd),out process);
            if(before.Contains((int)process))throw new InvalidOperationException("Not a new Word");
            own=true;Console.WriteLine("      Word "+process+" "+DateTime.Now.ToString("HH:mm:ss"));
            blank.Close(0);
            word.Visible=false;word.DisplayAlerts=0;word.AutomationSecurity=3;
            dynamic doc=word.Documents.Open(copy,false,false,false);
            dll.GetType("Roshem.Word.Connect",true).GetField("App",All).SetValue(null,(object)word);
            var pane=(Control)Activator.CreateInstance(dll.GetType("Roshem.Word.Pane",true));
            // The message boxes of a failure would wait for a person.
            pane.GetType().GetField("engineOn",All).SetValue(pane,false);
            form=new Form{StartPosition=FormStartPosition.Manual,Location=new Point(-4000,0),ClientSize=new Size(520,760),ShowInTaskbar=false};
            pane.Dock=DockStyle.Fill;form.Controls.Add(pane);form.Show();
            Call(pane,"Bind",(int)word.ActiveWindow.Hwnd,true);
            Require(Until(()=>(bool)Get(pane,"hasFinal")),"read from Word · "+((Control)Get(pane,"status")).Text);
            int pages=(int)Get(pane,"PageTotal");
            Require(pages>0&&Get(pane,"engine")==null&&((Control)Get(pane,"viewport")).Visible,"the engine of the add-in is the default, pages "+pages);
            // As the menu does, without writing the choice for the person.
            pane.GetType().GetField("engineOn",All).SetValue(pane,true);
            Call(pane,"Queue",Get(pane,"latest"));
            Require(Until(()=>{var e=Get(pane,"engine");return e!=null&&(int)Get(e,"Pages")>0&&!((Control)Get(pane,"viewport")).Visible;}),"switched to Roshem, pages "+Get(pane,"PageTotal")+" · "+((Control)Get(pane,"status")).Text+" · "+Get(pane,"engine"));
            Require(!((Control)Get(pane,"viewport")).Visible,"one view at a time");
            object engine=Get(pane,"engine");
            word.Selection.SetRange(0,0);
            Call(pane,"Go",2,false);
            Require((int)Get(pane,"PageNow")==2&&((NumericUpDown)Get(pane,"number")).Value==3,"page turn");
            int middle=(int)doc.Content.End/2;
            word.Selection.SetRange(middle,middle);
            Call(pane,"ReadWord",false,true);
            Require(Until(()=>(int)Get(pane,"enginePage")!=2,8000),"follows the caret to page "+((int)Get(pane,"enginePage")+1));
            ((Action<int,bool>)Get(engine,"Jump"))(100,false);
            Require((int)word.Selection.Start==100,"a click selects in Word");
            // Typing.
            object relayed=Get(pane,"relayed");
            doc.Range(5,5).InsertAfter("מילה חדשה ");
            Call(pane,"ReadWord",true,false);
            Require(Until(()=>(bool)Get(pane,"hasFinal")&&!ReferenceEquals(relayed,Get(pane,"relayed"))),"typed text is laid out again");
            Until(()=>!((Control)Get(pane,"status")).Text.Contains("מעמד"));
            Require(((string)Call(pane,"EngineText")).Contains(Get(pane,"PageTotal")+" עמודים"),"details");
            Call(pane,"CloseEngine");Call(pane,"Queue",Get(pane,"latest"));
            Require(Until(()=>(bool)Get(pane,"hasFinal"))&&((Control)Get(pane,"viewport")).Visible&&(int)Get(pane,"PageTotal")==(int)Get(Get(pane,"current"),"Count"),"back to the engine of the add-in");
            form.Close();form.Dispose();form=null;Application.DoEvents();
        }catch(Exception e){Console.WriteLine("FAIL  "+e.GetBaseException());failed++;}
        finally{
            if(form!=null)form.Dispose();
            if(own)try{((object)word).GetType().InvokeMember("Quit",BindingFlags.InvokeMethod,null,(object)word,new object[]{0});}catch(Exception){}
            Marshal.FinalReleaseComObject((object)word);
            try{File.Delete(copy);}catch(IOException){}
        }
        Console.WriteLine(failed==0?"PASS":"FAIL");
        return failed==0?0:1;
    }
}
