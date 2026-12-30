package com.uchiha.debtstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;

import org.junit.Test;

import java.nio.ByteBuffer;
import java.util.Random;

/** The reader on frames like the camera's: labels small, tilted, blurred, dim, upside down, and pictures without any label. */
public class ReaderTest {
    private static final int W = 1920, H = 1080;
    private static final String[] CODES = {"6210000000014", "8690504037002", "4006381333931", "0012345678905"};

    /** A label in the middle of a full frame, as the sensor sees it when the phone is upright: turned by a quarter. */
    private static final class Shot {
        String code = CODES[0];
        BarcodeFormat format = BarcodeFormat.EAN_13;
        double module = 4, tilt = 0, dark = 45, bright = 215, noise = 5, shiftX = 0, shiftY = 0;
        int blur = 0, tall = 160;
        boolean upright = true, shade;
        long seed = 1;

        ByteBuffer take() throws Exception {
            BitMatrix m = new MultiFormatWriter().encode(code, format, 1, 1);
            int cols = m.getWidth();
            boolean square = m.getHeight() > 3;
            Random any = new Random(seed);
            double[] line = new double[W * H];
            double a = Math.toRadians(tilt + (upright ? 90 : 0)), cos = Math.cos(a), sin = Math.sin(a), wide = cols * module, high = square ? m.getHeight() * module : tall;
            for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
                double sum = 0;
                for (int s = 0; s < 4; s++) {
                    double px = x + (s % 2) * .5 + .25 - W / 2.0 - shiftX, py = y + (s / 2) * .5 + .25 - H / 2.0 - shiftY, u = px * cos + py * sin + wide / 2, v = -px * sin + py * cos + high / 2;
                    boolean paper = u > -12 * module && u < wide + 12 * module && v > -14 && v < high + 14;
                    boolean ink = u >= 0 && u < wide && v >= 0 && v < high && m.get((int) (u / module), square ? (int) (v / module) : 0);
                    sum += ink ? dark : paper ? bright : 118 + 20 * Math.sin(x * .013 + y * .021);
                }
                line[y * W + x] = sum / 4;
            }
            if (blur > 0) line = soft(soft(line, blur, 1, W), blur, W, H);
            byte[] out = new byte[W * H];
            for (int i = 0; i < out.length; i++) {
                double v = line[i] * (shade ? .45 + .55 * (i % W) / W : 1) + any.nextGaussian() * noise;
                out[i] = (byte) Math.max(0, Math.min(255, Math.round(v)));
            }
            return ByteBuffer.wrap(out);
        }

