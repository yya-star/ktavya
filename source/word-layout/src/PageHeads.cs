using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Threading;

namespace Roshem.Word {
// Page headers and footers: what each page shows, the room it needs and its drawing.
// Text markers: \ue141NAME|...\ue141 = a field, \ue142 = center zone, \ue143 = far zone.
internal sealed class PageSection {
    internal Dictionary<string,List<Para>> Parts=new Dictionary<string,List<Para>>();
    internal int Start=-1,HeaderInset,FooterInset;
    internal bool DifferentFirst;
    internal string Format="decimal";
}
internal sealed class RunningPage {
    internal PageSection Section;
    internal string Head,Foot;
    internal int Number;
    internal Dictionary<string,string> Refs;
    internal List<Para> Part(bool head){
        List<Para> rows;
        return Section.Parts.TryGetValue(head?"h"+Head:"f"+Foot,out rows)?rows:null;
    }
}
internal static class RuleArt {
    internal static readonly string[] Names={"ללא קו","קו דק","קו כפול","קו עבה ודק"};
    internal static int Height(int style){return style==0?0:style==1?5:7;}
    internal static void Draw(Graphics g,int style,float left,float right,float y){
        if(style==0)return;
        using(var hair=new Pen(Color.FromArgb(40,40,40),.8f))
        using(var thick=new Pen(Color.FromArgb(40,40,40),1.9f)){
            g.DrawLine(style==3?thick:hair,left,y+3,right,y+3);
            if(style>1)g.DrawLine(hair,left,y+6,right,y+6);
        }
    }
}
// The headings in force on each page, for running titles and for Word's STYLEREF.
internal sealed class HeadingTrack {
    sealed class Mark {internal int Level;internal string Style,Text,Label;internal bool Top;}
    readonly List<string> tokens;
    readonly HashSet<string> styles=new HashSet<string>();
    readonly Dictionary<string,Mark> before=new Dictionary<string,Mark>(),initial=new Dictionary<string,Mark>();
    string first="",second="",closest="";
    internal HeadingTrack(List<string> wanted,Para[] source){
        tokens=wanted;
        foreach(string t in tokens)if(t.StartsWith("STYLEREF|"))styles.Add(t.Split(new[]{'|'},3)[2]);
        if(styles.Count>0)foreach(var p in source){
            if(!styles.Contains(p.Style)||initial.ContainsKey(p.Style))continue;
            var mark=Read(p,false);if(mark!=null)initial[p.Style]=mark;
        }
    }
    internal static string Clean(string text){
        var b=new StringBuilder();bool gap=false;
        foreach(char c in text){
            if(Char.IsWhiteSpace(c)||Char.IsControl(c)||(c>='\ue140'&&c<='\ue14f')){gap=b.Length>0;continue;}
            if(gap)b.Append(' ');
            gap=false;b.Append(c);
            if(b.Length>=300)break;
        }
        return b.ToString();
    }
    static Mark Read(Para p,bool top){
        string text=Clean(String.Concat(p.Runs.Where(r=>r.Note==null&&r.Label==0).Select(r=>r.Text)));
        string label=Clean(p.ListLabel??"");
        return text.Length+label.Length==0?null:new Mark{Level=p.Level,Style=p.Style,Text=text,Label=label,Top=top};
    }
    static string Full(Mark m){return m==null?"":(m.Label+" "+m.Text).Trim();}
    // A heading at the top of the page governs it. Otherwise the chapter carried from
    // the previous page, and before the first chapter the first heading on the page.
    static string Governing(List<Mark> marks,string carried){
        var top=marks.FirstOrDefault(m=>m.Top);
        return top!=null?Full(top):carried.Length>0?carried:Full(marks.FirstOrDefault());
    }
    internal Dictionary<string,string> Enter(Page page){
        if(tokens.Count==0)return null;
        var marks=new List<Mark>();
        bool top=true;
        foreach(var spot in page.Items){
            var p=spot.Line.Para;
            if(p.Level==10)top=false;
            if(!spot.Line.Starts||(p.Level>2&&!styles.Contains(p.Style)))continue;
            var mark=Read(p,top);if(mark!=null)marks.Add(mark);
        }
        var one=marks.Where(m=>m.Level==1).ToList();var two=marks.Where(m=>m.Level==2).ToList();
        string upper=Governing(one,first),lower=Governing(two,one.Any(m=>m.Top)?"":second);
        var result=new Dictionary<string,string>();
        foreach(string token in tokens){
            var parts=token.Split(new[]{'|'},3);
            if(parts[0]=="CHAPTER"){
                result[token]=parts[1]=="1"?upper:parts[1]=="2"?lower:
                    parts[1]=="3"?String.Join(" · ",new[]{upper,lower}.Where(t=>t.Length>0)):
                    Governing(marks.Where(m=>m.Level<=2).ToList(),closest);
                continue;
            }
            // Word's rule: the first (or with \l the last) on this page, then back, then forward.
            string style=parts[2];
            var here=marks.Where(m=>m.Style==style).ToList();
            Mark found=here.Count==0?null:parts[1].IndexOf('l')>=0?here.Last():here[0];
            if(found==null&&!before.TryGetValue(style,out found))initial.TryGetValue(style,out found);
            result[token]=found==null?"":parts[1].IndexOf('n')>=0?found.Label:found.Text;
        }
        foreach(var m in marks){
            before[m.Style]=m;
            if(m.Level>2)continue;
            closest=Full(m);
            if(m.Level==1){first=closest;second="";}else second=closest;
        }
        return result;
    }
}
internal sealed class PageStories {
    sealed class Rule {internal int Style;internal float Y;}
    sealed class Band {
        internal readonly List<Line> Lines=new List<Line>();
        internal readonly List<Rule> Rules=new List<Rule>();
        internal float Height,Em;
        internal int Art,Tone;
    }
    internal readonly List<PageSection> Sections=new List<PageSection>();
    internal readonly List<string> Refs=new List<string>();
    // Generated by RunningHead: the header follows the page side and sits close to the text.
    internal bool Generated,BlankOpening;
    internal bool Even,NeedsCount;
    internal string Key="";
    internal bool Active{get{return Key.Length>0;}}
    internal void Seal(){
        if(!Sections.Any(s=>s.Parts.Count>0||s.Start>=0||s.Format!="decimal"))return;
        var b=new StringBuilder().Append(Even).Append(Generated).Append(BlankOpening);
        foreach(var s in Sections){
            b.Append('|').Append(s.Start).Append('|').Append(s.Format).Append('|').Append(s.DifferentFirst)
                .Append('|').Append(s.HeaderInset).Append('|').Append(s.FooterInset);
            foreach(var item in s.Parts.OrderBy(pair=>pair.Key)){
                b.Append(item.Key);
                foreach(var p in item.Value){
                    b.Append('#').Append(p.Key.Length).Append(':').Append(p.Key).Append('|').Append(p.RuleAbove).Append('|').Append(p.RuleBelow);
                    var fields=p.Text.Split('\ue141');
                    for(int i=1;i<fields.Length;i+=2){
                        if(fields[i].StartsWith("NUMPAGES|"))NeedsCount=true;
                        if((fields[i].StartsWith("STYLEREF|")||fields[i].StartsWith("CHAPTER|"))&&!Refs.Contains(fields[i]))Refs.Add(fields[i]);
                    }
                }
            }
        }
        Key=b.ToString();
    }
    // Without refs (the measuring pass) a heading field gets sample text of one line.
    internal static string Expand(string value,int number,int pages,string format,Dictionary<string,string> refs=null,NumberStyle style=null){
        if(value.IndexOf('\ue141')<0)return value;
        var fields=value.Split('\ue141');
        for(int i=1;i<fields.Length;i+=2){
            string[] pieces=fields[i].Split('|');
            if(pieces[0]=="STYLEREF"||pieces[0]=="CHAPTER"){
                string text="אבג";
                if(refs!=null&&!refs.TryGetValue(fields[i],out text))text="";
                fields[i]=text;continue;
            }
            if(pieces.Length!=2)continue;
            bool total=pieces[0]=="NUMPAGES";
            string code=pieces[1];
            string fmt=code=="ROMAN"?"upperRoman":code=="roman"?"lowerRoman":code=="ALPHABETIC"?"upperLetter":
                code=="alphabetic"?"lowerLetter":code=="hebrew1"||code=="hebrew2"?code:code=="Arabic"||total?"decimal":format;
            fields[i]=total?Numerals.Print(pages,fmt):style==null?Numerals.Print(number,fmt):style.Place!=0?"":style.PageText(number,fmt);
        }
        return String.Join("",fields);
    }
    // 0 = where the line starts (right in Hebrew), 1 = center, 2 = the far edge.
    internal static int ZoneOf(Para p){
        if(p.Align=="center")return 1;
        return p.Align=="end"||p.Align==(p.Rtl?"left":"right")?2:0;
    }
    // Text runs per zone. expand resolves the fields of a whole run.
    internal static List<Run>[] Split(Para p,Func<string,string> expand){
        var zones=new[]{new List<Run>(),new List<Run>(),new List<Run>()};
        bool marked=p.Text.IndexOf('\ue142')>=0||p.Text.IndexOf('\ue143')>=0;
        int tabs=marked?0:p.Text.Count(c=>c=='\t');
        int zone=marked||tabs>0?0:ZoneOf(p);
        foreach(var run in p.Runs){
            string text=expand(run.Text);int from=0;
            for(int i=0;i<=text.Length;i++){
                char c=i==text.Length?'\0':text[i];
                if(i<text.Length&&c!='\ue142'&&c!='\ue143'&&c!='\t')continue;
                if(i>from)zones[zone].Add(new Run(text.Substring(from,i-from),run.Face));
                from=i+1;
                if(i==text.Length)break;
                int next=c=='\ue142'?1:c=='\ue143'?2:marked?zone:tabs==1?2:Math.Min(2,zone+1);
                if(next<=zone)zones[zone].Add(new Run(" ",run.Face));else zone=next;
            }
        }
        return zones;
    }
    static Line Single(List<Run> runs,Para source,Metrics m,CancellationToken token){
        var p=new Para{Runs=runs,Default=source.Default,Rtl=source.Rtl,Align="right",Leading=source.Leading};
        p.Seal();
        return m.Wrap(p,1000000,false,false,false,0,null,token)[0];
    }
    static List<Run> Head(List<Run> runs,int keep){
        var part=new List<Run>();
        foreach(var run in runs){
            bool end=keep<=run.Text.Length;
            string text=end?run.Text.Substring(0,keep).TrimEnd(' ','-','–',',',':',';','·')+"…":run.Text;
            part.Add(new Run(text,run.Face));
            if(end)break;
            keep-=run.Text.Length;
        }
        return part;
    }
    static Line Shorten(List<Run> runs,Para source,float limit,Metrics m,CancellationToken token){
        string all=String.Concat(runs.Select(r=>r.Text));
        int low=0,high=all.Length;
        while(low<high){
            int middle=(low+high+1)/2;
            if(Single(Head(runs,middle),source,m,token).Width<=limit)low=middle;else high=middle-1;
        }
        // End on a whole word, unless that gives up too much of the room.
        int word=low<all.Length&&all[low]!=' '&&low>0?all.LastIndexOf(' ',low-1):low;
        if(word>=low*.6f)low=word;
        else while(low>0&&low<all.Length&&Char.GetUnicodeCategory(all[low])==UnicodeCategory.NonSpacingMark)low--;
        return Single(Head(runs,low),source,m,token);
    }
    static void Put(Band band,Line line,float y,float right,float width){
        line.BandY=y;line.BandRight=right;line.BandWidth=width;line.CenterRule=2;band.Lines.Add(line);
    }
    // One line with up to three zones. Live text is shortened so that the center zone
    // stays in the same place on every page. Fixed text is only moved aside.
    static bool Compact(Band band,Para p,List<Run>[] zones,bool mayShorten,Metrics m,int width,ref float bottom,CancellationToken token){
        var lines=new Line[3];float total=0;int used=0;
        float gap=p.Default.Pt*96/72;
        for(int i=0;i<3;i++){
            if(zones[i].Count==0||zones[i].All(r=>r.Text.Trim().Length==0))continue;
            if(zones[i].Any(r=>r.Text.IndexOfAny(new[]{'\v','\f','\u000e'})>=0))return false;
            lines[i]=Single(zones[i],p,m,token);total+=lines[i].Width;used++;
        }
        if(!mayShorten&&total+gap*Math.Max(0,used-1)>width)return false;
        if(mayShorten&&used>0){
            var limits=new[]{(float)width,width,width};
            float side=Math.Max(lines[0]==null?0:lines[0].Width,lines[2]==null?0:lines[2].Width);
            if(lines[1]!=null){
                limits[1]=side==0?width:width-2*(gap+Math.Min(side,width*.25f));
                limits[0]=limits[2]=(width-Math.Min(lines[1].Width,limits[1]))/2-gap;
            }else if(used==2){
                // The shorter side keeps its full width, so a page number is never cut.
                float small=Math.Min(lines[0].Width,lines[2].Width),room=width-gap;
                limits[0]=limits[2]=Math.Max(room/2,room-small);
            }
            for(int i=0;i<3;i++)if(lines[i]!=null&&lines[i].Width>limits[i]+.5f)lines[i]=Shorten(zones[i],p,limits[i],m,token);
        }
        float ascent=0,height=0;
        foreach(var line in lines)if(line!=null)ascent=Math.Max(ascent,line.Baseline);
        for(int i=0;i<3;i++){
            var line=lines[i];if(line==null)continue;
            float start=0;
            if(i==2)start=width-line.Width;
            if(i==1){
                float low=lines[0]==null?0:lines[0].Width+gap;
                float high=width-line.Width-(lines[2]==null?0:lines[2].Width+gap);
                start=Math.Max(low,Math.Min((width-line.Width)/2,high));
            }
            Put(band,line,bottom+ascent-line.Baseline,p.Rtl?width-start:start+line.Width,line.Width);
            height=Math.Max(height,ascent-line.Baseline+line.Height);
        }
        if(used==0)height=Single(new List<Run>{new Run("א",p.Default)},p,m,token).Height;
        bottom+=height;
        return true;
    }
    static bool SameRules(Para a,Para b){return a.RuleAbove==b.RuleAbove&&a.RuleBelow==b.RuleBelow;}
    // An ornament surrounds the whole header, so the text keeps clear of its edges.
    static Band Rows(List<Para> items,Metrics m,int width,int number,int count,string fmt,Dictionary<string,string> refs,NumberStyle style,CancellationToken token){
        int art=items==null||items.Count==0?0:items[0].Art;
        if(art==0)return Flow(items,m,width,number,count,fmt,refs,style,token);
        float em=items[0].Default.Pt*96/72;int side=(int)(em*TitleArt.Side);
        var band=Flow(items,m,width-2*side,number,count,fmt,refs,style,token);
        if(band.Lines.Count==0)return band;
        float top=band.Lines.Min(l=>l.BandY+l.Baseline)-TitleArt.Above*em,bottom=band.Lines.Max(l=>l.BandY+l.Baseline)+TitleArt.Below*em;
        foreach(var line in band.Lines){line.BandY-=top;line.BandRight+=side;}
        band.Rules.Clear();band.Height=bottom-top;band.Art=art;band.Tone=items[0].Tone;band.Em=em;
        return band;
    }
    static Band Flow(List<Para> items,Metrics m,int width,int number,int count,string fmt,Dictionary<string,string> refs,NumberStyle style,CancellationToken token){
        var band=new Band();
        if(items==null)return band;
        for(int k=0;k<items.Count;k++){
            token.ThrowIfCancellationRequested();
            var p=items[k];
            // Word joins the border of neighbouring paragraphs that share it.
            if(p.RuleAbove>0&&(k==0||!SameRules(items[k-1],p))){
                band.Rules.Add(new Rule{Style=p.RuleAbove,Y=band.Height-2});band.Height+=RuleArt.Height(p.RuleAbove);
            }
            float y=band.Height+(k==0?0:Math.Min(6,p.Before)),bottom=y;
            var zones=Split(p,t=>Expand(t,number,count,fmt,refs,style));
            bool live=p.Text.Contains("\ue141STYLEREF|")||p.Text.Contains("\ue141CHAPTER|");
            if(!Compact(band,p,zones,live,m,width,ref bottom,token)){
                bool split=zones.Count(z=>z.Count>0)>1;
                for(int i=0;i<3;i++){
                    if(zones[i].Count==0)continue;
                    int part=p.Rtl?2-i:i,available=split?width/3-4:width;
                    var piece=new Para{Runs=zones[i],Default=p.Default,Rtl=p.Rtl,Leading=p.Leading,
                        Align=!split?p.Align:part==0?"left":part==2?"right":"center"};
                    piece.Seal();float cursor=y;
                    foreach(var line in m.Wrap(piece,available,false,false,false,0,null,token)){
                        Put(band,line,cursor,!split?width:(part+1)*width/3f-(part==2?0:2),available);
                        cursor+=line.Height;bottom=Math.Max(bottom,cursor);
                    }
                }
            }
            if(k+1<items.Count)bottom+=Math.Min(6,p.After);
            if(p.RuleBelow>0&&(k+1==items.Count||!SameRules(p,items[k+1]))){
                band.Rules.Add(new Rule{Style=p.RuleBelow,Y=bottom});bottom+=RuleArt.Height(p.RuleBelow);
            }
            band.Height=bottom;
        }
        return band;
    }
    const int EdgeRoom=24;
    // gap = the space between the header and the text.
    internal int Reserve(Metrics m,int width,int height,int margin,bool head,int gap,NumberStyle style,CancellationToken token){
        int result=margin;
        foreach(var section in Sections)foreach(var part in section.Parts){
            if((part.Key[0]=='h')!=head)continue;
            float h=Rows(part.Value,m,width,8888,8888,section.Format,null,style,token).Height;
            int need=head?(Generated?EdgeRoom:section.HeaderInset)+gap:section.FooterInset+8;
            if(h>0)result=Math.Max(result,need+(int)Math.Ceiling(h));
        }
        return Math.Min(height/4,result);
    }
    // A footer that holds nothing but the page number is redundant below a generated header.
    internal static bool OnlyNumber(List<Para> items){
        bool page=false;
        foreach(var p in items){
            var fields=p.Text.Split('\ue141');
            for(int i=0;i<fields.Length;i++){
                if(i%2==1){if(!fields[i].StartsWith("PAGE|"))return false;page=true;}
                else if(fields[i].Any(c=>!Char.IsWhiteSpace(c)&&c!='-'&&c!='–'&&c!='\ue142'&&c!='\ue143'))return false;
            }
        }
        return page;
    }
    void Paint(Graphics g,Metrics m,Band band,int width){
        TitleArt.Draw(g,band.Art,band.Tone,new RectangleF(0,0,width,band.Height),0,width,band.Em);
        foreach(var line in band.Lines)m.Draw(g,line,false,line.BandRight,line.BandY,line.BandWidth,TitleArt.Ink(band.Art));
        foreach(var rule in band.Rules)RuleArt.Draw(g,rule.Style,0,width,rule.Y);
    }
    internal void Draw(Graphics g,Metrics m,RunningPage pg,int count,int width,int height,int left,int top,int foot,int gap,NumberStyle style,CancellationToken token){
        bool hasPage=false;
        for(int side=0;side<2;side++){
            bool head=side==0;
            int margin=head?top:foot;
            var items=pg.Part(head);if(items==null)continue;
            if(items.Any(p=>p.Text.Contains("\ue141PAGE|")))hasPage=true;
            if(!head&&Generated&&pg.Part(true)!=null&&OnlyNumber(items))continue;
            var band=Rows(items,m,width,pg.Number,count,pg.Section.Format,pg.Refs??new Dictionary<string,string>(),style,token);
            float h=band.Height;if(h<=0)continue;
            float inset=Math.Min(margin*.65f,head?pg.Section.HeaderInset:pg.Section.FooterInset);
            if(head&&Generated)inset=Math.Max(6,margin-gap-h);
            float scale=Math.Min(1f,(margin-inset-6)/h);
            if(scale<=0)continue;
            var state=g.Save();
            try{
                g.TranslateTransform(left+width*(1-scale)/2,head?inset:height-inset-h*scale);
                g.ScaleTransform(scale,scale);
                Paint(g,m,band,width);
            }finally{g.Restore(state);}
        }
        if(style.Place==0&&!hasPage&&!Generated&&!pg.Section.Parts.Keys.Any(k=>k[0]=='f')&&!pg.Section.DifferentFirst)
            DrawNumber(g,style.PageText(pg.Number,pg.Section.Format),width+2*left,height,foot);
    }
    internal static void DrawNumber(Graphics g,string text,int width,int height,int margin){
        using(Font f=new Font("Segoe UI",14,GraphicsUnit.Pixel))
            g.DrawString(text,f,Brushes.SlateGray,(width-g.MeasureString(text,f).Width)/2,height-margin*.64f);
    }
}
internal sealed partial class Book {
    internal PageStories Stories;
    readonly List<RunningPage> runningPages=new List<RunningPage>();
    internal RunningPage Running(int page){return runningPages[page];}
    // A chapter that opens its page after a forced break.
    static bool Opens(Page page,Page prior){
        if(page.Items.Count==0)return false;
        var line=page.Items[0].Line;
        return line.Starts&&line.Para.Level<=2&&(line.BreakBefore==2||
            (prior.Items.Count>0&&prior.Items[prior.Items.Count-1].Line.BreakAfter==2));
    }
    internal void BuildStories(Para[] source){
        runningPages.Clear();
        if(!Stories.Active)return;
        var track=new HeadingTrack(Stories.Refs,source);
        int previous=-1,number=0;
        for(int k=0;k<Pages.Count;k++){
            var page=Pages[k];
            int index=page.Items.Count>0?page.Items[0].Line.Para.Section:Math.Max(previous,0);
            index=Math.Min(index,Stories.Sections.Count-1);
            PageSection section=Stories.Sections[index];
            bool first=previous!=index;
            number=Options.Numbers.Start>0?Options.Numbers.Start+k:first&&section.Start>=0?section.Start:number+1;
            string side=number%2==0?"even":"default";
            string variant=first&&section.DifferentFirst?"first":Stories.Even?side:"default";
            string head=!Stories.Generated?variant:Stories.BlankOpening&&(first||Opens(page,Pages[k-1]))?"first":side;
            runningPages.Add(new RunningPage{Section=section,Head=head,Foot=variant,Number=number,Refs=track.Enter(page)});
            previous=index;
        }
    }
}
}
