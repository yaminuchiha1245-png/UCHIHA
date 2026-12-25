package com.uchiha.debtstore;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.MediaStore;


import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.ReaderException;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;

/** Reads a product's barcode from a photo taken with the phone's own camera app. */
final class Barcode {
    private static final Map<DecodeHintType, Object> HINTS = new EnumMap<>(DecodeHintType.class);
    static {
        HINTS.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        HINTS.put(DecodeHintType.POSSIBLE_FORMATS, Arrays.asList(BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
                BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX));
    }
    private final Activity app;
    private File photo;

    Barcode(Activity app) { this.app = app; }

    /** The camera, told to put its photo in a private file. Starting it is the only honest test that a camera exists. */
    Intent camera() throws IOException {
        File dir = Share.folder(app, Share.PHOTOS);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder");
        forget();
        photo = File.createTempFile("barcode_", ".jpg", dir);
        Uri uri = Share.address(app, Share.PHOTOS, photo);
        Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        camera.setClipData(ClipData.newRawUri("barcode", uri));
        return camera;
    }

    void forget() {
        if (photo != null) photo.delete();
        photo = null;
    }

    /** The code in the photo, or an empty text. */
    String read() {
        try {
            Bitmap whole = photo == null ? null : load(photo, 1800);
            if (whole == null) return "";
            String code = decode(whole);
            /* A small code in a large photo: look again at the middle, at full size. */
            if (code.isEmpty()) {
                whole.recycle();
                whole = load(photo, 4200);
                if (whole != null) {
                    int w = whole.getWidth(), h = whole.getHeight();
                    code = decode(Bitmap.createBitmap(whole, w / 5, h / 5, w * 3 / 5, h * 3 / 5));
                }
            }
            return code;
        } catch (RuntimeException | OutOfMemoryError | IOException e) { return ""; }
        finally { forget(); }
    }

    private static Bitmap load(File file, int side) throws IOException {
        BitmapFactory.Options how = new BitmapFactory.Options();
        how.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getPath(), how);
        how.inJustDecodeBounds = false;
        how.inSampleSize = 1;
        while (Math.max(how.outWidth, how.outHeight) / how.inSampleSize > side) how.inSampleSize *= 2;
        Bitmap image = BitmapFactory.decodeFile(file.getPath(), how);
        if (image == null) return null;
        int turn = new ExifInterface(file.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        int degrees = turn == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : turn == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : turn == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        if (degrees == 0) return image;
        Matrix matrix = new Matrix();
        matrix.postRotate(degrees);
        return Bitmap.createBitmap(image, 0, 0, image.getWidth(), image.getHeight(), matrix, true);
    }

    private static String decode(Bitmap image) {
        int w = image.getWidth(), h = image.getHeight();
        int[] pixels = new int[w * h];
        image.getPixels(pixels, 0, w, 0, 0, w, h);
        LuminanceSource light = new RGBLuminanceSource(w, h, pixels);
        MultiFormatReader reader = new MultiFormatReader();
        reader.setHints(HINTS);
        for (int i = 0; i < 2; i++) {
            try { return reader.decodeWithState(new BinaryBitmap(i == 0 ? new HybridBinarizer(light) : new GlobalHistogramBinarizer(light))).getText().trim(); }
            catch (ReaderException ignored) { }
            finally { reader.reset(); }
        }
        return "";
    }
}
