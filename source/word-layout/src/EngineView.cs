using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Roshem.Word {
// The pages of Roshem's own layout engine (engine\pane.js). It gets the document as it is exported to Roshem, after
// the add-in has read it, and reports pages and clicks. Nothing is written to the disk.
internal sealed class EngineView:Panel {
    internal static string Folder{get{return Path.Combine(Path.GetDirectoryName(typeof(EngineView).Assembly.Location),"engine");}}
    // Why the engine cannot run on this computer, or null.
    internal static string Missing(string folder=null){
        if(!File.Exists(Path.Combine(folder??Folder,"index.html")))return "קובצי המנוע של רושם אינם מותקנים. התקינו מחדש את התוסף.";
        if(WebHost.Runtime()==null)return "נדרש הרכיב WebView2 של Windows. הוא מותקן יחד עם רושם ועם דפדפן Edge.";
        return null;
    }
    readonly WebHost host;
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=Int32.MaxValue};
    readonly List<string> early=new List<string>();
    bool ready,closed;
    int turn;
    Action printable;
    CancellationTokenSource encoding;
    internal int Pages,Page;
    internal long Millis;
    internal Action Changed,Fit;
    internal Action<string> Failed;
    internal Action<int,bool> Jump,Turn;
    internal Action<int> ZoomStep;
    internal Action<bool> Edge;
    internal EngineView(string folder=null){
        host=new WebHost(folder??Folder,Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Ktavya","word-engine")){Dock=DockStyle.Fill};
        host.Message=Received;host.Failed=text=>{if(Failed!=null)Failed(text);};
        Controls.Add(host);
        HandleCreated+=delegate{host.Open();};
    }
    void Send(string text){if(ready)host.Send(text);else early.Add(text);}
    // caret = a place in the text of Word, or -1 to stay on the same page.
    internal void Show(Snapshot doc,Book book,int caret){
        int mine=++turn;
        if(encoding!=null)encoding.Cancel();
        var source=encoding=new CancellationTokenSource();
        Task.Run(delegate{
            string text=null,problem=null;
            try{
                var file=new KtavExport(doc,book,source.Token);
                string ktav=file.Encode("");
                text="{\"type\":\"doc\",\"turn\":"+mine+",\"caret\":"+caret+",\"source\":"+json.Serialize(file.Source)+",\"book\":"+ktav+",\"page\":";
            }catch(OperationCanceledException){return;}
            catch(Exception e){problem=e.GetBaseException().Message;}
            try{
                BeginInvoke((MethodInvoker)delegate{
                    if(closed||mine!=turn)return;
                    if(problem!=null){if(Failed!=null)Failed(problem);return;}
                    // Only the newest document waits for the page to open.
                    early.RemoveAll(t=>t.StartsWith("{\"type\":\"doc\""));
                    Send(text+Page+"}");
                });
            }catch(InvalidOperationException){/* The pane was closed. */}
        });
    }
    internal void Caret(int at){Send("{\"type\":\"caret\",\"at\":"+at+"}");}
    internal void Go(int page,bool bottom){
        Page=page;Send("{\"type\":\"show\",\"page\":"+page+",\"bottom\":"+(bottom?"true":"false")+"}");
    }
    internal void Zoom(int mode){Send("{\"type\":\"zoom\",\"zoom\":"+mode+"}");}
    internal void Options(bool wheel,bool click){Send("{\"type\":\"options\",\"wheel\":"+(wheel?"true":"false")+",\"click\":"+(click?"true":"false")+"}");}
    // Draws the pages that were not drawn yet, and then prints or writes them.
    internal void Print(){printable=host.Print;Send("{\"type\":\"print\"}");}
    internal void Pdf(Action<byte[]> after){
        printable=delegate{
            host.Command("Page.printToPDF","{\"preferCSSPageSize\":true,\"printBackground\":true,\"marginTop\":0,\"marginBottom\":0,\"marginLeft\":0,\"marginRight\":0}",answer=>{
                byte[] file=null;
                try{
                    var map=answer==null?null:json.DeserializeObject(answer) as Dictionary<string,object>;
                    if(map!=null)file=Convert.FromBase64String((string)map["data"]);
                }catch(Exception){file=null;}
                Send("{\"type\":\"printed\"}");after(file);
            });
        };
        Send("{\"type\":\"print\"}");
    }
    void Received(string text){
        if(closed)return;
        var m=(Dictionary<string,object>)json.DeserializeObject(text);
        Func<string,int> number=k=>Convert.ToInt32(m[k]);
        switch((string)m["type"]){
            case "ready":
                ready=true;
                foreach(string waiting in early)host.Send(waiting);
                early.Clear();break;
            case "done":
                if(number("turn")!=turn)return;
                Pages=number("pages");Page=number("page");Millis=number("ms");Changed();break;
            case "at":Page=number("page");Changed();break;
            case "error":if(number("turn")==turn&&Failed!=null)Failed((string)m["text"]);break;
            case "jump":if(Jump!=null)Jump(number("at"),(bool)m["whole"]);break;
            case "turn":if(Turn!=null)Turn(number("by"),(bool)m["bottom"]);break;
            case "zoomStep":if(ZoomStep!=null)ZoomStep(number("by"));break;
            case "edge":if(Edge!=null)Edge((bool)m["end"]);break;
            case "fit":if(Fit!=null)Fit();break;
            case "printable":var act=printable;printable=null;if(act!=null)act();break;
        }
    }
    protected override void Dispose(bool disposing){
        closed=true;if(disposing&&encoding!=null)encoding.Cancel();
        base.Dispose(disposing);
    }
}
public partial class Pane {
    const string EngineKey="Engine";
    // Off unless the person chose it. A failure turns it off for this pane only.
    bool engineOn=UserSettings.Read(EngineKey)=="roshem";
    EngineView engine;
    int enginePage;
    Book relayed;
    bool EngineOn{get{return engineOn;}}
    int PageTotal{get{return EngineOn?(engine==null?0:engine.Pages):current==null?0:current.Count;}}
    int PageNow{get{return EngineOn?enginePage:displayedPage;}}
    void EngineMenu(ToolStripItemCollection list){
        Item(list,"המנוע של התוסף",delegate{ChooseEngine(false);},Glyph.Paper,!EngineOn)
            .ToolTipText="המנוע הרגיל. מהיר, ופועל בלי רכיבים נוספים.";
        Item(list,"המנוע של רושם (ניסיון)",delegate{ChooseEngine(true);},Glyph.Paper,EngineOn)
            .ToolTipText="אותו עימוד שמתקבל אחרי פתיחה ברושם. גם PDF והדפסה יוצאים ממנו. עיטורי הכותרות והמפריד דומים אך לא זהים.";
    }
    void ChooseEngine(bool roshem){
        if(working||roshem==EngineOn)return;
        if(roshem){
            string why=EngineView.Missing();
            if(why!=null){Notice(why);return;}
        }
        if(!UserSettings.Write(EngineKey,roshem?"roshem":null))Notice("הבחירה פעילה בחלונית זו בלבד. לא ניתן לשמור אותה בפרופיל המשתמש.");
        if(roshem){engineOn=true;enginePage=Math.Max(0,displayedPage);}else CloseEngine();
        UpdateChrome();
        if(latest!=null)Queue(latest);else ReadWord(true);
    }
    void CloseEngine(){
        engineOn=false;relayed=null;viewport.Visible=true;viewport.BringToFront();
        if(engine!=null){var old=engine;engine=null;Controls.Remove(old);old.Dispose();}
    }
    void ResetEngine(){relayed=null;enginePage=0;if(engine!=null){engine.Page=engine.Pages=0;viewport.Visible=true;viewport.BringToFront();}}
    void Relay(int caret){
        if(engine==null){
            string why=EngineView.Missing();
            if(why!=null){EngineFailed(why);return;}
            engine=new EngineView{Dock=DockStyle.Fill,Page=enginePage};
            engine.Changed=EngineChanged;engine.Failed=EngineFailed;
            engine.Jump=(at,whole)=>JumpToWord(at,whole);
            engine.Turn=(by,bottom)=>{if(!working)Go(enginePage+by,bottom);};
            engine.Edge=end=>Go(end?PageTotal-1:0);
            engine.ZoomStep=by=>SetZoom(zoom.SelectedIndex+by);
            engine.Fit=()=>SetZoom(zoom.SelectedIndex==0?1:0);
            engine.Zoom(zoom.SelectedIndex);engine.Options(viewport.WheelPages,viewport.ClickToWord);
            // Behind the pages of the add-in until its own are ready. A hidden page is not laid out by the browser.
            Controls.Add(engine);Controls.SetChildIndex(engine,Controls.GetChildIndex(viewport)+1);
        }
        if(Object.ReferenceEquals(relayed,current)){if(caret>=0)engine.Caret(caret);else EngineChanged();return;}
        relayed=current;
        engine.Show(currentDoc,current,caret);
    }
    void EngineChanged(){
        if(engine==null||engine.Pages==0||!hasFinal)return;
        if(viewport.Visible){engine.BringToFront();viewport.Visible=false;}
        enginePage=engine.Page;
        settingPage=true;number.Maximum=engine.Pages;number.Value=enginePage+1;settingPage=false;
        SetTotal(engine.Pages);prev.Enabled=enginePage>0;next.Enabled=enginePage+1<engine.Pages;
        status.Text=StateText();
    }
    void EngineFailed(string text){
        CloseEngine();UpdateChrome();
        Notice("המנוע של רושם לא פעל, והתצוגה חזרה למנוע של התוסף.\n"+text,true);
        if(!IsDisposed)Queue(latest);
    }
    void GoEngine(int n,bool bottom){
        if(working||engine==null||n<0||n>=engine.Pages)return;
        if(Habits.ResumeFollow)held=cursor;else{follow.Checked=false;UpdateChrome();}
        engine.Go(n,bottom);EngineChanged();
    }
    string EngineText(){
        return "מנוע העימוד של רושם · "+(engine==null?"טרם הופעל":engine.Pages+" עמודים · "+engine.Millis+" מ״ש")+
            "\nפרטי היישור שלהלן הם של המנוע של התוסף.";
    }
    void OutputEngine(string name,bool print){
        if(engine==null||engine.Pages==0||!Object.ReferenceEquals(relayed,current)){Notice("העימוד של רושם עוד לא הושלם. נסו שוב בעוד רגע.");return;}
        if(print){engine.Print();return;}
        string path;
        using(var dialog=new SaveFileDialog{Title="ייצוא ל־PDF",Filter="PDF (*.pdf)|*.pdf",AddExtension=true,DefaultExt="pdf",
            OverwritePrompt=true,RestoreDirectory=true,FileName=Path.GetFileNameWithoutExtension(name)+" - רושם.pdf"}){
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
            path=dialog.FileName;
        }
        status.Text="מכין את העמודים…";
        engine.Pdf(file=>{
            status.Text=StateText();
            if(file==null){Notice("הייצוא נכשל.",true);return;}
            try{File.WriteAllBytes(path,file);}
            catch(Exception e){Notice("הייצוא נכשל.\n"+e.GetBaseException().Message,true);return;}
            if(!OpensPdf()||!OpenFile(path))Notice("הקובץ נשמר\n"+path);
        });
    }
}
}
