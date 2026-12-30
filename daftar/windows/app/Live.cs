using System;
using System.Collections.Generic;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Uchiha.Daftar
{
    /* What the other devices record, as it happens. Holds one connection for one shop, notices when it is dead,
       and opens it again with a token that still works. */
    sealed class Live
    {
        static readonly string[] Tables = { "transactions", "customers", "products", "invoices", "invoice_items", "store_members", "stores" },
            /* Asked for only where the server has them: one unknown table would refuse all the others with it. */
            Sales = { "pos_sales", "pos_cash", "pos_stock" };
        readonly string address;
        readonly Func<string> access;
        readonly Action<string, string> say;
        readonly object gate = new object();
        CancellationTokenSource stop;
        TaskCompletionSource<bool> wake = new TaskCompletionSource<bool>();
        string shop = "";
        bool sales;
        Link now;
        int tries;

        public Live(string server, string key, Func<string> access, Action<string, string> say)
        {
            address = Regex.Replace(server, "^http", "ws") + "/realtime/v1/websocket?apikey=" + key + "&vsn=1.0.0";
            this.access = access;
            this.say = say;
        }

        public void Start(string id, bool withSales)
        {
            if (!Regex.IsMatch(id ?? "", "^[0-9a-fA-F-]{36}$")) return;
            lock (gate)
            {
                if (stop != null && id == shop && withSales == sales) return;
                End();
                shop = id;
                sales = withSales;
                tries = 0;
                stop = new CancellationTokenSource();
                CancellationToken ends = stop.Token;
                Task.Run(() => Run(id, withSales, ends));
            }
        }

        public void Stop() { lock (gate) End(); }
        void End() { if (stop != null) { stop.Cancel(); stop = null; } now = null; }

        /* The internet is back, or the computer woke up: do not wait for the next attempt. */
        public void Hurry() { lock (gate) { tries = 0; wake.TrySetResult(true); } }

        /* The session was renewed while connected. Without this the server ends the channel when the first token expires. */
        public void Token(string fresh)
        {
            Link link;
            lock (gate) link = now;
            if (link != null) Task.Run(() => link.Send(link.Topic, "access_token", Json.Of("access_token", fresh)));
        }

        async Task Run(string id, bool withSales, CancellationToken ends)
        {
            while (!ends.IsCancellationRequested)
            {
                string why = "";
                try { await Talk(id, withSales, ends).ConfigureAwait(false); }
                catch (PlatformNotSupportedException) { return; /* Windows 7 has no live line; the pages then ask by themselves */ }
                catch (Exception e) { why = e.Message; }
                if (ends.IsCancellationRequested) return;
                lock (gate) now = null;
                say("disconnected", why);
                Task woken;
                int wait;
                lock (gate) { wait = Math.Min(60, 3 << Math.Min(tries++, 5)); if (wake.Task.IsCompleted) wake = new TaskCompletionSource<bool>(); woken = wake.Task; }
                await Task.WhenAny(Task.Delay(wait * 1000), woken, Gone(ends)).ConfigureAwait(false);
            }
        }

        static Task Gone(CancellationToken ends)
        {
            var t = new TaskCompletionSource<bool>();
            ends.Register(() => t.TrySetResult(true));
            return t.Task;
        }

        async Task Talk(string id, bool withSales, CancellationToken ends)
        {
            string token = access();
            using (var socket = new ClientWebSocket())
            using (var all = CancellationTokenSource.CreateLinkedTokenSource(ends))
            {
                socket.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
                var link = new Link(socket, "realtime:store-" + id, all.Token);
                using (var late = CancellationTokenSource.CreateLinkedTokenSource(all.Token))
                {
                    late.CancelAfter(15000);
                    await socket.ConnectAsync(new Uri(address), late.Token).ConfigureAwait(false);
                }
                var changes = new List<object>();
                foreach (string table in Tables) changes.Add(Change(table, id));
                if (withSales) foreach (string table in Sales) changes.Add(Change(table, id));
                /* The join is message 1 on every connection. */
                await link.Send(link.Topic, "phx_join", Json.Of("access_token", token, "config", Json.Of("broadcast", Json.Of("ack", false, "self", false), "presence", Json.Of("key", ""), "postgres_changes", changes))).ConfigureAwait(false);
                Task beat = Beat(socket, link, all.Token);
                try
                {
                    var part = new byte[1 << 15];
                    var whole = new MemoryStream();
                    while (true)
                    {
                        WebSocketReceiveResult r = await socket.ReceiveAsync(new ArraySegment<byte>(part), all.Token).ConfigureAwait(false);
                        if (r.MessageType == WebSocketMessageType.Close) throw new IOException("closed by the server");
                        whole.Write(part, 0, r.Count);
                        if (!r.EndOfMessage) continue;
                        string text = Encoding.UTF8.GetString(whole.GetBuffer(), 0, (int)whole.Length);
                        whole.SetLength(0);
                        link.Heard = DateTime.UtcNow;
                        Take(text, link, ends);
                    }
                }
                finally { all.Cancel(); }
            }
        }

        static object Change(string table, string id)
        {
            return Json.Of("event", "*", "schema", "public", "table", table, "filter", (table == "stores" ? "id" : "store_id") + "=eq." + id);
        }

        void Take(string text, Link link, CancellationToken ends)
        {
            var message = Json.Read(text);
            string what = message.Text("event"), status = message.Child("payload").Text("status");
            if (ends.IsCancellationRequested) return;
            if (what == "postgres_changes") say("change", text);
            else if (what == "phx_reply" && message.Text("ref") == "1")
            {
                if (status != "ok") throw new IOException("refused");
                lock (gate) { now = link; tries = 0; }
                say("connected", "{}");
            }
            else if (what == "phx_close" || what == "phx_error" || what == "system" && status == "error") throw new IOException(what);
        }

        /* A line that has said nothing for longer than it takes to answer two of these is dead. */
        static async Task Beat(ClientWebSocket socket, Link link, CancellationToken ends)
        {
            try
            {
                while (true)
                {
                    await Task.Delay(25000, ends).ConfigureAwait(false);
                    if (DateTime.UtcNow - link.Heard > TimeSpan.FromSeconds(65)) { socket.Abort(); return; }
                    await link.Send("phoenix", "heartbeat", new Dictionary<string, object>()).ConfigureAwait(false);
                }
            }
            catch (Exception) { /* the reading side says why it ended */ }
        }

        sealed class Link
        {
            public readonly string Topic;
            public DateTime Heard = DateTime.UtcNow;
            readonly ClientWebSocket socket;
            readonly CancellationToken ends;
            readonly SemaphoreSlim one = new SemaphoreSlim(1);
            int count;

            public Link(ClientWebSocket socket, string topic, CancellationToken ends) { this.socket = socket; Topic = topic; this.ends = ends; }

            public async Task Send(string topic, string what, object payload)
            {
                await one.WaitAsync(ends).ConfigureAwait(false);
                try
                {
                    string n = (++count).ToString();
                    var message = Json.Of("topic", topic, "event", what, "payload", payload, "ref", n);
                    if (topic != "phoenix") message["join_ref"] = "1";
                    byte[] bytes = Encoding.UTF8.GetBytes(Json.Write(message));
                    await socket.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, ends).ConfigureAwait(false);
                }
                finally { one.Release(); }
            }
        }
    }
}
