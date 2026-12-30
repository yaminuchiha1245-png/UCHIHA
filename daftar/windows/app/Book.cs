using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Uchiha.Daftar
{
    static class Disk
    {
        public static void Write(string file, byte[] data)
        {
            using (var f = new FileStream(file, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16, FileOptions.WriteThrough))
            {
                f.Write(data, 0, data.Length);
                f.Flush(true);
            }
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool MoveFileEx(string from, string to, int how);

        /* One name changes in one step, so there is never a moment without a file. A virus scanner may hold a new file
           for a moment, so this is tried again for up to a second. */
        public static void Move(string from, string to)
        {
            for (int i = 0; !MoveFileEx(from, to, 1 | 8); i++)
            {
                int why = Marshal.GetLastWin32Error();
                if (i == 7 || why != 5 && why != 32 && why != 33) throw new IOException("cannot rename: " + why);
                Thread.Sleep(8 << i);
            }
        }
    }

    /* One small thing kept between runs, locked like the book. */
    sealed class Note
    {
        readonly string file;
        readonly Keys keys;
        public Note(string file, Keys keys) { this.file = file; this.keys = keys; }

        public string Read()
        {
            try { return File.Exists(file) ? keys.Open(File.ReadAllBytes(file)) : null; } catch (Exception e) { App.Log(e); return null; }
        }

        public void Write(string text)
        {
            if (text == null) { File.Delete(file); return; }
            Disk.Write(file + ".new", keys.Seal(text));
            Disk.Move(file + ".new", file);
        }
    }

    /* The key everything here is locked with. Windows binds it to this computer, so files that are copied away open nowhere else. */
    sealed class Keys
    {
        static readonly byte[] Mark = { (byte)'U', (byte)'D', (byte)'W', (byte)'1' }, Salt = Encoding.UTF8.GetBytes("UCHIHA-DAFTAR-PC-v1");
        readonly byte[] hide = new byte[32], sign = new byte[32];

        public Keys(string dir)
        {
            Directory.CreateDirectory(dir);
            string one = Path.Combine(dir, "key"), two = Path.Combine(dir, "key-copy");
            byte[] both = Read(one) ?? Read(two);
            if (both == null)
            {
                /* A key that no longer opens is set aside, never written over. */
                foreach (string f in new[] { one, two }) if (File.Exists(f)) Disk.Move(f, f + "-" + DateTime.UtcNow.Ticks);
                both = new byte[64];
                using (var r = RandomNumberGenerator.Create()) r.GetBytes(both);
            }
            if (!File.Exists(one) || !File.Exists(two))
            {
                byte[] safe = ProtectedData.Protect(both, Salt, DataProtectionScope.LocalMachine);
                foreach (string f in new[] { one, two }) if (!File.Exists(f)) Disk.Write(f, safe);
            }
            Buffer.BlockCopy(both, 0, hide, 0, 32);
            Buffer.BlockCopy(both, 32, sign, 0, 32);
        }

        static byte[] Read(string file)
        {
            try
            {
                byte[] both = File.Exists(file) ? ProtectedData.Unprotect(File.ReadAllBytes(file), Salt, DataProtectionScope.LocalMachine) : null;
                return both != null && both.Length == 64 ? both : null;
            }
            catch (Exception e) { App.Log(e); return null; }
        }

        static Aes Cipher(byte[] key, byte[] iv)
        {
            var aes = new AesCryptoServiceProvider { KeySize = 256, Mode = CipherMode.CBC, Padding = PaddingMode.PKCS7, Key = key };
            if (iv != null) aes.IV = iv; else aes.GenerateIV();
            return aes;
        }

        /* mark | iv | compressed, encrypted text | seal over all of it */
        public byte[] Seal(string text)
        {
            byte[] small;
            using (var made = new MemoryStream())
            {
                using (var zip = new DeflateStream(made, CompressionLevel.Fastest, true)) { byte[] plain = Encoding.UTF8.GetBytes(text); zip.Write(plain, 0, plain.Length); }
                small = made.ToArray();
            }
            using (var aes = Cipher(hide, null))
            using (var lid = aes.CreateEncryptor())
            using (var seal = new HMACSHA256(sign))
            {
                byte[] closed = lid.TransformFinalBlock(small, 0, small.Length), data = new byte[Mark.Length + 16 + closed.Length + 32];
                Buffer.BlockCopy(Mark, 0, data, 0, Mark.Length);
                Buffer.BlockCopy(aes.IV, 0, data, Mark.Length, 16);
                Buffer.BlockCopy(closed, 0, data, Mark.Length + 16, closed.Length);
                Buffer.BlockCopy(seal.ComputeHash(data, 0, data.Length - 32), 0, data, data.Length - 32, 32);
                return data;
            }
        }

        public string Open(byte[] data)
        {
            int start = Mark.Length + 16;
            if (data.Length < start + 16 + 32) throw new IOException("cut short");
            for (int i = 0; i < Mark.Length; i++) if (data[i] != Mark[i]) throw new IOException("not a book");
            using (var seal = new HMACSHA256(sign))
            {
                byte[] right = seal.ComputeHash(data, 0, data.Length - 32);
                int wrong = 0;
                for (int i = 0; i < 32; i++) wrong |= right[i] ^ data[data.Length - 32 + i];
                if (wrong != 0) throw new IOException("changed or from another computer");
            }
            byte[] iv = new byte[16];
            Buffer.BlockCopy(data, Mark.Length, iv, 0, 16);
            using (var aes = Cipher(hide, iv))
            using (var lid = aes.CreateDecryptor())
            using (var small = new MemoryStream(lid.TransformFinalBlock(data, start, data.Length - 32 - start)))
            using (var zip = new DeflateStream(small, CompressionMode.Decompress))
            using (var read = new StreamReader(zip, Encoding.UTF8)) return read.ReadToEnd();
        }
    }

    /* Files exist but none of them opens. Nothing may be written over them until the owner restores a copy. */
    sealed class Unreadable : IOException { public Unreadable() : base("saved book is unreadable") { } }

    /* The shop's book. A save writes a new file and swaps it in; the three saves before it stay beside it. */
    sealed class Book
    {
        const int Keep = 3;
        readonly string dir;
        readonly Keys keys;

        public Book(string dir, Keys keys) { this.dir = dir; this.keys = keys; }

        string Slot(int n) { return Path.Combine(dir, n == 0 ? "book" : "book-" + n); }
        string Fresh { get { return Path.Combine(dir, "book-new"); } }
        /* The last load had to fall back to an earlier save. */
        public bool FellBack { get; private set; }
        public bool Used() { return File.Exists(Fresh) || Enumerable.Range(0, Keep + 1).Any(i => File.Exists(Slot(i))); }

        public void Save(string text)
        {
            byte[] data = keys.Seal(text);
            Directory.CreateDirectory(dir);
            Disk.Write(Fresh, data);
            for (int i = Keep; i > 0; i--) if (File.Exists(Slot(i - 1))) Disk.Move(Slot(i - 1), Slot(i));
            Disk.Move(Fresh, Slot(0));
        }

        /* The newest save that opens, or null when nothing was ever saved here. */
        public string Load()
        {
            FellBack = false;
            bool any = false;
            for (int i = 0; i <= Keep; i++)
            {
                /* A computer that lost its power between the two renames has its newest save under the temporary name. */
                string file = i == 0 && !File.Exists(Slot(0)) ? Fresh : Slot(i);
                if (!File.Exists(file)) continue;
                try { string text = keys.Open(File.ReadAllBytes(file)); FellBack = any; return text; }
                catch (Exception e) { App.Log(e); any = true; }
            }
            if (any) throw new Unreadable();
            return null;
        }

        /* A copy of the current save that later saves do not push out. The last three are kept. */
        public void Checkpoint(string name)
        {
            if (!File.Exists(Slot(0))) return;
            File.Copy(Slot(0), Path.Combine(dir, name + "-" + DateTime.UtcNow.Ticks));
            foreach (string old in Directory.GetFiles(dir, name + "-*").OrderByDescending(f => f, StringComparer.Ordinal).Skip(Keep)) File.Delete(old);
        }
    }

    /* The small files beside the book: one for each day of sales, one for the shelves, one for the open basket. */
    sealed class Blocks
    {
        const string Old = ".old", New = ".new";
        readonly string dir;
        readonly Keys keys;

        public Blocks(string dir, Keys keys) { this.dir = dir; this.keys = keys; }

        static bool Named(string name) { return name != null && Regex.IsMatch(name, "^[a-z0-9-]{1,40}$"); }

        public bool Save(string name, string text)
        {
            if (!Named(name) || text == null) return false;
            try
            {
                Directory.CreateDirectory(dir);
                string now = Path.Combine(dir, name);
                Disk.Write(now + New, keys.Seal(text));
                if (File.Exists(now)) Disk.Move(now, now + Old);
                Disk.Move(now + New, now);
                return true;
            }
            catch (Exception e) { App.Log(e); return false; }
        }

        /* Empty when there is no such file, or when neither it nor the one before it opens. */
        public string Load(string name)
        {
            if (!Named(name)) return "";
            foreach (string end in new[] { "", New, Old })
            {
                string file = Path.Combine(dir, name + end);
                if (!File.Exists(file)) continue;
                try { return keys.Open(File.ReadAllBytes(file)); } catch (Exception e) { App.Log(e); }
            }
            return "";
        }

        public string List()
        {
            if (!Directory.Exists(dir)) return "[]";
            var names = new SortedSet<string>(StringComparer.Ordinal);
            foreach (string path in Directory.GetFiles(dir))
            {
                string file = Path.GetFileName(path), name = file.EndsWith(Old) || file.EndsWith(New) ? file.Substring(0, file.Length - 4) : file;
                if (Named(name)) names.Add(name);
            }
            return Json.Write(names.ToArray());
        }

        /* Another book takes the place of this one. What was here is kept once more, out of the way. */
        public bool Clear()
        {
            try
            {
                string before = dir + "-before";
                if (!Directory.Exists(dir)) return true;
                if (Directory.Exists(before)) Directory.Delete(before, true);
                for (int i = 0; ; i++)
                {
                    try { Directory.Move(dir, before); return true; } catch (IOException) { if (i == 7) throw; Thread.Sleep(8 << i); }
                }
            }
            catch (Exception e) { App.Log(e); return false; }
        }
    }

    /* What is stored in place of the lock code: the same as on the phone, so a copy made there opens here with the same code. */
    static class Pin
    {
        const int Rounds = 60000;
        [DllImport("bcrypt.dll", CharSet = CharSet.Unicode)] static extern int BCryptOpenAlgorithmProvider(out IntPtr handle, string name, string maker, uint flags);
        [DllImport("bcrypt.dll")] static extern int BCryptCloseAlgorithmProvider(IntPtr handle, uint flags);
        [DllImport("bcrypt.dll")] static extern int BCryptDeriveKeyPBKDF2(IntPtr handle, byte[] secret, int secretSize, byte[] salt, int saltSize, ulong rounds, byte[] made, int madeSize, uint flags);

        public static string Hash(string pin)
        {
            byte[] secret = Encoding.UTF8.GetBytes(pin ?? ""), salt = Encoding.UTF8.GetBytes("UCHIHA-DEBT-STORE-PIN-v2");
            return "v2$" + Convert.ToBase64String(Fast(secret, salt) ?? Slow(secret, salt));
        }

        static byte[] Fast(byte[] secret, byte[] salt)
        {
            IntPtr sha = IntPtr.Zero;
            try
            {
                if (BCryptOpenAlgorithmProvider(out sha, "SHA256", null, 8) != 0) return null;
                byte[] made = new byte[32];
                return BCryptDeriveKeyPBKDF2(sha, secret, secret.Length, salt, salt.Length, Rounds, made, made.Length, 0) == 0 ? made : null;
            }
            catch (Exception) { return null; }
            finally { if (sha != IntPtr.Zero) BCryptCloseAlgorithmProvider(sha, 0); }
        }

        public static byte[] Slow(byte[] secret, byte[] salt)
        {
            using (var mac = new HMACSHA256(secret))
            {
                byte[] step = mac.ComputeHash(salt.Concat(new byte[] { 0, 0, 0, 1 }).ToArray()), sum = (byte[])step.Clone();
                for (int i = 1; i < Rounds; i++) { step = mac.ComputeHash(step); for (int k = 0; k < 32; k++) sum[k] ^= step[k]; }
                return sum;
            }
        }
    }
}
