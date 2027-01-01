package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.util.Log;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** On a real Android with its real key store: the book, and moving from version 1.5.39 without losing anything. */
@RunWith(AndroidJUnit4.class)
public class PhoneTest {
    private static final String OLD = "{\"version\":1,\"setupDone\":true,\"shop\":{\"name\":\"بقالة قديمة\"},\"clients\":[{\"id\":\"C1\",\"name\":\"أبو خالد\"}],\"entries\":[],\"accounts\":[{\"id\":\"A\",\"name\":\"المالك\",\"role\":\"owner\",\"pinHash\":\"x\"}]}";
    private final Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final Keys keys = keys();

    private Keys keys() { return new Keys(new File(app.getFilesDir(), "keys"), () -> false); }

    private SharedPreferences old() { return app.getSharedPreferences("uchiha_secure_state_v1", Context.MODE_PRIVATE); }
    private File book() { return new File(app.getFilesDir(), "book"); }
    private static void clear(File dir) {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) assertTrue(f.delete());
    }

    @Before @After public void empty() {
        old().edit().clear().commit();
        app.getSharedPreferences("uchiha_cloud_session_v1", Context.MODE_PRIVATE).edit().clear().commit();
        clear(book());
    }

    private interface Look { void at(MainActivity activity) throws Exception; }
    private static void open(Look look) {
        try (ActivityScenario<MainActivity> scene = ActivityScenario.launch(MainActivity.class)) {
            scene.onActivity(a -> { try { look.at(a); } catch (Exception e) { throw new AssertionError(e); } });
        }
    }

    @Test public void savesQuicklyWithThePhonesOwnKey() throws Exception {
        StringBuilder text = new StringBuilder("{\"entries\":[");
        for (int i = 0; i < 9000; i++) text.append(i == 0 ? "" : ",").append("{\"id\":\"CLD-").append(Integer.toHexString(i * 7919)).append("\",\"description\":\"شراء\",\"originalCurrency\":\"TRY\",\"originalAmount\":").append(i % 900).append(",\"createdAt\":\"2026-12-01T10:00:00.000Z\",\"syncKey\":\"entry:").append(Integer.toHexString(i * 104729)).append("\"}");
        String whole = text.append("]}").toString();
        Vault vault = new Vault(book(), keys);
        vault.save("{}");
        long start = System.nanoTime();
        vault.save(whole);
        long took = (System.nanoTime() - start) / 1_000_000;
        Log.i("DaftarTest", "saved " + whole.length() / 1024 + " KB in " + took + " ms");
        assertEquals(whole, new Vault(book(), keys()).load());
        assertTrue("took " + took + " ms", took < 2500);
    }

    /** A year of days, each in its own small file, must open without anybody waiting. */
    @Test public void aYearOfDaysOpensQuickly() {
        File dir = new File(app.getFilesDir(), "days-test");
        clear(dir);
        StringBuilder text = new StringBuilder("{\"sales\":[");
        for (int i = 0; i < 120; i++) text.append(i == 0 ? "" : ",").append("{\"id\":\"SAL-").append(i * 7919).append("\",\"at\":\"2026-12-01T10:00:00.000Z\",\"cur\":\"SYP\",\"amount\":").append(i).append(",\"items\":[{\"name\":\"سكر\",\"price\":130,\"qty\":1}]}");
        String day = text.append("]}").toString();
        Blocks days = new Blocks(dir, keys);
        long start = System.nanoTime();
        for (int i = 100; i < 465; i++) assertTrue(days.save("day-" + i, day));
        long wrote = (System.nanoTime() - start) / 365 / 1000;
        Blocks again = new Blocks(dir, keys());
        start = System.nanoTime();
        for (int i = 100; i < 465; i++) assertEquals(day, again.load("day-" + i));
        long read = (System.nanoTime() - start) / 365 / 1000;
        Log.i("DaftarTest", "a day of 120 sales: written in " + wrote + " µs, read in " + read + " µs");
        assertTrue("read " + read, read < 20_000);
        clear(dir);
    }

    /** The reader on the phone's own runtime: one full frame with a label, and one without. */
    @Test public void readsAFrameQuickly() {
        int w = 1920, h = 1080;
        /* 6210000000014 as bars, five points each, lying across the frame as when the phone is upright. */
        String bars = "10100100110110011010011101001110001101000110101010111001011100101110010111001011001101011100101";
        java.nio.ByteBuffer frame = java.nio.ByteBuffer.allocateDirect(w * h), none = java.nio.ByteBuffer.allocateDirect(w * h);
        java.util.Random any = new java.util.Random(3);
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int at = (y - h / 2) / 5 + 47, v = 120 + (x * 7 + y * 3) % 23;
            if (Math.abs(x - w / 2) < 90 && at >= -8 && at < 104) v = at >= 0 && at < bars.length() && bars.charAt(at) == '1' ? 40 : 215;
            frame.put(y * w + x, (byte) (v + any.nextInt(9)));
            none.put(y * w + x, (byte) (120 + (x * 7 + y * 3) % 23 + any.nextInt(9)));
        }
        Reader reader = new Reader();
        reader.window(.3f, .95f, true);
        String seen = "";
        for (int i = 0; i < 60; i++) { String got = reader.read(frame, w, 1, w, h); if (!got.isEmpty()) seen = got; reader.read(none, w, 1, w, h); }
        long start = System.nanoTime();
        for (int i = 0; i < 60; i++) reader.read(frame, w, 1, w, h);
        long hit = (System.nanoTime() - start) / 60_000;
        start = System.nanoTime();
        for (int i = 0; i < 60; i++) reader.read(none, w, 1, w, h);
        long miss = (System.nanoTime() - start) / 60_000;
        Log.i("DaftarTest", "one frame: " + hit + " µs with a label (" + seen + "), " + miss + " µs without");
        assertEquals("6210000000014", seen);
        assertTrue("without a label " + miss, miss < 66_000);
    }

    @Test public void theBookOfVersion1539Opens() throws Exception {
        String sealed = keys.encrypt(OLD);
        assertTrue(old().edit().putString("state", sealed).putString("state_prev1", sealed).commit());
        open(a -> {
            assertEquals(OLD, a.openBook());
            String next = new JSONObject(OLD).put("touched", true).toString();
            assertTrue(a.saveBook(next));
            assertEquals(next, a.openBook());
        });
        assertEquals("what the old version wrote stays as it was", sealed, old().getString("state", ""));
    }

    @Test public void anOldBookWithADamagedLastSaveOpensTheOneBefore() throws Exception {
        String sealed = keys.encrypt(OLD);
        old().edit().putString("state", sealed.substring(0, sealed.length() - 12) + "AAAAAAAAAAA=").putString("state_prev1", sealed).commit();
        open(a -> assertEquals(OLD, a.openBook()));
    }

    @Test public void anUnreadableBookIsNeverWrittenOver() throws Exception {
        old().edit().putString("state", "AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==").commit();
        open(a -> {
            assertTrue(a.openBook().contains("__read_error"));
            assertFalse(a.saveBook("{\"setupDone\":false}"));
        });
    }

    @Test public void staysSignedInAfterTheUpdate() throws Exception {
        String session = "{\"access_token\":\"T\",\"refresh_token\":\"R\",\"user\":{\"id\":\"U1\",\"email\":\"a@b\"}}";
        app.getSharedPreferences("uchiha_cloud_session_v1", Context.MODE_PRIVATE).edit().putString("session", keys.encrypt(session)).commit();
        open(a -> {
            JSONObject status = new JSONObject(a.new Bridge().cloudStatus());
            assertTrue(status.getBoolean("signedIn"));
            assertEquals("U1", status.getString("userId"));
        });
    }

    /** A shared file opens through its address with its name and size; nothing outside the folder has an address. */
    @Test public void onlySharedFilesCanBeOpenedByOthers() throws Exception {
        File dir = Share.folder(app, Share.STATEMENTS), file = new File(dir, "كشف أبو خالد 25-12-2026.pdf");
        assertTrue(dir.isDirectory() || dir.mkdirs());
        try (FileOutputStream out = new FileOutputStream(file)) { out.write("PDF".getBytes(StandardCharsets.UTF_8)); }
        Uri at = Share.address(app, Share.STATEMENTS, file);
        try (InputStream in = app.getContentResolver().openInputStream(at)) { assertEquals('P', in.read()); }
        assertEquals("application/pdf", app.getContentResolver().getType(at));
        try (Cursor row = app.getContentResolver().query(at, null, null, null, null)) {
            assertTrue(row.moveToFirst());
            assertEquals(file.getName(), row.getString(0));
            assertEquals(3, row.getLong(1));
        }
        for (String bad : new String[]{"shared/..%2Fbook%2Fbook", "shared/..", "book/book", "shared"}) {
            try (InputStream in = app.getContentResolver().openInputStream(Uri.parse("content://" + app.getPackageName() + ".fileprovider/" + bad))) { fail(bad); } catch (FileNotFoundException expected) { /* refused */ }
        }
        assertTrue(file.delete());
    }
}
