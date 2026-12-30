package com.uchiha.debtstore;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;
import java.util.zip.InflaterInputStream;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * The shop's book as saved on the phone. One save compresses, encrypts, writes a new file and swaps it in;
 * the three saves before it stay beside it. A file is either complete or not there at all.
 *
 * <p>The phone's key store is slow with large data, so it only locks a small key that is new on every run.
 * That locked key travels inside each file.
 */
final class Vault {
    /** Locks a few bytes with a key that never leaves the phone. */
    interface Lock {
        byte[] seal(byte[] plain) throws Exception;
        byte[] open(byte[] sealed) throws Exception;
    }

    /** Files exist but none of them opens. Nothing may be written over them until the owner restores a copy. */
    static final class Unreadable extends IOException {
        Unreadable() { super("saved book is unreadable"); }
    }

    private static final byte[] MARK = {'U', 'D', 'B', '2'};
    private static final int KEEP = 3, IV = 12;
    private final File dir;
    private final Lock lock;
    private final SecureRandom random = new SecureRandom();
    private byte[] key, lockedKey;
    private boolean older, one;

    Vault(File dir, Lock lock) { this.dir = dir; this.lock = lock; }

    /** For many small files: they all share the key of the first one that is opened, so the slow key store is asked once and not for each. */
    Vault oneKey() { one = true; return this; }

    private File slot(int n) { return new File(dir, n == 0 ? "book" : "book-" + n); }
    private File fresh() { return new File(dir, "book-new"); }

    /** Something has been saved here before. */
    synchronized boolean used() {
        for (int i = 0; i <= KEEP; i++) if (slot(i).exists()) return true;
        return false;
    }

    /** The last {@link #load()} had to fall back to an earlier save. */
    synchronized boolean fellBack() { return older; }

    synchronized void save(String text) throws Exception {
        byte[] data = pack(text);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder");
        write(fresh(), data);
        for (int i = KEEP; i > 0; i--) if (slot(i - 1).exists() && !slot(i - 1).renameTo(slot(i))) throw new IOException("rotate");
        if (!fresh().renameTo(slot(0))) throw new IOException("swap");
    }

    /** The newest save that opens, or null when nothing was ever saved here. */
    synchronized String load() throws Unreadable {
        older = false;
        boolean any = false;
        for (int i = 0; i <= KEEP; i++) {
            /* A phone that died between the two renames has its newest save under the temporary name. */
            File file = i == 0 && !slot(0).exists() ? fresh() : slot(i);
            if (!file.exists()) continue;
            try {
                String text = unpack(read(file));
                older = any;
                return text;
            } catch (Exception | OutOfMemoryError e) { any = true; }
        }
        if (any) throw new Unreadable();
        return null;
    }

    /** A copy of the current save that later saves do not push out. The last three are kept for each name. */
    synchronized void checkpoint(String name) throws IOException {
        if (!slot(0).exists()) return;
        write(new File(dir, name + "-" + System.currentTimeMillis()), read(slot(0)));
        File[] all = dir.listFiles((d, n) -> n.startsWith(name + "-"));
        if (all == null) return;
        Arrays.sort(all, (a, b) -> a.getName().compareTo(b.getName()));
        for (int i = 0; i < all.length - KEEP; i++) all[i].delete();
    }

    /* mark | length of the locked key | locked key | iv | encrypted, compressed text */
    byte[] pack(String text) throws Exception {
        if (key == null) {
            byte[] made = new byte[32];
            random.nextBytes(made);
            lockedKey = lock.seal(made);
            key = made;
        }
        byte[] iv = new byte[IV];
        random.nextBytes(iv);
        ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 18);
        out.write(MARK);
        out.write(lockedKey.length >> 8);
        out.write(lockedKey.length);
        out.write(lockedKey);
        out.write(iv);
        out.write(cipher(Cipher.ENCRYPT_MODE, key, iv).doFinal(squeeze(text.getBytes(StandardCharsets.UTF_8))));
        return out.toByteArray();
    }

    String unpack(byte[] data) throws Exception {
        int at = MARK.length + 2;
        if (data.length < at || !Arrays.equals(Arrays.copyOf(data, MARK.length), MARK)) throw new IOException("not a book");
        int size = (data[MARK.length] & 255) << 8 | (data[MARK.length + 1] & 255);
        if (data.length < at + size + IV + 16) throw new IOException("cut short");
        byte[] locked = Arrays.copyOfRange(data, at, at + size), iv = Arrays.copyOfRange(data, at + size, at + size + IV);
        byte[] opened = one && key != null && Arrays.equals(locked, lockedKey) ? key : lock.open(locked);
        int body = at + size + IV;
        byte[] packed = cipher(Cipher.DECRYPT_MODE, opened, iv).doFinal(data, body, data.length - body);
        ByteArrayOutputStream out = new ByteArrayOutputStream(packed.length * 6);
        copy(new InflaterInputStream(new ByteArrayInputStream(packed)), out);
        if (one && key == null) { key = opened; lockedKey = locked; }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static Cipher cipher(int mode, byte[] key, byte[] iv) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        return cipher;
    }

    private static byte[] squeeze(byte[] plain) throws IOException {
        Deflater deflater = new Deflater(Deflater.BEST_SPEED);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 17);
            DeflaterOutputStream zip = new DeflaterOutputStream(out, deflater, 1 << 15);
            zip.write(plain);
            zip.finish();
            return out.toByteArray();
        } finally { deflater.end(); }
    }

    static void write(File file, byte[] data) throws IOException {
        try (FileOutputStream out = new FileOutputStream(file)) { out.write(data); out.getFD().sync(); }
    }

    static byte[] read(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream((int) file.length() + 16);
            copy(in, out);
            return out.toByteArray();
        }
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] part = new byte[1 << 15];
        for (int n; (n = in.read(part)) != -1; ) out.write(part, 0, n);
    }
}
