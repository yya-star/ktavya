using System;
using System.IO;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Globalization;
using System.Threading;
using System.Xml.Linq;
using System.Collections.Generic;

namespace Roshem.Word {
internal static class Numerals {
    static string Hebrew(int number){
        if(number<1||number>999)return number.ToString(CultureInfo.InvariantCulture);
        string s="";
        while(number>=400){s+="ת";number-=400;}
        if(number>=100){s+="קרש"[number/100-1];number%=100;}
        if(number==15)return s+"טו";
        if(number==16)return s+"טז";
        if(number>=10){s+="יכלמנסעפצ"[number/10-1];number%=10;}
        if(number>0)s+="אבגדהוזחט"[number-1];
        return s;
    }
    internal static string Print(int n,string format){
        if(format=="none")return "";
        if(format=="decimalZero")return n.ToString("00",CultureInfo.InvariantCulture);
        if(n<=0)return n.ToString(CultureInfo.InvariantCulture);
        if(format=="hebrew1"||format=="hebrew2")return Hebrew(n);
        if(format=="upperLetter"||format=="lowerLetter"){
            char c=(char)((format=="upperLetter"?'A':'a')+(n-1)%26);
            if(n<=702)return new string(c,1+(n-1)/26);
        }
        if((format=="upperRoman"||format=="lowerRoman")&&n<=3999){
            int[] weights={1000,900,500,400,100,90,50,40,10,9,5,4,1};
            string[] symbols={"M","CM","D","CD","C","XC","L","XL","X","IX","V","IV","I"};
            var s=new StringBuilder();
            for(int i=0;i<weights.Length;i++)while(n>=weights[i]){s.Append(symbols[i]);n-=weights[i];}
            return format=="lowerRoman"?s.ToString().ToLowerInvariant():s.ToString();
        }
        return n.ToString(CultureInfo.InvariantCulture);
    }
}

internal sealed partial class WordMarkup {
    static readonly XNamespace pkg="http://schemas.microsoft.com/office/2006/xmlPackage";
    static readonly XNamespace rel="http://schemas.openxmlformats.org/package/2006/relationships";
    static readonly XNamespace rid="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    sealed class ListState {
        internal XElement[] Levels=new XElement[9];
        internal int[] Start=new int[9],Current=new int[9],Restart=new int[9];
        internal bool[] Used=new bool[9];
    }
    readonly Dictionary<string,ListState> lists=new Dictionary<string,ListState>();
    bool numbered;
    void ReadLists(XDocument xml){
        var root=xml.Descendants(w+"numbering").FirstOrDefault();
        if(root==null)return;
        var bases=new Dictionary<string,XElement>();
        foreach(var a0 in root.Elements(w+"abstractNum"))bases[Attr(a0,"abstractNumId")??""]=a0;
        foreach(var n in root.Elements(w+"num")){
            XElement basis;
            string id=Attr(n,"numId");
            if(id==null||!bases.TryGetValue(Val(n,"abstractNumId")??"",out basis))continue;
            var state=new ListState();
            foreach(var level in basis.Elements(w+"lvl")){
                int index=Num(Attr(level,"ilvl"),-1);
                if(index>=0&&index<9)state.Levels[index]=level;
            }
            for(int i=0;i<9;i++){
                var change=n.Elements(w+"lvlOverride").FirstOrDefault(t=>Num(Attr(t,"ilvl"),-1)==i);
                if(change!=null&&change.Element(w+"lvl")!=null)state.Levels[i]=change.Element(w+"lvl");
                state.Start[i]=Math.Max(0,Math.Min(100000000,Num(Val(change,"startOverride"),Num(Val(state.Levels[i],"start"),1))));
                state.Restart[i]=Num(Val(state.Levels[i],"lvlRestart"),i);
            }
            lists[id]=state;
        }
    }
    static void ListProperties(XElement pr,ref string id,ref int level){
        if(pr==null)return;
        var np=pr.Element(w+"numPr");if(np==null)return;
        id=Val(np,"numId")??id;level=Num(Val(np,"ilvl"),level);
    }
    static readonly HashSet<string> Formats=new HashSet<string>{
        "decimal","decimalZero","hebrew1","hebrew2","lowerLetter","upperLetter","lowerRoman","upperRoman","none","bullet"
    };
    void NumberParagraph(Para p,XElement pp,string id,int level){
        numbered=true;
        ListState state;
        if(!lists.TryGetValue(id,out state)){ListWarning();return;}
        if(level<0){
            level=Array.FindIndex(state.Levels,t=>Val(t,"pStyle")==p.Style);
            if(level<0)level=0;
        }
        if(level>=9||state.Levels[level]==null){ListWarning();return;}
        var node=state.Levels[level];
        state.Current[level]=state.Used[level]?state.Current[level]+1:state.Start[level];
        state.Used[level]=true;
        for(int j=level+1;j<9;j++)if(state.Restart[j]>level)state.Used[j]=false;
        string fmt=Val(node,"numFmt")??"decimal";
        if(fmt=="none")return;
        string label=Val(node,"lvlText")??(fmt=="bullet"?"•":"%"+(level+1)+".");
        if(label.Length>128){ListWarning();return;}
        if(fmt=="bullet"){
            if(label=="\uf0b7"||label=="\uf0a7"||label=="\uf0d8"||label=="\uf0fc")label=label=="\uf0a7"?"▪":label=="\uf0fc"?"✓":label=="\uf0d8"?"◂":"•";
            else if(label.Any(c=>c>='\ue000'&&c<='\uf8ff'))label="•";
        }else for(int j=0;j<=level;j++){
            string kind=On(node.Element(w+"isLgl"))?"decimal":(Val(state.Levels[j],"numFmt")??"decimal");
            if(!Formats.Contains(kind))
                if(!warnings.Contains("סוג מספור לא מוכר הומר לספרות"))warnings.Add("סוג מספור לא מוכר הומר לספרות");
            label=label.Replace("%"+(j+1),Numerals.Print(state.Used[j]?state.Current[j]:state.Start[j],kind));
        }
        p.ListFace=p.Default.Copy();
        Look(p.ListFace,node.Element(w+"rPr"),p.Rtl);
        if(fmt=="bullet")p.ListFace.Name="Segoe UI Symbol";
        if(label.Length==0)return;
        p.ListTab=(Val(node,"suff")??"tab")=="tab";
        p.ListLabel=label+(Val(node,"suff")=="nothing"?"":"\u00a0");
        var levelPr=node.Element(w+"pPr");
        if(levelPr!=null&&levelPr.Element(w+"ind")!=null){
            ParagraphLook(p,new XElement(w+"pPr",new XElement(levelPr.Element(w+"ind"))));
            ParagraphLook(p,pp);
        }
    }
    void ListWarning(){
        const string msg="חסרה הגדרה למספור אוטומטי";
        if(!warnings.Contains(msg))warnings.Add(msg);
    }
    static string PartName(XElement e){
        return e.AncestorsAndSelf().Select(v=>(string)v.Attribute(pkg+"name")).FirstOrDefault(n=>n!=null);
    }
    string FieldToken(string instruction){
        var words=(instruction??"").Split((char[])null,StringSplitOptions.RemoveEmptyEntries);
        if(words.Length==0)return null;
        string name=words[0].ToUpperInvariant();
        if(name=="STYLEREF")return StyleToken(instruction);
        if(name!="PAGE"&&name!="NUMPAGES")return null;
        string format="";
        for(int i=1;i<words.Length;i++){
            string s=words[i],lower=s.ToLowerInvariant();
            if(s=="ROMAN"||s=="roman"||s=="ALPHABETIC"||s=="alphabetic")format=s;
            else if(lower=="arabic")format="Arabic";
            else if(lower=="hebrew1"||lower=="hebrew2")format=lower;
        }
        return "\ue141"+name+"|"+format+"\ue141";
    }
    // STYLEREF 1, STYLEREF "Heading 1" or a style name, with \l (last on the page) and
    // \n, \r, \w (the paragraph number). An unknown style keeps Word's stored text.
    string StyleToken(string instruction){
        var match=System.Text.RegularExpressions.Regex.Match(instruction,"^\\s*\\S+\\s+(?:\"([^\"]*)\"|([^\\s\\\\]+))(.*)$",
            System.Text.RegularExpressions.RegexOptions.Singleline);
        if(!match.Success)return null;
        string name=(match.Groups[1].Success?match.Groups[1].Value:match.Groups[2].Value).Trim(),id=null;
        var heading=System.Text.RegularExpressions.Regex.Match(name,"^(?:(?:heading|כותרת)\\s*)?([1-9])$",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        string wanted=heading.Success?"heading "+heading.Groups[1].Value:name;
        foreach(var pair in styles){
            if(Attr(pair.Value,"type")=="character")continue;
            string label=Val(pair.Value,"name")??pair.Key;
            if(String.Equals(label,wanted,StringComparison.OrdinalIgnoreCase)||
                label.Split(',').Any(t=>String.Equals(t.Trim(),wanted,StringComparison.OrdinalIgnoreCase))){id=pair.Key;break;}
            if(pair.Key==name)id=pair.Key;
        }
        if(id==null||id.IndexOf('\ue141')>=0)return null;
        string flags="";
        foreach(string s in match.Groups[3].Value.Split((char[])null,StringSplitOptions.RemoveEmptyEntries)){
            if(s=="\\l")flags+="l";
            else if((s=="\\n"||s=="\\r"||s=="\\w")&&flags.IndexOf('n')<0)flags+="n";
        }
        return "\ue141STYLEREF|"+flags+"|"+id+"\ue141";
    }
    // The zone each tab leads to, from the tab stops of the paragraph and its style:
    // \ue142 = center, \ue143 = the far edge. Without stops the tabs stay as they are.
    void MarkZones(XElement p,float textWidth){
        var stops=new SortedDictionary<int,string>();
        var pp=p.Element(w+"pPr");
        foreach(var pr in Chain(Val(pp,"pStyle")??normal).Select(st=>st.Element(w+"pPr")).Concat(new[]{pp})){
            var tabs=pr==null?null:pr.Element(w+"tabs");
            if(tabs==null)continue;
            foreach(var tab in tabs.Elements(w+"tab")){
                int at=Num(Attr(tab,"pos"),-1);string kind=Attr(tab,"val")??"left";
                if(kind=="clear")stops.Remove(at);
                else if(at>0&&kind!="bar")stops[at]=kind;
            }
        }
        var list=stops.ToList();
        int index=0;
        foreach(var e in p.Descendants(w+"r").SelectMany(t=>t.Elements()).ToList()){
            string zone=null;
            if(e.Name==w+"ptab")zone=Attr(e,"alignment")=="center"?"\ue142":Attr(e,"alignment")=="right"?"\ue143":" ";
            else if(e.Name==w+"tab"&&list.Count>0){
                if(index>=list.Count)zone="\ue143";
                else{
                    var stop=list[index++];float part=stop.Key/textWidth;
                    zone=stop.Value=="center"?"\ue142":stop.Value=="right"||stop.Value=="end"||part>=.7f?"\ue143":part>=.3f?"\ue142":"    ";
                }
            }
            if(zone!=null)e.ReplaceWith(new XElement(w+"t",zone));
        }
    }
    static int BorderStyle(XElement border){
        string kind=Attr(border,"val");
        if(kind==null||kind=="nil"||kind=="none")return 0;
        return kind=="double"||kind=="triple"?2:kind.StartsWith("thinThick")||kind.StartsWith("thickThin")?3:1;
    }
    Para ReadStoryPara(XElement raw,float textWidth){
        var node=PrepareFieldRuns(raw);
        MarkZones(node,textWidth);
        var p=ReadPara(node,true);
        var pp=node.Element(w+"pPr");
        foreach(var pr in Chain(p.Style).Select(st=>st.Element(w+"pPr")).Concat(new[]{pp})){
            var edges=pr==null?null:pr.Element(w+"pBdr");
            if(edges==null)continue;
            if(edges.Element(w+"top")!=null)p.RuleAbove=BorderStyle(edges.Element(w+"top"));
            if(edges.Element(w+"bottom")!=null)p.RuleBelow=BorderStyle(edges.Element(w+"bottom"));
        }
        return p;
    }
    // Only expand page and heading fields. For other fields retain Word's stored display text.
    XElement PrepareFieldRuns(XElement raw){
        XElement p=new XElement(raw);
        foreach(var field in p.Descendants(w+"fldSimple").ToList()){
            string token=FieldToken(Attr(field,"instr"));
            if(token==null)continue;
            var rp=field.Descendants(w+"rPr").FirstOrDefault();
            field.ReplaceWith(new XElement(w+"r",rp,new XElement(w+"t",token)));
        }
        int depth=0;bool hide=false;
        var code=new StringBuilder();
        foreach(var e in p.Descendants(w+"r").SelectMany(t=>t.Elements()).ToList()){
            if(e.Name==w+"fldChar"){
                string kind=Attr(e,"fldCharType");
                if(kind=="begin"){if(depth++==0){code.Clear();hide=false;}}
                else if(kind=="separate"&&depth==1){
                    string token=FieldToken(code.ToString());
                    if(token!=null){e.ReplaceWith(new XElement(w+"t",token));hide=true;}
                }else if(kind=="end"&&depth>0){
                    if(depth==1&&!hide){
                        string token=FieldToken(code.ToString());
                        if(token!=null)e.ReplaceWith(new XElement(w+"t",token));
                    }
                    if(--depth==0)hide=false;
                }
            }else if(e.Name==w+"instrText"&&depth==1)code.Append(e.Value);
            else if(hide&&(e.Name==w+"t"||e.Name==w+"tab"||e.Name==w+"br"))e.Remove();
        }
        return p;
    }
    PageStories ReadStories(XDocument x,XElement body){
        var result=new PageStories();
        result.Even=On(x.Descendants(w+"evenAndOddHeaders").FirstOrDefault());
        var paths=new Dictionary<string,string>();
        foreach(var r in x.Descendants(rel+"Relationship")){
            if(PartName(r)!="/word/_rels/document.xml.rels"||(string)r.Attribute("TargetMode")=="External")continue;
            string target=(string)r.Attribute("Target")??"";
            paths[(string)r.Attribute("Id")??""]=target.StartsWith("/")?target:"/word/"+target;
        }
        var size=body.Descendants(w+"pgSz").FirstOrDefault();
        var sides=body.Descendants(w+"pgMar").FirstOrDefault();
        float textWidth=Num(Attr(size,"w"),11906)-Num(Attr(sides,"left"),1800)-Num(Attr(sides,"right"),1800);
        if(textWidth<1000)textWidth=8306;
        var templates=new Dictionary<string,List<Para>>();
        foreach(var root in x.Descendants().Where(e=>e.Name==w+"hdr"||e.Name==w+"ftr")){
            string name=PartName(root);if(name==null)continue;
            if(root.Descendants(w+"drawing").Any()||root.Descendants(w+"tbl").Any()||root.Descendants(w+"pict").Any())
                warnings.Add("בכותרות העמוד מוצג טקסט בלבד");
            templates[name]=root.Descendants(w+"p").Where(e=>!e.Ancestors(w+"txbxContent").Any())
                .Select(t=>ReadStoryPara(t,textWidth)).ToList();
        }
        foreach(var section in body.Descendants(w+"sectPr").Where(t=>t.Parent==body||t.Parent.Name==w+"pPr")){
            var part=new PageSection();
            if(result.Sections.Count>0)part.Parts=new Dictionary<string,List<Para>>(result.Sections.Last().Parts);
            part.DifferentFirst=On(section.Element(w+"titlePg"));
            var pg=section.Element(w+"pgNumType");
            part.Start=Math.Min(10000000,Num(Attr(pg,"start"),-1));
            part.Format=Attr(pg,"fmt")??"decimal";
            var margin=section.Element(w+"pgMar");
            part.HeaderInset=Math.Max(0,Math.Min(120,Num(Attr(margin,"header"),360)/15));
            part.FooterInset=Math.Max(0,Math.Min(120,Num(Attr(margin,"footer"),360)/15));
            foreach(var item in section.Elements().Where(e=>e.Name==w+"headerReference"||e.Name==w+"footerReference")){
                string path;List<Para> lines;
                string key=(item.Name==w+"headerReference"?"h":"f")+(Attr(item,"type")??"default");
                if(paths.TryGetValue((string)item.Attribute(rid+"id")??"",out path)&&templates.TryGetValue(path,out lines))
                    part.Parts[key]=lines;
                else{part.Parts.Remove(key);warnings.Add("לא נמצאה כותרת עמוד מקושרת");}
            }
            result.Sections.Add(part);
        }
        result.Seal();
        return result;
    }
}
}
