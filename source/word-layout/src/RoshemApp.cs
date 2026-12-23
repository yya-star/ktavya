using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Roshem.Word {
internal static class AddinInfo {
    internal const string Version="0.9.1";
    internal const string Title="רושם ל־Word "+Version;
}

// The add-in is installed by the Roshem setup, which records its folder under
// HKCU\Software\Ktavya. Nothing here blocks the add-in when Roshem is missing;
// only the two commands that hand a document to Roshem need it.
internal static class RoshemApp {
    internal const string Download="https://github.com/yya-star/ktavya/releases/latest";

    internal static string ExeIn(string folder){
        if(String.IsNullOrEmpty(folder))return null;
        try{
            string exe=Path.Combine(folder,"Ktavya.exe");
            return File.Exists(exe)?exe:null;
        }catch(ArgumentException){return null;}
    }

    internal static string Find(){
        string folder=null;
        try{
            using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Ktavya"))
                if(key!=null)folder=key.GetValue("InstallDir") as string;
        }catch(Exception){/* A profile that cannot be read falls back to the default folder. */}
        string local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return ExeIn(folder)??ExeIn(Path.Combine(local,"Programs","Ktavya"));
    }

    // "--word" makes the launcher open a Word document directly in the page view,
    // without the import dialog. Windows paths cannot contain quotes.
    internal static string Arguments(string file,bool word){
        return (word?"--word ":"")+"\""+file+"\"";
    }

    internal static bool Launch(string file,bool word,IWin32Window owner){
        string exe=Find();
        if(exe==null){
            if(Ask(owner,"רושם לא מותקן במחשב הזה. הוא נדרש לעריכה ולעימוד המלא.\n\nלפתוח את דף ההורדה של רושם?"))
                Process.Start(new ProcessStartInfo(Download){UseShellExecute=true});
            return false;
        }
        Process.Start(new ProcessStartInfo(exe,Arguments(file,word)){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(exe)});
        return true;
    }

    // Roshem reads the saved file, so the document must be a local DOCX with no pending changes.
    internal static void OpenWordDocument(object application){
        try{
            dynamic doc=((dynamic)application).ActiveDocument;
            string full=(string)doc.FullName,folder=(string)doc.Path;
            if(String.IsNullOrEmpty(folder)||folder.StartsWith("http",StringComparison.OrdinalIgnoreCase)||
               !String.Equals(Path.GetExtension(full),".docx",StringComparison.OrdinalIgnoreCase)){
                Say(null,"לעימוד מלא ברושם שמרו תחילה את המסמך כקובץ DOCX במחשב.");return;
            }
            if(!(bool)doc.Saved){
                if((bool)doc.ReadOnly){Say(null,"במסמך יש שינויים שלא נשמרו, והוא לקריאה בלבד. שמרו עותק כקובץ DOCX ונסו שוב.");return;}
                if(!Ask(null,"רושם פותח את הקובץ השמור. לשמור עכשיו את השינויים במסמך?"))return;
                doc.Save();
                if(!(bool)doc.Saved){Say(null,"Word לא אישר את השמירה. בדקו את הקובץ ונסו שוב.");return;}
            }
            Launch(full,true,null);
        }catch(Exception e){Say(null,"לא ניתן לפתוח את המסמך ברושם.\n"+e.GetBaseException().Message);}
    }

    internal static bool Ask(IWin32Window owner,string text){
        return MessageBox.Show(owner,text,AddinInfo.Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button1,MessageBoxOptions.RightAlign|MessageBoxOptions.RtlReading)==DialogResult.Yes;
    }
    internal static void Say(IWin32Window owner,string text){
        MessageBox.Show(owner,text,AddinInfo.Title,MessageBoxButtons.OK,MessageBoxIcon.Information,
            MessageBoxDefaultButton.Button1,MessageBoxOptions.RightAlign|MessageBoxOptions.RtlReading);
    }
}
}
