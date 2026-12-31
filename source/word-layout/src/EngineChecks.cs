using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace Roshem.Word {
// What the engine of Roshem gets from the add-in. The pages themselves are checked by tools\engine.cs.
static class EngineChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"Roshem engine, "+name);}
    static Para Text(params Run[] runs){
        var p=new Para{Default=new Face{Pt=12},Rtl=true,Align="both",Level=10,Style="א"};
        p.Runs.AddRange(runs);p.Seal();return p;
    }
    // The text of a block as it stands in Word: a note is one character.
    static string Content(Dictionary<string,object> block){
        var all=new StringBuilder();object content;
        if(!block.TryGetValue("content",out content))return "";
        foreach(Dictionary<string,object> x in (System.Collections.IEnumerable)content)
            all.Append((string)x["type"]=="text"?(string)x["text"]:(string)x["type"]=="note"?"\u0002":"\v");
        return all.ToString();
    }
    internal static void Run(){
        Require(EngineView.Missing(Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")))!=null,"missing files are reported");
        var face=new Face{Pt=12};var up=face.Copy();up.Super=true;
        var note=Text(new Run("ביאור קצר",new Face{Pt=9}));
        var list=Text(new Run("סעיף ברשימה",face));list.ListLabel="א. ";list.ListFace=face;list.Seal();
        var items=new[]{
            Text(new Run("פתיחה ",face),new Run("\u0002",up){Note=new List<Para>{note}},new Run(" והמשך\fאחרי עמוד\fועוד",face)),
            list,
            Text(new Run("שורה\vושורה",face)),
            Text(new Run("סוף",face))
        };
        var doc=new Snapshot(String.Concat(items.Select(p=>p.Text+"\r")),items,true);
        var book=Book.Build(doc,2,true,false,3,true,null,CancellationToken.None,0,-1,null,null,true,true,PageOptions.Defaults());
        var file=new KtavExport(doc,book,CancellationToken.None);
        var data=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(file.Encode(""));
        var blocks=((System.Collections.IEnumerable)((Dictionary<string,object>)data["doc"])["content"]).Cast<Dictionary<string,object>>()
            .Where(b=>(string)b["type"]=="paragraph").ToList();
        Require(blocks.Count==6&&file.Source.Count==6,"blocks "+blocks.Count);
        for(int i=0;i<blocks.Count;i++){
            var attrs=(Dictionary<string,object>)blocks[i]["attrs"];
            string text=Content(blocks[i]).Substring((int)file.Source[i][2]);
            Require((string)attrs["id"]==(string)file.Source[i][0]&&
                String.CompareOrdinal(doc.Text,(int)file.Source[i][1],text,0,text.Length)==0,"place of block "+i+" in Word");
            Require(Convert.ToDouble(attrs["lineExact"])>8,"line height");
        }
    }
}
}
