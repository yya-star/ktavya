using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

namespace Roshem.Word {
// Port of Roshem 3.70 ui/pages/pagewrite/colbal.js and ui/pages/colalign.js.
// The GDI host owns measured lines. Unlike the DOM it can test a plan without
// reflowing unrelated pages, applying CSS, or editing the user's document.
internal sealed class ColumnPlan {
    internal int[] Ends;
    internal float[] Y;
    internal float Height,Spread;
    // On a line grid: the distance between lines, and the space below the last paragraph.
    internal float Step,Tail;
    internal int Kind; // 0 natural, 1 grow, 2 shrink, 3 footer line spacing, 4 baseline alignment
    internal static bool FitsRows(List<Spot> rows,int cols,float limit){
        int col=1;double y=0;
        foreach(Spot s in rows){
            float h=s.Line.Height;
            if(h>limit)return false;
            if(y+h>limit){col++;y=0;if(col>cols)return false;}
            y+=h;
        }
        return true;
    }
    // Choose actual line boundaries, never a floating-point height that must
    // later be replayed. The last cut is always n. At most three columns.
    // For each first cut in a three-column segment, only the two boundaries
    // bracketing the midpoint of the remaining height can minimize the maximum.
    // That midpoint moves forward, so both cursors together run in O(n).
    internal static int[] Cuts(double[] sums,int k){
        int n=sums.Length-1;
        int[] ends=new int[k];
        if(k==0)return ends;
        ends[k-1]=n;
        if(k==1)return ends;
        double total=sums[n],best=total+1,spread=total+1;
        int cursor=2;
        for(int i=1;i<=n-k+1;i++){
            if(k==3){
                cursor=Math.Max(cursor,i+1);
                while(cursor<n-1 && sums[cursor]-sums[i]<total-sums[cursor])cursor++;
            }
            int from=k==2?n:Math.Max(i+1,cursor-1);
            int through=k==2?n:cursor;
            for(int j=from;j<=through;j++){
                double a=sums[i],b=sums[j]-sums[i],c=total-sums[j];
                double hi=Math.Max(a,Math.Max(b,c)),lo=k==2?Math.Min(a,b):Math.Min(a,Math.Min(b,c));
                if(hi<best || (hi==best && hi-lo<=spread)){
                    best=hi;spread=hi-lo;ends[0]=i;if(k==3)ends[1]=j;
                }
            }
        }
        return ends;
    }
    internal static bool Allowed(Line prev,Line next){
        if(prev.BreakAfter!=0||next.BreakBefore!=0)return true;
        if(prev.Ends)return !(prev.Para.KeepNext??(prev.Para.Level<10));
        if(prev.Para.Keep)return false;
        if(!prev.Para.Widow)return true;
        return prev.Seq>0 && next.Total-next.Seq>1;
    }
    // Evaluate only legal line boundaries. A forced column transition
    // must be used; the candidate list can have at most two of these.
    internal static int[] SelectCuts(double[] sums,bool[] allowed,bool[] forced,int cols,bool[] single){
        int n=sums.Length-1,mandatory=0;
        for(int i=1;i<n;i++)if(forced[i])mandatory++;
        if(mandatory>=cols)return null;
        double total=sums[n],best=total+1,bestSpread=total+1;
        int a=0,b=0;
        if(cols>1)for(int i=1;i<n;i++){
            if(!allowed[i]&&!forced[i])continue;
            int need=mandatory-(forced[i]?1:0);
            if(need==0){
                double upper=Math.Max(sums[i],total-sums[i]),spread=Math.Abs(total-2*sums[i]);
                if(upper<best || (upper==best && spread<=bestSpread)){
                    best=upper;bestSpread=spread;a=i;b=0;
                }
            }
            if(cols==3 && need<=1 && sums[i]<=best){
                for(int j=i+1;j<n;j++){
                    if(need==1?!forced[j]:!allowed[j])continue;
                    if(j==i+1 && !forced[i] && !forced[j] && single[i])continue;
                    double x=sums[i],y=sums[j]-x,z=total-sums[j];
                    double hi=Math.Max(x,Math.Max(y,z)),lo=Math.Min(x,Math.Min(y,z));
                    if(hi<best || (hi==best && hi-lo<bestSpread)){
                        best=hi;bestSpread=hi-lo;a=i;b=j;
                    }
                    if(y>=z)break;
                }
            }
        }
        if(b!=0)return new int[]{a,b,n};
        if(a!=0)return new int[]{a,n};
        return mandatory>0?null:new int[]{n};
    }
    internal static ColumnPlan BodyPlan(List<Spot> rows,int cols,bool align,bool relax,LineGrid grid=null){
        int n=rows.Count;
        if(cols==1)return Measure(rows,1,false);
        var sums=new double[n+1];var allowed=new bool[n+1];var forced=new bool[n+1];
        var single=new bool[n+1];
        for(int i=0;i<n;i++){
            Line line=rows[i].Line;
            sums[i+1]=sums[i]+line.Height;
            if(i>0){
                forced[i]=rows[i].ColumnBefore;
                allowed[i]=relax||Allowed(rows[i-1].Line,line);
            }
            single[i]=!relax && line.Para.Widow && line.Total>1;
        }
        if(!relax && n>1){
            if(single[0]&&!rows[0].Line.Ends)allowed[1]=false;
            if(single[n-1]&&!rows[n-1].Line.Starts)allowed[n-1]=false;
        }
        var ends=SelectCuts(sums,allowed,forced,cols,single);
        if(ends==null)return null;
        if(grid!=null)return LineGrid.Best(rows,ends,grid.Step,align,i=>allowed[i]&&!forced[i]&&!Forced(forced,ends));
        return Measure(rows,cols,align,ends);
    }
    static bool Forced(bool[] forced,int[] ends){return ends.Any(e=>e<forced.Length&&forced[e]);}
    internal static ColumnPlan Measure(List<Spot> rows,int cols,bool align,int[] selected=null){
        int n=rows.Count,k=selected==null?Math.Min(n,cols):selected.Length;
        double[] sums=new double[n+1];float lh=0;
        for(int i=0;i<n;i++){
            Line line=rows[i].Line;
            sums[i+1]=sums[i]+line.Height;
            lh=Math.Max(lh,Math.Min(60,line.Height-line.Before-line.After));
        }
        var p=new ColumnPlan{Ends=selected??Cuts(sums,k),Y=new float[n]};
        int index=0;
        float[] bottom=new float[k];
        for(int c=0;c<k;c++){
            int begin=index;
            while(index<p.Ends[c]){
                p.Y[index]=(float)(sums[index]-sums[begin]);index++;
            }
            float h=(float)(sums[index]-sums[begin]);
            p.Height=Math.Max(p.Height,h);bottom[c]=h-rows[index-1].Line.After;
        }
        if(k<2)return p;
        float tallest=bottom.Max(),shortest=bottom.Min();
        p.Spread=tallest-shortest;
        if(!align||p.Spread<=0.75f)return p;
        // grow() inserts padding at inner paragraph starts only. shrink() uses
        // available paragraph gaps in proportion to their sizes. Never eat text.
        for(int strategy=1;strategy<=2;strategy++){
            float[] trial=new float[n];
            float highAfter=0,lowAfter=tallest,extent=0;
            bool ok=true;
            for(int c=0;c<k;c++){
                int start=c==0?0:p.Ends[c-1],end=p.Ends[c];
                float delta=(strategy==1?tallest:shortest)-bottom[c];
                float weight=0;
                if(Math.Abs(delta)<0.75f)delta=0;
                for(int j=start+1;j<end;j++)weight+=GapWeight(rows,j,strategy);
                if(delta!=0 && (weight==0 || (strategy==1?delta/weight>2*lh:-delta>weight))){ok=false;break;}
                float shift=0;
                for(int j=start;j<end;j++){
                    if(j>start && delta!=0)shift+=delta*GapWeight(rows,j,strategy)/weight;
                    trial[j]=p.Y[j]+shift;
                }
                float y=bottom[c]+shift;
                highAfter=Math.Max(highAfter,y);lowAfter=Math.Min(lowAfter,y);
                extent=Math.Max(extent,y+rows[end-1].Line.After);
            }
            // Keep the original segment envelope, including room reserved for notes.
            if(ok && extent<=p.Height+0.01f && highAfter<=tallest+0.5f && highAfter-lowAfter<p.Spread-0.5f){
                p.Y=trial;p.Kind=strategy;p.Spread=highAfter-lowAfter;break;
            }
        }
        return p;
    }
    // Resolve small remaining footer differences only after the page has been
    // committed. No column cut, line metrics or reservation can change here.
    internal void FinishNotes(List<Spot> rows){
        if(Ends.Length<2||Spread<=.75f||Kind!=0)return;
        int k=Ends.Length;
        float[] edges=new float[k];
        float target=0;
        for(int c=0;c<k;c++){
            int pos=Ends[c]-1;
            Line line=rows[pos].Line;
            edges[c]=Y[pos]+line.Height-line.After;
            target=Math.Max(target,edges[c]);
        }
        float[] shifts=new float[k];
        for(int c=0;c<k;c++){
            int begin=c==0?0:Ends[c-1],end=Ends[c];
            float difference=target-edges[c];
            if(difference<=.01f)continue;
            if(end-begin<2||target+rows[end-1].Line.After>Height+.001f)return;
            float step=difference/(end-begin-1);
            if(step>1.8f)return;
            for(int j=begin;j<end;j++){
                Line line=rows[j].Line;
                if(step>.08f*(line.Height-line.Before-line.After))return;
            }
            shifts[c]=step;
        }
        for(int c=0;c<k;c++){
            int begin=c==0?0:Ends[c-1];
            for(int j=begin+1;j<Ends[c];j++)Y[j]+=(j-begin)*shifts[c];
        }
        Kind=3;Spread=0;
        for(int c=0;c<k;c++){
            int pos=Ends[c]-1;
            Line line=rows[pos].Line;
            Spread=Math.Max(Spread,Math.Abs(target-(Y[pos]+line.Height-line.After)));
        }
    }
    // Balance the final baselines, not the bottom of paragraph padding. On a
    // committed page the cuts and the reserved footer height are immutable.
    internal void TuneNotes(List<Spot> rows){
        int k=Ends.Length,n=rows.Count;
        if(k<2)return;
        float[] bases=new float[k],grow=new float[k],shrink=new float[k];
        float[] plus=new float[n],minus=new float[n];
        float highest=0,lowest=Height,low=0,high=Height;
        for(int c=0;c<k;c++){
            int begin=c==0?0:Ends[c-1],end=Ends[c];
            Line tail=rows[end-1].Line;
            if(tail.Baseline<=0)return;
            bases[c]=Y[end-1]+tail.Before+tail.Baseline;
            highest=Math.Max(highest,bases[c]);lowest=Math.Min(lowest,bases[c]);
            for(int j=begin+1;j<end;j++){
                Line prev=rows[j-1].Line;
                Line cur=rows[j].Line;
                float ink=prev.Baseline+prev.Bottom;
                float free=Y[j]+cur.Before-Y[j-1]-prev.Before-ink;
                if(ink<=0||free<-.02f)return;
                // First use real paragraph spacing. Only a small fraction of
                // spare line leading may be consumed, with a clear safety gap.
                float gap=cur.Starts?cur.Before+prev.After:0;
                minus[j]=Math.Max(0,Math.Min(free-.5f,ink*.09f+gap*.70f));
                plus[j]=Math.Min(2.2f,ink*.13f);
                shrink[c]+=minus[j];grow[c]+=plus[j];
            }
            float spare=Math.Max(0,Height-Y[end-1]-tail.Height+tail.After);
            low=Math.Max(low,bases[c]-shrink[c]);
            high=Math.Min(high,bases[c]+Math.Min(grow[c],spare));
        }
        Spread=highest-lowest;
        if(Spread<=.75f)return;
        float target=low<=high?Math.Min(high,Math.Max(low,(highest+lowest)*.5f)):(high+low)*.5f;
        float[] trial=new float[n];
        float top=0,bottom=Height;
        for(int c=0;c<k;c++){
            int begin=c==0?0:Ends[c-1],end=Ends[c];
            Line tail=rows[end-1].Line;
            float room=Math.Max(0,Height-Y[end-1]-tail.Height+tail.After);
            float delta=Math.Max(-shrink[c],Math.Min(target-bases[c],Math.Min(room,grow[c])));
            float capacity=delta<0?shrink[c]:grow[c];
            float shift=0;
            for(int j=begin;j<end;j++){
                if(capacity>0)shift+=delta*(delta<0?minus[j]:plus[j])/capacity;
                trial[j]=Y[j]+shift;
                if(j>begin){
                    Line prev=rows[j-1].Line;
                    if(trial[j]+rows[j].Line.Before+.02f<trial[j-1]+prev.Before+prev.Baseline+prev.Bottom)return;
                }
            }
            if(trial[end-1]+tail.Height-tail.After>Height+.02f)return;
            float edge=bases[c]+shift;
            top=Math.Max(top,edge);bottom=Math.Min(bottom,edge);
        }
        if(top-bottom>=Spread-.25f)return;
        Y=trial;Kind=4;Spread=top-bottom;
        for(int c=0;c<k;c++){
            int begin=c==0?0:Ends[c-1];
            for(int j=begin+1;j<Ends[c];j++){
                Line prev=rows[j-1].Line;
                rows[j-1].Trim=Math.Max(0,Y[j-1]+prev.Height-prev.After-Y[j]-rows[j].Line.Before);
            }
        }
    }
    static float GapWeight(List<Spot> rows,int j,int strategy){
        Line line=rows[j].Line;
        if(!line.Starts)return 0;
        if(strategy==1)return 1;
        float gap=rows[j-1].Line.After+line.Before;
        return gap>0.5f?gap:0;
    }
}

internal sealed partial class Book {
    internal int Segments,Adjusted,Tracked,Unresolved;
    Metrics measurer;
    CancellationToken layoutToken;
    static readonly int[] Steps={3,6,10,15,20};
    sealed class Candidate {
        internal int Begin,End;
        internal float Fill;
    }
    // Match the two shortest and two fullest last lines in colalign.js.
    // A paragraph crossing a page boundary may not displace a footnote anchor.
    List<Candidate> Candidates(List<Spot> rows){
        var result=new List<Candidate>();
        for(int i=0;i<rows.Count;){
            int start=i++;
            while(i<rows.Count && !rows[i].Line.Starts)i++;
            Line first=rows[start].Line,last=rows[i-1].Line;
            if(!first.Starts||!last.Ends||first.Para.NoteCount>0||first.Para.Level!=10||i-start<2)continue;
            float full=0;
            for(int j=start;j<i;j++)full=Math.Max(full,rows[j].Line.Width);
            if(full>2)result.Add(new Candidate{Begin=start,End=i,Fill=last.Width/full});
        }
        return result;
    }
    ColumnPlan Refine(ColumnPlan plan){
        if(band.Any(s=>s.ColumnBefore||s.Line.BreakBefore!=0||s.Line.BreakAfter!=0))return plan;
        float cap=plan.Height;
        for(int pass=0;pass<12 && plan.Spread>1;pass++){
            layoutToken.ThrowIfCancellationRequested();
            var candidates=Candidates(band);
            if(candidates.Count==0)break;
            int pairs=Math.Min(2,candidates.Count),step=pass/(2*pairs);
            if(step>=Steps.Length)break;
            bool tighten=pass%2==0;
            var order=tighten?candidates.OrderBy(x=>x.Fill):candidates.OrderByDescending(x=>x.Fill);
            Candidate para=order.ElementAt((pass/2)%pairs);
            Spot start=band[para.Begin];Line head=start.Line;
            int track=Math.Max(-20,Math.Min(20,head.Track+(tighten?-1:1)*Steps[step]));
            if(track==head.Track)continue;
            var replacement=measurer.Styled(head.Para,false,head.StartNote,null,layoutToken,track);
            if(replacement.Count==para.End-para.Begin)continue;
            var trial=new List<Spot>(band.Count+replacement.Count);
            for(int i=0;i<para.Begin;i++)trial.Add(band[i]);
            foreach(Line line in replacement)trial.Add(new Spot(line,start.Source));
            for(int i=para.End;i<band.Count;i++)trial.Add(band[i]);
            ColumnPlan alt=ColumnPlan.BodyPlan(trial,BandCols,true,false,BodyGrid);
            if(alt.Ends.Length<plan.Ends.Length || alt.Height>cap+0.01f ||
               (alt.Spread>1 && alt.Spread>=plan.Spread-0.5f) || alt.Spread>=plan.Spread)continue;
            band.Clear();band.AddRange(trial);plan=alt;Tracked++;
        }
        return plan;
    }
}
}
