using System;
using System.Threading;
using System.Drawing;
using System.Text;
using System.IO;
using System.IO.Compression;
namespace Roshem.Word {
public static class Checks {
    const string Ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    internal static void Require(bool ok,string name){if(!ok)throw new InvalidOperationException("בדיקת ההתקנה נכשלה בשלב "+name);}
    static Book Make(Snapshot doc,int level,Book old=null){
        return Book.Build(doc,2,false,false,level,true,old,CancellationToken.None,0,-1,null);
    }
    static void Part(ZipArchive zip,string name,string xml){
        using(var writer=new StreamWriter(zip.CreateEntry("word/"+name+".xml").Open(),Encoding.UTF8))
            writer.Write(xml);
    }
    public static string Run(){
        string styles="<w:styles xmlns:w='"+Ns+"'><w:style w:styleId='Base'><w:rPr><w:rFonts w:cs='Arial'/><w:szCs w:val='34'/></w:rPr></w:style><w:style w:styleId='Second'><w:basedOn w:val='Base'/><w:pPr><w:outlineLvl w:val='1'/></w:pPr><w:rPr><w:bCs/></w:rPr></w:style></w:styles>";
        string notes="<w:footnotes xmlns:w='"+Ns+"'><w:footnote w:id='5'><w:p><w:r><w:footnoteRef/><w:t>הערת בדיקה</w:t></w:r></w:p></w:footnote></w:footnotes>";
        string body="<w:document xmlns:w='"+Ns+"'><w:body><w:p><w:pPr><w:pStyle w:val='Second'/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>כותרת</w:t></w:r></w:p><w:p><w:r><w:rPr><w:rtl/></w:rPr><w:t>מילה</w:t></w:r><w:r><w:rPr><w:iCs/><w:color w:val='224466'/><w:rtl/></w:rPr><w:t> שנייה</w:t></w:r><w:r><w:footnoteReference w:id='5'/></w:r></w:p></w:body></w:document>";
        const string expected="כותרת\rמילה שנייה\u0002\r";
        string file=Path.GetTempFileName();Snapshot doc,unknown;
        try{
            using(var output=File.Create(file))
            using(var zip=new ZipArchive(output,ZipArchiveMode.Create)){
                Part(zip,"styles",styles);Part(zip,"footnotes",notes);Part(zip,"document",body);
            }
            doc=new WordMarkup().FromFile(file,expected.Length,CancellationToken.None);
            unknown=new WordMarkup().FromFile(file,-1,CancellationToken.None);
        }finally{File.Delete(file);}
        Require(doc.Text==expected && doc.Exact,"known Word story length");
        Require(unknown.Text==expected && !unknown.Exact && !unknown.Equivalent(doc),"unknown Word story length");
        Require(unknown.Items.Length==doc.Items.Length && unknown.Items[1].Key==doc.Items[1].Key,"fallback content");
        Face f=doc.Items[0].Runs[0].Face;
        Require(f.Name=="Arial"&&f.Pt==17&&(f.Flags&FontStyle.Bold)!=0,"inherited Hebrew font");
        var direct=doc.Items[1].Runs[1].Face;
        Require(direct.Color==0x224466 && (direct.Flags&FontStyle.Italic)!=0,"direct formatting");
        Book a=Make(doc,3);
        Require(a.Notes==1&&a.Pages[0].Notes.Count>0&&doc.Missing==0,"notes");
        Require(a.Pages[0].Items[0].Width==a.Full && a.Pages[0].Items[1].Width==a.Width,"threshold 3");
        Require(Make(doc,2).Pages[0].Items[0].Width==a.Width,"threshold 2");
        Require(Make(doc,3,a).Measured==0,"cache");
        using(var image=a.Render(0,false,0,CancellationToken.None))Require(image.Width==a.W,"render");
        string xml="<package>"+styles+notes+body+"</package>";
        Snapshot live=new WordMarkup().Read(xml,doc.Text,true,CancellationToken.None);
        Require(live.Text==expected && live.Exact,"Flat OPC text and offsets");
        Require(live.Equivalent(doc),"Flat OPC and saved DOCX with equal story lengths");
        Snapshot edited=new WordMarkup().Read(xml.Replace("224466","445566"),doc.Text,true,CancellationToken.None);
        Require(Make(edited,3,a).Measured==1,"format change");
        string large=xml.Replace("הערת בדיקה",new StringBuilder().Insert(0,"הערה ארוכה לדוגמה ",700).ToString());
        Book more=Make(new WordMarkup().Read(large,null,true,CancellationToken.None),3);
        Require(more.Count>1&&more.Pages[more.Count-1].Notes.Count>0,"continuation");
        using(var cancel=new CancellationTokenSource()){
            cancel.Cancel();
            try{Book.Build(doc,2,false,false,3,true,null,cancel.Token,0,0,null);throw new Exception("cancel");}
            catch(OperationCanceledException){}
        }
        FontChecks.Run();GuideChecks.Run();CheckSavedAndIndent();CheckReflow();CheckNavigation();CheckListIndent();
        CheckStyleRules(doc);CheckNoteDesign(doc);CheckFooterSpacing();
        CheckFlow();
        CheckBalanceAndBars();
        CheckProfile();
        CheckOutput(a);CheckEdition(doc,a);HeadChecks.Run();TitleChecks.Run(doc,a);DesignChecks.Run(doc,a);WordChecks.Run();GridChecks.Run();EngineChecks.Run();
        return "PASS: numbered list pads, style and document overrides, tab width, native indent, notes run-in and override, paragraph hints, manual breaks, saved refresh, second line indent, per-style body and footnote rules, compact pane, column growth and shrink, PDF, print geometry, XML profile, known/unknown lengths, saved OPC, flat XML, RTL styles, inline formatting, thresholds, footnote and continuation, cache, render, cancel, page filling and older profiles, Roshem launch arguments, running headers, heading ornaments, PDF preview, numbering in letters, paragraph gap, design window, quick menus, reading as Word, word order, places.";
    }

