package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** The session and request rules, against a small server that behaves like Supabase's sign-in. */
public class CloudTest {
    private ServerSocket server;
    private final ExecutorService hands = Executors.newCachedThreadPool();
    private final AtomicInteger links = new AtomicInteger(), renewals = new AtomicInteger(), served = new AtomicInteger();
    private final List<String> heard = Collections.synchronizedList(new ArrayList<>());
    private volatile String good = "T1", refresh = "R1";
    private volatile int refreshStatus = 200;
    private String kept = "";
    private Cloud cloud;

    @Before public void before() throws Exception {
        server = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        hands.execute(() -> { try { while (true) { Socket s = server.accept(); links.incrementAndGet(); hands.execute(() -> serve(s)); } } catch (IOException closed) { } });
        cloud = make();
        kept = new JSONObject().put("access_token", "T1").put("refresh_token", "R1").put("user", new JSONObject().put("id", "U1").put("email", "a@b")).toString();
    }

    private Cloud make() {
        return new Cloud("http://127.0.0.1:" + server.getLocalPort(), "PUBLIC", new Cloud.Memory() {
            @Override public String read() { return kept; }
            @Override public void write(String session) { kept = session == null ? "" : session; }
        });
    }

    @After public void after() throws Exception { server.close(); hands.shutdownNow(); }

