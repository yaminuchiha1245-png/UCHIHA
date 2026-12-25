package com.uchiha.debtstore;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;

/** The key inside the phone's key store. It is the same one earlier versions made, so everything they saved still opens. */
final class Keys implements Vault.Lock, DebtService.Codec {
    private static final String ALIAS = "uchiha_debt_state_key_v1", PIN_SALT = "UCHIHA-DEBT-STORE-PIN-v2";
    private SecretKey cached;

    private synchronized SecretKey key() throws Exception {
        if (cached != null) return cached;
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        KeyStore.Entry entry = store.getEntry(ALIAS, null);
        if (entry instanceof KeyStore.SecretKeyEntry) return cached = ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        maker.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build());
        return cached = maker.generateKey();
    }

    private interface Step { byte[] run() throws Exception; }

    /** The key store of a phone that has just started can fail once or twice before it answers. */
    private byte[] patiently(Step step) throws Exception {
        for (int i = 0; ; i++) {
            try { return step.run(); }
            catch (Exception e) {
                if (i == 2) throw e;
                synchronized (this) { cached = null; }
                Thread.sleep(120L << i);
            }
        }
    }

    private byte[][] lock(byte[] plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV();
        return new byte[][]{iv, cipher.doFinal(plain)};
    }

    private byte[] unlock(byte[] iv, byte[] sealed) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
        return cipher.doFinal(sealed);
    }

    @Override public byte[] seal(byte[] plain) throws Exception {
        return patiently(() -> {
            byte[][] parts = lock(plain);
            byte[] out = new byte[1 + parts[0].length + parts[1].length];
            out[0] = (byte) parts[0].length;
            System.arraycopy(parts[0], 0, out, 1, parts[0].length);
            System.arraycopy(parts[1], 0, out, 1 + parts[0].length, parts[1].length);
            return out;
        });
    }

    @Override public byte[] open(byte[] sealed) throws Exception {
        int size = sealed.length == 0 ? 0 : sealed[0];
        if (size < 12 || sealed.length < size + 17) throw new IOException("bad key");
        return patiently(() -> unlock(Arrays.copyOfRange(sealed, 1, 1 + size), Arrays.copyOfRange(sealed, 1 + size, sealed.length)));
    }

    /** Short secrets kept as text: the shop's session and the service's session. */
    @Override public String encrypt(String plain) throws Exception {
        String[] out = new String[1];
        patiently(() -> {
            byte[][] parts = lock(plain.getBytes(StandardCharsets.UTF_8));
            out[0] = Base64.encodeToString(parts[0], Base64.NO_WRAP) + "." + Base64.encodeToString(parts[1], Base64.NO_WRAP);
            return null;
        });
        return out[0];
    }

    @Override public String decrypt(String packed) throws Exception {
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
