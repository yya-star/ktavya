using System;
using System.Collections.Generic;
using System.Linq;

namespace Roshem.Word {
// One set of line positions for all columns. Every line of ordinary text takes a whole
// number of steps, so lines stay level across the columns wherever a column is cut.
internal sealed class LineGrid {
    // The distance between lines and the place of the baseline inside it.
    internal float Step,Base,Bottom;
    internal string Key{get{return Step+"|"+Base+"|"+Bottom;}}
    // A small part of the empty space above letters may be shared by two lines.
    const float Slack=1.18f;

    static Face Main(Para p){
        var weight=new Dictionary<string,int>();Face best=null;int most=0;
        foreach(var run in p.Runs){
            if(run.Note!=null||run.Face.Super||String.IsNullOrWhiteSpace(run.Text))continue;
            int sum;weight.TryGetValue(run.Face.Key,out sum);
            weight[run.Face.Key]=sum+=run.Text.Length;
            if(sum>most){most=sum;best=run.Face;}
        }
        return best;
    }
    // The lines of one paragraph as they are without a grid.
    static LineGrid Of(Para p,Face face,Metrics m,bool exact){
        var piece=m.Measure("א",face,0,false);
        float height=Metrics.LineHeight(p,piece.Height,exact);
        return new LineGrid{Step=height,Base=piece.Base,Bottom=piece.Height-piece.Base};
    }
    // The lines that hold most of the text. null when there is no text.
    internal static LineGrid Find(IEnumerable<Para> list,Metrics m,bool exact){
        var weight=new Dictionary<string,int>();LineGrid best=null;int most=0;
        foreach(var p in list){
            if(p.Level!=10||String.IsNullOrWhiteSpace(p.Text))continue;
            var face=Main(p);if(face==null)continue;
            var grid=Of(p,face,m,exact);int sum;
            weight.TryGetValue(grid.Key,out sum);weight[grid.Key]=sum+=p.Text.Length;
            if(sum>most){most=sum;best=grid;}
        }
        return best!=null&&best.Step>=6&&best.Step<=200?best:null;
    }
    // Text of a clearly different size keeps its own lines. The text after it returns to the grid.
    internal bool Suits(Para p,Metrics m,bool exact){
        var face=Main(p);
        if(face==null)return true;
        var own=Of(p,face,m,exact);
        return own.Step>=Step*.8f&&own.Step<=Step*1.12f&&own.Base<=Base*Slack+1;
    }
    // A space between paragraphs in whole lines. A trace of space is dropped.
    internal int Lines(float space){
        return space<Step*.25f?0:Math.Max(1,Math.Min(6,(int)Math.Round(space/Step)));
    }
    internal void Place(Line line,float before,float after){
        // A raised note number, a larger label or a larger space does not push its line down.
        float rise=0,drop=0;
        foreach(var t in line.Parts)if(!t.Face.Super&&!t.Marker&&!t.Space&&!t.NonBreaking){rise=Math.Max(rise,t.Base);drop=Math.Max(drop,t.Height-t.Base);}
        if(rise==0){rise=line.Baseline;drop=line.Bottom;}
        int down=0;
        while(rise>down*Step+Base*Slack+1)down++;
        float level=down*Step+Base,spare=Math.Max(Step*.15f,Base+Bottom-Step);
        int slots=down+1;
        while(level+drop>slots*Step+spare)slots++;
        int above=Lines(before),below=Lines(after);
        line.Grid=true;line.Skip=above*Step;
        line.Baseline=Math.Min(rise,level);line.Bottom=Math.Max(0,Math.Min(drop,slots*Step-level));
        line.Before=line.Skip+level-line.Baseline;
        line.Height=(above+slots+below)*Step;line.After=below*Step;
    }
    // Places given columns on the grid. The shorter column gets whole lines between its
    // paragraphs. A difference of one line is left where no space is seen yet, unless a paragraph can be fitted.
    internal static ColumnPlan Level(List<Spot> rows,int[] ends,float step,bool align){
        int n=rows.Count,k=ends.Length;
        var p=new ColumnPlan{Ends=ends,Y=new float[n],Step=step};
        var bottom=new float[k];
        for(int c=0;c<k;c++){
            int begin=c==0?0:ends[c-1],end=ends[c],own=begin;
            Line head=rows[begin].Line,first=rows[0].Line;
            // The space above a paragraph is not repeated at the top of the next column.
            float y=c==0||!head.Grid?0:(first.Grid?first.Skip:0)-head.Skip;
            for(int j=begin;j<end;j++){
                Line line=rows[j].Line;
                if(line.Grid){
                    double at=Math.Ceiling(y/step-.01)*step;
                    float slack=(float)(at-y);
                    // Above a heading rather than below it.
                    if(slack>.02f&&own>begin&&own<j&&rows[own].Line.Starts)for(int i=own;i<j;i++)p.Y[i]+=slack;
                    y=(float)at;own=j+1;
                }
                p.Y[j]=y;y+=line.Height;
            }
            Line tail=rows[end-1].Line;
            bottom[c]=y-tail.After;p.Tail=Math.Max(p.Tail,tail.After);
        }
        float target=bottom.Max();
        p.Height=target+p.Tail;
        if(align)for(int c=0;c<k;c++){
            int begin=c==0?0:ends[c-1],end=ends[c],add=(int)Math.Floor((target-bottom[c]+.5f)/step);
            if(add<1)continue;
            var gaps=Enumerable.Range(begin,end-begin).Where(j=>j>begin&&rows[j].Line.Starts&&rows[j-1].Line.Para.Level==10).ToList();
            // A single line is added only to a space that is already seen.
            if(add==1)gaps=gaps.Where(j=>rows[j].Line.Skip>0||rows[j-1].Line.After>=step*.9f).ToList();
            if(gaps.Count==0)continue;
            add=Math.Min(add,2*gaps.Count);
            for(int g=0;g<gaps.Count;g++){
                int lines=(g+1)*add/gaps.Count-g*add/gaps.Count;
                if(lines>0)for(int j=gaps[g];j<end;j++)p.Y[j]+=lines*step;
            }
            bottom[c]+=add*step;p.Kind=1;
        }
        p.Spread=k<2?0:bottom.Max()-bottom.Min();
        return p;
    }
    // Cuts are chosen by plain heights, which count the space at the edges of a column.
    // The neighbouring lines are tried as well.
    internal static ColumnPlan Best(List<Spot> rows,int[] ends,float step,bool align,Func<int,bool> allowed){
        var best=Level(rows,ends,step,false);
        if(ends.Length>1&&best.Spread>.5f)for(int c=0;c<ends.Length-1;c++)foreach(int move in new[]{-1,1}){
            var trial=(int[])ends.Clone();int cut=trial[c]+=move;
            if(cut<=(c==0?0:trial[c-1])||cut>=trial[c+1]||!allowed(cut))continue;
            var plan=Level(rows,trial,step,false);
            if(plan.Height<best.Height-.5f||plan.Height<best.Height+.5f&&plan.Spread<best.Spread-.5f)best=plan;
        }
        return align?Level(rows,best.Ends,step,true):best;
    }
}
internal sealed partial class Book {
    internal LineGrid BodyGrid,NoteGrid;
    void FindGrids(Para[] items,Metrics m){
        if(!Options.LineGrid)return;
        BodyGrid=LineGrid.Find(items,m,Options.WordSpacing);
        NoteGrid=LineGrid.Find(items.SelectMany(p=>p.Runs).Where(r=>r.Note!=null).SelectMany(r=>r.Note),m,Options.WordSpacing);
    }
    bool SameGrids(Book other){
        return (BodyGrid==null?"":BodyGrid.Key)==(other.BodyGrid==null?"":other.BodyGrid.Key)&&
            (NoteGrid==null?"":NoteGrid.Key)==(other.NoteGrid==null?"":other.NoteGrid.Key);
    }
    // One line of difference is all that an odd number of lines allows.
    static bool Uneven(ColumnPlan plan){return plan.Spread>(plan.Step>0?plan.Step*1.5f:1);}
}
}
