package com.uchiha.debtstore;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Files that leave the app: statements and lists, backup files, and the automatic copy in the owner's cloud. */
final class Files {
    private static final int LARGEST = 48 * 1024 * 1024;
    private final Activity app;
    private final SharedPreferences copy;

    Files(Activity app) {
        this.app = app;
        this.copy = app.getSharedPreferences("uchiha_drive_backup_v1", Context.MODE_PRIVATE);
    }

    /* ---- saving and sharing ---- */
    /** Saves in Downloads/UCHIHA-Debt-Store. On Android 8 and 9 it stays with the app and is only shared. */
    Uri save(String name, String mime, byte[] data) throws IOException {
        String safe = name == null || name.trim().isEmpty() ? "UCHIHA" : name.replaceAll("[\\\\/:*?\"<>|\\n]", "-").trim();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver files = app.getContentResolver();
            ContentValues row = new ContentValues();
            row.put(MediaStore.Downloads.DISPLAY_NAME, safe);
            row.put(MediaStore.Downloads.MIME_TYPE, mime);
            row.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/UCHIHA-Debt-Store");
            row.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = files.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, row);
            if (uri == null) throw new IOException("no file");
            try { write(uri, "w", data); } catch (IOException | RuntimeException e) { files.delete(uri, null, null); throw e; }
            row.clear();
            row.put(MediaStore.Downloads.IS_PENDING, 0);
            files.update(uri, row, null, null);
            return uri;
        }
        File dir = Share.folder(app, Share.STATEMENTS);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder");
        File[] earlier = dir.listFiles();
        if (earlier != null) for (File old : earlier) if (old.lastModified() < System.currentTimeMillis() - 7 * 86400000L) old.delete();
        File file = new File(dir, safe);
        try (FileOutputStream out = new FileOutputStream(file)) { out.write(data); }
        return Share.address(app, Share.STATEMENTS, file);
    }

    /** Opens the share list. False when the phone has nothing to share with; the file is saved either way. */
    boolean share(Uri uri, String mime, String title) {
        Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(android.content.ClipData.newRawUri(title, uri));
        try { app.startActivity(Intent.createChooser(send, title)); return true; } catch (ActivityNotFoundException e) { return false; }
    }

    private void write(Uri uri, String mode, byte[] data) throws IOException {
        try (OutputStream out = app.getContentResolver().openOutputStream(uri, mode)) {
            if (out == null) throw new IOException("no file");
            out.write(data);
        }
    }

    /** A backup file the owner picked. */
    String read(Uri uri) throws IOException { return read(app.getContentResolver(), uri); }

    static String read(ContentResolver from, Uri uri) throws IOException {
        try (InputStream in = from.openInputStream(uri)) {
            if (in == null) throw new IOException("no file");
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] part = new byte[1 << 15];
            for (int n; (n = in.read(part)) != -1; ) {
                if (out.size() + n > LARGEST) throw new IOException("too large");
                out.write(part, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /* ---- the automatic copy ----
       Google Drive offers no folders to other apps, only files. So the owner saves one file there once,
       and every later copy replaces what is inside it; Drive itself keeps the older versions.
       A folder chosen in an earlier version of this app keeps working, and the app says where it really is. */
    Intent pickCopy() {
        return new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                .putExtra(Intent.EXTRA_TITLE, "UCHIHA-نسخة-الدفتر.json")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
    }

    void useCopy(Uri file) {
        try { app.getContentResolver().takePersistableUriPermission(file, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
        catch (SecurityException ignored) { /* the first copy will show whether it can be written */ }
        release(file.toString());
        copy.edit().putString("file_uri", file.toString()).apply();
    }

    void dropCopy() { release(""); }

    private void release(String except) {
        for (String name : new String[]{"file_uri", "tree_uri"}) {
            String old = copy.getString(name, "");
            if (old.isEmpty() || old.equals(except)) continue;
            try { app.getContentResolver().releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
            catch (SecurityException ignored) { }
        }
        copy.edit().clear().apply();
    }

    JSONObject copyStatus() {
        JSONObject out = new JSONObject();
        String file = copy.getString("file_uri", ""), tree = copy.getString("tree_uri", ""), at = file.isEmpty() ? tree : file;
        try {
            out.put("connected", !at.isEmpty()).put("place", at.isEmpty() ? "" : place(Uri.parse(at)));
            for (String name : new String[]{"last_at", "last_error"}) out.put(name, copy.getString(name, ""));
        } catch (JSONException ignored) { }
        return out;
    }

    private static String place(Uri uri) {
        String owner = String.valueOf(uri.getAuthority());
        if (owner.startsWith("com.google.android.apps.docs")) return "drive";
        return owner.startsWith("com.android.") ? "phone" : "cloud";
    }

    synchronized JSONObject writeCopy(String json) {
        JSONObject out = new JSONObject();
        String file = copy.getString("file_uri", ""), tree = copy.getString("tree_uri", "");
        try {
            if (file.isEmpty() && tree.isEmpty()) return out.put("ok", false).put("error", "NOT_CONNECTED");
            byte[] data = json.getBytes(StandardCharsets.UTF_8);
            try {
                if (!file.isEmpty()) write(Uri.parse(file), "wt", data); else intoFolder(Uri.parse(tree), data);
                String at = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).format(new Date());
                copy.edit().putString("last_at", at).putString("last_error", "").apply();
                return out.put("ok", true).put("at", at);
            } catch (IOException | RuntimeException e) {
                String why = e instanceof SecurityException ? "لم يعد مسموحًا الوصول إلى الملف، اربطه من جديد" : "لا يوجد اتصال أو أن الملف غير متاح";
                copy.edit().putString("last_error", why).apply();
                return out.put("ok", false).put("error", why);
            }
        } catch (JSONException impossible) { return out; }
    }

    /** One file for each day: the day's new copy is written first, then the earlier one of the same day goes. */
    private void intoFolder(Uri tree, byte[] data) throws IOException {
        Uri folder = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        String now = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date()), day = now.substring(0, 8);
        Uri file = DocumentsContract.createDocument(app.getContentResolver(), folder, "application/json", "UCHIHA-FULL-" + now + ".json");
        if (file == null) throw new IOException("no file");
        write(file, "wt", data);
        String before = day.equals(copy.getString("day", "")) ? copy.getString("day_file", "") : "";
        copy.edit().putString("day", day).putString("day_file", file.toString()).apply();
        if (!before.isEmpty()) try { DocumentsContract.deleteDocument(app.getContentResolver(), Uri.parse(before)); } catch (Exception ignored) { }
    }
}
