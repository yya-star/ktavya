using System;
using System.Collections.Generic;
using System.Linq;
using System.Xml.Linq;
using System.IO;
using System.Drawing;
using System.Windows.Forms;

namespace Roshem.Word {
// Columns: 0 inherits, 1..3 explicit. Flags: 0 inherits, 1 on, 2 off.
// Key by OOXML styleId and story, never by the localized display name.
internal sealed class StyleRule {
    internal string Id;
    internal bool Note;
    internal int Columns,Align,Center,Indent,Bold,RunIn,ListIndent;
    internal bool Empty{get{return Columns==0 && Align==0 && Center==0 && Indent==0 && Bold==0 && RunIn==0 && ListIndent==0;}}
    internal static bool On(int code,bool fallback){return code==0?fallback:code==1;}
    internal StyleRule Copy(){return (StyleRule)MemberwiseClone();}
}
internal sealed class StyleMap {
    internal readonly Dictionary<string,StyleRule> Entries=new Dictionary<string,StyleRule>(StringComparer.Ordinal);
    internal static string Key(string id,bool note){return (note?"N:":"B:")+id;}
    internal StyleRule Get(string id,bool note){
        StyleRule rule;
        return Entries.TryGetValue(Key(id,note),out rule)?rule:null;
    }
    internal void Add(StyleRule rule){Entries.Add(Key(rule.Id,rule.Note),rule);}
    internal IEnumerable<XElement> Encode(){
        foreach(var pair in Entries.OrderBy(p=>p.Key,StringComparer.Ordinal)){
            var r=pair.Value;
            yield return new XElement(XName.Get("style",LayoutProfile.NamespaceUri),
                new XAttribute("id",r.Id),new XAttribute("story",r.Note?"note":"body"),new XAttribute("columns",r.Columns),
                new XAttribute("align",r.Align),new XAttribute("center",r.Center),new XAttribute("indent",r.Indent),new XAttribute("bold",r.Bold),r.RunIn==0?null:new XAttribute("runIn",r.RunIn),
                r.ListIndent==0?null:new XAttribute("listIndent",r.ListIndent));
        }
    }
    static int ReadCode(XElement x,string name,int max){
        int value;
        if(!Int32.TryParse((string)x.Attribute(name),out value)||value<0||value>max)
            throw new InvalidDataException("בחירה לא תקינה בכלל הסגנון.");
        return value;
    }
    internal static StyleMap Decode(XElement root){
        var map=new StyleMap();
        foreach(var x in root.Elements()){
            string id=(string)x.Attribute("id"),story=(string)x.Attribute("story");
            if(x.Name!=XName.Get("style",LayoutProfile.NamespaceUri)||x.HasElements||String.IsNullOrEmpty(id)||
                id.Length>512||(story!="note"&&story!="body")||map.Get(id,story=="note")!=null)
                throw new InvalidDataException("זיהוי סגנון לא תקין או כפול.");
            map.Add(new StyleRule{Id=id,Note=story=="note",Columns=ReadCode(x,"columns",3),
                Align=ReadCode(x,"align",2),Center=ReadCode(x,"center",2),Indent=ReadCode(x,"indent",2),Bold=ReadCode(x,"bold",5),
                ListIndent=story=="body" && x.Attribute("listIndent")!=null?ReadCode(x,"listIndent",3):0,
                RunIn=story=="note" && x.Attribute("runIn")!=null?ReadCode(x,"runIn",2):0});
        }
        return map;
    }
}
internal sealed class StylePicker : Form {
    sealed class Entry {
        internal StyleRule Rule;
        internal string Name;
        internal int Count;
        public override string ToString(){return (Rule.Empty?"":"● ")+Name+"  ("+Count+")";}
    }
    readonly Dictionary<string,Entry> catalog=new Dictionary<string,Entry>();
    readonly ComboBox story=Options("גוף המסמך וכותרות","הערות שוליים");
    readonly CheckBox all=new CheckBox{Text="כולל סגנונות שאינם בשימוש",AutoSize=true};
    readonly TextBox query=new TextBox{Dock=DockStyle.Fill,AccessibleName="חיפוש לפי שם או מזהה סגנון"};
    readonly Label chosen=new Label{Dock=DockStyle.Fill,AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,ForeColor=Color.FromArgb(16,84,150)};
    readonly ListBox list=new ListBox{Dock=DockStyle.Fill,IntegralHeight=false,HorizontalScrollbar=true,AccessibleName="סגנונות פסקה"};
    readonly ComboBox cols=Options("לפי הגדרת המסמך","טור אחד","שני טורים","שלושה טורים");
    readonly ComboBox special=Options("לפי הגדרת המסמך","אחרי המספר","אחרי המספר ומילה","לפי Word");
    readonly Label specialLabel=Caption("הזחה במספור");
    readonly Label hint=Caption("");
    bool noteControls;
    void ContextFields(bool note){
        if(noteControls!=note){
            noteControls=note;
            special.Items.Clear();
            special.Items.AddRange(note?new string[]{"לפי הגדרת המסמך","הערות ברצף","פסקה לכל הערה"}:
                new string[]{"לפי הגדרת המסמך","אחרי המספר","אחרי המספר ומילה","לפי Word"});
        }
        specialLabel.Text=special.AccessibleName=note?"סידור הערות":"הזחה במספור";
        hint.Text=note?"ברצף, הערות סמוכות מאותו סגנון חולקות שורה. הערה עם כמה פסקאות נשארת בנפרד.":
            "ברשימות, השורה השלישית חוזרת לקו המספר. כיבוי הזחת שורה שנייה בסגנון משאיר את הזחת Word.";
    }
    readonly ComboBox align=FlagBox(),indent=FlagBox(),center=FlagBox(),bold=Options("ברירת מחדל","מילה ראשונה","כבוי","שתי מילים","שלוש מילים","עד נקודה או נקודתיים");
    bool filling;
    internal bool SaveToDocument;
    internal StyleMap Result(){
        var map=new StyleMap();
        foreach(var e in catalog.Values)if(!e.Rule.Empty)map.Add(e.Rule.Copy());
        return map;
    }
    static ComboBox Options(params string[] labels){
        var box=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Dock=DockStyle.Fill};
        box.Items.AddRange(labels);box.SelectedIndex=0;return box;
    }
    static ComboBox FlagBox(){return Options("ברירת מחדל","פעיל","כבוי");}
    static Label Caption(string text){return new Label{Text=text,Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleLeft,AutoEllipsis=true};}
    static Button Btn(string title){return new Button{Text=title,AutoSize=true,Padding=new Padding(5,2,5,2),UseVisualStyleBackColor=true};}
    static string TitleOf(string label){
        if(String.Equals(label,"Normal",StringComparison.OrdinalIgnoreCase))return "רגיל";
        if(String.Equals(label,"Footnote Text",StringComparison.OrdinalIgnoreCase))return "טקסט הערת שוליים";
        if(label.StartsWith("heading ",StringComparison.OrdinalIgnoreCase))return "כותרת "+label.Substring(8);
        return label;
    }
    void AddEntry(Snapshot doc,StyleMap rules,string id,bool note,int count){
        string key=StyleMap.Key(id,note);Entry entry;
        if(!catalog.TryGetValue(key,out entry)){
            string label;
            if(!doc.Styles.TryGetValue(id,out label)||String.IsNullOrWhiteSpace(label))label=id;
            var rule=rules.Get(id,note);
            entry=new Entry{Name=TitleOf(label),Rule=rule==null?new StyleRule{Id=id,Note=note}:rule.Copy()};
            catalog.Add(key,entry);
        }
        entry.Count+=count;
    }
    internal StylePicker(Snapshot doc,StyleMap rules){
        foreach(var p in doc.Items){
            AddEntry(doc,rules,p.Style,false,1);
            if(p.NoteCount>0)foreach(var run in p.Runs)if(run.Note!=null)
                foreach(var note in run.Note)AddEntry(doc,rules,note.Style,true,1);
        }
        foreach(string id in doc.Styles.Keys){AddEntry(doc,rules,id,true,0);AddEntry(doc,rules,id,false,0);}
        foreach(var r in rules.Entries.Values)AddEntry(doc,rules,r.Id,r.Note,0);
        Text="רושם  ·  עימוד לפי סגנון פסקה";RightToLeft=RightToLeft.Yes;RightToLeftLayout=true;
        StartPosition=FormStartPosition.CenterParent;MinimizeBox=false;ShowInTaskbar=false;
        Font=new Font("Segoe UI",9.5f);BackColor=Color.White;
        AutoScaleMode=AutoScaleMode.None;
        int unit=Font.Height;
        var area=Screen.FromPoint(System.Windows.Forms.Cursor.Position).WorkingArea;
        ClientSize=new Size(Math.Min(area.Width-60,Math.Max(740,unit*45)),Math.Min(area.Height-90,Math.Max(475,unit*30)));
        MinimumSize=new Size(Math.Min(620,Width),Math.Min(410,Height));
        var root=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3,Padding=new Padding(12)};
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
        root.RowStyles.Add(new RowStyle(SizeType.Absolute,2*unit+6));
        root.RowStyles.Add(new RowStyle(SizeType.Percent,100));root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.Controls.Add(Caption("בחרו אזור וסגנון. ההגדרות כאן קודמות להגדרות הכלליות. המספר בסוגריים מציין כמה פסקאות נמצאו."),0,0);
        var main=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1};
        main.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,42));main.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,58));
        main.RowStyles.Add(new RowStyle(SizeType.Percent,100));root.Controls.Add(main,0,1);
        var source=new TableLayoutPanel{Dock=DockStyle.Fill,RowCount=5,ColumnCount=1,Padding=new Padding(3)};
        source.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
        for(int i=0;i<5;i++)source.RowStyles.Add(new RowStyle(i==3?SizeType.Percent:SizeType.Absolute,i==3?100:i==1?unit+6:unit+17));
        story.AccessibleName="אזור במסמך";
        source.Controls.Add(story,0,0);source.Controls.Add(Caption("חיפוש סגנון"),0,1);source.Controls.Add(query,0,2);
        source.Controls.Add(list,0,3);source.Controls.Add(all,0,4);main.Controls.Add(source,0,0);
        var editor=new TableLayoutPanel{Dock=DockStyle.Fill,RowCount=9,ColumnCount=2,Padding=new Padding(5),AutoScroll=true};
        editor.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,45));editor.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,55));
        for(int i=0;i<9;i++)editor.RowStyles.Add(new RowStyle(SizeType.Absolute,i==8?unit*4:unit+19));
        editor.Controls.Add(chosen,0,0);editor.SetColumnSpan(chosen,2);
        string[] labels={"מספר טורים","יישור הטורים","דיבור מתחיל","הזחת שורה שנייה","מרכוז שורה אחרונה","סידור הערות"};
        ComboBox[] boxes={cols,align,bold,indent,center,special};
        for(int i=0;i<boxes.Length;i++){
            boxes[i].AccessibleName=labels[i];editor.Controls.Add(boxes[i]==special?specialLabel:Caption(labels[i]),0,i+1);
            editor.Controls.Add(boxes[i],1,i+1);boxes[i].SelectedIndexChanged+=delegate{CaptureRule();};
        }
        var reset=Btn("איפוס הסגנון");editor.Controls.Add(reset,0,7);editor.SetColumnSpan(reset,2);
        reset.Click+=delegate{
            filling=true;
            foreach(var box in boxes)box.SelectedIndex=0;
            filling=false;CaptureRule();
        };
        editor.Controls.Add(hint,0,8);editor.SetColumnSpan(hint,2);main.Controls.Add(editor,1,0);
        var actions=new FlowLayoutPanel{Dock=DockStyle.Fill,AutoSize=true,WrapContents=true};
        var ok=Btn("החלה בתצוגה");var save=Btn("החלה ושמירה במסמך");var cancel=Btn("ביטול");
        ok.DialogResult=DialogResult.OK;cancel.DialogResult=DialogResult.Cancel;
        save.Click+=delegate{SaveToDocument=true;DialogResult=DialogResult.OK;};
        actions.Controls.AddRange(new Control[]{ok,save,cancel});root.Controls.Add(actions,0,2);Controls.Add(root);
        AcceptButton=ok;CancelButton=cancel;
        list.SelectedIndexChanged+=delegate{ShowRule();};
        query.TextChanged+=delegate{Filter();};story.SelectedIndexChanged+=delegate{query.Clear();Filter();};
        all.CheckedChanged+=delegate{Filter();};Filter();
    }
    void Filter(){
        bool note=story.SelectedIndex==1;
        string text=query.Text.Trim();
        var previous=list.SelectedItem as Entry;
        list.BeginUpdate();filling=true;
        try{
            list.Items.Clear();
            foreach(var entry in catalog.Values.Where(e=>e.Rule.Note==note&&(all.Checked||e.Count>0||!e.Rule.Empty))
                    .Where(e=>e.Name.IndexOf(text,StringComparison.CurrentCultureIgnoreCase)>=0||
                        e.Rule.Id.IndexOf(text,StringComparison.OrdinalIgnoreCase)>=0)
                    .OrderByDescending(e=>e.Count).ThenBy(e=>e.Name))
                list.Items.Add(entry);
            if(list.Items.Count>0)list.SelectedIndex=previous==null?0:Math.Max(0,list.Items.IndexOf(previous));
        }finally{filling=false;list.EndUpdate();}
        ShowRule();
    }
    void ShowRule(){
        if(filling)return;
        Entry entry=list.SelectedItem as Entry;
        chosen.Text=entry==null?"לא נמצאו סגנונות באזור זה":entry.Name+"  ·  "+entry.Rule.Id;
        filling=true;
        try{
            var r=entry==null?new StyleRule():entry.Rule;
            ContextFields(story.SelectedIndex==1);
            special.SelectedIndex=r.Note?r.RunIn:r.ListIndent;
            cols.SelectedIndex=r.Columns;align.SelectedIndex=r.Align;center.SelectedIndex=r.Center;
            indent.SelectedIndex=r.Indent;bold.SelectedIndex=r.Bold;
            foreach(var box in new[]{cols,align,bold,indent,center,special})box.Enabled=entry!=null;
            special.Enabled=entry!=null&&(r.Note||r.Indent!=2);
        }finally{filling=false;}
    }
    void CaptureRule(){
        if(filling || list.SelectedIndex<0)return;
        var entry=(Entry)list.SelectedItem;var r=entry.Rule;
        r.Columns=cols.SelectedIndex;r.Align=align.SelectedIndex;r.Center=center.SelectedIndex;
        r.RunIn=r.Note?special.SelectedIndex:0;
        r.ListIndent=r.Note?0:special.SelectedIndex;
        r.Bold=bold.SelectedIndex;r.Indent=indent.SelectedIndex;
        special.Enabled=r.Note||r.Indent!=2;
        filling=true;
        try{list.Items[list.SelectedIndex]=entry;}finally{filling=false;}
    }
}

public partial class Pane {
    StyleMap rules=new StyleMap();
    internal void StyleSettings(){
        if(working)return;
        if(running!=null||waiting!=null){pendingCommand=5;status.Text="קורא סגנונות…";return;}
        if(latest==null){Notice("אין תצוגה זמינה. שמרו את המסמך או בחרו בעדכון חי ורעננו.");return;}
        bool apply=false,save=false;
        working=true;
        try{
            using(var editor=new StylePicker(latest,rules)){
                if(editor.ShowDialog(this)==DialogResult.OK){
                    rules=editor.Result();apply=true;save=editor.SaveToDocument;
                }
            }
        }finally{working=false;}
        if(apply){Queue(latest);UpdateChrome();if(save)SaveProfile();}
    }
}
}
