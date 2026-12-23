using System;

namespace Roshem.Word {
// The space between body paragraphs. Word shows the larger of the space after a paragraph
// and the space before the next one, and none between paragraphs of one style that ask for it.
internal sealed partial class Book {
    bool addSpacing;
    static bool Joined(Para p,Para other){return p.Contextual&&other!=null&&p.Style==other.Style;}
    float SpaceAfter(Para[] items,int i){
        Para p=items[i],next=i+1<items.Length?items[i+1]:null;
        bool word=Options.WordSpacing;
        float after=word&&Joined(p,next)?0:p.After;
        // The least gap: spacing is added only where Word leaves less.
        if(Options.ParaGap==0||next==null||String.IsNullOrWhiteSpace(p.Text)||String.IsNullOrWhiteSpace(next.Text))return after;
        float need=Options.ParaGap*96/72f,before=word&&Joined(next,p)?0:next.Before;
        float room=Options.Titles.For(next)==0?0:TitleArt.Room*next.Em;
        if(word&&!addSpacing)return before>=need?after:Math.Max(after,need-room);
        return Math.Max(after,need-Math.Max(0,Math.Max(before,room)));
    }
    float SpaceBefore(Para[] items,int i){
        Para p=items[i];
        if(!Options.WordSpacing||i==0)return p.Before;
        if(Joined(p,items[i-1]))return 0;
        return addSpacing?p.Before:Math.Max(0,p.Before-SpaceAfter(items,i-1));
    }
}
}
