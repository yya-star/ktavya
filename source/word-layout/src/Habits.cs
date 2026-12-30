using System;
using System.Collections.Generic;

namespace Roshem.Word {
// How the pane behaves. Choices of the person, all on until turned off.
internal static class Habits {
    static readonly Dictionary<string,bool> known=new Dictionary<string,bool>();
    static bool Get(string name){
        bool on;
        lock(known)if(!known.TryGetValue(name,out on))known[name]=on=UserSettings.Read(name)!="0";
        return on;
    }
    static bool Set(string name,bool on){
        lock(known)known[name]=on;
        return UserSettings.Write(name,on?null:"0");
    }
    internal const string Guide="GuideOnNew";
    internal static bool ResumeFollow{get{return Get("ResumeFollow");}}
    internal static bool FollowNotes{get{return Get("FollowNotes");}}
    internal static bool Endnotes{get{return Get("Endnotes");}}
    internal static bool OnlyInFront{get{return Get("OnlyInFront");}}
    internal static readonly string[][] All={
        new[]{"ResumeFollow","חזרה לסמן אחרי דפדוף","דפדוף בחלונית אינו מכבה את המעקב. התצוגה חוזרת לסמן כשהוא זז ב־Word. בכיבוי, דפדוף עוצר את המעקב עד שמפעילים אותו שוב."},
        new[]{"FollowNotes","מעקב גם מתוך הערות השוליים","כשהסמן בתוך הערה, מוצג העמוד של הציון שלה."},
        new[]{"Endnotes","הצגת הערות סיום","הערות הסיום של Word מוצגות בתחתית העמוד יחד עם הערות השוליים, במספור אחד. בכיבוי הן אינן מוצגות."},
        new[]{"OnlyInFront","קריאת המסמך רק כש־Word בחזית","בעדכון חי, עבודה בתוכנה אחרת אינה גורמת לקריאה חוזרת של המסמך."},
        new[]{Guide,"הדרכה במסמך חדש","בפתיחת החלונית במסמך שעוד לא נשמר בו עימוד נפתחת ההדרכה צעד אחר צעד."}
    };
    internal static bool On(string name){return Get(name);}
    internal static bool Turn(string name){return Set(name,!Get(name));}
}
}
