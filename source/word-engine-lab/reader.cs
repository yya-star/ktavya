using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

// Reads a Word document with the built add-in, without Word and without changing the add-in,
// and writes what the engine lab needs: the document, the add-in's own pages and its times.
// Usage: reader.exe <RoshemWord.dll> <docx> <out folder>
class Reader {
    const BindingFlags All = BindingFlags.Instance | BindingFlags.Static | BindingFlags.NonPublic | BindingFlags.Public;
    static object Get(object o, string name) {
        var f = o.GetType().GetField(name, All);
        return f != null ? f.GetValue(o) : o.GetType().GetProperty(name, All).GetValue(o, null);
    }
    static float Num(object o, string name) { return Convert.ToSingle(Get(o, name)); }
    static IEnumerable<object> List(object o, string name) { return ((IEnumerable)Get(o, name)).Cast<object>(); }
    static string Bare(string s) { return new string(s.Where(c => !char.IsWhiteSpace(c) && c != '\u200e' && c != '\u200f' && c != '\u2060').ToArray()); }

    static object Lines(IEnumerable<object> spots, float top) {
        return spots.Select(s => {
            var line = Get(s, "Line");
            return new { t = Bare(string.Concat(List(line, "Parts").Select(p => (string)Get(p, "Text")))),
                y = Num(s, "Y") + top + Num(line, "Before"), x = Num(s, "Right"), b = Num(s, "Y") + top + Num(line, "Before") + Num(line, "Baseline") };
        }).ToArray();
    }
    static int Main(string[] args) {
        var dll = Assembly.LoadFrom(args[0]);
        Func<string, Type> type = n => dll.GetType("Roshem.Word." + n, true);
        var markup = type("WordMarkup");
        var clock = Stopwatch.StartNew();
        object doc = markup.GetMethod("FromFile", All).Invoke(Activator.CreateInstance(markup, true), new object[] { args[1], -1, CancellationToken.None });
        long read = clock.ElapsedMilliseconds;
        var build = type("Book").GetMethods(All).First(m => m.Name == "Build");
        var options = type("PageOptions").GetMethod("Defaults", All).Invoke(null, null);
        Func<object, object> layout = old => {
            // The defaults of the pane: two columns, headings above level 3 across the page.
            var given = new object[] { doc, 2, true, false, 3, true, old, CancellationToken.None, 0, -1, null, null, true, true, options };
            return build.Invoke(null, build.GetParameters().Select((p, i) => i < given.Length ? given[i] : p.DefaultValue).ToArray());
        };
        layout(null);
        clock.Restart(); var book = layout(null); long first = clock.ElapsedMilliseconds;
        // A changed key makes the paragraph in the middle count as edited.
        var items = List(doc, "Items").ToArray();
        var key = items[items.Length / 2].GetType().GetField("Key", All);
        long typed = -1;
        if (key != null && !key.IsInitOnly) {
            var kept = key.GetValue(items[items.Length / 2]);
            key.SetValue(items[items.Length / 2], kept + "#");
            clock.Restart(); layout(book); typed = clock.ElapsedMilliseconds;
            key.SetValue(items[items.Length / 2], kept);
        }
        var export = type("KtavExport").GetConstructors(All)[0].Invoke(new[] { doc, book, CancellationToken.None });
        var ktav = (string)export.GetType().GetMethod("Encode", All).Invoke(export, new object[] { "ניסיון" });
        var pages = List(book, "Pages").ToList();
        var fonts = new SortedSet<string>();
        foreach (var page in pages) foreach (var part in new[] { "Items", "Footer" })
            foreach (var spot in List(page, part)) foreach (var piece in List(Get(spot, "Line"), "Parts")) {
                var face = Get(piece, "Face");
                if (face != null) fonts.Add((string)Get(face, "Name"));
            }
        Directory.CreateDirectory(args[2]);
        var render = type("Book").GetMethod("Render", All);
        clock.Restart();
        int drawn = Math.Min(pages.Count, 30);
        for (int i = 0; i < drawn; i++)
            using (var image = (Bitmap)render.Invoke(book, new object[] { i, true, -1, CancellationToken.None, 1191, 1684 }))
                image.Save(Path.Combine(args[2], "page-" + (i + 1) + ".png"));
        var result = new { ktav, read, ms = first, typed, images = drawn, fonts = fonts.ToArray(),
            memory = Process.GetCurrentProcess().PrivateMemorySize64 / 1048576,
            pages = pages.Select(p => new { body = Lines(List(p, "Items"), 0), notes = Lines(List(p, "Footer"), Num(p, "NoteTop")) }).ToArray() };
        File.WriteAllText(Path.Combine(args[2], "input.json"), new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(result), new UTF8Encoding(false));
        Console.WriteLine(Path.GetFileName(args[1]) + " pages " + pages.Count + " read " + read + " layout " + first + " typed " + typed);
        return 0;
    }
}
