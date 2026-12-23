using System;
using System.Drawing;
using System.Linq;
using System.Threading;
using System.Xml.Linq;

namespace Roshem.Word {
// Reading a document the way Word shows it, and finding places in it.
static class WordChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"word, "+name);}
    const string Styles="<w:styles><w:style w:type='paragraph' w:default='1' w:styleId='a'><w:pPr><w:bidi/></w:pPr></w:style>"+
        "<w:style w:type='paragraph' w:styleId='gone'><w:basedOn w:val='a'/><w:rPr><w:vanish/></w:rPr></w:style></w:styles>";
    static string P(string text,string look=""){return "<w:p><w:pPr>"+look+"</w:pPr>"+(text.StartsWith("<")?text:"<w:r><w:t xml:space='preserve'>"+text+"</w:t></w:r>")+"</w:p>";}
    static Snapshot Read(string body,string raw=null,bool endnotes=true,string more=""){
        string xml="<package xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'>"+Styles+more+"<w:body>"+body+"</w:body></package>";
        return new WordMarkup{Endnotes=endnotes}.Read(xml,raw,raw!=null,CancellationToken.None);
    }
    static Book Make(Snapshot doc,Action<PageOptions> change=null){
        var o=PageOptions.Defaults();if(change!=null)change(o);
        return Book.Build(doc,1,false,false,3,false,null,CancellationToken.None,0,-1,null,null,false,true,o);
    }
    internal static void Run(){Sides();Marks();Order();Spacing();Places();Numbers();}
    static void Sides(){
        Func<string,Para> read=look=>Read(P("אבג",look)).Items[0];
        string ltr="<w:bidi w:val='0'/>";
        Require(read("").Align=="right"&&read("<w:jc w:val='left'/>").Align=="right"&&read("<w:jc w:val='right'/>").Align=="left"&&
            read("<w:jc w:val='end'/>").Align=="left"&&read("<w:jc w:val='mediumKashida'/>").Align=="both","alignment, right to left");
        Require(read(ltr).Align=="left"&&read(ltr+"<w:jc w:val='right'/>").Align=="right","alignment, left to right");
        var p=read("<w:ind w:left='1500' w:right='300'/>");
        Require(p.Right==100&&p.Left==20&&read(ltr+"<w:ind w:left='1500'/>").Left==100&&read("<w:ind w:start='1500'/>").Right==100,"indents");
    }
    static void Marks(){
        var doc=Read(P("<w:moveFrom><w:r><w:t>אב</w:t></w:r></w:moveFrom><w:del><w:r><w:t>גד</w:t></w:r></w:del><w:moveTo><w:r><w:t>הו</w:t></w:r></w:moveTo>")+
            P("נסתר","<w:pStyle w:val='gone'/>")+P("<w:r><w:rPr><w:vanish/></w:rPr><w:t>זח</w:t></w:r><w:r><w:sym w:font='Wingdings' w:char='F04A'/></w:r>"));
        Require(doc.Items[0].Text=="הו"&&doc.Items[1].Text==""&&doc.Items[2].Text=="\uf04a"&&doc.Items[2].Runs[0].Face.Name=="Wingdings","moved, hidden and symbols");
        string body=P("<w:r><w:t>אב</w:t></w:r><w:r><w:endnoteReference w:id='4'/></w:r>"),note="<w:endnotes><w:endnote w:id='4'>"+P("הערת סיום")+"</w:endnote></w:endnotes>";
        Require(Read(body,null,true,note).Items[0].NoteCount==1&&Read(body,null,false,note).Items[0].NoteCount==0,"endnotes");
    }
    static string Drawn(string text,bool rtl){
        var p=new Para{Default=new Face(),Rtl=rtl,Align=rtl?"right":"left"};p.Runs.Add(new Run(text,p.Default));p.Seal();
        using(var m=new Metrics()){
            var line=m.Wrap(p,5000,false,false,false,0,null,CancellationToken.None)[0];bool[] foreign;
            Require(String.Concat(line.Parts.Select(t=>t.Text))==text,"text order");
            return String.Join("|",Metrics.Order(line,out foreign).Select(i=>line.Parts[i].Text).Where(t=>t!=" "));
        }
    }
    // The words from right to left.
    static void Order(){
        Require(Drawn("אב Word, two 2016 גד",true)=="אב|2016|two|,|Word|גד","Latin words");
        Require(Drawn("אב (One Two) גד",true)=="אב|(|Two|One|)|גד","brackets");
        Require(Drawn("אב 12 34 גד",true)=="אב|12|34|גד"&&Drawn("one אב גד two",false)=="two|אב|גד|one","numbers and Hebrew words");
    }
    static float Gap(Book book){return book.Blocks[1].Lines[0].Before+book.Blocks[0].Lines.Last().After;}
    static void Spacing(){
        string a="<w:spacing w:after='300'/>",b="<w:spacing w:before='450'/>",same="<w:contextualSpacing/>";
        var two=Read(P("אב",a)+P("גד",b));
        Require(Math.Abs(Gap(Make(two))-30)<.1f&&Math.Abs(Gap(Make(two,o=>o.WordSpacing=false))-50)<.1f,"the larger space");
        Require(Gap(Make(Read(P("אב",same+a)+P("גד",same+b))))==0,"no space inside a style");
        var tight=Read(P("אב","<w:spacing w:line='150' w:lineRule='exact'/>"));
        Require(Make(tight).Blocks[0].Lines[0].Height==10&&Make(tight,o=>o.WordSpacing=false).Blocks[0].Lines[0].Height>10,"exact line height");
        Require(Read(P("אב","<w:spacing w:before='100' w:beforeAutospacing='1'/>")).Items[0].Before>18,"automatic spacing");
        var kept=LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=PageOptions.Defaults()}.Encode()).Options;
        var x=XElement.Parse(new LayoutProfile{Columns=2,Threshold=3,Options=PageOptions.Defaults()}.Encode());x.Attribute("wordSpacing").Remove();
        Require(kept.WordSpacing&&!LayoutProfile.Decode(x.ToString()).Options.WordSpacing,"saved layouts keep their pages");
    }
    static void Places(){
        string cell="<w:tc>"+P("תא")+"</w:tc>";
        string body=P("ראש")+"<w:tbl><w:tr>"+cell+cell+"</w:tr></w:tbl>"+P("סוף דבר");
        var doc=Read(body,"ראש\rתא\r\aתא\r\a\r\aסוף דבר\r");
        Require(!doc.Exact&&doc.Linked&&doc.WordParagraphs==5&&doc.Numbers.SequenceEqual(new[]{1,2,3,5}),"paragraph numbers");
        Require(doc.Find(new WordPlace{Paragraph=5,Offset=4,Total=5})==14&&doc.Find(new WordPlace{Paragraph=4,Total=5})==7&&
            doc.Find(new WordPlace{Paragraph=5,Total=6})==-1,"place in the text");
        Require(Snapshot.OffsetInWord("א\u001eב\u001fג\r","א\u2011בג",3)==4&&Snapshot.OffsetInWord("אב","אג",1)==-1,"offset in Word");
        Require(Read(P("א")+P("ב"),"א\fב\r").Exact,"end of a section");
    }
    static void Numbers(){
        string note="<w:footnotes><w:footnote w:id='4'>"+P("הערה")+"</w:footnote></w:footnotes>";
        Func<string,Snapshot> read=kind=>Read(P("<w:r><w:t>אב</w:t></w:r><w:r><w:footnoteReference w:id='4'/></w:r>")+"<w:sectPr><w:footnotePr><w:numFmt w:val='"+kind+"'/><w:numStart w:val='3'/></w:footnotePr></w:sectPr>",null,true,note);
        Func<string,int,string> mark=(kind,choice)=>Make(read(kind),o=>o.Numbers=o.Numbers.With(n=>n.Notes=choice)).Blocks[0].Lines[0].Parts.Last().Text;
        Require(mark("hebrew1",2)=="ג"&&mark("decimal",2)=="3"&&mark("lowerRoman",2)=="iii"&&mark("hebrew1",0)=="1"&&mark("decimal",1)=="א","note numbers as in Word");
    }
}
}