        private static double[] soft(double[] in, int r, int step, int n) {
            double[] out = new double[in.length];
            for (int i = 0; i < in.length; i++) {
                double t = 0;
                int c = 0;
                for (int k = -r; k <= r; k++) { int j = i + k * step; if (j >= 0 && j < in.length) { t += in[j]; c++; } }
                out[i] = t / c;
            }
            return out;
        }
    }

    /** How many frames it takes, or 99. */
    private static int frames(Shot shot, int most) throws Exception {
        Reader reader = new Reader();
        reader.window(.3f, .95f, shot.upright);
        for (int i = 1; i <= most; i++) {
            shot.seed = i;
            String got = reader.read(shot.take(), W, 1, W, H);
            /* A leading zero may be missing, as with every reader; the app finds the product either way. */
            if (!got.isEmpty()) { assertEquals(shot.code.replaceFirst("^0+", ""), got.replaceFirst("^0+", "")); return i; }
        }
        return 99;
    }

    @Test public void readsAPlainLabelInTheFirstFrame() throws Exception {
        for (String code : CODES) for (double module : new double[]{2.2, 3, 5, 8}) {
            Shot s = new Shot();
            s.code = code;
            s.module = module;
            assertEquals(code + " at " + module, 1, frames(s, 4));
        }
    }

    @Test public void readsATiltedLabel() throws Exception {
        for (double tilt : new double[]{-18, -10, 6, 14, 180, 172}) {
            Shot s = new Shot();
            s.tilt = tilt;
            assertTrue("tilted by " + tilt, frames(s, 4) <= 2);
        }
    }

    @Test public void readsALabelHeldTheOtherWay() throws Exception {
        Shot s = new Shot();
        s.tilt = 90;
        s.module = 3;
        assertTrue(frames(s, 4) <= 4);
    }

    @Test public void readsWhenThePhoneLiesOnItsSide() throws Exception {
        Shot s = new Shot();
        s.upright = false;
        assertEquals(1, frames(s, 4));
    }

    @Test public void readsBlurredDimAndShadedLabels() throws Exception {
        Shot soft = new Shot();
        soft.module = 4;
        soft.blur = 2;
        assertTrue("blurred", frames(soft, 8) <= 4);
        Shot dim = new Shot();
        dim.dark = 38;
        dim.bright = 88;
        dim.noise = 7;
        assertTrue("dim", frames(dim, 8) <= 4);
        dim.module = 2.6;
        dim.tilt = 5;
        assertTrue("dim and small", frames(dim, 8) <= 4);
        Shot shade = new Shot();
        shade.shade = true;
        assertTrue("shaded", frames(shade, 8) <= 4);
    }

    @Test public void readsTheOtherKindsOfCodes() throws Exception {
        Object[][] all = {{"ABC-1234", BarcodeFormat.CODE_128, 3.0}, {"UCH 77", BarcodeFormat.CODE_39, 3.6}, {"96385074", BarcodeFormat.EAN_8, 4.0}, {"10012345678902", BarcodeFormat.ITF, 3.6}, {"https://uchiha.example/p/77", BarcodeFormat.QR_CODE, 7.0}};
        for (Object[] one : all) {
            Shot s = new Shot();
            s.code = (String) one[0];
            s.format = (BarcodeFormat) one[1];
            s.module = (Double) one[2];
            assertTrue(s.format + "", frames(s, 8) <= 4);
        }
    }

    /** A camera rests its rows on a wider stride, and some phones leave a gap between the points of light. */
    @Test public void readsPicturesWithGaps() throws Exception {
        Shot s = new Shot();
        byte[] flat = s.take().array(), wide = new byte[(W + 64) * H];
        for (int y = 0; y < H; y++) System.arraycopy(flat, y * W, wide, y * (W + 64), W);
        Reader reader = new Reader();
        reader.window(.3f, .95f, true);
        assertEquals(s.code, reader.read(ByteBuffer.wrap(wide), W + 64, 1, W, H));
        byte[] apart = new byte[W * 2 * H];
        for (int i = 0; i < flat.length; i++) apart[i * 2] = flat[i];
        assertEquals(s.code, reader.read(ByteBuffer.wrap(apart), W * 2, 2, W, H));
    }

    /** What is outside the strip on the screen is not read, so the label beside it does not sneak in. */
    @Test public void seesOnlyTheStrip() throws Exception {
        Shot s = new Shot();
        s.module = 3;
        s.shiftX = 560;
        assertEquals(99, frames(s, 8));
    }

    /** Shelves, shirts and noise must not turn into products. A code is told only when two frames in a row agree, which is checked here too. */
    @Test public void inventsNothing() throws Exception {
        Reader reader = new Reader();
        reader.window(.3f, .95f, true);
        Random any = new Random(9);
        String last = "";
        int told = 0, seen = 0;
        for (int n = 0; n < 160; n++) {
            byte[] out = new byte[W * H];
            int kind = n % 4, period = 6 + any.nextInt(40);
            double turn = any.nextDouble() * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
            int[] widths = new int[400];
            for (int i = 0, at = 0; i < 400; i++) { at += 2 + any.nextInt(12); widths[i] = at; }
            for (int y = 0; y < H; y += 1) for (int x = 0; x < W; x += 1) {
                double u = x * cos + y * sin, v;
                if (kind == 0) v = 60 + 130 * (Math.floor(u / period) % 2 == 0 ? 1 : 0);
                else if (kind == 1) v = any.nextInt(256);
                else if (kind == 2) v = 40 + 170 * ((x / 37 + y / 23) % 3) / 2.0;
                else { int p = (int) Math.abs(u) % widths[399], i = java.util.Arrays.binarySearch(widths, p); v = ((i < 0 ? -i - 1 : i) % 2 == 0) ? 50 : 205; }
                out[y * W + x] = (byte) Math.max(0, Math.min(255, v + any.nextGaussian() * 6));
            }
            ByteBuffer frame = ByteBuffer.wrap(out);
            for (int k = 0; k < 4; k++) {
                String got = reader.read(frame, W, 1, W, H);
                if (!got.isEmpty()) { seen++; if (got.equals(last)) told++; }
                last = got;
            }
        }
        System.out.println("pictures without a label: " + seen + " of 640 looks saw a code, " + told + " would have been told");
        assertEquals(0, told);
    }

    /** The time it takes, printed for whoever reads the log. Every frame must be done before the next one comes, also on a slow phone. */
    @Test public void isQuick() throws Exception {
        Shot s = new Shot(), none = new Shot();
        none.module = .2;
        ByteBuffer with = s.take(), without = none.take();
        ByteBuffer near = ByteBuffer.allocateDirect(W * H), far = ByteBuffer.allocateDirect(W * H);
        near.put(with.array());
        far.put(without.array());
        Reader reader = new Reader();
        reader.window(.3f, .95f, true);
        for (int i = 0; i < 300; i++) { reader.read(near, W, 1, W, H); reader.read(far, W, 1, W, H); }
        long t = System.nanoTime();
        for (int i = 0; i < 400; i++) assertEquals(s.code, reader.read(near, W, 1, W, H));
        double hit = (System.nanoTime() - t) / 400e6;
        t = System.nanoTime();
        for (int i = 0; i < 400; i++) reader.read(far, W, 1, W, H);
        double miss = (System.nanoTime() - t) / 400e6;
        System.out.printf(java.util.Locale.ROOT, "one frame of 1920x1080: %.2f ms with a label, %.2f ms without%n", hit, miss);
        assertTrue("with a label " + hit, hit < 12);
        assertTrue("without " + miss, miss < 40);
    }
}
