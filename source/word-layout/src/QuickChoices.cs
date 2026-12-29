using System;
using System.Collections.Generic;
using System.Linq;
using System.Security;
using System.Text;
using System.Windows.Forms;

namespace Roshem.Word {
// The common choices, one click each. The ribbon and the menu of the pane show the same lists.
internal sealed class QuickChoice {
    internal string Label;
    // A separator has no action.
    internal Action<Pane> Do;
    internal Func<Pane,bool> On=p=>false;
}
public partial class Pane {
    void Change(Action<PageOptions> change){
        if(working)return;
        var next=options.Copy();change(next);options=next;UpdateChrome();Queue(latest);
    }
    static QuickChoice Line(){return new QuickChoice();}
    static QuickChoice Window(int tab,string label="כל האפשרויות…"){return new QuickChoice{Label=label,Do=p=>p.Command(DesignCommands[tab])};}
    static QuickChoice Option(string label,Func<PageOptions,bool> on,Action<PageOptions> change){
        return new QuickChoice{Label=label,On=p=>on(p.options),Do=p=>p.Change(change)};
    }
    static QuickChoice Number(string label,Func<NumberStyle,bool> on,Action<NumberStyle> change){
        return Option(label,o=>on(o.Numbers),o=>o.Numbers=o.Numbers.With(change));
    }
    internal static readonly string[] QuickMenus={"columns","titles","head","notes","pages","space"};
    // The same choices in the same order for every state of the pane.
    internal static List<QuickChoice> Quick(string menu){
        var list=new List<QuickChoice>();
        if(menu=="columns"){
            string[] names={"שני טורים","טור יחיד","שלושה טורים"};
            foreach(int k in new[]{1,0,2}){
                int at=k;
                list.Add(new QuickChoice{Label=names[k],On=p=>p.columns.SelectedIndex==at,
                    Do=p=>{if(p.working)return;p.columns.SelectedIndex=at;p.UpdateChrome();p.Queue(p.latest);}});
            }
            list.Add(Line());list.Add(Window(DesignWindow.PageTab));
        }else if(menu=="titles"){
            for(int k=0;k<TitleArt.Names.Length;k++){
                int style=k;
                list.Add(Option(TitleArt.Names[k],o=>o.Titles[1]==style&&o.Titles[2]==style,
                    o=>o.Titles=new TitleSet(new[]{style,style,o.Titles[3],o.Titles[4]},o.Titles.Tone,o.Titles.Ink)));
            }
            list.Add(Line());
            for(int k=0;k<TitleSet.Inks.Length;k++){
                int ink=k;
                list.Add(Option("כתב "+TitleSet.Inks[k],o=>o.Titles.Ink==ink,
                    o=>o.Titles=new TitleSet(Enumerable.Range(1,TitleSet.Levels).Select(l=>o.Titles[l]).ToArray(),o.Titles.Tone,ink)));
            }
            list.Add(Line());list.Add(Window(DesignWindow.TitleTab,"עיטור לכל רמת כותרת…"));
        }else if(menu=="head"){
            for(int k=0;k<RunningHead.Layouts.Length;k++){
                int layout=k;
                list.Add(new QuickChoice{Label=RunningHead.Layouts[k],On=p=>p.options.Head.Layout==layout,Do=p=>p.Change(o=>
                    o.Head=o.Head.With(h=>{h.Layout=layout;if(layout>0&&h.Title.Length==0)h.Title=p.BookTitle();}))});
            }
            list.Add(Line());list.Add(Window(DesignWindow.HeadTab,"שם הספר, רקע, קו ורווח…"));
        }else if(menu=="notes"){
            for(int k=0;k<NumberStyle.NoteKinds.Length;k++){
                int kind=k;list.Add(Number(k==2?"מספור כמו ב־Word":"מספור ב"+NumberStyle.NoteKinds[k],n=>n.Notes==kind,n=>n.Notes=kind));
            }
            list.Add(Line());
            foreach(bool run in new[]{true,false}){
                bool value=run;
                list.Add(new QuickChoice{Label=run?"הערות ברצף":"פסקה לכל הערה",On=p=>p.continuous==value,
                    Do=p=>{if(p.working)return;p.continuous=value;p.UpdateChrome();p.Queue(p.latest);}});
            }
            list.Add(Line());list.Add(Window(DesignWindow.NoteTab,"טורים, מיקום ומפרידים…"));
        }else if(menu=="pages"){
            for(int k=0;k<NumberStyle.PageKinds.Length;k++){
                int kind=k;list.Add(Number(k==0?"אותיות או ספרות לפי Word":"מספר ב"+NumberStyle.PageKinds[k],n=>n.Page==kind,n=>{n.Page=kind;if(n.Place==3)n.Place=0;}));
            }
            list.Add(Line());
            for(int k=0;k<NumberStyle.Places.Length;k++){
                int place=k;list.Add(Number(k==0?"המקום לפי Word או הכותרת העליונה":NumberStyle.Places[k],n=>n.Place==place,n=>n.Place=place));
            }
            list.Add(Line());list.Add(Window(DesignWindow.NumberTab,"עמוד ראשון, גרשיים וחילופי אותיות…"));
        }else if(menu=="space"){
            foreach(int points in new[]{0,2,4,6,8,12}){
                int value=points;
                list.Add(Option(points==0?"לפי Word":"לפחות "+points+" נק׳",o=>o.ParaGap==value,o=>o.ParaGap=value));
            }
            list.Add(Line());list.Add(Window(DesignWindow.PageTab,"מרווח אחר…"));
        }else throw new ArgumentException(menu);
        return list;
    }
    void QuickMenu(ToolStripItemCollection list,string menu,Glyph icon){
        foreach(var choice in Quick(menu)){
            var item=choice;
            if(item.Do==null)list.Add(new ToolStripSeparator());
            else Item(list,item.Label,delegate{item.Do(this);},icon,item.On(this));
        }
    }
    internal void QuickCommand(string menu,int index){
        var list=Quick(menu);
        if(index>=0&&index<list.Count&&list[index].Do!=null)list[index].Do(this);
    }
    // The content of a ribbon menu. pane is null while the pane was not opened in this window.
    internal static string RibbonMenu(string menu,Pane pane){
        var xml=new StringBuilder("<menu xmlns='http://schemas.microsoft.com/office/2006/01/customui'>");
        var list=Quick(menu);
        for(int i=0;i<list.Count;i++){
            string id="Roshem_"+menu+"_"+i;
            if(list[i].Do==null){xml.Append("<menuSeparator id='"+id+"'/>");continue;}
            xml.Append("<button id='"+id+"' label='"+SecurityElement.Escape((pane!=null&&list[i].On(pane)?"✓  ":"")+list[i].Label)+"' tag='"+menu+"|"+i+"' onAction='QuickAction'/>");
        }
        return xml.Append("</menu>").ToString();
    }
}
}
