using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;

namespace Roshem.Word {
// One window for the whole design, beside a live sample laid out by the page engine itself.
internal sealed class DesignWindow : Form {
    internal const int PageTab=0,TitleTab=1,HeadTab=2,NoteTab=3,NumberTab=4;
    internal static readonly int[] ColumnValues={2,1,3};
    readonly LayoutProfile start;
    readonly Snapshot sample;
    readonly PreviewCanvas canvas=new PreviewCanvas{Dock=DockStyle.Fill,WheelPages=true};
    readonly Label pageLabel=new Label{AutoSize=true,Margin=new Padding(6,9,6,3)},problem=new Label{AutoSize=true,ForeColor=Color.FromArgb(155,67,12),Margin=new Padding(6,9,6,3)};
    readonly Button prev=Arrow("›","העמוד הקודם"),next=Arrow("‹","העמוד הבא");
    readonly System.Windows.Forms.Timer delay=new System.Windows.Forms.Timer{Interval=180};
    readonly TabControl tabs=new TabControl{Dock=DockStyle.Fill,RightToLeft=RightToLeft.Yes,RightToLeftLayout=true,Multiline=true};
    readonly int[] titleChoices=Enumerable.Range(0,TitleArt.Names.Length).ToArray();
    readonly ToolTip hints=new ToolTip{AutoPopDelay=12000};
    Book book;
    int page;
    NumberWords words;
    internal bool SaveToDocument;

    ComboBox sizes,columns,threshold,lead,tone,ink,layout,chapter,digits,font,rule,headArt,headTone;
    ComboBox noteCols,noteFlow,notePlace,noteAlign,noteIndent,noteCenter,separator,noteNumbers,pageNumbers,pagePlace;
    NumericUpDown width,height,side,top,gap,paraGap,size,headGap,firstPage;
    CheckBox align,indent,center,ladder,wordSpacing,lineGrid,centerTitles,blank,quotes;
    TextBox title;
    readonly ComboBox[] arts=new ComboBox[TitleSet.Levels];

    internal DesignWindow(LayoutProfile current,Snapshot source,int place,string bookTitle,int tab,Font face){
        start=current;sample=Sample(source,place);words=current.Options.Numbers.Words;
        Text="עיצוב העמוד";Font=face;ShowIcon=false;RightToLeft=RightToLeft.Yes;RightToLeftLayout=true;KeyPreview=true;
        StartPosition=FormStartPosition.CenterScreen;ShowInTaskbar=false;MinimizeBox=false;BackColor=Color.White;
        var screen=Screen.PrimaryScreen.WorkingArea;int unit=face.Height;
        ClientSize=new Size(Math.Min(screen.Width-50,Math.Max(980,unit*66)),Math.Min(screen.Height-70,Math.Max(690,unit*47)));
        MinimumSize=new Size(Math.Min(Width,700),Math.Min(Height,460));

        PageFields(Tab("דף ופסקאות"));TitleFields(Tab("כותרות"));HeadFields(Tab("כותרת עליונה"),bookTitle);
        NoteFields(Tab("הערות שוליים"));NumberFields(Tab("מספור"));
        tabs.SelectedIndex=tab;

        var apply=Fields.Action("החלה");apply.DialogResult=DialogResult.OK;
        var save=Fields.Action("החלה ושמירה במסמך");save.Click+=delegate{SaveToDocument=true;DialogResult=DialogResult.OK;};
        var cancel=Fields.Action("ביטול");cancel.DialogResult=DialogResult.Cancel;
        hints.SetToolTip(apply,"בחלונית, בהדפסה וב־PDF, בלי לשנות את המסמך");
        hints.SetToolTip(save,"שומר את כל העימוד בתוך קובץ Word, והוא ייטען בפתיחה הבאה");
        var actions=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,Padding=new Padding(0,8,0,0)};
        actions.Controls.AddRange(new Control[]{apply,save,cancel});
        var options=new Panel{Dock=DockStyle.Left,Width=Math.Min(ClientSize.Width/2,Math.Max(460,unit*31)),Padding=new Padding(10)};
        options.Controls.Add(tabs);options.Controls.Add(actions);

