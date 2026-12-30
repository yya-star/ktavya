using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Text;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Threading;
using System.Xml;
using System.Xml.Linq;
using System.IO;
namespace Roshem.Word {
internal sealed class Face {
    internal string Name="David";
    internal float Pt=12;
    internal FontStyle Flags;
    internal int Color;
    internal bool Super;
    internal Face Copy(){return (Face)MemberwiseClone();}
    internal string Key{get{return Name+"|"+Pt+"|"+(int)Flags+"|"+Color+"|"+Super;}}
}
internal sealed class Run {
    internal string Text;
    internal Face Face;
    internal int Label;
    internal List<Para> Note;
    internal Run(string s,Face f){Text=s;Face=f;}
}
internal sealed class Para {
    internal List<Run> Runs=new List<Run>();
    internal int Level=10,Section;
    internal string ListLabel;
    internal bool ListTab;
    internal Face ListFace;
    internal string Style="",Align="right",Text,Key;
    internal float Before,After,First,Left,Right,Leading=1,MinLine;
    internal bool Rtl=true;
    internal Face Default;
    internal bool? KeepNext;
    internal bool Keep,Widow=true,PageBefore,Composite;
    // An exact line height, and no space next to paragraphs of the same style.
    internal bool Exact,Contextual;
    internal int HintIndent,HintCenter;
    // Rules of a page header or footer paragraph, see RuleArt.
    internal int RuleAbove,RuleBelow;
    // Ornament behind a ready-made running header, see TitleArt.
    internal int Art,Tone;
    internal int NoteCount;
    internal Para Presentation(bool flush,bool heading){
        if(!flush&&!heading)return this;
        var copy=(Para)MemberwiseClone();
        if(flush){
            if(Rtl)copy.Right=0;else copy.Left=0;
            copy.First=0;copy.ListTab=false;
        }
        if(heading){copy.Align="center";copy.Left=copy.Right=copy.First=0;}
        return copy;
    }
    internal float Em{get{return Math.Max(Default.Pt,Runs.Count==0?0:Runs.Max(r=>r.Face.Pt))*96/72;}}
    internal Para Spaced(float before,float after){
        if(before==Before&&after==After)return this;
        var copy=(Para)MemberwiseClone();copy.Before=before;copy.After=after;return copy;
    }
    // Room for the ornament of a heading, see TitleArt.
    internal Para Framed(){
        var copy=(Para)MemberwiseClone();
        float em=Em;
        copy.Before=Math.Max(Before,TitleArt.Room*em);copy.After=Math.Max(After,TitleArt.Room*em);
        copy.Left=Math.Max(Left,TitleArt.Side*em);copy.Right=Math.Max(Right,TitleArt.Side*em);
        return copy;
    }
    internal void Seal(){
        var value=new StringBuilder();
        var key=new StringBuilder(String.Join("|",new object[]{Section,ListLabel,ListTab,ListFace==null?"":ListFace.Key,Style,Level,Align,Before,After,First,Left,Right,Leading,MinLine,Rtl,KeepNext,Keep,Widow,PageBefore,HintIndent,HintCenter,Exact,Contextual,Default.Key}));
        foreach(Run r in Runs){
            value.Append(r.Text);
            key.Append('|').Append(r.Face.Key).Append(':').Append(r.Text.Length).Append(':').Append(r.Text);
            if(r.Note!=null){NoteCount++;foreach(Para p in r.Note)key.Append('#').Append(p.Key.Length).Append(':').Append(p.Key);}
        }
        Text=value.ToString();Key=key.ToString();
    }
}
internal sealed class NeedFull:Exception {}
internal sealed partial class Snapshot {
    internal readonly string Text;
    internal readonly Para[] Items;
    internal readonly bool Exact;

