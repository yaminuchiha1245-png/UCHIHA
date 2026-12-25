package com.uchiha.debtstore;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;
import java.util.Locale;

/**
 * Hands one file to one other app: a statement being shared on Android 8 and 9, or the photo of a barcode the camera is taking.
 * Another app can open only the address it was given, and only files directly inside these two folders have an address.
 */
public class Share extends ContentProvider {
    static final String STATEMENTS = "shared", PHOTOS = "barcode";

    static File folder(Context app, String name) {
        if (STATEMENTS.equals(name)) return new File(app.getFilesDir(), STATEMENTS);
        return PHOTOS.equals(name) ? new File(app.getCacheDir(), PHOTOS) : null;
    }

    static Uri address(Context app, String folder, File file) {
        return new Uri.Builder().scheme("content").authority(app.getPackageName() + ".fileprovider").appendPath(folder).appendPath(file.getName()).build();
    }

    /** True for a plain file name, one that cannot lead out of its folder. */
    static boolean plain(String name) {
        return !name.isEmpty() && !name.equals(".") && !name.equals("..") && name.indexOf('/') < 0 && name.indexOf('\\') < 0 && name.indexOf('\0') < 0;
    }

    private File file(Uri uri) throws FileNotFoundException {
        List<String> at = uri.getPathSegments();
        File dir = at.size() == 2 ? folder(getContext(), at.get(0)) : null;
        if (dir == null || !plain(at.get(1))) throw new FileNotFoundException("no such file");
        return new File(dir, at.get(1));
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        /* A plain "w" from an old camera app must not leave the tail of an earlier photo behind. */
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.parseMode("w".equals(mode) ? "wt" : mode));
    }

    /** The name and size that the receiving app shows. */
    @Override public Cursor query(Uri uri, String[] wanted, String where, String[] values, String order) {
        File file;
        try { file = file(uri); } catch (FileNotFoundException e) { return null; }
        String[] columns = wanted == null ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : wanted;
        MatrixCursor out = new MatrixCursor(columns, 1);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = file.getName();
            else if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length();
        }
        out.addRow(row);
        return out;
    }

    @Override public String getType(Uri uri) {
        String name = String.valueOf(uri.getLastPathSegment()), type = null;
        int dot = name.lastIndexOf('.');
        if (dot >= 0) type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase(Locale.ROOT));
        return type == null ? "application/octet-stream" : type;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String where, String[] args) { throw new UnsupportedOperationException(); }
}
