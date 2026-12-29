using System;
using System.Linq;
using System.Threading;

namespace Roshem.Word {
// The expected values were measured in pages that Word itself exported.
static class FontChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"fonts, "+name);}
    const string Own="<w:rFonts w:ascii='Calibri' w:hAnsi='Calibri' w:cs='FrankRuehl'/><w:sz w:val='24'/><w:szCs w:val='28'/>";
    const string Latin="<w:rFonts w:ascii='Arial' w:hAnsi='Arial'/><w:b/><w:i/><w:sz w:val='40'/>",Rtl="<w:rtl/>";
    static Snapshot Read(string look,string style=Own,string theme="",string text="אבג",string lang="he-IL"){
        string xml="<package xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main' xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main'>"+
            "<w:settings><w:themeFontLang w:bidi='"+lang+"'/></w:settings>"+theme+"<w:styles><w:style w:type='paragraph' w:default='1' w:styleId='a'><w:rPr>"+style+"</w:rPr></w:style>"+
            "<w:style w:type='character' w:styleId='lat'><w:rPr>"+Latin+"</w:rPr></w:style></w:styles>"+
            "<w:body><w:p><w:r><w:rPr>"+look+"</w:rPr><w:t>"+text+"</w:t></w:r></w:p></w:body></package>";
        return new WordMarkup().Read(xml,null,false,CancellationToken.None);
    }
    static string Look(Snapshot doc){var f=doc.Items[0].Runs[0].Face;return f.Name+" "+f.Pt+" "+(int)f.Flags;}
    static void Same(string name,Snapshot doc,string expected){string got=Look(doc);Require(got==expected,name+": "+got);}
    internal static void Run(){Scripts();Theme();Absent();}
    static void Scripts(){
        Same("Latin settings on Hebrew",Read(Latin+Rtl),"FrankRuehl 14 0");
        Same("Latin character style on Hebrew",Read("<w:rStyle w:val='lat'/>"+Rtl),"FrankRuehl 14 0");
        Same("Hebrew settings",Read("<w:rFonts w:cs='David'/><w:bCs/><w:szCs w:val='36'/>"+Rtl),"David 18 1");
        Same("Hebrew without the mark",Read(Latin),"Arial 20 3");
        Same("complex script mark",Read(Latin+"<w:cs/>"),"FrankRuehl 14 0");
        Same("digits",Read(Latin+Rtl,text:"123"),"FrankRuehl 14 0");
        Same("mark in the style",Read("",Own+Rtl),"FrankRuehl 14 0");
        Same("mark turned off",Read("<w:rtl w:val='0'/>",Own+Rtl),"Calibri 12 0");
        Same("nothing defined",Read(Rtl,""),"Times New Roman 10 0");
    }
    static void Theme(){
        const string style="<w:rFonts w:cstheme='minorBidi'/>",hebrew="<a:font script='Hebr' typeface='Miriam'/>";
        Func<string,string,string> theme=(cs,scripts)=>"<a:minorFont><a:latin typeface='Calibri'/><a:cs typeface='"+cs+"'/><a:font script='Arab' typeface='Tahoma'/>"+scripts+"</a:minorFont>";
        Same("theme, Hebrew entry",Read(Rtl,style,theme("David",hebrew)),"Miriam 10 0");
        Same("theme, general entry",Read(Rtl,style,theme("David","")),"David 10 0");
        Same("theme, no entry",Read(Rtl,style,theme("","")),"Times New Roman 10 0");
        Same("theme, Arabic document",Read(Rtl,style,theme("",hebrew),lang:"ar-SA"),"Tahoma 10 0");
        Same("theme before a name beside it",Read("<w:rFonts w:cs='David' w:cstheme='minorBidi'/>"+Rtl,Own,theme("",hebrew)),"Miriam 14 0");
        Same("name over an inherited theme",Read("<w:rFonts w:cs='David'/>"+Rtl,style,theme("",hebrew)),"David 10 0");
    }
    static void Absent(){
        const string none="Roshem No Such Font";
        var doc=Read("<w:rFonts w:cs='"+none+"'/>"+Rtl);
        Require(Fonts.Missing(doc).SequenceEqual(new[]{none})&&Fonts.Notice(Fonts.Missing(doc)).Contains(none),"missing font is reported");
        Require(Fonts.Resolve(none)=="Arial"&&Fonts.Resolve("Arial")=="Arial","replacement");
        Require(Fonts.Missing(Read("<w:rFonts w:cs='Arial'/>"+Rtl)).Length==0&&Fonts.Notice(new string[0])=="","installed font");
        Require(Fonts.HasHebrew("Arial"),"Hebrew letters");
        if(Fonts.Installed("Consolas")!=null)Same("Latin font without Hebrew letters",Read("<w:rFonts w:ascii='Consolas'/>"),"Arial 12 0");
    }
}
}
