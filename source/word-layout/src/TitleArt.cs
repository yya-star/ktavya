using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;
using System.Xml.Linq;

namespace Roshem.Word {
// Ornaments of headings and of the running header: shaded strips, frames and lines.
// Every vertical size is taken from the baseline in units of the font size, because the
// line box of Hebrew fonts has a different empty space above the letters in each font.
internal static class TitleArt {
    internal static readonly string[] Names={"ללא עיטור","רצועה מואפרת","מואפרת סביב הכותרת","מואפרת מתפוגגת לצדדים","לבן על רקע כהה",
        "מסגרת","מסגרת כפולה","מואפרת עם מסגרת","קווים מעל ומתחת","קווים מהצדדים","קו מתחת"};
    internal static readonly string[] Tones={"בהיר","בינוני","כהה"};
    // The choices that suit a header line spread over the whole width.
    internal static readonly int[] ForHeader={0,1,3,4,5,6,7};
    // From the baseline to the edges of the strip.
    internal const float Above=1.12f,Below=.5f;
    // Room around the heading text and at its sides, in the same units.
    internal const float Room=.9f,Side=.7f;
    internal static Color Paper(int style,int tone){
        int v=style==4?new[]{105,72,38}[tone]:new[]{236,221,202}[tone];
        return Color.FromArgb(v,v,v);
    }
    internal static Color? Ink(int style){return style==0?(Color?)null:style==4?Color.White:Color.Black;}
    internal static float Em(IEnumerable<Piece> parts,Para p){
        float pt=p.Default.Pt;
        foreach(var t in parts)if(!t.Marker&&t.SourceNote==null&&!t.Space)pt=Math.Max(pt,t.Face.Pt);
        return pt*96/72;
    }
    static GraphicsPath Round(RectangleF r,float radius){
        float d=Math.Min(2*radius,Math.Min(r.Width,r.Height));
        var path=new GraphicsPath();
        path.AddArc(r.Left,r.Top,d,d,180,90);path.AddArc(r.Right-d,r.Top,d,d,270,90);
        path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);path.AddArc(r.Left,r.Bottom-d,d,d,90,90);
        path.CloseFigure();return path;
    }
    // strip spans the column, left and right are the edges of the text inside it.
    internal static void Draw(Graphics g,int style,int tone,RectangleF strip,float left,float right,float em){
        if(style==0||strip.Width<4||strip.Height<4)return;
        var save=g.Save();
        try{
            g.SmoothingMode=SmoothingMode.AntiAlias;
            var dark=Color.FromArgb(56,56,56);
            using(var fill=new SolidBrush(Paper(style,tone)))
            using(var ink=new SolidBrush(dark))
            using(var hair=new Pen(dark,.9f))
            using(var thick=new Pen(dark,1.9f)){
                if(style==1||style==4||style==7)g.FillRectangle(fill,strip);
                if(style==2){
                    float a=Math.Max(strip.Left,left-em*1.1f),b=Math.Min(strip.Right,right+em*1.1f);
                    using(var path=Round(new RectangleF(a,strip.Top,b-a,strip.Height),em*.55f))g.FillPath(fill,path);
                }
                if(style==3){
                    using(var brush=new LinearGradientBrush(strip,Color.White,Color.White,LinearGradientMode.Horizontal)){
                        brush.WrapMode=WrapMode.TileFlipX;
                        brush.InterpolationColors=new ColorBlend{Positions=new[]{0,.3f,.7f,1},
                            Colors=new[]{Color.White,fill.Color,fill.Color,Color.White}};
                        g.FillRectangle(brush,strip);
                    }
                }
                if(style==5||style==7)g.DrawRectangle(hair,strip.X+.5f,strip.Y,strip.Width-1,strip.Height);
                if(style==6){
                    g.DrawRectangle(thick,strip.X+1,strip.Y,strip.Width-2,strip.Height);
                    g.DrawRectangle(hair,strip.X+4,strip.Y+3,strip.Width-8,strip.Height-6);
                }
                if(style==8){
                    g.DrawLine(thick,strip.Left,strip.Top,strip.Right,strip.Top);
                    g.DrawLine(thick,strip.Left,strip.Bottom,strip.Right,strip.Bottom);
                }
                if(style==9){
                    float y=(strip.Top+strip.Bottom)/2,r=2.6f;
                    for(int k=0;k<2;k++){
                        float near=k==0?left-em*.8f:right+em*.8f,far=k==0?strip.Left:strip.Right;
                        if((k==0?near-far:far-near)<em)continue;
                        g.DrawLine(hair,near,y,far,y);
                        g.FillPolygon(ink,new[]{new PointF(near-r,y),new PointF(near,y-r),new PointF(near+r,y),new PointF(near,y+r)});
                    }
                }
                if(style==10)g.DrawLine(thick,strip.Left,strip.Bottom,strip.Right,strip.Bottom);
            }
        }finally{g.Restore(save);}
    }
}
// The ornament chosen for each heading level. Never changed in place.
internal sealed class TitleSet {
    internal const int Levels=4;
    readonly int[] styles;
    internal static readonly string[] Inks={"שחור בכותרות מעוצבות","שחור בכל הכותרות","כמו ב־Word"};
    internal readonly int Tone,Ink;
    internal TitleSet(int[] chosen=null,int tone=1,int ink=0){styles=chosen??new int[Levels];Tone=tone;Ink=ink;}
    internal int this[int level]{get{return level>=1&&level<=Levels?styles[level-1]:0;}}
    internal int For(Para p){return String.IsNullOrWhiteSpace(p.Text)?0:this[p.Level];}
    internal bool Any{get{return styles.Any(s=>s!=0);}}
    internal string Key{get{return String.Join(",",styles)+"|"+Tone+"|"+Ink;}}
    static readonly string plain=new TitleSet().Key;
    // null keeps the colors of the text.
    internal Color? InkFor(Para p){
        if(p.Level==10)return null;
        int style=For(p);
        if(style==4)return Color.White;
        return Ink==1?Color.Black:Ink==0?TitleArt.Ink(style):null;
    }
    // Documents without ornaments keep the XML they had.
    internal IEnumerable<XAttribute> Attributes(){
        if(Key==plain)return new XAttribute[0];
        return new[]{new XAttribute("titleArt",String.Join(",",styles)),new XAttribute("titleTone",Tone),new XAttribute("titleInk",Ink)};
    }
    internal static TitleSet Read(XElement x){
        string value=(string)x.Attribute("titleArt");
        if(value==null)return new TitleSet();
        var parts=value.Split(',');var chosen=new int[Levels];
        if(parts.Length!=Levels)throw new InvalidDataException("עיטורי הכותרות אינם תקינים.");
        for(int i=0;i<Levels;i++)if(!Int32.TryParse(parts[i],out chosen[i])||chosen[i]<0||chosen[i]>=TitleArt.Names.Length)
            throw new InvalidDataException("עיטורי הכותרות אינם תקינים.");
        return new TitleSet(chosen,PageOptions.ReadInt(x,"titleTone",1,0,TitleArt.Tones.Length-1),PageOptions.ReadInt(x,"titleInk",0,0,Inks.Length-1));
    }
}
internal sealed partial class Book {
    // Drawn before the text. The lines of one heading in one column share an ornament.
    void DrawTitles(Graphics g,Page page){
        if(!Options.Titles.Any)return;
        var items=page.Items;
        for(int i=0,next;i<items.Count;i=next){
            Spot first=items[i],last=first;
            next=i+1;
            int style=Options.Titles.For(first.Line.Para);
            if(style==0)continue;
            float left=Single.MaxValue,right=0,em=0;
            for(int k=i;k<items.Count;k++){
                Spot s=items[k];
                if(k>i&&(s.Line.Para!=first.Line.Para||s.Right!=first.Right||s.Line.Seq!=last.Line.Seq+1))break;
                float extra,pen=Metrics.PenStart(s.Line,Center,s.Right,s.Width,out extra);
                right=Math.Max(right,pen);left=Math.Min(left,pen-s.Line.Width);
                em=Math.Max(em,TitleArt.Em(s.Line.Parts,s.Line.Para));
                last=s;next=k+1;
            }
            float top=first.Y+first.Line.Before+first.Line.Baseline-TitleArt.Above*em;
            float bottom=last.Y+last.Line.Before+last.Line.Baseline+TitleArt.Below*em;
            TitleArt.Draw(g,style,Options.Titles.Tone,new RectangleF(first.Right-first.Width,top,first.Width,bottom-top),left,right,em);
        }
    }
}
}
