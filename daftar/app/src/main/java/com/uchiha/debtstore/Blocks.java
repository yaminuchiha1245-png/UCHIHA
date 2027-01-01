package com.uchiha.debtstore;

import org.json.JSONArray;

import java.io.File;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * The small files beside the book: one for each day of sales, one for the shelves, one for the open basket.
 * Sealed like the book. Writing one takes as long as that day is big, not as long as the shop is old.
 */
final class Blocks {
    private static final String OLD = ".old", FRESH = ".new", KEPT = ".kept-";
    private final File dir, before;
    private final Vault vault;
    /* Files that are there and did not open. They are set aside before anything is written in their place. */
    private final Set<String> shut = new HashSet<>();

    Blocks(File dir, Vault.Lock lock) {
        this.dir = dir;
        this.before = new File(dir.getParentFile(), dir.getName() + "-before");
        this.vault = new Vault(dir, lock).oneKey();
    }

    private static boolean named(String name) { return name != null && name.matches("[a-z0-9-]{1,40}"); }

    /** The one before it stays beside it until the next save, for a phone that dies in the middle. */
    synchronized boolean save(String name, String text) {
        if (!named(name) || text == null) return false;
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return false;
            File now = new File(dir, name), fresh = new File(dir, name + FRESH);
            Vault.write(fresh, vault.pack(text));
            if (now.exists() && shut.remove(name)) { if (!now.renameTo(new File(dir, name + KEPT + System.currentTimeMillis()))) return false; }
            else if (now.exists() && !now.renameTo(new File(dir, name + OLD))) return false;
            return fresh.renameTo(now);
        } catch (Exception | OutOfMemoryError e) { return false; }
    }

    /** Empty when there is no such file, or when neither it nor the one before it opens. */
    synchronized String load(String name) {
        if (!named(name)) return "";
        for (String end : new String[]{"", FRESH, OLD}) {
            File file = new File(dir, name + end);
            if (!file.exists()) continue;
            try { String text = vault.unpack(Vault.read(file)); if (end.isEmpty()) shut.remove(name); return text; } catch (Exception | OutOfMemoryError ignored) { if (end.isEmpty()) shut.add(name); /* the one before it */ }
        }
        return "";
    }

    synchronized String list() {
        JSONArray out = new JSONArray();
        String[] all = dir.list();
        if (all == null) return "[]";
        Arrays.sort(all);
        String last = "";
        for (String file : all) {
            String name = file.endsWith(OLD) || file.endsWith(FRESH) ? file.substring(0, file.length() - 4) : file;
            if (named(name) && !name.equals(last)) out.put(name);
            last = name;
        }
        return out.toString();
    }

    /** Another book takes the place of this one. What was here is kept once more, out of the way. */
    synchronized boolean clear() {
        if (!dir.exists()) return true;
        remove(before);
        shut.clear();
        return dir.renameTo(before);
    }

    private static void remove(File folder) {
        File[] all = folder.listFiles();
        if (all != null) for (File file : all) file.delete();
        folder.delete();
    }
}
