package com.uchiha.debtstore;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;

import java.util.Arrays;

/**
 * The camera's live picture, laid over the place the page leaves for it. Every frame is read as it comes;
 * a code is told once, when two frames agree on it, and again only after it has left the picture.
 */
final class Scanner {
    interface Out {
        void code(String code);
        void state(String state, String why);
    }

    static final int ASK = 223;
    private static final int GONE_MS = 900, WIDTH = 1920, HEIGHT = 1080;
    private final Activity app;
    private final FrameLayout root;
    private final Out out;
    private final Reader reader = new Reader();
    private FrameLayout box;
    private TextureView view;
    private Aim aim;
    private HandlerThread thread;
    private Handler work;
    private CameraDevice camera;
    private CameraCaptureSession session;
    private CaptureRequest.Builder request;
    private ImageReader frames;
    private Size size = new Size(WIDTH, HEIGHT);
    private int turn = 90;
    private boolean wanted, light, opening, asked;
    private String last = "", maybe = "";
    private long lastAt, maybeAt, spent;
    private int seen;

    Scanner(Activity app, FrameLayout root, Out out) { this.app = app; this.root = root; this.out = out; }

    boolean shown() { return wanted; }

    /** Puts the picture at this place, in pixels of the screen, and starts the camera when it is not running. */
    void show(int x, int y, int w, int h) {
        if (app.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            if (asked) return;
            asked = true;
            app.requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK);
            return;
        }
        wanted = true;
        if (box == null) build();
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(w, h);
        at.leftMargin = x;
        at.topMargin = y;
        at.gravity = android.view.Gravity.TOP | android.view.Gravity.LEFT;
        box.setLayoutParams(at);
        box.setVisibility(View.VISIBLE);
        box.setKeepScreenOn(true);
        view.post(this::fit);
        if (camera == null && !opening && view.isAvailable()) open();
    }

    /** The person has answered whether the camera may be used. */
    void answered(boolean yes) {
        asked = false;
        out.state(yes ? "ready" : "denied", "");
    }

    void hide() {
        wanted = false;
        if (box != null) { box.setVisibility(View.GONE); box.setKeepScreenOn(false); }
        close();
    }

    void light(boolean on) {
        light = on;
        if (request == null || session == null) return;
        request.set(CaptureRequest.FLASH_MODE, on ? CaptureRequest.FLASH_MODE_TORCH : CaptureRequest.FLASH_MODE_OFF);
        try { session.setRepeatingRequest(request.build(), null, work); } catch (CameraAccessException | RuntimeException ignored) { }
    }

    private void build() {
        float dp = app.getResources().getDisplayMetrics().density;
        box = new FrameLayout(app);
        box.setBackgroundColor(Color.BLACK);
        box.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), 16 * dp); }
        });
        box.setClipToOutline(true);
        view = new TextureView(app);
        view.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int w, int h) { if (wanted && camera == null && !opening) open(); }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) { fit(); }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) { close(); return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture s) { }
        });
        aim = new Aim(app, dp);
        ViewGroup.LayoutParams all = new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        box.addView(view, all);
        box.addView(aim, all);
        root.addView(box);
    }

    @SuppressLint("MissingPermission") // asked for in show()
    private void open() {
        opening = true;
        CameraManager cameras = app.getSystemService(CameraManager.class);
        try {
            String pick = null;
            for (String id : cameras.getCameraIdList()) {
                Integer side = cameras.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                if (pick == null || side != null && side == CameraCharacteristics.LENS_FACING_BACK) pick = id;
                if (side != null && side == CameraCharacteristics.LENS_FACING_BACK) break;
            }
            if (pick == null) { fail("لا توجد كاميرا على هذا الجهاز."); return; }
            CameraCharacteristics about = cameras.getCameraCharacteristics(pick);
            Integer sensor = about.get(CameraCharacteristics.SENSOR_ORIENTATION);
            turn = sensor == null ? 90 : sensor;
            size = choose(about.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP));
            thread = new HandlerThread("barcode");
            thread.start();
            work = new Handler(thread.getLooper());
            frames = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.YUV_420_888, 2);
            frames.setOnImageAvailableListener(this::read, work);
            cameras.openCamera(pick, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice device) {
                    app.runOnUiThread(() -> { opening = false; camera = device; if (wanted && view.isAvailable()) start(about); else close(); });
                }
                @Override public void onDisconnected(CameraDevice device) { app.runOnUiThread(() -> { opening = false; camera = device; close(); out.state("off", ""); }); }
                @Override public void onError(CameraDevice device, int error) { app.runOnUiThread(() -> { camera = device; fail("الكاميرا مشغولة مع تطبيق آخر."); }); }
            }, work);
        } catch (CameraAccessException | RuntimeException e) { fail("تعذر فتح الكاميرا."); }
    }

    /** The largest picture up to full HD: small labels need the points, and every frame still has to be read in time. */
    private static Size choose(StreamConfigurationMap map) {
        Size best = null;
        Size[] all = map == null ? null : map.getOutputSizes(ImageFormat.YUV_420_888);
        if (all != null) for (Size s : all) {
            if (s.getWidth() > WIDTH || s.getHeight() > HEIGHT) continue;
            boolean wide = s.getWidth() * 9 == s.getHeight() * 16, was = best != null && best.getWidth() * 9 == best.getHeight() * 16;
            if (best == null || wide && !was || wide == was && s.getWidth() * s.getHeight() > best.getWidth() * best.getHeight()) best = s;
        }
        return best == null ? new Size(1280, 720) : best;
    }

    @SuppressWarnings("deprecation") // the newer call needs Android 9, this one serves all
    private void start(CameraCharacteristics about) {
        try {
            SurfaceTexture texture = view.getSurfaceTexture();
            texture.setDefaultBufferSize(size.getWidth(), size.getHeight());
            Surface screen = new Surface(texture);
            request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            request.addTarget(screen);
            request.addTarget(frames.getSurface());
            request.set(CaptureRequest.CONTROL_AF_MODE, sharp(about));
            request.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
            Range<Integer> pace = pace(about.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES));
            if (pace != null) request.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, pace);
            /* A little closer than the lens shows: the label can be held where the lens is able to focus, and still fills the picture. */
            Rect whole = about.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
            Float most = about.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM);
            if (whole != null && most != null && most >= 1.5f) {
                int w = Math.round(whole.width() / 1.5f), h = Math.round(whole.height() / 1.5f), x = (whole.width() - w) / 2, y = (whole.height() - h) / 2;
                request.set(CaptureRequest.SCALER_CROP_REGION, new Rect(x, y, x + w, y + h));
            }
            if (light) request.set(CaptureRequest.FLASH_MODE, CaptureRequest.FLASH_MODE_TORCH);
            camera.createCaptureSession(Arrays.asList(screen, frames.getSurface()), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession made) {
                    app.runOnUiThread(() -> {
                        if (camera == null) return;
                        session = made;
                        try { made.setRepeatingRequest(request.build(), null, work); fit(); out.state("on", ""); }
                        catch (CameraAccessException | RuntimeException e) { fail("تعذر تشغيل الكاميرا."); }
                    });
                }
                @Override public void onConfigureFailed(CameraCaptureSession made) { app.runOnUiThread(() -> fail("تعذر تشغيل الكاميرا.")); }
            }, work);
        } catch (CameraAccessException | RuntimeException e) { fail("تعذر تشغيل الكاميرا."); }
    }

    private static int sharp(CameraCharacteristics about) {
        int[] can = about.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
        int best = CaptureRequest.CONTROL_AF_MODE_OFF;
        if (can != null) for (int mode : can) {
            if (mode == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE) return mode;
            if (mode == CaptureRequest.CONTROL_AF_MODE_AUTO) best = mode;
        }
        return best;
    }

    private static Range<Integer> pace(Range<Integer>[] can) {
        Range<Integer> best = null;
        if (can != null) for (Range<Integer> r : can) if (r.getUpper() <= 30 && (best == null || r.getUpper() > best.getUpper() || r.getUpper().equals(best.getUpper()) && r.getLower() > best.getLower())) best = r;
        return best;
    }

    /** The picture fills its place without being stretched; what does not fit is cut off evenly. */
    private void fit() {
        if (view == null || view.getWidth() == 0 || view.getHeight() == 0) return;
        float w = view.getWidth(), h = view.getHeight();
        int held = app.getWindowManager().getDefaultDisplay().getRotation() * 90;
        boolean upright = (turn - held + 360) % 180 != 0;
        float pw = upright ? size.getHeight() : size.getWidth(), ph = upright ? size.getWidth() : size.getHeight(), k = Math.max(w / pw, h / ph);
        Matrix m = new Matrix();
        if (held % 180 == 0) m.setScale(pw * k / w, ph * k / h, w / 2, h / 2);
        else {
            /* Held on its side, the picture arrives turned for the upright phone. */
            m.setScale(ph * k / w, pw * k / h, w / 2, h / 2);
            m.postRotate(held == 90 ? -90 : 90, w / 2, h / 2);
        }
        view.setTransform(m);
        reader.window(upright ? h / (ph * k) : w / (pw * k), upright ? w / (pw * k) : h / (ph * k), upright);
    }

    private void read(ImageReader from) {
        String code;
        long start = System.nanoTime();
        try (Image image = from.acquireLatestImage()) {
            if (image == null) return;
            Image.Plane light = image.getPlanes()[0];
            code = reader.read(light.getBuffer(), light.getRowStride(), light.getPixelStride(), image.getWidth(), image.getHeight());
        } catch (IllegalStateException e) { return; /* the camera is closing */ }
        spent += System.nanoTime() - start;
        if (++seen == 40) { Log.i("DaftarScan", "40 frames of " + size + ", " + spent / 40_000_000 + " ms each"); seen = 0; spent = 0; }
        if (code.isEmpty()) return;
        long now = SystemClock.elapsedRealtime();
        if (code.equals(last) && now - lastAt < GONE_MS) { lastAt = now; return; }
        if (!code.equals(maybe) || now - maybeAt > 600) { maybe = code; maybeAt = now; return; }
        last = code;
        lastAt = now;
        maybe = "";
        app.runOnUiThread(() -> { if (!wanted) return; aim.hit(); out.code(code); });
    }

    private void fail(String why) {
        opening = false;
        hide();
        out.state("error", why);
    }

    private void close() {
        opening = false;
        if (session != null) try { session.close(); } catch (RuntimeException ignored) { }
        if (camera != null) try { camera.close(); } catch (RuntimeException ignored) { }
        if (frames != null) frames.close();
        if (thread != null) thread.quitSafely();
        session = null;
        camera = null;
        request = null;
        frames = null;
        thread = null;
        work = null;
        last = maybe = "";
    }

    /** Four corners and the line to hold the label on. It turns green for a moment when a code is read. */
    private static final class Aim extends View {
        private final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float dp;
        private boolean green;

        Aim(Context app, float dp) {
            super(app);
            this.dp = dp;
            pen.setStyle(Paint.Style.STROKE);
            pen.setStrokeCap(Paint.Cap.ROUND);
        }

        void hit() {
            green = true;
            invalidate();
            postDelayed(() -> { green = false; invalidate(); }, 260);
        }

        @Override protected void onDraw(Canvas on) {
            float w = getWidth(), h = getHeight(), m = 14 * dp, l = 20 * dp;
            pen.setColor(green ? Color.rgb(79, 224, 162) : Color.WHITE);
            pen.setStrokeWidth(3 * dp);
            for (int i = 0; i < 4; i++) {
                float x = i % 2 == 0 ? m : w - m, y = i < 2 ? m : h - m, dx = i % 2 == 0 ? l : -l, dy = i < 2 ? l : -l;
                on.drawLine(x, y, x + dx, y, pen);
                on.drawLine(x, y, x, y + dy, pen);
            }
            pen.setColor(green ? Color.rgb(79, 224, 162) : Color.rgb(240, 66, 86));
            pen.setStrokeWidth((green ? 4 : 2) * dp);
            on.drawLine(m * 2.4f, h / 2, w - m * 2.4f, h / 2, pen);
        }
    }
}
