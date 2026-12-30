package com.uchiha.debtstore;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * What a partner records, as it happens. Holds one connection for one shop, notices when it is dead,
 * and opens it again with a token that still works.
 */
final class Live {
    interface Tokens { String access() throws Exception; }
    interface Out { void event(String type, String payload); }

    private static final String[] TABLES = {"transactions", "customers", "products", "invoices", "invoice_items", "store_members", "stores"},
            /* Asked for only where the server has them: one unknown table would refuse all the others with it. */
            POS = {"pos_sales", "pos_cash", "pos_stock"};
    private final String url;
    private final Tokens tokens;
    private final Out out;
    private final OkHttpClient http = new OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS).pingInterval(25, TimeUnit.SECONDS).build();
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> beat, next;
    private WebSocket socket;
    private String shop = "";
    private boolean wanted, joined, pos;
    private int ref, tries;

    Live(String base, String key, Tokens tokens, Out out) {
        this.url = base.replaceFirst("^http", "ws") + "/realtime/v1/websocket?apikey=" + key + "&vsn=1.0.0";
        this.tokens = tokens;
        this.out = out;
    }

    synchronized void start(String id, boolean pos) {
        if (id == null || !id.matches("[0-9a-fA-F-]{36}")) return;
        if (wanted && id.equals(shop) && pos == this.pos) return;
        drop();
        wanted = true;
        shop = id;
        this.pos = pos;
        tries = 0;
        open(0);
    }

    synchronized void stop() {
        wanted = false;
        drop();
    }

    /** The internet is back: do not wait for the next attempt. */
    synchronized void hurry() {
        if (wanted && socket == null) { tries = 0; open(0); }
    }

    /** The session was renewed while connected. Without this the server ends the channel when the first token expires. */
    synchronized void token(String access) {
        if (!joined) return;
        try { send("access_token", new JSONObject().put("access_token", access)); } catch (JSONException ignored) { }
    }

    synchronized void close() {
        stop();
        clock.shutdownNow();
        http.dispatcher().executorService().shutdown();
        http.connectionPool().evictAll();
    }

    private synchronized void drop() {
        if (beat != null) beat.cancel(false);
        if (next != null) next.cancel(false);
        beat = next = null;
        joined = false;
        WebSocket old = socket;
        socket = null;
        if (old != null && !old.close(1000, "bye")) old.cancel();
    }

    private synchronized void open(long seconds) {
        if (clock.isShutdown()) return;
        if (next != null) next.cancel(false);
        next = clock.schedule(this::connect, seconds, TimeUnit.SECONDS);
    }

    private void connect() {
        String id;
        synchronized (this) {
            if (!wanted || socket != null) return;
            id = shop;
        }
        String access;
        try { access = tokens.access(); }
        catch (Exception e) { again(null, String.valueOf(e.getMessage())); return; }
        synchronized (this) {
            if (wanted && socket == null && id.equals(shop)) socket = http.newWebSocket(new Request.Builder().url(url).build(), new Ear(access));
        }
    }

    /** This connection is finished; try again later, waiting a little longer each time. */
    private void again(WebSocket which, String why) {
        synchronized (this) {
            if (which != socket || !wanted) return;
            drop();
            open(Math.min(60, 3L << Math.min(tries++, 5)));
        }
        out.event("disconnected", why == null ? "" : why);
    }

    private String topic() { return "realtime:store-" + shop; }

    private synchronized boolean send(String event, JSONObject payload) throws JSONException {
        return send("heartbeat".equals(event) ? "phoenix" : topic(), event, payload);
    }

    private synchronized boolean send(String topic, String event, JSONObject payload) throws JSONException {
        String n = String.valueOf(++ref);
        JSONObject message = new JSONObject().put("topic", topic).put("event", event).put("payload", payload).put("ref", n);
        if (!"phoenix".equals(topic)) message.put("join_ref", "phx_join".equals(event) ? n : "1");
        return socket != null && socket.send(message.toString());
    }

    private final class Ear extends WebSocketListener {
        private final String access;
        Ear(String access) { this.access = access; }

        @Override public void onOpen(WebSocket ws, Response response) {
            synchronized (Live.this) {
                if (ws != socket) { ws.cancel(); return; }
                try {
                    JSONArray changes = new JSONArray();
                    for (String[] some : new String[][]{TABLES, pos ? POS : new String[0]}) for (String table : some)
                        changes.put(new JSONObject().put("event", "*").put("schema", "public").put("table", table)
                                .put("filter", ("stores".equals(table) ? "id" : "store_id") + "=eq." + shop));
                    JSONObject config = new JSONObject().put("broadcast", new JSONObject().put("ack", false).put("self", false))
                            .put("presence", new JSONObject().put("key", "")).put("postgres_changes", changes);
                    ref = 0; /* the join is message 1 on every connection */
                    send("phx_join", new JSONObject().put("config", config).put("access_token", access));
                    beat = clock.scheduleWithFixedDelay(() -> {
                        try { send("heartbeat", new JSONObject()); } catch (JSONException ignored) { }
                    }, 25, 25, TimeUnit.SECONDS);
                } catch (JSONException ignored) { }
            }
        }

        @Override public void onMessage(WebSocket ws, String text) {
            try {
                JSONObject message = new JSONObject(text), payload = message.optJSONObject("payload");
                String event = message.optString("event"), status = payload == null ? "" : payload.optString("status");
                synchronized (Live.this) { if (ws != socket) return; }
                if ("postgres_changes".equals(event)) out.event("change", text);
                else if ("phx_reply".equals(event) && "1".equals(message.optString("ref"))) {
                    if (!"ok".equals(status)) { again(ws, "refused"); return; }
                    synchronized (Live.this) { joined = true; tries = 0; }
                    out.event("connected", "{}");
                } else if ("phx_close".equals(event) || "phx_error".equals(event) || "system".equals(event) && "error".equals(status)) again(ws, event);
            } catch (JSONException ignored) { }
        }

        @Override public void onClosing(WebSocket ws, int code, String reason) { again(ws, reason); }
        @Override public void onClosed(WebSocket ws, int code, String reason) { again(ws, reason); }
        @Override public void onFailure(WebSocket ws, Throwable error, Response response) { again(ws, String.valueOf(error == null ? "" : error.getMessage())); }
    }
}