    private void serve(Socket socket) {
        try (Socket s = socket) {
            InputStream in = new BufferedInputStream(s.getInputStream());
            while (true) {
                StringBuilder head = new StringBuilder();
                while (head.indexOf("\r\n\r\n") < 0) { int c = in.read(); if (c < 0) return; head.append((char) c); }
                String[] lines = head.toString().split("\r\n");
                int length = 0;
                String token = "";
                for (String line : lines) { if (line.toLowerCase().startsWith("content-length:")) length = Integer.parseInt(line.substring(15).trim()); if (line.startsWith("Authorization: Bearer ")) token = line.substring(22); }
                byte[] body = new byte[length];
                for (int at = 0; at < length; ) at += in.read(body, at, length - at);
                String path = lines[0].split(" ")[1], text = new String(body, StandardCharsets.UTF_8), answer = "[]";
                int code = 200;
                served.incrementAndGet();
                if (path.startsWith("/auth/v1/token?grant_type=refresh_token")) {
                    Thread.sleep(60);
                    code = refreshStatus;
                    if (code == 200 && text.contains("\"" + refresh + "\"")) { int n = renewals.incrementAndGet() + 1; good = "T" + n; refresh = "R" + n; answer = "{\"access_token\":\"" + good + "\",\"refresh_token\":\"" + refresh + "\",\"expires_in\":3600}"; }
                    else { if (code == 200) code = 400; answer = "{\"error_description\":\"Invalid Refresh Token\"}"; }
                } else if (path.startsWith("/auth/v1/token?grant_type=password")) {
                    if (text.contains("right")) answer = "{\"access_token\":\"" + good + "\",\"refresh_token\":\"" + refresh + "\",\"expires_in\":3600,\"user\":{\"id\":\"U9\",\"email\":\"x@y\"}}"; else { code = 400; answer = "{\"error_description\":\"Invalid login credentials\"}"; }
                } else if (!token.equals(good)) { code = 401; answer = "{\"message\":\"JWT expired\"}"; }
                else if (path.contains("customers")) answer = "[{\"id\":1,\"name\":\"زبون\"}]";
                else if (path.contains("products")) { code = 409; answer = "{\"message\":\"duplicate key\"}"; }
                byte[] out = answer.getBytes(StandardCharsets.UTF_8);
                s.getOutputStream().write(("HTTP/1.1 " + code + " X\r\nContent-Type: application/json\r\nContent-Length: " + out.length + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                s.getOutputStream().write(out);
                s.getOutputStream().flush();
            }
        } catch (Exception closed) { }
    }

    @Test public void readsAndKeepsOneConnection() throws Exception {
        for (int i = 0; i < 12; i++) {
            JSONObject answer = cloud.request("GET", "/rest/v1/customers?select=*", "");
            assertTrue(answer.getBoolean("ok"));
            assertEquals("زبون", answer.getJSONArray("data").getJSONObject(0).getString("name"));
        }
        assertEquals("one connection for twelve requests", 1, links.get());
    }

    @Test public void aRefusalComesBackWithItsReason() throws Exception {
        JSONObject answer = cloud.request("POST", "/rest/v1/products", "{\"name\":\"رز\"}");
        assertFalse(answer.getBoolean("ok"));
        assertEquals(409, answer.getInt("status"));
        assertEquals("duplicate key", answer.getJSONObject("data").getString("message"));
    }

    @Test public void manyRequestsRenewAnEndedSessionOnce() throws Exception {
        good = "T-other"; /* the server no longer accepts T1 */
        int n = 8;
        CountDownLatch done = new CountDownLatch(n);
        AtomicInteger fine = new AtomicInteger();
        cloud.renewed = heard::add;
        for (int i = 0; i < n; i++) hands.execute(() -> { try { if (cloud.request("GET", "/rest/v1/customers", "").getBoolean("ok")) fine.incrementAndGet(); } catch (Exception ignored) { } done.countDown(); });
        assertTrue(done.await(10, TimeUnit.SECONDS));
        assertEquals(n, fine.get());
        assertEquals("renewed once", 1, renewals.get());
        assertEquals(1, heard.size());
        assertTrue("the new session is remembered", kept.contains("\"R2\"") && kept.contains("U1"));
        assertTrue(make().request("GET", "/rest/v1/customers", "").getBoolean("ok"));
    }

    @Test public void renewsBeforeTheEndNotAfterIt() throws Exception {
        kept = new JSONObject(kept).put("ends_here", System.currentTimeMillis() / 1000 + 40).toString();
        assertTrue(cloud.request("GET", "/rest/v1/customers", "").getBoolean("ok"));
        assertEquals(1, renewals.get());
        assertEquals("no request was refused first", 2, served.get());
    }

    @Test public void onlyAClearRefusalMeansSigningInAgain() throws Exception {
        good = "T-other";
        refreshStatus = 503;
        try { cloud.request("GET", "/rest/v1/customers", ""); fail(); } catch (IOException e) { assertEquals("server is busy", e.getMessage()); }
        refreshStatus = 200;
        assertTrue("the session survived the busy moment", cloud.request("GET", "/rest/v1/customers", "").getBoolean("ok"));
        good = "T-other";
        refresh = "R-other";
        try { cloud.request("GET", "/rest/v1/customers", ""); fail(); } catch (IOException e) { assertEquals("session refresh failed", e.getMessage()); }
        assertTrue(cloud.status().getBoolean("signedIn"));
    }

    @Test public void signsInAndForgets() throws Exception {
        kept = "";
        assertFalse(cloud.status().getBoolean("signedIn"));
        try { cloud.request("GET", "/rest/v1/customers", ""); fail(); } catch (IOException e) { assertEquals("not signed in", e.getMessage()); }
        JSONObject wrong = cloud.sign("signin", "x@y", "wrong");
        assertEquals("Invalid login credentials", wrong.getJSONObject("data").getString("error_description"));
        JSONObject in = cloud.sign("signin", " x@y ", "right");
        assertTrue(in.getBoolean("signedIn"));
        assertEquals("U9", cloud.status().getString("userId"));
        assertEquals("U9", make().status().getString("userId"));
        cloud.forget();
        assertFalse(cloud.status().getBoolean("signedIn"));
        assertEquals("", kept);
    }

    @Test public void asksOnlyForWhatTheAppNeeds() throws Exception {
        for (String path : new String[]{"/rest/v1/payments", "/auth/v1/admin/users", "/rest/v1/customers/../stores", "http://x/rest/v1/customers", null})
            try { cloud.request("GET", path, ""); fail(path); } catch (IOException e) { assertEquals("cloud path not allowed", e.getMessage()); }
        try { cloud.request("DELETE", "/rest/v1/customers", ""); fail(); } catch (IOException e) { assertEquals("cloud method not allowed", e.getMessage()); }
        assertEquals(0, served.get());
    }
}