    internal string Warning="";
    internal PageStories Stories=new PageStories();
    internal bool FullOnly;
    internal int Missing;
    // The footnote numbering of Word, and whether its paragraph spacing adds up.
    internal string NoteFormat="";
    internal int NoteStart=1;
    internal bool AddSpacing;
    // The paragraph number in Word of each item, for documents whose text positions differ.
    internal int[] Numbers;
    internal int WordParagraphs;
    internal Dictionary<string,string> Styles=new Dictionary<string,string>(StringComparer.Ordinal);
    internal Snapshot(string text,Para[] items,bool exact){
        Text=text;Items=items;Exact=exact;
    }
    static int Begin(string s,int p){return p<=0?0:s.LastIndexOf('\r',Math.Min(p,s.Length)-1)+1;}
    static int After(string s,int p){int n=s.IndexOf('\r',Math.Min(s.Length,p));return n<0?s.Length:n+1;}
    internal bool Window(int caret,int length,out int lo,out int hi){
        lo=hi=0;
        int delta=length-Text.Length;
        if(!Exact||caret<0||caret>length||Math.Abs(delta)>16000)return false;
        int left=Math.Max(0,caret-Math.Max(0,delta)-1000);
        int right=Math.Min(Text.Length,caret+Math.Max(0,-delta)+1000);
        lo=Begin(Text,left);hi=After(Text,right);
        return hi-lo>=1 && hi-lo+delta>0 && hi-lo+delta<=32000 && (lo>0||hi<Text.Length);
    }
    internal bool Anchored(int lo,int hi,string patch){
        if(patch.Length==0||patch[patch.Length-1]!='\r'||patch.IndexOf('\a')>=0)return false;
        int k=Math.Min(64,Math.Min(hi-lo,patch.Length));
        return (lo==0||WordMarkup.SameText(patch,0,Text,lo,k))
            &&(hi==Text.Length||WordMarkup.SameText(patch,patch.Length-k,Text,hi-k,k));
    }
    internal Snapshot Splice(int lo,int hi,Snapshot part){
        if(!part.Exact || part.Missing!=0 || Missing!=0 || !Anchored(lo,hi,part.Text))throw new NeedFull();
        int first=0,last=0;
        for(int j=0;j<hi;j++)if(Text[j]=='\r'){last++;if(j<lo)first++;}
        Para[] result=new Para[Items.Length-last+first+part.Items.Length];
        Array.Copy(Items,result,first);
        Array.Copy(part.Items,0,result,first,part.Items.Length);
        Array.Copy(Items,last,result,first+part.Items.Length,Items.Length-last);
        var joined=new Snapshot(Text.Substring(0,lo)+part.Text+Text.Substring(hi),result,true){NoteFormat=NoteFormat,NoteStart=NoteStart,AddSpacing=AddSpacing};
        joined.Styles=new Dictionary<string,string>(Styles,StringComparer.Ordinal);
        foreach(var item in part.Styles)joined.Styles[item.Key]=item.Value;
        return joined;
    }
    internal bool Equivalent(Snapshot other){
        if(other==null||Stories.Key!=other.Stories.Key||Warning!=other.Warning||FullOnly!=other.FullOnly||Text!=other.Text||Items.Length!=other.Items.Length||other.Exact!=Exact||other.Missing!=Missing||
            NoteFormat!=other.NoteFormat||NoteStart!=other.NoteStart||AddSpacing!=other.AddSpacing||WordParagraphs!=other.WordParagraphs)return false;
        if(Styles.Count!=other.Styles.Count)return false;
        foreach(var pair in Styles){
            string label;if(!other.Styles.TryGetValue(pair.Key,out label)||label!=pair.Value)return false;
        }
        for(int i=0;i<Items.Length;i++)if(Items[i].Key!=other.Items[i].Key)return false;
        return true;
    }
}
// Flat OPC supplied by Word. Only document, styles, theme and footnotes are read.
internal sealed partial class WordMarkup {
    static readonly XNamespace w="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    static readonly XNamespace a="http://schemas.openxmlformats.org/drawingml/2006/main";
    readonly Dictionary<string,XElement> styles=new Dictionary<string,XElement>();
    readonly Dictionary<string,List<Para>> notes=new Dictionary<string,List<Para>>();
    readonly Dictionary<string,string> theme=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    string normal="Normal";
    XElement defaults;
    int missing;
    static string Attr(XElement x,string name){return x==null?null:(string)x.Attribute(w+name);}
    static string Val(XElement x,string name){return x==null?null:Attr(x.Element(w+name),"val");}
    static int Num(string s,int fallback){int v;return Int32.TryParse(s,out v)?v:fallback;}
    static bool On(XElement e){string s=Attr(e,"val");return e!=null && s!="false" && s!="0" && s!="off";}
    static bool Hebrew(string s){foreach(char c in s)if(c>='\u0590'&&c<='\u08ff')return true;return false;}
    IEnumerable<XElement> Chain(string id){
        var seen=new HashSet<string>();var path=new Stack<XElement>();
        XElement st;
        while(id!=null && seen.Add(id) && styles.TryGetValue(id,out st)){path.Push(st);id=Val(st,"basedOn");}
        return path;
    }
    static void Flag(Face f,XElement e,FontStyle bit){
        if(e==null)return;
        if(On(e)&&Attr(e,"val")!="none")f.Flags|=bit;else f.Flags&=~bit;
    }
    void Look(Face f,XElement r,bool cs){
        if(r==null)return;
        var fonts=r.Element(w+"rFonts");
        string family=cs?Attr(fonts,"cs"):Attr(fonts,"ascii")??Attr(fonts,"hAnsi"),themed;
        string code=cs?Attr(fonts,"cstheme")??Attr(fonts,"csTheme"):Attr(fonts,"asciiTheme")??Attr(fonts,"hAnsiTheme");
        // A theme reference wins over a name written next to it.
        if(code!=null&&theme.TryGetValue(code,out themed))family=themed;
        if(!String.IsNullOrWhiteSpace(family))f.Name=family;
        // Word keeps separate settings for the two scripts; one never fills in for the other.
        string size=Val(r,cs?"szCs":"sz");
        if(size!=null)f.Pt=Math.Max(1,Math.Min(240,Num(size,24)*0.5f));
        Flag(f,r.Element(w+(cs?"bCs":"b")),FontStyle.Bold);
        Flag(f,r.Element(w+(cs?"iCs":"i")),FontStyle.Italic);
        Flag(f,r.Element(w+"u"),FontStyle.Underline);Flag(f,r.Element(w+"strike"),FontStyle.Strikeout);
        int rgb;string color=Val(r,"color");
        if(color=="auto")f.Color=0;
        else if(Int32.TryParse(color,NumberStyles.HexNumber,CultureInfo.InvariantCulture,out rgb))f.Color=rgb;
        if(Val(r,"vertAlign")!=null)f.Super=Val(r,"vertAlign")=="superscript";
    }
    // The mark on the text decides which script settings apply, not its letters.
    static void Script(XElement r,ref bool rtl,ref bool complex){
        if(r==null)return;
        if(r.Element(w+"rtl")!=null)rtl=On(r.Element(w+"rtl"));
        if(r.Element(w+"cs")!=null)complex=On(r.Element(w+"cs"));
    }
    static bool Flagged(XElement e,string name){string s=Attr(e,name);return s!=null&&s!="0"&&s!="false"&&s!="off";}
    static void ParagraphLook(Para p,XElement pr){
        if(pr==null)return;
        if(pr.Element(w+"bidi")!=null)p.Rtl=On(pr.Element(w+"bidi"));
        p.Align=Val(pr,"jc")??p.Align;
        if(pr.Element(w+"keepNext")!=null)p.KeepNext=On(pr.Element(w+"keepNext"));
        if(pr.Element(w+"keepLines")!=null)p.Keep=On(pr.Element(w+"keepLines"));
        if(pr.Element(w+"widowControl")!=null)p.Widow=On(pr.Element(w+"widowControl"));
        if(pr.Element(w+"pageBreakBefore")!=null)p.PageBefore=On(pr.Element(w+"pageBreakBefore"));
        if(Val(pr,"outlineLvl")!=null)p.Level=Math.Max(1,Math.Min(10,Num(Val(pr,"outlineLvl"),9)+1));
        XElement s=pr.Element(w+"spacing"),i=pr.Element(w+"ind");
        if(Attr(s,"before")!=null)p.Before=Num(Attr(s,"before"),0)/15f;
        if(Attr(s,"after")!=null)p.After=Num(Attr(s,"after"),0)/15f;
        // Automatic spacing, as in text pasted from a web page, is 14 points.
        if(s!=null&&Flagged(s,"beforeAutospacing"))p.Before=280/15f;
        if(s!=null&&Flagged(s,"afterAutospacing"))p.After=280/15f;
        if(pr.Element(w+"contextualSpacing")!=null)p.Contextual=On(pr.Element(w+"contextualSpacing"));
        if(Attr(s,"line")!=null){
            int n=Num(Attr(s,"line"),240);
            bool auto=Attr(s,"lineRule")==null || Attr(s,"lineRule")=="auto";
            p.Leading=auto?Math.Max(.8f,n/240f):1;p.MinLine=auto?0:n/15f;p.Exact=Attr(s,"lineRule")=="exact";
        }
        if(Attr(i,"left")!=null)p.Left=Num(Attr(i,"left"),0)/15f;
        if(Attr(i,"right")!=null)p.Right=Num(Attr(i,"right"),0)/15f;
        if(Attr(i,"start")!=null)p.Left=Num(Attr(i,"start"),0)/15f;
        if(Attr(i,"end")!=null)p.Right=Num(Attr(i,"end"),0)/15f;
        if(Attr(i,"firstLine")!=null)p.First=Num(Attr(i,"firstLine"),0)/15f;
        if(Attr(i,"hanging")!=null)p.First=-Num(Attr(i,"hanging"),0)/15f;
    }
    Para ReadPara(XElement node,bool note,int sectionIndex=0){
        var p=new Para{Section=sectionIndex,Align="left"};bool hidden=false;XElement pp=node.Element(w+"pPr");
        p.Style=Val(pp,"pStyle")??normal;
        // What Word uses when the document says nothing.
        Face heb=new Face{Name="Times New Roman",Pt=10},latin=heb.Copy();
        bool rtl=false,complex=false;
        if(defaults!=null){
            XElement root=defaults.Element(w+"rPrDefault");
            if(root!=null){Script(root.Element(w+"rPr"),ref rtl,ref complex);Look(heb,root.Element(w+"rPr"),true);Look(latin,root.Element(w+"rPr"),false);}
            root=defaults.Element(w+"pPrDefault");if(root!=null)ParagraphLook(p,root.Element(w+"pPr"));
        }
        string listId=null;int listLevel=-1;
        foreach(XElement st in Chain(p.Style)){
            if(!note)ListProperties(st.Element(w+"pPr"),ref listId,ref listLevel);
            ParagraphLook(p,st.Element(w+"pPr"));Script(st.Element(w+"rPr"),ref rtl,ref complex);Look(heb,st.Element(w+"rPr"),true);Look(latin,st.Element(w+"rPr"),false);Hidden(st.Element(w+"rPr"),ref hidden);
            string name=Val(st,"name")??"";
            if(name.StartsWith("heading ",StringComparison.OrdinalIgnoreCase)&&p.Level==10)p.Level=Num(name.Substring(8),10);
        }
        ParagraphLook(p,pp);p.Default=heb;
        if(!note){
            ListProperties(pp,ref listId,ref listLevel);
            if(listId!=null&&listId!="0")NumberParagraph(p,pp,listId,listLevel);
        }
        Settle(p);
        if(!note)ApplyHint(node,p);
        foreach(var r in node.Descendants(w+"r").Where(x=>x.Ancestors(w+"p").FirstOrDefault()==node&&!Removed(x))){
            XElement rp=r.Element(w+"rPr");
            bool skip=hidden;
            foreach(var st in Chain(Val(rp,"rStyle")))Hidden(st.Element(w+"rPr"),ref skip);
            Hidden(rp,ref skip);
            if(skip)continue;
            bool runRtl=rtl,runComplex=complex;
            foreach(var st in Chain(Val(rp,"rStyle")))Script(st.Element(w+"rPr"),ref runRtl,ref runComplex);
            Script(rp,ref runRtl,ref runComplex);
            bool cs=runRtl||runComplex;
            Face f=(cs?heb:latin).Copy();
            foreach(var st in Chain(Val(rp,"rStyle")))Look(f,st.Element(w+"rPr"),cs);
            Look(f,rp,cs);
            if(!cs&&Hebrew(r.Value)&&!Fonts.HasHebrew(Fonts.Resolve(f.Name)))f.Name=Fonts.Fallback;
            foreach(var e in r.Elements()){
                if(e.Name==w+"t")p.Runs.Add(new Run(e.Value,f));
                else if(e.Name==w+"tab")p.Runs.Add(new Run("\t",f));
                else if(e.Name==w+"br"||e.Name==w+"cr")p.Runs.Add(new Run(!note&&Attr(e,"type")=="page"?"\f":!note&&Attr(e,"type")=="column"?"\u000e":"\v",f));
                else if(e.Name==w+"noBreakHyphen")p.Runs.Add(new Run("\u2011",f));
                else if(e.Name==w+"sym"){var symbol=Symbol(e,f);if(symbol!=null)p.Runs.Add(symbol);}
                else if(!note&&(e.Name==w+"footnoteReference"||Endnotes&&e.Name==w+"endnoteReference")){
                    List<Para> body;
                    if(!notes.TryGetValue((e.Name==w+"endnoteReference"?"e":"")+Attr(e,"id"),out body)){missing++;body=new List<Para>();}
                    Face marker=f.Copy();marker.Super=true;
                    p.Runs.Add(new Run("\u0002",marker){Note=body});
                }
            }
        }
        p.Seal();return p;
    }
    internal Snapshot FromFile(string path,int positions,CancellationToken token){
        var root=new XElement("package");
        using(var input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
        using(var zip=new System.IO.Compression.ZipArchive(input,System.IO.Compression.ZipArchiveMode.Read)){
            LoadHints(zip,root,token);
            var core=new HashSet<string>{"word/document.xml","word/styles.xml","word/theme/theme1.xml","word/footnotes.xml","word/endnotes.xml",
                "word/numbering.xml","word/settings.xml","word/_rels/document.xml.rels"};
            foreach(var entry in zip.Entries){
                string name=entry.FullName;
                if(!core.Contains(name)&&!((name.StartsWith("word/header")||name.StartsWith("word/footer"))&&name.EndsWith(".xml")&&name.LastIndexOf('/')==4))continue;
                token.ThrowIfCancellationRequested();
                using(var stream=entry.Open())
                using(var reader=XmlReader.Create(stream,new XmlReaderSettings{XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit,MaxCharactersInDocument=134217728}))
                    root.Add(new XElement("part",new XAttribute(pkg+"name","/"+name),XElement.Load(reader,LoadOptions.PreserveWhitespace)));
            }
        }
        return Parse(new XDocument(root),null,true,positions,token);
    }
    internal Snapshot Read(string xml,string raw,bool exact,CancellationToken token){
        XDocument x;
        using(var reader=XmlReader.Create(new StringReader(xml),new XmlReaderSettings{XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit}))
            x=XDocument.Load(reader,LoadOptions.PreserveWhitespace);
        return Parse(x,raw,exact,-1,token);
    }
    Snapshot Parse(XDocument x,string raw,bool exact,int positions,CancellationToken token){
        string bidi=(Attr(x.Descendants(w+"themeFontLang").FirstOrDefault(),"bidi")??"").StartsWith("ar",StringComparison.OrdinalIgnoreCase)?"Arab":"Hebr";
        foreach(string kind in new[]{"major","minor"}){
            var fonts=x.Descendants(a+(kind+"Font")).FirstOrDefault();
            if(fonts==null)continue;
            var western=fonts.Element(a+"latin");string latin=western==null?null:(string)western.Attribute("typeface");
            var script=fonts.Elements(a+"font").FirstOrDefault(t=>(string)t.Attribute("script")==bidi);
            string face=script==null?null:(string)script.Attribute("typeface");
            var general=fonts.Element(a+"cs");
            if(String.IsNullOrEmpty(face)&&general!=null)face=(string)general.Attribute("typeface");
            if(!String.IsNullOrEmpty(latin))theme[kind+"Ascii"]=theme[kind+"HAnsi"]=latin;
            theme[kind+"Bidi"]=String.IsNullOrEmpty(face)?"Times New Roman":face;
        }
        defaults=x.Descendants(w+"docDefaults").FirstOrDefault();
        foreach(var st in x.Descendants(w+"style")){
            string id=Attr(st,"styleId");if(id==null)continue;styles[id]=st;
            if(Attr(st,"type")=="paragraph"&&(Attr(st,"default")=="1"||Attr(st,"default")=="true"))normal=id;
        }
        foreach(var n in x.Descendants().Where(e=>e.Name==w+"footnote"||e.Name==w+"endnote")){
            token.ThrowIfCancellationRequested();
            string id=Attr(n,"id");if(id==null||Num(id,-1)<0)continue;
            notes[(n.Name==w+"endnote"?"e":"")+id]=n.Descendants(w+"p").Where(t=>!t.Ancestors(w+"txbxContent").Any()).Select(t=>ReadPara(t,true)).ToList();
        }
        XElement body=x.Descendants(w+"body").FirstOrDefault();
        if(body==null)throw new InvalidDataException("לא נמצא גוף מסמך בנתוני Word");
        ReadHints(x,body);Inspect(body);ReadLists(x);
        var stories=ReadStories(x,body);int sectionIndex=0;
        List<Para> parts=new List<Para>();
        var places=new Dictionary<XElement,int>();var numbers=new List<int>();int total=0;
        Count(body,places,ref total);
        foreach(var n in body.Descendants(w+"p").Where(t=>!t.Ancestors(w+"txbxContent").Any()&&!Removed(t))){
            int place;if(!places.TryGetValue(n,out place))place=-1;
            numbers.Add(place);
            token.ThrowIfCancellationRequested();parts.Add(ReadPara(n,false,sectionIndex));
            if(n.Element(w+"pPr")!=null&&n.Element(w+"pPr").Element(w+"sectPr")!=null)sectionIndex++;
        }
        if(parts.Count==0){parts.Add(ReadPara(new XElement(w+"p"),false));numbers.Add(1);}
        string logical=String.Concat(parts.Select(t=>t.Text+"\r"));
        if(raw!=null && parts.Count>1 && logical.Length==raw.Length+1 && parts.Last().Text.Length==0 && SameText(raw,0,logical,0,raw.Length)){
            parts.RemoveAt(parts.Count-1);numbers.RemoveAt(numbers.Count-1);logical=logical.Substring(0,raw.Length);
        }
        var snapshot=new Snapshot(logical,parts.ToArray(),exact && (raw!=null?logical.Length==raw.Length&&SameText(raw,0,logical,0,raw.Length):positions==logical.Length)){Missing=missing,Warning=String.Join(" · ",warnings),Stories=stories,FullOnly=hasHints||warnings.Count!=0||numbered||stories.Active};
        snapshot.Numbers=numbers.Contains(-1)?null:numbers.ToArray();snapshot.WordParagraphs=total;NoteFormat(x,body,snapshot);
        foreach(var pair in styles)if(Attr(pair.Value,"type")=="paragraph")
            snapshot.Styles[pair.Key]=Val(pair.Value,"name")??pair.Key;
        return snapshot;
    }
}
// The picker, preview, printed pages and PDF call exactly the same vector routine.
internal static class SeparatorArt {
    internal static readonly string[] Names={"קו קצר מימין","קו מלא ועדין","קו כפול מדורג","מעוינים","שרשרת פנינים","פרח ועלים","סלסול קליגרפי","ללא מפריד"};
    internal static int Height(int style){return style==7?7:style<2?15:style==2?18:26;}
    static PointF[] Diamond(float x,float y,float r){
        return new[]{new PointF(x-r,y),new PointF(x,y-r),new PointF(x+r,y),new PointF(x,y+r)};
    }
    internal static void Draw(Graphics g,int style,float left,float right,float y,Color ink){
        if(style==7||right<=left)return;
        var save=g.Save();
        try{
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            float mid=(left+right)*.5f;
            float radius=Math.Min(135,(right-left)*.43f);
            using(var hair=new Pen(ink,.85f))
            using(var thick=new Pen(ink,1.6f))
            using(var brush=new SolidBrush(ink)){
                if(style==0){g.DrawLine(hair,right-Math.Min(138,(right-left)*.35f),y,right,y);return;}
                if(style==1){g.DrawLine(hair,left,y,right,y);return;}
                if(style==2){
                    g.DrawLine(thick,mid-radius,y-2,mid+radius,y-2);
                    g.DrawLine(hair,mid-radius*.72f,y+2,mid+radius*.72f,y+2);return;
                }
                float cut=style==5||style==6?31:19;
                for(int sign=-1;sign<=1;sign+=2){
                    float x=mid+sign*radius;
                    if(radius>cut)g.DrawLine(hair,x,y,mid+sign*cut,y);
                    if(style==3)g.DrawPolygon(hair,Diamond(mid+sign*11,y,2.8f));
                    if(style==4){
                        for(int i=1;i<=2;i++){
                            float r=3-i*.8f;
                            g.FillEllipse(brush,mid+sign*7*i-r,y-r,2*r,2*r);
                        }
                    }
                    if(style==5){
                        g.DrawBezier(hair,mid+sign*8,y,mid+sign*15,y-7,mid+sign*21,y+1,mid+sign*30,y);
                        g.DrawBezier(hair,mid+sign*8,y,mid+sign*15,y+7,mid+sign*21,y-1,mid+sign*30,y);
                    }
                    if(style==6){
                        g.DrawBezier(thick,mid+sign*30,y,mid+sign*18,y,mid+sign*14,y-14*sign,mid+sign*9,y-4*sign);
                        g.DrawBezier(hair,mid+sign*9,y-4*sign,mid+sign*7,y+2*sign,mid+sign*20,y,mid+sign*14,y-4*sign);
                        g.DrawBezier(hair,mid+sign*27,y,mid+sign*20,y+10*sign,mid+sign*6,y+8*sign,mid,y);
                    }
                }
                if(style==3)g.FillPolygon(brush,Diamond(mid,y,5));
                if(style==4)g.DrawEllipse(thick,mid-3.2f,y-3.2f,6.4f,6.4f);
                if(style==5){
                    for(int i=0;i<6;i++){
                        double t=i*Math.PI/3;
                        g.DrawEllipse(hair,mid+(float)Math.Cos(t)*4-2,y+(float)Math.Sin(t)*4-2,4,4);
                    }
                    g.FillEllipse(brush,mid-1.5f,y-1.5f,3,3);
                }
            }
        }finally{g.Restore(save);}
    }
}
internal sealed class Piece {
    internal string Text;
    internal Face Face;
    internal float Width,Height,Base;
    // Text of the other direction, see LineOrder.
    internal bool Space,Marker,NonBreaking,Cross;
    internal int Label;
    internal List<Para> SourceNote;
    internal float Stretch=1;
    internal List<Line> Notes;
    internal int Offset;
}
internal sealed class Line {
    internal readonly List<Piece> Parts=new List<Piece>();
    internal readonly List<Line> Notes=new List<Line>();
    internal int Offset;
    internal float Width,Height,Baseline,Bottom,Pad,Left,Right,Before;
    internal int Seq,Total,BreakBefore,BreakAfter;
    internal bool Last,Wide,Starts,Ends,ListFlow,UseIndent;
    internal int LeadMode;
    internal float After,BandY,BandRight,BandWidth;
    internal int StartNote,Track,Columns,CenterRule;
    internal bool Balance;
    // On the line grid, with the space above the paragraph in whole lines.
    internal bool Grid;
    internal float Skip;
    internal Para Para;
}
internal sealed class Block {
    internal string Key;
    internal List<Line> Lines;
}
internal sealed class Spot {
    internal Line Line;
    internal int Source,Right,Width;
    internal bool ColumnBefore;
    internal float Y,Trim;
    internal Spot(Line line,int off){Line=line;Source=off+line.Offset;}
}
internal sealed class Page {
    internal readonly List<Spot> Items=new List<Spot>();
    internal readonly List<Line> Notes=new List<Line>();
    internal readonly List<Spot> Footer=new List<Spot>();
    internal float NoteHeight,NoteTop;
    internal int NoteBands,NoteAdjusted,NoteGaps;
    internal int Anchor,LogicalWidth,LogicalHeight;
    internal int IndexAt(int cursor){
        int i=Items.Count-1;
        while(i>=0 && Items[i].Source>cursor)i--;
        return i;
    }
    internal bool Matches(Page other){
        if(other==null||LogicalWidth!=other.LogicalWidth||LogicalHeight!=other.LogicalHeight||
            Items.Count!=other.Items.Count||Notes.Count!=other.Notes.Count||
            NoteTop!=other.NoteTop||NoteHeight!=other.NoteHeight||Footer.Count!=other.Footer.Count)return false;
        for(int i=0;i<Footer.Count;i++){
            Spot cur=Footer[i],prior=other.Footer[i];
            if(cur.Line!=prior.Line||cur.Right!=prior.Right||cur.Width!=prior.Width||cur.Y!=prior.Y||cur.Trim!=prior.Trim)return false;
        }
        for(int i=0;i<Items.Count;i++){
            Spot a=Items[i],b=other.Items[i];
            if(a.Line!=b.Line||a.Right!=b.Right||a.Width!=b.Width||a.Y!=b.Y)return false;
        }
        for(int i=0;i<Notes.Count;i++)if(Notes[i]!=other.Notes[i])return false;
        return true;
    }
}
internal sealed partial class Metrics:IDisposable {
    readonly Bitmap surface=new Bitmap(1,1);
    readonly Graphics graphics;
    readonly StringFormat rtl,ltr;
    readonly Dictionary<string,Font> fonts=new Dictionary<string,Font>();
    readonly Dictionary<Font,float> ascents=new Dictionary<Font,float>();
    readonly Dictionary<string,float> widths=new Dictionary<string,float>();
    internal Metrics(){
        graphics=Graphics.FromImage(surface);graphics.TextRenderingHint=TextRenderingHint.AntiAlias;
        rtl=(StringFormat)StringFormat.GenericTypographic.Clone();
        rtl.FormatFlags|=StringFormatFlags.DirectionRightToLeft|StringFormatFlags.NoWrap|StringFormatFlags.MeasureTrailingSpaces;
        ltr=(StringFormat)StringFormat.GenericTypographic.Clone();
        ltr.FormatFlags|=StringFormatFlags.NoWrap|StringFormatFlags.MeasureTrailingSpaces;
    }
    Font FontFor(Face f){
        string key=f.Key;Font font;
        if(!fonts.TryGetValue(key,out font)){
            float px=f.Pt*96f/72f*(f.Super ? .72f : 1f);
            string name=Fonts.Resolve(f.Name);
            try{font=new Font(name,px,f.Flags,GraphicsUnit.Pixel);}
            catch(ArgumentException){font=new Font(FontFamily.GenericSansSerif,px,f.Flags,GraphicsUnit.Pixel);}
            fonts.Add(key,font);
        }
        return font;
    }
    internal Piece Measure(string text,Face f,int off,bool space,int track=0){
        Font font=FontFor(f);float w;
        string key=f.Key+"|"+text;
        if(!widths.TryGetValue(key,out w)){
            w=graphics.MeasureString(text,font,100000,rtl).Width;
            if(widths.Count<24000)widths[key]=w;
        }
        float asc;
        if(!ascents.TryGetValue(font,out asc)){var family=font.FontFamily;asc=font.Size*family.GetCellAscent(font.Style)/family.GetEmHeight(font.Style);ascents[font]=asc;}
        float raise=f.Super?font.Size*.43f:0;
        float stretch=1;
        if(track!=0 && w>0){
            int units=space?3:StringInfo.ParseCombiningCharacters(text).Length;
            // GDI+ keeps Hebrew clusters and diacritics shaped as a unit. Use
            // Roshem's target advance and horizontal fit at the word level.
            stretch=Math.Max(.80f,Math.Min(1.20f,1+units*font.Size*track/(1000f*w)));
        }
        return new Piece{Text=text,Face=f,Width=w*stretch,Stretch=stretch,Space=space,Offset=off,Height=font.GetHeight(graphics)+raise,Base=asc+raise};
    }
        internal static int LeadEnd(string text,int mode){
        if(mode==4){
            for(int k=0;k<text.Length && k<160;k++){
                if(text[k]=='.'||text[k]==':')return k+1;
                if(text[k]=='\v'||text[k]=='\f')break;
            }
            mode=1;
        }
        int pos=0;
        while(mode-->0){
            while(pos<text.Length && Char.IsWhiteSpace(text[pos])){
                if(text[pos]=='\v'||text[pos]=='\f')return pos;
                pos++;
            }
            while(pos<text.Length && !Char.IsWhiteSpace(text[pos]))pos++;
        }
        return pos;
    }
    internal static float Step(float free,float gaps,float em,int letters,int spaces){
        if(gaps<=0 || free<gaps*.5f || letters<4)return 0;
        float step=Math.Min(.04f*em,(free-.2f*gaps)*.92f/(letters+spaces));
        return step<.05f?0:step;
    }
    // Use separate advances only for simple Hebrew clusters. Keep niqqud with the
    // preceding base. Do not decompose mixed-direction runs or shape Arabic by hand.
    void Justify(Line line,float width){
        if(Owner==null||!Owner.Options.Ladder||line.Last||!line.Para.Rtl||
            (line.Para.Align!="both"&&line.Para.Align!="distribute"))return;
        float free=width-line.Right-line.Left-line.Pad-line.Width,natural=0;
        int spaces=0,letters=0;
        foreach(var t in line.Parts)if(t.Space){spaces++;natural+=t.Width;}
        if(natural<=0||free<.5f*natural)return;
        var spans=new Dictionary<Piece,int[]>();
        foreach(var t in line.Parts){
            if(t.Marker||t.SourceNote!=null||t.Space||t.Text.Length<2||t.Text.Any(c=>c<'\u0591'||c>'\u05f4'))continue;
            int[] starts=StringInfo.ParseCombiningCharacters(t.Text);
            if(starts.Length<2)continue;
            spans[t]=starts;letters+=starts.Length;
        }
        float step=Step(free,natural,line.Para.Default.Pt*96/72,letters,spaces);
        if(step==0)return;
        var output=new List<Piece>();
        foreach(var t in line.Parts){
            int[] starts;
            if(!spans.TryGetValue(t,out starts)){output.Add(t);continue;}
            var word=new List<Piece>();
            float total=0;
            for(int i=0;i<starts.Length;i++){
                int end=i+1==starts.Length?t.Text.Length:starts[i+1];
                Piece bit=Measure(t.Text.Substring(starts[i],end-starts[i]),t.Face,t.Offset+starts[i],false);
                total+=bit.Width;word.Add(bit);
            }
            if(total<=0||Math.Abs(total-t.Width)>t.Width*.08f){output.Add(t);continue;}
            float ratio=t.Width/total;
            for(int i=0;i<word.Count;i++){
                Piece bit=word[i];bit.Stretch*=ratio;bit.Width*=ratio;
                if(i+1<word.Count){bit.Width+=step;line.Width+=step;}
                output.Add(bit);
            }
        }
        line.Parts.Clear();line.Parts.AddRange(output);
    }
    // Set while the lines of one paragraph in columns are built.
    LineGrid grid;
    internal static float LineHeight(Para p,float content,bool exact){
        if(p.Exact&&p.MinLine>=3&&exact)return Math.Min(p.MinLine,500);
        return Math.Max(Math.Max(3,content)*Math.Min(p.Leading,3),Math.Min(p.MinLine,500));
    }
    void AddLine(List<Line> result,Line line,bool last,int width){
        line.Last=last;Justify(line,width);
        var p=line.Para;
        line.Before=result.Count==0?Math.Min(120,Math.Max(0,p.Before)):0;
        float extra=last?Math.Min(120,Math.Max(0,p.After)):0;
        if(grid!=null){grid.Place(line,line.Before,extra);result.Add(line);return;}
        float height=LineHeight(p,line.Baseline+line.Bottom,Owner==null||Owner.Options.WordSpacing);
        line.Height=Math.Min(900,line.Before+height+extra);
        line.After=Math.Min(extra,Math.Max(0,line.Height-line.Before-line.Baseline-line.Bottom));
        result.Add(line);
    }
    static Line Begin(Para p,int offset,float width,bool wide,float pad){
        return new Line{Offset=offset,Para=p,Wide=wide,Pad=pad,Left=Math.Min(width*.25f,Math.Max(0,p.Left)),Right=Math.Min(width*.25f,Math.Max(0,p.Right))};
    }
    static void Put(Line line,Piece x){
        line.Baseline=Math.Max(line.Baseline,x.Base);line.Bottom=Math.Max(line.Bottom,x.Height-x.Base);
        line.Width+=x.Width;line.Parts.Add(x);
        if(x.Notes!=null)line.Notes.AddRange(x.Notes);
    }
    internal Book Owner;
    internal List<Line> Styled(Para p,bool note,int startNote,string prefix,CancellationToken token,int track=0){
        StyleRule r=Owner.Rules==null?null:Owner.Rules.Get(p.Style,note);
        bool normal=!note&&p.Level==10;
        var settings=Owner.Options;
        int noteColumns=settings.NoteCols==0?Owner.Cols:settings.NoteCols;
        int cols=r!=null && r.Columns>0?r.Columns:(note?noteColumns:p.Level<Owner.Threshold?1:Owner.Cols);
        bool wide=cols==1 && (note||p.Level<Owner.Threshold);
        int code=r==null?0:r.Bold;
        bool lead=!p.Composite && (code==0?normal&&Owner.Bold:code!=2);
        int leadMode=code==0?Owner.Options.Lead:code==1?1:code-1;
        bool indent=StyleRule.On(r==null?0:r.Indent,note?StyleRule.On(settings.NoteIndent,Owner.Indent):normal&&Owner.Indent);
        bool balance=StyleRule.On(r==null?0:r.Align,note?StyleRule.On(settings.NoteAlign,Owner.Align):Owner.Align);
        bool heading=!note && p.Level<10 && settings.CenterHeadings;
        bool centered=StyleRule.On(r==null?0:r.Center,note?StyleRule.On(settings.NoteCenter,Owner.Center):heading||normal&&Owner.Center);
        int listOverride=r==null||note?0:r.ListIndent;
        if(p.ListLabel!=null && listOverride>0)indent=r.Indent!=2 && listOverride!=3;
        if(p.HintIndent!=0)indent=p.HintIndent==1;
        if(p.HintCenter!=0)centered=p.HintCenter==1;
        bool flush=p.ListLabel!=null && settings.FlushLists && listOverride!=3;
        p=p.Presentation(flush,heading);
        if(!note&&settings.Titles.For(p)!=0)p=p.Framed();
        // Notes are built inside the paragraph that refers to them, each on its own grid.
        var outer=grid;grid=cols>1?(note?Owner.NoteGrid:Owner.BodyGrid):null;
        if(grid!=null&&(!note&&settings.Titles.For(p)!=0||!grid.Suits(p,this,settings.WordSpacing)))grid=null;
        List<Line> lines;
        try{lines=Wrap(p,Owner.WidthFor(cols),wide,indent,lead,startNote,prefix,token,track,centered,leadMode,listOverride);}
        finally{grid=outer;}
        foreach(Line line in lines){
            line.Columns=cols;line.Balance=balance;
            line.LeadMode=lead?leadMode:0;
            line.UseIndent=indent && (p.ListLabel==null||line.ListFlow);line.CenterRule=centered?1:2;
        }
        return lines;
    }
    // Shared with Draw. The second word starts after the rendered gap,
    // including justification, first-line padding and any inline marker.
    static float Expansion(Line line,float space,string alignment){
        if(line.Last || (alignment!="both" && alignment!="distribute"))return 0;
        int gaps=0;
        foreach(Piece t in line.Parts)if(t.Space)gaps++;
        return gaps==0?0:Math.Max(0,space-line.Width)/gaps;
    }
    internal static float SecondWord(Line line,float width){
        float inner=width-line.Right-line.Left,space=inner-line.Pad;
        string align=line.Para.Align;
        float extra=Expansion(line,space,align);
        float advance=line.Pad;
        if(align=="center")advance+=(space-line.Width)/2;
        else if(align=="end" || (line.Para.Rtl?align=="left":align=="right"))advance+=space-line.Width;
        bool seen=false,separated=false;
        foreach(Piece t in line.Parts){
            if(t.Space || t.NonBreaking){
                if(seen)separated=true;
            }else if(!t.Marker && t.Notes==null && t.Text.Length>0){
                if(separated)return advance>0 && advance<=inner*.65f?advance:0;
                seen=true;
            }
            advance+=t.Width+(t.Space?extra:0);
        }
        return 0;
    }
    static void TrimEnd(Line line){
        while(line.Parts.Count>0 && line.Parts.Last().Space){
            line.Width-=line.Parts.Last().Width;line.Parts.RemoveAt(line.Parts.Count-1);
        }
    }
    // Pads are relative to the paragraph inset. The label may start before
    // that inset (negative hanging indent), including in a nested list.
    static float FirstPad(Para p,int width){
        float inset=Math.Min(width*.25f,Math.Max(0,p.Rtl?p.Right:p.Left));
        return Math.Max(-inset,Math.Min(width*.4f,p.First));
    }
    internal static float ListPad(Line line,int width,int mode){
        float origin=line.Pad,available=width-line.Left-line.Right-origin;
        float extra=Expansion(line,available,line.Para.Align);
        float offset=0,afterLabel=0;
        bool first=false,gap=false;
        foreach(Piece t in line.Parts){
            if(t.Space||t.NonBreaking){
                if(first)gap=true;
            }else if(!t.Marker && t.Notes==null && t.Text.Length>0){
                if(!first){
                    afterLabel=offset;
                    if(mode==1)break;
                    first=true;
                }else if(gap){
                    if(offset<=available*.65f)return origin+offset;
                    break;
                }
            }
            offset+=t.Width+(t.Space?extra:0);
            if(!first)afterLabel=offset;
        }
        // Narrow columns or a long leading word: fall back to the label only.
        return origin+(afterLabel<=available*.65f?afterLabel:0);
    }
    static float NextPad(List<Line> lines,bool indent,int width,int listMode=0){
        if(listMode>0)return lines.Count==1?ListPad(lines[0],width,listMode):lines[0].Pad;
        return indent && lines.Count==1?SecondWord(lines[0],width):0;
    }
    internal List<Line> Wrap(Para p,int width,bool wide,bool indent,bool bold,int startNote,string prefix,CancellationToken token,int track=0,bool centered=false,int leadMode=1,int listOverride=0){
        int offset=0,num=startNote;
        bool started=false;
        int leadStop=bold?LeadEnd(p.Text??String.Concat(p.Runs.Select(r=>r.Text)),leadMode):0;
        var groups=new List<List<Piece>>();var word=new List<Piece>();
        int listMode=0;
        if(!String.IsNullOrEmpty(p.ListLabel)){
            if(indent)listMode=listOverride>0?listOverride%3:(Owner==null?1:Owner.Options.ListIndent);
            // A list using Word hanging indentation has no extra word offset.
            if(listMode==0)indent=false;
            Face labelFace=p.ListFace??p.Default;
            if(bold){labelFace=labelFace.Copy();labelFace.Flags|=FontStyle.Bold;}
            var tag=Measure(p.ListLabel,labelFace,0,false);
            tag.Marker=true;
            float available=Math.Max(8,width*.34f);
            if(tag.Width>available){tag.Stretch*=available/tag.Width;tag.Width=available;}
            if(p.ListTab)tag.Width=Math.Max(tag.Width,-FirstPad(p,width));
            word.Add(tag);
        }
        if(prefix!=null){var f=p.Default.Copy();f.Flags|=FontStyle.Bold;int id;bool known=Int32.TryParse(prefix.TrimEnd('.'),out id);
            var label=Measure((known?Owner.Options.Numbers.NoteText(id)+".":prefix)+" ",f,0,false);label.Marker=true;if(known)label.Label=id;word.Add(label);}
        foreach(var run in p.Runs){
            token.ThrowIfCancellationRequested();
            if(run.Label!=0){
                Piece marker=Measure(run.Text,run.Face,offset,false);
                marker.Label=run.Label;marker.Marker=true;word.Add(marker);offset+=run.Text.Length;
                started=false;continue;
            }
            if(run.Note!=null){
                num++;
                var refPiece=Measure(Owner.Options.Numbers.NoteText(num),run.Face,offset++,false);
                refPiece.Label=num;refPiece.SourceNote=run.Note;refPiece.Notes=new List<Line>();
                for(int k=0;k<run.Note.Count;k++){
                    var np=run.Note[k];
                    refPiece.Notes.AddRange(Styled(np,true,0,k==0?num+".":null,token));
                }
                word.Add(refPiece);continue;
            }
            int j=0;
            if(prefix!=null && !started){
                while(j<run.Text.Length && (run.Text[j]==' '||run.Text[j]=='\t'||run.Text[j]=='\u00a0')){j++;offset++;}
            }
            while(j<run.Text.Length){
                char ch=run.Text[j];bool blank=Char.IsWhiteSpace(ch);
                if(ch=='\u00a0' || ch=='\u202f'){
                    Piece gap=Measure(ch.ToString(),run.Face,offset,false,track);gap.NonBreaking=true;
                    word.Add(gap);j++;offset++;continue;
                }
                if(blank||ch==14){
                    if(word.Count>0){groups.Add(word);word=new List<Piece>();}
                    
                    if(ch=='\f'||ch==14)groups.Add(new List<Piece>{new Piece{Text=ch.ToString(),Offset=offset,Marker=true}});
                    else groups.Add(ch=='\v'?null:new List<Piece>{Measure(ch=='\t'?"    ":" ",run.Face,offset,true,track)});
                    j++;offset++;continue;
                }
                int end=j+1;
                while(end<run.Text.Length && run.Text[end]!=14 && !Char.IsWhiteSpace(run.Text[end]) && end-j<256)end++;
                Face f=run.Face;
                if(offset<leadStop){end=Math.Min(end,j+leadStop-offset);f=f.Copy();f.Flags|=FontStyle.Bold;}
                AddWord(word,run.Text.Substring(j,end-j),f,offset,track,p.Rtl);
                started=true;offset+=end-j;j=end;
            }
        }
        if(word.Count>0)groups.Add(word);
        // A centered two-line paragraph must not gain a third line from
        // indentation. Test the natural wrap with the same immutable pieces.
        if(indent && listMode==0 && (centered||p.Align=="center")){
            var natural=BreakLines(groups,p,width,wide,false,startNote,offset,track,token,0,true);
            if(natural!=null && natural.Count<=2)return natural;
        }
        return BreakLines(groups,p,width,wide,indent,startNote,offset,track,token,listMode);
    }
    List<Line> BreakLines(List<List<Piece>> groups,Para p,int width,bool wide,bool indent,int startNote,int offset,int track,CancellationToken token,int listMode=0,bool probe=false){
        var lines=new List<Line>();
        Line line=Begin(p,0,width,wide,FirstPad(p,width));
        int position=0;
        foreach(var group in groups){
            token.ThrowIfCancellationRequested();
            // Only the first two natural lines can win the centering rule.
            if(probe && lines.Count>=2 && line.Parts.Count>0)return null;
            if(group==null){
                if(line.Parts.Count==0)Put(line,Measure("",p.Default,position,false));
                TrimEnd(line);AddLine(lines,line,true,width);line=Begin(p,position+1,width,wide,NextPad(lines,indent,width,listMode));position++;continue;
            }
            Piece head=group[0];
            if(head.Marker && (head.Text=="\f" || head.Text=="\u000e")){
                int kind=head.Text=="\f"?2:1;
                if(line.Parts.Count>0){
                    TrimEnd(line);AddLine(lines,line,true,width);
                    line=Begin(p,head.Offset+1,width,wide,NextPad(lines,indent,width,listMode));
                }
                line.BreakBefore=Math.Max(line.BreakBefore,kind);position=head.Offset+1;continue;
            }
            if(head.Space && line.Parts.Count==0){position=head.Offset+1;continue;}
            float total=0;foreach(var t in group)total+=t.Width;
            float usable=width-line.Left-line.Right-line.Pad;
            if(!head.Space && line.Parts.Count>0 && line.Width+total>usable){
                TrimEnd(line);
                AddLine(lines,line,false,width);
                line=Begin(p,head.Offset,width,wide,NextPad(lines,indent,width,listMode));
            }
            foreach(var piece in group){
                position=piece.Offset+piece.Text.Length;
                if(piece.Space && line.Width+piece.Width>width-line.Left-line.Right-line.Pad)continue;
                if(piece.Width<=width-line.Left-line.Right-line.Pad-line.Width || piece.Notes!=null || piece.Marker){Put(line,piece);continue;}
                for(int i=0;i<piece.Text.Length;){
                    if(probe && lines.Count>=2 && line.Parts.Count>0)return null;
                    string element=StringInfo.GetNextTextElement(piece.Text,i);
                    Piece bit=Measure(element,piece.Face,piece.Offset+i,false,track);bit.Cross=piece.Cross;
                    if(line.Parts.Count>0 && line.Width+bit.Width>width-line.Left-line.Right-line.Pad){
                        AddLine(lines,line,false,width);line=Begin(p,bit.Offset,width,wide,NextPad(lines,indent,width,listMode));
                    }
                    Put(line,bit);i+=element.Length;
                }
            }
        }
        if(line.Parts.Count==0 && line.BreakBefore!=0 && lines.Count>0)
            lines[lines.Count-1].BreakAfter=line.BreakBefore;
        else{
            if(line.Parts.Count==0)Put(line,Measure("",p.Default,offset,false));
            AddLine(lines,line,true,width);
        }
        if(p.PageBefore)lines[0].BreakBefore=2;
        for(int ix=0;ix<lines.Count;ix++){lines[ix].Seq=ix;lines[ix].Total=lines.Count;lines[ix].ListFlow=listMode>0;}
        lines[0].Starts=true;lines[0].StartNote=startNote;lines[0].Track=track;
        lines[lines.Count-1].Ends=true;
        return lines;
    }
    internal static float PenStart(Line line,bool center,float right,float width,out float extra){
        Para p=line.Para;
        float space=width-line.Left-line.Right-line.Pad;
        string alignment=p.Align;
        // Keep the second-line target and the third-line return even if the
        // paragraph ends there. Longer lists can still center their last line.
        if(line.ListFlow && !(p.Level<10&&alignment=="center") && alignment!="both" && alignment!="distribute")alignment="start";
        if(line.Last && (!line.ListFlow || (line.Ends && line.Seq>=3)) &&
            StyleRule.On(line.CenterRule,center&&p.Level==10))alignment="center";
        extra=Expansion(line,space,alignment);
        bool leftAligned=alignment=="left"||(alignment=="start"&&!p.Rtl)||(alignment=="end"&&p.Rtl)||((alignment=="both"||alignment=="distribute")&&!p.Rtl);
        float pen=right-line.Right-(p.Rtl?line.Pad:0);
        if(alignment=="center")pen-=(space-line.Width)/2;else if(leftAligned&&extra==0)pen-=space-line.Width;
        return pen;
    }
    // Same pen origin, alignment, word expansion and run order as Draw.
    internal static int PieceAt(Line line,bool center,float right,float width,float x){
        float extra;
        float pen=PenStart(line,center,right,width,out extra);
        bool[] foreign;
        foreach(int i in Order(line,out foreign)){
            Piece t=line.Parts[i];
            float next=pen-t.Width-(t.Space?extra:0);
            if(x>=next&&x<pen){
                if(t.Space||t.NonBreaking||t.Text.Length==0)return -1;
                return i;
            }
            pen=next;
        }
        return -1;
    }
    internal void Draw(Graphics g,Line line,bool center,float right,float y,float width,Color? ink=null){
        Para p=line.Para;
        float extra;
        float pen=PenStart(line,center,right,width,out extra);
        bool[] foreign;
        foreach(int i in Order(line,out foreign)){
            Piece t=line.Parts[i];
            if(!t.Space && t.Text.Length>0){
                float top=y+line.Before+line.Baseline-t.Base;
                using(var brush=new SolidBrush(ink??Color.FromArgb(255,(t.Face.Color>>16)&255,(t.Face.Color>>8)&255,t.Face.Color&255)))
                    DrawPiece(g,t,p.Rtl!=foreign[i],brush,pen,top);
            }
            pen-=t.Width+(t.Space?extra:0);
        }
    }
    public void Dispose(){foreach(Font f in fonts.Values)f.Dispose();rtl.Dispose();ltr.Dispose();graphics.Dispose();surface.Dispose();}
}
internal sealed partial class Book {
    internal readonly int W,H,Margin,Gap,Full,Rule;
    internal int Vertical,Foot,Area;
    int HeadGap{get{return PageOptions.Pixels(Options.Head.Gap,96);}}
    internal readonly PageOptions Options;
    internal readonly int Cols,Width,Threshold;
    internal readonly bool Indent,Bold,Align;
    internal bool Center;
    internal readonly Block[] Blocks;
    internal readonly List<Page> Pages=new List<Page>();
    internal StyleMap Rules;
    int BandCols,BandWidth;
    bool BandAlign;
    internal int WidthFor(int cols){return (Full-(cols-1)*Gap)/cols;}
    internal int Measured,Filled,Notes,NoteBands,NoteAdjusted,NoteGaps;
    internal int Count{get{return Pages.Count;}}
    internal Book(int cols,bool indent,bool bold,int threshold,bool align,int count,PageOptions options=null){
        Options=options??new PageOptions();
        W=PageOptions.Pixels(Options.PageWidth,96);H=PageOptions.Pixels(Options.PageHeight,96);
        Margin=PageOptions.Pixels(Options.Side,96);Vertical=Foot=PageOptions.Pixels(Options.Top,96);
        Gap=PageOptions.Pixels(Options.Gap,96);Full=W-2*Margin;Area=H-Vertical-Foot;Rule=SeparatorArt.Height(Options.Separator);
        Cols=cols;Indent=indent;Bold=bold;Threshold=threshold;Align=align;
        Width=WidthFor(cols);BandWidth=Width;BandAlign=align;BandCols=cols;Blocks=new Block[count];
    }
    internal bool Compatible(int cols,bool indent,bool bold,int threshold){
        return Cols==cols&&Indent==indent&&Bold==bold&&Threshold==threshold;
    }
    // Captured during the existing coverage pass, including carried footnotes.
    readonly Dictionary<int,int> noteAnchors=new Dictionary<int,int>();
    readonly List<int> noteBeforePage=new List<int>();
    internal int SourceAt(int page,float x,float y){
        if(page<0||page>=Pages.Count)return -1;
        Page sheet=Pages[page];
        float top=sheet.NoteTop;
        bool note=sheet.NoteHeight>0 && y>=top;
        if(note)y-=top;
        int label=note&&page<noteBeforePage.Count?noteBeforePage[page]:0;
        foreach(Spot spot in note?sheet.Footer:sheet.Items){
            Line line=spot.Line;
            bool inRow=x>=spot.Right-spot.Width && x<spot.Right &&
                y>=spot.Y+line.Before && y<spot.Y+line.Height-line.After-spot.Trim;
            int index=inRow?Metrics.PieceAt(line,!note&&Center,spot.Right,spot.Width,x):-1;
            if(note){
                // Walk labels in logical order even for a group on one line.
                for(int i=0;i<line.Parts.Count;i++){
                    Piece piece=line.Parts[i];
                    if(piece.Marker&&piece.Label>0)label=piece.Label;
                    if(i==index){
                        int anchor;
                        return noteAnchors.TryGetValue(label,out anchor)?anchor:-1;
                    }
                }
            }else if(index>=0){
                Piece hit=line.Parts[index];
                int pos=hit.Offset;
                string text=line.Para.Text;
                if(text==null||pos<0||pos>=text.Length)return -1;
                if(hit.SourceNote==null){
                    while(pos>0&&!Char.IsWhiteSpace(text[pos-1])&&text[pos-1]!='\u0002'&&text[pos-1]!=14)pos--;
                }
                return spot.Source-line.Offset+pos;
            }
        }
        return -1;
    }
    internal int Locate(int cursor){
        int lo=0,hi=Count;
        while(lo+1<hi){int mid=(lo+hi)/2;if(Pages[mid].Anchor<=cursor)lo=mid;else hi=mid;}
        while(lo>0&&Pages[lo].Items.Count==0)lo--;
        return lo;
    }
    internal static Book Build(Snapshot doc,int cols,bool indent,bool bold,int threshold,bool align,Book old,CancellationToken token,int priority,int caret,Action<Book> ready,StyleMap rules=null,bool center=false,bool runIn=false,PageOptions options=null){
        Book b=new Book(cols,indent,bold,threshold,align,doc.Items.Length,(options??new PageOptions()).For(doc));
        b.addSpacing=doc.AddSpacing;
        b.Stories=b.Options.Head.Apply(doc.Stories,doc.Items);b.Rules=rules;b.Center=center;b.RunIn=runIn;b.Warn(doc.Warning);
        var body=doc.Items.FirstOrDefault(p=>p.Level==10&&p.Text.Length>0);
        if(body!=null)b.bodyFont=body.Default.Name;
        if(old!=null&&(old.addSpacing!=b.addSpacing||old.Stories.Key!=b.Stories.Key||!old.Options.Same(b.Options)||old.RunIn!=runIn||old.Rules!=rules||old.Center!=center||old.Align!=align||!old.Compatible(cols,indent,bold,threshold)))old=null;
        var known=new Dictionary<string,Block>(StringComparer.Ordinal);
        int offset=0;bool indexed=false;
        using(Metrics m=new Metrics()){
            if(b.Stories.Active){
                b.Vertical=b.Stories.Reserve(m,b.Full,b.H,b.Vertical,true,b.HeadGap,b.Options.Numbers,token);
                b.Foot=b.Stories.Reserve(m,b.Full,b.H,b.Foot,false,b.HeadGap,b.Options.Numbers,token);
                b.Area=b.H-b.Vertical-b.Foot;
                if(b.Stories.NeedsCount)ready=null;
            }
            b.FindGrids(doc.Items,m);if(old!=null&&!b.SameGrids(old))old=null;
            m.Owner=b;b.measurer=m;b.layoutToken=token;
            offset=b.Resume(doc,old,token);
            for(int i=b.Filled;i<doc.Items.Length;i++){
                token.ThrowIfCancellationRequested();
                Para p=doc.Items[i];
                float before=b.SpaceBefore(doc.Items,i),after=b.SpaceAfter(doc.Items,i);
                string key=(p.NoteCount==0?p.Key:b.Notes+"@"+p.Key)+(before!=p.Before||after!=p.After?"@"+before+"@"+after:"");
                Block part;
                if(old!=null&&i<old.Blocks.Length&&old.Blocks[i].Key==key)part=old.Blocks[i];
                else{
                    if(!indexed && old!=null){foreach(var z in old.Blocks)known[z.Key]=z;indexed=true;}
                    if(!known.TryGetValue(key,out part)){
                        part=new Block{Key=key,Lines=m.Styled(p.Spaced(before,after),false,b.Notes,null,token)};
                        known.Add(key,part);b.Measured++;
                    }
                }
                b.Notes+=p.NoteCount;b.Blocks[i]=part;b.Filled=i+1;
                b.Add(part,offset,token);
                offset+=p.Text.Length+1;b.Remember(offset);
                if(ready!=null&&b.Count>0&&b.Filled<doc.Items.Length){
                    int next=b.NextSource(offset);
                    if(caret>=0?caret<next:priority<b.Count){b.BuildStories(doc.Items);ready(b);ready=null;}
                }
            }
            b.Finish();b.BuildStories(doc.Items);b.CheckCoverage(doc,token);b.measurer=null;
        }
        return b;
    }
    // Each contiguous footnote style region gets its own RTL columns. Measure
    // exactly the same region for reservation, drawing and continuation pages.
    float FootHeight(List<Line> lines,List<Spot> output,Page stats=null){
        if(lines.Count==0)return 0;
        float height=Rule;int start=0;
        while(start<lines.Count){
            int end=start+1,cols=lines[start].Columns;
            bool align=lines[start].Balance;
            while(end<lines.Count && lines[end].Columns==cols && lines[end].Balance==align)end++;
            if(cols==1){
                for(int i=start;i<end;i++){
                    if(output!=null)output.Add(new Spot(lines[i],0){Right=W-Margin,Width=Full,Y=height});
                    height+=lines[i].Height;
                }
            }else{
                var rows=new List<Spot>();
                for(int i=start;i<end;i++)rows.Add(new Spot(lines[i],0));
                bool level=NoteGrid!=null;
                var plan=level?LineGrid.Best(rows,ColumnPlan.Measure(rows,cols,false).Ends,NoteGrid.Step,align,i=>true):ColumnPlan.Measure(rows,cols,align && output!=null);
                if(output!=null){
                    if(align&&plan.Ends.Length>1){
                        if(!level){plan.FinishNotes(rows);plan.TuneNotes(rows);}
                        if(stats!=null){
                            stats.NoteBands++;
                            if(plan.Kind!=0)stats.NoteAdjusted++;
                            if(Uneven(plan))stats.NoteGaps++;
                        }
                    }
                    int i=0,width=WidthFor(cols);
                    for(int c=0;c<plan.Ends.Length;c++)while(i<plan.Ends[c]){
                        Spot spot=rows[i];spot.Width=width;spot.Right=W-Margin-c*(width+Gap);
                        spot.Y=height+plan.Y[i++];output.Add(spot);
                    }
                }
                height+=plan.Height;
            }
            start=end;
        }
        return height;
    }
    internal Bitmap Render(int page,bool center,int mark,CancellationToken token,int targetWidth=0,int targetHeight=0){
        if(targetWidth==0)targetWidth=W;if(targetHeight==0)targetHeight=H;
        Bitmap bmp=new Bitmap(targetWidth,targetHeight,System.Drawing.Imaging.PixelFormat.Format24bppRgb);
        try{
            using(Graphics g=Graphics.FromImage(bmp))
            using(Metrics m=new Metrics()){
                g.PageUnit=GraphicsUnit.Pixel;
                g.ScaleTransform((float)targetWidth/W,(float)targetHeight/H);
                g.Clear(Color.White);g.TextRenderingHint=TextRenderingHint.AntiAlias;
                Page layout=Pages[page];int i=0;
                DrawTitles(g,layout);
                foreach(Spot spot in layout.Items){
                    token.ThrowIfCancellationRequested();
                    if(i++==mark)g.FillRectangle(Brushes.SteelBlue,spot.Right+4,spot.Y,3,Math.Max(3,spot.Line.Height-3));
                    m.Draw(g,spot.Line,center,spot.Right,spot.Y,spot.Width,Options.Titles.InkFor(spot.Line.Para));
                }
                if(layout.Notes.Count>0){
                    float top=layout.NoteTop;
                    SeparatorArt.Draw(g,Options.Separator,Margin,W-Margin,top+Rule*.45f,
                        Options.Separator==0?Color.SlateGray:Color.FromArgb(56,69,85));
                    foreach(Spot note in layout.Footer){
                        token.ThrowIfCancellationRequested();
                        m.Draw(g,note.Line,false,note.Right,top+note.Y,note.Width);
                    }
                }
                if(Stories!=null&&Stories.Active)Stories.Draw(g,m,runningPages[page],Count,Full,H,Margin,Vertical,Foot,HeadGap,Options.Numbers,token);
                else if(Options.Numbers.Place==0)PageStories.DrawNumber(g,Options.Numbers.PageText(NumberOf(page),"decimal"),W,H,Foot);
                DrawPlacedNumber(g,page);
            }
            return bmp;
        }catch{bmp.Dispose();throw;}
    }
}
}
