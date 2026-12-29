using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using System.Xml.Linq;

namespace Roshem.Word {
// What the guide needs from the pane, so that it can also run without Word.
internal sealed class GuideHost {
    internal Func<LayoutProfile> Read;
    // Returns the reason when the change cannot be used, and then nothing changed.
    internal Func<Action<LayoutProfile>,string> Edit;
    internal Action<LayoutProfile> Restore;
    internal Func<string> BookTitle;
    internal Func<bool> HasNotes;
    internal Action<int> Command,Entered;
    internal Func<bool> KeepChanges;
    internal Action Close;
}
// One question at a time above the live page. Every choice is a setting of the design window.
internal sealed class GuidePanel : Panel {
    internal static readonly string[] Titles={"העמוד","הכותרות","ההערות","ראש העמוד","סיום"};
    static readonly string[] Questions={"באיזה גודל יודפס הספר, ובכמה טורים?","איך ייראו הכותרות?","איך יסודרו הערות השוליים?",
        "מה יופיע בראש העמוד, והיכן מספר העמוד?","העימוד מוכן. מה לעשות בו?"};
    const string Best="  (מומלץ)";
    internal static readonly int[] Widths={210,148,170,160},Heights={297,210,240,230};
    readonly GuideHost host;
    readonly TableLayoutPanel body=new TableLayoutPanel{ColumnCount=1,Dock=DockStyle.Top,AutoSize=true,Padding=new Padding(10,6,10,6)};
    readonly Font strong;
    readonly LayoutProfile first;
    LayoutProfile entered;
    string shown;
    bool editing,loading;
    Label problem;
    internal int Step{get;private set;}
    // By name, for the checks.
    internal readonly Dictionary<string,Control> Parts=new Dictionary<string,Control>();

