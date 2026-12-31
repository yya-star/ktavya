using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace Roshem.Word {
// One scroll surface. Keeping Image separate from its scroll extent avoids a
// feedback loop when a vertical scrollbar steals space from a docked picture.
internal sealed class PreviewCanvas : ScrollableControl {
    internal Image Sheet;
    internal int PageW=794,PageH=1123;
    internal string Hint="ממתין למסמך";
    internal Action<int> ZoomStep;
    internal Action<int> Turn;
    int mode=1;
    Size paper;
    Point drag,origin;
    bool dragging;
    static readonly int[] Percent={0,100,125,150,175,200,250};
    internal PreviewCanvas(){
        clickDelay.Tick+=delegate{
            clickDelay.Stop();
            if(!IsDisposed&&Visible&&ClickToWord&&FollowLink!=null)FollowLink(targetX,targetY,extend);
        };
        RightToLeft=RightToLeft.No;AutoScroll=true;TabStop=true;
        SetStyle(ControlStyles.StandardDoubleClick|ControlStyles.StandardClick|ControlStyles.Selectable|ControlStyles.ResizeRedraw,true);
        DoubleBuffered=true;BackColor=Color.FromArgb(222,229,238);
        AccessibleName="תצוגת עימוד רושם";
    }
    internal void Replace(Image next){
        clickDelay.Stop();Image old=Sheet;Sheet=next;if(old!=null)old.Dispose();Invalidate();
    }
    protected override void Dispose(bool disposing){
        if(disposing)clickDelay.Dispose();
        if(disposing && Sheet!=null){Sheet.Dispose();Sheet=null;}
        base.Dispose(disposing);
    }
    protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);Fit(mode,false);}
    bool sizing;
    internal void Fit(int index,bool home){
        if(sizing||Width<8||Height<8)return;
        sizing=true;
        try{
            float y=!home&&paper.Height>0?(-AutoScrollPosition.Y+Height/2f)/paper.Height:0;
            float x=!home&&paper.Width>0?(-AutoScrollPosition.X+Width/2f)/paper.Width:1;
            mode=index;
            int w=Math.Max(1,Width-4),h=Math.Max(1,Height-4);
            if(mode==0)w=Math.Min(w,h*PageW/PageH);
            else{
                if(w*PageH/PageW>h || mode>1)w=Math.Max(1,w-SystemInformation.VerticalScrollBarWidth);
                w=w*Percent[mode]/100;
            }
            paper=new Size(w,w*PageH/PageW);
            AutoScrollMinSize=mode==0?Size.Empty:new Size(mode==1?0:paper.Width+4,paper.Height+4);
            AutoScrollPosition=new Point(Math.Max(0,(int)(paper.Width*x)-ClientSize.Width/2),
                                         Math.Max(0,(int)(paper.Height*y)-ClientSize.Height/2));
            Invalidate();
        }finally{sizing=false;}
    }
    // The page is drawn at the size it is shown, since shrinking a finished picture blurs small letters.
    internal int SharpWidth{get{return paper.Width<=0?PageW:Math.Min(paper.Width,PageW*3);}}
    internal void Reveal(Spot s){
        if(mode==0||paper.Width==0)return;
        float scale=paper.Width/(float)PageW;
        int x=(int)((s.Right-s.Width/2)*scale),y=(int)(s.Y*scale);
        int left=-AutoScrollPosition.X,top=-AutoScrollPosition.Y;
        if(x<left+8 || x>left+ClientSize.Width-8)left=Math.Max(0,x-ClientSize.Width/2);
        if(y<top+8 || y+s.Line.Height*scale>top+ClientSize.Height-8)top=Math.Max(0,y-ClientSize.Height/3);
        AutoScrollPosition=new Point(left,top);
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        if(Sheet==null){
            TextRenderer.DrawText(e.Graphics,Hint,Font,Rectangle.Inflate(ClientRectangle,-8,-8),Color.FromArgb(39,78,111),
                TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.WordBreak|
                TextFormatFlags.RightToLeft|TextFormatFlags.NoPrefix);
            return;
        }
        Rectangle at=PaperRect();
        if(Sheet.Width==at.Width&&Math.Abs(Sheet.Height-at.Height)<2){e.Graphics.DrawImage(Sheet,at.X,at.Y,Sheet.Width,Sheet.Height);return;}
        e.Graphics.InterpolationMode=InterpolationMode.HighQualityBicubic;
        e.Graphics.PixelOffsetMode=PixelOffsetMode.HighQuality;
        e.Graphics.DrawImage(Sheet,at);
    }
    // User preferences belong to the pane. The document profile remains portable.
    internal bool WheelPages,ClickToWord;
    internal Action<int> WheelTurn;
    internal Action<bool> JumpEnd;
    internal Func<float,float,bool,bool> LinkAt;
    internal Action<float,float,bool> FollowLink;
    internal Action ToggleZoom;
    readonly Timer clickDelay=new Timer();
    bool pressed,secondClick;
    int wheelDelta,lastTurn;
    bool hasTurned;
    float targetX,targetY;
    bool extend;
    internal void CancelLink(){clickDelay.Stop();pressed=false;dragging=false;secondClick=false;Cursor=Cursors.Default;}
    Rectangle PaperRect(){
        return new Rectangle(AutoScrollPosition.X+Math.Max(2,(ClientSize.Width-paper.Width)/2),
            AutoScrollPosition.Y+Math.Max(2,(ClientSize.Height-paper.Height)/2),paper.Width,paper.Height);
    }
    internal static bool MapPoint(Rectangle rect,Point p,int w,int h,out float x,out float y){
        x=0;y=0;
        if(rect.Width<=0||rect.Height<=0||!rect.Contains(p))return false;
        x=(p.X-rect.X)*w/(float)rect.Width;
        y=(p.Y-rect.Y)*h/(float)rect.Height;
        return true;
    }
    bool CanJump(Point at,bool hover,out float x,out float y){
        return MapPoint(PaperRect(),at,PageW,PageH,out x,out y) && Sheet!=null && ClickToWord &&
            LinkAt!=null && LinkAt(x,y,hover);
    }
    internal void EndOfPage(){
        AutoScrollPosition=new Point(Math.Max(0,-AutoScrollPosition.X),Math.Max(0,AutoScrollMinSize.Height-ClientSize.Height));
    }
    // A notch that reaches an edge stops there. Only the next notch changes page.
    internal static int WheelAction(int direction,int position,int limit,bool recent){
        if(direction==0||recent)return 0;
        if(direction>0&&position<=0)return -1;
        if(direction<0&&position>=limit)return 1;
        return 0;
    }
    protected override void OnMouseWheel(MouseEventArgs e){
        clickDelay.Stop();
        var handled=e as HandledMouseEventArgs;
        if((ModifierKeys&Keys.Control)!=0){
            if(ZoomStep!=null&&e.Delta!=0)ZoomStep(Math.Sign(e.Delta));
            if(handled!=null)handled.Handled=true;
            wheelDelta=0;return;
        }
        if(!WheelPages||Sheet==null||WheelTurn==null||(ModifierKeys&Keys.Shift)!=0){
            wheelDelta=0;base.OnMouseWheel(e);return;
        }
        if(handled!=null)handled.Handled=true;
        if(e.Delta==0)return;
        if(Math.Sign(wheelDelta)!=Math.Sign(e.Delta))wheelDelta=0;
        wheelDelta+=e.Delta;
        int ticks=wheelDelta/120;
        if(ticks==0)return;
        wheelDelta%=120;
        int pos=-AutoScrollPosition.Y;
        int limit=Math.Max(0,AutoScrollMinSize.Height-ClientSize.Height);
        int now=Environment.TickCount;
        bool recent=hasTurned&&unchecked((uint)(now-lastTurn))<230u;
        int turn=WheelAction(ticks,pos,limit,recent);
        if(turn!=0){
            lastTurn=now;hasTurned=true;wheelDelta=0;
            WheelTurn(turn);return;
        }
        int lines=SystemInformation.MouseWheelScrollLines;
        if(lines==0)return;
        int step=lines<0?Math.Max(1,ClientSize.Height-24):Math.Max(1,Font.Height*lines);
        int top=Math.Max(0,Math.Min(limit,pos-step*ticks));
        AutoScrollPosition=new Point(Math.Max(0,-AutoScrollPosition.X),top);
    }
    protected override void OnMouseDown(MouseEventArgs e){
        base.OnMouseDown(e);Focus();clickDelay.Stop();
        if(e.Button!=MouseButtons.Left)return;
        pressed=true;dragging=false;secondClick=e.Clicks==2;
        drag=e.Location;origin=AutoScrollPosition;Capture=true;
    }
    protected override void OnMouseMove(MouseEventArgs e){
        base.OnMouseMove(e);
        if(pressed){
            Size slop=SystemInformation.DragSize;
            if(Math.Abs(e.X-drag.X)>=Math.Max(2,slop.Width/2)||Math.Abs(e.Y-drag.Y)>=Math.Max(2,slop.Height/2))dragging=true;
            if(dragging){
                Cursor=Cursors.SizeAll;
                AutoScrollPosition=new Point(Math.Max(0,drag.X-e.X-origin.X),Math.Max(0,drag.Y-e.Y-origin.Y));
            }
            return;
        }
        float x,y;
        Cursor=CanJump(e.Location,true,out x,out y)?Cursors.Hand:Cursors.Default;
    }
    protected override void OnMouseUp(MouseEventArgs e){
        bool click=pressed&&!dragging&&e.Button==MouseButtons.Left;
        bool twice=secondClick;
        base.OnMouseUp(e);
        pressed=false;dragging=false;secondClick=false;Capture=false;Cursor=Cursors.Default;
        if(!click)return;
        if(twice){
            clickDelay.Stop();
            if(ToggleZoom!=null)ToggleZoom();
            return;
        }
        if(!CanJump(e.Location,false,out targetX,out targetY))return;
        extend=(ModifierKeys&Keys.Shift)!=0;
        clickDelay.Interval=Math.Max(100,SystemInformation.DoubleClickTime);
        clickDelay.Start();
    }
    protected override void OnMouseCaptureChanged(EventArgs e){
        base.OnMouseCaptureChanged(e);
        if(!Capture){dragging=false;pressed=false;Cursor=Cursors.Default;}
    }
    protected override bool ProcessCmdKey(ref Message msg,Keys key){
        if(Turn!=null&&(key==Keys.PageDown||key==Keys.PageUp)){
            clickDelay.Stop();Turn(key==Keys.PageDown?1:-1);return true;
        }
        if(JumpEnd!=null&&(key==Keys.Home||key==Keys.End)){
            clickDelay.Stop();JumpEnd(key==Keys.End);return true;
        }
        return base.ProcessCmdKey(ref msg,key);
    }


}

