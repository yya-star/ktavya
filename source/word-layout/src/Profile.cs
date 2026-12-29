using System;
using System.IO;
using System.Linq;
using System.Xml;
using System.Xml.Linq;
using System.Windows.Forms;

namespace Roshem.Word {
// Settings are per document, not global. No file name, author, text or printer data is persisted.
internal sealed class LayoutProfile {
    internal const string NamespaceUri="urn:roshem:word:layout:v1";
    internal int Columns,Threshold;
    internal bool Align,Indent,Center,Bold,Continuous;
    internal PageOptions Options=new PageOptions();
    internal StyleMap Styles=new StyleMap();
    internal string Encode(){
        return new XElement(XName.Get("layout",NamespaceUri),
            new XAttribute("version",Styles.Entries.Count>0?2:1),new XAttribute("columns",Columns),
            new XAttribute("fromLevel",Threshold),new XAttribute("align",Align),
            new XAttribute("secondIndent",Indent),new XAttribute("centerLast",Center),
            new XAttribute("boldLead",Bold),Continuous?new XAttribute("runIn",true):null,Options.Attributes(),Styles.Encode()).ToString(SaveOptions.DisableFormatting);
    }
    static int Number(XElement node,string name,int max){
        int n;if(!int.TryParse((string)node.Attribute(name),out n)||n<1||n>max)
            throw new InvalidDataException("ערך חסר או לא תקין בהגדרות העימוד.");
        return n;
    }
    static bool Flag(XElement node,string name){
        bool enabled;if(!bool.TryParse((string)node.Attribute(name),out enabled))
            throw new InvalidDataException("הגדרת עימוד אינה תקינה.");
        return enabled;
    }
    internal static LayoutProfile Decode(string xml){
        XElement x;
        using(var input=new StringReader(xml))
        using(var reader=XmlReader.Create(input,new XmlReaderSettings{
            XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit,MaxCharactersInDocument=4194304
        }))x=XElement.Load(reader);
        string version=(string)x.Attribute("version");
        if(x.Name!=XName.Get("layout",NamespaceUri)||(version!="1"&&version!="2")||(version=="1"&&x.HasElements))
            throw new InvalidDataException("מבנה הגדרות העימוד אינו נתמך בגרסה זו.");
        return new LayoutProfile{Options=PageOptions.Read(x),Styles=StyleMap.Decode(x),Continuous=x.Attribute("runIn")==null?PageOptions.Early(x):Flag(x,"runIn"),Columns=Number(x,"columns",3),Threshold=Number(x,"fromLevel",4),
            Align=Flag(x,"align"),Indent=Flag(x,"secondIndent"),Center=Flag(x,"centerLast"),Bold=Flag(x,"boldLead")};
    }
    static object Find(object document){
        dynamic doc=document;
        dynamic parts=doc.CustomXMLParts.SelectByNamespace(NamespaceUri);
        int count=(int)parts.Count;
        if(count>1)throw new InvalidDataException("נמצאו כמה עותקים של הגדרות רושם. לא בוצעה כתיבה.");
        if(count==0)return null;
        return (object)parts[1];
    }
    internal static LayoutProfile Read(object document){
        dynamic part=Find(document);
        if(part==null)return null;
        return Decode((string)part.XML);
    }
    internal void Put(object document){
        dynamic doc=document;
        dynamic part=Find(document);
        string xml=Encode(),old=null;
        if(part!=null){
            old=(string)part.XML;
            if(Decode(old).Encode()==xml && old.Contains("flushLists=") && old.Contains("centerHeadings=") && old.Contains("noteCols=") && old.Contains("separator="))return;
        }
        try{
            if(old==null)part=doc.CustomXMLParts.Add(xml);
            else if(!(bool)part.LoadXML(xml))throw new InvalidOperationException("Word דחה את עדכון ההגדרות.");
            var check=Read(document);
            if(check==null||check.Encode()!=xml)throw new InvalidDataException("לא ניתן לאמת את הגדרות העימוד.");
        }catch{
            if(part!=null)try{if(old==null)part.Delete();else part.LoadXML(old);}catch{}
            throw;
        }
    }
}
// Snapshots are replaced atomically by the pane. Old XML omits these attributes.
internal sealed class PageOptions {
    internal int PageWidth=210,PageHeight=297,Side=17,Top=17,Gap=7,Lead=1;
    internal bool Ladder;
    // 0 = Word hanging indent, 1 = text start, 2 = second word.
    internal int ListIndent=1;
    internal bool FillPage=true,FlushLists=true,CenterHeadings=true;
    // 0 inherits, 1 enabled, 2 disabled. Explicit document choices take precedence.
    internal int NoteCols=2,NoteAlign,NoteIndent=2,NoteCenter,Separator=3;
    // Notes stand at the bottom of the page. Otherwise they follow the text of a short page.
    internal bool NotesAtFoot=true;
    // The least gap between body paragraphs, in points.
    internal int ParaGap;
    // Paragraph spacing and exact line height as Word shows them. Otherwise the space after
    // a paragraph and the space before the next one add up, and a line is never cut short.
    internal bool WordSpacing=true;
    // Lines stand level across the columns, see LineGrid. Also in layouts saved before it.
    internal bool LineGrid=true;
    internal NumberStyle Numbers=new NumberStyle();
    // Never changed in place: a new choice replaces the object.
    internal RunningHead Head=new RunningHead();
    internal TitleSet Titles=new TitleSet();
    internal PageOptions Copy(){return (PageOptions)MemberwiseClone();}
    // Choices that follow the document, with the values of this document.
    internal PageOptions For(Snapshot doc){
        var numbers=Numbers.For(doc);
        if(Object.ReferenceEquals(numbers,Numbers))return this;
        var copy=Copy();copy.Numbers=numbers;return copy;
    }
    internal static PageOptions Defaults(){return new PageOptions();}
    internal static int Pixels(int mm,int dpi){return (int)Math.Round(mm*dpi/25.4);}
    internal bool Fits(System.Drawing.Printing.PaperSize paper){
        return Math.Abs(paper.Width-Pixels(PageWidth,100))<=2&&Math.Abs(paper.Height-Pixels(PageHeight,100))<=2;
    }
    internal bool Same(PageOptions p){
        return p!=null && PageWidth==p.PageWidth && PageHeight==p.PageHeight && Side==p.Side &&
            FillPage==p.FillPage && FlushLists==p.FlushLists && CenterHeadings==p.CenterHeadings && Top==p.Top && Gap==p.Gap && Lead==p.Lead && ListIndent==p.ListIndent && Ladder==p.Ladder && NoteCols==p.NoteCols &&
            NoteAlign==p.NoteAlign && NoteCenter==p.NoteCenter && NoteIndent==p.NoteIndent && Separator==p.Separator && NotesAtFoot==p.NotesAtFoot && ParaGap==p.ParaGap && WordSpacing==p.WordSpacing && LineGrid==p.LineGrid && Numbers.Key==p.Numbers.Key &&
            Head.Key==p.Head.Key && Titles.Key==p.Titles.Key;
    }
    internal XAttribute[] Attributes(){
        return Head.Attributes().Concat(Titles.Attributes()).Concat(Numbers.Attributes()).Concat(new[]{new XAttribute("pageW",PageWidth),new XAttribute("pageH",PageHeight),
            new XAttribute("marginX",Side),new XAttribute("marginY",Top),new XAttribute("gutter",Gap),
            new XAttribute("leadMode",Lead),new XAttribute("listIndent",ListIndent),new XAttribute("ladder",Ladder),
            new XAttribute("fillPage",FillPage),new XAttribute("flushLists",FlushLists),new XAttribute("centerHeadings",CenterHeadings),
            new XAttribute("noteCols",NoteCols),new XAttribute("noteAlign",NoteAlign),new XAttribute("noteIndent",NoteIndent),
            new XAttribute("noteCenter",NoteCenter),new XAttribute("separator",Separator),new XAttribute("notesAtFoot",NotesAtFoot),new XAttribute("paraGap",ParaGap),
            new XAttribute("wordSpacing",WordSpacing),new XAttribute("lineGrid",LineGrid)}).ToArray();
    }
    internal static int ReadInt(XElement x,string key,int fallback,int min,int max){
        if(x.Attribute(key)==null)return fallback;
        int n;
        if(!int.TryParse((string)x.Attribute(key),out n)||n<min||n>max)
            throw new InvalidDataException("ערך מחוץ לטווח בהגדרות העמוד");
        return n;
    }
    // Saved before the present note defaults. A value equal to the default of that time was
    // never a choice, so it follows the present one. Anything else stays.
    internal static bool Early(XElement x){return x.Attribute("notesAtFoot")==null;}
    internal static PageOptions Read(XElement x){
        var p=new PageOptions{
            PageWidth=ReadInt(x,"pageW",210,130,240),PageHeight=ReadInt(x,"pageH",297,180,330),
            Side=ReadInt(x,"marginX",17,8,30),Top=ReadInt(x,"marginY",17,12,35),
            Gap=ReadInt(x,"gutter",7,3,14),Lead=ReadInt(x,"leadMode",1,1,4),
            ListIndent=ReadInt(x,"listIndent",1,0,2),
            // Profiles saved before this option existed keep their earlier pagination.
            FillPage=(bool?)x.Attribute("fillPage")??false,
            FlushLists=x.Attribute("flushLists")==null||(bool)x.Attribute("flushLists"),
            CenterHeadings=x.Attribute("centerHeadings")==null||(bool)x.Attribute("centerHeadings"),
            NoteCols=ReadInt(x,"noteCols",2,0,3),NoteAlign=ReadInt(x,"noteAlign",0,0,2),
            NoteIndent=ReadInt(x,"noteIndent",2,0,2),NoteCenter=ReadInt(x,"noteCenter",0,0,2),
            Separator=ReadInt(x,"separator",3,0,7),Ladder=(bool?)x.Attribute("ladder")??false,Head=RunningHead.Read(x),
            NotesAtFoot=(bool?)x.Attribute("notesAtFoot")??true,Titles=TitleSet.Read(x),
            ParaGap=ReadInt(x,"paraGap",0,0,40),WordSpacing=(bool?)x.Attribute("wordSpacing")??false,LineGrid=(bool?)x.Attribute("lineGrid")??true,Numbers=NumberStyle.Read(x)};
        if(Early(x)&&p.NoteIndent==0)p.NoteIndent=2;
        if(p.PageWidth>p.PageHeight||p.PageWidth-2*p.Side-2*p.Gap<66)
            throw new InvalidDataException("בחרו דף לאורך והקטינו את השוליים או את המרווח בין הטורים.");
        return p;
    }
}
public partial class Pane {
    PageOptions options=PageOptions.Defaults();
    bool restoring,profileChecked;
    object BoundDocument(){
        dynamic win=Connect.App.ActiveWindow;
        if((int)win.Hwnd!=windowId)throw new InvalidOperationException("חזרו לחלון המסמך שבו נפתחה החלונית.");
        return (object)win.Document;
    }
    LayoutProfile Settings(){
        return new LayoutProfile{Options=options,Styles=rules,Continuous=continuous,Columns=DesignWindow.ColumnValues[columns.SelectedIndex],Threshold=threshold.SelectedIndex+1,
            Align=align.Checked,Indent=indent.Checked,Center=center.Checked,Bold=bold.Checked};
    }
    void Take(LayoutProfile p){
        restoring=true;
        try{
            options=p.Options;rules=p.Styles;continuous=p.Continuous;
            columns.SelectedIndex=Array.IndexOf(DesignWindow.ColumnValues,p.Columns);
            threshold.SelectedIndex=p.Threshold-1;
            indent.Checked=p.Indent;center.Checked=p.Center;
            align.Checked=p.Align;bold.Checked=p.Bold;
        }finally{restoring=false;}
    }
    void RestoreProfile(bool manual){
        if(working)return;
        try{
            LayoutProfile p=LayoutProfile.Read(BoundDocument());
            if(p==null){plainDocument=true;if(manual)Notice("במסמך זה אין הגדרות עימוד שמורות.");return;}
            Take(p);UpdateChrome();if(manual)Queue(latest);
        }catch(Exception ex){Notice("לא ניתן לטעון את ההגדרות מהמסמך.\n"+ex.Message,true);}
    }
    void SaveProfile(){
        if(working)return;
        try{
            object target=BoundDocument();dynamic doc=target;
            string name=(string)doc.Name,ext=Path.GetExtension(name).ToLowerInvariant();
            if((bool)doc.ReadOnly)throw new InvalidOperationException("המסמך לקריאה בלבד. שמרו עותק ניתן לעריכה.");
            if(String.IsNullOrEmpty((string)doc.Path)||(ext!=".docx"&&ext!=".docm"))
                throw new InvalidOperationException("שמרו תחילה את המסמך כקובץ DOCX או DOCM.");
            if(!(bool)doc.Saved && !Confirm("שמירת העימוד בקובץ "+name+" תשמור גם את השינויים שערכתם במסמך. להמשיך?"))return;
            if(!Object.ReferenceEquals(BoundDocument(),target))throw new InvalidOperationException("המסמך הפעיל הוחלף.");
            LayoutProfile p=Settings();
            p.Put(target);
            doc.Save();
            LayoutProfile after=LayoutProfile.Read(target);
            if(!(bool)doc.Saved||after==null||after.Encode()!=p.Encode())
                throw new IOException("לא ניתן לאמת את השמירה. בדקו את מצב הקובץ ב־Word.");
            ReadWord(true);
            Notice("הגדרות העימוד נשמרו בתוך "+name+". הן ייטענו בפתיחה הבאה של חלונית רושם.");
        }catch(Exception e){Notice("שמירת העימוד לא הושלמה.\n"+e.Message,true);}
    }
}
}
