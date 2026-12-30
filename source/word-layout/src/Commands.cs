using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace Roshem.Word {
// Menu artwork is drawn locally at the current UI scale, not loaded from files.
public partial class Pane {
    enum Glyph { Styles,Columns,Scope,Align,Bold,Indent,Center,Clock,Save,Open,Print,Pdf,Refresh,Follow,Width,Info,Guide,Zoom,SaveRefresh,Paper,Notes,Pages,Head }
    readonly Dictionary<Glyph,Bitmap> artwork=new Dictionary<Glyph,Bitmap>();
    int iconSize;
    Bitmap Symbol(Glyph icon){
        Bitmap cached;
        if(artwork.TryGetValue(icon,out cached))return cached;
        int size=Math.Max(16,Font.Height);
        Bitmap bitmap=new Bitmap(size,size);
        using(Graphics g=Graphics.FromImage(bitmap))
        using(var ink=new Pen(Color.FromArgb(23,76,133),1.55f))
        using(var accent=new Pen(Color.FromArgb(0,133,137),1.8f))
        using(var paper=new SolidBrush(Color.FromArgb(227,242,255))){
            g.ScaleTransform(size/24f,size/24f);
            g.SmoothingMode=SmoothingMode.AntiAlias;
            ink.StartCap=ink.EndCap=accent.StartCap=accent.EndCap=LineCap.Round;
            ink.LineJoin=accent.LineJoin=LineJoin.Round;
            switch(icon){
            case Glyph.Pages:
                g.DrawRectangle(ink,4,3,11,8);g.DrawRectangle(ink,4,14,11,7);
                g.DrawLine(accent,19,4,19,19);
                g.DrawLines(accent,new[]{new Point(16,16),new Point(19,20),new Point(22,16)});break;
            case Glyph.Paper:
                g.DrawRectangle(ink,4,2,16,20);g.DrawRectangle(accent,8,6,8,12);break;
            case Glyph.Head:
                g.DrawRectangle(ink,4,2,16,20);g.DrawLine(accent,7,6,9,6);g.DrawLine(accent,15,6,17,6);
                g.DrawLine(accent,7,9,17,9);g.DrawLine(ink,8,14,16,14);g.DrawLine(ink,8,18,16,18);break;
            case Glyph.Notes:
                g.DrawLine(ink,4,5,20,5);g.DrawLine(ink,8,9,20,9);g.DrawLine(accent,12,14,20,14);
                g.DrawLine(ink,4,18,10,18);g.DrawLine(ink,14,18,20,18);break;
            case Glyph.Styles:
                g.DrawRectangle(ink,4,3,16,18);g.DrawLine(accent,8,8,16,8);
                g.DrawLine(ink,8,12,16,12);g.DrawLine(ink,11,16,16,16);break;
            case Glyph.Columns:
                g.FillRectangle(paper,3,4,7,16);g.DrawRectangle(ink,3,4,7,16);g.DrawRectangle(accent,14,4,7,16);break;
            case Glyph.Scope:
                for(int i=0;i<3;i++){g.DrawLine(ink,4+3*i,6+i*6,16,6+i*6);g.DrawEllipse(accent,19,5+i*6,2,2);}break;
            case Glyph.Align:
                for(int y=5;y<18;y+=4){g.DrawLine(ink,3,y,9,y);g.DrawLine(ink,14,y,21,y);}
                g.DrawLine(accent,3,21,21,21);break;
            case Glyph.Bold:
                ink.Width=2.8f;g.DrawLine(ink,7,4,7,20);g.DrawLine(ink,7,4,13,4);
                g.DrawArc(ink,9,4,8,8,-90,180);g.DrawLine(ink,7,12,14,12);
                g.DrawArc(ink,10,12,8,8,-90,180);g.DrawLine(ink,7,20,14,20);break;
            case Glyph.Indent:
                g.DrawLine(ink,3,5,20,5);g.DrawLine(ink,3,12,12,12);g.DrawLine(ink,3,19,20,19);
                g.DrawLines(accent,new[]{new Point(19,9),new Point(16,12),new Point(19,15)});break;
            case Glyph.Center:
                g.DrawLine(ink,3,5,21,5);g.DrawLine(ink,3,11,21,11);g.DrawLine(accent,8,17,16,17);break;
            case Glyph.Clock:
                g.DrawEllipse(ink,3,3,18,18);g.DrawLines(accent,new[]{new Point(12,6),new Point(12,12),new Point(16,15)});break;
            case Glyph.Save:
            case Glyph.SaveRefresh:
                g.DrawRectangle(ink,3,3,17,17);g.DrawRectangle(ink,7,3,9,6);g.DrawRectangle(accent,7,13,9,7);
                if(icon==Glyph.SaveRefresh){
                    g.FillEllipse(Brushes.White,10,10,14,14);g.DrawArc(accent,12,12,10,10,-60,290);
                    g.DrawLines(accent,new[]{new Point(15,11),new Point(19,12),new Point(18,15)});
                }break;
            case Glyph.Open:
                g.DrawLines(ink,new[]{new Point(3,19),new Point(3,5),new Point(10,5),new Point(12,8),new Point(20,8)});
                g.DrawPolygon(accent,new[]{new Point(3,19),new Point(6,11),new Point(22,11),new Point(19,19)});break;
            case Glyph.Print:
                g.DrawRectangle(ink,6,3,12,5);g.DrawRectangle(ink,3,8,18,8);
                g.FillRectangle(Brushes.White,6,13,12,8);g.DrawRectangle(accent,6,13,12,8);g.DrawLine(ink,9,17,15,17);break;
            case Glyph.Pdf:
                g.DrawRectangle(ink,5,3,14,18);g.DrawLine(ink,9,7,15,7);g.DrawLine(ink,9,11,15,11);
                accent.Color=Color.FromArgb(193,48,46);accent.Width=4;g.DrawLine(accent,5,16,19,16);break;
            case Glyph.Refresh:
                g.DrawArc(ink,4,4,16,16,-50,290);g.DrawLines(accent,new[]{new Point(12,4),new Point(18,6),new Point(17,12)});break;
            case Glyph.Follow:
                g.DrawEllipse(ink,5,5,14,14);g.DrawLine(accent,12,2,12,8);g.DrawLine(accent,12,16,12,22);
                g.DrawLine(accent,2,12,8,12);g.DrawLine(accent,16,12,22,12);break;
            case Glyph.Width:
                g.DrawLine(ink,3,12,21,12);g.DrawLines(accent,new[]{new Point(7,8),new Point(3,12),new Point(7,16)});
                g.DrawLines(accent,new[]{new Point(17,8),new Point(21,12),new Point(17,16)});break;
            case Glyph.Zoom:
                g.DrawEllipse(ink,3,3,13,13);g.DrawLine(accent,15,15,21,21);break;
            case Glyph.Info:
                g.DrawEllipse(ink,3,3,18,18);g.DrawLine(accent,12,11,12,17);g.DrawLine(accent,12,7,12,7.5f);break;
            case Glyph.Guide:
                g.DrawEllipse(ink,3,3,18,18);g.DrawArc(accent,9,6,6,6,180,260);g.DrawLine(accent,12,12,12,14);g.DrawLine(accent,12,17,12,17.5f);break;
            }
        }
        artwork.Add(icon,bitmap);return bitmap;
    }
    void DisposeArt(){
        refresh.Image=null;wide.Image=null;
        foreach(var image in artwork.Values)image.Dispose();
        artwork.Clear();
    }
    void Icons(){
        if(iconSize==Font.Height)return;
        DisposeArt();iconSize=Font.Height;
        refresh.Image=Symbol(Glyph.Refresh);wide.Image=Symbol(Glyph.Width);
        refresh.TextImageRelation=TextImageRelation.ImageBeforeText;wide.Text="";
    }
    void ApplyWordNotes(){
        if(working)return;
        // Only modify the current section upon explicit confirmation. No forced save.
        object sel=null,sections=null,section=null,range=null,foot=null;
        try{
            object target=BoundDocument();dynamic doc=target;
            if((bool)doc.ReadOnly || (int)doc.ProtectionType!=-1){Notice("המסמך מוגן או לקריאה בלבד.");return;}
            sel=(object)Connect.App.Selection;
            if((int)((dynamic)sel).StoryType!=1){Notice("הציבו את הסמן בגוף המסמך במקטע הרצוי.");return;}
            sections=(object)((dynamic)sel).Sections;
            if((int)((dynamic)sections).Count!=1){Notice("בחרו מקטע אחד בלבד.");return;}
            section=(object)((dynamic)sections)[1];
            range=(object)((dynamic)section).Range;
            foot=(object)((dynamic)range).FootnoteOptions;
            int previous=(int)((dynamic)foot).LayoutColumns;
            int desired=options.NoteCols;
            string choice=desired==0?"לפי טורי המקטע":desired.ToString();
            if(previous==desired){Notice("טורי ההערות במקטע כבר מוגדרים כך ב־Word.");return;}
            if(!Confirm("להגדיר ב־Word את טורי ההערות במקטע הנוכחי ("+choice+")?\nהפעולה משנה רק את מספר טורי ההערות. כללי הסגנון והמפרידים נשארים ברושם. המסמך לא יישמר אוטומטית."))return;
            if(!Object.ReferenceEquals(BoundDocument(),target))return;
            ((dynamic)foot).LayoutColumns=desired;
            if((int)((dynamic)foot).LayoutColumns!=desired)throw new InvalidOperationException("Word לא אישר את הערך המבוקש.");
            Notice("מספר טורי ההערות עודכן במקטע של Word. שמרו את המסמך כדי לשמור את השינוי.");
        }catch(Exception ex){
            Notice("לא ניתן לאמת את טורי ההערות ב־Word. בדקו את המקטע ואת מצב התאימות של המסמך.\n"+ex.Message,true);
        }finally{Release(foot);Release(range);Release(section);Release(sections);Release(sel);}
    }
    void ShowGuide(){
        using(var form=new Form{Text=AddinInfo.Title+"  ·  הוראות שימוש",RightToLeft=RightToLeft.Yes,
            RightToLeftLayout=true,StartPosition=FormStartPosition.CenterScreen,ShowInTaskbar=false,MinimizeBox=false,
            Font=Font,BackColor=Color.White,AutoScaleMode=AutoScaleMode.None,Padding=new Padding(12)}){
            Rectangle bounds=Screen.FromControl(this).WorkingArea;
            form.ClientSize=new Size(Math.Min(bounds.Width-60,Math.Max(620,Font.Height*38)),
                Math.Min(bounds.Height-90,Math.Max(435,Font.Height*26)));
            form.MinimumSize=new Size(Math.Min(form.Width,470),Math.Min(form.Height,340));
            var tabs=new TabControl{Dock=DockStyle.Fill,RightToLeft=RightToLeft.Yes,RightToLeftLayout=true,Multiline=true};
            Topic(tabs,"התחלה","תצוגת העימוד","התוסף פועל עצמאית ללא התקנת תוכנת רושם וללא אינטרנט. בכרטיסיית רושם לחצו על חלונית עימוד. ממשיכים לכתוב בחלון Word.",
                "רוחב וניווט","לחיצה כפולה מחליפה בין עמוד מלא לבין התאמה לרוחב. הגדילו עם Ctrl וגלגלת וגררו את העמוד. החץ הכפול מרחיב את החלונית.",
                "חזרה למיקום הכתיבה","מעבר לעמוד אחר בחלונית משהה את המעקב. לחצו על סמן כדי לחדש אותו. בחלונית צרה חלק מהפעולות נמצאות בתפריט •••.");
            Topic(tabs,"עיצוב העמוד","הכול בחלון אחד","לחצו על עיצוב בראש החלונית, או על עיצוב העמוד בכרטיסיית רושם. בחלון חמש לשוניות: דף ופסקאות, כותרות, כותרת עליונה, הערות שוליים ומספור. לידן מוצג קטע מהמסמך שלכם, והוא משתנה עם כל בחירה. לחיצה כפולה על הדף מגדילה אותו.",
                "החלה ושמירה","החלה משנה את החלונית, ההדפסה וה־PDF. החלה ושמירה במסמך שומרת את כל העימוד גם בקובץ Word, והוא ייטען בפתיחה הבאה.",
                "הדרכה צעד אחר צעד","בכרטיסיית רושם או בתפריט עימוד בחרו הדרכה: העמוד, הכותרות, ההערות, ראש העמוד וסיום. דילוג משאיר את הצעד כמו שהיה, ויציאה מאפשרת לחזור לעימוד הקודם. ההדרכה נפתחת לבד במסמך שאין בו עימוד שמור, וניתן לכבות זאת בצעד האחרון או בהתנהגות החלונית.",
                "בחירה מהירה","בכרטיסיית רושם ובתפריט עימוד יש רשימות קצרות לטורים, סוגי כותרות, כותרת עליונה, הערות שוליים, מספר עמוד ומרווח בין פסקאות. ✓ מסמן את הבחירה הנוכחית.",
                "מרווח בין פסקאות","המרווח המינימלי נמדד בנקודות. הוא מוסיף רווח רק במקום שבו Word משאיר פחות ממנו.",
                "כתב הכותרות","כותרת מעוצבת מודפסת בשחור, גם אם ב־Word היא צבועה. ברקע כהה הכתב לבן. בלשונית כותרות אפשר לבחור שחור בכל הכותרות, או את הצבע של Word.");
            Topic(tabs,"ניווט","גלילה בין עמודים","בתפריט עימוד ← ניווט בעמודים יש מתגים לגלילה וללחיצה. בהגדלה גללו לקצה ואז גללו שוב כדי לעבור עמוד. בחזרה אחורה נפתח סוף העמוד הקודם. Ctrl וגלילה משנים את הזום.",
                "התנהגות החלונית","בניווט בעמודים ← התנהגות החלונית יש מתגים: חזרה לסמן אחרי דפדוף, מעקב מתוך הערות השוליים, הצגת הערות סיום וקריאת המסמך רק כש־Word בחזית. כיבוי מתג מחזיר את ההתנהגות של הגרסאות הקודמות.",
                "קפיצה לכתיבה","לחצו על מילה כדי להציב את הסמן בתחילתה ב־Word. Shift ולחיצה בוחרים את הפסקה. לחיצה על הערת שוליים מחזירה לציון בגוף. לחיצה כפולה מחליפה זום וגרירה מזיזה את הדף.",
                "ניווט בטוח","אם חל שינוי בטקסט או שאין מיפוי מדויק, רעננו. במצב לאחר שמירה שמרו קודם. אחרי דפדוף התצוגה נשארת בעמוד שבחרתם, וחוזרת לסמן כשהוא זז ב־Word. כשהחלונית במוקד Home ו־End עוברים לעמוד הראשון והאחרון.");
            Topic(tabs,"הזחה במספור","בחירת ההזחה","עימוד ← עיצוב פסקאות ← הזחה ברשימות ממוספרות. כבו התחלת מספור בקו הגוף כדי לשמור את עומק הרשימה. בחרו אחרי המספר כדי ליישר את השורה השנייה עם המילה הראשונה, או אחרי המספר והמילה הראשונה כדי ליישר עם המילה השנייה.",
                "חזרה לקו המספר","ברשימה אוטומטית השורה השלישית חוזרת לקו המספר של הסעיף, גם ברמה פנימית. המרכוז חל מהשורה הרביעית אם היא האחרונה. בחרו הזחה תלויה לפי Word כדי להשאיר את ההזחה הרגילה.",
                "לפי סגנון","בעימוד לפי סגנון בחרו גוף המסמך וכותרות ושנו את הזחה במספור. כיבוי הזחת השורה השנייה בסגנון משאיר את הזחת Word. שמרו את העימוד במסמך כדי לשמור את הבחירה.");
            Topic(tabs,"מספור באותיות","הערות שוליים","בעיצוב העמוד ← מספור בחרו אותיות. המספור חל על הציון בגוף ועל תחילת ההערה. ב־Word המספור אינו משתנה.",
                "מספר העמוד","בחרו אותיות או ספרות ואת מקום המספר: למטה במרכז, למטה בצד החיצוני או ללא מספר. כשנבחר מקום למטה, המספר לא יופיע גם בכותרת העליונה. אפשר לקבוע מאיזה מספר מתחילים.",
                "חילופי אותיות","טבלת חילופי האותיות קובעת אילו צירופים ייכתבו אחרת, כמו ט״ו, ט״ז, ער״ה ורח״צ. אפשר להוסיף, לשנות ולמחוק שורות. הטבלה נשמרת אצלכם למסמכים הבאים, ומסמך ששמרתם בו את העימוד שומר עותק משלו.");
            Topic(tabs,"מספור וכותרות","רשימות ומספור","ערכו את הרשימה ב־Word ושמרו. התוסף קורא מספור אוטומטי בפסקאות ובכותרות, כולל רמות משנה, אותיות עבריות ותבליטים נפוצים.",
                "כותרת עליונה מוכנה","בעימוד ← כותרת עליונה בחרו סידור: מספר העמוד בחוץ, שם הספר במרכז והפרק בפנים, או שם הספר בעמוד הימני והפרק בשמאלי. הפרק מתחלף לפי כותרות 1 ו־2 במסמך. בעיצוב העמוד ← כותרת עליונה קובעים שם ספר, גופן, קו ועמוד פתיחה ללא כותרת.",
                "כותרות שנכתבו ב־Word","השדות PAGE, NUMPAGES ו־STYLEREF מחושבים לפי העימוד של רושם, והקו שמתחת לכותרת מוצג. ניתן לבחור ב־Word כותרת שונה לעמוד הראשון ולעמודים זוגיים. כשנבחרה כותרת מוכנה היא מוצגת במקום הכותרת של Word, והכותרת התחתונה נשארת.",
                "מגבלות התצוגה","נתמכות כותרות טקסט. תמונות, טבלאות, שדות מורכבים ומעברי מקטע עלולים להיראות אחרת. כשהכותרת מציגה את מספר העמודים הכולל, התצוגה ממתינה לסיום הספירה.");
            Topic(tabs,"שמירה ורענון","לאחר שמירה","ברירת המחדל מציגה את הקובץ האחרון שנשמר. לחצו Ctrl+S והמשיכו לכתוב. בעת שמירה חוזרת רושם ממתין עד שהקובץ מוכן לקריאה.",
                "רענון","קורא שוב לפי מצב העדכון הנוכחי. במצב לאחר שמירה נקרא הקובץ שבדיסק. הפעולה אינה שומרת עריכות.",
                "שמירה ורענון","בתפריט ••• או בכרטיסייה, פעולה זו שומרת את מסמך Word ומעדכנת את החלונית. הכיתוב ‘יש עריכות חדשות’ מציין שהתצוגה מבוססת על השמירה האחרונה.",
                "עדכון חי","כדי לראות גם שינויים שטרם נשמרו, פתחו עימוד ובחרו עדכון ואז עדכון חי. לקובץ ענן השתמשו במצב חי או שמרו עותק מקומי.");
            Topic(tabs,"מידות ועיצוב","גודל הדף","בעיצוב העמוד ← דף ופסקאות בחרו גודל דף, שוליים ורווח בין טורים במ״מ. המידות חלות על התצוגה, ההדפסה והייצוא מרושם.",
                "דיבור מתחיל","בחרו הדגשה של מילה עד שלוש מילים או עד נקודה או נקודתיים. אם אין סימן ב־160 התווים הראשונים תודגש המילה הראשונה.",
                "סולם יישור","בשורה עברית מיושרת לשני הצדדים עם רווחים גדולים, חלק מהרווח עובר אל בין האותיות.");
            Topic(tabs,"טורים וסגנונות","הגדרות כלליות","בתפריט עימוד פתחו טורים או טורים מתחת לכותרות. יישור, הזחה, מרכוז והדגשה נמצאים בעיצוב פסקאות. לדוגמה, ברמה 3 ומטה כותרות 1 ו־2 מקבלות את מלוא הרוחב.",
                "עימוד לפי סגנון","בחרו גוף המסמך או הערות שוליים, חפשו סגנון ובחרו לו מספר טורים ותכונות. כלל מפורש קודם להגדרה הכללית. איפוס הסגנון מחזיר אותו לברירות המחדל.",
                "רווחים כמו ב־Word","בין שתי פסקאות מוצג הרווח הגדול מבין השניים, וגובה שורה מדויק נשמר. במסמך שעימודו נשמר בגרסה קודמת הבחירה כבויה כדי שהעמודים לא ישתנו. היא נמצאת בעיצוב העמוד ← דף ופסקאות.",
                "שורות מול שורות","השורות בשני הטורים עומדות באותו גובה. הרווח בין הפסקאות וגובה הכותרות שבתוך הטורים הם של שורות שלמות, וכשמספר השורות אינו מתחלק שווה טור אחד מסתיים שורה לפני השני. המתג נמצא בעימוד ← עיצוב פסקאות. היישור חל גם על מסמך שעימודו נשמר בגרסה קודמת, ולכן החלוקה לעמודים עשויה להשתנות בו. מסמך שבו המתג כובה נשאר כבוי.",
                "הזחת שורה שנייה","רק השורה השנייה מתחילה מתחת למילה השנייה בשורה הראשונה. אם המילה כבר עברה לשורה הבאה או שההזחה גדולה מדי, לא תתווסף הזחה. בפסקה רגילה בת שתי שורות מרכוז אחרונה קודם להזחה.");
            Topic(tabs,"טורי הערות","ברירת מחדל","כותרות ממורכזות ללא הזחה או הדגשה נוספת. כותרות 1 ו־2 ברוחב מלא. הגוף וההערות בשני טורים מיושרים עם מרכוז שורה אחרונה, והזחת שורה שנייה בגוף בלבד. ההערות ברצף, בתחתית העמוד. מפריד ברירת המחדל הוא מעוינים.",
                "מספור","ההערות ממוספרות כמו ב־Word. בעיצוב העמוד ← מספור אפשר לבחור תמיד בספרות או תמיד באותיות. הערות סיום מצטרפות להערות השוליים.",
                "הערות שוליים ומפרידים","בעיצוב העמוד ← הערות שוליים קובעים להערות טורים, מיקום, מפריד ועיצוב בנפרד מהגוף.",
                "החלה ב־Word","מקמו את הסמן בגוף המקטע ובחרו בעימוד ← הגדרות במסמך ← החלת טורי ההערות במקטע Word. רק מספר הטורים מועבר ל־Word באישורכם. בהדפסת רושם וב־PDF מופיעים גם יתר העיצובים.");
            Topic(tabs,"הערות ושבירה","הערות שוליים ברצף","בעימוד ← הערות שוליים בוחרים בין רצף לבין פסקה לכל הערה. לבחירה לפי סגנון עברו אל עימוד לפי סגנון ← הערות שוליים ← סידור הערות. הערה עם כמה פסקאות נשארת נפרדת.",
                "שמירת הבחירה","לחצו על שמירת עימוד במסמך. ההערות נשארות נפרדות ב־Word. החלונית והפלט מציגים אותן ברצף.",
                "חלוקת עמודים","רושם מתחשב במעברים ידניים, בהצמדת כותרות ובהגדרות פסקה. לחצו על שורת המצב לפירוט. אם נשאר פער בטורי הערות, בתפריט ••• אפשר לדלג לעמוד הבא שיש בו פער.");
            Topic(tabs,"הפקה ועזרה","פתיחה ברושם","פתיחה ברושם (בכרטיסייה) שומרת עותק ktav לפי העימוד בחלונית ופותחת אותו לעריכה ברושם. ייצוא לרושם בתפריט ••• רק שומר את הקובץ. מספור הרשימות נשמר כטקסט. טבלאות, תמונות, שדות ועימוד מדויק אינם מובטחים.","עימוד מלא ברושם","פותח את קובץ ה־DOCX השמור ישר בתצוגת העמודים של רושם: עימוד תורני, טורים וביאורים, הדפסה ו־PDF. אם יש שינויים שלא נשמרו תתבקשו לשמור אותם.","שמירת עימוד במסמך","שומרת בקובץ Word את ההגדרות ואת כללי הסגנונות ב־XML מוסתר. אם יש גם עריכות שטרם נשמרו תתבקשו לאשר את שמירתן.",
                "הדפסה וייצוא","בחרו הדפסת רושם או ייצוא ל־PDF בתפריט •••. לפני שמירת ה־PDF נפתחת תצוגה מקדימה של העמודים, ובסיום הקובץ נפתח. אפשר לבטל את הפתיחה באותו חלון. ה־PDF מבוסס תמונות וללא שכבת חיפוש.",
                "כשחסר שינוי","בדקו איזה מסמך פעיל ואיזו שיטת עדכון נבחרה. לחצו על החיווי למטה לפרטים. במצב לאחר שמירה נסו שמירה ורענון ובדקו שהקובץ מקומי ונגיש.");
            var bottom=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,Padding=new Padding(0,6,0,0)};
            var close=ActionButton("סגירה");close.DialogResult=DialogResult.OK;bottom.Controls.Add(close);
            form.Controls.Add(tabs);form.Controls.Add(bottom);form.CancelButton=close;form.AcceptButton=close;form.ShowDialog(this);
        }
    }
    static void Topic(TabControl tabs,string title,params string[] pairs){
        var page=new TabPage(title){BackColor=Color.White,Padding=new Padding(12)};
        var text=new RichTextBox{Dock=DockStyle.Fill,BorderStyle=BorderStyle.None,RightToLeft=RightToLeft.Yes,
            BackColor=Color.White,DetectUrls=false,ReadOnly=true,ScrollBars=RichTextBoxScrollBars.Vertical,
            AccessibleName=title,WordWrap=true};
        page.Controls.Add(text);tabs.TabPages.Add(page);
        using(var heading=new Font(tabs.Font,FontStyle.Bold)){
            for(int i=0;i<pairs.Length;i+=2){
                text.SelectionFont=heading;text.SelectionColor=Color.FromArgb(16,84,150);
                text.AppendText(pairs[i]+Environment.NewLine);
                text.SelectionFont=tabs.Font;text.SelectionColor=Color.FromArgb(27,49,74);
                text.AppendText(pairs[i+1]+Environment.NewLine+Environment.NewLine);
            }
        }
        text.SelectAll();text.SelectionAlignment=HorizontalAlignment.Right;text.Select(0,0);text.ScrollToCaret();
    }
}
}
