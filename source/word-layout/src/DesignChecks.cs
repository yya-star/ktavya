using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading;
using System.Xml.Linq;

namespace Roshem.Word {
static class DesignChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"design, "+name);}
    static PageOptions With(Action<PageOptions> change){var o=PageOptions.Defaults();change(o);return o;}
    static PageOptions Numbered(Action<NumberStyle> change){return With(o=>o.Numbers=new NumberStyle{Words=NumberWords.Standard}.With(change));}
    static Book Make(Snapshot doc,PageOptions options,Book old=null,bool run=true){
        return Book.Build(doc,2,true,false,3,true,old,CancellationToken.None,0,-1,null,null,true,run,options);
    }
    static LayoutProfile Again(PageOptions options){
        return LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=options}.Encode());
    }
    internal static void Run(Snapshot doc,Book plain){
        Words();Older();Gap();Ink(doc);Notes(doc);Pages(doc);Window(doc);Menus();
    }
    static void Words(){
        Func<int,string> w=n=>NumberWords.Standard.Write(n,false);
        int[] numbers={1,10,15,16,115,216,270,272,275,298,304,344,500,670,698,715,999};
        string[] letters={"א","י","טו","טז","קטו","רטז","ער","ערב","ערה","רחצ","דש","שדמ","תק","תער","תרחצ","תשטו","תתקצט"};
        for(int i=0;i<numbers.Length;i++)Require(w(numbers[i])==letters[i],"number "+numbers[i]);
        for(int n=1;n<1000;n++)Require(NumberWords.Value(w(n))==n,"value "+n);
        Require(NumberWords.Standard.Write(15,true)=="ט״ו"&&NumberWords.Standard.Write(3,true)=="ג׳"&&w(5787)=="ה׳תשפז","quotes and thousands");
        var own=NumberWords.Parse("יה:טו,יו:טז,רעג:ערג");
        Require(own.Write(273,false)=="ערג"&&own.Write(275,false)=="רעה"&&NumberWords.Parse(own.Key).Key==own.Key,"own table");
        foreach(string bad in new[]{"יה","יה:15","יה:טו,יה:טז","א:ב"}){
            bool refused=false;
            try{NumberWords.Parse(bad);}catch(InvalidDataException){refused=true;}
            Require(refused,"bad table");
        }
        using(var font=new Font("Segoe UI",9f))using(var editor=new WordsEditor(own,font)){
            string problem;
            Require(editor.Collect(out problem).Key==own.Key&&problem==null,"table editor");
        }
    }
    // Defaults of the notes in documents that were saved before those defaults.
    static void Older(){
        var x=XElement.Parse(new LayoutProfile{Columns=2,Threshold=3,Options=With(o=>o.NoteIndent=0)}.Encode());
        Require(LayoutProfile.Decode(x.ToString()).Options.NoteIndent==0&&!LayoutProfile.Decode(x.ToString()).Continuous,"a choice is kept");
        x.Attribute("notesAtFoot").Remove();
        var p=LayoutProfile.Decode(x.ToString());
        Require(p.Continuous&&p.Options.NoteIndent==2&&p.Options.NotesAtFoot,"present note defaults");
        x.SetAttributeValue("noteIndent",1);
        Require(LayoutProfile.Decode(x.ToString()).Options.NoteIndent==1,"an earlier choice is kept");
    }
    static Snapshot Plain(int count,float after){
        var items=new Para[count];
        for(int i=0;i<count;i++){
            items[i]=new Para{Default=new Face(),After=after,Align="both"};
            items[i].Runs.Add(new Run("פסקה קצרה "+i,items[i].Default));items[i].Seal();
        }
        return new Snapshot(String.Concat(items.Select(p=>p.Text+"\r")),items,true);
    }
    static void Gap(){
        Func<Book,float> step=b=>b.Pages[0].Items[1].Y-b.Pages[0].Items[0].Y;
        Func<Snapshot,int,Book> one=(d,gap)=>Book.Build(d,1,false,false,1,false,null,CancellationToken.None,0,-1,null,null,false,true,With(o=>{o.ParaGap=gap;o.FillPage=false;}));
        var close=Plain(4,0);var open=Plain(4,16);
        Require(Math.Abs(step(one(close,9))-step(one(close,0))-12)<.1f,"gap is added");
        Require(Math.Abs(step(one(open,9))-step(one(open,0)))<.01f,"a larger gap of Word stays");
        Require(Again(With(o=>o.ParaGap=7)).Options.ParaGap==7,"gap XML");
        // The kept pages of an earlier layout equal a new one.
        var before=Plain(400,0);var changed=(Para[])before.Items.Clone();
        changed[300]=Plain(1,0).Items[0];
        var after=new Snapshot(String.Concat(changed.Select(p=>p.Text+"\r")),changed,true);
        var options=With(o=>o.ParaGap=9);
        var again=Make(after,options,Make(before,options));var fresh=Make(after,options);
        Require(again.Reused>0&&again.Count==fresh.Count&&Enumerable.Range(0,fresh.Count).All(k=>
            again.Pages[k].Items.Select(s=>s.Y).SequenceEqual(fresh.Pages[k].Items.Select(s=>s.Y))),"gap after an edit");
    }
    static void Ink(Snapshot doc){
        var heading=doc.Items[0];int level=heading.Level;
        Func<int,int,Color?> ink=(style,mode)=>new TitleSet(Enumerable.Repeat(style,TitleSet.Levels).ToArray(),1,mode).InkFor(heading);
        Require(ink(1,0)==Color.Black&&ink(0,0)==null&&ink(4,0)==Color.White&&ink(0,1)==Color.Black&&ink(4,1)==Color.White&&ink(1,2)==null,"heading ink "+level);
        Require(Again(With(o=>o.Titles=new TitleSet(null,1,1))).Options.Titles.Ink==1,"ink XML");
    }
    static string Text(Line line){return String.Concat(line.Parts.Select(p=>p.Text));}
    static void Notes(Snapshot doc){
        foreach(bool run in new[]{true,false}){
            var digits=Make(doc,Numbered(n=>{}),null,run);var letters=Make(doc,Numbered(n=>{n.Notes=1;n.Quotes=true;}),null,run);
            Require(digits.Notes>0&&digits.Notes==letters.Notes,"notes");
            Func<Book,string> foot=b=>Text(b.Pages.First(p=>p.Footer.Count>0).Footer[0].Line);
            Require(foot(digits).Contains("1.")&&foot(letters).Contains("א׳.")&&!foot(letters).Contains("1."),"note numbers");
        }
        var kept=Again(Numbered(n=>{n.Notes=1;n.Page=2;n.Place=2;n.Start=5;n.Quotes=true;n.Words=NumberWords.Parse("יה:טו");}));
        var s=kept.Options.Numbers;
        Require(s.Notes==1&&s.Page==2&&s.Place==2&&s.Start==5&&s.Quotes&&s.Words.Key=="יה:טו","number XML");
    }
    static bool Dark(Bitmap image,int left,int right,int top){
        for(int y=top;y<image.Height;y++)for(int x=left;x<right;x++)if(image.GetPixel(x,y).R<120)return true;
        return false;
    }
    static void Pages(Snapshot doc){
        for(int place=0;place<NumberStyle.Places.Length;place++){
            var book=Make(doc,Numbered(n=>{n.Page=1;n.Place=place;n.Start=15;}));
            Require(book.NumberOf(0)==15,"first page");
            using(var image=book.Render(0,false,-1,CancellationToken.None)){
                int top=book.H-(int)(book.Foot*.7f);
                bool middle=Dark(image,book.W/2-30,book.W/2+30,top),outer=Dark(image,book.Margin-2,book.Margin+60,top);
                if(place==1)Require(middle&&!outer,"number in the middle");
                if(place==2)Require(outer&&!middle,"number at the outer side");
                if(place==3)Require(!outer&&!middle,"no number");
            }
        }
        // A number placed below leaves the header.
        var head=new RunningHead{Layout=1,Title="ספר"};
        var placed=Make(doc,Numbered(n=>n.Place=1));
        Require(PageStories.Expand("\ue141PAGE|hebrew1\ue141",15,20,"decimal",null,placed.Options.Numbers)==""&&
            PageStories.Expand("\ue141PAGE|hebrew1\ue141",15,20,"decimal",null,new NumberStyle())=="טו","header field");
        Require(Make(doc,With(o=>o.Head=head)).Stories.Active,"ready-made header");
    }
    static void Window(Snapshot doc){
        using(var font=new Font("Segoe UI",9f)){
            var profile=new LayoutProfile{Columns=3,Threshold=2,Continuous=true,Align=true,Bold=true,Options=With(o=>{
                o.Titles=new TitleSet(new[]{1,2,0,10},2,1);o.Head=new RunningHead{Layout=2,Title="ספר",Art=1,Gap=8};
                o.ParaGap=6;o.NoteCols=1;o.Separator=5;o.PageWidth=170;o.PageHeight=240;
                o.Numbers=new NumberStyle{Notes=1,Page=1,Place=2,Start=3,Quotes=true};})};
            profile.Styles.Add(new StyleRule{Id="Body",Columns=1});
            foreach(var source in new[]{doc,null})for(int tab=0;tab<5;tab++)
                using(var window=new DesignWindow(profile,source,0,"שם",tab,font)){
                    Require(window.Result().Encode()==profile.Encode(),"window keeps every choice");
                    Require(window.Shown!=null&&window.Shown.Count>0&&window.Shown.Options.Same(profile.Options),"live sample");
                }
        }
        var part=DesignWindow.Sample(doc,doc.Items.Length-1);
        Require(part.Items.Length>0&&part.Items.Last()==doc.Items.Last(),"sample of the shown part");
    }
    static void Menus(){
        var ids=new HashSet<string>();
        foreach(string menu in Pane.QuickMenus){
            Require(Pane.Quick(menu).Count(c=>c.Do!=null)>3,"menu "+menu);
            foreach(var item in XElement.Parse(Pane.RibbonMenu(menu,null)).Elements()){
                Require(ids.Add((string)item.Attribute("id")),"ribbon id");
                if(item.Name.LocalName=="button")Require(((string)item.Attribute("label")).Length>2&&((string)item.Attribute("tag")).StartsWith(menu+"|"),"ribbon button");
            }
        }
        var ribbon=XElement.Parse(new Connect().GetCustomUI(""));
        var menus=ribbon.Descendants().Where(e=>e.Name.LocalName=="dynamicMenu").Select(e=>(string)e.Attribute("tag"));
        Require(menus.SequenceEqual(Pane.QuickMenus),"ribbon menus");
        foreach(string call in ribbon.Descendants().Attributes("onAction").Concat(ribbon.Descendants().Attributes("getContent")).Select(a=>a.Value).Concat(new[]{"QuickAction"}))
            Require(typeof(Connect).GetMethod(call)!=null,"ribbon callback "+call);
    }
}
}
