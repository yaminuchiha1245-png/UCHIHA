package com.uchiha.debtstore;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * The shared shop on Supabase: signing in and the few tables this app may touch. Several requests may run at once;
 * an ended session is renewed once for all of them. Connections stay open between requests, so only the first one is slow.
 */
final class Cloud {
    /** Where the session is kept between runs, encrypted. */
    interface Memory {
        String read();
        void write(String session) throws Exception;
    }

    /** Hears about each renewed token. */
    interface Renewed { void token(String access); }

    private static final Set<String> PATHS = new HashSet<>(Arrays.asList(
            "/rest/v1/stores", "/rest/v1/store_members", "/rest/v1/customers", "/rest/v1/transactions",
            "/rest/v1/products", "/rest/v1/invoices", "/rest/v1/invoice_items", "/rest/v1/whatsapp_notifications",
            "/rest/v1/pos_sales", "/rest/v1/pos_moves", "/rest/v1/pos_cash", "/rest/v1/pos_stock",
            "/rest/v1/rpc/debt_record_payment_v195", "/rest/v1/rpc/debt_record_payment_v196", "/rest/v1/rpc/debt_convert_v196", "/rest/v1/rpc/debt_relabel_v198",
            "/rest/v1/rpc/create_store", "/rest/v1/rpc/join_store",
            "/functions/v1/send-whatsapp"));
    private static final Set<String> METHODS = new HashSet<>(Arrays.asList("GET", "POST", "PATCH"));

    private final String base, key;
    private final Memory memory;
    private final Object renewing = new Object();
    private JSONObject session;
    private boolean loaded;
    volatile Renewed renewed;

    Cloud(String base, String key, Memory memory) { this.base = base; this.key = key; this.memory = memory; }

    /* ---- the session ---- */
    private synchronized JSONObject session() {
        if (!loaded) {
            loaded = true;
            try {
                String saved = memory.read();
                session = saved == null || saved.isEmpty() ? null : new JSONObject(saved);
            } catch (JSONException e) { session = null; }
        }
        return session;
    }

    private void keep(JSONObject fresh) throws Exception {
        /* Counted from this phone's own clock, which may be wrong but moves at the right speed. */
        fresh.put("ends_here", now() + fresh.optLong("expires_in", 3600));
        synchronized (this) { session = fresh; loaded = true; }
        memory.write(fresh.toString());
    }

    synchronized void forget() {
        session = null;
        loaded = true;
        try { memory.write(null); } catch (Exception ignored) { }
    }

    private static long now() { return System.currentTimeMillis() / 1000; }

    JSONObject status() {
        JSONObject out = new JSONObject(), now = session();
        try {
            out.put("signedIn", now != null);
            if (now != null) who(out, now.optJSONObject("user"), "");
        } catch (JSONException ignored) { }
        return out;
    }

    private static void who(JSONObject out, JSONObject user, String email) throws JSONException {
        out.put("userId", user == null ? "" : user.optString("id", ""));
        out.put("email", user == null ? email : user.optString("email", email));
    }

    JSONObject sign(String action, String email, String password) throws Exception {
        String path;
        if ("signup".equals(action)) path = "/auth/v1/signup";
        else if ("signin".equals(action)) path = "/auth/v1/token?grant_type=password";
        else throw new IOException("unsupported auth action");
        String mail = email == null ? "" : email.trim();
        JSONObject answer = http("POST", path, new JSONObject().put("email", mail).put("password", password == null ? "" : password).toString(), null, false);
        if (!answer.optBoolean("ok")) return answer;
        JSONObject data = answer.optJSONObject("data");
        if (data == null) data = new JSONObject();
        boolean in = !data.optString("access_token", "").isEmpty();
        if (in) keep(data);
        JSONObject out = new JSONObject().put("ok", true).put("signedIn", in);
        if (!in) out.put("needsEmailConfirmation", true);
        who(out, data.optJSONObject("user"), mail);
        return out;
    }

    /** A token that is good for at least the next minute and a half. */
    String access() throws Exception {
        JSONObject now = session();
        if (now == null) throw new IOException("not signed in");
        String access = now.optString("access_token", "");
        long ends = now.optLong("ends_here", 0);
        return access.isEmpty() || ends > 0 && now() > ends - 90 ? renew(access) : access;
    }

    /** Renews the session unless another request has just done it; {@code used} is the token that no longer works. */
    private String renew(String used) throws Exception {
        synchronized (renewing) {
            JSONObject now = session();
            if (now == null) throw new IOException("not signed in");
            String current = now.optString("access_token", "");
            if (!current.isEmpty() && !current.equals(used)) return current;
            String token = now.optString("refresh_token", "");
            if (token.isEmpty()) throw new IOException("missing refresh token");
            JSONObject answer = http("POST", "/auth/v1/token?grant_type=refresh_token", new JSONObject().put("refresh_token", token).toString(), null, false);
            JSONObject data = answer.optJSONObject("data");
            if (!answer.optBoolean("ok")) {
                /* Only a clear refusal means signing in again. A busy server is a connection problem like any other. */
                int code = answer.optInt("status");
                throw new IOException(code >= 400 && code < 500 && code != 408 && code != 429 ? "session refresh failed" : "server is busy");
            }
            if (data == null || data.optString("access_token", "").isEmpty()) throw new IOException("server is busy");
            if (!data.has("user") && now.has("user")) data.put("user", now.get("user"));
            keep(data);
            String fresh = data.optString("access_token");
            Renewed listener = renewed;
            if (listener != null) listener.token(fresh);
            return fresh;
        }
    }

    /* ---- requests ---- */
    JSONObject request(String method, String path, String body) throws Exception {
        if (path == null || !PATHS.contains(path.split("\\?", 2)[0])) throw new IOException("cloud path not allowed");
        if (!METHODS.contains(method)) throw new IOException("cloud method not allowed");
        boolean write = !"GET".equals(method);
        String access = access();
        JSONObject answer = http(method, path, body, access, write);
        return answer.optInt("status") == 401 ? http(method, path, body, renew(access), write) : answer;
    }

    private JSONObject http(String method, String path, String body, String access, boolean write) throws Exception {
        HttpURLConnection link = (HttpURLConnection) new URL(base + path).openConnection();
        link.setConnectTimeout(15000);
        link.setReadTimeout(25000);
        link.setRequestMethod(method);
        link.setRequestProperty("Accept", "application/json");
        link.setRequestProperty("apikey", key);
        if (access != null) link.setRequestProperty("Authorization", "Bearer " + access);
        if (write) link.setRequestProperty("Prefer", "resolution=merge-duplicates,return=representation");
        if (!"GET".equals(method)) {
            byte[] bytes = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8);
            link.setRequestProperty("Content-Type", "application/json");
            link.setDoOutput(true);
            link.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out = link.getOutputStream()) { out.write(bytes); }
        }
        int code = link.getResponseCode();
        boolean ok = code >= 200 && code < 300;
        /* Read to the end and closed, never disconnected: that is what lets the next request use the same connection. */
        String text = text(ok ? link.getInputStream() : link.getErrorStream()).trim();
        JSONObject out = new JSONObject().put("ok", ok).put("status", code);
        Object data = text.isEmpty() ? JSONObject.NULL : text;
        try {
            if (text.startsWith("[")) data = new JSONArray(text); else if (text.startsWith("{")) data = new JSONObject(text);
        } catch (JSONException ignored) { }
        return out.put("data", data);
    }

    static String text(InputStream from) throws IOException {
        if (from == null) return "";
        try (InputStream in = from) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Vault.copy(in, out);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
