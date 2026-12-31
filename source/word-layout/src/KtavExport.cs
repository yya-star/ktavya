using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Map=System.Collections.Generic.Dictionary<string,object>;

namespace Roshem.Word {
// Roshem 3.70 native project, version 1. Only the parsed snapshot is exported.
// No package, paths, external resources, macros or application state are embedded.
internal sealed class KtavExport {
    readonly Snapshot doc;
    readonly Book book;
    readonly CancellationToken token;
    int serial,notes;
    string Id(){return "b"+(++serial);}
    // Every block that was written: its id, where it starts in the text of Word and the length of its list label.
    internal readonly List<object[]> Source=new List<object[]>();
    int origin,labelled;
    internal KtavExport(Snapshot document,Book layout,CancellationToken cancel){
        doc=document;book=layout;token=cancel;
    }
    static Map Obj(params object[] pairs){
        var map=new Map();
        for(int i=0;i<pairs.Length;i+=2)map.Add((string)pairs[i],pairs[i+1]);
        return map;
    }
    static List<object> Marks(Face f){
        var m=new List<object>();
        if((f.Flags&FontStyle.Bold)!=0)m.Add(Obj("type","bold"));
        if((f.Flags&FontStyle.Italic)!=0)m.Add(Obj("type","italic"));
        if((f.Flags&FontStyle.Underline)!=0)m.Add(Obj("type","underline"));
        if((f.Flags&FontStyle.Strikeout)!=0)m.Add(Obj("type","strike"));
        if(f.Super)m.Add(Obj("type","sup"));
        if(f.Color!=0)m.Add(Obj("type","color","attrs",Obj("color","#"+(f.Color&0xffffff).ToString("X6"))));
        m.Add(Obj("type","font","attrs",Obj("family",f.Name)));
        m.Add(Obj("type","size","attrs",Obj("pt",f.Pt)));
        return m;
    }
    sealed class InlineContent {
        internal readonly List<object> Items=new List<object>();
        Face current;
        readonly StringBuilder text=new StringBuilder();
        internal void Flush(){
            if(text.Length==0)return;
            Items.Add(Obj("type","text","text",text.ToString(),"marks",Marks(current)));
            text.Clear();
        }
        internal void Add(string value,Face face,bool bold){
            if(value.Length==0)return;
            if(bold){face=face.Copy();face.Flags|=FontStyle.Bold;}
            if(current!=null&&current.Key!=face.Key)Flush();
            current=face;text.Append(value);
        }
        internal void Break(){Flush();Items.Add(Obj("type","hard_break"));}
    }
    // Roshem's zone text (right, center, left) of a header or footer. Its fields: {עמוד},
    // {עמודים}, {פרק}, {כותרת 1}, {כותרת 2}.
    string[] Zones(PageSection part,string key){
        var result=new[]{"","",""};
        List<Para> content;
        if(!part.Parts.TryGetValue(key,out content))return result;
        if(key[0]=='f'&&book.Stories.Generated&&PageStories.OnlyNumber(content))return result;
        foreach(var para in content){
            var zones=PageStories.Split(para,ZoneText);
            for(int i=0;i<3;i++){
                int at=para.Rtl?i:2-i;
                string text=HeadingTrack.Clean(String.Concat(zones[i].Select(r=>r.Text)));
                if(text.Length>0)result[at]=(result[at]+" "+text).Trim();
            }
        }
        return result;
    }
    string ZoneText(string value){
        var fields=value.Split('\ue141');
        for(int i=1;i<fields.Length;i+=2){
            var code=fields[i].Split(new[]{'|'},3);
            if(code[0]=="PAGE")fields[i]=book.Options.Numbers.Place==0?"{עמוד}":"";
            else if(code[0]=="NUMPAGES")fields[i]="{עמודים}";
            else if(code[0]=="CHAPTER")fields[i]=new[]{"{פרק}","{כותרת 1}","{כותרת 2}","{כותרת 1} · {כותרת 2}"}[code[1][0]-'0'];
            else if(code[0]=="STYLEREF"){
                var target=doc.Items.FirstOrDefault(p=>p.Style==code[2]);
                fields[i]=target==null?"":target.Level==1?"{כותרת 1}":target.Level==2?"{כותרת 2}":"{פרק}";
            }
        }
        return String.Join("",fields);
    }
    static bool Blank(string[] zones){return zones.All(t=>t.Length==0);}
    // Replaces the plain header settings of the page when the document has running headers.
    void PageHeads(Map page){
        var stories=book.Stories;
        if(!stories.Active)return;
        var first=stories.Sections[0];
        bool both=stories.Generated||stories.Even;
        string[] top=Zones(first,"hdefault"),topEven=both?Zones(first,"heven"):top;
        string[] low=Zones(first,"fdefault"),lowEven=stories.Even?Zones(first,"feven"):low;
        // The pane numbers the pages itself when Word has no footer and no page field.
        if(!stories.Generated&&!first.DifferentFirst&&!first.Parts.Keys.Any(k=>k[0]=='f')&&
            !top.Concat(topEven).Any(t=>t.Contains("{עמוד}")))low=lowEven=new[]{"","{עמוד}",""};
        int place=book.Options.Numbers.Place;
        if(place==1||place==2){
            // Even pages are the right ones, with the outer edge on the right.
            low=(string[])low.Clone();lowEven=(string[])lowEven.Clone();both=both||place==2;
            int at=place==1?1:2,atEven=place==1?1:0;
            low[at]=(low[at]+" {עמוד}").Trim();lowEven[atEven]=(lowEven[atEven]+" {עמוד}").Trim();
        }
        bool head=!Blank(top)||!Blank(topEven),foot=!Blank(low)||!Blank(lowEven);
        page["hfZones"]=Obj("top",Obj("odd",top,"even",topEven),"bottom",Obj("odd",low,"even",lowEven));
        page["hfPrev"]=Obj("header",false,"pageNum","bottom-center");
        if(head){
            // Roshem measures the header from the text, so the wider top margin goes with it.
            double edge=Math.Round(book.Vertical*25.4/96,1);
            page["top"]=edge;page["headerGap"]=Math.Min(edge-3,book.Options.Head.Gap+5);
        }
        page["header"]=head;page["pageNum"]=foot?"bottom-center":"none";
        page["hdrDiffOddEven"]=both;
        page["hdrFirst"]=stories.Generated?stories.BlankOpening:first.DifferentFirst;
        List<Para> lines;
        if(!first.Parts.TryGetValue("hdefault",out lines)&&!first.Parts.TryGetValue("fdefault",out lines))return;
        page["headerRule"]=first.Parts.ContainsKey("hdefault")&&lines.Any(p=>p.RuleBelow>0);
        var run=lines.SelectMany(p=>p.Runs).FirstOrDefault(r=>r.Text.Trim().Length>0);
        if(run!=null){page["hfFont"]=run.Face.Name;page["hfSize"]=run.Face.Pt;}
        string all=String.Concat(first.Parts.Values.SelectMany(v=>v).Select(p=>p.Text));
        int kind=book.Options.Numbers.Page;
        if(kind!=0)page["pageNumFmt"]=kind==1?"heb":"num";
        else if(all.Contains("PAGE|hebrew"))page["pageNumFmt"]="heb";
        else if(all.Contains("\ue141PAGE|Arabic"))page["pageNumFmt"]="num";
    }
    Map Meta(string title,string now){
        var o=book.Options;
        int cols=o.NoteCols==0?book.Cols:o.NoteCols;
        string art=new[]{"short","full","double","torah","dots","orn","orn","none"}[o.Separator];
        // The size, font and line height that most notes have.
        var faces=doc.Items.SelectMany(p=>p.Runs).Where(x=>x.Note!=null).SelectMany(x=>x.Note).SelectMany(p=>p.Runs)
            .Where(x=>x.Text.Trim().Length>0).GroupBy(x=>new{x.Face.Name,x.Face.Pt}).OrderByDescending(g=>g.Sum(x=>x.Text.Length)).FirstOrDefault();
        string noteFont=faces==null?"David":faces.Key.Name;
        float notePt=faces==null?10:faces.Key.Pt;
        var noteLines=book.Pages.SelectMany(p=>p.Footer).Select(x=>x.Line).ToList();
        double noteLh=noteLines.Count==0?1.2:Math.Round(LineHeight(noteLines,book.NoteGrid)*.75/notePt,4);
        string mark=o.Numbers.Notes!=1?"num":o.Numbers.Quotes?"heb-g":"heb";
        var sys=Obj("id","s4","name","הערות שוליים","role","foot","key","Mod-4",
            "markFmt",mark,"labelFmt",mark,"raise",true,"markSize",.7,"markBold",false,"markGap","attached","reset","none","edit","default",
            "open","","close","","lead","words","leadN",0,"pwCols",cols,"separator",art);
        var section=Obj("id","x4","title","הערות שוליים","systems",new[]{"s4"},"position","bottom",
            "columns",cols,"widthFrac",1,"sideBySide",false,"runIn",book.RunIn,"fontSize",notePt,
            "lh",noteLh,"font",noteFont,"showTitle",false,"rule",o.Separator!=7,"labelBold",true,
            "lead","none","leadN",0,"contMark",true);
        var first=doc.Stories.Sections.Count==0?null:doc.Stories.Sections[0];
        var page=Obj("size",o.PageWidth==210&&o.PageHeight==297?"A4":o.PageWidth==148&&o.PageHeight==210?"A5":"custom",
            "w",o.PageWidth,"h",o.PageHeight,"top",o.Top,"bottom",o.Top,"inner",o.Side,"outer",o.Side,"mirror",false,
            "header",false,"hdrFirst",first!=null&&first.DifferentFirst,"headerRule",false,"pageNum",new[]{"bottom-center","bottom-center","bottom-outer","none"}[o.Numbers.Place],
            "pageNumFmt",o.Numbers.Page==1||o.Numbers.Page==0&&first!=null&&first.Format.StartsWith("hebrew")?"heb":"num",
            "firstPage",o.Numbers.Start>0?o.Numbers.Start:first!=null&&first.Start>0?first.Start:1);
        PageHeads(page);
        var layout=Obj("template","regular","fillPage",o.FillPage,"page",page,"body",Obj("columns",book.Cols,"colGap",o.Gap,"headInCols",true),
            "widows",2,"orphans",2,"notesGap",3,"ruleWidth",.33,"sections",new[]{section});
        return Obj("title",title,"created",now,"systems",new[]{sys},"layout",layout,
            "settings",Obj("noteRule",art,"footCols",cols,"defaultStyle","body","numReorder",o.Numbers.Words.Write(275,false)=="ערה","editStd",1));
    }
    Map Note(List<Para> paras){
        var content=new InlineContent();
        for(int i=0;i<paras.Count;i++){
            token.ThrowIfCancellationRequested();
            if(i>0)content.Break();
            foreach(var r in paras[i].Runs){
                var lines=r.Text.Split('\v','\f','\u000e');
                for(int j=0;j<lines.Length;j++){
                    if(j>0)content.Break();
                    content.Add(lines[j],r.Face,false);
                }
            }
        }
        content.Flush();
        return Obj("type","note","attrs",Obj("sys","s4","id","n"+(++notes)),"content",content.Items);
    }
    // The height that most lines of a block have. A single line with a letter of another font may be higher.
    static float LineHeight(IEnumerable<Line> lines,LineGrid grid){
        var all=lines.ToList();
        if(grid!=null&&all[0].Grid)return grid.Step;
        return all.Select(l=>l.Height-l.Before-l.After).GroupBy(h=>Math.Round(h,2)).OrderByDescending(g=>g.Count()).ThenBy(g=>g.Key).First().First();
    }
    float height;
    void Paragraph(List<object> blocks,Line line,InlineContent content,bool continuation){
        content.Flush();
        var p=line.Para;
        bool title=p.Level<10&&!continuation;
        string align=p.Align=="both"||p.Align=="distribute"?"justify":
            p.Align=="start"?(p.Rtl?"right":"left"):p.Align=="end"?(p.Rtl?"left":"right"):p.Align;
        float em=Math.Max(1,p.Default.Pt*96/72);
        var attrs=Obj("id",Id(),"numbered",false,"dir",p.Rtl?"rtl":"ltr","align",align,
            "font",p.Default.Name,"size",p.Default.Pt,"cols",line.Columns,"lineExact",Math.Round(height*.75,3),
            "indent2",!continuation&&line.UseIndent,"lastCenter",line.CenterRule==1,"lead",0,
            "indent",(p.Rtl?p.Right:p.Left)/em,"indentEnd",(p.Rtl?p.Left:p.Right)/em,
            "firstIndent",continuation?0:p.First/em,"spaceBefore",p.Before*.75,"spaceAfter",p.After*.75,
            "keepTogether",p.Keep,"keepNext",p.KeepNext??title,"widow",p.Widow);
        if(title){attrs["level"]=Math.Min(4,p.Level);Ornament(attrs,book.Options.Titles.For(p),book.Options.Titles.Tone);}
        if(!continuation&&p.PageBefore)attrs["breakBefore"]="page";
        Source.Add(new object[]{attrs["id"],origin,continuation?0:labelled});
        blocks.Add(Obj("type",title?"heading":"paragraph","attrs",attrs,"content",content.Items));
    }
    // The nearest heading look that Roshem has.
    static void Ornament(Map attrs,int art,int tone){
        attrs["deco"]=art==9?"lines":"plain";
        if(art>=1&&art<=4||art==7)attrs["shade"]=ColorTranslator.ToHtml(TitleArt.Paper(1,tone));
        string border=art>=5&&art<=7?"box":art==8?"topbottom":art==10?"bottom":null;
        if(border!=null)attrs["border"]=border;
    }
    void AppendBlock(List<object> blocks,Line line){
        Para p=line.Para;
        var content=new InlineContent();
        bool continued=false;
        // The ornaments of Roshem are light, so white text of a dark strip turns black too.
        bool black=book.Options.Titles.InkFor(p)!=null;
        Func<Face,Face> ink=f=>{if(!black||f.Color==0)return f;f=f.Copy();f.Color=0;return f;};
        int start0=origin,passed=0;
        labelled=String.IsNullOrEmpty(p.ListLabel)?0:p.ListLabel.Length;
        if(labelled>0)
            content.Add(p.ListLabel.Replace('\u00a0',' '),ink(p.ListFace??p.Default),line.LeadMode>0);
        int lead=line.LeadMode==0?0:Metrics.LeadEnd(p.Text,line.LeadMode);
        foreach(var r in p.Runs){
            token.ThrowIfCancellationRequested();
            if(r.Note!=null){
                content.Flush();content.Items.Add(Note(r.Note));lead--;passed++;continue;
            }
            int start=0;
            for(int k=0;k<=r.Text.Length;k++){
                char c=k==r.Text.Length?'\0':r.Text[k];
                if(k<r.Text.Length&&c!='\v'&&c!='\f'&&c!='\u000e')continue;
                int count=k-start,n=Math.Min(count,Math.Max(0,lead));
                if(n>0)content.Add(r.Text.Substring(start,n),ink(r.Face),true);
                if(count>n)content.Add(r.Text.Substring(start+n,count-n),ink(r.Face),false);
                lead-=count;
                if(k==r.Text.Length)break;
                if(c=='\v')content.Break();
                else{
                    content.Flush();
                    if(content.Items.Count>0)Paragraph(blocks,line,content,continued);
                    blocks.Add(Obj("type",c=='\f'?"page_break":"column_break","attrs",Obj("id",Id())));
                    content=new InlineContent();continued=true;origin=start0+passed+k+1;
                }
                lead--;start=k+1;
            }
            passed+=r.Text.Length;
        }
        content.Flush();
        if(!continued||content.Items.Count>0)Paragraph(blocks,line,content,continued);
    }
    internal string Encode(string title){
        serial=notes=0;Source.Clear();
        int at=0,index=0;
        var blocks=new List<object>();
        foreach(var block in book.Blocks){token.ThrowIfCancellationRequested();height=LineHeight(block.Lines,book.BodyGrid);origin=at;AppendBlock(blocks,block.Lines[0]);at+=doc.Items[index++].Text.Length+1;}
        if(notes!=book.Notes||blocks.Count==0)throw new InvalidDataException("לא כל ההערות עברו לייצוא.");
        string now=DateTime.UtcNow.ToString("o",System.Globalization.CultureInfo.InvariantCulture);
        var file=Obj("format","ktav-yad","version",1,"generator",AddinInfo.Title,
            "docId","d"+Guid.NewGuid().ToString("N"),"saved",now,"meta",Meta(title,now),
            "doc",Obj("type","doc","content",blocks),"orphans",new object[0]);
        return new JavaScriptSerializer{MaxJsonLength=Int32.MaxValue}.Serialize(file);
    }
    internal void Save(string path,string title,bool overwrite){
        if(!String.Equals(Path.GetExtension(path),".ktav",StringComparison.OrdinalIgnoreCase))
            throw new IOException("בחרו קובץ בסיומת ktav");
        string tmp=Path.Combine(Path.GetDirectoryName(Path.GetFullPath(path)),".roshem-"+Guid.NewGuid().ToString("N")+".tmp");
        string text=Encode(title);token.ThrowIfCancellationRequested();
        try{
            using(var f=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            using(var writer=new StreamWriter(f,new UTF8Encoding(false,true))){
                writer.Write(text);writer.Flush();f.Flush(true);
            }
            token.ThrowIfCancellationRequested();
            if(overwrite&&File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
}
public partial class Pane {
    void ChooseKtav(string name,bool open=false){
        if(!Confirm("יישמר עותק לעריכה ברושם עם הטקסט, העיצוב והערות השוליים מהתצוגה. מספרי רשימות יהפכו לטקסט. תמונות, טבלאות, שדות, כותרות מורכבות וחלוקת העמודים עלולים להשתנות או להיעדר. מסמך Word יישאר ללא שינוי. להמשיך?"))return;
        string title=Path.GetFileNameWithoutExtension(name),path;
        using(var dialog=new SaveFileDialog{Title="ייצוא חיבור לעריכה ברושם",Filter="חיבור רושם (*.ktav)|*.ktav",
            AddExtension=true,DefaultExt="ktav",OverwritePrompt=true,RestoreDirectory=true,FileName=title+".ktav"}){
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
            path=dialog.FileName;
        }
        bool replace=File.Exists(path);
        var source=new CancellationTokenSource();pdfCancel=source;
        var job=new KtavExport(currentDoc,current,source.Token);
        StateForExport(true);status.Text="מכין חיבור לרושם…";
        System.Threading.Tasks.Task.Run(delegate{
            string message;bool failed=false,saved=false;
            try{job.Save(path,title,replace);saved=true;message="החיבור נשמר לעריכה ברושם\n"+path;}
            catch(OperationCanceledException){message="הייצוא בוטל.";}
            catch(Exception ex){message="ייצוא החיבור נכשל.\n"+ex.GetBaseException().Message;failed=true;}
            try{
                BeginInvoke((MethodInvoker)delegate{
                    pdfCancel=null;source.Dispose();working=false;
                    if(IsDisposed)return;
                    StateForExport(false);status.Text=StateText();dirty=true;
                    // The launcher shows the document itself, so a confirmation would only get in the way.
                    if(saved&&open){try{if(RoshemApp.Launch(path,false,this))return;}catch(Exception ex){message+="\n\nלא ניתן לפתוח את רושם: "+ex.GetBaseException().Message;}}
                    Notice(message,failed);
                });
            }catch(InvalidOperationException){source.Dispose();}
        });
    }
}
}
