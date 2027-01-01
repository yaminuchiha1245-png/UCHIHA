package com.uchiha.debtstore;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.biometrics.BiometricPrompt;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

/** One screen that holds the app's pages, and the {@link Bridge} through which they reach the phone. */
public class MainActivity extends Activity {
    private static final String SERVER = "https://jmluqclcwwuldwhaspgz.supabase.co";
    private static final String SERVER_KEY = "sb_publishable_zhOXbcCDipCmq0TGC3kQJA_32IaYRZq";
    private static final String RATES = "https://lirascope.syria-cloud.sy/api/v1/rates/";
    private static final String CHANNEL = "debt_alerts";
    private static final int PICK_BACKUP = 4107, PICK_COPY = 4112, PHOTO = 4312;
    /** What shows behind the pages while they open: the ground of their dark and of their light look. */
    private static final int DARK = Color.rgb(16, 21, 27), LIGHT = Color.rgb(243, 245, 249);
    /** The app this one grew out of. Where both are on the phone, its book can be brought over. */
    private static final String FIRST = "com.uchiha.debtstore";
    /** The pages lie behind the phone's bars. */
    @SuppressWarnings("deprecation") private static final int BEHIND = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;

    private Keys keys;
    /** Shop requests may overlap, so a slow one does not hold up the others. The service and files are handled one at a time, in order. */
    private final ExecutorService net = Executors.newFixedThreadPool(4), desk = Executors.newSingleThreadExecutor(), disk = Executors.newSingleThreadExecutor();
    private WebView web;
    private Vault book;
    private Blocks blocks;
    private Scanner scanner;
    private Cloud cloud;
    private Live live;
    private DebtService service;
    private Files files;
    private Barcode barcode;
    private ConnectivityManager.NetworkCallback watcher;
    private volatile boolean unreadable;
    private boolean full, light;
    private volatile int above, below, beside;

    /* ---- the window ---- */
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        light = getSharedPreferences("look", MODE_PRIVATE).getBoolean("light", false);
        File place = new File(getFilesDir(), "book"), days = new File(getFilesDir(), "days");
        keys = new Keys(new File(getFilesDir(), "keys"), () -> saved(place) || saved(days) || !getSharedPreferences("uchiha_secure_state_v1", MODE_PRIVATE).getAll().isEmpty());
        book = new Vault(place, keys);
        blocks = new Blocks(days, keys);
        turn(false);
        files = new Files(this);
        barcode = new Barcode(this);
        service = new DebtService(this, keys, SERVER + "/functions/v1/debt-service", SERVER_KEY);
        cloud = new Cloud(SERVER, SERVER_KEY, new Cloud.Memory() {
            private final SharedPreferences kept = getSharedPreferences("uchiha_cloud_session_v1", MODE_PRIVATE);
            @Override public String read() {
                String packed = kept.getString("session", "");
                try { return packed.isEmpty() ? "" : keys.decrypt(packed); } catch (Exception e) { return ""; }
            }
            @Override public void write(String session) throws Exception {
                SharedPreferences.Editor edit = kept.edit();
                if (session == null) edit.clear(); else edit.putString("session", keys.encrypt(session));
                if (!edit.commit()) throw new IOException("session not saved");
            }
        });
        live = new Live(SERVER, SERVER_KEY, cloud::access, (type, body) -> call("onCloudRealtimeEvent", type, body));
        cloud.renewed = live::token;

