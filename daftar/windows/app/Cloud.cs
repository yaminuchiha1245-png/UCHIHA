using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Uchiha.Daftar
{
    struct Reply
    {
        public int Code;
        public string Text;
        public bool Ok { get { return Code >= 200 && Code < 300; } }
    }

    static class Net
    {
        static readonly HttpClient http = new HttpClient(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate, AllowAutoRedirect = false, UseCookies = false }) { Timeout = Timeout.InfiniteTimeSpan };

        /* Asked from a thread of its own, never from the window's. The headers come as name, value, name, value. */
        public static Reply Send(string method, string address, string body, int seconds, params string[] headers)
        {
            using (var ask = new HttpRequestMessage(new HttpMethod(method), address))
            using (var end = new CancellationTokenSource(seconds * 1000))
            {
                ask.Headers.TryAddWithoutValidation("Accept", "application/json");
                for (int i = 0; i + 1 < headers.Length; i += 2) if (!string.IsNullOrEmpty(headers[i + 1])) ask.Headers.TryAddWithoutValidation(headers[i], headers[i + 1]);
                if (method != "GET") ask.Content = new StringContent(body ?? "", Encoding.UTF8, "application/json");
                try
                {
                    using (HttpResponseMessage got = http.SendAsync(ask, HttpCompletionOption.ResponseContentRead, end.Token).GetAwaiter().GetResult())
                        return new Reply { Code = (int)got.StatusCode, Text = Encoding.UTF8.GetString(got.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()).Trim() };
                }
                catch (OperationCanceledException) { throw new IOException("TIMEOUT"); }
                catch (HttpRequestException e) { throw new IOException("cannot connect: " + (e.InnerException ?? e).Message); }
            }
        }
    }

    /* The shared shop on Supabase: signing in, and the few tables this program may touch. Several requests may run at once;
       an ended session is renewed once for all of them. */
    sealed class Cloud
    {
        static readonly HashSet<string> Paths = new HashSet<string>
        {
            "/rest/v1/stores", "/rest/v1/store_members", "/rest/v1/customers", "/rest/v1/transactions",
            "/rest/v1/products", "/rest/v1/invoices", "/rest/v1/invoice_items", "/rest/v1/whatsapp_notifications",
            "/rest/v1/pos_sales", "/rest/v1/pos_moves", "/rest/v1/pos_cash", "/rest/v1/pos_stock",
            "/rest/v1/rpc/debt_record_payment_v195", "/rest/v1/rpc/debt_record_payment_v196", "/rest/v1/rpc/debt_convert_v196", "/rest/v1/rpc/debt_relabel_v198",
            "/rest/v1/rpc/create_store", "/rest/v1/rpc/join_store",
            "/functions/v1/send-whatsapp"
        };
        readonly string server, key;
        readonly Note memory;
        readonly object gate = new object(), renewing = new object();
        Dictionary<string, object> session;
        bool loaded;
        /* Hears about each renewed token. */
        public Action<string> Renewed;

        public Cloud(string server, string key, Note memory) { this.server = server; this.key = key; this.memory = memory; }

        static long Now() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds; }

        Dictionary<string, object> Session()
        {
            lock (gate)
            {
                if (!loaded) { loaded = true; session = Json.Read(memory.Read()); }
                return session;
            }
        }

        void Keep(Dictionary<string, object> fresh)
        {
            /* Counted from this computer's own clock, which may be wrong but moves at the right speed. */
            double lasts = fresh.Number("expires_in");
            fresh["ends_here"] = Now() + (long)(lasts > 0 ? lasts : 3600);
            lock (gate) { session = fresh; loaded = true; }
            memory.Write(Json.Write(fresh));
        }

        public string Status()
        {
            var now = Session();
            var user = now.Child("user");
            return Json.Write(now == null ? Json.Of("signedIn", false) : Json.Of("signedIn", true, "userId", user.Text("id"), "email", user.Text("email")));
        }

        public string Sign(string action, string email, string password)
        {
            string path = action == "signup" ? "/auth/v1/signup" : action == "signin" ? "/auth/v1/token?grant_type=password" : null;
            if (path == null) throw new IOException("unsupported auth action");
            string mail = (email ?? "").Trim();
            Reply answer = Http("POST", path, Json.Write(Json.Of("email", mail, "password", password ?? "")), null, false);
            if (!answer.Ok) return Shape(answer);
            var data = Json.Read(answer.Text) ?? new Dictionary<string, object>();
            bool inside = data.Text("access_token") != "";
            if (inside) Keep(data);
            var user = data.Child("user");
            var made = Json.Of("ok", true, "signedIn", inside, "userId", user.Text("id"), "email", user == null || user.Text("email") == "" ? mail : user.Text("email"));
            if (!inside) made["needsEmailConfirmation"] = true;
            return Json.Write(made);
        }

        /* A token that is good for at least the next minute and a half. */
        public string Access()
        {
            var now = Session();
            if (now == null) throw new IOException("not signed in");
            string access = now.Text("access_token");
            double ends = now.Number("ends_here");
            return access == "" || ends > 0 && Now() > ends - 90 ? Renew(access) : access;
        }

        /* Renews the session unless another request has just done it; "used" is the token that no longer works. */
        string Renew(string used)
        {
            lock (renewing)
            {
                var now = Session();
                if (now == null) throw new IOException("not signed in");
                string current = now.Text("access_token");
                if (current != "" && current != used) return current;
                string token = now.Text("refresh_token");
                if (token == "") throw new IOException("missing refresh token");
                Reply answer = Http("POST", "/auth/v1/token?grant_type=refresh_token", Json.Write(Json.Of("refresh_token", token)), null, false);
                /* Only a clear refusal means signing in again. A busy server is a connection problem like any other. */
                if (!answer.Ok) throw new IOException(answer.Code >= 400 && answer.Code < 500 && answer.Code != 408 && answer.Code != 429 ? "session refresh failed" : "server is busy");
                var data = Json.Read(answer.Text);
                if (data.Text("access_token") == "") throw new IOException("server is busy");
                if (!data.ContainsKey("user") && now.ContainsKey("user")) data["user"] = now["user"];
                Keep(data);
                string fresh = data.Text("access_token");
                Renewed?.Invoke(fresh);
                return fresh;
            }
        }

        public string Request(string method, string path, string body)
        {
            if (path == null || !Paths.Contains(path.Split(new[] { '?' }, 2)[0])) throw new IOException("cloud path not allowed");
            if (method != "GET" && method != "POST" && method != "PATCH") throw new IOException("cloud method not allowed");
            bool write = method != "GET";
            string access = Access();
            Reply answer = Http(method, path, body, access, write);
            return Shape(answer.Code == 401 ? Http(method, path, body, Renew(access), write) : answer);
        }

        Reply Http(string method, string path, string body, string access, bool write)
        {
            return Net.Send(method, server + path, body, 40, "apikey", key, "Authorization", access == null ? null : "Bearer " + access, "Prefer", write ? "resolution=merge-duplicates,return=representation" : null);
        }

        /* The server's own text goes on as it came; the window refuses it as a whole if it is not proper JSON. */
        static string Shape(Reply r)
        {
            string data = r.Text == "" ? "null" : r.Text[0] == '[' || r.Text[0] == '{' ? r.Text : Json.Quote(r.Text);
            return "{\"ok\":" + (r.Ok ? "true" : "false") + ",\"status\":" + r.Code + ",\"data\":" + data + "}";
        }
    }

    /* Activation and the company's service. Its token stays here and never enters a copy of the book. */
    sealed class Service
    {
        static readonly HashSet<string> Allowed = new HashSet<string>
        {
            "activate", "status", "consent", "backup", "backups", "download",
            "owner_create", "owner_list", "owner_backups", "owner_download", "owner_set_active", "owner_reset_device", "owner_audit"
        };
        readonly string address, key, idFile;
        readonly Note memory;
        readonly object gate = new object();

        public Service(string address, string key, string idFile, Note memory) { this.address = address; this.key = key; this.idFile = idFile; this.memory = memory; }

        string Device()
        {
            lock (gate)
            {
                string id = File.Exists(idFile) ? File.ReadAllText(idFile).Trim() : "";
                Guid ok;
                if (Guid.TryParse(id, out ok)) return id;
                id = Guid.NewGuid().ToString();
                Disk.Write(idFile, Encoding.ASCII.GetBytes(id));
                return id;
            }
        }

        Dictionary<string, object> Session() { lock (gate) return Json.Read(memory.Read()) ?? new Dictionary<string, object>(); }
        void Keep(Dictionary<string, object> session) { lock (gate) memory.Write(Json.Write(session)); }

        public string Status()
        {
            var now = Session().Child("status") ?? new Dictionary<string, object>();
            now["available"] = true;
            now["test"] = App.Trial;
            return Json.Write(now);
        }

        public string Request(string action, string values)
        {
            if (!Allowed.Contains(action)) throw new IOException("INVALID_ACTION");
            var args = Json.Read(values) ?? new Dictionary<string, object>();
            var saved = Session();
            string token = saved.Text("token");
            if (action != "activate" && token == "") return Json.Failed("SESSION_REQUIRED");
            if (action == "activate") args["device_label"] = "Windows " + Environment.MachineName;
            string body = Json.Write(Json.Of("action", action, "device_id", Device(), "args", args));
            if (Encoding.UTF8.GetByteCount(body) > 6 * 1024 * 1024) return Json.Failed("BODY_TOO_LARGE");
            Reply answer = Net.Send("POST", address, body, 50, "apikey", key, "x-uchiha-session", action == "activate" ? null : token);
            var result = Json.Read(answer.Text);
            if (result == null) return Json.Failed("SERVICE_UNAVAILABLE");
            if (result.True("ok"))
            {
                if (action == "activate")
                {
                    string fresh = result.Text("session_token");
                    if (!Regex.IsMatch(fresh, "^[a-f0-9]{64}$")) return Json.Failed("SERVICE_UNAVAILABLE");
                    result.Remove("session_token");
                    Keep(Json.Of("token", fresh, "status", result));
                }
                else if (action == "status") { saved["status"] = result; Keep(saved); }
                else if (action == "consent" || action == "backup")
                {
                    var about = saved.Child("status") ?? new Dictionary<string, object>();
                    if (action == "consent") about["backup_consent"] = result.True("backup_consent"); else about["last_backup_at"] = result.Text("created_at");
                    saved["status"] = about;
                    Keep(saved);
                }
            }
            else if (result.Text("error") == "SESSION_REQUIRED" && saved.Child("status") != null)
            {
                var about = saved.Child("status");
                about["active"] = false;
                about["reauth_required"] = true;
                Keep(saved);
            }
            result.Remove("session_token");
            return Json.Write(result);
        }
    }

    /* The dollar against the lira and the pound. */
    static class Rates
    {
        const string Source = "https://lirascope.syria-cloud.sy/api/v1/rates/";

        public static string Get()
        {
            try
            {
                var usd = Fetch("usd-based?lang=ar");
                double lira = Rate(usd, "rates", "TRY"), pound = 0;
                if (!(lira > 0)) return Json.Failed("no rate");
                string at = usd.Text("timestampUtc");
                try
                {
                    var latest = Fetch("latest?currencies=USD&lang=ar"); /* the Syrian pound is extra; the program works without it */
                    foreach (string list in new[] { "effectiveRates", "marketRates", "cbsRates" }) if (!(pound > 0)) pound = Rate(latest, list, "USD");
                    if (latest.Text("timestampUtc") != "") at = latest.Text("timestampUtc");
                }
                catch (Exception e) { App.Log(e); }
                return Json.Write(Json.Of("ok", true, "usdTry", lira, "usdSyp", pound, "trySyp", pound / lira, "source", "LiraScope", "timestamp", at));
            }
            catch (Exception e) { return Json.Failed(e.Message); }
        }

        static Dictionary<string, object> Fetch(string what)
        {
            Reply r = Net.Send("GET", Source + what, null, 15);
            if (r.Code != 200) throw new IOException("HTTP " + r.Code);
            var o = Json.Read(r.Text);
            if (o == null) throw new IOException("bad answer");
            return o;
        }

        static double Rate(Dictionary<string, object> from, string list, string currency)
        {
            var rows = from.List(list);
            if (rows == null) return 0;
            foreach (var row in rows.OfType<Dictionary<string, object>>())
            {
                if (!string.Equals(row.Text("currency"), currency, StringComparison.OrdinalIgnoreCase)) continue;
                double middle = row.Number("mid"), buy = row.Number("buy"), sell = row.Number("sell");
                return middle > 0 ? middle : buy > 0 && sell > 0 ? (buy + sell) / 2 : 0;
            }
            return 0;
        }
    }
}
