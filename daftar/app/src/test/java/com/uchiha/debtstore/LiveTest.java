package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Live updates against a real socket: joining a shop, renewing the token, and coming back after the line is cut. */
public class LiveTest {
    private static final String SHOP = "11111111-2222-3333-4444-555555555555";
    private Server server;
    private Live live;
    private volatile String token = "first";
    private final BlockingQueue<String> events = new LinkedBlockingQueue<>();

    @Before public void open() throws Exception {
        server = new Server();
        live = new Live("http://127.0.0.1:" + server.door.getLocalPort(), "public-key", () -> token, (type, body) -> events.add(type + " " + body));
    }

    @After public void close() throws Exception {
        live.close();
        server.close();
    }

    private String event() throws InterruptedException { return events.poll(8, TimeUnit.SECONDS); }

    private JSONObject join() throws Exception {
        JSONObject join = server.got.poll(8, TimeUnit.SECONDS);
        assertNotNull("the phone asks to join", join);
        assertEquals("phx_join", join.getString("event"));
        server.send("{\"topic\":\"" + join.getString("topic") + "\",\"event\":\"phx_reply\",\"payload\":{\"status\":\"ok\",\"response\":{}},\"ref\":\"" + join.getString("ref") + "\"}");
        assertEquals("connected {}", event());
        return join;
    }

    @Test public void joinsOnlyItsOwnShop() throws Exception {
        live.start("not a shop", false);
        live.start(SHOP, false);
        JSONObject join = join(), payload = join.getJSONObject("payload");
        assertTrue(server.path.startsWith("/realtime/v1/websocket?apikey=public-key"));
        assertEquals("realtime:store-" + SHOP, join.getString("topic"));
        assertEquals("first", payload.getString("access_token"));
        JSONArray tables = payload.getJSONObject("config").getJSONArray("postgres_changes");
        assertEquals(7, tables.length());
        for (int i = 0; i < tables.length(); i++) assertTrue(tables.getJSONObject(i).getString("filter").endsWith("=eq." + SHOP));
        server.send("{\"topic\":\"x\",\"event\":\"postgres_changes\",\"payload\":{\"data\":{\"table\":\"transactions\"}},\"ref\":null}");
        assertTrue(event().startsWith("change ") );
    }

    /** Sales and stock are listened to only where the server has them; when it gets them the phone joins again with all of them. */
    @Test public void sharedSalesAreAskedForOnlyWhereTheyAre() throws Exception {
        live.start(SHOP, false);
        join();
        live.start(SHOP, true);
        JSONArray tables = join().getJSONObject("payload").getJSONObject("config").getJSONArray("postgres_changes");
        assertEquals(10, tables.length());
        assertEquals("pos_stock", tables.getJSONObject(9).getString("table"));
        assertTrue(tables.getJSONObject(9).getString("filter").endsWith("=eq." + SHOP));
    }

    /** In 1.5.39 the renewed token never reached this connection, so the server closed it after an hour. */
    @Test public void aRenewedTokenReachesTheOpenConnection() throws Exception {
        live.start(SHOP, false);
        join();
        live.token("second");
        JSONObject told = server.got.poll(5, TimeUnit.SECONDS);
        assertNotNull(told);
        assertEquals("access_token", told.getString("event"));
        assertEquals("second", told.getJSONObject("payload").getString("access_token"));
    }

    @Test public void aCutLineComesBackWithATokenThatWorks() throws Exception {
        live.start(SHOP, false);
        join();
        token = "third";
        server.cut();
        assertTrue(event().startsWith("disconnected"));
        assertEquals("third", join().getJSONObject("payload").getString("access_token"));
        /* The server ends the channel itself, as it does with an expired token. */
        server.send("{\"topic\":\"realtime:store-" + SHOP + "\",\"event\":\"phx_close\",\"payload\":{},\"ref\":null}");
        assertTrue(event().startsWith("disconnected"));
        live.hurry();
        join();
    }

    @Test public void aStoppedOneStaysStopped() throws Exception {
        live.start(SHOP, false);
        join();
        live.stop();
        assertNull("no new connection", poll(4));
        assertNull("and no message to the pages", events.poll());
    }

    private JSONObject poll(int seconds) throws InterruptedException {
        for (long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds); System.nanoTime() < end; ) {
            JSONObject m = server.got.poll(200, TimeUnit.MILLISECONDS);
            if (m != null) return m;
        }
        return null;
    }

    /** The smallest server that speaks WebSocket. */
    private static final class Server {
        final ServerSocket door = new ServerSocket(0, 5, InetAddress.getLoopbackAddress());
        final BlockingQueue<JSONObject> got = new LinkedBlockingQueue<>();
        volatile String path = "";
        private volatile Socket now;

        Server() throws IOException {
            Thread t = new Thread(() -> {
                while (!door.isClosed()) try (Socket s = door.accept()) { serve(s); } catch (Exception ignored) { /* the phone left */ }
            });
            t.setDaemon(true);
            t.start();
        }

        private static String line(DataInputStream in) throws IOException {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            for (int b; (b = in.readUnsignedByte()) != '\n'; ) if (b != '\r') out.write(b);
            return new String(out.toByteArray(), StandardCharsets.ISO_8859_1);
        }

        private void serve(Socket s) throws Exception {
            DataInputStream in = new DataInputStream(s.getInputStream());
            path = line(in).split(" ")[1];
            String key = "";
            for (String l; !(l = line(in)).isEmpty(); ) if (l.toLowerCase().startsWith("sec-websocket-key:")) key = l.substring(18).trim();
            String accept = Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.ISO_8859_1)));
            s.getOutputStream().write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
            now = s;
            while (true) {
                int kind = in.readUnsignedByte() & 15, size = in.readUnsignedByte() & 127;
                if (size == 126) size = in.readUnsignedShort();
                byte[] mask = new byte[4], data = new byte[size];
                in.readFully(mask);
                in.readFully(data);
                for (int i = 0; i < size; i++) data[i] ^= mask[i & 3];
                if (kind == 1) got.add(new JSONObject(new String(data, StandardCharsets.UTF_8)));
                else if (kind == 8) { frame(8, data); return; }
            }
        }

        private synchronized void frame(int kind, byte[] data) throws IOException {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            out.write(128 | kind);
            if (data.length < 126) out.write(data.length); else { out.write(126); out.write(data.length >> 8); out.write(data.length); }
            out.write(data);
            OutputStream to = now.getOutputStream();
            to.write(out.toByteArray());
            to.flush();
        }

        void send(String text) throws IOException { frame(1, text.getBytes(StandardCharsets.UTF_8)); }
        void cut() throws IOException { now.close(); }
        void close() throws IOException { door.close(); if (now != null) now.close(); }
    }
}