    static void CheckEdition(Snapshot doc,Book book){
        var token=CancellationToken.None;
        var p=new Para{Default=new Face(),Right=60,First=-24,ListLabel="10. ",ListTab=true};
        p.Runs.Add(new Run("אב גד",p.Default));p.Seal();
        var snap=new Snapshot(p.Text+"\r",new[]{p},true);
        var v=Book.Build(snap,2,true,true,3,true,null,token,0,-1,null,null,true);
        var line=v.Blocks[0].Lines[0];
        Require(line.Right==0&&line.Pad==0&&p.Right==60&&p.First==-24,"number flush without mutating input");
        Require((line.Parts[0].Face.Flags&FontStyle.Bold)!=0&&(line.Parts[1].Face.Flags&FontStyle.Bold)!=0&&p.Default.Flags==0,"bold number and word");
        var h=book.Blocks[0].Lines[0];
        Require(h.Para.Align=="center"&&h.CenterRule==1&&!h.UseIndent&&h.LeadMode==0,"heading defaults");
        var first=book.Pages[0];
        Require(first.NoteTop==book.H-book.Vertical-first.NoteHeight,"notes at the foot");
        var near=PageOptions.Defaults();near.NotesAtFoot=false;
        var attached=Book.Build(doc,2,false,false,3,true,book,token,0,-1,null,null,false,false,near);
        Require(attached.Pages[0].NoteTop<first.NoteTop && attached.Pages[0].NoteTop>=book.Vertical,"attached notes");
        Require(!LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=near}.Encode()).Options.NotesAtFoot,"note place XML");
        var opt=near.Copy();opt.FillPage=false;
        var classic=Book.Build(doc,2,false,false,3,true,book,token,0,-1,null,null,false,false,opt);
        Require(classic.Pages[0].NoteTop==classic.H-classic.Vertical-classic.Pages[0].NoteHeight,"legacy footer position");
        Require(!LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=opt}.Encode()).Options.FillPage,"fill option XML");
        var older=new LayoutProfile{Columns=2,Threshold=3,Options=PageOptions.Defaults()}.Encode().Replace("fillPage=\"true\"","");
        Require(older.IndexOf("fillPage",StringComparison.Ordinal)<0 && !LayoutProfile.Decode(older).Options.FillPage && PageOptions.Defaults().FillPage,"fill option for older profiles");
        Require(RoshemApp.ExeIn(null)==null && RoshemApp.ExeIn(Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")))==null &&
            RoshemApp.Arguments(@"C:\a b\x.docx",true)==@"--word ""C:\a b\x.docx""" && RoshemApp.Arguments(@"C:\x.ktav",false)==@"""C:\x.ktav""","Roshem launch arguments");
        var text=new KtavExport(doc,book,token).Encode("בדיקה");
        var data=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(text);
        Require((string)data["format"]=="ktav-yad"&&data.ContainsKey("meta")&&text.Contains("\"type\":\"note\"")&&
            text.Contains("\"type\":\"heading\"")&&text.Contains("\"sys\":\"s4\""),"editable ktav export");
        var rows=new System.Collections.Generic.List<Spot>();
        for(int i=0;i<9;i++)rows.Add(new Spot(new Line{Height=20,Baseline=12,Bottom=4},0));
        var plan=ColumnPlan.Measure(rows,2,true);
        float gap=plan.Spread;plan.TuneNotes(rows);
        Require(plan.Kind==4&&plan.Spread<gap&&plan.Height==100,"bounded baseline correction");
    }

    static void CheckListIndent(){
        var token=CancellationToken.None;
        var p=new Para{Default=new Face{Name="Arial",Pt=12},Style="Numbered",Rtl=true,Align="start",
            Right=48,First=-24,ListLabel="10.\u00a0",ListTab=true};
        p.Runs.Add(new Run("ראשונה שנייה\vשורה נוספת\vשורה שלישית",p.Default));p.Seal();
        var snapshot=new Snapshot(p.Text+"\r",new[]{p},true);
        var opts=PageOptions.Defaults();opts.FlushLists=false;
        var a=Book.Build(snapshot,1,true,false,3,true,null,token,0,-1,null,null,true,false,opts);
        var rows=a.Blocks[0].Lines;
        Require(rows.Count==3&&rows[0].Pad==-24&&rows[2].Pad==rows[0].Pad,"list origin");
        Require(Math.Abs(rows[1].Pad-(rows[0].Pad+rows[0].Parts[0].Width))<.05f,"list text start");
        float gap;
        float pen=Metrics.PenStart(rows[2],true,a.Full,a.Full,out gap);
        Require(Math.Abs(pen-(a.Full-24))<.05f,"third line before centering");
        var more=opts.Copy();more.ListIndent=2;
        var b=Book.Build(snapshot,1,true,false,3,true,a,token,0,-1,null,null,true,false,more);
        Require(b.Measured>0&&b.Blocks[0].Lines[1].Pad>rows[1].Pad&&b.Blocks[0].Lines[2].Pad==-24,"list plus one word");
        var profile=new LayoutProfile{Columns=1,Threshold=3,Indent=true,Options=more};
        profile.Styles.Add(new StyleRule{Id="Numbered",ListIndent=1});
        var restored=LayoutProfile.Decode(profile.Encode());
        Require(restored.Options.ListIndent==2&&restored.Styles.Get("Numbered",false).ListIndent==1,"list XML");
        var c=Book.Build(snapshot,1,true,false,3,true,b,token,0,-1,null,restored.Styles,true,false,more);
        Require(Math.Abs(c.Blocks[0].Lines[1].Pad-rows[1].Pad)<.05f,"list style override");
        var d=Book.Build(snapshot,1,false,false,3,true,c,token,0,-1,null,null,true,false,more);
        Require(d.Blocks[0].Lines[1].Pad==0&&d.Blocks[0].Lines[2].Pad==0,"native list indent");
    }

    static void CheckNavigation(){
        Require(PreviewCanvas.WheelAction(-1,19,20,false)==0&&PreviewCanvas.WheelAction(-1,20,20,false)==1
            &&PreviewCanvas.WheelAction(1,0,0,false)==-1&&PreviewCanvas.WheelAction(1,0,30,true)==0,"wheel edges");
        float x,y;
        Require(PreviewCanvas.MapPoint(new Rectangle(5,-100,400,500),new Point(205,25),800,1000,out x,out y)
            &&x==400&&y==250,"paper mapping");
        Require(Pane.MatchesSource("אבגד",4,1,3,"בג")&&!Pane.MatchesSource("אבגד",4,1,3,"בז"),"match document");
        var line=new Line{Para=new Para{Rtl=true,Align="right"},Width=40};
        line.Parts.Add(new Piece{Text="אב",Width=15});
        line.Parts.Add(new Piece{Text=" ",Space=true,Width=5});
        line.Parts.Add(new Piece{Text="גד",Width=20});
        Require(Metrics.PieceAt(line,false,100,80,92)==0&&Metrics.PieceAt(line,false,100,80,81)==-1
            &&Metrics.PieceAt(line,false,100,80,61)==2,"RTL hit");
        Require(Numerals.Print(15,"hebrew1")=="טו"&&Numerals.Print(16,"hebrew2")=="טז"
            &&PageStories.Expand("\ue141PAGE|ROMAN\ue141 / \ue141NUMPAGES|\ue141",14,26,"decimal")=="XIV / 26","page numbers");
        string xml="<package xmlns:w='"+Ns+"' xmlns:pkg='http://schemas.microsoft.com/office/2006/xmlPackage' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'>"
            +"<w:numbering><w:abstractNum w:abstractNumId='3'><w:lvl w:ilvl='0'><w:start w:val='1'/><w:numFmt w:val='decimal'/><w:lvlText w:val='%1.'/></w:lvl></w:abstractNum>"
            +"<w:num w:numId='4'><w:abstractNumId w:val='3'/><w:lvlOverride w:ilvl='0'><w:startOverride w:val='8'/></w:lvlOverride></w:num></w:numbering>"
            +"<part pkg:name='/word/_rels/document.xml.rels'><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='f1' Target='footer1.xml'/></Relationships></part>"
            +"<part pkg:name='/word/footer1.xml'><w:ftr><w:p><w:fldSimple w:instr=' PAGE '><w:r><w:t>99</w:t></w:r></w:fldSimple></w:p></w:ftr></part>"
            +"<w:document><w:body>";
        string paragraph="<w:p><w:pPr><w:numPr><w:numId w:val='4'/></w:numPr></w:pPr><w:r><w:t>אב</w:t></w:r></w:p>";
        xml+=paragraph+paragraph+"<w:sectPr><w:footerReference w:type='default' r:id='f1'/></w:sectPr></w:body></w:document></package>";
        var snapshot=new WordMarkup().Read(xml,"אב\rאב\r",true,CancellationToken.None);
        Require(snapshot.Exact&&snapshot.Items[0].ListLabel.Trim()=="8."&&snapshot.Items[1].ListLabel.Trim()=="9.","list start");
        Require(snapshot.Stories.Active&&PageStories.Expand(snapshot.Stories.Sections[0].Parts["fdefault"][0].Text,4,9,"decimal")=="4","footer field");
        var book=Make(snapshot,3);
        Require(book.Count==1&&book.Pages[0].Items.Count==2,"numbered layout");
    }
    static void CheckFlow(){
        string w=" xmlns:w='"+Ns+"'";
        string doc="<w:document"+w+"><w:body><w:p><w:r><w:t>תוכן</w:t><w:footnoteReference w:id='1'/><w:t> ושוב</w:t><w:footnoteReference w:id='2'/></w:r></w:p></w:body></w:document>";
        string foot="<w:footnotes"+w+"><w:footnote w:id='1'><w:p><w:r><w:t> קצר</w:t></w:r></w:p></w:footnote><w:footnote w:id='2'><w:p><w:r><w:t> המשך</w:t></w:r></w:p></w:footnote></w:footnotes>";
        var token=CancellationToken.None;
        Snapshot snap=new WordMarkup().Read("<pkg>"+doc+foot+"</pkg>",null,false,token);
        var separate=Book.Build(snap,1,false,false,2,true,null,token,0,-1,null);
        var together=Book.Build(snap,1,false,false,2,true,separate,token,0,-1,null,null,false,true);
        Require(separate.Pages[0].Footer.Count==2 && together.Pages[0].Footer.Count==1 && together.Notes==2,"run-in notes");
        var prof=new LayoutProfile{Columns=1,Threshold=2,Continuous=true};
        prof.Styles.Add(new StyleRule{Id="Normal",Note=true,RunIn=2});
        var restored=LayoutProfile.Decode(prof.Encode());
        Require(restored.Continuous && restored.Styles.Get("Normal",true).RunIn==2,"footnote override XML");
        var overrideBook=Book.Build(snap,1,false,false,2,true,together,token,0,-1,null,restored.Styles,false,true);
        Require(overrideBook.Pages[0].Footer.Count==2,"separate style");
        string cuts="<w:document"+w+"><w:body><w:p><w:r><w:t>א</w:t><w:br w:type='column'/><w:t>ב</w:t><w:br w:type='page'/><w:t>ג</w:t></w:r></w:p></w:body></w:document>";
        var broken=Make(new WordMarkup().Read(cuts,null,false,token),2);
        Require(broken.Count==2&&broken.Pages[0].Items.Count==2&&broken.Pages[0].Items[0].Right!=broken.Pages[0].Items[1].Right,"forced cuts");
        string data="<hints xmlns='urn:ktavya:hints'>{\"1\":{\"a\":{\"indent2\":true,\"lastCenter\":true},\"hang\":480,\"at\":480}}</hints>";
        string bookmark="<w:document"+w+"><w:body><w:p><w:pPr><w:bidi/><w:ind w:start='480' w:hanging='480'/></w:pPr><w:bookmarkStart w:id='9' w:name='_kth1'/><w:r><w:t>טקסט לדוגמה</w:t></w:r><w:bookmarkEnd w:id='9'/></w:p></w:body></w:document>";
        var original=new WordMarkup().Read("<pkg>"+data+bookmark+"</pkg>",null,false,token).Items[0];
        var changed=new WordMarkup().Read("<pkg>"+data+bookmark.Replace("start='480'","start='720'")+"</pkg>",null,false,token).Items[0];
        Require(original.HintIndent==1&&original.HintCenter==1&&original.First==0&&original.Right==0,"Roshem paragraph hints");
        Require(changed.HintIndent==2&&changed.Right==48&&changed.First==-32,"Word edit priority");
    }

    static void CheckSavedAndIndent(){
        var gate=new SaveGate();
        Require(gate.Ready(0,10,400,0,false,false,true),"first read");
        Require(!gate.Ready(400,10,400,0,true,false,false),"no save");
        Require(!gate.Ready(800,10,400,1,true,true,false),"background save");
        Require(gate.Ready(1200,10,400,1,true,false,false),"resumed typing");
        for(int i=1;i<=6;i++){
            gate.Failed(i*20000);
            Require(gate.Ready(i*20000+11000,10,400,1,true,false,false),"retry after locked file");
        }
        var line=new Line{Para=new Para{Align="both"},Width=80,Pad=4};
        line.Parts.Add(new Piece{Text="מילה",Width=20});
        line.Parts.Add(new Piece{Text=" ",Width=5,Space=true});
        line.Parts.Add(new Piece{Text="שנייה",Width=55});
        Require(Metrics.SecondWord(line,100)==45,"justified second word");
        line.Para.Align="right";
        Require(Metrics.SecondWord(line,100)==29,"flush second word");
        using(var metrics=new Metrics()){
            var para=new Para{Default=new Face()};
            para.Runs.Add(new Run("א ב\vג ד",para.Default));
            var plain=metrics.Wrap(para,500,false,true,false,0,null,CancellationToken.None);
            var centered=metrics.Wrap(para,500,false,true,false,0,null,CancellationToken.None,0,true);
            Require(plain.Count==2 && plain[1].Pad>0 && centered.Count==2 && centered[1].Pad==0,"center priority");
        }
    }

    static void CheckReflow(){
        var page=new PageOptions{PageWidth=148,PageHeight=210,Side=14,Top=16,Gap=5,Lead=3,Ladder=true};
        var profile=new LayoutProfile{Options=page,Columns=2,Threshold=3,Align=true};
        Require(LayoutProfile.Decode(profile.Encode()).Options.Same(page),"page geometry XML");
        Require(Metrics.LeadEnd("אחת שתיים שלוש",2)==9 && Metrics.LeadEnd("מלה: סוף",4)==4,"lead boundaries");
        var text=new StringBuilder();var items=new Para[8];
        for(int i=0;i<8;i++){
            var p=new Para{Default=new Face(),PageBefore=i!=0};
            p.Runs.Add(new Run("שורה "+i,p.Default));p.Seal();items[i]=p;text.Append(p.Text).Append('\r');
        }
        var snap=new Snapshot(text.ToString(),items,true);
        Book first=Book.Build(snap,2,false,false,3,true,null,CancellationToken.None,0,-1,null,null,false,false,page);
        Require(first.W==559&&first.H==794&&first.Count==8,"A5 geometry and explicit breaks");
        var changed=(Para[])items.Clone();
        var last=new Para{Default=new Face(),PageBefore=true};
        last.Runs.Add(new Run("שורה שונה",last.Default));last.Seal();changed[7]=last;
        var modified=new Snapshot(text.ToString().Replace("שורה 7","שורה שונה"),changed,true);
        Book next=Book.Build(modified,2,false,false,3,true,first,CancellationToken.None,0,-1,null,null,false,false,page);
        Require(next.Reused==6&&next.Count==8&&next.Measured==1&&next.Pages[0]==first.Pages[0],"checkpoint resume");
        Require(Make(modified,3,next).Reused==0,"invalidate after page change");
    }
    static void CheckFooterSpacing(){
        var rows=new System.Collections.Generic.List<Spot>();
        for(int i=0;i<6;i++)rows.Add(new Spot(new Line{Height=i==2?22:20},0));
        var plan=ColumnPlan.Measure(rows,2,true);
        plan.FinishNotes(rows);
        Require(plan.Kind==3&&plan.Height==62&&plan.Y[4]==21&&plan.Spread<.01f,"footnote line spacing");
        rows[2].Line.Height=28;
        var tooLarge=ColumnPlan.Measure(rows,2,true);
        tooLarge.FinishNotes(rows);
        Require(tooLarge.Kind==0&&tooLarge.Y[4]==20&&tooLarge.Spread==8,"footnote spacing cap");
    }
    static void CheckNoteDesign(Snapshot doc){
        var token=CancellationToken.None;
        var old=LayoutProfile.Decode("<layout xmlns='"+LayoutProfile.NamespaceUri+"' version='1' columns='2' fromLevel='2' align='true' secondIndent='true' centerLast='true' boldLead='false'/>");
        Require(old.Options.NoteCols==2 && old.Options.NoteCenter==0 && old.Options.NoteIndent==2 && old.Continuous && old.Options.Separator==3,"old note defaults");
        var options=PageOptions.Defaults();
        Require(options.NoteIndent==2&&options.NotesAtFoot&&old.Options.NotesAtFoot,"note defaults");
        options.NoteIndent=0;
        var view=Book.Build(doc,2,true,false,3,true,null,token,0,-1,null,null,true,false,options);
        var note=view.Pages[0].Footer[0];
        Require(note.Width==view.Width && note.Line.Balance && note.Line.CenterRule==1,"two-column notes");
        var p=new Para{Default=new Face(),Level=3};
        p.Runs.Add(new Run("א ב\vג ד\vה ו",p.Default));p.Seal();
        using(var m=new Metrics()){
            m.Owner=view;
            var lines=m.Styled(p,true,0,"1.",token);
            Require(lines.Count==3 && lines[1].Pad>0 && lines[2].Pad==0 && lines[2].CenterRule==1,"note hanging indent");
            Require(m.Styled(p,false,0,null,token)[0].Columns==2,"third heading columns");
        }
        using(var bmp=new Bitmap(340,36))
        using(var g=Graphics.FromImage(bmp)){
            for(int i=0;i<SeparatorArt.Names.Length;i++){
                var profile=new LayoutProfile{Columns=2,Threshold=3,Options=options.Copy()};
                profile.Options.Separator=i;
                Require(LayoutProfile.Decode(profile.Encode()).Options.Same(profile.Options),"separator XML");
                SeparatorArt.Draw(g,i,10,330,18,Color.Black);
            }
        }
    }
    static void CheckStyleRules(Snapshot doc){
        var profile=new LayoutProfile{Columns=2,Threshold=3,Align=true};
        profile.Styles.Add(new StyleRule{Id="Normal",Note=false,Columns=1,Center=1,Bold=1});
        profile.Styles.Add(new StyleRule{Id="Normal",Note=true,Columns=2,Indent=1});
        profile.Styles.Add(new StyleRule{Id="Second",Note=false,Columns=3});
        string xml=profile.Encode();
        var restored=LayoutProfile.Decode(xml);
        Require(restored.Encode()==xml && restored.Styles.Entries.Count==3,"style XML");
        var book=Book.Build(doc,2,false,false,3,true,null,CancellationToken.None,0,-1,null,restored.Styles);
        Require(book.Pages[0].Items[0].Width==book.WidthFor(3),"heading override");
        Require(book.Blocks[1].Lines[0].Columns==1 && book.Blocks[1].Lines[0].CenterRule==1,"body override");
        Require(book.Pages[0].Footer.Count>0 && book.Pages[0].Footer[0].Width==book.WidthFor(2),"footnote override");
        var reset=Book.Build(doc,2,false,false,3,true,book,CancellationToken.None,0,-1,null);
        Require(reset.Pages[0].Items[0].Width==reset.Full && reset.Pages[0].Footer[0].Width==reset.Width,"style reset");
    }

    static void CheckBalanceAndBars(){
        var sample=new System.Collections.Generic.List<Spot>();
        foreach(float h in new float[]{26.43f,23.5f,24.13f})sample.Add(new Spot(new Line{Height=h},0));
        var actual=ColumnPlan.Measure(sample,2,true);
        Require(actual.Ends[0]==1 && actual.Ends[1]==3 && actual.Y[2]==23.5f,"fractional column boundaries");
        var rows=new System.Collections.Generic.List<Spot>();
        for(int i=0;i<5;i++)rows.Add(new Spot(new Line{Height=20,Starts=i==0||i>=3},0));
        ColumnPlan grow=ColumnPlan.Measure(rows,2,true);
        Require(grow.Kind==1 && grow.Spread<0.01f && grow.Y[4]==40,"paragraph growth");
        Require(ColumnPlan.Measure(rows,2,false).Spread==20,"disabled alignment");
        rows.RemoveAt(4);
        rows[1].Line.Starts=true;rows[1].Line.Before=10;rows[1].Line.Height=30;
        rows[2].Line.Starts=true;rows[3].Line.Starts=false;
        ColumnPlan shrink=ColumnPlan.Measure(rows,2,true);
        Require(shrink.Kind==2 && shrink.Spread<0.01f && shrink.Y[1]==10,"paragraph shrink");
        for(int w=160;w<=1000;w+=7)for(int u=12;u<=36;u+=3){
            int total=8;
            foreach(int width in Pane.Slots(w,u)){Require(width>=0,"command width");total+=width;}
            Require(total==w,"command bar");
        }
    }

    static void CheckProfile(){
        for(int c=1;c<=3;c++)for(int t=1;t<=4;t++)for(int mask=0;mask<16;mask++){
            var p=new LayoutProfile{Columns=c,Threshold=t,Align=(mask&1)!=0,Center=(mask&2)!=0,Bold=(mask&4)!=0,Indent=(mask&8)!=0};
            var restored=LayoutProfile.Decode(p.Encode());
            Require(restored.Encode()==p.Encode(),"XML profile round trip");
        }
        var bad=new LayoutProfile{Columns=4,Threshold=2};
        try{LayoutProfile.Decode(bad.Encode());throw new Exception("invalid XML column count accepted");}
        catch(InvalidDataException){}
    }
    static void CheckOutput(Book a){
        RectangleF fit=OutputJob.Target(827,1169,new RectangleF(12,12,803,1145));
        Require(fit.Width>825 && fit.Height>1168,"A4 print geometry");
        using(var test=new MemoryStream()){
            var job=new OutputJob(a,false,0,0);
            job.Write(test,CancellationToken.None,null);
            string pdf=Encoding.ASCII.GetString(test.ToArray());
            Require(pdf.StartsWith("%PDF-1.7") && pdf.EndsWith("%%EOF\n") && pdf.Contains("/Width 2480 /Height 3508"),"PDF image");
            int pos=pdf.LastIndexOf("startxref\n",StringComparison.Ordinal)+10;
            int n=Int32.Parse(pdf.Substring(pos,pdf.IndexOf('\n',pos)-pos));
            Require(pdf.Substring(n,4)=="xref","PDF xref");
        }
    }
}
}
