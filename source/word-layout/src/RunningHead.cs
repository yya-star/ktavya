using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using System.Xml.Linq;

namespace Roshem.Word {
// A ready-made running header for Torah books, instead of the header written in Word.
// It is built as ordinary header paragraphs, so measuring, drawing and export are shared.
internal sealed class RunningHead {
    internal static readonly string[] Layouts={"לפי הכותרת ב־Word","מספר בחוץ · שם הספר במרכז · פרק בפנים","שם הספר בעמוד הימני · פרק בשמאלי"};
    internal static readonly string[] Chapters={"הכותרת הקרובה (1 או 2)","כותרת 1","כותרת 2","כותרת 1 · כותרת 2"};
    internal int Layout,Chapter,Rule=1,Size=11;
    // Gap to the text in mm, also below a header written in Word.
    internal int Gap=6,Art,Tone=1;
    // An empty font follows the body text.
    internal string Title="",Font="";
    internal bool Digits,BlankOpening=true;
    internal RunningHead With(Action<RunningHead> change){
        var next=(RunningHead)MemberwiseClone();change(next);return next;
    }
    internal string Key{get{return String.Join("|",new object[]{Layout,Chapter,Rule,Size,Digits,BlankOpening,Gap,Art,Tone,Font,Title});}}
    static readonly string plain=new RunningHead().Key;
    // Documents that never chose a header keep the XML they had.
    internal IEnumerable<XAttribute> Attributes(){
        if(Key==plain)return new XAttribute[0];
        return new[]{new XAttribute("headLayout",Layout),new XAttribute("headChapter",Chapter),
            new XAttribute("headRule",Rule),new XAttribute("headSize",Size),new XAttribute("headDigits",Digits),
            new XAttribute("headBlankOpening",BlankOpening),new XAttribute("headGap",Gap),
            new XAttribute("headArt",Art),new XAttribute("headTone",Tone),new XAttribute("headFont",Font),new XAttribute("headTitle",Title)};
    }
    internal static RunningHead Read(XElement x){
        return new RunningHead{Layout=PageOptions.ReadInt(x,"headLayout",0,0,Layouts.Length-1),
            Chapter=PageOptions.ReadInt(x,"headChapter",0,0,Chapters.Length-1),
            Rule=PageOptions.ReadInt(x,"headRule",1,0,RuleArt.Names.Length-1),
            Size=PageOptions.ReadInt(x,"headSize",11,7,20),Gap=PageOptions.ReadInt(x,"headGap",6,2,20),
            Art=PageOptions.ReadInt(x,"headArt",0,0,TitleArt.Names.Length-1),
            Tone=PageOptions.ReadInt(x,"headTone",1,0,TitleArt.Tones.Length-1),
            Digits=(bool?)x.Attribute("headDigits")??false,
            BlankOpening=(bool?)x.Attribute("headBlankOpening")??true,
            Font=HeadingTrack.Clean((string)x.Attribute("headFont")??""),
            Title=HeadingTrack.Clean((string)x.Attribute("headTitle")??"")};
    }
    // Zones run from the right edge of the page. An even page is the right one of an
    // open Hebrew book, so its outer edge is the right edge.
    List<Para> Side(bool right,Face face){
        string number="\ue141PAGE|"+(Digits?"Arabic":"hebrew1")+"\ue141",chapter="\ue141CHAPTER|"+Chapter+"\ue141";
        string far=Layout==1?chapter:"",center=Layout==1||right?Title:chapter;
        string text=right?number+"\ue142"+center+"\ue143"+far:far+"\ue142"+center+"\ue143"+number;
        var p=new Para{Default=face,RuleBelow=Art==0?Rule:0,Art=Art,Tone=Tone};
        p.Runs.Add(new Run(text,face));p.Seal();
        return new List<Para>{p};
    }
    internal PageStories Apply(PageStories word,Para[] source){
        if(Layout==0)return word;
        var body=source.FirstOrDefault(p=>p.Level==10&&p.Text.Length>0);
        var face=new Face{Name=Font.Length>0?Font:body==null?"David":body.Default.Name,Pt=Size};
        var result=new PageStories{Generated=true,BlankOpening=BlankOpening,Even=word.Even};
        foreach(var from in word.Sections.Count>0?word.Sections:new List<PageSection>{new PageSection()}){
            var part=new PageSection{Start=from.Start,Format=from.Format,HeaderInset=from.HeaderInset,
                FooterInset=from.FooterInset,DifferentFirst=from.DifferentFirst};
            foreach(var item in from.Parts)if(item.Key[0]=='f')part.Parts[item.Key]=item.Value;
            part.Parts["hdefault"]=Side(false,face);part.Parts["heven"]=Side(true,face);
            result.Sections.Add(part);
        }
        result.Seal();
        return result;
    }
}
public partial class Pane {
    // The Title property of the document, or its file name.
    string BookTitle(){
        object properties=null,entry=null;
        try{
            dynamic doc=BoundDocument();
            try{
                properties=(object)doc.BuiltInDocumentProperties;
                entry=(object)((dynamic)properties)["Title"];
                string title=HeadingTrack.Clean((string)((dynamic)entry).Value??"");
                if(title.Length>0)return title;
            }catch(Exception){/* The property may be unset. The file name follows. */}
            return HeadingTrack.Clean(Path.GetFileNameWithoutExtension((string)doc.Name)??"");
        }catch(Exception){return "";}
        finally{Release(entry);Release(properties);}
    }
}
}
