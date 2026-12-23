using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Xml.Linq;

namespace Roshem.Word {
// Letters for numbers, with a table of letter groups that are written differently.
// A group is replaced at the end of the number, so one row also serves the higher hundreds.
internal sealed class NumberWords {
    const string Hundreds="קרש",Tens="יכלמנסעפצ",Ones="אבגדהוזחט";
    const string UserValue="NumberWords";
    // The same groups as in Roshem.
    internal static readonly NumberWords Standard=Parse("יה:טו,יו:טז,רעב:ערב,רעה:ערה,רצח:רחצ,שמד:שדמ,רע:ער,שד:דש");
    internal readonly KeyValuePair<string,string>[] Pairs;
    readonly KeyValuePair<string,string>[] ordered;
    internal NumberWords(IEnumerable<KeyValuePair<string,string>> pairs){
        Pairs=pairs.ToArray();
        ordered=Pairs.OrderByDescending(p=>p.Key.Length).ToArray();
    }
    internal string Key{get{return String.Join(",",Pairs.Select(p=>p.Key+":"+p.Value));}}
    static bool Letters(string text,int min,int max){
        return text.Length>=min&&text.Length<=max&&text.All(c=>c>='א'&&c<='ת');
    }
    internal static bool Valid(string from,string to){return Letters(from,2,6)&&Letters(to,1,8);}
    internal static NumberWords Parse(string text){
        var list=new List<KeyValuePair<string,string>>();
        foreach(string item in text.Split(new[]{','},StringSplitOptions.RemoveEmptyEntries)){
            var side=item.Split(':');
            if(side.Length!=2||!Valid(side[0],side[1])||list.Count>=200||list.Any(p=>p.Key==side[0]))
                throw new InvalidDataException("טבלת חילופי האותיות אינה תקינה.");
            list.Add(new KeyValuePair<string,string>(side[0],side[1]));
        }
        return new NumberWords(list);
    }
    // The sum of the letters. Final letters count as the regular ones.
    internal static int Value(string text){
        int sum=0;
        foreach(char c in text){
            int at="ךםןףץ".IndexOf(c);
            char letter=at<0?c:"כמנפצ"[at];
            if(letter=='ת')sum+=400;
            else if(Hundreds.IndexOf(letter)>=0)sum+=100*(1+Hundreds.IndexOf(letter));
            else if(Tens.IndexOf(letter)>=0)sum+=10*(1+Tens.IndexOf(letter));
            else sum+=1+Ones.IndexOf(letter);
        }
        return sum;
    }
    internal static string Plain(int number){
        string s="";
        while(number>=400){s+="ת";number-=400;}
        if(number>=100){s+=Hundreds[number/100-1];number%=100;}
        if(number>=10){s+=Tens[number/10-1];number%=10;}
        return number>0?s+Ones[number-1]:s;
    }
    internal string Write(int number,bool quotes){
        if(number<1||number>999999)return number.ToString(CultureInfo.InvariantCulture);
        if(number>=1000)return Write(number/1000,false)+"׳"+(number%1000==0?"":Write(number%1000,quotes));
        string s=Plain(number);
        foreach(var pair in ordered)if(s.EndsWith(pair.Key,StringComparison.Ordinal)){
            s=s.Substring(0,s.Length-pair.Key.Length)+pair.Value;break;
        }
        return !quotes?s:s.Length==1?s+"׳":s.Substring(0,s.Length-1)+"״"+s[s.Length-1];
    }
    static NumberWords user;
    // The table belongs to the writer. A document that was saved keeps its own copy.
    internal static NumberWords User{
        get{
            if(user!=null)return user;
            string saved=UserSettings.Read(UserValue);
            try{user=saved==null?Standard:Parse(saved);}
            catch(InvalidDataException){user=Standard;}
            return user;
        }
    }
    internal static void Keep(NumberWords words){
        user=words;UserSettings.Write(UserValue,words.Key==Standard.Key?null:words.Key);
    }
}
// Choices of the person, not of the document.
internal static class UserSettings {
    const string Folder=@"Software\RoshemWord";
    internal static string Read(string name){
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(Folder))
                return key==null?null:key.GetValue(name) as string;
        }catch(Exception){return null;}
    }
    // null removes the choice.
    internal static bool Write(string name,string value){
        try{
            using(var key=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(Folder)){
                if(value==null)key.DeleteValue(name,false);else key.SetValue(name,value);
            }
            return true;
        }catch(Exception){return false;}
    }
}
// How notes and pages are numbered. Never changed in place.
internal sealed class NumberStyle {
    internal static readonly string[] NoteKinds={"ספרות","אותיות","כמו ב־Word"};
    internal static readonly string[] PageKinds={"לפי Word או הכותרת העליונה","אותיות","ספרות"};
    internal static readonly string[] Places={"לפי Word או הכותרת העליונה","למטה במרכז","למטה בצד החיצוני","ללא מספר"};
    // Start 0 follows Word.
    internal int Notes=2,Page,Place,Start;
    // Taken from the document when the notes are numbered as in Word.
    string format="";
    int first=1;
    internal bool Quotes;
    internal NumberWords Words=NumberWords.User;
    internal NumberStyle With(Action<NumberStyle> change){
        var next=(NumberStyle)MemberwiseClone();change(next);return next;
    }
    internal string Key{get{return String.Join("|",new object[]{Notes,Page,Place,Start,Quotes,Words.Key,format,first});}}
    static readonly string plain=new NumberStyle{Notes=0,Words=NumberWords.Standard}.Key;
    // Documents that never chose numbering keep the XML they had.
    internal IEnumerable<XAttribute> Attributes(){
        if(Key==plain&&NumberWords.User.Key==NumberWords.Standard.Key)return new XAttribute[0];
        return new[]{new XAttribute("noteNumbers",Notes),new XAttribute("pageNumbers",Page),new XAttribute("pagePlace",Place),
            new XAttribute("pageStart",Start),new XAttribute("numberQuotes",Quotes),new XAttribute("numberWords",Words.Key)};
    }
    internal static NumberStyle Read(XElement x){
        string words=(string)x.Attribute("numberWords");
        return new NumberStyle{Notes=PageOptions.ReadInt(x,"noteNumbers",0,0,NoteKinds.Length-1),
            Page=PageOptions.ReadInt(x,"pageNumbers",0,0,PageKinds.Length-1),
            Place=PageOptions.ReadInt(x,"pagePlace",0,0,Places.Length-1),Start=PageOptions.ReadInt(x,"pageStart",0,0,9999),
            Quotes=(bool?)x.Attribute("numberQuotes")??false,Words=words==null?NumberWords.User:NumberWords.Parse(words)};
    }
    internal string NoteText(int number){
        number+=first-1;
        return Notes==1?Words.Write(number,Quotes):Numerals.Print(number,format);
    }
    internal NumberStyle For(Snapshot doc){
        if(Notes!=2||format.Length>0)return this;
        string kind=doc.NoteFormat;
        return With(n=>{
            n.first=doc.NoteStart;
            if(kind=="hebrew1"||kind=="hebrew2")n.Notes=1;
            else if(kind=="lowerLetter"||kind=="upperLetter"||kind=="lowerRoman"||kind=="upperRoman")n.format=kind;
            else n.Notes=0;
        });
    }
    // format is the one of the section or of the field in Word.
    internal string PageText(int number,string format){
        if(Page!=0)format=Page==1?"hebrew1":"decimal";
        return format=="hebrew1"||format=="hebrew2"?Words.Write(number,Quotes):Numerals.Print(number,format);
    }
}
internal sealed partial class Book {
    string bodyFont="David";
    internal int NumberOf(int page){
        if(Stories.Active)return runningPages[page].Number;
        return (Options.Numbers.Start>0?Options.Numbers.Start:1)+page;
    }
    // A place chosen here replaces the page number of Word and of the running header.
    void DrawPlacedNumber(System.Drawing.Graphics g,int page){
        var style=Options.Numbers;
        if(style.Place!=1&&style.Place!=2)return;
        int number=NumberOf(page);
        string text=style.PageText(number,Stories.Active?runningPages[page].Section.Format:"decimal");
        bool words=Stories.Active&&runningPages[page].Part(false)!=null&&!PageStories.OnlyNumber(runningPages[page].Part(false));
        using(var font=new System.Drawing.Font(bodyFont,15,System.Drawing.GraphicsUnit.Pixel)){
            float width=g.MeasureString(text,font).Width;
            float x=style.Place==1?(W-width)/2:number%2==0?W-Margin-width:Margin;
            g.DrawString(text,font,System.Drawing.Brushes.Black,x,words?H-24:H-Foot*.64f);
        }
    }
}
}
