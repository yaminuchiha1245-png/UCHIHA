using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace Uchiha.Daftar
{
    /* What the pages see of this program: one question with up to four texts, and one text back. */
    [ComVisible(true), InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
    public interface IPc { [DispId(1)] string Do(string name, string a, string b, string c, string d); }

    [ComVisible(true), ClassInterface(ClassInterfaceType.None), ComDefaultInterface(typeof(IPc))]
    public sealed class Pc : IPc
    {
        readonly MainWindow window;
        internal Pc(MainWindow window) { this.window = window; }
        public string Do(string name, string a, string b, string c, string d)
        {
            try { return window.Answer(name, a, b, c, d) ?? ""; } catch (Exception e) { App.Log(e); return ""; }
        }
    }

    /* Things done one after the other, away from the window. */
    sealed class Line
    {
        readonly object gate = new object();
        Task last = Task.FromResult(0);
        public void Add(Action work)
        {
            lock (gate) last = last.ContinueWith(t => { try { work(); } catch (Exception e) { App.Log(e); } }, CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default);
        }
        public Task Rest() { lock (gate) return last; }
    }

    /* One window that holds the pages of the program. */
    sealed class MainWindow : Form
    {
        const string Server = "https://jmluqclcwwuldwhaspgz.supabase.co", ServerKey = "sb_publishable_zhOXbcCDipCmq0TGC3kQJA_32IaYRZq";
        const string Host = "daftar.example", Home = "https://" + Host + "/index.html";
        /* The ground of the pages in their dark and in their light look, and the colour of the shop: seen before the pages have opened. */
        static readonly Color Night = Color.FromArgb(16, 21, 27), Day = Color.FromArgb(243, 245, 249);
        Color shop = Color.FromArgb(47, 91, 199);
        bool day;

        readonly Book book;
        readonly Blocks blocks;
        readonly Cloud cloud;
        readonly Service service;
        readonly Live live;
        readonly Files files;
        readonly Line disk = new Line(), desk = new Line();
        readonly SemaphoreSlim net = new SemaphoreSlim(4);
        readonly Dictionary<string, byte[]> pages = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        readonly string bridge;
        NotifyIcon tray;
        CoreWebView2Environment kind;
        WebView2 web;
        CoreWebView2 page;
        bool unreadable;
        int leaving, fallen;

        public MainWindow()
        {
            var keys = new Keys(App.Data);
            book = new Book(Path.Combine(App.Data, "book"), keys);
            blocks = new Blocks(Path.Combine(App.Data, "days"), keys);
            string server = App.Env("DAFTAR_SERVER") ?? Server;
            cloud = new Cloud(server, ServerKey, new Note(Path.Combine(App.Data, "session"), keys));
            service = new Service(server + "/functions/v1/debt-service", ServerKey, Path.Combine(App.Data, "device"), new Note(Path.Combine(App.Data, "service"), keys));
            live = new Live(server, ServerKey, cloud.Access, (type, body) => Call("onCloudRealtimeEvent", Json.Quote(type), Json.Quote(body)));
            cloud.Renewed = live.Token;
            files = new Files(Path.Combine(App.Data, "copy.json"));

            var me = Assembly.GetExecutingAssembly();
            foreach (string name in me.GetManifestResourceNames()) if (name.StartsWith("pages/")) pages[name.Substring(6).Replace('\\', '/')] = Resource(me, name);
            bridge = Encoding.UTF8.GetString(Resource(me, "bridge.js")).TrimStart('\uFEFF');

            Text = App.Title;
            Icon = new Icon(new MemoryStream(Resource(me, "daftar.ico")));
            MinimumSize = new Size(400, 560);
            TakePlace();
            BackColor = day ? Day : Night;
            NetworkChange.NetworkAvailabilityChanged += (s, e) => { if (e.IsAvailable) live.Hurry(); };
            SystemEvents.PowerModeChanged += Woke;
        }

        static byte[] Resource(Assembly from, string name)
        {
            using (Stream s = from.GetManifestResourceStream(name))
            using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
        }

        void Woke(object sender, PowerModeChangedEventArgs e) { if (e.Mode == PowerModes.Resume) live.Hurry(); }

        /* ---- the window ---- */
        string PlaceFile { get { return Path.Combine(App.Data, "window.json"); } }

        void TakePlace()
        {
            StartPosition = FormStartPosition.Manual;
            Rectangle all = Screen.PrimaryScreen.WorkingArea;
            Bounds = new Rectangle(all.X + all.Width / 12, all.Y + all.Height / 14, all.Width * 10 / 12, all.Height * 12 / 14);
            WindowState = FormWindowState.Maximized;
            try
            {
                var was = File.Exists(PlaceFile) ? Json.Read(File.ReadAllText(PlaceFile)) : null;
                if (was == null) return;
                day = was.True("day");
                shop = Shade(was.Text("shop"), shop);
                var at = new Rectangle((int)was.Number("x"), (int)was.Number("y"), (int)was.Number("w"), (int)was.Number("h"));
                /* A screen that is no longer connected must not hide the window. */
                foreach (Screen s in Screen.AllScreens)
                    if (at.Width >= 300 && at.Height >= 300 && Rectangle.Intersect(s.WorkingArea, at).Width > 200 && Rectangle.Intersect(s.WorkingArea, at).Height > 120) { Bounds = at; break; }
                WindowState = was.True("max") ? FormWindowState.Maximized : FormWindowState.Normal;
            }
            catch (Exception e) { App.Log(e); }
        }

        void KeepPlace()
        {
            try
            {
                Rectangle at = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                File.WriteAllText(PlaceFile, Json.Write(Json.Of("x", at.X, "y", at.Y, "w", at.Width, "h", at.Height, "max", WindowState == FormWindowState.Maximized, "day", day, "shop", ColorTranslator.ToHtml(shop))));
            }
            catch (Exception e) { App.Log(e); }
        }

        static Color Shade(string text, Color otherwise)
        {
            int all;
            if (text == null || text.Length != 7 || text[0] != '#' || !int.TryParse(text.Substring(1), System.Globalization.NumberStyles.HexNumber, null, out all)) return otherwise;
            return Color.FromArgb(all >> 16 & 255, all >> 8 & 255, all & 255);
        }

        /* The person chose another look, or another colour for the shop. */
        void Dress(string colour, bool light)
        {
            shop = Shade(colour, shop);
            day = light;
            Native.Title(Handle, shop);
            BackColor = day ? Day : Night;
            if (web != null) web.DefaultBackgroundColor = BackColor;
        }

        protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Native.Title(Handle, shop); }
        protected override async void OnLoad(EventArgs e) { base.OnLoad(e); await OpenPages(); }
        protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (page != null) web.Focus(); }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == Native.ShowMe)
            {
                if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
                Activate();
                Native.SetForegroundWindow(Handle);
            }
            base.WndProc(ref m);
        }

        /* Whatever is not on the disk yet is written before the window goes. */
        protected override async void OnFormClosing(FormClosingEventArgs e)
        {
            base.OnFormClosing(e);
            if (leaving == 2 || e.Cancel) return;
            if (leaving == 1) { e.Cancel = true; return; }
            leaving = 1;
            KeepPlace();
            if (e.CloseReason == CloseReason.WindowsShutDown)
            {
                Task last = Farewell();
                for (DateTime end = DateTime.UtcNow.AddSeconds(4); !last.IsCompleted && DateTime.UtcNow < end; Thread.Sleep(5)) Application.DoEvents();
                leaving = 2;
                return;
            }
            e.Cancel = true;
            Hide();
            await Farewell();
            leaving = 2;
            Close();
        }

        async Task Farewell()
        {
            try
            {
                if (page != null) await Task.WhenAny(page.ExecuteScriptAsync("window.__leave && window.__leave()"), Task.Delay(3000));
            }
            catch (Exception e) { App.Log(e); }
            live.Stop();
            await Task.WhenAny(Task.WhenAll(disk.Rest(), desk.Rest()), Task.Delay(6000));
        }

        protected override void Dispose(bool all)
        {
            if (all)
            {
                SystemEvents.PowerModeChanged -= Woke;
                if (tray != null) tray.Dispose();
                if (web != null) web.Dispose();
            }
            base.Dispose(all);
        }

        /* ---- the pages ---- */
        async Task OpenPages()
        {
            try
            {
                if (kind == null) kind = await CoreWebView2Environment.CreateAsync(null, Path.Combine(App.Data, "web"), new CoreWebView2EnvironmentOptions(null, "ar"));
                var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = day ? Day : Night, AllowExternalDrop = false };
                Controls.Add(view);
                await view.EnsureCoreWebView2Async(kind);
                web = view;
                page = view.CoreWebView2;
                CoreWebView2Settings s = page.Settings;
                s.AreDevToolsEnabled = App.Trial;
                s.AreBrowserAcceleratorKeysEnabled = false;
                s.IsZoomControlEnabled = false;
                s.IsPinchZoomEnabled = false;
                s.IsSwipeNavigationEnabled = false;
                s.IsStatusBarEnabled = false;
                s.IsBuiltInErrorPageEnabled = false;
                s.IsGeneralAutofillEnabled = false;
                s.IsPasswordAutosaveEnabled = false;
                s.AreDefaultScriptDialogsEnabled = false;
                page.AddHostObjectToScript("pc", new Pc(this));
                await page.AddScriptToExecuteOnDocumentCreatedAsync(bridge);
                /* Every address is answered from inside this program. The pages themselves reach nothing else. */
                page.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                page.WebResourceRequested += Serve;
                page.NavigationStarting += (o, e) => { if (!e.Uri.StartsWith("https://" + Host + "/", StringComparison.Ordinal)) { e.Cancel = true; Outside(e.Uri); } };
                page.NewWindowRequested += (o, e) => { e.Handled = true; Outside(e.Uri); };
                page.PermissionRequested += (o, e) => e.State = CoreWebView2PermissionState.Deny;
                page.DownloadStarting += (o, e) => e.Cancel = true;
                page.ContextMenuRequested += RightClick;
                page.ProcessFailed += Fell;
                page.Navigate(Home);
                view.Focus();
            }
            catch (Exception e)
            {
                App.Log(e);
                App.Ask("تعذر فتح البرنامج. أعد تشغيل الكمبيوتر ثم جرّب من جديد. دفترك محفوظ كما هو.\n\n" + e.Message);
                leaving = 2;
                Close();
            }
        }

        void Serve(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            var at = new Uri(e.Request.Uri);
            byte[] data = null;
            string name = at.AbsolutePath.TrimStart('/');
            if (at.Scheme == "https" && at.Host == Host) pages.TryGetValue(name, out data);
            e.Response = data == null ? kind.CreateWebResourceResponse(null, 404, "Not Found", "")
                : kind.CreateWebResourceResponse(new MemoryStream(data, false), 200, "OK", "Content-Type: " + Kind(name) + "\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-cache");
        }

        static string Kind(string name)
        {
            switch (Path.GetExtension(name))
            {
                case ".html": return "text/html; charset=utf-8";
                case ".js": return "text/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".webp": return "image/webp";
                case ".png": return "image/png";
                case ".woff2": return "font/woff2";
                case ".ttf": return "font/ttf";
                case ".json": return "application/json";
                default: return "application/octet-stream";
            }
        }

        /* A right click offers cutting and pasting where something is written, and nothing elsewhere. */
        void RightClick(object sender, CoreWebView2ContextMenuRequestedEventArgs e)
        {
            var keep = new HashSet<string> { "undo", "redo", "cut", "copy", "paste", "selectAll" };
            for (int i = e.MenuItems.Count - 1; i >= 0; i--) if (!keep.Contains(e.MenuItems[i].Name)) e.MenuItems.RemoveAt(i);
            if (!e.ContextMenuTarget.IsEditable && !e.ContextMenuTarget.HasSelection || e.MenuItems.Count == 0) e.Handled = true;
        }

        void Fell(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            App.Log(new Exception("web process: " + e.ProcessFailedKind + " " + e.Reason));
            if (leaving > 0 || ++fallen > 5) return;
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                BeginInvoke((Action)(async () =>
                {
                    WebView2 old = web;
                    web = null; page = null; kind = null;
                    if (old != null) { Controls.Remove(old); old.Dispose(); }
                    await OpenPages();
                }));
            else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && page != null) page.Reload();
        }

        /* Web addresses open in the person's own browser, WhatsApp among them. A number to call is copied: a computer does not call. */
        void Outside(string address)
        {
            if (address.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) { if (App.Env("DAFTAR_QUIET") == null) App.Open(address); }
            else if (address.StartsWith("tel:", StringComparison.OrdinalIgnoreCase)) { Copy(Uri.UnescapeDataString(address.Substring(4))); Toast("نُسخ الرقم", false); }
        }

        /* ---- between the window and the pages ---- */
        void Ui(Action work)
        {
            if (IsDisposed || !IsHandleCreated) return;
            try { if (InvokeRequired) BeginInvoke(work); else work(); } catch (InvalidOperationException) { /* it has just closed */ }
        }

        /* Calls a function of the page. What it is given is JSON already. */
        void Call(string function, params string[] values)
        {
            string message = "{\"f\":" + Json.Quote(function) + ",\"a\":[" + string.Join(",", values) + "]}";
            Ui(() =>
            {
                if (page == null) return;
                try { page.PostWebMessageAsJson(message); }
                catch (ArgumentException) when (values.Length == 2) { page.PostWebMessageAsJson("{\"f\":" + Json.Quote(function) + ",\"a\":[" + values[0] + "," + Json.Failed("bad answer") + "]}"); }
                catch (Exception e) { App.Log(e); }
            });
        }

        void Toast(string text, bool bad) { Call("toast", Json.Quote(text), bad ? "{\"bad\":true,\"long\":true}" : "{\"good\":true}"); }

        /* Up to four questions to the server at once. */
        void Ask(string function, string id, Func<string> work)
        {
            Task.Run(async () =>
            {
                await net.WaitAsync();
                string answer;
                try { answer = work(); } catch (Exception e) { answer = Json.Failed(e.Message); } finally { net.Release(); }
                if (id == null) Call(function, answer); else Call(function, Json.Quote(id), answer);
            });
        }

        static string Yes(bool v) { return v ? "1" : ""; }

        internal string Answer(string name, string a, string b, string c, string d)
        {
            switch (name)
            {
                case "load": return OpenBook();
                case "save": return Yes(SaveBook(a));
                case "restore": return Yes(ReplaceBook(a));
                case "pin": return Pin.Hash(a);
                case "blockSave": return Yes(blocks.Save(a, b));
                case "blockLoad": return blocks.Load(a);
                case "blockList": return blocks.List();
                case "blockClear": return Yes(blocks.Clear());

                case "cloudStatus": return cloud.Status();
                case "cloudAuth": Ask("onCloudNativeResult", d, () => cloud.Sign(a, b, c)); return "";
                case "cloudRequest": Ask("onCloudNativeResult", d, () => cloud.Request(a, b, c)); return "";
                case "liveStart": live.Start(a, b == "pos"); return "";
                case "liveStop": live.Stop(); return "";
                case "serviceStatus": return service.Status();
                case "serviceRequest":
                    desk.Add(() =>
                    {
                        string answer;
                        try { answer = service.Request(a, b); } catch (Exception e) { App.Log(e); answer = Json.Failed("SERVICE_UNAVAILABLE"); }
                        Call("onDebtServiceResult", Json.Quote(c), answer);
                    });
                    return "";
                case "rates": Ask("onNativeRates", null, Rates.Get); return "";

                case "file": { byte[] data = Convert.FromBase64String(a); Export(b, c, data); return ""; }
                case "csv": Export(b, "text/csv", Encoding.UTF8.GetBytes("\uFEFF" + a)); return "";
                case "backup": Export(b, "application/json", Encoding.UTF8.GetBytes(a)); return "";
                case "pickBackup": BeginInvoke((Action)PickBackup); return "";
                case "copyStatus": return files.CopyStatus();
                case "copyPick": BeginInvoke((Action)PickCopy); return "";
                case "copyDrop": files.DropCopy(); return "";
                case "copyWrite": disk.Add(() => Call("onNativeDriveBackupResult", files.WriteCopy(a))); return "";

                case "tint": BeginInvoke((Action)(() => Dress(a, b == "1"))); return "";
                case "notice": Notice(a, b); return "";
                case "copy": Copy(a); Toast("نُسخ", false); return "";
                case "shareText": Copy(b); Toast("نُسخ النص. الصقه حيث تريد", false); return "";
                case "printers": return Printer.List();
                case "print":
                    desk.Add(() =>
                    {
                        string why;
                        try { int mm; why = Printer.Print(Convert.FromBase64String(a), b, int.TryParse(c, out mm) && mm > 30 && mm < 300 ? mm : 80); }
                        catch (Exception e) { App.Log(e); why = "تعذرت الطباعة."; }
                        Call("onPrinted", why == null ? "true" : "false", Json.Quote(why));
                    });
                    return "";
                default: return "";
            }
        }

        /* ---- the book ---- */
        string OpenBook()
        {
            try
            {
                string text = book.Load();
                if (book.FellBack) Toast("استُرجعت آخر نسخة سليمة من الدفتر", false);
                return text ?? "";
            }
            catch (Unreadable) { unreadable = true; return "{\"__read_error\":true}"; }
        }

        bool SaveBook(string text)
        {
            if (unreadable || text == null || !text.StartsWith("{")) return false;
            try { book.Save(text); return true; } catch (Exception e) { App.Log(e); return false; }
        }

        /* The owner chose to replace the book. What was there is set aside first. */
        bool ReplaceBook(string text)
        {
            try
            {
                var incoming = Json.Read(text);
                foreach (string part in new[] { "clients", "entries", "accounts" }) if (incoming.List(part) == null) return false;
                if (!incoming.True("setupDone")) return false;
                book.Checkpoint("before-restore");
                book.Save(text);
                unreadable = false;
                return true;
            }
            catch (Exception e) { App.Log(e); return false; }
        }

        /* ---- files ---- */
        void Export(string name, string mime, byte[] data)
        {
            disk.Add(() =>
            {
                string file;
                try { file = Files.Save(name, data); }
                catch (Exception e) { App.Log(e); Toast("تعذر حفظ الملف. تأكد من وجود مساحة على القرص", true); return; }
                Ui(() =>
                {
                    bool quiet = App.Env("DAFTAR_QUIET") != null;
                    /* A picture is made to be sent: it is ready to paste into WhatsApp. A statement opens, to be read or printed. */
                    if (mime == "image/png")
                    {
                        try { using (var m = new MemoryStream(data)) using (var picture = Image.FromStream(m)) Clipboard.SetImage(picture); Toast("نُسخت الصورة وحُفظت في التنزيلات. الصقها في واتساب بـ Ctrl+V", false); }
                        catch (Exception e) { App.Log(e); Toast("حُفظت الصورة في التنزيلات", false); }
                    }
                    else if (mime == "application/json") { if (!quiet) App.Show(file); Toast("حُفظت النسخة في التنزيلات", false); }
                    else { if (!quiet) App.Open(file); Toast("حُفظ الملف في التنزيلات", false); }
                });
            });
        }

        void PickBackup()
        {
            string file = App.Env("DAFTAR_OPEN");
            if (file == null)
                using (var ask = new OpenFileDialog { Title = "اختر ملف النسخة", Filter = "نسخة الدفتر (*.json)|*.json|كل الملفات (*.*)|*.*", CheckFileExists = true })
                    if (ask.ShowDialog(this) == DialogResult.OK) file = ask.FileName;
            if (file == null) { Call("onNativeBackupCancelled"); return; }
            disk.Add(() =>
            {
                try
                {
                    if (new FileInfo(file).Length > Files.Largest) throw new IOException("too large");
                    Call("onNativeBackupPicked", Json.Quote(File.ReadAllText(file, Encoding.UTF8)));
                }
                catch (Exception e) { App.Log(e); Toast("تعذرت قراءة الملف", true); Call("onNativeBackupCancelled"); }
            });
        }

        void PickCopy()
        {
            string file = App.Env("DAFTAR_COPY");
            if (file == null)
                using (var ask = new SaveFileDialog { Title = "اختر مكان النسخة: مجلد Google Drive أو ذاكرة خارجية", FileName = "UCHIHA-نسخة-الدفتر.json", Filter = "نسخة الدفتر (*.json)|*.json", OverwritePrompt = false, AddExtension = true, DefaultExt = "json" })
                    if (ask.ShowDialog(this) == DialogResult.OK) file = ask.FileName;
            if (file != null) files.UseCopy(file);
            Call("onNativeDriveFolderSelected", file == null ? "false" : "true");
        }

        /* ---- the computer ---- */
        void Copy(string text)
        {
            if (string.IsNullOrEmpty(text)) return;
            try { Clipboard.SetDataObject(text, true, 6, 60); } catch (Exception e) { App.Log(e); }
        }

        void Notice(string title, string body)
        {
            if (tray == null)
            {
                tray = new NotifyIcon { Icon = Icon, Text = App.Title };
                tray.BalloonTipClosed += (s, e) => tray.Visible = false;
                tray.BalloonTipClicked += (s, e) => { tray.Visible = false; if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); };
            }
            tray.Visible = true;
            tray.ShowBalloonTip(6000, string.IsNullOrEmpty(title) ? App.Title : title, string.IsNullOrEmpty(body) ? " " : body, ToolTipIcon.None);
        }
    }
}
