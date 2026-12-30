package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;

public class BlocksTest {
    @Rule public TemporaryFolder place = new TemporaryFolder();
    private File dir;
    private int opened;

    /* A stand-in for the phone's key store: reversible, and counted, because the real one is slow. */
    private final Vault.Lock lock = new Vault.Lock() {
        @Override public byte[] seal(byte[] plain) { return turn(plain); }
        @Override public byte[] open(byte[] sealed) { opened++; return turn(sealed); }
        private byte[] turn(byte[] in) { byte[] out = in.clone(); for (int i = 0; i < out.length; i++) out[i] ^= 0x5A; return out; }
    };

    @Before public void before() { dir = new File(place.getRoot(), "days"); }
    private Blocks open() { return new Blocks(dir, lock); }
    private static void damage(File file) throws IOException {
        try (RandomAccessFile f = new RandomAccessFile(file, "rw")) { f.seek(file.length() - 9); int b = f.read(); f.seek(file.length() - 9); f.write(b ^ 1); }
    }

    @Test public void keepsEachDayByItsName() {
        Blocks one = open();
        assertEquals("[]", one.list());
        assertEquals("", one.load("day-2026-12-30"));
        assertTrue(one.save("day-2026-12-30", "{\"sales\":[\"سكر\"]}"));
        assertTrue(one.save("day-2026-12-29", "a"));
        assertTrue(one.save("stock", "b"));
        assertTrue(one.save("day-2026-12-30", "{\"sales\":[\"سكر\",\"رز\"]}"));
        Blocks again = open();
        assertEquals("{\"sales\":[\"سكر\",\"رز\"]}", again.load("day-2026-12-30"));
        assertEquals("a", again.load("day-2026-12-29"));
        assertEquals("[\"day-2026-12-29\",\"day-2026-12-30\",\"stock\"]", again.list());
    }

    @Test public void takesOnlyPlainNames() {
        Blocks one = open();
        for (String bad : new String[]{"", "../book", "a/b", "Day", "a.old", "x y", null}) {
            assertFalse(String.valueOf(bad), one.save(bad, "x"));
            assertEquals("", one.load(bad));
        }
        assertFalse(one.save("stock", null));
    }

    @Test public void fallsBackToTheSaveBefore() throws Exception {
        Blocks one = open();
        one.save("stock", "first");
        one.save("stock", "second");
        damage(new File(dir, "stock"));
        assertEquals("first", open().load("stock"));
        assertTrue(open().save("stock", "third"));
        assertEquals("third", open().load("stock"));
    }

    @Test public void survivesDyingBetweenTheTwoRenames() {
        Blocks one = open();
        one.save("stock", "first");
        one.save("stock", "second");
        assertTrue(new File(dir, "stock").renameTo(new File(dir, "stock.new")));
        assertEquals("[\"stock\"]", open().list());
        assertEquals("second", open().load("stock"));
        assertTrue(open().save("stock", "third"));
        assertEquals("third", open().load("stock"));
    }

    @Test public void anotherBookTakesItsPlaceAndTheOldOneIsKeptOnce() {
        Blocks one = open();
        one.save("stock", "old shop");
        assertTrue(one.clear());
        assertEquals("[]", one.list());
        assertEquals("", one.load("stock"));
        assertTrue(one.save("stock", "new shop"));
        assertEquals("old shop", new Blocks(new File(place.getRoot(), "days-before"), lock).load("stock"));
        assertTrue(one.clear());
        assertEquals("new shop", new Blocks(new File(place.getRoot(), "days-before"), lock).load("stock"));
        assertTrue(one.clear());
    }

    @Test public void asksTheKeyStoreOnceForAllOfThem() {
        Blocks one = open();
        for (int i = 10; i < 60; i++) assertTrue(one.save("day-2026-10-" + i, "day " + i));
        opened = 0;
        Blocks again = open();
        for (int i = 10; i < 60; i++) assertEquals("day " + i, again.load("day-2026-10-" + i));
        assertEquals(1, opened);
        /* What is written now is read with the same key by the next run. */
        again.save("day-2026-10-60", "day 60");
        opened = 0;
        Blocks third = open();
        assertEquals("day 60", third.load("day-2026-10-60"));
        assertEquals("day 10", third.load("day-2026-10-10"));
        assertEquals(1, opened);
    }
}
