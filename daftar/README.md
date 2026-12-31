# دفتر الديون — الإصدار 2.1.0

تطبيق أندرويد وبرنامج ويندوز لإدارة المحلات: ديون العملاء ودفعاتهم، بيع سريع بالباركود (مقبوض أو على الحساب)، بضاعة بالكميات، صندوق يومي، تقارير، شركاء على أكثر من جهاز، كشوف PDF ونسخ احتياطية.

الواجهة واحدة للهاتف واللابتوب: صفحات ويب محلية (HTML وCSS وJavaScript بلا مكتبات) داخل WebView على أندرويد وWebView2 على ويندوز، وكل جهاز يعطيها خدماته عبر `window.Android`.

| المجلد | ما بداخله |
|---|---|
| `app/src/main/assets` | التطبيق نفسه: `js` للمنطق والشاشات، و`app.css` و`screens.css` و`desk.css` للشكل |
| `app/src/main/java` | ما يخص الهاتف: حفظ الدفتر مشفّرًا، الاتصال، الملفات، البصمة، الكاميرا |
| `windows` | برنامج اللابتوب (C# وWebView2) وملفات التثبيت |
| `server` | تعديلات قاعدة البيانات اللازمة لمزامنة البيع والبضاعة (لم تُطبّق بعد على الخادم الحقيقي) |
| `design/DESIGN.md` | لغة التصميم: الألوان والأيقونات والمقاسات والكلام، وسجل جولات المراجعة |
| `tests` | خادم وهاتف تجريبيان، وفحوص تلقائية تعمل قبل كل بناء |
| `preview` | يجمع التطبيق في صفحة واحدة ببيانات وهمية للمعاينة |
| `fonts` و`icon` | طريقة تجهيز الخط (IBM Plex Sans Arabic) والأيقونة |

اقرأ `HANDOVER.md` قبل المتابعة على المشروع.

## الفحوص

```
npm install --no-save playwright && npx playwright install chromium
node tests/names.test.cjs                      # كل أيقونة مطلوبة مرسومة، بلا لون خاص بها
node tests/screens.test.cjs                    # كل الشاشات والوظائف
node tests/shop.test.cjs                       # البيع والبضاعة والصندوق والقارئ
node tests/share.test.cjs                      # البيع والبضاعة بين الأجهزة
node tests/sync.test.cjs                       # الديون والدفعات بين الأجهزة
node tests/syp.test.cjs && node tests/faults.test.cjs
node tests/keys.test.cjs 1366x768              # لوحة المفاتيح وأسماء الأزرار
node tests/contrast.cjs 390x844                # وضوح كل كلمة
node preview/build.cjs && node tests/preview.test.cjs
SHOTS=/tmp/s node tests/look4.cjs "" 390x844   # صور كل صفحات الهاتف
SHOTS=/tmp/s node tests/look5.cjs 1366x768     # صور كل صفحات اللابتوب
```

## البناء

يبني GitHub الملفات عند كل تحديث لفرع يبدأ بـ `daftar/` (ملفا العمل في `github-workflows`، ومكانهما في المستودع `.github/workflows`):

- **Daftar APK**: يشغّل الفحوص، ويبني ملف التجربة (يُثبّت بجانب التطبيق الأصلي ببيانات منفصلة)، ويجرّبه على أندرويد 12 و15 و16. النسخة التي تحدّث التطبيق المثبّت تُبنى فقط إذا وُضع مفتاح التوقيع في أسرار المستودع: `DAFTAR_KEYSTORE_B64` و`DAFTAR_KEYSTORE_PASSWORD`.
- **Daftar Windows**: يبني البرنامج وملفي التثبيت ويجرّبهما على ويندوز.
