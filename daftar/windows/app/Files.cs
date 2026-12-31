using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Uchiha.Daftar
{
    /* Files that leave the program: statements and lists, and the copy that renews itself. */
    sealed class Files
    {
        public const long Largest = 64L * 1024 * 1024;
        const int Days = 7;
        readonly string settings;
        readonly object gate = new object();

        public Files(string settings) { this.settings = settings; }

        /* ---- saving ---- */
        public static string Folder()
        {
            string to = App.Env("DAFTAR_DOWNLOADS") ?? Native.Downloads() ?? Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            return Path.Combine(to, "UCHIHA-Debt-Store");
        }

        /* Saves in Downloads\UCHIHA-Debt-Store. A file of the same name is never written over. */
        public static string Save(string name, byte[] data)
        {
            string safe = Regex.Replace(string.IsNullOrWhiteSpace(name) ? "UCHIHA" : name, "[\\\\/:*?\"<>|\\x00-\\x1f]", "-").Trim(' ', '.'), dir = Folder();
            Directory.CreateDirectory(dir);
            string stem = Path.GetFileNameWithoutExtension(safe), end = Path.GetExtension(safe), file = Path.Combine(dir, safe);
            for (int i = 2; File.Exists(file); i++) file = Path.Combine(dir, stem + " (" + i + ")" + end);
            File.WriteAllBytes(file, data);
            return file;
        }

        /* ---- the copy that renews itself ----
           The owner chooses its place once: the Google Drive folder on this computer, a USB stick, or any other folder.
           Each new copy replaces the one of the same day, and the last seven days stay beside it. */
        Dictionary<string, object> Settings()
        {
            try { return (File.Exists(settings) ? Json.Read(File.ReadAllText(settings, Encoding.UTF8)) : null) ?? new Dictionary<string, object>(); }
            catch (Exception e) { App.Log(e); return new Dictionary<string, object>(); }
        }

        void Keep(Dictionary<string, object> now) { Disk.Write(settings, Encoding.UTF8.GetBytes(Json.Write(now))); }

        public void UseCopy(string file) { lock (gate) Keep(Json.Of("file", file)); }
        public void DropCopy() { lock (gate) Keep(new Dictionary<string, object>()); }

        public string CopyStatus()
        {
            lock (gate)
            {
                var now = Settings();
                string file = now.Text("file");
                return Json.Write(Json.Of("connected", file != "", "place", file == "" ? "" : Place(file), "where", file, "last_at", now.Text("last_at"), "last_error", now.Text("last_error")));
            }
        }

        /* "phone" is what the pages call this same device: a copy there is lost together with it. */
        static string Place(string file)
        {
            try
            {
                if (file.StartsWith(@"\\")) return "cloud";
                var disk = new DriveInfo(Path.GetPathRoot(file));
                if (Regex.IsMatch(file, "Google Drive|GoogleDrive|My Drive|OneDrive|Dropbox", RegexOptions.IgnoreCase) || disk.IsReady && disk.VolumeLabel.IndexOf("Google Drive", StringComparison.OrdinalIgnoreCase) >= 0) return "drive";
                return disk.DriveType == DriveType.Removable || disk.DriveType == DriveType.Network ? "cloud" : "phone";
            }
            catch (Exception) { return "cloud"; }
        }

        public string WriteCopy(string text)
        {
            lock (gate)
            {
                var now = Settings();
                string file = now.Text("file");
                if (file == "") return Json.Failed("NOT_CONNECTED");
                try
                {
                    byte[] data = Encoding.UTF8.GetBytes(text);
                    string dir = Path.GetDirectoryName(file), stem = Path.GetFileNameWithoutExtension(file), end = Path.GetExtension(file);
                    if (!Directory.Exists(dir)) throw new DirectoryNotFoundException("the place of the copy is not there");
                    Disk.Write(file + ".new", data);
                    if (File.Exists(file) && File.GetLastWriteTime(file).Date != DateTime.Today) Disk.Move(file, Path.Combine(dir, stem + File.GetLastWriteTime(file).ToString("-yyyy-MM-dd", CultureInfo.InvariantCulture) + end));
                    Disk.Move(file + ".new", file);
                    foreach (string old in Directory.GetFiles(dir, stem + "-????-??-??" + end).OrderByDescending(f => f, StringComparer.Ordinal).Skip(Days)) File.Delete(old);
                    string at = DateTime.Now.ToString("yyyy-MM-dd'T'HH:mm:sszzz", CultureInfo.InvariantCulture);
                    now["last_at"] = at;
                    now["last_error"] = "";
                    Keep(now);
                    return Json.Write(Json.Of("ok", true, "at", at));
                }
                catch (Exception e)
                {
                    App.Log(e);
                    string why = e is DirectoryNotFoundException ? "المكان غير موجود الآن. هل وحدة التخزين موصولة؟" : "تعذرت الكتابة في المكان المختار";
                    now["last_error"] = why;
                    try { Keep(now); } catch (Exception also) { App.Log(also); }
                    return Json.Failed(why);
                }
            }
        }
    }
}
