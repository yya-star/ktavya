using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Threading;
using System.Globalization;
using System.Runtime.Serialization.Json;
using System.Xml;
using System.Xml.Linq;

namespace Roshem.Word {
internal sealed partial class WordMarkup {
    static readonly XName hintRoot=XName.Get("hints","urn:ktavya:hints");
    readonly Dictionary<XElement,XElement> hints=new Dictionary<XElement,XElement>();
    readonly List<string> warnings=new List<string>();
    bool hasHints;
    void LoadHints(ZipArchive zip,XElement root,CancellationToken token){
        foreach(var entry in zip.Entries){
            if(!entry.FullName.StartsWith("customXml/",StringComparison.OrdinalIgnoreCase)||
               !entry.FullName.EndsWith(".xml",StringComparison.OrdinalIgnoreCase))continue;
            token.ThrowIfCancellationRequested();
            try{
                using(var input=entry.Open())
                using(var reader=XmlReader.Create(input,new XmlReaderSettings{XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit,MaxCharactersInDocument=4194304})){
                    reader.MoveToContent();
                    if(reader.LocalName=="hints" && reader.NamespaceURI==hintRoot.NamespaceName)
                        root.Add(XElement.Load(reader));
                }
            }catch(XmlException){warnings.Add("חלק XML נוסף לא נקרא");}
        }
    }
    void ReadHints(XDocument doc,XElement body){
        var starts=new Dictionary<string,XElement>();
        foreach(var e in body.Descendants(w+"bookmarkStart")){
            string name=Attr(e,"name")??"";
            if(name.StartsWith("_kth",StringComparison.Ordinal))starts[Attr(e,"id")??""]=e;
        }
        hasHints=starts.Count>0;
        if(!hasHints)return;
        try{
            var part=doc.Descendants(hintRoot).FirstOrDefault();
            if(part==null||part.Value.Length>4194304)throw new InvalidDataException();
            var quota=new XmlDictionaryReaderQuotas{MaxDepth=12,MaxStringContentLength=4194304,MaxArrayLength=4194304,MaxNameTableCharCount=1048576};
            var map=new Dictionary<string,XElement>();
            // Parse JSON as inert XML. Numeric property names are represented
            // by the JSON reader's unqualified "item" attribute.
            using(var reader=JsonReaderWriterFactory.CreateJsonReader(Encoding.UTF8.GetBytes(part.Value),quota)){
                var tree=XElement.Load(reader);
                foreach(var node in tree.Elements())map[(string)node.Attribute("item")??XmlConvert.DecodeName(node.Name.LocalName)]=node;
            }
            foreach(var end in body.Descendants(w+"bookmarkEnd")){
                XElement start,data;
                if(!starts.TryGetValue(Attr(end,"id")??"",out start)||
                   !map.TryGetValue(Attr(start,"name").Substring(4),out data))continue;
                XElement p=end.Ancestors(w+"p").FirstOrDefault();
                if(p!=null&&(!hints.ContainsKey(p)||start.Ancestors(w+"p").FirstOrDefault()==p))hints[p]=data;
            }
            if(hints.Count==0)warnings.Add("לא נמצא שיוך להוראות הפסקה של רושם");
        }catch(Exception){warnings.Add("הוראות הפסקה של רושם לא נקראו במלואן");}
    }
    static int Code(XElement node,string name){
        bool b;
        return node!=null&&Boolean.TryParse((string)node.Element(name),out b)?(b?1:2):0;
    }
    void ApplyHint(XElement node,Para p){
        XElement data;
        if(!hints.TryGetValue(node,out data))return;
        var a=data.Element("a");
        p.HintCenter=Code(a,"lastCenter");p.HintIndent=Code(a,"indent2");
        int hang=Num((string)data.Element("hang"),0),at=Num((string)data.Element("at"),-1);
        if(hang<=0)return;
        float start=p.Rtl?p.Right:p.Left;
        if(Math.Abs(-p.First*15-hang)>1 || (at>=0&&Math.Abs(start*15-at)>1)){
            p.HintIndent=2;return;
        }
        float original;
        if(!Single.TryParse((string)data.Element("i"),NumberStyles.Float,CultureInfo.InvariantCulture,out original)||
           Single.IsNaN(original)||Math.Abs(original)>100)original=0;
        if(p.Rtl)p.Right=original*16;else p.Left=original*16;
        p.First=0;if(p.HintIndent==0)p.HintIndent=1;
    }
    void Inspect(XElement body){
        var tags=new HashSet<XName>(body.Descendants().Select(e=>e.Name));
        if(tags.Contains(w+"tbl"))warnings.Add("טבלאות מוצגות כפסקאות");
        if(tags.Contains(w+"drawing")||tags.Contains(w+"object")||tags.Contains(w+"pict")||tags.Contains(w+"txbxContent"))
            warnings.Add("ציורים, תמונות ותיבות טקסט עלולים להיעדר");
        if(tags.Contains(w+"endnoteReference"))warnings.Add(Endnotes?"הערות הסיום מוצגות עם הערות השוליים":"הערות סיום אינן מוצגות");
        if(body.Descendants(w+"sectPr").Skip(1).Any())warnings.Add("מקטעים מרובים מוצגים במידות אחידות");
        if(tags.Contains(w+"oMath")||body.Descendants().Any(e=>e.Name.LocalName=="oMath"))
            warnings.Add("משוואות עלולות להיעדר");
    }
}

internal sealed partial class Book {
    // A checkpoint is taken only AFTER accepting a complete input paragraph.
    // Keep unfinished body lines and footnote carry, never a partly committed page.
    sealed class Checkpoint {
        internal int Filled,Pages,Offset,Notes,Next,Segments,Tracked,Adjusted,Unresolved;
        internal Spot[] Open;
        internal Line[] Carry;
        internal string[] Messages;
    }
    readonly List<Checkpoint> checkpoints=new List<Checkpoint>();
    internal int Reused;
    string sourceWarning;
    static Spot CloneSpot(Spot s){
        return new Spot(s.Line,s.Source-s.Line.Offset){ColumnBefore=s.ColumnBefore};
    }
    void Remember(int offset){
        if(Count<3||(checkpoints.Count!=0&&Count-checkpoints.Last().Pages<3)||carry.Count>512||pending.Count>512)return;
        checkpoints.Add(new Checkpoint{Filled=Filled,Pages=Count,Offset=offset,Notes=Notes,Next=nextBreak,
            Segments=Segments,Tracked=Tracked,Adjusted=Adjusted,Unresolved=Unresolved,
            Open=pending.Select(CloneSpot).ToArray(),Carry=carry.ToArray(),Messages=messages.ToArray()});
    }
    int Resume(Snapshot doc,Book old,CancellationToken token){
        sourceWarning=doc.Warning;
        if(old==null||old.checkpoints.Count==0||old.sourceWarning!=doc.Warning)return 0;
        int n=0;
        while(n<doc.Items.Length&&n<old.Filled){
            token.ThrowIfCancellationRequested();
            if(doc.Items[n].Key!=old.Blocks[n].Lines[0].Para.Key)break;
            n++;
        }
        // The gap below a paragraph depends on the one that follows it.
        if(n>0&&(Options.ParaGap>0||Options.WordSpacing&&doc.Items[n-1].Contextual))n--;
        foreach(var saved in old.checkpoints){
            if(saved.Filled>n)break;
            checkpoints.Add(saved);
        }
        if(checkpoints.Count==0)return 0;
        var c=checkpoints.Last();
        Filled=c.Filled;Notes=c.Notes;nextBreak=c.Next;Reused=c.Pages;
        Segments=c.Segments;Tracked=c.Tracked;Adjusted=c.Adjusted;Unresolved=c.Unresolved;
        messages.Clear();messages.AddRange(c.Messages);
        Array.Copy(old.Blocks,Blocks,Filled);
        Pages.AddRange(old.Pages.GetRange(0,Reused));
        pending.AddRange(c.Open.Select(CloneSpot));carry.AddRange(c.Carry);
        if(pending.Count!=0)NotesFor(pending.Count);
        return c.Offset;
    }
    internal bool RunIn;
    readonly List<string> messages=new List<string>();
    internal string Report{get{return String.Join(Environment.NewLine,messages);}}
    void Warn(string message){if(!String.IsNullOrEmpty(message)&&!messages.Contains(message))messages.Add(message);}
    readonly List<Spot> pending=new List<Spot>();
    readonly List<Spot> band=new List<Spot>();
    List<Line> carry=new List<Line>();
    int nextBreak;
    int NextSource(int end){return pending.Count==0?end:pending[0].Source;}