        var bar=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,WrapContents=false,Padding=new Padding(6,4,6,4)};
        bar.Controls.AddRange(new Control[]{prev,pageLabel,next,problem});
        Controls.Add(canvas);Controls.Add(bar);Controls.Add(options);
        AcceptButton=apply;CancelButton=cancel;

        prev.Click+=delegate{Turn(-1);};next.Click+=delegate{Turn(1);};
        canvas.Turn=Turn;canvas.WheelTurn=Turn;
        bool wide=false;
        canvas.ToggleZoom=delegate{wide=!wide;canvas.Fit(wide?1:0,false);};
        hints.SetToolTip(canvas,"לחיצה כפולה מגדילה לרוחב החלון");
        delay.Tick+=delegate{delay.Stop();Preview();};
        FormClosed+=delegate{delay.Stop();};
        tabs.SelectedIndexChanged+=delegate{ShowHead();};
        Follow();Preview();ShowHead();
    }
    // The first page of a chapter has no header, so the header is shown on the next one.
    void ShowHead(){if(tabs.SelectedIndex==HeadTab&&page==0)Turn(1);}
    protected override void Dispose(bool disposing){
        if(disposing){delay.Dispose();hints.Dispose();}
        base.Dispose(disposing);
    }
    static Button Arrow(string text,string name){
        return new Button{Text=text,AutoSize=true,RightToLeft=RightToLeft.No,AccessibleName=name};
    }
    TableLayoutPanel Tab(string name){
        var tab=new TabPage(name){BackColor=Color.White,Padding=new Padding(8),AutoScroll=true};
        var fields=Fields.Table();tab.Controls.Add(fields);tabs.TabPages.Add(tab);return fields;
    }
    static CheckBox Check(string text,bool on){return new CheckBox{Text=text,AutoSize=true,Checked=on};}

    void PageFields(TableLayoutPanel t){
        var o=start.Options;
        width=Fields.Number(o.PageWidth,130,240);height=Fields.Number(o.PageHeight,180,330);
        int[] widths={210,148,170,160},heights={297,210,240,230};
        int index=4;
        for(int k=0;k<4;k++)if(o.PageWidth==widths[k]&&o.PageHeight==heights[k])index=k;
        sizes=Fields.Pick(index,"A4   ·   210 × 297","A5   ·   148 × 210","170 × 240","160 × 230","מידה אישית");
        sizes.SelectedIndexChanged+=delegate{
            int k=sizes.SelectedIndex;
            if(k<4){width.Value=widths[k];height.Value=heights[k];}
        };
        side=Fields.Number(o.Side,8,30);top=Fields.Number(o.Top,12,35);gap=Fields.Number(o.Gap,3,14);
        columns=Fields.Pick(Array.IndexOf(ColumnValues,start.Columns),"שני טורים","טור יחיד","שלושה טורים");
        threshold=Fields.Pick(start.Threshold-1,"כל המסמך בטורים","כותרת 1 ברוחב מלא","כותרות 1 ו־2 ברוחב מלא","כותרות 1 עד 3 ברוחב מלא");
        paraGap=Fields.Number(o.ParaGap,0,40);
        wordSpacing=Check("רווחים וגובה שורה כמו ב־Word",o.WordSpacing);
        lineGrid=Check("שורות מול שורות בין הטורים",o.LineGrid);
        lead=Fields.Pick(start.Bold?o.Lead:0,"ללא הדגשה","מילה ראשונה","שתי מילים","שלוש מילים","עד נקודה או נקודתיים");
        align=Check("יישור הטורים זה לזה",start.Align);indent=Check("הזחת שורה שנייה",start.Indent);
        center=Check("מרכוז שורה אחרונה",start.Center);ladder=Check("צמצום רווחים גדולים בשורה",o.Ladder);
        Add(t,"גודל דף במ״מ",sizes);Add(t,"רוחב",width);Add(t,"גובה",height);
        Add(t,"שוליים בצדדים במ״מ",side);Add(t,"שוליים למעלה ולמטה",top);
        Add(t,"טורים",columns);Add(t,"כותרות וטורים",threshold);Add(t,"רווח בין טורים במ״מ",gap);
        Add(t,"מרווח מינימלי בין פסקאות בנק׳",paraGap);
        hints.SetToolTip(paraGap,"0 = לפי Word. מרווח נוסף רק במקום שבו Word משאיר פחות מזה.");
        Add(t,"",wordSpacing);
        hints.SetToolTip(wordSpacing,"בין שתי פסקאות יוצג הרווח הגדול מבין השניים, וגובה שורה מדויק יישמר. בכיבוי, הרווח שאחרי הפסקה והרווח שלפני הבאה מצטרפים.");
        Add(t,"דיבור מתחיל",lead);Add(t,"פסקאות",align);Add(t,"",lineGrid);
        hints.SetToolTip(lineGrid,"השורות בשני הטורים באותו גובה, והרווח בין הפסקאות הוא של שורות שלמות. בכיבוי מיושרת רק תחתית הטורים.");
        Add(t,"",indent);Add(t,"",center);Add(t,"",ladder);
    }
    void TitleFields(TableLayoutPanel t){
        var set=start.Options.Titles;
        for(int i=0;i<arts.Length;i++){arts[i]=Fields.Art(titleChoices,set[i+1],Font);Add(t,"כותרת "+(i+1),arts[i]);}
        tone=Fields.Pick(set.Tone,TitleArt.Tones);Add(t,"גוון הרקע",tone);
        ink=Fields.Pick(set.Ink,TitleSet.Inks);Add(t,"צבע הכתב",ink);
        centerTitles=Check("מרכוז כותרות",start.Options.CenterHeadings);Add(t,"",centerTitles);
        Fields.Note(t,"העיטור חל על כל הכותרות באותה רמה. ברקע כהה הכתב תמיד לבן.");
    }
    void HeadFields(TableLayoutPanel t,string bookTitle){
        var h=start.Options.Head;
        layout=Fields.Pick(h.Layout,RunningHead.Layouts);
        title=new TextBox{MaxLength=200,Text=h.Title.Length>0?h.Title:bookTitle};
        chapter=Fields.Pick(h.Chapter,RunningHead.Chapters);
        digits=Fields.Pick(h.Digits?1:0,"אותיות","ספרות");
        font=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,MaxDropDownItems=16};
        font.Items.Add("כמו גוף המסמך");
        foreach(var family in FontFamily.Families)if(family.Name.Length>0)font.Items.Add(family.Name);
        if(h.Font.Length>0&&!font.Items.Contains(h.Font))font.Items.Add(h.Font);
        font.SelectedItem=h.Font.Length>0?h.Font:font.Items[0];
        size=Fields.Number(h.Size,7,20);rule=Fields.Pick(h.Rule,RuleArt.Names);
        headArt=Fields.Art(TitleArt.ForHeader,h.Art,Font);headTone=Fields.Pick(h.Tone,TitleArt.Tones);
        headGap=Fields.Number(h.Gap,2,20);
        blank=Check("ללא כותרת בעמוד שפותח פרק",h.BlankOpening);
        Add(t,"סידור",layout);Add(t,"שם הספר",title);Add(t,"פרק",chapter);Add(t,"מספר העמוד",digits);
        Add(t,"גופן",font);Add(t,"גודל",size);Add(t,"רקע ומסגרת",headArt);Add(t,"גוון הרקע",headTone);
        Add(t,"קו מתחת לכותרת",rule);Add(t,"רווח מהטקסט במ״מ",headGap);Add(t,"",blank);
        Fields.Note(t,"הפרק מתחלף לפי הכותרות במסמך. הכותרת של Word אינה משתנה.");
    }
    void NoteFields(TableLayoutPanel t){
        var o=start.Options;string[] three={"לפי הגוף","פעיל","כבוי"};
        noteCols=Fields.Pick(o.NoteCols,"כמו מספר הטורים בגוף","טור אחד","שני טורים","שלושה טורים");
        noteFlow=Fields.Pick(start.Continuous?0:1,"ברצף","פסקה לכל הערה");
        notePlace=Fields.Pick(o.NotesAtFoot?0:1,"בתחתית העמוד","צמודות לטקסט בעמוד קצר");
        noteAlign=Fields.Pick(o.NoteAlign,three);noteIndent=Fields.Pick(o.NoteIndent,three);noteCenter=Fields.Pick(o.NoteCenter,three);
        separator=Fields.Separator(o.Separator,Font);
        Add(t,"סידור הערות",noteFlow);Add(t,"טורי הערות",noteCols);Add(t,"מיקום",notePlace);Add(t,"מפריד",separator);
        Add(t,"יישור תחתית הטורים",noteAlign);Add(t,"הזחת שורה שנייה",noteIndent);Add(t,"מרכוז שורה אחרונה",noteCenter);
        Fields.Note(t,"כללים שנקבעו ב״עימוד לפי סגנון״ קודמים לבחירות כאן. המספור נקבע בלשונית מספור.");
    }
    void NumberFields(TableLayoutPanel t){
        var n=start.Options.Numbers;
        noteNumbers=Fields.Pick(n.Notes,NumberStyle.NoteKinds);pageNumbers=Fields.Pick(n.Page,NumberStyle.PageKinds);
        pagePlace=Fields.Pick(n.Place,NumberStyle.Places);firstPage=Fields.Number(n.Start,0,9999);
        quotes=Check("גרש וגרשיים (א׳, ט״ו)",n.Quotes);
        Add(t,"מספור הערות השוליים",noteNumbers);Add(t,"מספר העמוד",pageNumbers);Add(t,"מקום מספר העמוד",pagePlace);
        Add(t,"התחלה מעמוד",firstPage);Add(t,"",quotes);
        hints.SetToolTip(firstPage,"0 = לפי Word");
        var table=Fields.Action("טבלת חילופי אותיות…");
        table.Click+=delegate{
            using(var editor=new WordsEditor(words,Font))if(editor.ShowDialog(this)==DialogResult.OK){words=editor.Result;Later(null,null);}
        };
        Add(t,"צירופי אותיות",table);
        Fields.Note(t,"הטבלה קובעת אילו צירופים ייכתבו אחרת, כמו ט״ו, ט״ז וער״ה. היא משמשת גם את הערות השוליים וגם את מספרי העמודים.");
    }
    void Add(TableLayoutPanel table,string name,Control editor){
        Fields.Add(table,name,editor);
        var box=editor as ComboBox;if(box!=null)box.SelectedIndexChanged+=Later;
        var number=editor as NumericUpDown;if(number!=null)number.ValueChanged+=Later;
        var check=editor as CheckBox;if(check!=null)check.CheckedChanged+=Later;
        if(editor is TextBox)editor.TextChanged+=Later;
    }
    void Later(object sender,EventArgs e){Follow();delay.Stop();delay.Start();}
    // Only fields that have an effect are open.
    void Follow(){
        if(pageNumbers==null)return;
        width.Enabled=height.Enabled=sizes.SelectedIndex==4;
        bool head=layout.SelectedIndex>0;
        foreach(Control c in new Control[]{title,chapter,font,size,headArt,blank})c.Enabled=head;
        digits.Enabled=head&&pageNumbers.SelectedIndex==0&&pagePlace.SelectedIndex==0;
        rule.Enabled=head&&headArt.SelectedIndex==0;headTone.Enabled=head&&headArt.SelectedIndex>0;
        tone.Enabled=arts.Any(a=>a.SelectedIndex>0);
        firstPage.Enabled=pagePlace.SelectedIndex!=3;pageNumbers.Enabled=pagePlace.SelectedIndex!=3;
    }
    // Throws InvalidDataException when the page leaves no room for text.
    internal LayoutProfile Result(){
        var o=start.Options.Copy();
        o.PageWidth=(int)width.Value;o.PageHeight=(int)height.Value;o.Side=(int)side.Value;o.Top=(int)top.Value;o.Gap=(int)gap.Value;
        o.ParaGap=(int)paraGap.Value;o.WordSpacing=wordSpacing.Checked;o.LineGrid=lineGrid.Checked;o.Lead=lead.SelectedIndex==0?o.Lead:lead.SelectedIndex;o.Ladder=ladder.Checked;
        o.CenterHeadings=centerTitles.Checked;
        o.Titles=new TitleSet(arts.Select(a=>a.SelectedIndex).ToArray(),tone.SelectedIndex,ink.SelectedIndex);
        o.Head=new RunningHead{Layout=layout.SelectedIndex,Chapter=chapter.SelectedIndex,Rule=rule.SelectedIndex,
            Gap=(int)headGap.Value,Art=TitleArt.ForHeader[headArt.SelectedIndex],Tone=headTone.SelectedIndex,
            Size=(int)size.Value,Digits=digits.SelectedIndex==1,BlankOpening=blank.Checked,
            Font=font.SelectedIndex<=0?"":(string)font.SelectedItem,
            Title=layout.SelectedIndex==0?start.Options.Head.Title:HeadingTrack.Clean(title.Text)};
        o.NoteCols=noteCols.SelectedIndex;o.NoteAlign=noteAlign.SelectedIndex;o.NoteIndent=noteIndent.SelectedIndex;
        o.NoteCenter=noteCenter.SelectedIndex;o.Separator=separator.SelectedIndex;o.NotesAtFoot=notePlace.SelectedIndex==0;
        o.Numbers=new NumberStyle{Notes=noteNumbers.SelectedIndex,Page=pageNumbers.SelectedIndex,Place=pagePlace.SelectedIndex,
            Start=(int)firstPage.Value,Quotes=quotes.Checked,Words=words};
        return new LayoutProfile{Options=PageOptions.Read(new System.Xml.Linq.XElement("layout",o.Attributes())),Styles=start.Styles,
            Continuous=noteFlow.SelectedIndex==0,Columns=ColumnValues[columns.SelectedIndex],Threshold=threshold.SelectedIndex+1,
            Align=align.Checked,Indent=indent.Checked,Center=center.Checked,Bold=lead.SelectedIndex>0};
    }
    // The part of the document that is on screen, from the heading above it. A document
    // without text shows sample text.
    internal static Snapshot Sample(Snapshot source,int place){
        if(source==null||source.Items.All(p=>String.IsNullOrWhiteSpace(p.Text)))return Example();
        var items=source.Items;
        int first=Math.Max(0,Math.Min(items.Length-1,place));
        while(first>0&&items[first].Level==10)first--;
        while(first>0&&items[first-1].Level<items[first].Level)first--;
        int last=first,letters=0;
        while(last<items.Length&&last-first<150&&letters<14000){
            letters+=items[last].Text.Length+items[last].Runs.Where(r=>r.Note!=null).Sum(r=>r.Note.Sum(p=>p.Text.Length));last++;
        }
        var part=items.Skip(first).Take(last-first).ToArray();
        return new Snapshot(String.Concat(part.Select(p=>p.Text+"\r")),part,true){Stories=source.Stories,Styles=source.Styles,
            NoteFormat=source.NoteFormat,NoteStart=source.NoteStart,AddSpacing=source.AddSpacing};
    }
    static Snapshot Example(){
        var list=new List<Para>();
        string text=String.Concat(Enumerable.Repeat("שורות אלו מדגימות את מראה הטקסט בעמוד. ",9)).Trim();
        for(int i=0;i<14;i++){
            var p=new Para{Default=new Face{Pt=i==0?18:i%5==1?15:12,Flags=i==0||i%5==1?FontStyle.Bold:0},Level=i==0?1:i%5==1?2:10,Align="both"};
            p.Runs.Add(new Run(i==0?"כותרת ראשית":p.Level==2?"כותרת משנה":text,p.Default));
            if(p.Level==10){
                var note=new Para{Default=new Face{Pt=9},Align="both"};
                note.Runs.Add(new Run("הערה לדוגמה, עם כמה מילים נוספות.",note.Default));note.Seal();
                p.Runs.Add(new Run("\u0002",new Face{Pt=9,Super=true}){Note=new List<Para>{note}});
            }
            p.Seal();list.Add(p);
        }
        return new Snapshot(String.Concat(list.Select(p=>p.Text+"\r")),list.ToArray(),true);
    }
    void Preview(){
        try{
            var p=Result();
            book=Book.Build(sample,p.Columns,p.Indent,p.Bold,p.Threshold,p.Align,book,CancellationToken.None,0,-1,null,p.Styles,p.Center,p.Continuous,p.Options);
            problem.Text="";
        }catch(InvalidDataException e){problem.Text=e.Message;return;}
        Turn(0);
    }
    void Turn(int step){
        if(book==null)return;
        page=Math.Max(0,Math.Min(book.Count-1,page+step));
        bool resized=canvas.Sheet==null||canvas.PageW!=book.W||canvas.PageH!=book.H;
        canvas.PageW=book.W;canvas.PageH=book.H;
        canvas.Replace(book.Render(page,center.Checked,-1,CancellationToken.None,book.W*2,book.H*2));
        if(resized)canvas.Fit(0,true);
        pageLabel.Text="דוגמה מהמסמך · עמוד "+(page+1)+" מתוך "+book.Count;
        prev.Enabled=page>0;next.Enabled=page+1<book.Count;
    }
    internal Book Shown{get{return book;}}
}
// The substitutions, as a table that can be edited.
internal sealed class WordsEditor : Form {
    readonly DataGridView grid=new DataGridView{Dock=DockStyle.Fill,AllowUserToResizeRows=false,RowHeadersVisible=false,
        BackgroundColor=Color.White,BorderStyle=BorderStyle.FixedSingle,AutoSizeColumnsMode=DataGridViewAutoSizeColumnsMode.Fill,
        SelectionMode=DataGridViewSelectionMode.CellSelect,EditMode=DataGridViewEditMode.EditOnEnter,AccessibleName="טבלת חילופי אותיות"};
    internal NumberWords Result;
    internal WordsEditor(NumberWords words,Font face){
        Text="חילופי אותיות במספור";Font=face;RightToLeft=RightToLeft.Yes;RightToLeftLayout=true;Padding=new Padding(12);
        StartPosition=FormStartPosition.CenterParent;ShowInTaskbar=false;MinimizeBox=false;MaximizeBox=false;BackColor=Color.White;
        ClientSize=new Size(Math.Max(430,face.Height*29),Math.Max(440,face.Height*30));
        grid.ColumnHeadersHeightSizeMode=DataGridViewColumnHeadersHeightSizeMode.AutoSize;
        grid.RowTemplate.Height=face.Height+11;
        grid.Columns.Add("value","מספר");grid.Columns.Add("from","במקום");grid.Columns.Add("to","ייכתב");
        grid.Columns[0].ReadOnly=true;grid.Columns[0].DefaultCellStyle.ForeColor=Color.DimGray;
        foreach(DataGridViewColumn c in grid.Columns)c.SortMode=DataGridViewColumnSortMode.NotSortable;
        Fill(words);
        grid.CellEndEdit+=delegate(object s,DataGridViewCellEventArgs e){Count(grid.Rows[e.RowIndex]);};
        var tip=new Label{Dock=DockStyle.Top,AutoSize=true,MaximumSize=new Size(ClientSize.Width-24,0),Padding=new Padding(0,0,0,8),
            Text="שורה חלה על כל מספר שמסתיים באותו צירוף. למשל ער במקום רע חל גם על תרע. להוספה כתבו בשורה הריקה, ולמחיקה רוקנו את השורה. אין צורך בגרשיים."};
        var ok=Fields.Action("אישור");ok.Click+=delegate{Accept();};
        var reset=Fields.Action("ברירת המחדל");reset.Click+=delegate{Fill(NumberWords.Standard);};
        var cancel=Fields.Action("ביטול");cancel.DialogResult=DialogResult.Cancel;
        var actions=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,Padding=new Padding(0,8,0,0)};
        actions.Controls.AddRange(new Control[]{ok,reset,cancel});
        Controls.Add(grid);Controls.Add(tip);Controls.Add(actions);CancelButton=cancel;
    }
    void Fill(NumberWords words){
        grid.CancelEdit();grid.Rows.Clear();
        foreach(var pair in words.Pairs)Count(grid.Rows[grid.Rows.Add("",pair.Key,pair.Value)]);
    }
    static string Letters(DataGridViewRow row,int cell){
        return new String((row.Cells[cell].Value as string??"").Where(c=>!Char.IsWhiteSpace(c)&&"\"'״׳".IndexOf(c)<0).ToArray());
    }
    static void Count(DataGridViewRow row){
        if(row.IsNewRow)return;
        string from=Letters(row,1);
        row.Cells[0].Value=NumberWords.Valid(from,"א")?NumberWords.Value(from).ToString():"";
    }
    // null when a row cannot be used. problem names it.
    internal NumberWords Collect(out string problem){
        problem=null;var pairs=new List<KeyValuePair<string,string>>();
        foreach(DataGridViewRow row in grid.Rows){
            if(row.IsNewRow)continue;
            string from=Letters(row,1),to=Letters(row,2);
            if(from.Length==0&&to.Length==0)continue;
            if(!NumberWords.Valid(from,to))problem="בשורה "+(row.Index+1)+" כתבו שתי אותיות עבריות או יותר בטור ״במקום״, ואת הכתיב הרצוי בטור ״ייכתב״.";
            else if(pairs.Any(p=>p.Key==from))problem="הצירוף "+from+" מופיע פעמיים.";
            if(problem!=null)return null;
            pairs.Add(new KeyValuePair<string,string>(from,to));
        }
        return new NumberWords(pairs);
    }
    void Accept(){
        grid.EndEdit();
        string problem;var words=Collect(out problem);
        if(words==null){
            MessageBox.Show(this,problem,"רושם",MessageBoxButtons.OK,MessageBoxIcon.Information,MessageBoxDefaultButton.Button1,MessageBoxOptions.RtlReading|MessageBoxOptions.RightAlign);
            return;
        }
        Result=words;DialogResult=DialogResult.OK;
    }
}
// The parts of a settings form.
internal static class Fields {
    internal static Button Action(string title){
        return new Button{Text=title,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,Padding=new Padding(6,1,6,1),UseVisualStyleBackColor=true};
    }
    internal static TableLayoutPanel Table(){
        var t=new TableLayoutPanel{ColumnCount=2,RowCount=0,Dock=DockStyle.Top,AutoSize=true};
        t.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
        return t;
    }
    internal static NumericUpDown Number(int value,int min,int max){
        return new NumericUpDown{Minimum=min,Maximum=max,Value=value,RightToLeft=RightToLeft.No,TextAlign=HorizontalAlignment.Center};
    }
    internal static ComboBox Pick(int index,params string[] labels){
        var box=new WheelSafeBox{DropDownStyle=ComboBoxStyle.DropDownList};
        box.Items.AddRange(labels);box.SelectedIndex=index;return box;
    }
    // Scrolling the form must not change a value by accident.
    sealed class WheelSafeBox : ComboBox {
        protected override void OnMouseWheel(MouseEventArgs e){
            if(DroppedDown){base.OnMouseWheel(e);return;}
            ((HandledMouseEventArgs)e).Handled=true;
        }
    }
    internal static void Add(TableLayoutPanel table,string name,Control editor){
        int row=table.RowCount++;
        table.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        if(name.Length>0)table.Controls.Add(new Label{Text=name,AutoSize=true,Anchor=AnchorStyles.Left,Margin=new Padding(5)},0,row);
        editor.Anchor=AnchorStyles.Left|AnchorStyles.Right;editor.Margin=new Padding(5);
        editor.AccessibleName=name.Length>0?name:editor.Text;
        table.Controls.Add(editor,1,row);
    }
    internal static void Note(TableLayoutPanel table,string text){
        int row=table.RowCount++;
        table.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        var note=new Label{Text=text,AutoSize=true,MaximumSize=new Size(390,0),ForeColor=Color.DimGray,Margin=new Padding(5,10,5,5)};
        table.Controls.Add(note,0,row);table.SetColumnSpan(note,2);
    }
    const TextFormatFlags Name=TextFormatFlags.RightToLeft|TextFormatFlags.Right|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis;
    // A list of ornaments, each drawn beside its name.
    internal static ComboBox Art(int[] values,int chosen,Font face){
        var box=Pick(Math.Max(0,Array.IndexOf(values,chosen)),values.Select(v=>TitleArt.Names[v]).ToArray());
        box.DrawMode=DrawMode.OwnerDrawFixed;box.ItemHeight=Math.Max(28,face.Height+11);box.MaxDropDownItems=11;
        box.DrawItem+=delegate(object sender,DrawItemEventArgs e){
            e.DrawBackground();
            if(e.Index<0)return;
            int style=values[e.Index],sample=Math.Min(110,e.Bounds.Width/3);
            var strip=new RectangleF(e.Bounds.Left+8,e.Bounds.Top+5,sample,e.Bounds.Height-10);
            var name=new Rectangle((int)strip.Right+8,e.Bounds.Top,e.Bounds.Width-sample-20,e.Bounds.Height);
            if(style!=0){
                e.Graphics.FillRectangle(Brushes.White,RectangleF.Inflate(strip,3,3));
                float middle=strip.Left+strip.Width/2;
                TitleArt.Draw(e.Graphics,style,1,strip,middle-15,middle+15,11);
                TextRenderer.DrawText(e.Graphics,"אבג",face,Rectangle.Round(strip),TitleArt.Ink(style)??Color.Black,
                    TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPadding);
            }
            TextRenderer.DrawText(e.Graphics,TitleArt.Names[style],face,name,e.ForeColor,Name);
            e.DrawFocusRectangle();
        };
        return box;
    }
    internal static ComboBox Separator(int chosen,Font face){
        var box=Pick(chosen,SeparatorArt.Names);
        box.DrawMode=DrawMode.OwnerDrawFixed;box.ItemHeight=Math.Max(28,face.Height+9);box.MaxDropDownItems=8;
        box.DrawItem+=delegate(object sender,DrawItemEventArgs e){
            e.DrawBackground();
            if(e.Index<0)return;
            Rectangle rect=e.Bounds;int nameWidth=Math.Min(rect.Width/2,face.Height*8);
            var name=new Rectangle(rect.Right-nameWidth-4,rect.Top,nameWidth,rect.Height);
            TextRenderer.DrawText(e.Graphics,SeparatorArt.Names[e.Index],face,name,e.ForeColor,Name);
            if(name.Left-rect.Left>78)
                SeparatorArt.Draw(e.Graphics,e.Index,rect.Left+5,name.Left-5,rect.Top+rect.Height*.5f,e.ForeColor);
            e.DrawFocusRectangle();
        };
        return box;
    }
}
public partial class Pane {
    void ShowDesign(int tab){
        if(working)return;
        int place=0;
        if(hasFinal&&current!=null&&currentDoc!=null&&displayedPage>=0&&displayedPage<current.Count&&current.Pages[displayedPage].Items.Count>0){
            var top=current.Pages[displayedPage].Items[0].Line.Para;
            place=Math.Max(0,Array.FindIndex(currentDoc.Items,p=>p.Key==top.Key||p.Text.Length>0&&p.Text==top.Text));
        }
        using(var form=new DesignWindow(Settings(),currentDoc,place,BookTitle(),tab,Font)){
            while(form.ShowDialog(this)==DialogResult.OK){
                LayoutProfile chosen;
                try{chosen=form.Result();}
                catch(InvalidDataException e){Notice(e.Message);form.SaveToDocument=false;continue;}
                if(chosen.Options.Numbers.Words.Key!=options.Numbers.Words.Key)NumberWords.Keep(chosen.Options.Numbers.Words);
                Take(chosen);UpdateChrome();Queue(latest);
                if(form.SaveToDocument)SaveProfile();
                return;
            }
        }
    }
}
}
