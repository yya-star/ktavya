using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Drawing;
using System.Threading.Tasks;
using System.Threading;
using Timer=System.Windows.Forms.Timer;

[assembly: ComVisible(false)]
[assembly: System.Reflection.AssemblyVersion(Roshem.Word.AddinInfo.Version+".0")]
namespace Roshem.Word {
    [ComVisible(true), ComImport, Guid("B65AD801-ABAF-11D0-BB8B-00A0C90F2744"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface IDTExtensibility2
    {
        [DispId(1)] void OnConnection([In, MarshalAs(UnmanagedType.IDispatch)] object application, [In] int connectMode, [In, MarshalAs(UnmanagedType.IDispatch)] object addInInst, [In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(2)] void OnDisconnection([In] int removeMode, [In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(3)] void OnAddInsUpdate([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(4)] void OnStartupComplete([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(5)] void OnBeginShutdown([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
    }

    [ComVisible(true), ComImport, Guid("000C0396-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface IRibbonExtensibility
    {
        [DispId(1)] [return: MarshalAs(UnmanagedType.BStr)] string GetCustomUI([In, MarshalAs(UnmanagedType.BStr)] string ribbonId);
    }

    [ComVisible(true), ComImport, Guid("000C033E-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface ICustomTaskPaneConsumer
    {
        [DispId(1)] void CTPFactoryAvailable([In, MarshalAs(UnmanagedType.IDispatch)] object factory);
    }

[ComVisible(true), Guid("82DE836A-AB60-4C9C-9263-E0A6723BB240"), ProgId("Roshem.LayoutAddin"), ClassInterface(ClassInterfaceType.AutoDispatch)]
public class Connect : IDTExtensibility2,IRibbonExtensibility,ICustomTaskPaneConsumer {
    [StructLayout(LayoutKind.Sequential)] struct WindowRect { public int Left,Top,Right,Bottom; }
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out WindowRect rect);
    internal static dynamic App;
    dynamic factory;
    readonly Dictionary<int,dynamic> panes=new Dictionary<int,dynamic>();
    public void OnConnection(object app,int mode,object self,ref Array custom){ App=app; }
    public void OnDisconnection(int mode,ref Array custom){
        App=null;
        foreach(dynamic p in new List<dynamic>(panes.Values))try{p.Delete();}catch(COMException){}
        panes.Clear();factory=null;
    }
    public void OnAddInsUpdate(ref Array custom){}
    public void OnStartupComplete(ref Array custom){}
    public void OnBeginShutdown(ref Array custom){App=null;}
    public void CTPFactoryAvailable(object f){factory=f;}
    public string GetCustomUI(string ribbonId){
        return @"<customUI xmlns='http://schemas.microsoft.com/office/2006/01/customui'>
        <ribbon><tabs><tab id='RoshemTab' label='רושם'><group id='RoshemLayout' label='עימוד'>
        <button id='RoshemShow' label='חלונית עימוד' imageMso='FilePrintPreview' onAction='Toggle' />
        <button id='RoshemUpdate' label='רענון עכשיו' imageMso='RefreshAll' onAction='RefreshPage' screentip='קריאה מחדש לפי שיטת העדכון' supertip='במצב לאחר שמירה נקרא הקובץ השמור בלבד. הפעולה אינה שומרת את המסמך.'/>
        <button id='RoshemSaveRefresh' label='שמירה ורענון' imageMso='FileSave' onAction='SaveRefresh' screentip='שמירת המסמך ב־Word ורענון התצוגה'/>
        </group><group id='RoshemApp' label='רושם'>
        <button id='RoshemOpen' label='פתיחה ברושם' size='large' imageMso='FileOpen' onAction='OpenInRoshem' screentip='עריכה ברושם' supertip='שמירת עותק ktav לפי העימוד בחלונית, ופתיחתו לעריכה ברושם. מסמך Word לא משתנה.'/>
        <button id='RoshemFull' label='עימוד מלא ברושם' size='large' imageMso='ViewPrintLayoutView' onAction='FullLayout' screentip='עימוד מלא ברושם' supertip='פתיחת המסמך השמור ברושם, ישר בתצוגת העמודים: עימוד תורני, טורים וביאורים, הדפסה ו־PDF.'/>
        </group><group id='RoshemDesign' label='עיצוב'>
        <button id='RoshemSteps' label='הדרכה' size='large' imageMso='TipWizardHelp' onAction='StepGuide' screentip='עימוד צעד אחר צעד' supertip='חמש שאלות קצרות: העמוד, הכותרות, ההערות, ראש העמוד וסיום. התצוגה מתעדכנת אחרי כל בחירה.'/>
        <button id='RoshemPaper' label='עיצוב העמוד' size='large' imageMso='PageSetupDialog' onAction='PageLayout' screentip='כל העיצוב בחלון אחד' supertip='דף ופסקאות, כותרות, כותרת עליונה, הערות שוליים ומספור, עם תצוגה חיה של המסמך.'/>
        <dynamicMenu id='RoshemMenu_columns' tag='columns' label='טורים' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <dynamicMenu id='RoshemMenu_titles' tag='titles' label='סוגי כותרות' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <dynamicMenu id='RoshemMenu_head' tag='head' label='כותרת עליונה' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <dynamicMenu id='RoshemMenu_notes' tag='notes' label='הערות שוליים' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <dynamicMenu id='RoshemMenu_pages' tag='pages' label='מספר עמוד' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <dynamicMenu id='RoshemMenu_space' tag='space' label='מרווח בין פסקאות' getContent='MenuContent' invalidateContentOnDrop='true'/>
        <button id='RoshemStyles' label='עימוד לפי סגנון' imageMso='StylesPane' onAction='StyleLayout'/>
        </group>
        <group id='RoshemPublish' label='הפקה לפי העימוד'>
          <button id='RoshemPdf' label='ייצוא ל־PDF' imageMso='FileSaveAsPdfOrXps' onAction='ExportLayout'/>
          <button id='RoshemPrint' label='הדפסת רושם' imageMso='FilePrintQuick' onAction='PrintLayout'/>
        </group>
        <group id='RoshemFile' label='הגדרות במסמך'>
          <button id='RoshemStore' label='שמירת עימוד' imageMso='FileSave' onAction='SaveLayout'/>
          <button id='RoshemLoad' label='טעינת עימוד' imageMso='FileOpen' onAction='LoadLayout'/>
        </group><group id='RoshemGuideGroup' label='עזרה'><button id='RoshemGuide' label='הוראות שימוש' imageMso='Help' onAction='Guide'/></group></tab></tabs></ribbon></customUI>";
    }
    public void Toggle(object control){Open(false);}
    public void RefreshPage(object control){Open(true);}
    public void SaveRefresh(object control){Open(true,6);}
    public void StepGuide(object control){Open(true,15);}
    public void Guide(object control){Open(true,7);}
    public void ExportLayout(object control){Open(true,1);}
    public void OpenInRoshem(object control){Open(true,11);}
    public void FullLayout(object control){if(App!=null)RoshemApp.OpenWordDocument(App);}
    public void PrintLayout(object control){Open(true,2);}
    public void SaveLayout(object control){Open(true,3);}
    public void LoadLayout(object control){Open(true,4);}
    public void PageLayout(object control){Open(true,9);}
    public void StyleLayout(object control){Open(true,5);}
    public string MenuContent(object control){
        Pane pane=null;
        try{
            dynamic p;
            if(panes.TryGetValue((int)App.ActiveWindow.Hwnd,out p))pane=p.ContentControl as Pane;
        }catch(Exception){/* The list is shown without the marks of the chosen items. */}
        return Pane.RibbonMenu((string)((dynamic)control).Tag,pane);
    }
    public void QuickAction(object control){
        string[] item=((string)((dynamic)control).Tag).Split('|');
        Open(true,0,p=>p.QuickCommand(item[0],Int32.Parse(item[1])));
    }
    // A pane is as wide on an enlarged display as on a regular one.
    static int Comfortable(){
        using(var g=Graphics.FromHwnd(IntPtr.Zero))return (int)(420*g.DpiX/96);
    }
    void Open(bool refresh,int command=0,Action<Pane> act=null){
        try{
            dynamic win=App.ActiveWindow;
            int id=win.Hwnd;
            dynamic p;
            if(panes.TryGetValue(id,out p)){
                try{bool visible=p.Visible;if(visible && !refresh){p.Visible=false;return;}}
                catch(COMException){panes.Remove(id);p=null;}
            }
            if(p==null){
                p=factory.CreateCTP("Roshem.LayoutPane","רושם",win);
                p.DockPosition=0;panes[id]=p;
                WindowRect area;int start=Comfortable();
                if(GetClientRect(new IntPtr(id),out area))start=Math.Max(300,Math.Min(start,(int)((area.Right-area.Left)*.45)));
                p.Width=start;
            }
            bool reopening=!(bool)p.Visible;
            p.Visible=true;
            Pane ui=p.ContentControl as Pane;
            if(ui==null)throw new InvalidOperationException("לא ניתן לגשת לחלונית");
            if(!ui.Tracked){
                ui.Tracked=true;
                object original=p;
                ui.Disposed+=delegate{
                    dynamic stored;
                    if(panes.TryGetValue(id,out stored) && Object.ReferenceEquals(original,(object)stored))panes.Remove(id);
                };
            }
            ui.ChangeWidth=delegate{
                int width=(int)p.Width;
                WindowRect rect;
                int max=GetClientRect(new IntPtr(id),out rect)?(int)((rect.Right-rect.Left)*.47):(int)((double)win.Width*.49);
                int narrow=Math.Min(Comfortable(),(int)(max*.65));
                p.Width=width>(narrow+max)/2?Math.Max(180,narrow):Math.Max(220,max);
            };
            if(reopening || command==0&&act==null || !ui.Bound)ui.Bind(id,command!=6);
            if(command!=0)ui.Command(command);
            if(act!=null)act(ui);
            if(command==0&&act==null)ui.OfferGuide();
        }catch(Exception e){MessageBox.Show(e.Message,"רושם");}
    }
}
[ComVisible(true), Guid("887C25A1-413A-4856-9A72-B37627BDB438"), ProgId("Roshem.LayoutPane"), ClassInterface(ClassInterfaceType.AutoDispatch)]
public partial class Pane:UserControl {
    [StructLayout(LayoutKind.Sequential)] struct Input { public uint size,time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref Input data);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
    static readonly uint self=(uint)System.Diagnostics.Process.GetCurrentProcess().Id;
    static bool InFront(){
        uint process;GetWindowThreadProcessId(GetForegroundWindow(),out process);
        return process==self;
    }
    readonly Timer poll=new Timer{Interval=200};
    internal bool Tracked;
    int windowId,requested;
    uint observed;
    bool dirty=true,reading,settingPage,reapply;
    Book current;
    Page displayed;
    int displayedPage=-1,displayedMark=-1;
    bool displayedCenter;
    void Publish(Bitmap image,Page view,int page,bool centered,int mark){
        if(page!=displayedPage||!Object.ReferenceEquals(displayed,view))viewport.CancelLink();
        bool scroll=page!=displayedPage || mark!=displayedMark;
        if(page!=displayedPage||viewport.PageW!=view.LogicalWidth||viewport.PageH!=view.LogicalHeight){
            viewport.PageW=view.LogicalWidth;viewport.PageH=view.LogicalHeight;viewport.Fit(zoom.SelectedIndex,true);
        }
        if(image!=null)viewport.Replace(image);
        if(bottomPage==page&&mark<0)viewport.EndOfPage();
        bottomPage=-1;
        if(mark>=0 && scroll)viewport.Reveal(view.Items[mark]);
        displayed=view;displayedPage=page;displayedCenter=centered;displayedMark=mark;
    }
    Snapshot currentDoc,latest;
    // held = the caret stayed here while the pane was paged. Following resumes when it moves.
    WordPlace cursor,held;

    string readInfo="";
    CancellationTokenSource running;
    Work waiting;
    sealed class Work {
        internal Snapshot Doc,Base;
        internal StyleMap Rules;
        internal PageOptions Options;
        internal string Xml,Raw,Path;
        internal long Version,FileBytes;
        internal bool Partial;
        internal int Target;
        internal int Lo,Hi,Length,Threshold;
        internal int Cols,Page,Caret=-1;
        internal WordPlace Place;
        internal bool Indent,Center,Bold,Align,RunIn;
    }
    static Button ActionButton(string title){
        return new Button{Text=title,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,Padding=new Padding(6,1,6,1),UseVisualStyleBackColor=true};
    }
    void SetPolling(){poll.Enabled=Visible && windowId!=0 && mode.SelectedIndex!=3;}
    internal bool Bound{get{return windowId!=0;}}
    internal void Bind(int id,bool load=true){
        windowId=id;
        if(!profileChecked){profileChecked=true;RestoreProfile(false);}
        SetPolling();if(load)ReadWord(true);
    }
    int bottomPage=-1;
    void TurnWheel(int delta){
        if(working||running!=null||waiting!=null||!hasFinal||current==null)return;
        int n=displayedPage+delta;
        if(n<0||n>=current.Count)return;
        Go(n,delta<0);
    }
    bool ReadyToJump(){
        return !working&&hasFinal&&currentDoc!=null&&current!=null&&displayed!=null&&
            displayedPage>=0&&displayedPage<current.Count&&Object.ReferenceEquals(displayed,current.Pages[displayedPage]);
    }
    bool CanLink(float x,float y,bool hover){
        if(!ReadyToJump())return false;
        if(hover&&(!currentDoc.Linked||mode.SelectedIndex==0&&unsaved))return false;
        return current.SourceAt(displayedPage,x,y)>=0;
    }
    internal static bool MatchesSource(string snapshot,int length,int start,int end,string actual){
        if(snapshot==null||actual==null||snapshot.Length!=length||start<0||end>length||start>=end||actual.Length!=end-start)return false;
        return String.CompareOrdinal(snapshot,start,actual,0,actual.Length)==0;
    }
    void JumpToWord(float x,float y,bool whole){
        if(ReadyToJump())JumpToWord(current.SourceAt(displayedPage,x,y),whole);
    }
    void JumpToWord(int pos,bool whole){
        if(!ReadyToJump()||!Visible||Connect.App==null)return;
        object content=null,sample=null,target=null;
        try{
            if(pos<0)return;
            dynamic doc=BoundDocument();
            if(mode.SelectedIndex==0 && (!(bool)doc.Saved || !String.Equals((string)doc.FullName,loadedPath,StringComparison.OrdinalIgnoreCase))){
                status.Text="יש עריכות חדשות · שמרו ורעננו לפני המעבר";return;
            }
            if(!currentDoc.Linked){
                status.Text="מיפוי מוגבל · נסו רענון או עדכון חי";return;
            }
            if(mode.SelectedIndex==0){
                var file=new FileInfo(loadedPath);
                if(gate.Pending||!file.Exists||file.LastWriteTimeUtc.Ticks!=gate.Stamp||file.Length!=gate.Bytes||
                    (signal!=null&&signal.Revision!=gate.Revision)||(int)Connect.App.BackgroundSavingStatus>0){
                    status.Text="הקובץ השתנה · רעננו לפני המעבר";return;
                }
            }
            string text=currentDoc.Text;
            if(pos>=text.Length)return;
            int first=pos,last=pos;
            if(whole){
                first=pos==0?0:text.LastIndexOf('\r',pos-1)+1;
                last=text.IndexOf('\r',pos);
                if(last<0)last=text.Length;
            }
            int lo=Math.Max(0,first-48),hi=Math.Min(text.Length,last+49);
            bool precise=true;
            if(currentDoc.Exact){
                content=(object)doc.Content;
                int length=(int)((dynamic)content).End;
                if(length!=text.Length){
                    status.Text="תוכן המסמך השתנה · רעננו לפני המעבר";return;
                }
                sample=(object)doc.Range(lo,hi);
                if(!MatchesSource(text,length,lo,hi,(string)((dynamic)sample).Text)){
                    status.Text="הטקסט אינו תואם לתצוגה · רעננו לפני המעבר";return;
                }
            }
            dynamic win=Connect.App.ActiveWindow;
            if((int)win.Hwnd!=windowId||!Object.ReferenceEquals((object)win.Document,(object)doc))return;
            target=currentDoc.Exact?(object)doc.Range(first,last):WordMap.Target((object)doc,currentDoc,first,whole,out precise);
            if(target==null){status.Text="הטקסט אינו תואם לתצוגה · רעננו לפני המעבר";return;}
            win.Activate();
            ((dynamic)target).Select();
            try{win.ScrollIntoView((dynamic)target,true);}catch(COMException){}
            try{win.SetFocus();}catch(Exception){}
            cursor=new WordPlace{Position=(int)((dynamic)target).Start,Doc=currentDoc,At=first};held=null;
            status.Text=whole||!precise?"הפסקה נבחרה ב־Word":"הסמן הועבר ל־Word";
            if(follow.Checked)Queue(currentDoc);
        }catch(Exception ex){
            status.Text="לא ניתן לעבור לקטע · "+ex.GetBaseException().Message;
        }finally{Release(target);Release(sample);Release(content);}
    }
    void Go(int n,bool fromBelow=false){
        if(EngineOn){GoEngine(n,fromBelow);return;}
        if(working||current==null||n<0||n>=current.Count||(!hasFinal&&running==null))return;
        viewport.CancelLink();bottomPage=fromBelow?n:-1;
        if(Habits.ResumeFollow)held=cursor;else{follow.Checked=false;UpdateChrome();}
        requested=Math.Max(0,Math.Min(current.Count-1,n));
        Queue(latest??currentDoc);
    }
    // No document text is requested while monitoring the last saved copy.
    string loadedPath;
    bool unsaved,loadingFile;
    long verifyAfter,nextProbe;
    string StateText(){return unsaved?"יש עריכות חדשות":readInfo;}
    static void Release(object obj){if(obj!=null && Marshal.IsComObject(obj))Marshal.ReleaseComObject(obj);}
    void ResetRead(){
        hasFinal=false;pendingCommand=verified=0;reapply=false;
        if(running!=null)running.Cancel();waiting=null;latest=null;
        StopWatch();gate=new SaveGate();verifyAfter=nextProbe=0;loadedPath=null;unsaved=false;
        ResetEngine();current=null;currentDoc=null;displayed=null;displayedMark=displayedPage=-1;
        bottomPage=-1;viewport.CancelLink();viewport.Replace(null);details="";requested=0;settingPage=true;number.Value=1;number.Maximum=1;settingPage=false;
        count.Text="מתוך —";prev.Enabled=next.Enabled=false;cursor=held=null;
    }
    void ReadWord(bool force,bool immediate=false){
        if(working||reading||windowId==0||Connect.App==null||(!force&&!immediate&&(!Visible||mode.SelectedIndex==3)))return;
        reading=true;
        try{
            long now=DateTime.UtcNow.Ticks;
            bool saved=mode.SelectedIndex==0;
            if(saved&&!force&&!immediate&&now<nextProbe)return;
            Input input=new Input{size=8};
            bool verify=verifyAfter!=0&&now>=verifyAfter;
            if(!saved&&GetLastInputInfo(ref input)){
                // Input in another program says nothing about the document.
                if(input.time!=observed&&(!Habits.OnlyInFront||InFront())){observed=input.time;dirty=true;}
                uint delay=mode.SelectedIndex==1?650u:1800u;
                if(!force&&!immediate&&((!dirty&&!verify)||unchecked((uint)Environment.TickCount-observed)<delay))return;
            }
            dynamic win=Connect.App.ActiveWindow;
            if((int)win.Hwnd!=windowId)return;
            dynamic doc=win.Document;
            if(saved){ReadSaved((object)doc,(object)win,force,immediate,now);return;}
            var point=WordMap.Caret((object)win,latest==null||!latest.Exact);
            dynamic content=doc.Content;
            try{
                int length=(int)content.End;
                var data=new Work{Base=latest};
                int lo=0,hi=0;
                if(!force&&!verify &&latest!=null&&!latest.FullOnly&&latest.Window(point==null?-1:point.Position,length,out lo,out hi)){
                    int end=hi+length-latest.Text.Length;
                    dynamic range=doc.Range(lo,end);
                    try{
                        string part=(string)range.Text??"";
                        if(part.Length==end-lo&&latest.Anchored(lo,hi,part)){
                            data.Partial=true;data.Lo=lo;data.Hi=hi;data.Raw=part;data.Xml=(string)range.WordOpenXML;
                            data.Length=end-lo;verifyAfter=DateTime.UtcNow.AddSeconds(6).Ticks;
                        }
                    }finally{Release((object)range);}
                }
                if(!data.Partial){
                    data.Raw=(string)content.Text??"";
                    data.Length=length;data.Xml=(string)doc.WordOpenXML;verifyAfter=0;
                }
                dirty=false;cursor=point;Submit(data);
            }finally{Release((object)content);}
        }catch(Exception ex){
            hasFinal=false;pendingCommand=0;dirty=false;verifyAfter=0;
            if(mode.SelectedIndex==0)gate.Failed(Millis());
            status.Text="שגיאת קריאה · "+ex.Message;
        }
        finally{reading=false;}
    }
    void Queue(Snapshot doc){
        if(restoring||working)return;
        // Never cancel an in-flight document read to reflow an older snapshot.
        if(waiting!=null || (running!=null && loadingFile)){reapply=true;return;}
        if(doc==null)return;
        Submit(new Work{Doc=doc});
    }
    void Submit(Work job){
        hasFinal=false;
        job.Target=viewport.SharpWidth;job.Options=options;job.Rules=rules;job.Page=requested;job.Place=follow.Checked&&!(held!=null&&WordPlace.Same(held,cursor))?cursor:null;job.Indent=indent.Checked;
        job.RunIn=continuous;job.Center=center.Checked;job.Bold=bold.Checked;job.Threshold=threshold.SelectedIndex+1;
        job.Align=align.Checked;job.Cols=DesignWindow.ColumnValues[columns.SelectedIndex];
        waiting=job;
        if(running!=null){running.Cancel();return;}
        Start();
    }
    void Start(){
        if(waiting==null||IsDisposed||Disposing)return;
        Work job=waiting;waiting=null;loadingFile=job.Doc==null;
        var source=new CancellationTokenSource();running=source;
        CancellationToken token=source.Token;
        Book old=current;
        Snapshot oldDoc=currentDoc;
        Page prior=displayed;int priorMark=displayedMark;
        int priorPage=displayedPage;
        bool priorCenter=displayedCenter;
        bool sharpen=viewport.Sheet!=null && viewport.Sheet.Width!=job.Target;
        status.Text="מחשב עימוד…";
        // Only immutable text, metrics and a private bitmap go to the worker.
        Task.Run(delegate{
            Bitmap image=null;Book book=null;int page=0;Exception problem=null;
            Page lines=null;int mark=-1;
            bool sent=false;
            long firstMs=0;
            bool same=false;
            string info=null;string[] absent=null;
            var clock=System.Diagnostics.Stopwatch.StartNew();
            try{
                if(job.Doc==null){
                    if(job.Path!=null){
                        job.Doc=new WordMarkup().FromFile(job.Path,job.Length,token);
                        var checkFile=new FileInfo(job.Path);
                        if(!checkFile.Exists||checkFile.LastWriteTimeUtc.Ticks!=job.Version||checkFile.Length!=job.FileBytes)throw new IOException("הקובץ השתנה בזמן הקריאה");
                    }else{
                        var parsed=new WordMarkup().Read(job.Xml,job.Raw,job.Length==job.Raw.Length,token);
                        if(job.Partial&&parsed.FullOnly)throw new NeedFull();
                        job.Doc=job.Partial?job.Base.Splice(job.Lo,job.Hi,parsed):parsed;
                    }
                    if(job.Doc.Equivalent(oldDoc))job.Doc=oldDoc;
                    info=job.Path!=null?"רוענן "+DateTime.Now.ToString("HH:mm:ss"):job.Partial?"קריאה חלקית":"קריאה מלאה";
                }
                job.Caret=job.Doc.Find(job.Place);
                same=old!=null && old.Options.Same(job.Options.For(job.Doc)) && old.Rules==job.Rules && old.RunIn==job.RunIn && old.Center==job.Center && old.Compatible(job.Cols,job.Indent,job.Bold,job.Threshold) && old.Align==job.Align && oldDoc==job.Doc;
                Action<Book> prepare=delegate(Book prefix){
                    token.ThrowIfCancellationRequested();
                    page=job.Caret>=0?prefix.Locate(job.Caret):Math.Min(job.Page,prefix.Count-1);
                    lines=prefix.Pages[page];mark=job.Caret<0?-1:lines.IndexAt(job.Caret);
                    if((!same&&(prefix.Stories.Active||(old!=null&&old.Stories.Active))) || sharpen || priorPage!=page || priorCenter!=job.Center || mark!=priorMark || !lines.Matches(prior))
                        image=prefix.Render(page,job.Center,mark,token,job.Target,Math.Max(1,job.Target*prefix.H/prefix.W));
                    firstMs=clock.ElapsedMilliseconds;
                };
                book=same?old:Book.Build(job.Doc,job.Cols,job.Indent,job.Bold,job.Threshold,job.Align,old,token,job.Page,job.Caret,delegate(Book prefix){
                    prepare(prefix);
                    // Post an immutable snapshot. Never publish the mutable partial book.
                    Bitmap early=image;
                    BeginInvoke((MethodInvoker)delegate{
                        if(token.IsCancellationRequested||IsDisposed){if(early!=null)early.Dispose();return;}
                        Publish(early,lines,page,job.Center,mark);
                        if(EngineOn)return;
                        count.Text="מחשב…";
                        status.Text="עמוד "+(page+1)+" מוכן · מחשב את יתר המסמך…";
                    });
                    image=null;sent=true;
                },job.Rules,job.Center,job.RunIn,job.Options);
                if(!sent)prepare(book);
                absent=Fonts.Missing(job.Doc);
            }catch(OperationCanceledException){}catch(Exception ex){problem=ex;}
            clock.Stop();
            try{
                BeginInvoke((MethodInvoker)delegate{
                    try{
                        if(!token.IsCancellationRequested && !IsDisposed){
                            if(problem!=null){
                                count.Text="מתוך —";prev.Enabled=next.Enabled=false;
                                details=problem.Message;
                                if(job.Partial){dirty=true;verifyAfter=1;status.Text="בודק את המסמך המלא…";}
                                else{
                                    if(job.Path!=null)gate.Failed(Millis());
                                    status.Text="לא ניתן לעדכן · "+problem.Message;
                                }
                            }
                            else if(book!=null){
                                current=book;currentDoc=latest=job.Doc;requested=page;hasFinal=true;
                                if(job.Path!=null)gate.Success();
                                ShowFonts(Fonts.Notice(absent));
                                if(info!=null)readInfo=info+(job.Doc.Linked?"":" · מיפוי מוגבל");
                                if(!sent){Publish(image,lines,page,job.Center,mark);image=null;}
                                if(!EngineOn){
                                    settingPage=true;number.Maximum=book.Count;number.Value=page+1;settingPage=false;
                                    SetTotal(book.Count);prev.Enabled=page>0;next.Enabled=page+1<book.Count;
                                }
                                details="הערות "+book.Notes+(job.Doc.Missing>0?" · חסרות "+job.Doc.Missing:"")+Environment.NewLine+"נמדדו "+(same?0:book.Measured)+" מתוך "+book.Blocks.Length+" פסקאות · "+(same?book.Count:book.Reused)+" עמודים נשמרו מהחישוב הקודם · עמוד "+firstMs+" מ״ש · הכל "+clock.ElapsedMilliseconds+" מ״ש";
                                if(absent.Length>0)details+=Environment.NewLine+Fonts.Notice(absent);
                                if(book.Report.Length>0)details+=Environment.NewLine+book.Report;
                                if(book.Segments>0)details+=Environment.NewLine+"קטעי טורים "+book.Segments+
                                    " · רווחי פסקאות "+book.Adjusted+" · שינויי צפיפות "+book.Tracked+
                                    " · נותר הפרש ב־"+book.Unresolved+" קטעים";
                                if(book.NoteBands>0)details+=Environment.NewLine+"יישור טורי הערות · "+book.NoteBands+
                                    " קטעים · הותאמו "+book.NoteAdjusted+" · נותר הפרש ב־"+book.NoteGaps+" קטעים"+
                                    (book.NoteGaps>0?"\nלבדיקה בחרו בתפריט ••• את מעבר לפער הבא בהערות.":"");
                                status.Text=unsaved?StateText():job.Doc.Missing>0?"חסרות "+job.Doc.Missing+" הערות":
                                    book.Report.Length>0?"פרטי בדיקה · לחצו כאן":book.Unresolved+book.NoteGaps>0?"פער ב־"+(book.Unresolved+book.NoteGaps)+" קטעים":StateText();
                                if(EngineOn){
                                    if(!Object.ReferenceEquals(relayed,current))status.Text="המנוע של רושם מעמד…";
                                    Relay(job.Caret);
                                }
                            }
                        }
                    }finally{
                        if(image!=null)image.Dispose();
                        source.Dispose();running=null;Start();
                        if(!IsDisposed && running==null && reapply){
                            reapply=false;
                            if(hasFinal)Queue(latest);
                        }
                        if(!IsDisposed && running==null && pendingCommand!=0 && !(gate.Pending && mode.SelectedIndex==0 && hasFinal)){
                            int cmd=pendingCommand;pendingCommand=0;
                            if(hasFinal)BeginInvoke((MethodInvoker)delegate{if(!IsDisposed && Visible)Command(cmd);});
                            else{verified=0;if(Visible)Notice("העימוד לא הושלם. בדקו את חיווי הקריאה ורעננו לפני המשך הפעולה.",true);}
                        }
                    }
                });
            }catch(InvalidOperationException){if(image!=null)image.Dispose();source.Dispose();}
        });
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            if(pdfCancel!=null)try{pdfCancel.Cancel();}catch(ObjectDisposedException){}
            poll.Dispose();resized.Dispose();StopWatch();waiting=null;
            if(running!=null)try{running.Cancel();}catch(ObjectDisposedException){}
            ChangeWidth=null;if(popup!=null)popup.Dispose();DisposeArt();tips.Dispose();
            displayed=null;current=null;currentDoc=latest=null;
        }
        base.Dispose(disposing);
    }
}
}
