using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace Roshem.Word {
// Which font really draws a name. GDI+ replaces an unknown name without an error,
// so every name is checked before it is used.
internal static class Fonts {
    // The font Word itself falls back to for Hebrew.
    internal const string Fallback="Arial";
    static readonly Dictionary<string,string> known=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    static readonly Dictionary<string,bool> hebrew=new Dictionary<string,bool>(StringComparer.OrdinalIgnoreCase);
    [DllImport("gdi32.dll",CharSet=CharSet.Unicode)] static extern uint GetGlyphIndicesW(IntPtr dc,string text,int count,ushort[] glyphs,uint flags);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr item);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr item);

    static bool Exists(string name){
        try{using(new FontFamily(name))return true;}catch(ArgumentException){return false;}
    }
    // Names such as "David (Hebrew)" are kept by Windows as other names of installed fonts.
    static string Substitute(string name){
        try{
            using(var key=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion\FontSubstitutes")){
                string target=key==null?null:key.GetValue(name) as string;
                return target==null?null:target.Split(',')[0];
            }
        }catch(Exception){return null;}
    }
    // The installed family for a name, or null.
    internal static string Installed(string name){
        lock(known){
            string found;
            if(known.TryGetValue(name,out found))return found;
            if(Exists(name))found=name;
            else{
                string other=Substitute(name);
                if(!String.IsNullOrEmpty(other)&&Exists(other))found=other;
            }
            return known[name]=found;
        }
    }
    internal static string Resolve(string name){return Installed(name)??Fallback;}
    internal static bool HasHebrew(string name){
        lock(hebrew){
            bool has;
            if(hebrew.TryGetValue(name,out has))return has;
            try{
                using(var surface=new Bitmap(1,1))
                using(var g=Graphics.FromImage(surface))
                using(var family=new FontFamily(name)){
                    var style=new[]{FontStyle.Regular,FontStyle.Bold,FontStyle.Italic,FontStyle.Bold|FontStyle.Italic}.First(family.IsStyleAvailable);
                    using(var font=new Font(family,12,style)){
                        IntPtr dc=g.GetHdc(),handle=font.ToHfont(),old=SelectObject(dc,handle);
                        try{
                            var glyph=new ushort[1];
                            has=GetGlyphIndicesW(dc,"א",1,glyph,1)==1&&glyph[0]!=0xffff;
                        }finally{SelectObject(dc,old);DeleteObject(handle);g.ReleaseHdc(dc);}
                    }
                }
            }catch(Exception){has=true;} // An unreadable font is left to Windows.
            return hebrew[name]=has;
        }
    }
    static void Collect(IEnumerable<Para> list,SortedSet<string> names){
        foreach(var p in list)foreach(var run in p.Runs){
            if(!String.IsNullOrWhiteSpace(run.Text)&&run.Note==null&&Installed(run.Face.Name)==null)names.Add(run.Face.Name);
            if(run.Note!=null)Collect(run.Note,names);
        }
    }
    // Names used by the document that this computer cannot draw.
    internal static string[] Missing(Snapshot doc){
        var names=new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
        Collect(doc.Items,names);
        if(doc.Stories!=null)foreach(var section in doc.Stories.Sections)foreach(var part in section.Parts.Values)Collect(part,names);
        return names.ToArray();
    }
    internal static string Notice(string[] names){
        if(names.Length==0)return "";
        string list=String.Join(", ",names.Take(3))+(names.Length>3?" ועוד "+(names.Length-3):"");
        return (names.Length==1?"הגופן "+list+" אינו מותקן במחשב. ":"גופנים שאינם מותקנים במחשב: "+list+". ")+"בתצוגה מופיע במקומו "+Fallback+".";
    }
}
}
