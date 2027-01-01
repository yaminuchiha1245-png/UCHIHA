package com.uchiha.debtstore;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;

/**
 * The key inside the phone's key store. It is the same one earlier versions made, so everything they saved still opens.
 *
 * <p>A key store that is slow or has just started may answer "there is no such key" although there is. Earlier versions believed it and made a
 * new key under the same name, and with that the book was lost for good. Here reading never makes a key, and a key that exists is never written
 * over: where something has been saved before, a missing key is an error that passes, and a new one is made only when the owner restores a copy,
 * under a name of its own.
 */
final class Keys implements Vault.Lock, DebtService.Codec {
    /** The key store itself, so that one which fails can stand in for it in a test. */
    interface Chest {
        /** Null when the store says there is none. */
        SecretKey find(String name) throws Exception;
        SecretKey make(String name) throws Exception;
    }
    /** Something locked with a key stands on this phone already. */
    interface Before { boolean any(); }

    private static final String FIRST = "uchiha_debt_state_key_v1", PIN_SALT = "UCHIHA-DEBT-STORE-PIN-v2";
    private static final long[] WAITS = {120, 240, 480, 900, 1200};
    private static final long TIRED = 15_000;
    private final Chest chest;
    private final File names;
    private final Before before;
    private final Map<String, SecretKey> found = new HashMap<>();
    private SecretKey current;
    private long gaveUp;

    /** names: a small file that lists the keys made after the first one. */
    Keys(File names, Before before) { this(new Phone(), names, before); }
    Keys(Chest chest, File names, Before before) { this.chest = chest; this.names = names; this.before = before; }

    private static final class Phone implements Chest {
        @Override public SecretKey find(String name) throws Exception {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            KeyStore.Entry entry = store.getEntry(name, null);
            return entry instanceof KeyStore.SecretKeyEntry ? ((KeyStore.SecretKeyEntry) entry).getSecretKey() : null;
        }
        @Override public SecretKey make(String name) throws Exception {
            KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            maker.init(new KeyGenParameterSpec.Builder(name, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true)
                    .build());
            return maker.generateKey();
        }
    }

    /** The newest first: it is the one that locks. */
    private List<String> all() {
        List<String> out = new ArrayList<>();
        if (names.exists()) try {
            for (String line : new String(Vault.read(names), StandardCharsets.UTF_8).split("\n")) if (line.startsWith(FIRST)) out.add(0, line.trim());
        } catch (IOException ignored) { /* the first key is always tried */ }
        out.remove(FIRST);
        out.add(FIRST);
        return out;
    }

    private SecretKey find(String name) throws Exception {
        SecretKey key = found.get(name);
        if (key == null && (key = chest.find(name)) != null) found.put(name, key);
        return key;
    }

    private interface Step { byte[] run() throws Exception; }

    /** The key store of a phone that has just started can fail a few times before it answers. It is given three seconds, once in a while. */
    private byte[] patiently(Step step) throws Exception {
        for (int i = 0; ; i++) {
            try {
                byte[] out = step.run();
                gaveUp = 0;
                return out;
            } catch (AEADBadTagException e) { throw e; /* the store answered: this was not locked here, or it is damaged */
            } catch (Exception e) {
                long now = System.nanoTime() / 1_000_000;
                if (i == WAITS.length || gaveUp != 0 && now - gaveUp < TIRED) { gaveUp = now; throw e; }
                found.clear();
                current = null;
                Thread.sleep(WAITS[i]);
            }
        }
    }

    /** The key that locks. One is made only where nothing has ever been locked. */
    private SecretKey key() throws Exception {
        if (current != null) return current;
        for (String name : all()) if ((current = find(name)) != null) return current;
        if (before.any()) throw new IOException("the key does not answer");
        return current = chest.make(FIRST);
    }

    /** The owner is about to restore a copy. If the old key is really gone, the new book gets one of its own; the old name stays as it is. */
    synchronized void renew() throws Exception {
        try { patiently(() -> { key(); return null; }); return; } catch (Exception ignored) { /* gone */ }
        String name = FIRST + "_" + System.currentTimeMillis();
        SecretKey made = chest.make(name);
        Vault.write(names, ((names.exists() ? new String(Vault.read(names), StandardCharsets.UTF_8) : "") + name + "\n").getBytes(StandardCharsets.UTF_8));
        found.put(name, made);
        current = made;
        gaveUp = 0;
    }

    private byte[][] lock(byte[] plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV();
        return new byte[][]{iv, cipher.doFinal(plain)};
    }

    /** Tried with every key there is. Only a wrong answer from all of them means that it does not open. */
    private byte[] unlock(byte[] iv, byte[] sealed) throws Exception {
        Exception wrong = null, silent = null;
        for (String name : all()) try {
            SecretKey key = find(name);
            if (key == null) { silent = new IOException("the key does not answer"); continue; }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            return cipher.doFinal(sealed);
        } catch (AEADBadTagException e) { wrong = e; } catch (Exception e) { silent = e; }
        throw silent != null ? silent : wrong;
    }

    @Override public synchronized byte[] seal(byte[] plain) throws Exception {
        return patiently(() -> {
            byte[][] parts = lock(plain);
            byte[] out = new byte[1 + parts[0].length + parts[1].length];
            out[0] = (byte) parts[0].length;
            System.arraycopy(parts[0], 0, out, 1, parts[0].length);
            System.arraycopy(parts[1], 0, out, 1 + parts[0].length, parts[1].length);
            return out;
        });
    }

    @Override public synchronized byte[] open(byte[] sealed) throws Exception {
        int size = sealed.length == 0 ? 0 : sealed[0];
        if (size < 12 || sealed.length < size + 17) throw new IOException("bad key");
        return patiently(() -> unlock(Arrays.copyOfRange(sealed, 1, 1 + size), Arrays.copyOfRange(sealed, 1 + size, sealed.length)));
    }

    /** Short secrets kept as text: the shop's session and the service's session. */
    @Override public synchronized String encrypt(String plain) throws Exception {
        String[] out = new String[1];
        patiently(() -> {
            byte[][] parts = lock(plain.getBytes(StandardCharsets.UTF_8));
            out[0] = Base64.encodeToString(parts[0], Base64.NO_WRAP) + "." + Base64.encodeToString(parts[1], Base64.NO_WRAP);
            return null;
        });
        return out[0];
    }

    @Override public synchronized String decrypt(String packed) throws Exception {
        int dot = packed.indexOf('.');
        if (dot <= 0) throw new IOException("bad secret");
        byte[] iv = Base64.decode(packed.substring(0, dot), Base64.NO_WRAP), sealed = Base64.decode(packed.substring(dot + 1), Base64.NO_WRAP);
        return new String(patiently(() -> unlock(iv, sealed)), StandardCharsets.UTF_8);
    }

    /** What is stored in place of the lock code. */
    static String pin(String pin) {
        try {
            PBEKeySpec spec = new PBEKeySpec(String.valueOf(pin).toCharArray(), PIN_SALT.getBytes(StandardCharsets.UTF_8), 60000, 256);
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            return "v2$" + Base64.encodeToString(hash, Base64.NO_WRAP);
        } catch (Exception e) { throw new IllegalStateException("pin", e); }
    }
}
