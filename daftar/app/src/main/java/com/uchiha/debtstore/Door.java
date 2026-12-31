package com.uchiha.debtstore;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import java.io.IOException;

/**
 * Where a copy of a book comes in from another app: the first version of this app puts its whole book on the phone's share list, and a file
 * manager can open one. It has no screen of its own. The file is read at once, because the leave to read it ends with this step; then the app
 * opens and shows whose book it is and how much is in it. Nothing is changed here.
 */
public class Door extends Activity {
    private static String waiting = "";

    /** The pages take a copy once. One that was looked at and turned down does not come back by itself. */
    static synchronized String take() { String text = waiting; waiting = ""; return text; }
    static synchronized boolean any() { return !waiting.isEmpty(); }
    private static synchronized void put(String text) { waiting = text; }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri file = file(getIntent());
        if (file == null) { finish(); return; }
        new Thread(() -> {
            String text;
            try { text = Files.read(getContentResolver(), file); } catch (IOException | RuntimeException | OutOfMemoryError e) { text = ""; }
            put(text.trim());
            runOnUiThread(this::pass);
        }, "door").start();
    }

    private void pass() {
        if (!any()) Toast.makeText(this, "تعذرت قراءة الملف", Toast.LENGTH_LONG).show();
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        finish();
    }

    /** Only a file that another app opens for us. An address of the kind file:// could name one of our own. */
    @SuppressWarnings("deprecation") // the typed call came with Android 13 and lost its way in its first release
    static Uri file(Intent from) {
        if (from == null) return null;
        Uri file = Intent.ACTION_SEND.equals(from.getAction()) ? (Uri) from.getParcelableExtra(Intent.EXTRA_STREAM) : from.getData();
        return file != null && "content".equals(file.getScheme()) ? file : null;
    }
}
