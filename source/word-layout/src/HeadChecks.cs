using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Xml.Linq;

namespace Roshem.Word {
// Running headers: Word's own fields and borders, the ready-made header, and the hand-over to Roshem.
internal static class HeadChecks {
    const string Ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    static void Require(bool ok,string name){Checks.Require(ok,"header: "+name);}
    static string Heading(string style,string text,bool page){
        return "<w:p><w:pPr><w:pStyle w:val='"+style+"'/>"+(page?"<w:pageBreakBefore/>":"")+"</w:pPr><w:r><w:t>"+text+"</w:t></w:r></w:p>";
    }
    static Snapshot Read(string header,string footer,string body){
        string xml="<package xmlns:w='"+Ns+"' xmlns:pkg='http://schemas.microsoft.com/office/2006/xmlPackage' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'>"
            +"<w:styles><w:style w:type='paragraph' w:styleId='1'><w:name w:val='heading 1'/><w:pPr><w:outlineLvl w:val='0'/></w:pPr></w:style>"
            +"<w:style w:type='paragraph' w:styleId='2'><w:name w:val='heading 2'/><w:pPr><w:outlineLvl w:val='1'/></w:pPr></w:style>"
            +"<w:style w:type='paragraph' w:styleId='a3'><w:name w:val='header'/><w:pPr><w:tabs><w:tab w:val='center' w:pos='4153'/><w:tab w:val='right' w:pos='8306'/></w:tabs></w:pPr></w:style></w:styles>"
            +"<part pkg:name='/word/_rels/document.xml.rels'><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='h1' Target='header1.xml'/><Relationship Id='f1' Target='footer1.xml'/></Relationships></part>"
            +(header==null?"":"<part pkg:name='/word/header1.xml'><w:hdr>"+header+"</w:hdr></part>")
            +(footer==null?"":"<part pkg:name='/word/footer1.xml'><w:ftr>"+footer+"</w:ftr></part>")
            +"<w:document><w:body>"+body+"<w:sectPr>"+(header==null?"":"<w:headerReference w:type='default' r:id='h1'/>")
            +(footer==null?"":"<w:footerReference w:type='default' r:id='f1'/>")+"</w:sectPr></w:body></w:document></package>";
        return new WordMarkup().Read(xml,null,true,CancellationToken.None);
    }
    static Book Make(Snapshot doc,PageOptions options=null,Book old=null){
        return Book.Build(doc,1,false,false,3,true,old,CancellationToken.None,0,-1,null,null,false,false,options);
    }
    static Dictionary<string,object> Page(Snapshot doc,Book book){
        var file=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(new KtavExport(doc,book,CancellationToken.None).Encode("בדיקה"));
        return (Dictionary<string,object>)((Dictionary<string,object>)((Dictionary<string,object>)file["meta"])["layout"])["page"];
    }
    static string Zones(Dictionary<string,object> page,string part,string side){
        var zones=(Dictionary<string,object>)((Dictionary<string,object>)page["hfZones"])[part];
        return String.Join("/",((System.Collections.ArrayList)zones[side]).Cast<string>());
    }
    const string Body="<w:p><w:r><w:t>טקסט</w:t></w:r></w:p>";
    internal static void Run(){
        WordHeader();ReadyMade();Rows();
    }
    static void WordHeader(){
        string field="<w:r><w:fldChar w:fldCharType='begin'/></w:r><w:r><w:instrText> STYLEREF \"כותרת 1\" \\* MERGEFORMAT </w:instrText></w:r><w:r><w:fldChar w:fldCharType='separate'/></w:r><w:r><w:t>ישן</w:t></w:r><w:r><w:fldChar w:fldCharType='end'/></w:r>";
        string header="<w:p><w:pPr><w:pStyle w:val='a3'/><w:bidi/><w:pBdr><w:bottom w:val='double' w:sz='4'/></w:pBdr></w:pPr>"+field
            +"<w:r><w:tab/></w:r><w:r><w:t>ספר</w:t></w:r><w:r><w:tab/></w:r><w:fldSimple w:instr=' PAGE \\* hebrew1 '><w:r><w:t>9</w:t></w:r></w:fldSimple></w:p>";
        string text=Heading("1","ראשון",false)+Body+"<w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>המשך</w:t></w:r></w:p>"+Heading("1","שני",true)+Body;
        var doc=Read(header,null,text);
        var book=Make(doc);
        string token=doc.Stories.Refs.Single();
        Require(book.Count==3&&String.Join(",",Enumerable.Range(0,3).Select(k=>book.Running(k).Refs[token]))=="ראשון,ראשון,שני","heading of each page");
        var para=doc.Stories.Sections[0].Parts["hdefault"][0];
        Require(para.RuleBelow==2&&para.RuleAbove==0,"border");
        var zones=PageStories.Split(para,s=>PageStories.Expand(s,15,20,"decimal",book.Running(2).Refs));
        Require(String.Join("/",zones.Select(z=>String.Concat(z.Select(r=>r.Text))))=="שני/ספר/טו","zones and number format");
        var page=Page(doc,book);
        Require(Zones(page,"top","odd")=="{כותרת 1}/ספר/{עמוד}"&&Zones(page,"bottom","odd")=="//"&&(bool)page["headerRule"]&&(string)page["pageNumFmt"]=="heb","Roshem zones");
        // One tab leads to the center stop of Word's header style.
        var one=Read("<w:p><w:pPr><w:pStyle w:val='a3'/></w:pPr><w:r><w:tab/><w:t>אמצע</w:t></w:r></w:p>",null,Body);
        Require(PageStories.Split(one.Stories.Sections[0].Parts["hdefault"][0],s=>s)[1].Count==1,"center stop");
        var tall=Read(String.Concat(Enumerable.Repeat("<w:p><w:r><w:t>שורה</w:t></w:r></w:p>",5)),null,Body);
        var high=Make(tall);
        Require(high.Vertical>high.Foot&&high.Foot==PageOptions.Pixels(high.Options.Top,96)&&high.Area==high.H-high.Vertical-high.Foot,"separate margins");
        var kept=Read("<w:p><w:fldSimple w:instr=' STYLEREF חסר '><w:r><w:t>שמור</w:t></w:r></w:fldSimple></w:p>",null,Body);
        Require(kept.Stories.Sections[0].Parts["hdefault"][0].Text=="שמור","unknown style");
    }
    static PageOptions With(Action<RunningHead> change){
        var o=PageOptions.Defaults();o.Head=o.Head.With(change);return o;
    }
    static void ReadyMade(){
        var layout=new LayoutProfile{Columns=2,Threshold=3};
        Require(!layout.Encode().Contains("head"),"unchanged XML by default");
        layout.Options=With(h=>{h.Layout=2;h.Title="ספר \"הדוגמה\"";h.Rule=3;h.Size=13;h.Chapter=3;h.Digits=true;h.BlankOpening=false;h.Font="David";});
        Require(LayoutProfile.Decode(layout.Encode()).Options.Same(layout.Options),"XML");
        Require(!layout.Options.Same(PageOptions.Defaults()),"change is seen");
        string next="<w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>המשך</w:t></w:r></w:p>";
        string footer="<w:p><w:fldSimple w:instr=' PAGE '><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p>";
        string text=Heading("1","הלכות",false)+Heading("2","סימן א",false)+Body+next+next+Heading("2","סימן ב",true)+Body+next;
        var doc=Read("<w:p><w:r><w:t>של Word</w:t></w:r></w:p>",footer,text);
        var options=With(h=>{h.Layout=1;h.Title="הספר";h.Chapter=3;});
        var book=Make(doc,options);
        Require(String.Join(",",Enumerable.Range(0,5).Select(k=>book.Running(k).Head))=="first,even,default,first,default","sides and opening pages");
        Require(book.Running(0).Part(true)==null&&book.Running(1).Refs["CHAPTER|3"]=="הלכות · סימן א"&&book.Running(4).Refs["CHAPTER|3"]=="הלכות · סימן ב","chapters");
        Func<int,string> shown=k=>String.Join("/",PageStories.Split(book.Running(k).Part(true)[0],s=>PageStories.Expand(s,book.Running(k).Number,5,"decimal",book.Running(k).Refs)).Select(z=>String.Concat(z.Select(r=>r.Text))));
        Require(shown(1)=="ב/הספר/הלכות · סימן א"&&shown(2)=="הלכות · סימן א/הספר/ג","outer number");
        Require(PageStories.OnlyNumber(doc.Stories.Sections[0].Parts["fdefault"])&&!PageStories.OnlyNumber(doc.Stories.Sections[0].Parts["hdefault"]),"number-only footer");
        var page=Page(doc,book);
        Require(Zones(page,"top","odd")=="{כותרת 1} · {כותרת 2}/הספר/{עמוד}"&&Zones(page,"top","even")=="{עמוד}/הספר/{כותרת 1} · {כותרת 2}"&&
            Zones(page,"bottom","odd")=="//"&&(bool)page["hdrFirst"]&&(bool)page["hdrDiffOddEven"]&&(string)page["pageNumFmt"]=="heb","Roshem zones, ready-made");
        // A chapter name of any length keeps the page breaks.
        var longer=Make(Read(null,null,text.Replace("סימן א",new StringBuilder().Insert(0,"סימן ארוך מאוד ",15).ToString())),options);
        Require(longer.Vertical==book.Vertical&&longer.Foot==book.Foot,"constant height");
        Require(Make(doc,options,book).Reused>0&&Make(doc,With(h=>{h.Layout=2;h.Title="הספר";}),book).Reused==0,"reuse after a header change");
        var apart=With(h=>{h.Layout=1;h.Title="הספר";h.Chapter=3;h.Gap=12;});
        Require(Make(doc,apart).Vertical-book.Vertical==PageOptions.Pixels(12,96)-PageOptions.Pixels(6,96),"gap to the text");
        using(var image=longer.Render(1,false,-1,CancellationToken.None))Require(Ink(image,longer),"drawing");
        Book early=null;
        Book.Build(doc,1,false,false,3,true,null,CancellationToken.None,0,-1,b=>{early=b;using(b.Render(0,false,-1,CancellationToken.None)){}},null,false,false,options);
        Require(early!=null,"first page before the count");
    }
    // The band holds ink, and none of it leaves the text width.
    static bool Ink(Bitmap image,Book book){
        bool any=false;
        for(int y=0;y<book.Vertical-4;y++)for(int x=0;x<image.Width;x++){
            if(image.GetPixel(x,y).R>120)continue;
            if(x<book.Margin-3||x>image.Width-book.Margin+3)return false;
            any=true;
        }
        return any;
    }
    static void Rows(){
        string next="<w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>המשך</w:t></w:r></w:p>";
        var doc=Read(null,null,Heading("1","הלכות",false)+Body+next);
        for(int layout=1;layout<=2;layout++)for(int rule=0;rule<RuleArt.Names.Length;rule++)foreach(int art in TitleArt.ForHeader){
            if(rule!=1&&art!=0)continue;
            var book=Make(doc,With(h=>{h.Layout=layout;h.Rule=rule;h.Art=art;h.Title="ספר";}));
            using(var image=book.Render(1,false,-1,CancellationToken.None))Require(Ink(image,book),"row "+layout+","+rule+","+art);
        }
    }
}
}
