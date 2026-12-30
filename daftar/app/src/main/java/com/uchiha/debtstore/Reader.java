package com.uchiha.debtstore;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.ReaderException;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;

import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;

/**
 * Finds a code in one frame of the camera. The light of the picture is taken over in one piece, and then only the lines that are
 * looked at are read, so most frames cost a millisecond or two. Harder looks are spread over the frames that follow.
 */
final class Reader {
    private static final Map<DecodeHintType, Object> LINES = hints(false), SLOW = hints(true), SQUARES = new EnumMap<>(DecodeHintType.class);
    static {
        SQUARES.put(DecodeHintType.POSSIBLE_FORMATS, Arrays.asList(BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX));
    }
    private static Map<DecodeHintType, Object> hints(boolean harder) {
        Map<DecodeHintType, Object> h = new EnumMap<>(DecodeHintType.class);
        h.put(DecodeHintType.POSSIBLE_FORMATS, Arrays.asList(BarcodeFormat.EAN_13, BarcodeFormat.UPC_A, BarcodeFormat.EAN_8, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF));
        if (harder) h.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        return h;
    }

    private final MultiFormatReader lines = new MultiFormatReader(), slow = new MultiFormatReader(), squares = new MultiFormatReader();
    private volatile float across = .4f, along = 1f;
    private volatile boolean upright = true;
    private int turn;
    private byte[] plane = new byte[0];

    Reader() {
        lines.setHints(LINES);
        slow.setHints(SLOW);
        squares.setHints(SQUARES);
    }

    /** Which part of the frame the person sees: how much of its long side and of its short side, and whether the phone is held upright. */
    void window(float seenAcross, float seenAlong, boolean upright) {
        across = Math.max(.12f, Math.min(1f, seenAcross * 1.15f));
        along = Math.max(.12f, Math.min(1f, seenAlong));
        this.upright = upright;
    }

    /** The code in this frame, or an empty text. */
    String read(ByteBuffer picture, int row, int step, int w, int h) {
        int n = turn++;
        ByteBuffer all = picture.duplicate();
        all.rewind();
        if (plane.length < all.remaining()) plane = new byte[all.remaining()];
        all.get(plane, 0, all.remaining());
        byte[] light = plane;
        /* The strip on the screen is a band across the frame; its lines run along the frame's short side when the phone is upright. */
        int bw = Math.max(64, Math.round((upright ? across : along) * w)), bh = Math.max(64, Math.round((upright ? along : across) * h));
        int x = (w - bw) / 2, y = (h - bh) / 2;
        Frame flat = new Frame(light, row, step, x, y, bw, bh, upright, 1);
        String code = look(lines, new BinaryBitmap(new GlobalHistogramBinarizer(flat)));
        if (!code.isEmpty()) return code;
        /* In a dim shop each line is full of grain. Nine lines beside each other carry the same bars and different grain. */
        code = look(lines, new BinaryBitmap(new GlobalHistogramBinarizer(new Frame(light, row, step, x, y, bw, bh, upright, 9))));
        if (!code.isEmpty()) return code;
        switch (n % 4) {
            case 0: return look(slow, new BinaryBitmap(new GlobalHistogramBinarizer(new Frame(light, row, step, x, y, bw, bh, upright, 3))));
            case 1: return look(lines, new BinaryBitmap(new GlobalHistogramBinarizer(new Frame(light, row, step, x, y, bw, bh, !upright, 3)))); /* the label held the other way */
            case 2: return look(lines, new BinaryBitmap(new HybridBinarizer(flat))); /* shade across the label */
            default: return look(squares, new BinaryBitmap(new HybridBinarizer(flat)));
        }
    }

    private static String look(MultiFormatReader with, BinaryBitmap at) {
        try {
            Result found = with.decodeWithState(at);
            String text = found.getText().trim();
            /* Short codes without a check digit are too easily seen in stripes that are none. */
            return text.length() < (found.getBarcodeFormat() == BarcodeFormat.ITF ? 8 : 4) ? "" : text;
        } catch (ReaderException e) { return ""; }
        finally { with.reset(); }
    }

    /** A window of the camera's light plane, as it lies or turned by a quarter. Each line may be the middle of several. */
    static final class Frame extends LuminanceSource {
        private final byte[] light;
        private final int row, step, x, y, thick;
        private final boolean turned;
        private int[] sum;

        Frame(byte[] light, int row, int step, int x, int y, int w, int h, boolean turned, int thick) {
            super(turned ? h : w, turned ? w : h);
            this.light = light;
            this.row = row;
            this.step = step;
            this.x = x;
            this.y = y;
            this.turned = turned;
            this.thick = thick;
        }

        @Override public byte[] getRow(int line, byte[] into) {
            int n = getWidth();
            byte[] out = into == null || into.length < n ? new byte[n] : into;
            int next = turned ? row : step;
            if (thick == 1) {
                for (int i = 0, at = start(line); i < n; i++, at += next) out[i] = light[at];
                return out;
            }
            if (sum == null) sum = new int[n]; else Arrays.fill(sum, 0);
            for (int k = 0; k < thick; k++) {
                int beside = Math.max(0, Math.min(getHeight() - 1, line + k - thick / 2));
                for (int i = 0, at = start(beside); i < n; i++, at += next) sum[i] += light[at] & 255;
            }
            for (int i = 0; i < n; i++) out[i] = (byte) (sum[i] / thick);
            return out;
        }

        private int start(int line) { return turned ? y * row + (x + line) * step : (y + line) * row + x * step; }

        @Override public byte[] getMatrix() {
            int w = getWidth(), h = getHeight();
            byte[] out = new byte[w * h], one = new byte[w];
            for (int i = 0; i < h; i++) System.arraycopy(getRow(i, one), 0, out, i * w, w);
            return out;
        }
    }
}