        notifications();
        frame();
        watch();
        web.loadUrl("file:///android_asset/index.html");
    }

    /** The pages draw behind the status bar and the navigation bar, and are told how much those cover. */
    @SuppressWarnings("deprecation") // the older calls serve Android 8 to 10
    private void frame() {
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) getWindow().setDecorFitsSystemWindows(false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(light ? LIGHT : DARK);
        web = pages();
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        scanner = new Scanner(this, root, new Scanner.Out() {
            @Override public void code(String code) { call("onScanCode", code); }
            @Override public void state(String state, String why) { call("onScanState", state, why); }
        });
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left, right, up, down, keyboard;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left; right = bars.right; up = bars.top; down = bars.bottom;
                keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                /* Before Android 11 an open keyboard is counted as part of the bottom bar; the stable size is the bar alone. */
                left = insets.getSystemWindowInsetLeft(); right = insets.getSystemWindowInsetRight(); up = insets.getSystemWindowInsetTop(); down = insets.getStableInsetBottom();
                keyboard = insets.getSystemWindowInsetBottom();
            }
            float dp = getResources().getDisplayMetrics().density;
            /* The laptop view keeps only a little room for the thin line of gesture navigation. Buttons that can be touched keep all of theirs. */
            if (full && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) down = Math.max(touched(insets), Math.min(down, Math.round(10 * dp)));
            boolean typing = keyboard > down;
            /* Above the keyboard there is no bar left to avoid. */
            view.setPadding(left, 0, right, typing ? keyboard : 0);
            int top = Math.round(up / dp), bottom = typing ? 0 : Math.round(down / dp);
            beside = Math.round(left / dp);
            if (top != above || bottom != below) {
                above = top;
                below = bottom;
                js("window.onInsets&&onInsets(" + top + "," + bottom + ")");
            }
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        root.requestApplyInsets();
        bars();
    }

    /** Upright on a phone, on its side for the laptop view. A tablet turns as it is held. */
    private void turn(boolean wide) {
        boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
        setRequestedOrientation(tablet ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : wide ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        if (full != (wide && !tablet)) { full = !full; bars(); }
    }

    /** How much of the bottom is taken by buttons of the phone that a finger can press. */
    @SuppressWarnings("deprecation") // the older call serves Android 10
    private static int touched(WindowInsets insets) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? insets.getInsets(WindowInsets.Type.tappableElement()).bottom : Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? insets.getTappableElementInsets().bottom : 0;
    }

    /** The person chose the dark or the light look. The clock always lies on the bar in the colour of the shop; the phone's own buttons lie on the page. */
    private void look(boolean day) {
        if (light != day) getSharedPreferences("look", MODE_PRIVATE).edit().putBoolean("light", day).apply();
        light = day;
        if (web == null) return;
        web.setBackgroundColor(day ? LIGHT : DARK);
        ((View) web.getParent()).setBackgroundColor(day ? LIGHT : DARK);
        bars();
    }

    /** A phone on its side is low: the laptop view takes the bar of the clock, which comes back with a swipe from the edge. The bar the phone is steered with stays:
        when an app hides it, Android lays a note of its own over the page the first time. */
    @SuppressWarnings("deprecation") // the older call serves Android 8 to 10
    private void bars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().getDecorView(); // before the window has its frame, asking for its bars stops the app
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (full) bars.hide(WindowInsets.Type.statusBars()); else bars.show(WindowInsets.Type.statusBars());
            bars.setSystemBarsAppearance(light ? WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS : 0, WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS | WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
        } else getWindow().getDecorView().setSystemUiVisibility(BEHIND | (light ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0) | (full ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0));
    }

    /** A copy of a book was handed in at the {@link Door}. Pages that are only now opening ask for it themselves. */
    @Override protected void onResume() {
        super.onResume();
        if (Door.any()) call("onNativeIncoming");
    }

    /** The camera belongs to whoever is in front. */
    @Override protected void onPause() {
        super.onPause();
        if (scanner != null && scanner.shown()) { scanner.hide(); call("onScanState", "off", ""); }
    }

    @Override public void onRequestPermissionsResult(int code, String[] what, int[] answers) {
        super.onRequestPermissionsResult(code, what, answers);
        if (code == Scanner.ASK) scanner.answered(answers.length > 0 && answers[0] == PackageManager.PERMISSION_GRANTED);
    }

    /** The test app: its own name, its own empty book, open to a computer that looks into it. */
    private boolean test() { return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

    private WebView pages() {
        WebView view = new WebView(this);
        view.setBackgroundColor(light ? LIGHT : DARK);
        view.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        /* A larger font chosen in the phone's settings is respected as far as the screens have room for it. */
        settings.setTextZoom(Math.max(100, Math.min(115, Math.round(getResources().getConfiguration().fontScale * 100))));
        /* The test build can be looked into from a computer; the released one cannot. */
        WebView.setWebContentsDebuggingEnabled(test());
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) { return leave(request.getUrl()); }
            /* The system closed the page's process to free memory. Everything is saved, so open it again. */
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) { recreate(); return true; }
        });
        view.addJavascriptInterface(new Bridge(), "Android");
        return view;
    }

    /** Links never open inside the app: calls go to the dialer, everything else to its own app. */
    private boolean leave(Uri link) {
        String scheme = String.valueOf(link.getScheme()).toLowerCase(Locale.ROOT);
        if ("file".equals(scheme) && String.valueOf(link.getPath()).startsWith("/android_asset/")) return false;
        try {
            if ("tel".equals(scheme)) startActivity(new Intent(Intent.ACTION_DIAL, link));
            else if ("https".equals(scheme)) startActivity(new Intent(Intent.ACTION_VIEW, link));
        } catch (ActivityNotFoundException e) { say("لا يوجد تطبيق يفتح هذا الرابط"); }
        return true;
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.appBack?appBack():false", handled -> { if (!"true".equals(handled)) super.onBackPressed(); });
    }

    @Override protected void onDestroy() {
        scanner.hide();
        if (watcher != null) try { getSystemService(ConnectivityManager.class).unregisterNetworkCallback(watcher); } catch (RuntimeException ignored) { }
        cloud.renewed = null;
        live.close();
        net.shutdownNow();
        desk.shutdownNow();
        disk.shutdown();
        WebView old = web;
        web = null;
        ((FrameLayout) old.getParent()).removeView(old);
        old.destroy();
        super.onDestroy();
    }

    /** The moment the internet returns. */
    private void watch() {
        watcher = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network network) { live.hurry(); }
        };
        try { getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(watcher); } catch (RuntimeException e) { watcher = null; }
    }

    /* ---- speaking to the pages ---- */
    private void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    /** Calls a page function. Texts are quoted; JSON objects are passed as they are. */
    private void call(String name, Object... values) {
        StringBuilder code = new StringBuilder("window.").append(name).append("&&").append(name).append('(');
        for (int i = 0; i < values.length; i++) {
            if (i > 0) code.append(',');
            code.append(values[i] instanceof String ? JSONObject.quote((String) values[i]) : String.valueOf(values[i]));
        }
        js(code.append(')').toString());
    }

    private void say(String text) { runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_SHORT).show()); }

    private void later(ExecutorService where, Runnable work) {
        try { where.execute(work); } catch (RejectedExecutionException ignored) { /* the app is closing */ }
    }

    private static JSONObject failed(String why) {
        try { return new JSONObject().put("ok", false).put("error", why == null ? "" : why); } catch (JSONException e) { return new JSONObject(); }
    }

    /* ---- the book ---- */
    private static final String[] OLD_SLOTS = {"state", "state_prev1", "state_prev2", "state_prev3"};

    private static boolean saved(File dir) { String[] all = dir.list(); return all != null && all.length > 0; }

    /** Also asked again by the owner when the first answer was that it does not open: the phone's key store may only have been slow. */
    String openBook() {
        try {
            unreadable = false;
            if (book.used()) {
                String text = book.load();
                if (book.fellBack()) say("استُرجعت آخر نسخة سليمة من الدفتر");
                return text;
            }
            return openOldBook();
        } catch (Vault.Unreadable e) {
            unreadable = true;
            return "{\"__read_error\":true}";
        }
    }

    /** Versions before 2.0 kept the book elsewhere. It is read from there once and left there untouched. */
    private String openOldBook() throws Vault.Unreadable {
        SharedPreferences old = getSharedPreferences("uchiha_secure_state_v1", MODE_PRIVATE);
        boolean any = false;
        for (String slot : OLD_SLOTS) {
            String packed = old.getString(slot, "");
            if (packed.isEmpty()) continue;
            try {
                String text = keys.decrypt(packed);
                new JSONObject(text);
                return text;
            } catch (Exception e) { any = true; }
        }
        if (any) throw new Vault.Unreadable();
        return "";
    }

    boolean saveBook(String text) {
        try {
            if (unreadable || text == null || !text.startsWith("{")) return false;
            book.save(text);
            return true;
        } catch (Exception | OutOfMemoryError e) { return false; }
    }

    /** The owner chose to replace the book. What was there is set aside first. */
    private boolean replaceBook(String text) {
        try {
            JSONObject incoming = new JSONObject(text);
            for (String part : new String[]{"clients", "entries", "accounts"}) if (incoming.optJSONArray(part) == null) return false;
            if (!incoming.optBoolean("setupDone")) return false;
            book.checkpoint("before-restore");
            keys.renew();
            book.save(text);
            unreadable = false;
            return true;
        } catch (Exception | OutOfMemoryError e) { return false; }
    }

    /* ---- exchange rate ---- */
    private JSONObject rates() {
        try {
            JSONObject usd = fetch(RATES + "usd-based?lang=ar");
            double lira = rate(usd.optJSONArray("rates"), "TRY"), pound = Double.NaN;
            if (!(lira > 0)) return failed("no rate");
            String at = usd.optString("timestampUtc", "");
            try { /* the Syrian pound is extra; the app works without it */
                JSONObject latest = fetch(RATES + "latest?currencies=USD&lang=ar");
                for (String list : new String[]{"effectiveRates", "marketRates", "cbsRates"}) if (!(pound > 0)) pound = rate(latest.optJSONArray(list), "USD");
                at = latest.optString("timestampUtc", at);
            } catch (Exception ignored) { }
            if (!(pound > 0)) pound = 0;
            return new JSONObject().put("ok", true).put("usdTry", lira).put("usdSyp", pound).put("trySyp", pound / lira).put("source", "LiraScope").put("timestamp", at);
        } catch (Exception e) { return failed(e.getMessage()); }
    }

    private static JSONObject fetch(String address) throws Exception {
        HttpURLConnection link = (HttpURLConnection) new URL(address).openConnection();
        link.setConnectTimeout(12000);
        link.setReadTimeout(12000);
        link.setRequestProperty("Accept", "application/json");
        if (link.getResponseCode() != 200) throw new IOException("HTTP " + link.getResponseCode());
        return new JSONObject(Cloud.text(link.getInputStream()));
    }

    private static double rate(JSONArray list, String currency) {
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject row = list.optJSONObject(i);
            if (row == null || !currency.equalsIgnoreCase(row.optString("currency"))) continue;
            double middle = row.optDouble("mid", 0), buy = row.optDouble("buy", 0), sell = row.optDouble("sell", 0);
            return middle > 0 ? middle : buy > 0 && sell > 0 ? (buy + sell) / 2 : Double.NaN;
        }
        return Double.NaN;
    }

    /* ---- notifications ---- */
    private void notifications() {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "تنبيهات الديون", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("تجاوز سقف الدين وتغيّر سعر الصرف");
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 221);
    }

    private void notice(String title, String body) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        getSystemService(NotificationManager.class).notify((int) (System.currentTimeMillis() & 0xFFFFFFF), new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_notice).setColor(Color.rgb(47, 91, 199)).setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(open).build());
    }

    /* ---- answers from other screens ---- */
    private void open(Intent intent, int code, String missing) {
        try { startActivityForResult(intent, code); }
        catch (ActivityNotFoundException | SecurityException e) { say(missing); onActivityResult(code, RESULT_CANCELED, null); }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri picked = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PHOTO) {
            if (result != RESULT_OK) { barcode.forget(); call("onNativeBarcodeCancelled"); return; }
            later(disk, () -> {
                String value = barcode.read();
                if (!value.isEmpty()) { call("onNativeBarcodeScanned", value); return; }
                say("لم يُقرأ الباركود. قرّبه من الكاميرا وصوّره مرة ثانية");
                call("onNativeBarcodeCancelled");
            });
        } else if (code == PICK_BACKUP) {
            if (picked == null) { call("onNativeBackupCancelled"); return; }
            later(net, () -> {
                try { call("onNativeBackupPicked", files.read(picked)); }
                catch (Exception | OutOfMemoryError e) { say("تعذرت قراءة الملف"); call("onNativeBackupCancelled"); }
            });
        } else if (code == PICK_COPY) {
            if (picked != null) files.useCopy(picked);
            call("onNativeDriveFolderSelected", picked != null);
        }
    }

    /** What the pages may ask of the phone. Every answer that needs time comes back through a page function. */
    public final class Bridge {
        /* the book */
        @JavascriptInterface public String loadSecureState() { return openBook(); }
        @JavascriptInterface public boolean saveSecureStateChecked(String text) { return saveBook(text); }
        @JavascriptInterface public boolean restoreSecureState(String text) { return replaceBook(text); }
        @JavascriptInterface public String hashPin(String pin) { return Keys.pin(pin); }

        /* the small files beside it: a day of sales each */
        @JavascriptInterface public boolean blockSave(String name, String text) { return blocks.save(name, text); }
        @JavascriptInterface public String blockLoad(String name) { return blocks.load(name); }
        @JavascriptInterface public String blockList() { return blocks.list(); }
        @JavascriptInterface public boolean blockClear() { return blocks.clear(); }

        /** The very first versions kept the book inside the page. A sealed copy is set aside before it moves. */
        @JavascriptInterface public boolean preserveLegacyState(String text) {
            File file = new File(new File(getFilesDir(), "debt_recovery"), "legacy-before-v145.enc");
            if (file.exists()) return true;
            if (!file.getParentFile().isDirectory() && !file.getParentFile().mkdirs()) return false;
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(keys.encrypt(text).getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
                return true;
            } catch (Exception e) { return false; }
        }

        /* the shared shop */
        @JavascriptInterface public String cloudStatus() { return cloud.status().toString(); }
        @JavascriptInterface public void cloudAuth(String action, String email, String password, String id) {
            later(net, () -> {
                JSONObject answer;
                try { answer = cloud.sign(action, email, password); } catch (Exception e) { answer = failed(e.getMessage()); }
                call("onCloudNativeResult", id, answer);
            });
        }
        @JavascriptInterface public void cloudRequest(String method, String path, String body, String id) {
            later(net, () -> {
                JSONObject answer;
                try { answer = cloud.request(method, path, body); } catch (Exception | OutOfMemoryError e) { answer = failed(e.getMessage()); }
                call("onCloudNativeResult", id, answer);
            });
        }
        @JavascriptInterface public void cloudRealtimeStart(String shop, String more) { live.start(shop, "pos".equals(more)); }
        @JavascriptInterface public void cloudRealtimeStop() { live.stop(); }

        /* activation and the company's service */
        @JavascriptInterface public String serviceStatus() {
            JSONObject now = service.status();
            try { now.put("test", test()).put("app_name", getString(R.string.app_name)); } catch (JSONException ignored) { }
            return now.toString();
        }
        @JavascriptInterface public void serviceRequest(String action, String values, String id) {
            later(desk, () -> {
                JSONObject answer;
                try { answer = service.request(action, values); } catch (Exception | OutOfMemoryError e) { answer = DebtService.error("SERVICE_UNAVAILABLE"); }
                call("onDebtServiceResult", id, answer);
            });
        }

        /* files */
        @JavascriptInterface public void shareFile(String base64, String name, String mime) { export(name, mime, Base64.decode(base64, Base64.DEFAULT)); }
        @JavascriptInterface public void exportCsv(String text, String name) { export(name, "text/csv", ("\uFEFF" + text).getBytes(StandardCharsets.UTF_8)); }
        @JavascriptInterface public void exportBackup(String text, String name) { export(name, "application/json", text.getBytes(StandardCharsets.UTF_8)); }
        private void export(String name, String mime, byte[] data) {
            later(disk, () -> {
                try {
                    Uri uri = files.save(name, mime, data);
                    runOnUiThread(() -> { if (!files.share(uri, mime, name)) say("حُفظ الملف في التنزيلات"); });
                } catch (IOException | RuntimeException e) { say("تعذر حفظ الملف. تأكد من وجود مساحة على الهاتف"); }
            });
        }
        @JavascriptInterface public void pickBackup() {
            /* Many phones do not know that a .json file is JSON, and would show the backup greyed out. */
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/*", "application/octet-stream"});
            runOnUiThread(() -> open(pick, PICK_BACKUP, "لا يوجد مدير ملفات على هذا الهاتف"));
        }

        /* the first app, where it is on this phone too, and the copy of its book */
        @JavascriptInterface public String takeIncoming() { return Door.take(); }
        @JavascriptInterface public boolean oldApp() { return first() != null; }
        @JavascriptInterface public void openOldApp() {
            Intent there = first();
            if (there != null) runOnUiThread(() -> { try { startActivity(there); } catch (ActivityNotFoundException | SecurityException e) { say("تعذر فتح التطبيق القديم"); } });
        }
        private Intent first() { return FIRST.equals(getPackageName()) ? null : getPackageManager().getLaunchIntentForPackage(FIRST); }

        /* the automatic copy */
        @JavascriptInterface public String driveBackupStatus() { return files.copyStatus().toString(); }
        @JavascriptInterface public void pickDriveBackup() { runOnUiThread(() -> open(files.pickCopy(), PICK_COPY, "لا يوجد مكان متاح للحفظ على هذا الهاتف")); }
        @JavascriptInterface public void disconnectDriveBackup() { files.dropCopy(); }
        @JavascriptInterface public void driveBackup(String text) { later(net, () -> call("onNativeDriveBackupResult", files.writeCopy(text))); }

        /* the phone */
        @JavascriptInterface public String insets() { return "{\"top\":" + above + ",\"bottom\":" + below + ",\"left\":" + beside + "}"; }
        @JavascriptInterface public void bars(boolean day) { runOnUiThread(() -> look(day)); }
        @JavascriptInterface public void refreshRates() { later(net, () -> call("onNativeRates", rates())); }
        @JavascriptInterface public void notifyUser(String title, String body) { notice(title, body); }
        @JavascriptInterface public void copyText(String text) {
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("UCHIHA", text));
            if (Build.VERSION.SDK_INT < 33) say("تم النسخ"); /* newer versions of Android say it themselves */
        }
        @JavascriptInterface public void shareText(String title, String text) {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> { try { startActivity(Intent.createChooser(send, title)); } catch (ActivityNotFoundException e) { say("لا يوجد تطبيق للمشاركة"); } });
        }
        @JavascriptInterface public void haptic(String kind) {
            boolean named = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R;
            int feel = "ok".equals(kind) ? named ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY
                    : "bad".equals(kind) ? named ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS
                    : HapticFeedbackConstants.KEYBOARD_TAP;
            runOnUiThread(() -> { if (web != null) web.performHapticFeedback(feel); });
        }
        /* the camera inside the page; places come in the page's own points */
        @JavascriptInterface public void scanShow(int x, int y, int w, int h) {
            float dp = getResources().getDisplayMetrics().density;
            runOnUiThread(() -> { if (web != null) scanner.show(web.getLeft() + Math.round(x * dp), web.getTop() + Math.round(y * dp), Math.round(w * dp), Math.round(h * dp)); });
        }
        @JavascriptInterface public void scanHide() { runOnUiThread(() -> scanner.hide()); }
        @JavascriptInterface public void scanTorch(boolean on) { runOnUiThread(() -> scanner.light(on)); }
        @JavascriptInterface public void wide(boolean on) { runOnUiThread(() -> turn(on)); }
        @JavascriptInterface public void scanBarcode() {
            runOnUiThread(() -> {
                try { open(barcode.camera(), PHOTO, "لا يوجد تطبيق كاميرا على هذا الهاتف"); }
                catch (IOException | RuntimeException e) { say("تعذر فتح الكاميرا"); call("onNativeBarcodeCancelled"); }
            });
        }

        @JavascriptInterface public void requestBiometric(String callback) {
            if (!callback.matches("[A-Za-z0-9_]{1,60}")) return;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) { call(callback, false); return; }
            runOnUiThread(() -> {
                try {
                    new BiometricPrompt.Builder(MainActivity.this).setTitle("تأكيد بالبصمة")
                            .setNegativeButton("استخدام الرمز", getMainExecutor(), (dialog, which) -> call(callback, false)).build()
                            .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { call(callback, true); }
                                @Override public void onAuthenticationError(int code, CharSequence text) { call(callback, false); }
                            });
                } catch (RuntimeException e) { call(callback, false); }
            });
        }
    }
}
