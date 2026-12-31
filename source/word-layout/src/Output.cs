using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Text;
using System.Threading;
using System.Globalization;
using System.Collections.Generic;
using System.Windows.Forms;

namespace Roshem.Word {
// A job holds the completed book. Neither Word nor layout is queried once it starts.
internal sealed class OutputJob {
    internal readonly Book Book;
    internal readonly bool Center;
    internal readonly int First,Last;
    internal OutputJob(Book book,bool center,int first,int last){
        if(book==null||first<0||last>=book.Count||last<first)throw new ArgumentOutOfRangeException("first");
        Book=book;Center=center;First=first;Last=last;
    }
    internal Bitmap Sheet(int page,CancellationToken token){
        if(page<First||page>Last)throw new ArgumentOutOfRangeException("page");
        return Book.Render(page,Center,-1,token,PageOptions.Pixels(Book.Options.PageWidth,300),PageOptions.Pixels(Book.Options.PageHeight,300));
    }
    internal void Export(string path,bool overwrite,CancellationToken token,Action<int> progress){
        if(!String.Equals(Path.GetExtension(path),".pdf",StringComparison.OrdinalIgnoreCase))
            throw new IOException("יש לשמור בקובץ עם סיומת PDF.");
        string temp=Path.Combine(Path.GetDirectoryName(Path.GetFullPath(path)),".roshem-"+Guid.NewGuid().ToString("N")+".tmp");
        try{
            using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                Write(stream,token,progress);stream.Flush(true);
            }
            token.ThrowIfCancellationRequested();
            if(overwrite&&File.Exists(path))File.Replace(temp,path,null);
            else File.Move(temp,path);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
    internal void Write(Stream stream,CancellationToken token,Action<int> progress){
        var pdf=new ImagePdf(stream,Last-First+1,Book.Options);
        for(int i=First;i<=Last;i++){
            token.ThrowIfCancellationRequested();
            using(Bitmap image=Sheet(i,token)){
                token.ThrowIfCancellationRequested();
                pdf.Page(image);
            }
            if(progress!=null)progress(i-First+1);
        }
        token.ThrowIfCancellationRequested();
        pdf.Finish();
    }
    // Printer coordinates are hundredths of an inch. Compensate for the physical origin.
    internal static RectangleF Target(float paperWidth,float paperHeight,RectangleF printable,PageOptions options=null){
        var opt=options??new PageOptions();
        float sheetW=opt.PageWidth*100f/25.4f,sheetH=opt.PageHeight*100f/25.4f;
        float scale=Math.Min(1f,Math.Min(paperWidth/sheetW,paperHeight/sheetH));
        float w=sheetW*scale,h=sheetH*scale;
        RectangleF r=new RectangleF((paperWidth-w)/2,(paperHeight-h)/2,w,h);
        RectangleF ink=r;ink.Inflate(-w*(opt.Side-2)/opt.PageWidth,-h*(opt.Top*.36f-2)/opt.PageHeight);
        if(printable.Width>0&&printable.Height>0&&!printable.Contains(ink)){
            scale=Math.Min(1f,Math.Min(printable.Width/sheetW,printable.Height/sheetH));
            w=sheetW*scale;h=sheetH*scale;
            r=new RectangleF(printable.Left+(printable.Width-w)/2,printable.Top+(printable.Height-h)/2,w,h);
        }
        return r;
    }
    internal void Print(PrintDocument printer){
        int page=First;
        PrintPageEventHandler draw=delegate(object sender,PrintPageEventArgs e){
            using(Bitmap bitmap=Sheet(page,CancellationToken.None)){
                Graphics g=e.Graphics;GraphicsState state=g.Save();
                try{
                    g.PageUnit=GraphicsUnit.Display;
                    var settings=e.PageSettings;
                    var dest=Target(e.PageBounds.Width,e.PageBounds.Height,settings.PrintableArea,Book.Options);
                    dest.Offset(-settings.HardMarginX,-settings.HardMarginY);
                    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    g.DrawImage(bitmap,dest,new RectangleF(0,0,bitmap.Width,bitmap.Height),GraphicsUnit.Pixel);
                }finally{g.Restore(state);}
            }
            e.HasMorePages=++page<=Last;
        };
        printer.PrintPage+=draw;
        try{printer.Print();}finally{printer.PrintPage-=draw;}
    }
}

// PDF 1.7, one lossless 24-bit RGB image per page. Preserve the PNG scanline
// filters and zlib stream using the PDF PNG predictor, without any JPEG re-encoding.
internal sealed class ImagePdf {
    readonly Stream stream;
    readonly int count;
    readonly long[] offsets;
    int added;
    readonly string Size,Paint;
    internal ImagePdf(Stream target,int pages,PageOptions opt){
        string x=(opt.PageWidth*72/25.4).ToString("0.#####",CultureInfo.InvariantCulture);
        string y=(opt.PageHeight*72/25.4).ToString("0.#####",CultureInfo.InvariantCulture);
        Size=x+" "+y;Paint="q\n"+x+" 0 0 "+y+" 0 0 cm\n/Sheet Do\nQ\n";
        if(pages<=0||!target.CanWrite||!target.CanSeek||target.Position!=0)throw new ArgumentException("PDF");
        stream=target;count=pages;offsets=new long[3+3*pages];
        Text("%PDF-1.7\n%");byte[] binary={226,227,207,211,10};stream.Write(binary,0,binary.Length);
        Obj(1);Text("<< /Type /Catalog /Pages 2 0 R /PageLayout /OneColumn /ViewerPreferences << /Direction /R2L /PrintScaling /None >> >>\nendobj\n");
        Obj(2);Text("<< /Type /Pages /Count "+N(count)+" /Kids [");
        for(int i=0;i<count;i++)Text(N(3+3*i)+" 0 R ");
        Text("] >>\nendobj\n");
    }
    static string N(int value){return value.ToString(CultureInfo.InvariantCulture);}
    void Text(string value){byte[] bytes=Encoding.ASCII.GetBytes(value);stream.Write(bytes,0,bytes.Length);}
    void Obj(int id){offsets[id]=stream.Position;Text(N(id)+" 0 obj\n");}
    static int Int32BE(byte[] p,int i){return (p[i]<<24)|(p[i+1]<<16)|(p[i+2]<<8)|p[i+3];}
    internal void Page(Bitmap image){
        if(added>=count)throw new InvalidOperationException("PDF page count");
        using(var png=new MemoryStream()){
            image.Save(png,ImageFormat.Png);
            byte[] buf=png.GetBuffer();int len=checked((int)png.Length);
            if(len<45||Int32BE(buf,12)!=0x49484452||Int32BE(buf,16)!=image.Width||Int32BE(buf,20)!=image.Height||
                buf[24]!=8||buf[25]!=2||buf[26]!=0||buf[27]!=0||buf[28]!=0)
                throw new InvalidDataException("נדרש פלט RGB של 24 סיביות");
            var chunks=new List<ArraySegment<byte>>();int total=0;
            for(int pos=8;pos<=len-12;){
                int n=Int32BE(buf,pos);
                if(n<0||n>len-pos-12)throw new InvalidDataException("PNG length");
                if(Int32BE(buf,pos+4)==0x49444154){
                    chunks.Add(new ArraySegment<byte>(buf,pos+8,n));total+=n;
                }
                pos+=n+12;
            }
            if(total==0)throw new InvalidDataException("PNG IDAT");
            int id=3+3*added++;
            Obj(id);
            Text("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+Size+"] /Resources << /XObject << /Sheet "+N(id+2)+" 0 R >> >> /Contents "+N(id+1)+" 0 R >>\nendobj\n");
            Obj(id+1);Text("<< /Length "+N(Paint.Length)+" >>\nstream\n"+Paint+"endstream\nendobj\n");
            Obj(id+2);
            Text("<< /Type /XObject /Subtype /Image /Width "+N(image.Width)+" /Height "+N(image.Height)+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /Columns "+N(image.Width)+" /BitsPerComponent 8 >> /Length "+N(total)+" >>\nstream\n");
            foreach(var c in chunks)stream.Write(c.Array,c.Offset,c.Count);
            Text("\nendstream\nendobj\n");
        }
    }
    internal void Finish(){
        if(added!=count)throw new InvalidDataException("Incomplete PDF");
        long xref=stream.Position;
        if(xref>9999999999L)throw new IOException("קובץ גדול מדי. יש לייצא בטווחי עמודים.");
        Text("xref\n0 "+N(offsets.Length)+"\n0000000000 65535 f \n");
        for(int i=1;i<offsets.Length;i++)Text(offsets[i].ToString("D10",CultureInfo.InvariantCulture)+" 00000 n \n");
        Text("trailer\n<< /Root 1 0 R /Size "+N(offsets.Length)+" >>\nstartxref\n"+xref.ToString(CultureInfo.InvariantCulture)+"\n%%EOF\n");
    }
}
}
namespace Roshem.Word {
public partial class Pane {
    bool working,hasFinal;
    CancellationTokenSource pdfCancel;
    // verified = the output command that already asked for a fresh reading in a live mode.
    int pendingCommand,verified;
    // By the order of the tabs in the design window.
    static readonly int[] DesignCommands={9,13,12,8,14};
    internal void Command(int command){
        if(working)return;
        int tab=Array.IndexOf(DesignCommands,command);
        if(tab>=0){
            // The sample needs the text of the document.
            if(currentDoc==null&&(running!=null||waiting!=null)){pendingCommand=command;status.Text="קורא את המסמך…";return;}
            ShowDesign(tab);return;
        }
        if(command==6){SaveAndRefresh();return;}
        if(command==15){OpenGuide();return;}
        if(command==7){ShowGuide();return;}
        if(command==5){StyleSettings();return;}
        if(command==3){SaveProfile();return;}
        if(command==4){RestoreProfile(true);return;}
        if(running!=null||waiting!=null||(mode.SelectedIndex==0&&gate.Pending&&hasFinal)){
            pendingCommand=command;status.Text="ממתין להשלמת העימוד…";return;
        }
        // In the live modes the newest typing may not have been read yet.
        if((mode.SelectedIndex==1||mode.SelectedIndex==2)&&verified!=command){
            verified=command;ReadWord(true);
            if(running!=null||waiting!=null){pendingCommand=command;return;}
        }
        verified=0;
        if(!hasFinal||current==null||displayedPage<0||displayedPage>=current.Count ||
            !Object.ReferenceEquals(current.Pages[displayedPage],displayed)){
            Notice("נדרש עימוד מלא לפני ההפקה. בדקו את מצב המסמך ולחצו על רענון.");return;
        }
        if(mode.SelectedIndex==0){
            try{
                dynamic active=BoundDocument();
                string path=(string)active.FullName;
                var file=new FileInfo(path);
                if(!String.Equals(path,loadedPath,StringComparison.OrdinalIgnoreCase)||!file.Exists||
                   file.LastWriteTimeUtc.Ticks!=gate.Stamp||file.Length!=gate.Bytes||
                   (signal!=null&&signal.Revision!=gate.Revision)||(int)Connect.App.BackgroundSavingStatus>0){
                    ReadWord(true);
                    if(running!=null||gate.Pending)pendingCommand=command;
                    else Notice("יש לרענן את התצוגה לפני ההפקה.");
                    return;
                }
            }catch(Exception){Notice("לא ניתן לאמת את הקובץ השמור. נסו לרענן לפני ההפקה.",true);return;}
        }
        working=true;
        try{
            dynamic doc=BoundDocument();
            bool stale=mode.SelectedIndex==0 && (unsaved||!(bool)doc.Saved);
            if(stale&&!Confirm("החלונית מציגה את הגרסה השמורה. שינויים שטרם נשמרו לא ייכללו. להפיק את העימוד המוצג?"))return;
            if(mode.SelectedIndex==3 && !Confirm("ההפקה תכלול את העימוד המוצג כעת. אם ערכתם את המסמך מאז הרענון האחרון, בטלו ולחצו על רענון. להמשיך?"))return;
            // The PDF preview shows the same notes beside the pages.
            string missing=currentDoc.Missing>0?"בחלק מההערות חסר תוכן.\n":"";
            if(EngineOn&&(command==1||command==2)){
                if(missing.Length==0||Confirm(missing+"להמשיך לפי התצוגה הנוכחית?"))OutputEngine((string)doc.Name,command==2);
                return;
            }
            if(command==1){ChoosePdf((string)doc.Name,(missing+current.Report).Trim());return;}
            if(currentDoc.Missing>0&&!Confirm("בחלק מההערות חסר תוכן בתצוגה. להמשיך לפי התצוגה הנוכחית?"))return;
            if(current.Report.Length>0 && !Confirm("לפני הפקה, שימו לב למגבלות התצוגה\n"+current.Report+"\n\nלהמשיך לפי תצוגת רושם?"))return;
            if(command==10||command==11)ChooseKtav((string)doc.Name,command==11);
            if(command==2)ChoosePrinter((string)doc.Name);
        }catch(Exception e){Notice("לא ניתן להשלים את ההפקה.\n"+e.GetBaseException().Message,true);}
        finally{if(pdfCancel==null)working=false;}
    }
    void Notice(string message,bool error=false){
        if(!IsDisposed)MessageBox.Show(this,message,AddinInfo.Title,MessageBoxButtons.OK,
            error?MessageBoxIcon.Warning:MessageBoxIcon.Information,MessageBoxDefaultButton.Button1,
            MessageBoxOptions.RightAlign|MessageBoxOptions.RtlReading);
    }
    bool Confirm(string message){
        return MessageBox.Show(this,message,"רושם ל־Word",MessageBoxButtons.YesNo,MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2,MessageBoxOptions.RightAlign|MessageBoxOptions.RtlReading)==DialogResult.Yes;
    }
    void StateForExport(bool busy){
        cancelPdf.Enabled=busy;number.Enabled=!busy;
        Arrange();
        next.Enabled=!busy&&PageNow+1<PageTotal;
        prev.Enabled=!busy&&PageNow>0;
    }
    void ChoosePdf(string name,string warning){
        OutputJob job;string path;bool open;
        using(var preview=new PdfPreview(current,displayedCenter,displayedPage,warning,OpensPdf(),Font){
                FileName=Path.GetFileNameWithoutExtension(name)+" - רושם.pdf"}){
            if(preview.ShowDialog(this)!=DialogResult.OK)return;
            job=new OutputJob(current,displayedCenter,preview.First,preview.Last);
            path=preview.Target;open=preview.OpenAfter;
        }
        KeepOpensPdf(open);
        bool replace=File.Exists(path);
        var source=new CancellationTokenSource();pdfCancel=source;
        StateForExport(true);status.Text="מכין את העמודים…";
        System.Threading.Tasks.Task.Run(delegate{
            string message=null;bool failed=false,saved=false;
            try{
                job.Export(path,replace,source.Token,delegate(int done){
                    BeginInvoke((MethodInvoker)delegate{if(!IsDisposed)status.Text="כותב PDF · "+done+" מתוך "+(job.Last-job.First+1);});
                });
                saved=true;message="הקובץ נשמר\n"+path;
            }catch(OperationCanceledException){message="הייצוא בוטל.";}
            catch(Exception ex){message="הייצוא נכשל.\n"+ex.GetBaseException().Message;failed=true;}
            try{
                BeginInvoke((MethodInvoker)delegate{
                    pdfCancel=null;source.Dispose();working=false;
                    if(IsDisposed)return;
                    StateForExport(false);status.Text=StateText();dirty=true;
                    if(saved&&open&&OpenFile(path))return;
                    Notice(saved&&open?message+"\n\nלא נמצאה תוכנה לפתיחת PDF.":message,failed);
                });
            }catch(InvalidOperationException){source.Dispose();}
        });
    }
    static bool OpenFile(string path){
        try{
            using(System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(path){UseShellExecute=true}))return true;
        }catch(System.ComponentModel.Win32Exception){return false;}
    }
    void ChoosePrinter(string name){
        using(var printer=new PrintDocument())
        using(var dialog=new PrintDialog()){
            printer.DocumentName="רושם - "+name;printer.OriginAtMargins=false;
            if(!printer.PrinterSettings.IsValid){Notice("לא נמצאה מדפסת ברירת מחדל זמינה. אפשר לייצא ל־PDF.");return;}
            foreach(PaperSize paper in printer.PrinterSettings.PaperSizes){
                if(current.Options.Fits(paper)){printer.DefaultPageSettings.PaperSize=paper;break;}
            }
            printer.DefaultPageSettings.Landscape=false;
            printer.PrinterSettings.MinimumPage=1;printer.PrinterSettings.MaximumPage=current.Count;
            printer.PrinterSettings.FromPage=1;printer.PrinterSettings.ToPage=current.Count;
            dialog.Document=printer;dialog.AllowSomePages=true;dialog.AllowCurrentPage=true;
            dialog.AllowSelection=false;dialog.AllowPrintToFile=false;dialog.UseEXDialog=true;
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
            var settings=printer.PrinterSettings;int first=0,last=current.Count-1;
            if(settings.PrintRange==PrintRange.SomePages){first=settings.FromPage-1;last=settings.ToPage-1;}
            else if(settings.PrintRange==PrintRange.CurrentPage)first=last=displayedPage;
            if(first<0||last<first||last>=current.Count)throw new InvalidOperationException("טווח העמודים אינו תקין.");
            var paperSettings=printer.DefaultPageSettings;
            if((paperSettings.Landscape||!current.Options.Fits(paperSettings.PaperSize))&&
                !Confirm("מידות הנייר שונות מגודל העמוד שנבחר ברושם. להתאים את העמודים לנייר שנבחר בלי לשנות את חלוקת השורות?"))return;
            new OutputJob(current,displayedCenter,first,last).Print(printer);
        }
    }
}
}
