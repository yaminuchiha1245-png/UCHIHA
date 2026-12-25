package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

public class VaultTest {
    @Rule public TemporaryFolder place = new TemporaryFolder();
    private File dir;
    private int locks;
    private boolean broken;

    /* A stand-in for the phone's key store: reversible, counted, and able to fail. */
    private final Vault.Lock lock = new Vault.Lock() {
        @Override public byte[] seal(byte[] plain) { locks++; return turn(plain); }
        @Override public byte[] open(byte[] sealed) throws IOException { if (broken) throw new IOException("key store"); return turn(sealed); }
        private byte[] turn(byte[] in) { byte[] out = in.clone(); for (int i = 0; i < out.length; i++) out[i] ^= 0x5A; return out; }
    };

    @Before public void before() { dir = new File(place.getRoot(), "book"); }
    private Vault open() { return new Vault(dir, lock); }
    private File file(String name) { return new File(dir, name); }
    private static void damage(File file) throws IOException {
        try (RandomAccessFile f = new RandomAccessFile(file, "rw")) { f.seek(file.length() - 9); int b = f.read(); f.seek(file.length() - 9); f.write(b ^ 1); }
    }

    @Test public void nothingSavedYet() throws Exception { assertNull(open().load()); assertFalse(open().used()); }

    @Test public void savesAndOpensInAnotherRun() throws Exception {
        String text = "{\"name\":\"دفتر الديون\",\"sum\":\"₺1,250.50\"}";
        open().save(text);
        assertTrue(open().used());
        assertEquals(text, open().load());
    }

    @Test public void locksOneKeyForAWholeRun() throws Exception {
        Vault v = open();
        for (int i = 0; i < 20; i++) v.save("{\"n\":" + i + "}");
        assertEquals(1, locks);
        assertEquals("{\"n\":19}", open().load());
    }

    @Test public void keepsThreeEarlierSaves() throws Exception {
        Vault v = open();
        for (int i = 0; i < 9; i++) v.save("{\"n\":" + i + "}");
        assertEquals(4, dir.list().length);
        damage(file("book"));
        Vault next = open();
        assertEquals("{\"n\":7}", next.load());
        assertTrue(next.fellBack());
        damage(file("book-1"));
        assertEquals("{\"n\":6}", open().load());
    }

    @Test public void phoneDiedBetweenTheTwoRenames() throws Exception {
        Vault v = open();
        v.save("{\"n\":1}");
        v.save("{\"n\":2}");
        /* what the folder looks like when the third save was written but not swapped in */
        assertTrue(file("book").renameTo(file("book-new")));
        Vault next = open();
        assertEquals("{\"n\":2}", next.load());
        assertFalse(next.fellBack());
        next.save("{\"n\":3}");
        assertEquals("{\"n\":3}", open().load());
    }

    @Test public void phoneDiedWhileWriting() throws Exception {
        Vault v = open();
        v.save("{\"n\":1}");
        try (RandomAccessFile f = new RandomAccessFile(file("book-new"), "rw")) { f.write(new byte[]{'U', 'D', 'B', '2', 0, 9}); }
        assertEquals("{\"n\":1}", open().load());
        v.save("{\"n\":2}");
        assertEquals("{\"n\":2}", open().load());
    }

    @Test public void saysSoWhenNothingOpens() throws Exception {
        open().save("{\"n\":1}");
        broken = true;
        try { open().load(); fail("must not look empty"); } catch (Vault.Unreadable expected) { }
        assertTrue(open().used());
        broken = false;
        assertEquals("{\"n\":1}", open().load());
    }

    @Test public void aCheckpointOutlivesLaterSaves() throws Exception {
        Vault v = open();
        v.save("{\"old\":true}");
        for (int i = 0; i < 5; i++) { v.checkpoint("before-restore"); Thread.sleep(3); }
        for (int i = 0; i < 6; i++) v.save("{\"n\":" + i + "}");
        List<File> kept = new ArrayList<>();
        for (File f : dir.listFiles()) if (f.getName().startsWith("before-restore-")) kept.add(f);
        assertEquals(3, kept.size());
        File other = new File(place.getRoot(), "other");
        assertTrue(other.mkdirs() && kept.get(0).renameTo(new File(other, "book")));
        assertEquals("{\"old\":true}", new Vault(other, lock).load());
    }

    @Test public void aLargeBookIsSmallAndFast() throws Exception {
        Random random = new Random(4);
        StringBuilder text = new StringBuilder("{\"entries\":[");
        for (int i = 0; i < 4700; i++) text.append(i == 0 ? "" : ",").append("{\"id\":\"CLD-").append(Long.toHexString(random.nextLong())).append("\",\"clientId\":\"CLI-").append(random.nextInt(130)).append("\",\"type\":\"purchase\",\"description\":\"شراء\",\"originalCurrency\":\"TRY\",\"originalAmount\":").append(random.nextInt(900)).append(",\"usdAmount\":").append(random.nextInt(3000) / 100.0).append(",\"rateUsdTry\":41.25,\"createdBy\":\"أبو علي\",\"createdAt\":\"2026-12-").append(10 + random.nextInt(15)).append("T10:").append(10 + random.nextInt(49)).append(":00.000Z\",\"syncState\":\"synced\",\"syncKey\":\"entry:").append(Long.toHexString(random.nextLong())).append(Long.toHexString(random.nextLong())).append("\"}");
        String book = text.append("]}").toString();
        Vault v = open();
        v.save(book);
        long start = System.nanoTime();
        for (int i = 0; i < 10; i++) v.save(book);
        long each = (System.nanoTime() - start) / 10_000_000;
        System.out.println("book of " + book.length() / 1024 + " KB is kept in " + file("book").length() / 1024 + " KB, saved in " + each + " ms");
        assertTrue(file("book").length() < book.length() / 4);
        assertEquals(book, open().load());
    }

    @Test public void savesFromSeveralThreadsNeverMix() throws Exception {
        Vault v = open();
        List<Thread> all = new ArrayList<>();
        for (int t = 0; t < 4; t++) {
            int who = t;
            Thread thread = new Thread(() -> { try { for (int i = 0; i < 25; i++) v.save("{\"who\":" + who + ",\"n\":" + i + "}"); } catch (Exception e) { throw new RuntimeException(e); } });
            all.add(thread);
            thread.start();
        }
        for (Thread thread : all) thread.join();
        assertTrue(open().load().endsWith(",\"n\":24}"));
        assertFalse(file("book-new").exists());
    }
}