public partial class Pane {
    sealed class Choice {
        internal readonly string[] Values;
        internal int SelectedIndex;
        internal Choice(int value,params string[] values){Values=values;SelectedIndex=value;}
        internal string Title{get{return Values[SelectedIndex];}}
    }
    sealed class Toggle {
        internal string Title;
        internal bool Checked;
        internal Toggle(string title,bool value=false){Title=title;Checked=value;}
    }
    readonly Choice columns=new Choice(0,"שני טורים","טור יחיד","שלושה טורים");
    readonly Choice threshold=new Choice(2,"כל המסמך","רמה 2 ומטה","רמה 3 ומטה","רמה 4 ומטה");
    readonly Choice mode=new Choice(2,"לאחר שמירה","עדכון חי","חי חסכוני","ידני");
    readonly Choice zoom=new Choice(1,"עמוד מלא","לרוחב","125%","150%","175%","200%","250%");
    readonly Toggle indent=new Toggle("הזחת שורה שנייה",true),center=new Toggle("מרכוז שורה אחרונה",true);
    readonly Toggle follow=new Toggle("מעקב אחרי הסמן",true),bold=new Toggle("הדגשת דיבור מתחיל");
    readonly Toggle align=new Toggle("יישור טורים של רושם",true);
    readonly ToolTip tips=new ToolTip{ShowAlways=true,AutoPopDelay=12000,InitialDelay=350,ReshowDelay=100};
    readonly PreviewCanvas viewport=new PreviewCanvas{Dock=DockStyle.Fill};
    readonly Panel header=new Panel{Dock=DockStyle.Top},footer=new Panel{Dock=DockStyle.Bottom};
    readonly Button styleMenu=Small("עימוד"),designer=Small("עיצוב"),zoomMenu=Small("לרוחב"),more=Small("•••"),sync=Small("סמן"),
             refresh=Small("↻"),wide=Small("↔"),prev=Small("›"),next=Small("‹"),cancelPdf=Small("ביטול ייצוא");
    readonly NumericUpDown number=new NumericUpDown{Minimum=1,Maximum=1,TextAlign=HorizontalAlignment.Center,
        BorderStyle=BorderStyle.FixedSingle,RightToLeft=RightToLeft.No,AccessibleName="מספר עמוד בתצוגה"};
    readonly Label count=new Label{Text="מתוך 1",TextAlign=ContentAlignment.MiddleCenter,AutoEllipsis=true};
    readonly Label status=new Label{Text="ממתין למסמך",Cursor=Cursors.Hand,AutoEllipsis=true,
        TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.FromArgb(39,78,111),AccessibleName="פרטי העימוד"};
    internal Action ChangeWidth;
    bool continuous=true;
    string details="";
    ContextMenuStrip popup;
    static Button Small(string text){
        var button=new Button{Text=text,FlatStyle=FlatStyle.Flat,UseVisualStyleBackColor=false,BackColor=Color.White,
            ForeColor=Color.FromArgb(19,63,111),Padding=Padding.Empty,Margin=Padding.Empty,UseMnemonic=false};
        button.FlatAppearance.BorderSize=0;
        button.FlatAppearance.MouseOverBackColor=Color.FromArgb(218,235,252);
        button.FlatAppearance.MouseDownBackColor=Color.FromArgb(186,215,246);
        return button;
    }
    void Tip(Control button,string text){tips.SetToolTip(button,text);button.AccessibleName=text;}
    static void SelectStyle(Button b,bool on){
        b.BackColor=on?Color.FromArgb(208,232,255):Color.White;
        b.ForeColor=on?Color.FromArgb(7,71,146):Color.FromArgb(19,63,111);
    }
    void UpdateChrome(){
        SelectStyle(sync,follow.Checked);
        Tip(sync,follow.Checked?"מעקב אחרי הסמן פעיל. לחצו להשהיה":"חזרה למיקום הסמן");
        Tip(styleMenu,"הגדרות עימוד · "+columns.Title+" · "+threshold.Title+" · "+mode.Title);
        Tip(zoomMenu,"תצוגה · "+zoom.Title+" · זום וניווט בין עמודים");
        if(guide!=null)guide.Follow();
        Arrange();
    }
    ToolStripMenuItem Item(ToolStripItemCollection list,string label,Action action,Glyph icon,bool check=false){
        var item=new ToolStripMenuItem(check?"✓  "+label:label){Checked=check,Image=Symbol(icon),AccessibleName=label};
        if(action!=null)item.Click+=delegate{action();};
        list.Add(item);return item;
    }
    void Choices(ToolStripItemCollection list,Choice choice,Action changed){
        for(int i=0;i<choice.Values.Length;i++){
            int at=i;
            Item(list,choice.Values[i],delegate{
                if(choice.SelectedIndex==at)return;
                choice.SelectedIndex=at;changed();UpdateChrome();
            },choice==zoom?Glyph.Zoom:choice==threshold?Glyph.Scope:choice==columns?Glyph.Columns:Glyph.Clock,i==choice.SelectedIndex);
        }
    }
    void Check(ToolStripItemCollection list,Toggle option){
        Item(list,option.Title,delegate{option.Checked=!option.Checked;Queue(latest);UpdateChrome();},option==indent?Glyph.Indent:option==center?Glyph.Center:option==bold?Glyph.Bold:Glyph.Align,option.Checked);
    }
    const string NavKey=@"Software\RoshemWord\Navigation";
    void ReadNavigation(){
        viewport.WheelPages=viewport.ClickToWord=true;
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(NavKey)){
                if(key==null)return;
                viewport.WheelPages=Convert.ToInt32(key.GetValue("WheelPages",1))!=0;
                viewport.ClickToWord=Convert.ToInt32(key.GetValue("ClickToWord",1))!=0;
            }
        }catch(Exception){/* Keep usable defaults when the profile cannot be read. */}
    }
    static bool OpensPdf(){
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(NavKey))
                return key==null||Convert.ToInt32(key.GetValue("OpenPdf",1))!=0;
        }catch(Exception){return true;}
    }
    static void KeepOpensPdf(bool value){
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(NavKey))
                key.SetValue("OpenPdf",value?1:0,Microsoft.Win32.RegistryValueKind.DWord);
        }catch(Exception){/* The choice still holds for this export. */}
    }
    void ChangeNavigation(bool wheel){
        viewport.CancelLink();
        if(wheel)viewport.WheelPages=!viewport.WheelPages;
        else viewport.ClickToWord=!viewport.ClickToWord;
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(NavKey)){
                key.SetValue(wheel?"WheelPages":"ClickToWord",(wheel?viewport.WheelPages:viewport.ClickToWord)?1:0,Microsoft.Win32.RegistryValueKind.DWord);
            }
        }catch(Exception){Notice("הבחירה פעילה בחלונית זו בלבד. לא ניתן לשמור אותה בפרופיל המשתמש.");}
        if(engine!=null)engine.Options(viewport.WheelPages,viewport.ClickToWord);
    }
    void NavigationMenu(ToolStripItemCollection list){
        Item(list,"מעבר בין עמודים בגלילה",delegate{ChangeNavigation(true);},Glyph.Pages,viewport.WheelPages)
            .ToolTipText="בקצה העמוד, גלילה נוספת מעבירה לעמוד הסמוך. Ctrl וגלילה משנים את הזום.";
        Item(list,"לחיצה למעבר ל־Word",delegate{ChangeNavigation(false);},Glyph.Follow,viewport.ClickToWord)
            .ToolTipText="לחיצה עוברת למילה או לציון הערה. Shift ולחיצה בוחרים פסקה.";
        list.Add(new ToolStripSeparator());
        Item(list,"עמוד ראשון",delegate{Go(0);},Glyph.Open).Enabled=hasFinal&&PageNow>0;
        Item(list,"עמוד אחרון",delegate{if(current!=null)Go(PageTotal-1);},Glyph.Pages).Enabled=hasFinal&&PageNow+1<PageTotal;
        list.Add(new ToolStripSeparator());
        HabitMenu(list);
    }
    void HabitMenu(ToolStripItemCollection list){
        var items=Item(list,"התנהגות החלונית",null,Glyph.Follow).DropDownItems;
        foreach(var habit in Habits.All){
            string name=habit[0];
            Item(items,habit[1],delegate{TurnHabit(name);},Glyph.Follow,Habits.On(name)).ToolTipText=habit[2];
        }
    }
    void TurnHabit(string name){
        if(working)return;
        if(!Habits.Turn(name))Notice("הבחירה פעילה עד לסגירת Word. לא ניתן לשמור אותה בפרופיל המשתמש.");
        held=null;
        if(name=="Endnotes")ReadWord(true);
    }
    void ListIndentMenu(ToolStripItemCollection menu){
        var modes=Item(menu,"הזחה ברשימות ממוספרות",null,Glyph.Indent).DropDownItems;
        Item(modes,"התחלת מספור בקו הגוף",delegate{
            var updated=options.Copy();updated.FlushLists=!updated.FlushLists;
            options=updated;UpdateChrome();Queue(latest);
        },Glyph.Align,options.FlushLists).ToolTipText="מבטל הזחה אוטומטית של רשימות בכל הרמות. כבו כדי לשמור את הזחות Word.";
        modes.Add(new ToolStripSeparator());
        string[] names={"הזחה תלויה לפי Word","אחרי המספר","אחרי המספר והמילה הראשונה"};
        for(int i=1;i<=3;i++){
            int value=i%3;
            if(value==0)modes.Add(new ToolStripSeparator());
            Item(modes,names[value],delegate{
                if(working)return;
                var updated=options.Copy();updated.ListIndent=value;options=updated;
                if(value!=0)indent.Checked=true;else updated.FlushLists=false;
                UpdateChrome();Queue(latest);
            },Glyph.Indent,options.ListIndent==value).ToolTipText=value==0?
                "שורות ההמשך משתמשות בהזחת הרשימה של Word.":
                "מפעיל הזחת שורה שנייה. מהשורה השלישית חוזרים לקו המספר. לכללי הסגנון יש קדימות.";
        }
    }
    void ApplyColumnDefaults(){
        if(working)return;
        var updated=options.Copy();
        updated.NoteCols=2;updated.NoteAlign=updated.NoteCenter=0;updated.NoteIndent=2;
        options=updated;columns.SelectedIndex=0;threshold.SelectedIndex=2;
        align.Checked=indent.Checked=center.Checked=true;
        UpdateChrome();Queue(latest);
    }
    void OpenMenu(Button anchor,int kind){
        if(working)return;
        if(popup!=null)popup.Dispose();
        popup=new ContextMenuStrip{RightToLeft=RightToLeft.Yes,ShowImageMargin=true,ShowCheckMargin=false,ImageScalingSize=new Size(Math.Max(16,Font.Height),Math.Max(16,Font.Height)),Font=Font};
        var list=popup.Items;
        if(kind==0){
            Action reflow=delegate{Queue(latest);};
            Item(list,"הדרכה צעד אחר צעד",delegate{Command(15);},Glyph.Guide).ToolTipText="חמש שאלות קצרות, והתצוגה מתעדכנת אחרי כל בחירה";
            var design=Item(list,"עיצוב העמוד…",delegate{Command(9);},Glyph.Paper);
            design.Font=new Font(Font,FontStyle.Bold);design.ToolTipText="כל ההגדרות בחלון אחד, עם תצוגה חיה של המסמך";
            list.Add(new ToolStripSeparator());
            var colMenu=Item(list,"טורים · "+columns.Title,null,Glyph.Columns).DropDownItems;
            QuickMenu(colMenu,"columns",Glyph.Columns);
            colMenu.Add(new ToolStripSeparator());
            Item(colMenu,"שני טורים מרמה 3 ובהערות שוליים",ApplyColumnDefaults,Glyph.Align).ToolTipText=
                "מפעיל גם יישור, הזחה ומרכוז. שומר על כללי הסגנונות ועל המפריד. השינוי חל בתצוגה בלבד.";
            Choices(Item(list,"טורים מתחת לכותרות · "+threshold.Title,null,Glyph.Scope).DropDownItems,threshold,reflow);
            QuickMenu(Item(list,"סוגי כותרות",null,Glyph.Bold).DropDownItems,"titles",Glyph.Bold);
            QuickMenu(Item(list,"כותרת עליונה",null,Glyph.Head).DropDownItems,"head",Glyph.Head);
            QuickMenu(Item(list,"הערות שוליים",null,Glyph.Notes).DropDownItems,"notes",Glyph.Notes);
            QuickMenu(Item(list,"מספר עמוד",null,Glyph.Pages).DropDownItems,"pages",Glyph.Pages);
            QuickMenu(Item(list,"מרווח בין פסקאות",null,Glyph.Indent).DropDownItems,"space",Glyph.Indent);
            var paraMenu=Item(list,"עיצוב פסקאות",null,Glyph.Indent).DropDownItems;
            Item(paraMenu,"מילוי עמודים עד שתי שורות רווח",delegate{
                var updated=options.Copy();updated.FillPage=!updated.FillPage;
                options=updated;Queue(latest);UpdateChrome();
            },Glyph.Pages,options.FillPage).ToolTipText="מעדיף להעלות תוכן כשנשאר רווח גדול. מעברים ידניים ופסקאות שמורות קודמים למילוי.";
            Item(paraMenu,"שורות מול שורות בין הטורים",delegate{
                var updated=options.Copy();updated.LineGrid=!updated.LineGrid;
                options=updated;Queue(latest);UpdateChrome();
            },Glyph.Align,options.LineGrid).ToolTipText="בכיבוי מיושרת רק תחתית הטורים, והרווח בין הפסקאות נשאר כמו ב־Word.";
            Check(paraMenu,align);Check(paraMenu,indent);ListIndentMenu(paraMenu);
            Check(paraMenu,center);Check(paraMenu,bold);
            Item(paraMenu,"מרכוז כותרות",delegate{
                var updated=options.Copy();updated.CenterHeadings=!updated.CenterHeadings;
                options=updated;Queue(latest);UpdateChrome();
            },Glyph.Center,options.CenterHeadings);
            EngineMenu(Item(list,"מנוע העימוד · "+(EngineOn?"רושם":"התוסף"),null,Glyph.Refresh).DropDownItems);
            Item(list,"עימוד לפי סגנון…  ("+rules.Entries.Count+")",delegate{Command(5);},Glyph.Styles);
            list.Add(new ToolStripSeparator());
            NavigationMenu(Item(list,"ניווט בעמודים",null,Glyph.Pages).DropDownItems);
            Choices(Item(list,"עדכון · "+mode.Title,null,Glyph.Clock).DropDownItems,mode,delegate{
                ResetRead();dirty=true;SetPolling();ReadWord(true);
            });
            var fileMenu=Item(list,"הגדרות במסמך",null,Glyph.Save).DropDownItems;
            Item(fileMenu,"ברירות המחדל של רושם",delegate{
                if(!Confirm("להחזיר את ברירות המחדל בתצוגה? כללי סגנונות יוסרו מהתצוגה. המסמך ישתנה רק אם תשמרו את העימוד."))return;
                options=PageOptions.Defaults();continuous=true;rules=new StyleMap();
                bold.Checked=false;ApplyColumnDefaults();
            },Glyph.Refresh);
            Item(fileMenu,"שמירת עימוד במסמך",delegate{Command(3);},Glyph.Save);
            Item(fileMenu,"טעינת עימוד מהמסמך",delegate{Command(4);},Glyph.Open);
            fileMenu.Add(new ToolStripSeparator());
            Item(fileMenu,"החלת טורי ההערות במקטע Word…",ApplyWordNotes,Glyph.Columns).ToolTipText=
                "משנה את מספר טורי ההערות במקטע הנוכחי של Word לאחר אישור";
        }else if(kind==1){
            Choices(list,zoom,delegate{SetZoom(zoom.SelectedIndex);});
            list.Add(new ToolStripSeparator());NavigationMenu(list);
        }else{
            Item(list,"רענון עכשיו",delegate{ReadWord(true);},Glyph.Refresh);
            Item(list,"שמירה ורענון",SaveAndRefresh,Glyph.SaveRefresh);
            list.Add(new ToolStripSeparator());
            Item(list,"ייצוא לרושם לעריכה…",delegate{Command(10);},Glyph.Save);
            Item(list,"ייצוא ל־PDF",delegate{Command(1);},Glyph.Pdf);
            Item(list,"הדפסת רושם",delegate{Command(2);},Glyph.Print);
            list.Add(new ToolStripSeparator());
            if(!sync.Visible)Item(list,follow.Title,SwitchFollow,Glyph.Follow,follow.Checked);
            if(!wide.Visible)Item(list,"הרחבה או צמצום של החלונית",ToggleWidth,Glyph.Width);
            Item(list,"פרטי העימוד והיישור",ShowInfo,Glyph.Info);
            if(!EngineOn&&hasFinal&&current!=null&&current.NoteGaps>0)
                Item(list,"מעבר לפער הבא בהערות",NextNoteGap,Glyph.Notes);
        }
        if(kind!=1){
            list.Add(new ToolStripSeparator());
            Item(list,"הוראות שימוש",ShowGuide,Glyph.Guide);
        }
        popup.Show(anchor,new Point(anchor.Width,anchor.Height),ToolStripDropDownDirection.BelowLeft);
    }
    void NextNoteGap(){
        if(working||!hasFinal||current==null)return;
        for(int k=1;k<=current.Count;k++){
            int n=(displayedPage+k)%current.Count;
            if(current.Pages[n].NoteGaps==0)continue;
            if(n==displayedPage){Notice("זהו העמוד היחיד שבו נשאר פער ביישור טורי ההערות.");return;}
            Go(n);return;
        }
    }
    void ShowInfo(){
        Notice((EngineOn?EngineText()+"\n":"")+mode.Title+" · "+columns.Title+" · "+threshold.Title+"\n"+status.Text+(unsaved?" · מוצגת השמירה האחרונה · "+readInfo:"")+"\n"+details+
            "\nהזחה ברשימות · "+(!indent.Checked||options.ListIndent==0?"לפי Word":options.ListIndent==1?"אחרי המספר":"אחרי המספר והמילה הראשונה")+
            "\nהערות · "+(options.NoteCols==0?"כמו הגוף":options.NoteCols==1?"טור אחד":options.NoteCols==2?"שני טורים":"שלושה טורים")+
            " · "+(continuous?"ברצף":"בנפרד")+" · "+SeparatorArt.Names[options.Separator]+
            " · "+(options.NotesAtFoot?"בתחתית העמוד":"צמודות לטקסט")+
            "\nכותרת עליונה · "+RunningHead.Layouts[options.Head.Layout]+
            "\n\nלחיצה כפולה מחליפה בין עמוד מלא להתאמה לרוחב. גררו עמוד מוגדל או נווטו עם Page Up ו־Page Down. בתפריט עימוד ← ניווט בעמודים אפשר לשנות את פעולת הגלגלת והלחיצה.");
    }
    void ToggleWidth(){
        try{if(ChangeWidth!=null)ChangeWidth();SharpenIfNeeded();}
        catch(Exception){Notice("Word הגביל את הרחבת החלונית. אפשר לגרור את הגבול שלה ידנית.");}
    }
    void SwitchFollow(){
        if(working)return;
        held=null;follow.Checked=!follow.Checked;UpdateChrome();
        if(follow.Checked)ReadWord(false,true);else Queue(latest);
    }
    void SharpenIfNeeded(){
        if(!working && running==null && hasFinal && viewport.Sheet!=null && viewport.Sheet.Width!=viewport.SharpWidth)Queue(latest);
    }
    readonly Timer resized=new Timer{Interval=250};
    readonly Label fontNotice=new Label{Dock=DockStyle.Top,Visible=false,Cursor=Cursors.Hand,TextAlign=ContentAlignment.MiddleRight,
        BackColor=Color.FromArgb(255,243,214),ForeColor=Color.FromArgb(92,52,0),Padding=new Padding(8,4,8,4),UseMnemonic=false};
    string closedNotice="";
    void ShowFonts(string text){
        if(text.Length==0)closedNotice="";
        fontNotice.Text=text;fontNotice.AccessibleName=text;
        fontNotice.Visible=text.Length>0&&text!=closedNotice;
        FitNotice();
    }
    void FitNotice(){
        int wide=Math.Max(40,ClientSize.Width-fontNotice.Padding.Horizontal);
        fontNotice.Height=TextRenderer.MeasureText(fontNotice.Text,fontNotice.Font,new Size(wide,0),
            TextFormatFlags.WordBreak|TextFormatFlags.RightToLeft).Height+fontNotice.Padding.Vertical+4;
    }
    void SetZoom(int index){
        viewport.CancelLink();zoom.SelectedIndex=Math.Max(0,Math.Min(index,zoom.Values.Length-1));
        if(EngineOn&&engine!=null)engine.Zoom(zoom.SelectedIndex);
        viewport.Fit(zoom.SelectedIndex,false);UpdateChrome();
        SharpenIfNeeded();
    }
    // Units derive from the actual font, including high-DPI Windows settings.
    // Low-priority commands stay in More at every width. No wrapping rows.
    internal static int[] Slots(int w,int u){
        int inner=Math.Max(0,w-8),unit=Math.Max(1,u);
        int action=Math.Min(inner/4,unit*2);
        int space=inner-action;
        int wideW=space>=17*unit?2*unit:0;
        int refreshW=space>=15*unit?4*unit:Math.Min(inner/4,2*unit);
        int syncW=space>=12*unit?3*unit:0;
        int remaining=space-wideW-refreshW-syncW;
        int settings=Math.Min(4*unit,remaining/2);
        int design=remaining>=12*unit?4*unit:0;
        return new int[]{settings,design,remaining-settings-design,syncW,refreshW,wideW,action};
    }
    static void Place(Control item,int x,int w,int h){
        item.Visible=w>0;
        if(w>0)item.SetBounds(x,2,w,Math.Max(1,h-4));
    }
    void SetTotal(int pages){
        string label="מתוך "+pages;
        tips.SetToolTip(count,label);
        count.Text=count.Width<4*Font.Height || pages>999?" / "+pages:label;
    }
    void Arrange(){
        int u=Font.Height,w=header.ClientSize.Width,h=header.Height;
        if(w<=8||h<=4)return;
        int[] slots=Slots(w,u);
        bool busy=pdfCancel!=null;
        int x=w-4;
        Control[] controls={styleMenu,designer,zoomMenu,sync,refresh,wide,more};
        for(int i=0;i<controls.Length;i++){
            x-=slots[i];Place(controls[i],x,busy?0:slots[i],h);
        }
        Place(cancelPdf,4,busy?w-8:0,h);
        refresh.Text=slots[4]>=4*u?"רענון":"";
        styleMenu.Text=slots[0]<3*u?"☰":slots[0]<4*u?"עימוד":"עימוד ▾";
        zoomMenu.Text=slots[2]<3*u?"±":slots[2]<5*u?(zoom.SelectedIndex==0?"מלא":zoom.Title):zoom.Title+" ▾";
        w=footer.ClientSize.Width;h=footer.Height;
        int arrow=Math.Min(2*u,Math.Max(0,(w-8)/6));
        int field=Math.Min(4*u,Math.Max(0,(w-8)/3));
        int label=Math.Min(5*u,Math.Max(0,w-8-2*arrow-field));
        if(w-8-2*arrow-field-label<5*u)label=Math.Max(0,w-8-2*arrow-field);
        x=w-4;
        Place(prev,x-=arrow,arrow,h);
        number.SetBounds(x-=field,(h-number.PreferredHeight)/2,field,number.PreferredHeight);
        Place(count,x-=label,label,h);
        if(current!=null&&hasFinal)SetTotal(PageTotal);
        Place(next,x-=arrow,arrow,h);
        Place(status,4,Math.Max(0,x-4),h);
    }
    void SizeBars(){
        Icons();
        int h=Math.Max(number.PreferredHeight+6,Font.Height+14);
        header.Height=footer.Height=h;Arrange();
    }
    public Pane(){
        SuspendLayout();
        AutoScaleMode=AutoScaleMode.None;BackColor=Color.White;RightToLeft=RightToLeft.Yes;
        Font=new Font("Segoe UI",10f);
        header.Controls.AddRange(new Control[]{styleMenu,designer,zoomMenu,sync,refresh,wide,more,cancelPdf});
        footer.Controls.AddRange(new Control[]{prev,number,count,next,status});
        Controls.Add(viewport);Controls.Add(fontNotice);Controls.Add(header);Controls.Add(footer);
        prev.RightToLeft=next.RightToLeft=RightToLeft.No;
        prev.Enabled=next.Enabled=false;
        styleMenu.BackColor=Color.FromArgb(16,84,150);styleMenu.ForeColor=Color.White;
        styleMenu.FlatAppearance.MouseOverBackColor=Color.FromArgb(26,101,178);
        styleMenu.FlatAppearance.MouseDownBackColor=Color.FromArgb(8,63,117);
        Tip(prev,"העמוד הקודם");Tip(next,"העמוד הבא");Tip(wide,"הרחבה או צמצום של החלונית");
        Tip(more,"שמירה ורענון, הפקה והוראות שימוש");Tip(refresh,"רענון לפי מצב העדכון הנוכחי, ללא שמירה. לשמירה ורענון לחצו על •••");
        Tip(cancelPdf,"ביטול הייצוא");
        header.SizeChanged+=delegate{Arrange();};footer.SizeChanged+=delegate{Arrange();};
        FontChanged+=delegate{SizeBars();};
        styleMenu.Click+=delegate{OpenMenu(styleMenu,0);};
        Tip(designer,"עיצוב העמוד: דף, כותרות, הערות ומספור בחלון אחד עם תצוגה חיה");
        designer.Click+=delegate{Command(9);};
        zoomMenu.Click+=delegate{OpenMenu(zoomMenu,1);};
        more.Click+=delegate{OpenMenu(more,2);};
        refresh.Click+=delegate{ReadWord(true);};
        cancelPdf.Click+=delegate{if(pdfCancel!=null){cancelPdf.Enabled=false;pdfCancel.Cancel();}};
        sync.Click+=delegate{SwitchFollow();};wide.Click+=delegate{ToggleWidth();};
        prev.Click+=delegate{Go((EngineOn?enginePage:requested)-1);};next.Click+=delegate{Go((EngineOn?enginePage:requested)+1);};
        number.ValueChanged+=delegate{if(!settingPage)Go((int)number.Value-1);};
        status.Click+=delegate{ShowInfo();};
        status.TextChanged+=delegate{
            viewport.Hint=status.Text;if(viewport.Sheet==null)viewport.Invalidate();
            status.ForeColor=unsaved||status.Text.Contains("שגיאת")||status.Text.Contains("חסרות")||status.Text.Contains("לא ניתן")?
                Color.FromArgb(155,67,12):Color.FromArgb(39,78,111);
            tips.SetToolTip(status,status.Text+(unsaved?" · "+readInfo:"")+"\nלחצו לפרטים");
            tips.SetToolTip(more,"שמירה ורענון, הפקה והוראות שימוש\n"+status.Text);
        };
        tips.SetToolTip(fontNotice,"התקינו את הגופן ב־Windows ופתחו מחדש את Word. גם גופן שמוטמע במסמך צריך להיות מותקן.\nלחצו להסתרת ההודעה");
        fontNotice.Click+=delegate{closedNotice=fontNotice.Text;fontNotice.Visible=false;};
        SizeChanged+=delegate{FitNotice();if(guide!=null)guide.Fit();};
        resized.Tick+=delegate{resized.Stop();SharpenIfNeeded();};
        viewport.SizeChanged+=delegate{resized.Stop();resized.Start();};
        ReadNavigation();
        viewport.LinkAt=CanLink;viewport.FollowLink=JumpToWord;viewport.WheelTurn=TurnWheel;
        viewport.JumpEnd=delegate(bool end){if(current!=null)Go(end?current.Count-1:0);};
        viewport.Turn=delegate(int delta){Go(requested+delta);};
        viewport.ZoomStep=delegate(int delta){SetZoom(zoom.SelectedIndex+delta);};
        viewport.ToggleZoom=delegate{SetZoom(zoom.SelectedIndex==0?1:0);};
        poll.Tick+=delegate{ReadWord(false);};
        VisibleChanged+=delegate{
            if(Disposing || IsDisposed)return;
            SetPolling();
            if(!Visible){viewport.CancelLink();StopWatch();pendingCommand=0;waiting=null;if(running!=null)running.Cancel();}
        };
        SizeBars();ResumeLayout(true);UpdateChrome();
    }
}
}
