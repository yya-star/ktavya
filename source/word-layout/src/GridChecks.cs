using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Xml.Linq;

namespace Roshem.Word {
// Lines level across the columns.
static class GridChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"line grid, "+name);}
    static Para Text(int words,float size,int level,float after,Para note=null){
        var face=new Face{Pt=size};
        var p=new Para{Default=face,Rtl=true,Align="both",Level=level,After=after,Style=level==10?"א":"כותרת"};
        string all=String.Join(" ",Enumerable.Range(0,words).Select(i=>i%3==0?"דברים":i%3==1?"של":"טעם"));
        p.Runs.Add(new Run(all,face));
        if(note!=null){
            var up=face.Copy();up.Super=true;
            p.Runs.Add(new Run("\u0002",up){Note=new List<Para>{note}});
        }
        // As in Word: the size of a note is set on its text, and its paragraph keeps a larger one.
        if(size==9)p.Default=new Face{Pt=12};
        p.Seal();return p;
    }
    static Snapshot Sample(){
        var list=new List<Para>();
        for(int i=0;i<24;i++){
            if(i%9==4)list.Add(Text(3,17,4,5));
            list.Add(Text(35+i*13%60,12,10,i%4*5,i%3==0?Text(30+i,9,10,0):null));
        }
        return new Snapshot(String.Concat(list.Select(p=>p.Text+"\r")),list.ToArray(),true);
    }
    static Book Make(Snapshot doc,bool grid,bool align=true){
        var o=PageOptions.Defaults();o.LineGrid=grid;
        return Book.Build(doc,2,true,false,3,align,null,CancellationToken.None,0,-1,null,null,true,true,o);
    }
    static float Pen(Spot s){return s.Y+s.Line.Before+s.Line.Baseline;}
    // The number of lines away from the common positions of their page.
    static int Off(List<Spot> spots,float step){
        int off=0;float zero=-1;
        foreach(var s in spots){
            if(!s.Line.Grid)continue;
            if(zero<0)zero=Pen(s);
            float rest=((Pen(s)-zero)%step+step)%step;
            if(Math.Min(rest,step-rest)>.2f)off++;
        }
        return off;
    }
    internal static void Run(){
        var doc=Sample();
        foreach(bool align in new[]{true,false}){
            var book=Make(doc,true,align);
            Require(book.BodyGrid!=null&&book.NoteGrid!=null&&book.Count>1,"found");
            Require(book.Pages.All(p=>Off(p.Items,book.BodyGrid.Step)==0),"body lines");
            Require(book.Pages.All(p=>Off(p.Footer,book.NoteGrid.Step)==0),"note lines");
            Require(book.Pages.SelectMany(p=>p.Items).Where(s=>s.Line.Para.Level==10).All(s=>s.Line.Grid),"all body text");
        }
        var old=Make(doc,false);
        Require(old.BodyGrid==null&&old.Pages.SelectMany(p=>p.Items).All(s=>!s.Line.Grid),"off");
        // The number of a note does not take a line of its own.
        var level=Make(doc,true);
        Require(level.Blocks.SelectMany(b=>b.Lines).Where(l=>l.Grid&&l.Notes.Count>0&&!l.Starts&&!l.Ends).All(l=>Math.Abs(l.Height-level.BodyGrid.Step)<.1f),"note number");
        var notes=level.Pages.SelectMany(p=>p.Footer).Select(s=>s.Line).Where(l=>l.Grid&&!l.Ends).ToList();
        Require(notes.Any(l=>l.Parts.Any(t=>t.Marker))&&notes.All(l=>Math.Abs(l.Height-level.NoteGrid.Step)<.1f),"label of a note");
        string saved=new LayoutProfile{Columns=2,Threshold=3,Options=PageOptions.Defaults()}.Encode();
        var x=XElement.Parse(saved);x.Attribute("lineGrid").Remove();
        var turned=PageOptions.Defaults();turned.LineGrid=false;
        Require(LayoutProfile.Decode(x.ToString()).Options.LineGrid,"layouts saved before it");
        Require(!LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=turned}.Encode()).Options.LineGrid,"turned off in a document");
        Require(!turned.Same(PageOptions.Defaults())&&!turned.Copy().LineGrid,"switch");
    }
}
}
