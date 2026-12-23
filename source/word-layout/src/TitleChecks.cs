using System;
using System.Drawing;
using System.IO;
using System.Threading;

namespace Roshem.Word {
static class TitleChecks {
    static void Require(bool ok,string name){Checks.Require(ok,"heading ornaments, "+name);}
    internal static void Run(Snapshot doc,Book plain){
        var token=CancellationToken.None;
        Require(!new LayoutProfile{Columns=2,Threshold=3}.Encode().Contains("title"),"unchanged XML by default");
        var options=PageOptions.Defaults();options.Titles=new TitleSet(new[]{1,7,0,10},2);
        var restored=LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=options}.Encode()).Options;
        Require(restored.Same(options)&&!restored.Same(PageOptions.Defaults())&&restored.Titles[2]==7&&restored.Titles[5]==0,"XML");
        bool refused=false;
        try{LayoutProfile.Decode(new LayoutProfile{Columns=2,Threshold=3,Options=options}.Encode().Replace("1,7,0,10","1,7,0,99"));}
        catch(InvalidDataException){refused=true;}
        Require(refused,"unknown ornament");
        // The document opens with a heading of level 2.
        for(int style=1;style<TitleArt.Names.Length;style++){
            var page=PageOptions.Defaults();page.Titles=new TitleSet(new[]{0,style,0,0});
            var book=Book.Build(doc,2,false,false,3,true,plain,token,0,-1,null,null,false,false,page);
            var line=book.Pages[0].Items[0].Line;
            Require(line.Para.Level==2&&book.Pages[0].Items[1].Y>plain.Pages[0].Items[1].Y&&doc.Items[0].Before<line.Before,"room");
            using(var before=plain.Render(0,false,-1,token))using(var after=book.Render(0,false,-1,token)){
                int bottom=(int)(book.Pages[0].Items[1].Y+book.Pages[0].Items[1].Line.Before);
                Require(Marks(after,book.Vertical-8,bottom)>Marks(before,book.Vertical-8,bottom)+100,"drawing "+style);
                for(int y=0;y<after.Height;y++)Require(after.GetPixel(book.Margin-3,y).R==255&&after.GetPixel(after.Width-book.Margin+3,y).R==255,"inside the margins");
            }
        }
        Preview(plain);
    }
    static int Marks(Bitmap image,int top,int bottom){
        int n=0;
        for(int y=top;y<bottom;y++)for(int x=0;x<image.Width;x++)if(image.GetPixel(x,y).R<245)n++;
        return n;
    }
    static void Preview(Book book){
        using(var font=new Font("Segoe UI",9f))using(var form=new PdfPreview(book,false,0,"",true,font))
            Checks.Require(form.First==0&&form.Last==book.Count-1&&form.OpenAfter,"PDF preview");
        string path=Path.GetTempFileName();
        try{
            Checks.Require(PdfPreview.Writable(path),"free PDF");
            using(new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
                Checks.Require(!PdfPreview.Writable(path),"PDF open in a reader");
        }finally{File.Delete(path);}
        Checks.Require(PdfPreview.Writable(path),"new PDF");
    }
}
}