    // A label is attached to the first word. Only the gap between notes
    // is synthetic. A mixed style or a multi-paragraph note closes the run.
    bool Inline(Piece marker){
        if(marker.SourceNote==null || marker.SourceNote.Count!=1)return false;
        Para p=marker.SourceNote[0];
        if(!p.Rtl || String.IsNullOrWhiteSpace(p.Text) || p.Text.IndexOf('\v')>=0)return false;
        StyleRule rule=Rules==null?null:Rules.Get(p.Style,true);
        return StyleRule.On(rule==null?0:rule.RunIn,RunIn);
    }
    void EmitRun(List<Piece> group,List<Line> result){
        if(group.Count==0)return;
        if(group.Count==1){result.AddRange(group[0].Notes);group.Clear();return;}
        Para first=group[0].SourceNote[0];
        var merged=new Para{Composite=true,Style=first.Style,Default=first.Default,Align=first.Align,
            Rtl=true,Before=first.Before,After=first.After,Leading=first.Leading,MinLine=first.MinLine,
            Left=first.Left,Right=first.Right};
        var rule=Rules==null?null:Rules.Get(first.Style,true);
        foreach(var marker in group){
            Para p=marker.SourceNote[0];
            if(merged.Runs.Count>0)merged.Runs.Add(new Run(" ",p.Default));
            var label=p.Default.Copy();label.Flags|=System.Drawing.FontStyle.Bold;
            merged.Runs.Add(new Run(Options.Numbers.NoteText(marker.Label)+".\u00a0",label){Label=marker.Label});
            bool leading=true;
            int mode=rule==null||rule.Bold==2?0:rule.Bold==1?1:rule.Bold-1;
            int remain=mode>0?Metrics.LeadEnd(p.Text.TrimStart(),mode):0;
            foreach(var r in p.Runs){
                string text=leading?r.Text.TrimStart():r.Text;
                if(text.Length==0)continue;
                leading=false;
                int n=0;
                if(remain>0){
                    n=Math.Min(remain,text.Length);remain-=n;
                    if(n>0){
                        Face face=r.Face.Copy();face.Flags|=System.Drawing.FontStyle.Bold;
                        merged.Runs.Add(new Run(text.Substring(0,n),face));
                    }
                    
                }
                if(n<text.Length)merged.Runs.Add(new Run(text.Substring(n),r.Face));
            }
        }
        var lines=measurer.Styled(merged,true,0,null,layoutToken);
        result.AddRange(lines);group.Clear();
    }
    List<Piece> lastRefs;
    List<Line> lastFooter;
    List<Line> NotesFor(int count){
        var refs=new List<Piece>();
        for(int i=0;i<count;i++){
            Line line=pending[i].Line;
            if(line.Notes.Count>0)foreach(Piece t in line.Parts)if(t.SourceNote!=null && t.Notes.Count>0)refs.Add(t);
        }
        if(lastRefs!=null&&lastRefs.SequenceEqual(refs))return lastFooter;
        var rows=new List<Line>(carry);
        var group=new List<Piece>();
        foreach(Piece marker in refs){
            bool join=Inline(marker);
            if(!join || (group.Count>0 && group[0].SourceNote[0].Style!=marker.SourceNote[0].Style))
                EmitRun(group,rows);
            if(join)group.Add(marker);else rows.AddRange(marker.Notes);
        }
        EmitRun(group,rows);
        lastRefs=refs;lastFooter=rows;return rows;
    }
    int Prefix(List<Line> rows,float room){
        if(rows.Count==0||room<=Rule)return 0;
        // Avoid repeated full measurement on very long notes.
        int lo=0,hi=Math.Min(32,rows.Count);
        while(hi<rows.Count && FootHeight(rows.GetRange(0,hi),null)<=room){
            lo=hi;hi=Math.Min(rows.Count,hi*2);
        }
        while(lo<hi){
            int mid=lo+(hi-lo+1)/2;
            if(FootHeight(rows.GetRange(0,mid),null)<=room)lo=mid;else hi=mid-1;
        }
        return lo;
    }
    static int NoteCut(int available,int total,int lastStart,bool relaxed){
        if(available==total)return total;
        if(available==0 || available<=lastStart)return -1;
        int needed=relaxed?1:2;
        if(available-lastStart<needed)return -1;
        if(total-available==1 && available-lastStart>needed)return available-1;
        return available;
    }
    // A new note must start on the page of its reference. On a continuation
    // page only the remaining lines are passed in, never a repeated number.
    int ChooseNotes(List<Line> rows,float room,bool relaxed){
        if(rows.Count==0)return 0;
        int available=Prefix(rows,room);
        if(available==rows.Count)return available;
        int start=-1;
        for(int i=rows.Count-1;i>=0;i--){
            if(rows[i].Parts.Any(t=>t.Marker)){start=i;break;}
        }
        return NoteCut(available,rows.Count,start,relaxed);
    }
    static bool SameBand(Line a,Line b){
        return a.Wide==b.Wide && a.Columns==b.Columns && a.Balance==b.Balance;
    }
    float Body(int count,Page output,bool relax){
        float top=0;
        for(int start=0;start<count;){
            Line first=pending[start].Line;
            int end=start+1;
            while(end<count && SameBand(first,pending[end].Line))end++;
            BandCols=first.Columns;BandWidth=WidthFor(BandCols);BandAlign=first.Balance;
            band.Clear();
            for(int i=start;i<end;i++)band.Add(pending[i]);
            ColumnPlan plan=ColumnPlan.BodyPlan(band,BandCols,BandAlign,relax,BandCols>1?BodyGrid:null);
            if(plan==null)return Single.PositiveInfinity;
            if(output!=null){
                if(BandAlign && plan.Ends.Length>1){
                    Segments++;
                    if(plan.Spread>1 && !relax)plan=Refine(plan);
                    if(plan.Kind!=0)Adjusted++;
                    if(Uneven(plan))Unresolved++;
                }
                int i=0;
                for(int c=0;c<plan.Ends.Length;c++)while(i<plan.Ends[c]){
                    Spot s=band[i];s.Width=BandWidth;s.Right=W-Margin-c*(BandWidth+Gap);
                    s.Y=Vertical+top+plan.Y[i++];output.Items.Add(s);
                }
            }
            // The space below the last paragraph may fall off the page.
            top+=end==count?plan.Height-plan.Tail:plan.Height;start=end;
            if(top>Area && output==null)break;
        }
        return top;
    }
    // Use the height of nearby body lines, excluding paragraph margins.
    float BodyStep(int count){
        float sum=0;
        int samples=0;
        for(int i=count-1;i>=0 && samples<8;i--){
            Line line=pending[i].Line;
            if(line.Para.Level<10)continue;
            sum+=Math.Max(1,line.Height-line.Before-line.After);
            samples++;
        }
        return samples>0?sum/samples:20;
    }
    // Compare actual occupied heights, with the same column cuts and rule as
    // the renderer. The second pass can accept a single first note line or
    // an isolated body line, but never discard a keep or a forced break.
    float trialFree;
    bool TryPage(int count,bool commit,bool relax,bool emergency,bool dense=false){
        float height=Body(count,null,relax);
        if(height>Area)return false;
        var rows=NotesFor(count);
        int cut=ChooseNotes(rows,Area-height,relax||dense);
        // Once an entire anchored note fits, a later body-only line must
        // not push its tail off the page to make room for itself.
        if(!relax && !dense && cut>=0 && cut<rows.Count && rows.Count>carry.Count &&
           count>0 && pending[count-1].Line.Notes.Count==0)return false;
        if(cut<0 && emergency)cut=Prefix(rows,Area-height);
        if(cut<0 || (cut==0 && count==0))return false;
        if(dense || (commit && !relax && Options.FillPage && count<pending.Count)){
            trialFree=Area-height-FootHeight(rows.GetRange(0,cut),null);
            if(!dense && trialFree>2*BodyStep(count)){
                int pick=count;
                float best=trialFree;
                for(int k=pending.Count;k>count;k--){
                    Line tail=pending[k-1].Line;
                    if(tail.Ends?(tail.Para.KeepNext??(tail.Para.Level<10)):tail.Para.Keep)continue;
                    if(!TryPage(k,false,false,false,true))continue;
                    if(trialFree<best-.5f){
                        pick=k;best=trialFree;
                        if(best<=BodyStep(k))break;
                    }
                }
                if(pick>count)return TryPage(pick,true,false,false,true);
            }
        }
        if(!commit)return true;
        Page page=new Page();page.LogicalWidth=W;page.LogicalHeight=H;
        Body(count,page,relax);
        page.Notes.AddRange(rows.GetRange(0,cut));
        page.NoteHeight=FootHeight(page.Notes,page.Footer,page);
        page.NoteTop=H-Foot-page.NoteHeight;
        if(!Options.NotesAtFoot && Options.FillPage && cut>0){
            // The rule already reserves vertical space. Excess white space
            // belongs below the notes, including on the last and forced pages.
            float step=BodyStep(count);
            float bottom=Vertical;
            for(int i=0;i<page.Items.Count;i++){
                Spot s=page.Items[i];
                bottom=Math.Max(bottom,s.Y+s.Line.Height-s.Line.After);
            }
            float gap=Math.Max(0,2*step-Rule);
            page.NoteTop=Math.Min(page.NoteTop,bottom+gap);
        }
        page.Anchor=count==0?(Pages.Count==0?0:Pages[Pages.Count-1].Anchor):page.Items[0].Source;
        Pages.Add(page);
        carry=rows.GetRange(cut,rows.Count-cut);
        lastRefs=null;lastFooter=null;pending.RemoveRange(0,count);
        if(relax)Warn("אילוצי פסקה או שורות בודדות הוקלו כדי למנוע גלישה");
        if(emergency)Warn("לא ניתן להציב את כל התחלות ההערות לצד הציונים. בדקו את העמודים");
        return true;
    }
    void Commit(){
        layoutToken.ThrowIfCancellationRequested();
        for(int pass=0;pass<2;pass++){
            bool relax=pass!=0;
            for(int n=pending.Count;n>0;n--){
                if(!relax && n<pending.Count && !ColumnPlan.Allowed(pending[n-1].Line,pending[n].Line))continue;
                if(TryPage(n,true,relax,false))return;
            }
            if(carry.Count>0 && TryPage(0,true,relax,false))return;
        }
        if(carry.Count>0 && TryPage(0,true,true,true))return;
        if(pending.Count>0 && TryPage(1,true,true,true))return;
        throw new InvalidDataException("לא נמצאה חלוקה בטוחה לעמוד. בדקו את גודל האותיות וההערות.");
    }
    void Add(Block block,int offset,CancellationToken token){
        foreach(Line line in block.Lines){
            token.ThrowIfCancellationRequested();
            int force=Math.Max(nextBreak,line.BreakBefore);
            nextBreak=line.BreakAfter;
            if(force==2 || (force==1 && (line.Columns==1 || (pending.Count>0&&!SameBand(pending[pending.Count-1].Line,line))))){
                while(pending.Count>0)Commit();
            }
            var spot=new Spot(line,offset);
            spot.ColumnBefore=force==1 && pending.Count>0 && line.Columns>1;
            if(pending.Count>0 && lastFooter!=null && lastFooter.Count>0){
                int n=pending.Count;
                float room=Area-Body(n,null,false);
                if(Prefix(lastFooter,room)<lastFooter.Count && ColumnPlan.Allowed(pending[n-1].Line,line))Commit();
            }
            pending.Add(spot);
            while(pending.Count>0 && !TryPage(pending.Count,false,false,false))Commit();
        }
    }
    void Finish(){
        while(pending.Count>0||carry.Count>0)Commit();
        band.Clear();
    }
    static IEnumerable<char> InputText(Snapshot doc,bool notes){
        foreach(Para p in doc.Items)foreach(Run r in p.Runs){
            if(!notes && r.Note==null){
                foreach(char c in r.Text)if(!Char.IsWhiteSpace(c)&&c!=14)yield return c;
            }
            if(notes && r.Note!=null)foreach(Para np in r.Note)foreach(Run nr in np.Runs)
                foreach(char c in nr.Text)if(!Char.IsWhiteSpace(c)&&c!=14)yield return c;
        }
    }
    void CheckRows(List<Spot> rows,float limit,IEnumerator<char> expected,ref int marker,bool notes){
        var edges=new Dictionary<int,float>();
        foreach(Spot spot in rows){
            Line line=spot.Line;
            float y=spot.Y+line.Before,bottom=spot.Y+line.Height-line.After-spot.Trim;
            float prev;
            if(edges.TryGetValue(spot.Right,out prev)&&y+0.1f<prev)
                throw new InvalidDataException("חפיפה בין שורות בעמוד");
            edges[spot.Right]=bottom;
            if(bottom>limit+.1f)throw new InvalidDataException("חריגה מגבולות העמוד");
            if(line.Width+line.Right+line.Left+line.Pad>spot.Width+1)Warn("שורה חורגת מרוחב הטור");
            foreach(Piece t in line.Parts){
                if(t.Marker || t.SourceNote!=null){
                    if(t.Label>0){
                        if(t.Label<=marker)throw new InvalidDataException("מספור הערות כפול או לא רציף");
                        if(t.Label>marker+1)Warn("חסר תוכן של הערה");
                        marker=t.Label;
                        if(!notes)noteAnchors[marker]=spot.Source-line.Offset+t.Offset;
                    }
                    continue;
                }
                foreach(char c in t.Text){
                    if(Char.IsWhiteSpace(c))continue;
                    if(!expected.MoveNext()||c!=expected.Current)
                        throw new InvalidDataException(notes?"נמצאה אי התאמה ברצף ההערות":"נמצאה אי התאמה ברצף הטקסט");
                }
            }
        }
    }
    void CheckCoverage(Snapshot doc,CancellationToken token){
        int anchor=0,label=0,previous=-1;
        using(var body=InputText(doc,false).GetEnumerator())
        using(var notes=InputText(doc,true).GetEnumerator()){
            foreach(Page page in Pages){
                token.ThrowIfCancellationRequested();
                NoteBands+=page.NoteBands;NoteAdjusted+=page.NoteAdjusted;NoteGaps+=page.NoteGaps;
                foreach(Spot spot in page.Items){
                    if(spot.Source<previous)throw new InvalidDataException("סדר שורות הגוף אינו עקבי");
                    previous=spot.Source;
                }
                CheckRows(page.Items,page.NoteTop,body,ref anchor,false);
                noteBeforePage.Add(label);
                CheckRows(page.Footer,page.NoteHeight,notes,ref label,true);
                if(label!=anchor)Warn("יש ציון שהערתו אינה מתחילה באותו עמוד");
            }
            if(body.MoveNext()||notes.MoveNext()||anchor!=Notes)
                throw new InvalidDataException("בדיקת הרצף זיהתה תוכן חסר בעימוד");
        }
    }
}
}
