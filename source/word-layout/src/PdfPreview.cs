using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace Roshem.Word {
// The finished pages before they are written to PDF: the same book and the same drawing.
internal sealed class PdfPreview : Form {
    readonly Book book;
    readonly bool center;
    readonly PreviewCanvas canvas=new PreviewCanvas{Dock=DockStyle.Fill,WheelPages=true};
    readonly RadioButton all,one,range;
    readonly NumericUpDown lo,hi,number;
    readonly CheckBox open=new CheckBox{Text="פתיחת ה־PDF בסיום",AutoSize=true,Margin=new Padding(3,14,3,3)};
    readonly Label total=new Label{AutoSize=true,Margin=new Padding(3,8,3,3)},state=new Label{AutoSize=true,Margin=new Padding(14,8,3,3),ForeColor=Color.FromArgb(155,67,12)};
    readonly Button prev=new Button{Text="›",AutoSize=true,RightToLeft=RightToLeft.No,AccessibleName="העמוד הקודם"},next=new Button{Text="‹",AutoSize=true,RightToLeft=RightToLeft.No,AccessibleName="העמוד הבא"};
    readonly ComboBox zoom=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,AccessibleName="גודל התצוגה"};
    int page=-1;
    internal string FileName="",Target="";
    internal bool OpenAfter{get{return open.Checked;}}
    internal int First{get{return one.Checked?page:range.Checked?(int)lo.Value-1:0;}}
    internal int Last{get{return one.Checked?page:range.Checked?(int)hi.Value-1:book.Count-1;}}

    internal PdfPreview(Book source,bool centered,int start,string warning,bool openAfter,Font font){
        book=source;center=centered;Font=font;
        Text="תצוגה מקדימה לפני ייצוא ל־PDF";RightToLeft=RightToLeft.Yes;RightToLeftLayout=true;
        StartPosition=FormStartPosition.CenterScreen;ShowInTaskbar=false;MinimizeBox=false;KeyPreview=true;BackColor=Color.White;
        var screen=Screen.PrimaryScreen.WorkingArea;
        ClientSize=new Size(Math.Min(screen.Width-60,Math.Max(900,font.Height*62)),Math.Min(screen.Height-70,Math.Max(700,font.Height*56)));
        MinimumSize=new Size(Math.Min(Width,620),Math.Min(Height,460));

        all=new RadioButton{AutoSize=true,Text="כל העמודים ("+book.Count+")",Checked=true};
        one=new RadioButton{AutoSize=true,Text="העמוד המוצג"};
        range=new RadioButton{AutoSize=true,Text="טווח עמודים"};
        lo=Number(1);hi=Number(book.Count);number=Number(1);
        var pair=new FlowLayoutPanel{AutoSize=true,WrapContents=false,Enabled=false};
        pair.Controls.AddRange(new Control[]{Caption("מעמוד"),lo,Caption("עד"),hi});
        range.CheckedChanged+=delegate{pair.Enabled=range.Checked;Mark();};
        one.CheckedChanged+=delegate{Mark();};
        lo.ValueChanged+=delegate{Mark();};hi.ValueChanged+=delegate{Mark();};
        open.Checked=openAfter;

        int side=Math.Max(230,font.Height*15);
        var options=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,AutoScroll=true};
        using(var bold=new Font(font,FontStyle.Bold))
            options.Controls.Add(new Label{Text="עמודים לייצוא",AutoSize=true,Font=(Font)bold.Clone(),Margin=new Padding(3,3,3,8)});
        options.Controls.AddRange(new Control[]{all,one,range,pair,open});
        options.Controls.Add(new Label{AutoSize=true,MaximumSize=new Size(side-30,0),ForeColor=Color.DimGray,Margin=new Padding(3,14,3,3),
            Text=book.Options.PageWidth+" × "+book.Options.PageHeight+" מ״מ. הקובץ נשמר כתמונות באיכות 300 DPI, ולכן אי אפשר לחפש בו טקסט."});
        if(!String.IsNullOrEmpty(warning))
            options.Controls.Add(new Label{AutoSize=true,MaximumSize=new Size(side-30,0),ForeColor=Color.FromArgb(155,67,12),
                Margin=new Padding(3,14,3,3),Text="שימו לב\n"+warning});
        var save=new Button{Text="שמירת PDF…",AutoSize=true,Padding=new Padding(8,3,8,3),BackColor=Color.FromArgb(16,84,150),ForeColor=Color.White,FlatStyle=FlatStyle.Flat};
        var cancel=new Button{Text="ביטול",AutoSize=true,Padding=new Padding(8,3,8,3),DialogResult=DialogResult.Cancel};
        save.Click+=delegate{Choose();};
        var actions=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true};
        actions.Controls.AddRange(new Control[]{save,cancel});
        var panel=new Panel{Dock=DockStyle.Left,Width=side,Padding=new Padding(12)};
        panel.Controls.Add(options);panel.Controls.Add(actions);

        zoom.Items.AddRange(new object[]{"עמוד מלא","לרוחב","125%","150%","175%","200%","250%"});zoom.SelectedIndex=0;
        zoom.SelectedIndexChanged+=delegate{canvas.Fit(zoom.SelectedIndex,false);};
        prev.Click+=delegate{Show(page-1,false);};next.Click+=delegate{Show(page+1,false);};
        number.ValueChanged+=delegate{Show((int)number.Value-1,false);};
        total.Text="מתוך "+book.Count;
        var bar=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,WrapContents=false,Padding=new Padding(6,4,6,4)};
        bar.Controls.AddRange(new Control[]{prev,number,total,next,zoom,state});
        Controls.Add(canvas);Controls.Add(bar);Controls.Add(panel);
        AcceptButton=save;CancelButton=cancel;

        canvas.PageW=book.W;canvas.PageH=book.H;canvas.Fit(0,true);
        canvas.Turn=delegate(int step){Show(page+step,false);};
        canvas.WheelTurn=delegate(int step){Show(page+step,step<0);};
        canvas.JumpEnd=delegate(bool end){Show(end?book.Count-1:0,false);};
        canvas.ZoomStep=delegate(int step){zoom.SelectedIndex=Math.Max(0,Math.Min(zoom.Items.Count-1,zoom.SelectedIndex+step));};
        canvas.ToggleZoom=delegate{zoom.SelectedIndex=zoom.SelectedIndex==0?1:0;};
        Show(start,false);
    }
    NumericUpDown Number(int value){
        return new NumericUpDown{Minimum=1,Maximum=book.Count,Value=value,Width=Math.Max(58,Font.Height*4),
            RightToLeft=RightToLeft.No,TextAlign=HorizontalAlignment.Center};
    }
    static Label Caption(string text){return new Label{Text=text,AutoSize=true,Margin=new Padding(3,6,3,3)};}
    void Show(int wanted,bool fromBelow){
        wanted=Math.Max(0,Math.Min(book.Count-1,wanted));
        if(wanted==page)return;
        // Twice the logical size stays sharp in every zoom step.
        canvas.Replace(book.Render(wanted,center,-1,CancellationToken.None,book.W*2,book.H*2));
        page=wanted;canvas.Fit(zoom.SelectedIndex,true);
        if(fromBelow)canvas.EndOfPage();
        number.Value=page+1;prev.Enabled=page>0;next.Enabled=page+1<book.Count;
        Mark();
    }
    void Mark(){
        if(page<0)return;
        state.Text=range.Checked&&(page<First||page>Last)?"עמוד זה לא ייכלל בקובץ":"";
    }
    void Tell(string text){
        MessageBox.Show(this,text,Text,MessageBoxButtons.OK,MessageBoxIcon.Information,MessageBoxDefaultButton.Button1,
            MessageBoxOptions.RightAlign|MessageBoxOptions.RtlReading);
    }
    // A PDF that is still open in a reader cannot be replaced. Better to know before the work.
    internal static bool Writable(string path){
        if(!File.Exists(path))return true;
        try{using(new FileStream(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None))return true;}
        catch(IOException){return false;}
        catch(UnauthorizedAccessException){return false;}
    }
    void Choose(){
        if(range.Checked&&lo.Value>hi.Value){Tell("עמוד ההתחלה צריך להיות קטן מעמוד הסיום או שווה לו.");lo.Focus();return;}
        using(var dialog=new SaveFileDialog{Title="שמירת עימוד רושם",Filter="PDF (*.pdf)|*.pdf",DefaultExt="pdf",
                AddExtension=true,OverwritePrompt=true,RestoreDirectory=true,FileName=FileName}){
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
            if(!Writable(dialog.FileName)){Tell("הקובץ פתוח בתוכנה אחרת או מוגן מכתיבה. סגרו אותו, או בחרו שם אחר.");return;}
            Target=dialog.FileName;
        }
        DialogResult=DialogResult.OK;
    }
}
}
