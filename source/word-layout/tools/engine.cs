using System;
using System.Collections.Generic;
using System.Collections;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// Opens a document in the pages of Roshem's engine, as the Word pane does, and checks page turns, the caret,
// clicks and PDF. Usage: engine.exe <RoshemWord.dll> <docx> [out folder for pictures and the PDF]
class EngineCheck {
    const BindingFlags All=BindingFlags.Instance|BindingFlags.Static|BindingFlags.NonPublic|BindingFlags.Public;
    static object Get(object o,string n){var f=o.GetType().GetField(n,All);return f!=null?f.GetValue(o):o.GetType().GetProperty(n,All).GetValue(o,null);}
    static void Set(object o,string n,object v){o.GetType().GetField(n,All).SetValue(o,v);}
    static object Call(object o,string n,params object[] a){return o.GetType().GetMethods(All).First(m=>m.Name==n&&m.GetParameters().Length==a.Length).Invoke(o,a);}
    static bool Until(Func<bool> ok,int ms=20000){
        var w=Stopwatch.StartNew();
        while(!ok()){if(w.ElapsedMilliseconds>ms)return false;Application.DoEvents();Thread.Sleep(5);}
        return true;
    }
    static object host;static string answer;
    static Dictionary<string,object> Ask(string method,object args){
        answer="?";
        Call(host,"Command",method,new JavaScriptSerializer().Serialize(args),(Action<string>)(t=>answer=t));
        if(!Until(()=>answer!="?")||answer==null)throw new Exception(method+" failed");
        return new JavaScriptSerializer{MaxJsonLength=int.MaxValue}.Deserialize<Dictionary<string,object>>(answer);
    }
    static object Run(string script){
        var r=(Dictionary<string,object>)Ask("Runtime.evaluate",new{expression=script,returnByValue=true})["result"];
        return r.ContainsKey("value")?r["value"]:null;
    }
    static void Mouse(string type,double x,double y,int delta=0,int count=1){
        if(type=="mouseWheel")Ask("Input.dispatchMouseEvent",new{type,x,y,deltaX=0,deltaY=delta});
        else Ask("Input.dispatchMouseEvent",new{type,x,y,button="left",clickCount=count});
    }
    static int failed;
    static void Require(bool ok,string what){Console.WriteLine((ok?"ok    ":"FAIL  ")+what);if(!ok)failed++;}
    static void Picture(string file){File.WriteAllBytes(file,Convert.FromBase64String((string)Ask("Page.captureScreenshot",new{format="png"})["data"]));}

