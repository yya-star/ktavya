using System;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using System.Xml.Linq;

namespace Roshem.Word {
// The guide runs here over a profile in memory, without Word and without a pane.
static class GuideChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"guide, "+name);}
    sealed class Desk : IDisposable {
        internal LayoutProfile Now=new LayoutProfile{Columns=2,Threshold=3,Align=true,Indent=true,Center=true,Continuous=true};
        internal bool Keep,Closed;
        internal int Command,Restored;
        internal GuidePanel Panel;
        readonly Font font=new Font("Segoe UI",10f);
        LayoutProfile Copy(){
            return new LayoutProfile{Options=Now.Options,Styles=Now.Styles,Columns=Now.Columns,Threshold=Now.Threshold,
                Align=Now.Align,Indent=Now.Indent,Center=Now.Center,Bold=Now.Bold,Continuous=Now.Continuous};
        }
        internal Desk(Action<PageOptions> change=null){
            if(change!=null)change(Now.Options);
            Panel=new GuidePanel(new GuideHost{Read=Copy,Edit=Edit,Restore=p=>{Now=p;Restored++;},BookTitle=()=>"ספר הדוגמה",HasNotes=()=>true,
                Command=c=>Command=c,Entered=s=>{},KeepChanges=()=>Keep,Close=()=>Closed=true},font);
        }
        string Edit(Action<LayoutProfile> change){
            var p=Copy();p.Options=p.Options.Copy();change(p);
            try{PageOptions.Read(new XElement("layout",p.Options.Attributes()));}catch(System.IO.InvalidDataException e){return e.Message;}
            Now=p;return null;
        }
        internal ComboBox Box(string id){return (ComboBox)Panel.Parts[id];}
        internal void Pick(string id,int index){Box(id).SelectedIndex=index;}
        internal string Xml{get{return Now.Encode();}}
        public void Dispose(){Panel.Dispose();font.Dispose();}
    }
    internal static void Run(){Steps();Choices();Leave();Refuse();Room();}
    static void Steps(){
        using(var d=new Desk()){
            string before=d.Xml;
            Require(d.Panel.Step==0&&!d.Panel.Parts.ContainsKey("back"),"first step");
            for(int i=1;i<GuidePanel.Titles.Length;i++){d.Panel.Next();Require(d.Panel.Step==i,"next");}
            d.Panel.Next();
            Require(d.Panel.Step==GuidePanel.Titles.Length-1&&!d.Panel.Parts.ContainsKey("next")&&d.Panel.Parts.ContainsKey("done"),"last step");
            Require(d.Xml==before&&!d.Panel.Changed,"walking through changes nothing");
            foreach(var item in new[]{new{Id="save",Code=3},new{Id="pdf",Code=1},new{Id="print",Code=2},new{Id="roshem",Code=11}}){
                Require(d.Panel.Parts[item.Id] is Button,"action "+item.Id);
            }
            d.Panel.Back();Require(d.Panel.Step==3,"back");
        }
    }
    static void Choices(){
        using(var d=new Desk()){
            d.Pick("size",1);d.Pick("columns",0);
            Require(d.Now.Options.PageWidth==148&&d.Now.Options.PageHeight==210&&d.Now.Columns==1,"page");
            d.Panel.Next();
            Require(!d.Box("threshold").Enabled,"heading width needs columns");
            d.Pick("art",5);Require(d.Now.Options.Titles[1]==5&&d.Now.Options.Titles[2]==5&&d.Now.Options.Titles[3]==0,"ornament");
            d.Panel.Back();d.Pick("columns",2);d.Panel.Next();
            Require(d.Box("threshold").Enabled&&d.Box("art").SelectedIndex==5,"choices stay when going back");
            d.Pick("threshold",1);Require(d.Now.Threshold==2,"heading width");
            d.Panel.Next();d.Pick("noteCols",1);d.Pick("separator",5);d.Pick("noteNumbers",1);
            Require(d.Now.Options.NoteCols==1&&d.Now.Options.Separator==5&&d.Now.Options.Numbers.Notes==1,"notes");
            d.Panel.Next();
            Require(!d.Panel.Parts["title"].Enabled&&!d.Panel.Parts["chapter"].Enabled,"fields without a ready-made header");
            d.Pick("head",1);
            Require(d.Now.Options.Head.Layout==1&&d.Now.Options.Head.Title=="ספר הדוגמה"&&d.Panel.Parts["title"].Text=="ספר הדוגמה"&&d.Panel.Parts["title"].Enabled,"book title");
            d.Panel.Parts["title"].Text="שם אחר";d.Pick("chapter",1);d.Pick("pageNumbers",2);d.Pick("pagePlace",2);
            var o=d.Now.Options;
            Require(o.Head.Title=="שם אחר"&&o.Head.Chapter==1&&o.Numbers.Page==2&&o.Numbers.Place==2,"top of the page");
            d.Panel.Next();
            string text=d.Panel.Parts["summary"].Text;
            Require(text.Contains("148 × 210")&&text.Contains("שלושה טורים")&&text.Contains(TitleArt.Names[5])&&text.Contains(SeparatorArt.Names[5]),"summary");
            Require(LayoutProfile.Decode(d.Xml).Encode()==d.Xml,"saved in the document");
        }
        // Headings with two ornaments and a size of their own are kept until chosen again.
        using(var d=new Desk(o=>{o.PageWidth=150;o.PageHeight=220;o.Titles=new TitleSet(new[]{1,2,3,4},2,1);})){
            string before=d.Xml;
            for(int i=0;i<4;i++)d.Panel.Next();
            Require(d.Xml==before,"own design is kept");
            while(d.Panel.Step>0)d.Panel.Back();
            d.Pick("size",0);d.Pick("size",4);
            Require(d.Now.Options.PageWidth==150&&d.Now.Options.PageHeight==220,"own page size");
        }
    }
    static void Leave(){
        using(var d=new Desk()){
            string before=d.Xml;
            d.Pick("size",1);d.Panel.Next();string kept=d.Xml;
            d.Pick("art",4);d.Panel.Skip();
            Require(d.Xml==kept&&d.Panel.Step==2,"skip returns only this step");
            d.Panel.Cancel();Require(d.Closed&&d.Xml==before,"leaving returns the layout");
        }
        using(var d=new Desk{Keep=true}){
            d.Pick("size",1);string changed=d.Xml;d.Panel.Cancel();
            Require(d.Closed&&d.Xml==changed&&d.Restored==0,"leaving with the choices");
        }
        using(var d=new Desk()){
            d.Now.Columns=3;d.Panel.Follow();
            Require(d.Box("columns").SelectedIndex==2,"a choice made in a menu");
        }
    }
    static void Refuse(){
        using(var d=new Desk(o=>{o.Side=30;o.Gap=14;})){
            string before=d.Xml;d.Pick("size",1);
            Require(d.Xml==before&&d.Box("size").SelectedIndex==0,"a page without room is refused");
        }
    }
    static void Room(){
        foreach(int width in new[]{300,420,630,900})using(var d=new Desk())using(var form=new Form{ClientSize=new Size(width,900)}){
            form.Controls.Add(d.Panel);d.Panel.CreateControl();
            for(int step=0;step<GuidePanel.Titles.Length;step++){
                d.Panel.Fit();
                Require(d.Panel.Width==form.ClientSize.Width&&d.Panel.Height<=900*3/5&&d.Panel.Height>60,"height at "+width);
                foreach(var c in d.Panel.Parts){
                    int left=0;for(Control at=c.Value;at!=d.Panel;at=at.Parent)left+=at.Left;
                    Require(left>=0&&left+c.Value.Width<=width&&c.Value.Width>20,"room for "+c.Key+" at "+width);
                }
                d.Panel.Next();
            }
        }
    }
}
}
