using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;

namespace Roshem.Word {
// Words of the other direction inside a line: Latin in a Hebrew paragraph, Hebrew in a
// Latin one. Lines keep the order of the text. Only the drawing order changes.
internal sealed partial class Metrics {
    static bool RightToLeft(char c){
        return c>='\u0590'&&c<='\u08ff'||c>='\ufb1d'&&c<='\ufdff'||c>='\ufe70'&&c<='\ufefe';
    }
    // 1 = letter that runs right to left, -1 = left to right, 0 = follows its surroundings.
    static int Direction(char c){
        if(!Char.IsLetter(c))return 0;
        return RightToLeft(c)?1:-1;
    }
    static bool Follows(char c){
        return Char.IsDigit(c)||Char.GetUnicodeCategory(c)==UnicodeCategory.NonSpacingMark;
    }
    // The end of the next part of a word that has one direction. Punctuation at the edge of
    // a foreign word is a part of its own, because it belongs to the paragraph.
    static int PartEnd(string text,int from,bool rtl,out bool cross){
        int other=rtl?-1:1,first=from;
        while(first<text.Length&&Direction(text[first])!=other)first++;
        cross=first==from;
        if(!cross)return first;
        int end=from+1;
        for(int i=end;i<text.Length&&Direction(text[i])!=-other;i++)
            if(Direction(text[i])==other||Follows(text[i]))end=i+1;
        return end;
    }
    void AddWord(List<Piece> word,string text,Face face,int offset,int track,bool rtl){
        for(int from=0;from<text.Length;){
            bool cross;
            int end=PartEnd(text,from,rtl,out cross);
            var piece=Measure(text.Substring(from,end-from),face,offset+from,false,track);
            piece.Cross=cross;word.Add(piece);from=end;
        }
    }
    // 0 = nothing that decides, 1 = a number, 2 = the direction of the paragraph.
    static int Weight(Piece t,bool rtl){
        if(t.Marker||t.SourceNote!=null)return 2;
        int own=rtl?1:-1,weight=0;
        foreach(char c in t.Text){
            if(Direction(c)==own)return 2;
            if(Char.IsDigit(c))weight=1;
        }
        return weight;
    }
    // The pieces from right to left. A run of foreign words, with the spaces and numbers
    // inside it, is one unit that is read in its own direction.
    internal static int[] Order(Line line,out bool[] foreign){
        int n=line.Parts.Count;bool rtl=line.Para.Rtl,any=false;
        var order=new int[n];foreign=new bool[n];
        for(int i=0;i<n;i++){order[i]=rtl?i:n-1-i;any|=line.Parts[i].Cross;}
        if(!any)return order;
        int last=-1;
        for(int i=0;i<n;i++){
            Piece t=line.Parts[i];
            int weight=t.Cross?0:Weight(t,rtl);
            if(weight==2){last=-1;continue;}
            if(!t.Cross&&(weight==0||last<0))continue;
            for(int j=last<0?i:last+1;j<=i;j++)foreign[j]=true;
            last=i;
        }
        for(int k=0;k<n;k++){
            if(!foreign[order[k]])continue;
            int end=k;
            while(end+1<n&&foreign[order[end+1]])end++;
            Array.Reverse(order,k,end-k+1);k=end;
        }
        return order;
    }
    void DrawPiece(Graphics g,Piece t,bool rtl,Brush brush,float pen,float top){
        // The origin is the right edge for right to left text and the left edge otherwise.
        float x=rtl?pen:pen-t.Width;
        var format=rtl?this.rtl:ltr;
        if(t.Stretch==1){g.DrawString(t.Text,FontFor(t.Face),brush,new PointF(x,top),format);return;}
        var state=g.Save();
        try{
            g.TranslateTransform(x,top);g.ScaleTransform(t.Stretch,1);
            g.DrawString(t.Text,FontFor(t.Face),brush,PointF.Empty,format);
        }finally{g.Restore(state);}
    }
}
}
