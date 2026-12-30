using System;
using System.IO;
using System.Threading;

namespace Roshem.Word {
// Watch the one local document only. Callbacks deliberately touch no Word or
// Windows Forms objects. Word can replace the file by renaming a temporary one.
internal sealed class SavedFileSignal : IDisposable {
    readonly FileSystemWatcher watcher;
    int revision,broken;
    internal int Revision{get{return Volatile.Read(ref revision);}}
    internal bool Broken{get{return Volatile.Read(ref broken)!=0;}}
    internal SavedFileSignal(string path){
        watcher=new FileSystemWatcher(Path.GetDirectoryName(path),Path.GetFileName(path));
        try{
            watcher.NotifyFilter=NotifyFilters.FileName|NotifyFilters.LastWrite|NotifyFilters.Size|NotifyFilters.CreationTime;
            watcher.Changed+=OnWrite;watcher.Created+=OnWrite;watcher.Deleted+=OnWrite;
            watcher.Renamed+=delegate(object sender,RenamedEventArgs e){OnWrite(sender,e);};
            watcher.Error+=delegate{Interlocked.Exchange(ref broken,1);Interlocked.Increment(ref revision);};
            watcher.EnableRaisingEvents=true;
        }catch{watcher.Dispose();throw;}
    }
    void OnWrite(object sender,FileSystemEventArgs e){Interlocked.Increment(ref revision);}
    public void Dispose(){watcher.Dispose();}
}

// The retry clock is separate from the observed identity. Even after repeated
// sharing violations, a new save takes priority and an unchanged file is retried.
internal sealed class SaveGate {
    internal long Stamp=-1,Bytes=-1;
    internal int Revision;
    long due;
    internal bool Pending,Dirty;
    int failures;
    internal void Failed(long now){
        failures=Math.Min(5,failures+1);
        due=now+Math.Min(10000,300*(1<<failures));
        Pending=true;
    }
    internal void Request(long now){due=now;Pending=true;failures=0;}
    internal bool Ready(long now,long stamp,long bytes,int revision,bool dirty,bool background,bool force){
        bool changed=stamp!=Stamp || bytes!=Bytes || revision!=Revision || (Dirty&&!dirty);
        if(changed){
            Stamp=stamp;Bytes=bytes;Revision=revision;
            failures=0;Pending=true;due=now+300;
        }
        Dirty=dirty;
        if(force)Request(now);
        if(background){Pending=true;due=now+300;return false;}
        if(!Pending || now<due)return false;
        Pending=false;return true;
    }
    internal void Success(){failures=0;}
}

public partial class Pane {
    SavedFileSignal signal;
    SaveGate gate=new SaveGate();
    long retryWatch;
    static long Millis(){return DateTime.UtcNow.Ticks/TimeSpan.TicksPerMillisecond;}
    void StopWatch(){
        if(signal!=null){signal.Dispose();signal=null;}
        retryWatch=0;
    }
    void Watch(string path,long now){
        if(signal!=null && signal.Broken){StopWatch();gate.Request(now);}
        if(signal!=null || now<retryWatch || !Visible)return;
        try{signal=new SavedFileSignal(path);}
        catch(Exception){retryWatch=now+30000;} // metadata polling remains active
    }
    static bool SupportedLocal(string path){
        if(String.IsNullOrEmpty(path) || !Path.IsPathRooted(path)||path.StartsWith(@"\\")||path.StartsWith("//"))return false;
        string ext=Path.GetExtension(path);
        return String.Equals(ext,".docx",StringComparison.OrdinalIgnoreCase)||
               String.Equals(ext,".docm",StringComparison.OrdinalIgnoreCase);
    }
    void SaveAndRefresh(){
        if(working||reading)return;
        try{
            dynamic doc=BoundDocument();
            if((bool)doc.ReadOnly){Notice("המסמך לקריאה בלבד. אפשר לרענן ללא שמירה.");return;}
            if(String.IsNullOrEmpty((string)doc.Path) || (mode.SelectedIndex==0 && !SupportedLocal((string)doc.FullName))){
                Notice("שמרו תחילה את המסמך באמצעות שמירה בשם כקובץ DOCX או DOCM מקומי.");return;
            }
            working=true;
            try{
                doc.Save();
                if(!(bool)doc.Saved && (int)Connect.App.BackgroundSavingStatus==0){
                    Notice("Word לא אישר את השמירה. בדקו את הקובץ לפני המשך העבודה.",true);
                }
            }finally{working=false;}
            nextProbe=0;
            ReadWord(true);
        }catch(Exception ex){Notice("לא ניתן לשמור ולרענן.\n"+ex.GetBaseException().Message,true);}
    }
    void ReadSaved(object document,object window,bool force,bool immediate,long ticks){
        dynamic doc=document;
        long now=ticks/TimeSpan.TicksPerMillisecond;
        nextProbe=ticks+TimeSpan.TicksPerMillisecond*380;
        string path=(string)doc.FullName;
        if(!SupportedLocal(path)){
            if(loadedPath!=null||latest!=null||running!=null)ResetRead();
            status.Text="שמרו כ־DOCX מקומי או בחרו בעדכון חי";return;
        }
        bool switched=!String.Equals(path,loadedPath,StringComparison.OrdinalIgnoreCase);
        if(switched){
            if(loadedPath!=null)ResetRead();
            StopWatch();gate=new SaveGate();loadedPath=path;force=true;hasFinal=false;
        }
        Watch(path,now);
        bool changed=!(bool)doc.Saved;
        unsaved=changed;
        bool busy=false;
        try{busy=(int)Connect.App.BackgroundSavingStatus>0;}catch(Exception){}
        int revision=signal==null?0:signal.Revision;
        var info=new FileInfo(path);
        if(!info.Exists){
            gate.Request(now);hasFinal=false;
            status.Text=busy?"ממתין לסיום השמירה…":"ממתין לקובץ השמור…";
            return;
        }
        long stamp=info.LastWriteTimeUtc.Ticks,bytes=info.Length;
        bool ready=gate.Ready(now,stamp,bytes,revision,changed,busy,force);
        if(gate.Pending){
            if(busy || (!status.Text.StartsWith("לא ניתן") && !status.Text.StartsWith("שגיאת")))
                status.Text="ממתין לסיום השמירה…";
            return;
        }
        WordPlace caret=null;
        if(!changed && follow.Checked){
            try{caret=WordMap.Caret(window,latest==null||!latest.Exact||ready);}catch(Exception){} // selection is optional
        }
        if(ready){
            int length=-1;
            if(!changed){
                try{
                    dynamic story=doc.Content;
                    try{length=(int)story.End;}finally{Release((object)story);}
                }catch(Exception){}
            }
            cursor=caret;
            Submit(new Work{Path=path,Version=stamp,FileBytes=bytes,Length=length});
        }else if(latest!=null && (immediate||!WordPlace.Same(caret,cursor))){
            cursor=caret;
            if(running==null)Queue(latest);else reapply=true;
        }else if(changed && running==null && hasFinal)status.Text=StateText();
    }
}
}