    internal GuidePanel(GuideHost pane,Font face){
        host=pane;Font=face;strong=new Font(face,FontStyle.Bold);
        Dock=DockStyle.Top;AutoScroll=true;RightToLeft=RightToLeft.Yes;BackColor=Color.FromArgb(243,248,254);
        AccessibleName="הדרכה צעד אחר צעד";
        Controls.Add(body);first=host.Read();Enter(0,false);
    }
    protected override void Dispose(bool disposing){
        if(disposing)strong.Dispose();
        base.Dispose(disposing);
    }
    internal bool Changed{get{return host.Read().Encode()!=first.Encode();}}
    void Enter(int step,bool focus){
        Step=step;entered=host.Read();Build();
        host.Entered(step);
        if(focus&&Parts.Count>0){
            var target=Parts.ContainsKey("done")?Parts["done"]:Parts.Values.FirstOrDefault(c=>c.Enabled&&!(c is Label));
            if(target!=null)target.Focus();
        }
    }
    internal void Next(){if(Step<Titles.Length-1)Enter(Step+1,true);}
    internal void Back(){if(Step>0)Enter(Step-1,true);}
    // Leaves the step as it was when it was opened.
    internal void Skip(){
        if(host.Read().Encode()!=entered.Encode())host.Restore(entered);
        Next();
    }
    internal void Cancel(){
        if(Changed&&!host.KeepChanges())host.Restore(first);
        host.Close();
    }
    // A choice made in a menu while the guide is open.
    internal void Follow(){
        if(!editing&&shown!=null&&host.Read().Encode()!=shown)Build();
    }
    void Apply(Action<LayoutProfile> change,Action undo){
        if(loading)return;
        editing=true;
        try{
            string reason=host.Edit(change);
            problem.Text=reason??"";problem.Visible=reason!=null;
            if(reason!=null&&undo!=null){loading=true;try{undo();}finally{loading=false;}}
            shown=host.Read().Encode();
        }finally{editing=false;}
        Fit();
    }
    void Row(Control c){
        c.Margin=new Padding(2,3,2,3);body.RowCount++;body.RowStyles.Add(new RowStyle(SizeType.AutoSize));body.Controls.Add(c,0,body.RowCount-1);
    }
    Label Text(string text,Color color,Font font=null){
        var label=new Label{Text=text,AutoSize=true,ForeColor=color,Font=font??Font,UseMnemonic=false};Row(label);return label;
    }
    static string[] Marked(int best,params string[] labels){return labels.Select((s,i)=>i==best?s+Best:s).ToArray();}
    ComboBox Choice(TableLayoutPanel table,string id,string name,ComboBox box,Action<LayoutProfile,int> change){
        Fields.Add(table,name,box);Parts[id]=box;
        // In a narrow pane the open list is wider than its field.
        if(box.DrawMode==DrawMode.Normal)box.DropDownWidth=Math.Max(box.Width,box.Items.Cast<string>().Max(s=>TextRenderer.MeasureText(s,Font).Width)+12);
        int last=box.SelectedIndex;
        box.SelectedIndexChanged+=delegate{
            int next=box.SelectedIndex;
            Apply(p=>change(p,next),()=>box.SelectedIndex=last);
            last=box.SelectedIndex;
        };
        return box;
    }
    Button Press(FlowLayoutPanel row,string id,string title,Action action,bool main=false){
        var button=Fields.Action(title);
        if(main){
            button.UseVisualStyleBackColor=false;button.FlatStyle=FlatStyle.Flat;button.FlatAppearance.BorderSize=0;
            button.BackColor=Color.FromArgb(16,84,150);button.ForeColor=Color.White;
        }
        button.Click+=delegate{action();};row.Controls.Add(button);Parts[id]=button;return button;
    }
    void Build(){
        body.SuspendLayout();loading=true;
        try{
            var old=body.Controls.Cast<Control>().ToArray();
            body.Controls.Clear();foreach(var c in old)c.Dispose();
            body.RowStyles.Clear();body.RowCount=0;Parts.Clear();
            var blue=Color.FromArgb(16,84,150);
            Text("צעד "+(Step+1)+" מתוך "+Titles.Length+"  ·  "+Titles[Step],blue,strong);
            Text(Questions[Step],Color.Black);
            var p=host.Read();shown=p.Encode();
            if(Step<Titles.Length-1){
                var fields=Fields.Table();fields.Dock=DockStyle.Fill;Row(fields);
                string help=Step==0?PageFields(fields,p):Step==1?TitleFields(fields,p):Step==2?NoteFields(fields,p):HeadFields(fields,p);
                Text(help,Color.FromArgb(75,85,99));
            }else Finish(p);
            problem=Text("",Color.FromArgb(155,67,12));problem.Visible=false;
            var bar=new FlowLayoutPanel{AutoSize=true,Dock=DockStyle.Fill};Row(bar);
            if(Step<Titles.Length-1)Press(bar,"next","הבא",Next,true);
            else Press(bar,"done","סיום",host.Close,true);
            if(Step>0)Press(bar,"back","הקודם",Back);
            if(Step<Titles.Length-1)Press(bar,"skip","דילוג",Skip);
            Press(bar,"cancel","יציאה",Cancel);
        }finally{loading=false;body.ResumeLayout(true);}
        Fit();
    }
    string PageFields(TableLayoutPanel t,LayoutProfile p){
        var o=p.Options;int index=Enumerable.Range(0,Widths.Length).Where(k=>o.PageWidth==Widths[k]&&o.PageHeight==Heights[k]).DefaultIfEmpty(-1).First();
        var names=Marked(0,"A4   ·   210 × 297","A5   ·   148 × 210","170 × 240","160 × 230").ToList();
        // A size that was typed in the design window stays available.
        if(index<0){names.Add("כמו עכשיו   ·   "+o.PageWidth+" × "+o.PageHeight);index=names.Count-1;}
        int ownW=o.PageWidth,ownH=o.PageHeight;
        Choice(t,"size","גודל הדף במ״מ",Fields.Pick(index,names.ToArray()),(q,k)=>{
            q.Options.PageWidth=k<Widths.Length?Widths[k]:ownW;q.Options.PageHeight=k<Heights.Length?Heights[k]:ownH;});
        Choice(t,"columns","טורים",Fields.Pick(p.Columns-1,Marked(1,"טור אחד","שני טורים","שלושה טורים")),(q,k)=>q.Columns=k+1);
        return "בדף קטן עדיפים טור אחד או שניים. הדף למטה מתעדכן אחרי כל בחירה.";
    }
    string TitleFields(TableLayoutPanel t,LayoutProfile p){
        var wide=Choice(t,"threshold","רוחב הכותרות",Fields.Pick(p.Threshold-1,Marked(2,"כל הכותרות בתוך הטורים","כותרת 1 ברוחב מלא","כותרות 1 ו־2 ברוחב מלא","כותרות 1 עד 3 ברוחב מלא")),
            (q,k)=>q.Threshold=k+1);
        wide.Enabled=p.Columns>1;
        Choice(t,"art","עיטור",Fields.Art(Enumerable.Range(0,TitleArt.Names.Length).ToArray(),p.Options.Titles[1],Font),(q,k)=>{
            var set=q.Options.Titles;q.Options.Titles=new TitleSet(new[]{k,k,set[3],set[4]},set.Tone,set.Ink);});
        return "הכותרות מזוהות לפי הסגנונות ״כותרת 1״ ו״כותרת 2״ ב־Word, והעיטור חל על שתיהן. מומלץ להתחיל ללא עיטור."+
            (p.Columns>1?"":" הרוחב נקבע רק כשיש יותר מטור אחד.");
    }
    string NoteFields(TableLayoutPanel t,LayoutProfile p){
        Choice(t,"noteCols","טורי ההערות",Fields.Pick(p.Options.NoteCols,Marked(2,"כמו מספר הטורים בגוף","טור אחד","שני טורים","שלושה טורים")),(q,k)=>q.Options.NoteCols=k);
        Choice(t,"separator","מפריד",Fields.Separator(p.Options.Separator,Font),(q,k)=>q.Options.Separator=k);
        Choice(t,"noteNumbers","מספור",Fields.Pick(p.Options.Numbers.Notes,NumberStyle.NoteKinds),(q,k)=>q.Options.Numbers=q.Options.Numbers.With(n=>n.Notes=k));
        return host.HasNotes()?"המפריד הוא הקו או העיטור שבין הטקסט להערות.":"במסמך הזה אין הערות שוליים, ואפשר לדלג על הצעד.";
    }
    string HeadFields(TableLayoutPanel t,LayoutProfile p){
        var head=p.Options.Head;TextBox title=null;ComboBox chapter=null;
        Choice(t,"head","ראש העמוד",Fields.Pick(head.Layout,RunningHead.Layouts),(q,k)=>{
            string name=q.Options.Head.Title.Length==0&&k>0?host.BookTitle():q.Options.Head.Title;
            q.Options.Head=q.Options.Head.With(h=>{h.Layout=k;h.Title=name;});
        }).SelectedIndexChanged+=delegate{
            var now=host.Read().Options.Head;bool on=now.Layout>0;
            loading=true;try{title.Text=now.Title;title.Enabled=chapter.Enabled=on;}finally{loading=false;}
        };
        title=new TextBox{MaxLength=200,Text=head.Title,Enabled=head.Layout>0};
        title.TextChanged+=delegate{string text=HeadingTrack.Clean(title.Text);Apply(q=>q.Options.Head=q.Options.Head.With(h=>h.Title=text),null);};
        Fields.Add(t,"שם הספר",title);Parts["title"]=title;
        chapter=Choice(t,"chapter","פרק",Fields.Pick(head.Chapter,RunningHead.Chapters),(q,k)=>q.Options.Head=q.Options.Head.With(h=>h.Chapter=k));
        chapter.Enabled=head.Layout>0;
        Choice(t,"pageNumbers","מספר העמוד",Fields.Pick(p.Options.Numbers.Page,NumberStyle.PageKinds),(q,k)=>q.Options.Numbers=q.Options.Numbers.With(n=>n.Page=k));
        Choice(t,"pagePlace","מקום המספר",Fields.Pick(p.Options.Numbers.Place,NumberStyle.Places),(q,k)=>q.Options.Numbers=q.Options.Numbers.With(n=>n.Place=k));
        return "שם הפרק מתחלף לבד לפי הכותרות. בעמוד שפותח פרק אין כותרת עליונה, ולכן היא נראית מהעמוד שאחריו.";
    }
    internal static string Summary(LayoutProfile p){
        var o=p.Options;string[] columns={"טור אחד","שני טורים","שלושה טורים"};
        return String.Join("\n",new[]{
            "העמוד: "+o.PageWidth+" × "+o.PageHeight+" מ״מ, "+columns[p.Columns-1],
            "הכותרות: "+(o.Titles[1]==o.Titles[2]?TitleArt.Names[o.Titles[1]]:TitleArt.Names[o.Titles[1]]+" / "+TitleArt.Names[o.Titles[2]]),
            "ההערות: "+(o.NoteCols==0?"כמו הגוף":columns[o.NoteCols-1])+", "+SeparatorArt.Names[o.Separator],
            "ראש העמוד: "+RunningHead.Layouts[o.Head.Layout]});
    }
    void Finish(LayoutProfile p){
        Parts["summary"]=Text(Summary(p),Color.FromArgb(39,55,77));
        var bar=new FlowLayoutPanel{AutoSize=true,Dock=DockStyle.Fill};Row(bar);
        Press(bar,"save","שמירה במסמך",()=>host.Command(3));Press(bar,"pdf","ייצוא ל־PDF",()=>host.Command(1));
        Press(bar,"print","הדפסה",()=>host.Command(2));Press(bar,"roshem","פתיחה ברושם",()=>host.Command(11));
        Text("שמירה במסמך זוכרת את העימוד לפעם הבאה. שינויים נוספים אפשר לעשות תמיד ב״עיצוב העמוד״.",Color.FromArgb(75,85,99));
        var again=new CheckBox{Text="הדרכה אוטומטית במסמך חדש",AutoSize=true,Checked=Habits.On(Habits.Guide)};
        again.CheckedChanged+=delegate{if(again.Checked!=Habits.On(Habits.Guide))Habits.Turn(Habits.Guide);};
        Row(again);Parts["again"]=again;
    }
    bool fitting;
    // At most three fifths of the pane, so that the page is always visible.
    internal void Fit(){
        if(fitting||body==null||Width<40)return;
        fitting=true;
        try{
            int room=Width-SystemInformation.VerticalScrollBarWidth-body.Padding.Horizontal-6;
            // Without a limit a row of buttons and a long text stay on one line.
            foreach(Control c in body.Controls)if(c is Label||c is FlowLayoutPanel||c is CheckBox)c.MaximumSize=new Size(Math.Max(60,room),0);
            body.PerformLayout();
            int limit=Parent==null?int.MaxValue:Math.Max(Font.Height*8,Parent.ClientSize.Height*3/5);
            Height=Math.Min(limit,body.GetPreferredSize(new Size(Width,0)).Height+4);
        }finally{fitting=false;}
    }
    protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);Fit();}
}
public partial class Pane {
    GuidePanel guide;
    // The document was read and has no saved layout.
    bool plainDocument;
    string Edit(Action<LayoutProfile> change){
        if(working)return "ממתין לסיום ההפקה.";
        var p=Settings();p.Options=p.Options.Copy();change(p);
        try{PageOptions.Read(new XElement("layout",p.Options.Attributes()));}
        catch(InvalidDataException e){return e.Message;}
        Take(p);UpdateChrome();Queue(latest);return null;
    }
    internal void OfferGuide(){
        if(!plainDocument)return;
        plainDocument=false;
        if(Habits.On(Habits.Guide))OpenGuide();
    }
    void OpenGuide(){
        if(working||guide!=null)return;
        guide=new GuidePanel(new GuideHost{Read=Settings,Edit=Edit,BookTitle=BookTitle,
            Restore=p=>{if(working)return;Take(p);UpdateChrome();Queue(latest);},
            HasNotes=()=>currentDoc==null||currentDoc.Items.Any(p=>p.NoteCount>0),
            Command=Command,Close=CloseGuide,
            KeepChanges=()=>Confirm("לשמור בתצוגה את הבחירות שעשיתם? אם לא, יחזור העימוד שהיה לפני ההדרכה."),
            Entered=step=>{if(step==3&&hasFinal&&current!=null&&displayedPage==0&&current.Count>1)Go(1);}},Font);
        Controls.Add(guide);Controls.SetChildIndex(guide,Controls.GetChildIndex(fontNotice));
        guide.Fit();
    }
    void CloseGuide(){
        if(guide==null)return;
        var old=guide;guide=null;Controls.Remove(old);
        // The button that closed the guide is still handling its click.
        if(IsHandleCreated)BeginInvoke((MethodInvoker)old.Dispose);else old.Dispose();
    }
}
}