    [STAThread]
    static int Main(string[] args){
        Console.OutputEncoding=System.Text.Encoding.UTF8;
        var dll=Assembly.LoadFrom(args[0]);string outFolder=args.Length>2?args[2]:null;
        Func<string,Type> type=n=>dll.GetType("Roshem.Word."+n,true);
        object doc=type("WordMarkup").GetMethod("FromFile",All).Invoke(Activator.CreateInstance(type("WordMarkup"),true),new object[]{args[1],-1,CancellationToken.None});
        var build=type("Book").GetMethods(All).First(m=>m.Name=="Build");
        var options=type("PageOptions").GetMethod("Defaults",All).Invoke(null,null);
        var given=new object[]{doc,2,true,false,3,true,null,CancellationToken.None,0,-1,null,null,true,true,options};
        var book=build.Invoke(null,build.GetParameters().Select((p,i)=>i<given.Length?given[i]:p.DefaultValue).ToArray());
        string text=String.Join("\r",((IEnumerable)Get(doc,"Items")).Cast<object>().Select(p=>(string)Get(p,"Text")));

        var view=(Panel)Activator.CreateInstance(type("EngineView"),All,null,new object[]{null},null);
        view.Dock=DockStyle.Fill;host=Get(view,"host");
        int changed=0,jump=-1,turned=0;string problem=null;
        Set(view,"Changed",(Action)(()=>changed++));
        Set(view,"Failed",(Action<string>)(t=>problem=t));
        Set(view,"Jump",(Action<int,bool>)((at,whole)=>jump=at));
        Set(view,"Turn",(Action<int,bool>)((by,bottom)=>turned+=by));
        // Beside the screen, so the check does not take the focus of the person who works here.
        var form=new Form{StartPosition=FormStartPosition.Manual,Location=new Point(-4000,0),ClientSize=new Size(560,800),ShowInTaskbar=false};
        form.Controls.Add(view);
        var clock=Stopwatch.StartNew();form.Show();
        Call(view,"Zoom",1);
        Call(view,"Show",doc,book,-1);
        Require(Until(()=>changed>0||problem!=null)&&problem==null,"opened "+problem+" "+clock.ElapsedMilliseconds+" ms");
        if(problem!=null||changed==0)return 1;
        int pages=(int)Get(view,"Pages");
        Console.WriteLine("      pages "+pages+", the add-in "+Get(book,"Count")+", layout "+Get(view,"Millis")+" ms");
        Require(pages>0&&(int)Get(view,"Page")==0,"first page");
        if(outFolder!=null){Directory.CreateDirectory(outFolder);Picture(Path.Combine(outFolder,"pane-1.png"));}

        Call(view,"Go",Math.Min(1,pages-1),false);
        Require(Convert.ToInt32(Run("document.querySelector('#sheet .page').dataset.page"))==Math.Min(1,pages-1),"page turn");
        // The caret in the middle of the document: its line holds the words that stand there in Word.
        int middle=text.IndexOf(' ',text.Length/2)+1;
        changed=0;Call(view,"Caret",middle);
        Require(Until(()=>changed>0,3000),"caret");
        string word=new string(text.Skip(middle).TakeWhile(c=>char.IsLetter(c)).ToArray());
        string marked=(string)Run("(()=>{const m=document.getElementById('mark').getBoundingClientRect();return [...document.querySelectorAll('#sheet .ln')].filter(l=>{const r=l.getBoundingClientRect();return Math.abs(r.top-m.top)<1&&Math.abs(r.left-m.left)<1}).map(l=>l.textContent).join(' ')})()");
        Require(marked!=null&&marked.Contains(word),"line of the caret");
        if(outFolder!=null)Picture(Path.Combine(outFolder,"pane-caret.png"));
        // Clicks on words of every column of three pages.
        int tried=0,hit=0;string wrong="";
        foreach(int page in new[]{0,pages/2,pages-1}.Distinct()){
            Call(view,"Go",page,false);
            var spots=(string)Run(@"(()=>{const out=[],d=document.getElementById('desk').getBoundingClientRect();
                for(const l of [...document.querySelectorAll('#sheet .flow-bodybox .ln')].filter((l,i)=>i%7===0)){
                    const w=document.createTreeWalker(l,4);let n=w.nextNode();while(n&&!/[א-ת]{3}/.test(n.data))n=w.nextNode();
                    if(!n)continue;const at=n.data.search(/[א-ת]{3}/)+1,r=document.createRange();r.setStart(n,at);r.setEnd(n,at+1);
                    const b=r.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
                    if(y>d.top+5&&y<d.bottom-5&&x>d.left&&x<d.right)out.push([x,y,n.data.slice(at,at+2)].join('|'))}
                return out.slice(0,6).join(';')})()");
            foreach(string spot in (spots??"").Split(new[]{';'},StringSplitOptions.RemoveEmptyEntries)){
                var part=spot.Split('|');jump=-1;tried++;
                double x=double.Parse(part[0],System.Globalization.CultureInfo.InvariantCulture),y=double.Parse(part[1],System.Globalization.CultureInfo.InvariantCulture);
                Mouse("mousePressed",x,y);Mouse("mouseReleased",x,y);
                Until(()=>jump>=0,1500);
                // The pointer may fall on either side of the letter.
                if(jump>=0&&(text.Substring(Math.Max(0,jump-1),Math.Min(3,text.Length-Math.Max(0,jump-1))).Contains(part[2])))hit++;
                else wrong+=" ["+part[2]+" at "+jump+"]";
            }
        }
        Require(tried>5&&hit==tried,"clicks "+hit+" of "+tried+wrong);
        // A click on a note goes to its number in the text.
        string note=(string)Run("(()=>{const n=document.querySelector('#sheet [data-nid]:not(.nmark)');if(!n)return '';const r=n.getBoundingClientRect();return r.left+r.width/2+'|'+(r.top+Math.min(6,r.height/2))+'|'+n.dataset.nid})()");
        if(!String.IsNullOrEmpty(note)){
            var part=note.Split('|');jump=-1;
            Run("document.getElementById('desk').scrollTop=99999");
            note=(string)Run("(()=>{const n=document.querySelector('#sheet .flow-notesbox [data-nid]');const r=[...n.getClientRects()].find(r=>r.width>9);return r.left+r.width/2+'|'+(r.top+r.height/2)+'|'+n.dataset.nid})()");
            part=note.Split('|');
            double x=double.Parse(part[0],System.Globalization.CultureInfo.InvariantCulture),y=double.Parse(part[1],System.Globalization.CultureInfo.InvariantCulture);
            Mouse("mousePressed",x,y);Mouse("mouseReleased",x,y);Until(()=>jump>=0,1500);
            Require(jump>=0&&jump<text.Length&&text[jump]=='\u0002',"click on a note "+part[2]+" at "+jump);
        }
        Mouse("mouseWheel",200,300,9000);Thread.Sleep(400);Application.DoEvents();turned=0;
        Mouse("mouseWheel",200,300,120);Until(()=>turned!=0,1500);
        Require(turned==1,"wheel at the end of a page");
        changed=0;Call(view,"Show",doc,book,-1);
        Require(Until(()=>changed>0),"second layout "+Get(view,"Millis")+" ms");
        byte[] pdf=null;bool finished=false;
        Call(view,"Pdf",(Action<byte[]>)(b=>{pdf=b;finished=true;}));
        Require(Until(()=>finished,40000)&&pdf!=null&&pdf.Length>1000,"PDF");
        if(pdf!=null&&outFolder!=null)File.WriteAllBytes(Path.Combine(outFolder,"pane.pdf"),pdf);
        form.Close();form.Dispose();Application.DoEvents();
        Console.WriteLine(failed==0?"PASS":"FAIL");
        return failed==0?0:1;
    }
}
