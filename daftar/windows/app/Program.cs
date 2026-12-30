using System;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Uchiha.Daftar
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            ServicePointManager.DefaultConnectionLimit = 8;
            ServicePointManager.Expect100Continue = false;
            bool first;
            using (var only = new Mutex(true, @"Local\" + App.Id, out first))
            {
                /* One window for one book: a second start brings the first one to the front. */
                if (!first) { Native.CallFirst(); return; }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
                Application.ThreadException += (s, e) => App.Log(e.Exception);
                AppDomain.CurrentDomain.UnhandledException += (s, e) => App.Log(e.ExceptionObject as Exception);
                Native.SetCurrentProcessExplicitAppUserModelID(App.Id);
                if (Ready()) Application.Run(new MainWindow());
                GC.KeepAlive(only);
            }
        }

        /* Windows 11 and an updated Windows 10 have it already. */
        static bool Ready()
        {
            try { if (!string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString())) return true; }
            catch (Exception e) { App.Log(e); }
            if (App.Ask("ينقص هذا الكمبيوتر مكوّن من مايكروسوفت اسمه WebView2، والبرنامج لا يفتح بدونه.\n\nاضغط «موافق» لتنزيله من موقع مايكروسوفت، ثبّته، ثم افتح البرنامج من جديد."))
                App.Open("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
            return false;
        }
    }

    /* What this program is called, and where it keeps its things. The trial version has a name and a place of its own. */
    static class App
    {
#if TRY
        public const bool Trial = true;
        public const string Id = "UCHIHA.Daftar.Trial", Title = "دفتر تجريبي", Folder = "Daftar-Trial";
#else
        public const bool Trial = false;
        public const string Id = "UCHIHA.Daftar", Title = "دفتر الديون", Folder = "Daftar";
#endif
        public static readonly string Data = Env("DAFTAR_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "UCHIHA", Folder);

        /* Lets the automatic tests choose places that a person would choose by hand. Only the trial version listens. */
        public static string Env(string name)
        {
            string v = Trial ? Environment.GetEnvironmentVariable(name) : null;
            return string.IsNullOrEmpty(v) ? null : v;
        }

        public static void Open(string address)
        {
            try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(address) { UseShellExecute = true }); }
            catch (Exception e) { Log(e); }
        }

        /* Opens the folder with this file marked in it. */
        public static void Show(string file)
        {
            try { System.Diagnostics.Process.Start("explorer.exe", "/select,\"" + file + "\""); }
            catch (Exception e) { Log(e); }
        }

        public static bool Ask(string text)
        {
            return MessageBox.Show(text, Title, MessageBoxButtons.OKCancel, MessageBoxIcon.Information, MessageBoxDefaultButton.Button1, MessageBoxOptions.RightAlign | MessageBoxOptions.RtlReading) == DialogResult.OK;
        }

        static readonly object gate = new object();
        /* What went wrong, for whoever helps later. Never what the book says. */
        public static void Log(Exception e)
        {
            if (e == null) return;
            lock (gate)
            {
                try
                {
                    Directory.CreateDirectory(Data);
                    string file = Path.Combine(Data, "log.txt");
                    if (File.Exists(file) && new FileInfo(file).Length > 200000) File.Delete(file);
                    File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + e.GetType().Name + ": " + e.Message + "\r\n" + e.StackTrace + "\r\n", Encoding.UTF8);
                }
                catch (Exception) { /* nowhere to write it */ }
            }
        }
    }
}
