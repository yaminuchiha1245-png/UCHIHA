package com.uchiha.debtstore;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.util.HashMap;
import java.util.Map;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** A key store that is slow, or says that it has no key although it has. Seen on Android 12 after the app was stopped by force. */
public class KeysTest {
    @Rule public TemporaryFolder place = new TemporaryFolder();
    private final Map<String, SecretKey> store = new HashMap<>();
    private int silent, failing, made;
    private boolean before;
    private File dir;

    private final Keys.Chest chest = new Keys.Chest() {
        @Override public SecretKey find(String name) throws Exception {
            if (failing > 0) { failing--; throw new java.security.KeyStoreException("busy"); }
            if (silent > 0) { silent--; return null; }
            return store.get(name);
        }
        @Override public SecretKey make(String name) throws Exception {
            made++;
            KeyGenerator g = KeyGenerator.getInstance("AES");
            g.init(256);
            store.put(name, g.generateKey());
            return store.get(name);
        }
    };

    @Before public void before() { dir = new File(place.getRoot(), "book"); }
    private Keys keys() { return new Keys(chest, new File(place.getRoot(), "keys"), () -> before); }
    private Vault run() { return new Vault(dir, keys()); }
    private void saved() throws Exception { run().save("{\"a\":1}"); before = true; assertEquals(1, made); }

    @Test public void opensInAnotherRun() throws Exception { saved(); assertEquals("{\"a\":1}", run().load()); assertEquals(1, made); }

    @Test public void aStoreThatSaysThereIsNoKeyIsAskedAgain() throws Exception { saved(); silent = 3; assertEquals("{\"a\":1}", run().load()); assertEquals("no key is made while reading", 1, made); }

    @Test public void soIsOneThatFails() throws Exception { saved(); failing = 4; assertEquals("{\"a\":1}", run().load()); assertEquals(1, made); }

    @Test public void aLongSilenceLosesNothing() throws Exception {
        saved();
        silent = 1000;
        Vault late = run();
        try { late.load(); fail("opened"); } catch (Vault.Unreadable expected) { }
        try { run().save("{}"); fail("saved with a new key"); } catch (Exception expected) { }
        assertEquals("the key was not replaced", 1, made);
        silent = 0;
        assertEquals("the same app opens it when asked again", "{\"a\":1}", late.load());
    }

    @Test public void restoringACopyWithoutTheOldKeyGetsANewOneUnderItsOwnName() throws Exception {
        saved();
        byte[] old = keys().seal(new byte[]{1, 2, 3});
        SecretKey first = store.values().iterator().next();
        silent = 1000;
        Keys keys = keys();
        keys.renew();
        new Vault(dir, keys).save("{\"b\":2}");
        silent = 0;
        assertEquals("{\"b\":2}", run().load());
        assertTrue("the first key is still there", store.containsValue(first));
        assertEquals(2, store.size());
        assertArrayEquals("and still opens what it locked", new byte[]{1, 2, 3}, keys().open(old));
    }

    @Test public void restoringWithTheOldKeyKeepsIt() throws Exception { saved(); keys().renew(); assertEquals(1, made); }

    @Test public void aDayThatDidNotOpenIsSetAsideNotWrittenOver() throws Exception {
        before = true;
        keys().renew();
        File days = new File(place.getRoot(), "days");
        new Blocks(days, keys()).save("day-1", "sales");
        silent = 1000;
        Blocks late = new Blocks(days, keys());
        assertEquals("", late.load("day-1"));
        silent = 0;
        assertTrue(late.save("day-1", "new"));
        assertEquals("new", new Blocks(days, keys()).load("day-1"));
        int kept = 0;
        for (String f : days.list()) if (f.startsWith("day-1.kept-")) kept++;
        assertEquals(1, kept);
    }
}
