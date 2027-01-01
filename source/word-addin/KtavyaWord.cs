// כתביא – תוסף קלאסי (COM) ל־Word 2010 ומעלה, Windows, בלי אינטרנט.
// לשונית "כתביא" ברצועת הכלים וחלונית צד: הוספת הערה לפי מערכת ביאורים (הערת שוליים של Word בסגנון "רושם – <שם המערכת>"),
// רשימת ההערות לפי מערכות, ופתיחת המסמך בכתביא לעימוד (Ktavya.exe --word <קובץ>).
// נבנה בלי ספריות Office (קישור מאוחר) כדי שיעבוד בכל גרסה וב־32/64 סיביות. בנייה: build.sh. רישום: installer/word-addin.nsi.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Xml;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("Ktavya Word add-in")]
[assembly: System.Reflection.AssemblyVersion("2.7.0.0")]
[assembly: ComVisible(false)]

namespace Ktavya.Word
{
    // ---------- ממשקי Office (במקום ספריות ה־PIA) ----------
    [ComImport, Guid("B65AD801-ABAF-11D0-BB8B-00A0C90F2744"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface IDTExtensibility2
    {
        [DispId(1)] void OnConnection([In, MarshalAs(UnmanagedType.IDispatch)] object application, [In] int connectMode, [In, MarshalAs(UnmanagedType.IDispatch)] object addInInst, [In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(2)] void OnDisconnection([In] int removeMode, [In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(3)] void OnAddInsUpdate([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(4)] void OnStartupComplete([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
        [DispId(5)] void OnBeginShutdown([In, MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_VARIANT)] ref Array custom);
    }

    [ComImport, Guid("000C0396-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface IRibbonExtensibility
    {
        [DispId(1)] [return: MarshalAs(UnmanagedType.BStr)] string GetCustomUI([In, MarshalAs(UnmanagedType.BStr)] string ribbonId);
    }

    [ComImport, Guid("000C033E-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface ICustomTaskPaneConsumer
    {
        [DispId(1)] void CTPFactoryAvailable([In, MarshalAs(UnmanagedType.IDispatch)] object factory);
    }

    public class NoteSystem
    {
        public string Id, Name, Color;
        public bool Endnote;
        public string Prefix = "רושם – "; // במסמך שכבר יש בו סגנונות בשם הקודם – "כתביא – " (EnsureStyles)
        public string ParaStyle { get { return Prefix + Name; } }
        public string RefStyle { get { return Prefix + Name + " – ציון"; } }
    }

    // ---------- התוסף ----------
    [ComVisible(true), Guid("7f11f8ae-a4d5-4b34-bb86-26a03fffe6e7"), ProgId("Ktavya.WordAddin"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class Connect : IDTExtensibility2, IRibbonExtensibility, ICustomTaskPaneConsumer
    {
        internal static dynamic App;
        dynamic factory;
        readonly Dictionary<int, dynamic> panes = new Dictionary<int, dynamic>(); // חלונית לכל חלון Word
        dynamic ribbon;

        public void OnConnection(object application, int connectMode, object addInInst, ref Array custom) { App = application; }
        public void OnDisconnection(int removeMode, ref Array custom) { panes.Clear(); App = null; }
        public void OnAddInsUpdate(ref Array custom) { }
        public void OnStartupComplete(ref Array custom) { }
        public void OnBeginShutdown(ref Array custom) { }
        public void CTPFactoryAvailable(object f) { factory = f; }

        public string GetCustomUI(string ribbonId)
        {
            return @"<customUI xmlns='http://schemas.microsoft.com/office/2006/01/customui' onLoad='OnRibbonLoad'>
  <ribbon><tabs><tab id='ktavyaTab' label='כתביא'>
    <group id='ktavyaNotes' label='ביאורים'>
      <toggleButton id='ktPane' label='חלונית כתביא' size='large' imageMso='FootnoteInsert' onAction='OnPane' getPressed='GetPanePressed' screentip='מערכות הביאורים והערות המסמך'/>
      <button id='ktNote' label='ביאור למערכת…' size='large' imageMso='FootnoteInsert' onAction='OnPane'/>
    </group>
    <group id='ktavyaLayout' label='עימוד'>
      <button id='ktOpen' label='פתיחה בכתביא' size='large' imageMso='FilePrintPreview' onAction='OnOpenKtavya' screentip='פותח את המסמך בכתביא בתצוגת העמודים, עם כל מערכות הביאורים'/>
    </group>
  </tab></tabs></ribbon>
</customUI>";
        }

        public void OnRibbonLoad(object r) { ribbon = r; }

        dynamic PaneForActiveWindow(bool create)
        {
            if (App == null || factory == null) return null;
            dynamic win;
            try { win = App.ActiveWindow; } catch { return null; }
            int hwnd = 0;
            try { hwnd = (int)win.Hwnd; } catch { }
            dynamic pane;
            if (panes.TryGetValue(hwnd, out pane)) return pane;
            if (!create) return null;
            pane = factory.CreateCTP("Ktavya.WordPane", "כתביא", win);
            pane.DockPosition = 2; // msoCTPDockPositionRight
            pane.Width = 320;
            panes[hwnd] = pane;
            return pane;
        }

        public void OnPane(object control)
        {
            try
            {
                dynamic pane = PaneForActiveWindow(true);
                if (pane == null) return;
                pane.Visible = !(bool)pane.Visible || GetId(control) == "ktNote";
                var ui = pane.ContentControl as WordPane;
                if (ui != null && (bool)pane.Visible) ui.Reload();
                if (ribbon != null) ribbon.InvalidateControl("ktPane");
            }
            catch (Exception e) { Bridge.Error(e); }
        }

        public bool GetPanePressed(object control)
        {
            try { dynamic p = PaneForActiveWindow(false); return p != null && (bool)p.Visible; } catch { return false; }
        }

        public void OnOpenKtavya(object control) { Bridge.OpenInKtavya(); }

        static string GetId(object control) { try { return ((dynamic)control).Id; } catch { return ""; } }
    }

    // ---------- פעולות על המסמך ----------
    public static class Bridge
    {
        public const string NS = "urn:ktavya:meta";
        const int wdStyleTypeParagraph = 1, wdStyleTypeCharacter = 2;
        const int wdStyleFootnoteText = -30, wdStyleFootnoteReference = -38, wdStyleEndnoteText = -44, wdStyleEndnoteReference = -43;

        public static void Error(Exception e)
        {
            MessageBox.Show("כתביא: " + e.Message, "כתביא", MessageBoxButtons.OK, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button1, MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign);
        }

        static readonly NoteSystem[] Defaults = {
            new NoteSystem { Id = "s1", Name = "ביאור", Color = "#7a4b12" },
            new NoteSystem { Id = "s2", Name = "הרחבה", Color = "#1d5e8c" },
            new NoteSystem { Id = "s3", Name = "ציונים ומקורות", Color = "#5b6b2a" },
            new NoteSystem { Id = "s4", Name = "הערות שוליים", Color = "#6a3d8f" },
            new NoteSystem { Id = "s5", Name = "הערות סוף", Color = "#8f3d3d", Endnote = true },
        };

        // המערכות: מההגדרות ששמר כתביא בקובץ, מסגנונות "רושם – …" ו"כתביא – …" שבמסמך, ואם אין – ברירת המחדל של כתביא
        public static List<NoteSystem> Systems(dynamic doc)
        {
            var list = new List<NoteSystem>();
            try
            {
                dynamic parts = doc.CustomXMLParts.SelectByNamespace(NS);
                if ((int)parts.Count > 0)
                {
                    string xml = parts.Item(1).XML;
                    var x = new XmlDocument(); x.LoadXml(xml);
                    var meta = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Dictionary<string, object>>(x.DocumentElement.InnerText);
                    foreach (Dictionary<string, object> s in (System.Collections.ArrayList)meta["systems"])
                    {
                        string role = s.ContainsKey("role") ? s["role"] as string : "";
                        if (role == "side") continue;
                        list.Add(new NoteSystem { Id = s["id"] as string, Name = s["name"] as string, Color = s.ContainsKey("color") ? s["color"] as string : null, Endnote = role == "end" });
                    }
                }
            }
            catch { }
            try
            {
                foreach (dynamic st in doc.Styles)
                {
                    string n;
                    try { n = st.NameLocal; } catch { continue; }
                    var m = Regex.Match(n ?? "", "^(?:כתביא|רושם)\\s*[–-]\\s*(.+?)$");
                    if (!m.Success || n.EndsWith("– ציון")) continue;
                    string name = m.Groups[1].Value.Trim();
                    if (!list.Any(s => s.Name == name)) list.Add(new NoteSystem { Id = "", Name = name, Color = null });
                }
            }
            catch { }
            if (list.Count == 0) list.AddRange(Defaults.Select(d => new NoteSystem { Id = d.Id, Name = d.Name, Color = d.Color, Endnote = d.Endnote }));
            return list;
        }

        static bool HasStyle(dynamic doc, string name)
        {
            try { dynamic s = doc.Styles.Item(name); return s != null; } catch { return false; }
        }

        static int Bgr(string hex)
        {
            if (hex == null || !Regex.IsMatch(hex, "^#[0-9a-fA-F]{6}$")) return -16777216; // wdColorAutomatic
            int r = Convert.ToInt32(hex.Substring(1, 2), 16), g = Convert.ToInt32(hex.Substring(3, 2), 16), b = Convert.ToInt32(hex.Substring(5, 2), 16);
            return r | (g << 8) | (b << 16);
        }

        public static void EnsureStyles(dynamic doc, NoteSystem sys)
        {
            if (!HasStyle(doc, sys.ParaStyle) && HasStyle(doc, "כתביא – " + sys.Name)) sys.Prefix = "כתביא – ";
            if (!HasStyle(doc, sys.ParaStyle))
            {
                dynamic p = doc.Styles.Add(sys.ParaStyle, wdStyleTypeParagraph);
                p.BaseStyle = sys.Endnote ? wdStyleEndnoteText : wdStyleFootnoteText;
            }
            if (!HasStyle(doc, sys.RefStyle))
            {
                dynamic c = doc.Styles.Add(sys.RefStyle, wdStyleTypeCharacter);
                c.BaseStyle = sys.Endnote ? wdStyleEndnoteReference : wdStyleFootnoteReference;
                c.Font.Color = Bgr(sys.Color);
            }
        }

        // הערה חדשה במקום הסמן, בסגנון של המערכת; הסמן עובר לטקסט ההערה
        public static void InsertNote(NoteSystem sys)
        {
            dynamic app = Connect.App, doc = app.ActiveDocument;
            dynamic range = app.Selection.Range;
            range.Collapse(0); // wdCollapseEnd
            app.UndoRecord.StartCustomRecord("ביאור – " + sys.Name);
            try
            {
                EnsureStyles(doc, sys);
                dynamic note = sys.Endnote ? doc.Endnotes.Add(range) : doc.Footnotes.Add(range);
                note.Range.Paragraphs.Item(1).Style = sys.ParaStyle;
                note.Reference.Style = sys.RefStyle;
                dynamic r = note.Range;
                r.Collapse(0);
                r.Select();
            }
            finally { try { app.UndoRecord.EndCustomRecord(); } catch { } }
        }

        public class NoteInfo { public string System, Text; public dynamic Note; }

        static string SystemOf(dynamic note, bool endnote)
        {
            try
            {
                string n = note.Range.Paragraphs.Item(1).Style.NameLocal;
                var m = Regex.Match(n ?? "", "^(?:כתביא|רושם)\\s*[–-]\\s*(.+?)$");
                if (m.Success) return m.Groups[1].Value.Trim();
            }
            catch { }
            return endnote ? "הערות סיום רגילות" : "הערות שוליים רגילות";
        }

        public static List<NoteInfo> Notes(dynamic doc)
        {
            var list = new List<NoteInfo>();
            foreach (dynamic f in doc.Footnotes) list.Add(new NoteInfo { System = SystemOf(f, false), Text = Clean(f.Range.Text), Note = f });
            foreach (dynamic f in doc.Endnotes) list.Add(new NoteInfo { System = SystemOf(f, true), Text = Clean(f.Range.Text), Note = f });
            return list;
        }

        static string Clean(string s)
        {
            s = Regex.Replace(s ?? "", "[\\r\\n\\a\\v]+", " ").Trim();
            return s.Length > 70 ? s.Substring(0, 70) + "…" : (s.Length == 0 ? "(ריקה)" : s);
        }

        // ---------- פתיחה בכתביא ----------
        public static void OpenInKtavya()
        {
            try
            {
                dynamic doc = Connect.App.ActiveDocument;
                string exe = KtavyaExe();
                if (exe == null) return;
                string dir = Path.Combine(Path.GetTempPath(), "Ktavya-Word");
                Directory.CreateDirectory(dir);
                string name = (string)doc.Name;
                name = Regex.Replace(Path.GetFileNameWithoutExtension(name), "[\\\\/:*?\"<>|]", "_") + ".docx";
                string file = Path.Combine(dir, name);
                byte[] bytes = DocumentBytes(doc);
                File.WriteAllBytes(file, bytes);
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe, "--word \"" + file + "\"") { UseShellExecute = false });
            }
            catch (Exception e) { Error(e); }
        }

        // המסמך כקובץ docx: קובץ שמור ללא שינויים – הקובץ עצמו; אחרת – המסמך כפי שהוא בזיכרון (WordOpenXML) בלי לשמור אותו
        public static byte[] DocumentBytes(dynamic doc)
        {
            string full = "";
            try { full = doc.FullName; } catch { }
            if ((bool)doc.Saved && full.EndsWith(".docx", StringComparison.OrdinalIgnoreCase) && File.Exists(full))
            {
                using (var fs = new FileStream(full, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var ms = new MemoryStream()) { fs.CopyTo(ms); return ms.ToArray(); }
            }
            string flat = doc.Content.WordOpenXML;
            string meta = null;
            try { dynamic parts = doc.CustomXMLParts.SelectByNamespace(NS); if ((int)parts.Count > 0) meta = parts.Item(1).XML; } catch { }
            return FlatOpc.ToDocx(flat, meta);
        }

        static string KtavyaExe()
        {
            foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
            {
                try
                {
                    using (var k = root.OpenSubKey("Software\\Ktavya"))
                    {
                        var p = k == null ? null : k.GetValue("InstallDir") as string;
                        if (p != null && File.Exists(Path.Combine(p, "Ktavya.exe"))) return Path.Combine(p, "Ktavya.exe");
                    }
                }
                catch { }
            }
            string def = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs\\Ktavya\\Ktavya.exe");
            if (File.Exists(def)) return def;
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey("Software\\Ktavya\\WordAddin"))
                {
                    var p = k == null ? null : k.GetValue("Exe") as string;
                    if (p != null && File.Exists(p)) return p;
                }
            }
            catch { }
            using (var dlg = new OpenFileDialog { Title = "איפה מותקן כתביא? (Ktavya.exe)", Filter = "Ktavya.exe|*.exe" })
            {
                if (dlg.ShowDialog() != DialogResult.OK) return null;
                using (var k = Registry.CurrentUser.CreateSubKey("Software\\Ktavya\\WordAddin")) k.SetValue("Exe", dlg.FileName);
                return dlg.FileName;
            }
        }
    }

    // ---------- Flat OPC (WordOpenXML) → קובץ docx ----------
    public static class FlatOpc
    {
        const string PKG = "http://schemas.microsoft.com/office/2006/xmlPackage";

        public static byte[] ToDocx(string flat, string ktavyaMetaXml)
        {
            var x = new XmlDocument { XmlResolver = null };
            x.LoadXml(flat);
            var ns = new XmlNamespaceManager(x.NameTable); ns.AddNamespace("pkg", PKG);
            var types = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>");
            using (var ms = new MemoryStream())
            {
                using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, true))
                {
                    bool hasMeta = false;
                    foreach (XmlElement part in x.SelectNodes("//pkg:part", ns))
                    {
                        string name = part.GetAttribute("name", PKG), type = part.GetAttribute("contentType", PKG);
                        if (string.IsNullOrEmpty(name)) continue;
                        if (!name.EndsWith(".rels")) types.Append("<Override PartName=\"" + Esc(name) + "\" ContentType=\"" + Esc(type) + "\"/>");
                        byte[] data;
                        var xmlData = part.SelectSingleNode("pkg:xmlData", ns);
                        var bin = part.SelectSingleNode("pkg:binaryData", ns);
                        if (xmlData != null)
                        {
                            var el = xmlData.ChildNodes.OfType<XmlElement>().FirstOrDefault();
                            if (el == null) continue;
                            if (el.LocalName == "ktavya" && el.NamespaceURI == Bridge.NS) hasMeta = true;
                            data = Encoding.UTF8.GetBytes("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" + el.OuterXml);
                        }
                        else if (bin != null) data = Convert.FromBase64String(bin.InnerText);
                        else continue;
                        var entry = zip.CreateEntry(name.TrimStart('/'), CompressionLevel.Optimal);
                        using (var s = entry.Open()) s.Write(data, 0, data.Length);
                    }
                    // הגדרות כתביא (אם נשמרו במסמך): כתביא מחפש בכל customXml/*.xml, אין צורך בקשר
                    if (!hasMeta && !string.IsNullOrEmpty(ktavyaMetaXml))
                    {
                        var data = Encoding.UTF8.GetBytes(ktavyaMetaXml.StartsWith("<?xml") ? ktavyaMetaXml : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" + ktavyaMetaXml);
                        var entry = zip.CreateEntry("customXml/ktavya-meta.xml", CompressionLevel.Optimal);
                        using (var s = entry.Open()) s.Write(data, 0, data.Length);
                    }
                    types.Append("</Types>");
                    var t = Encoding.UTF8.GetBytes(types.ToString());
                    using (var s = zip.CreateEntry("[Content_Types].xml", CompressionLevel.Optimal).Open()) s.Write(t, 0, t.Length);
                }
                return ms.ToArray();
            }
        }

        static string Esc(string s) { return System.Security.SecurityElement.Escape(s ?? ""); }
    }

    // ---------- החלונית ----------
    [ComVisible(true), Guid("b3c3e536-a7ed-4cde-8191-30a88d5ef730"), ProgId("Ktavya.WordPane"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class WordPane : UserControl
    {
        readonly FlowLayoutPanel systemsPanel = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.TopDown, WrapContents = false, Padding = new Padding(6) };
        readonly TreeView tree = new TreeView { Dock = DockStyle.Fill, RightToLeftLayout = true, HideSelection = false, FullRowSelect = true };
        readonly ToolTip tip = new ToolTip();

        public WordPane()
        {
            RightToLeft = RightToLeft.Yes;
            Font = new Font("Segoe UI", 9.5f);
            BackColor = Color.FromArgb(0xfa, 0xf7, 0xf0);
            var head = new Label { Text = "הוספת ביאור במקום הסמן:", Dock = DockStyle.Top, Height = 26, Padding = new Padding(6, 6, 6, 0), Font = new Font(Font, FontStyle.Bold) };
            var notesHead = new Label { Text = "ההערות במסמך (לחיצה כפולה – מעבר לציון):", Dock = DockStyle.Top, Height = 26, Padding = new Padding(6, 6, 6, 0), Font = new Font(Font, FontStyle.Bold) };
            var bottom = new FlowLayoutPanel { Dock = DockStyle.Bottom, AutoSize = true, Padding = new Padding(6), FlowDirection = FlowDirection.RightToLeft };
            var open = new Button { Text = "פתיחה בכתביא לעימוד", AutoSize = true, BackColor = Color.FromArgb(0x7a, 0x4b, 0x12), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
            open.Click += (s, e) => Bridge.OpenInKtavya();
            var refresh = new Button { Text = "רענון", AutoSize = true };
            refresh.Click += (s, e) => Reload();
            var add = new Button { Text = "מערכת חדשה…", AutoSize = true };
            add.Click += (s, e) => AddSystem();
            bottom.Controls.AddRange(new Control[] { open, refresh, add });
            tree.NodeMouseDoubleClick += (s, e) => GoTo(e.Node);
            tree.KeyDown += (s, e) => { if (e.KeyCode == Keys.Enter && tree.SelectedNode != null) GoTo(tree.SelectedNode); };
            Controls.Add(tree);
            Controls.Add(notesHead);
            Controls.Add(systemsPanel);
            Controls.Add(head);
            Controls.Add(bottom);
        }

        public void Reload()
        {
            try
            {
                dynamic doc = Connect.App.ActiveDocument;
                List<NoteSystem> systems = Bridge.Systems(doc);
                systemsPanel.SuspendLayout();
                systemsPanel.Controls.Clear();
                foreach (var sys in systems)
                {
                    var s = sys;
                    var b = new Button { Text = "+ " + s.Name + (s.Endnote ? " (סוף)" : ""), Width = 260, Height = 30, TextAlign = ContentAlignment.MiddleRight, FlatStyle = FlatStyle.Flat };
                    try { if (s.Color != null) { b.FlatAppearance.BorderColor = ColorTranslator.FromHtml(s.Color); b.ForeColor = ColorTranslator.FromHtml(s.Color); } } catch { }
                    tip.SetToolTip(b, "הערה חדשה מסוג \"" + s.Name + "\" (סגנון: " + s.ParaStyle + ")");
                    b.Click += (o, e) => { try { Bridge.InsertNote(s); Reload(); } catch (Exception ex) { Bridge.Error(ex); } };
                    systemsPanel.Controls.Add(b);
                }
                systemsPanel.ResumeLayout();
                tree.BeginUpdate();
                tree.Nodes.Clear();
                List<Bridge.NoteInfo> notes = Bridge.Notes(doc);
                foreach (var g in notes.GroupBy(n => n.System))
                {
                    var node = tree.Nodes.Add(g.Key + " (" + g.Count() + ")");
                    int i = 0;
                    foreach (var n in g) { var c = node.Nodes.Add((++i) + ". " + n.Text); c.Tag = n; }
                    node.Expand();
                }
                tree.EndUpdate();
            }
            catch (Exception e) { Bridge.Error(e); }
        }

        void GoTo(TreeNode node)
        {
            var n = node == null ? null : node.Tag as Bridge.NoteInfo;
            if (n == null) return;
            try { n.Note.Reference.Select(); } catch (Exception e) { Bridge.Error(e); }
        }

        void AddSystem()
        {
            string name = Prompt("שם מערכת הביאורים החדשה (למשל: רש״י, תוספות):");
            if (string.IsNullOrWhiteSpace(name)) return;
            try
            {
                Bridge.EnsureStyles(Connect.App.ActiveDocument, new NoteSystem { Id = "", Name = name.Trim(), Color = "#2d6b5e" });
                Reload();
            }
            catch (Exception e) { Bridge.Error(e); }
        }

        static string Prompt(string text)
        {
            using (var f = new Form { Text = "כתביא", RightToLeft = RightToLeft.Yes, RightToLeftLayout = true, Width = 360, Height = 150, FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterScreen, MinimizeBox = false, MaximizeBox = false })
            {
                var l = new Label { Text = text, Left = 10, Top = 10, Width = 320 };
                var t = new TextBox { Left = 10, Top = 36, Width = 320 };
                var ok = new Button { Text = "אישור", Left = 10, Top = 68, DialogResult = DialogResult.OK };
                f.Controls.AddRange(new Control[] { l, t, ok });
                f.AcceptButton = ok;
                return f.ShowDialog() == DialogResult.OK ? t.Text : null;
            }
        }
    }
}
