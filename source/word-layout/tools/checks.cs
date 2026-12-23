using System;
using System.Reflection;

// Loads a built RoshemWord.dll and runs its checks before the Roshem setup packages it.
class ChecksRunner {
    [STAThread]
    static int Main(string[] args) {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        try {
            var dll = Assembly.LoadFrom(args[0]);
            var watch = System.Diagnostics.Stopwatch.StartNew();
            var result = (string)dll.GetType("Roshem.Word.Checks", true).GetMethod("Run").Invoke(null, null);
            // The two classes Word creates through COM must construct outside Word as well.
            foreach (var name in new[] { "Roshem.Word.Connect", "Roshem.Word.Pane" }) {
                var obj = Activator.CreateInstance(dll.GetType(name, true));
                var disposable = obj as IDisposable;
                if (disposable != null) disposable.Dispose();
            }
            Console.WriteLine(result + " (" + watch.ElapsedMilliseconds + " ms)");
            return 0;
        } catch (Exception e) {
            Console.WriteLine("FAIL: " + e.GetBaseException().Message);
            return 1;
        }
    }
}
