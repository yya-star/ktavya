using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Xml.Linq;

namespace Roshem.Word {
// Places where the file says something else than what it seems to say.
internal sealed partial class WordMarkup {
    internal bool Endnotes=Habits.Endnotes;
    // "left" is the side where the line starts, so in a right to left paragraph it is the
    // right one. Alignment and indents are read as written and turned here, once.
    static void Settle(Para p){
        string side=p.Align;
        if(side=="start")side="left";else if(side=="end")side="right";
        if(p.Rtl&&(side=="left"||side=="right"))side=side=="left"?"right":"left";
        if(side.EndsWith("Kashida",StringComparison.Ordinal))side="both";
        p.Align=side;
        if(p.Rtl){float left=p.Left;p.Left=p.Right;p.Right=left;}
    }
    static bool Removed(XElement e){return e.Ancestors().Any(t=>t.Name==w+"del"||t.Name==w+"moveFrom");}
    static void Hidden(XElement look,ref bool hidden){
        var e=look==null?null:look.Element(w+"vanish");
        if(e!=null)hidden=On(e);
    }
    static Run Symbol(XElement e,Face face){
        int code;
        if(!Int32.TryParse(Attr(e,"char"),NumberStyles.HexNumber,CultureInfo.InvariantCulture,out code)||code<32||code>0xffff||Char.IsSurrogate((char)code))return null;
        var look=face.Copy();
        if(!String.IsNullOrWhiteSpace(Attr(e,"font")))look.Name=Attr(e,"font");
        return new Run(((char)code).ToString(),look);
    }
    // Word counts the end of a table row as a paragraph too.
    static void Count(XElement e,Dictionary<XElement,int> numbers,ref int total){
        if(e.Name==w+"p"){numbers[e]=++total;return;}
        foreach(var child in e.Elements())if(child.Name.Namespace==w)Count(child,numbers,ref total);
        if(e.Name==w+"tr")total++;
    }
    static void NoteFormat(XDocument x,XElement body,Snapshot target){
        var places=body.Descendants(w+"sectPr").Concat(x.Descendants(w+"settings")).Select(e=>e.Element(w+"footnotePr")).Where(e=>e!=null).ToList();
        target.NoteFormat=places.Select(e=>Val(e,"numFmt")).FirstOrDefault(t=>t!=null)??"";
        target.NoteStart=Math.Max(1,Math.Min(100000,Num(places.Select(e=>Val(e,"numStart")).FirstOrDefault(t=>t!=null),1)));
        target.AddSpacing=On(x.Descendants(w+"doNotUseHTMLParagraphAutoSpacing").FirstOrDefault());
    }
    // The text that Word reports marks an unbreakable hyphen and the end of a section differently.
    internal static bool SameText(string word,int at,string text,int from,int length){
        if(at<0||from<0||at+length>word.Length||from+length>text.Length)return false;
        for(int i=0;i<length;i++){
            char a=word[at+i],b=text[from+i];
            if(a!=b&&!(a=='\u001e'&&b=='\u2011')&&!(a=='\f'&&b=='\r'))return false;
        }
        return true;
    }
}
}
