using System;
using System.Linq;
using System.Runtime.InteropServices;

namespace Roshem.Word {
// A place in the Word document. Tables, links, hidden text and tracked changes take up
// positions that are missing from the text, so there a place is a paragraph and an offset.
internal sealed class WordPlace {
    internal int Position,Paragraph=-1,Offset,Total;
    // Set when the place was found from the layout.
    internal Snapshot Doc;
    internal int At;
    internal static bool Same(WordPlace a,WordPlace b){
        return a==null||b==null?a==b:a.Position==b.Position;
    }
}
internal sealed partial class Snapshot {
    // Whether a place in Word can be found here and the other way round.
    internal bool Linked{get{return Exact||Numbers!=null;}}
    internal int StartOf(int item){
        int at=0;
        for(int i=0;i<item;i++)at+=Items[i].Text.Length+1;
        return at;
    }
    internal int ItemAt(int position,out int start){
        start=0;
        for(int i=0;i<Items.Length;i++){
            if(position<=start+Items[i].Text.Length)return i;
            start+=Items[i].Text.Length+1;
        }
        return -1;
    }
    internal int Find(WordPlace place){
        if(place==null)return -1;
        if(place.Doc==this)return place.At;
        if(Exact)return place.Position<=Text.Length?place.Position:-1;
        if(Numbers==null||place.Paragraph<1||place.Total!=WordParagraphs)return -1;
        int item=Array.BinarySearch(Numbers,place.Paragraph);
        if(item<0)item=Math.Max(0,~item-1);
        return StartOf(item)+Math.Min(place.Offset,Items[item].Text.Length);
    }
    static string Letters(string text){return new string(text.Where(Char.IsLetterOrDigit).ToArray());}
    internal static bool SameLetters(string word,string text){return Letters(word)==Letters(text);}
    // The offset in the text of Word of a character here, or -1. Word may have more characters.
    internal static int OffsetInWord(string word,string text,int offset){
        int at=0;
        for(int i=0;i<text.Length;i++,at++){
            while(at<word.Length&&!WordMarkup.SameText(word,at,text,i,1))at++;
            if(at>=word.Length)return -1;
            if(i==offset)return at;
        }
        return offset==text.Length?Math.Min(at,word.Length):-1;
    }
}
internal static class WordMap {
    static void Free(params object[] items){
        foreach(object item in items)if(item!=null&&Marshal.IsComObject(item))Marshal.ReleaseComObject(item);
    }
    static int Count(dynamic range){
        object list=range.Paragraphs;
        try{return (int)((dynamic)list).Count;}finally{Free(list);}
    }
    static string TextOf(dynamic doc,int from,int to){
        if(from>=to)return "";
        object range=doc.Range(from,to);
        try{return (string)((dynamic)range).Text??"";}finally{Free(range);}
    }
    // The paragraph of a position. The number is needed only when positions do not match.
    internal static void Paragraph(object document,WordPlace place){
        dynamic doc=document;object at=null,list=null,item=null,whole=null,before=null,all=null;
        try{
            at=doc.Range(place.Position,place.Position);list=((dynamic)at).Paragraphs;
            item=((dynamic)list)[1];whole=((dynamic)item).Range;all=doc.Paragraphs;
            int start=(int)((dynamic)whole).Start;
            if(start>0)before=doc.Range(0,start);
            place.Paragraph=before==null?1:Count(before)+1;
            place.Offset=TextOf(doc,start,place.Position).Length;
            place.Total=(int)((dynamic)all).Count;
        }finally{Free(at,list,item,whole,before,all);}
    }
    // Where the selection is, or null when it is outside the text and the notes.
    internal static WordPlace Caret(object window,bool numbered){
        dynamic selection=((dynamic)window).Selection;
        object range=null,list=null,item=null,whole=null,notes=null,note=null,mark=null;
        try{
            int story=(int)selection.StoryType,position;
            if(story==1)position=(bool)selection.StartIsActive?(int)selection.Start:(int)selection.End;
            else{
                if(!Habits.FollowNotes||story!=2&&(story!=3||!Habits.Endnotes))return null;
                range=selection.Range;list=((dynamic)range).Paragraphs;item=((dynamic)list)[1];whole=((dynamic)item).Range;
                notes=story==2?((dynamic)whole).Footnotes:((dynamic)whole).Endnotes;
                if((int)((dynamic)notes).Count==0)return null;
                note=((dynamic)notes)[1];mark=((dynamic)note).Reference;
                position=(int)((dynamic)mark).Start;
            }
            var place=new WordPlace{Position=position};
            if(numbered){
                object doc=((dynamic)window).Document;
                try{Paragraph(doc,place);}catch(Exception){place.Paragraph=-1;}
            }
            return place;
        }finally{Free(range,list,item,whole,notes,note,mark,(object)selection);}
    }
    // The range in Word of a place in the text, for documents whose positions differ.
    // Returns null with the reason when the document is no longer the one that was read.
    internal static object Target(object document,Snapshot source,int position,bool whole,out bool exact){
        dynamic doc=document;exact=false;
        int start,item=source.ItemAt(position,out start);
        object all=null,paragraph=null,range=null;
        if(item<0||source.Numbers==null)return null;
        try{
            all=doc.Paragraphs;
            if((int)((dynamic)all).Count!=source.WordParagraphs)return null;
            paragraph=((dynamic)all)[source.Numbers[item]];range=((dynamic)paragraph).Range;
            string text=source.Items[item].Text,word=(string)((dynamic)range).Text??"";
            if(!Snapshot.SameLetters(word,text))return null;
            int offset=Snapshot.OffsetInWord(word,text,position-start);
            exact=whole||offset>=0;
            if(whole||offset<0){object result=range;range=null;return result;}
            int from=(int)((dynamic)range).Start,low=from,high=(int)((dynamic)range).End;
            while(low<high){
                int middle=low+(high-low+1)/2;
                if(TextOf(doc,from,middle).Length<=offset)low=middle;else high=middle-1;
            }
            return (object)doc.Range(low,low);
        }finally{Free(range,paragraph,all);}
    }
}
}
