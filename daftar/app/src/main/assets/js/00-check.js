/* The pages need a web engine from 2021 or later (Chrome 88). On an older one nothing would appear at all, so say what to do.
   This file is written for any engine: no modern syntax here. */
(function () {
  var m = /Chrome\/(\d+)/.exec(navigator.userAgent), v = m ? Number(m[1]) : 999;
  if (v >= 88) return;
  document.documentElement.className = '';
  document.body.innerHTML = '<div style="position:fixed;top:0;right:0;bottom:0;left:0;background:#071019;color:#F4F8FC;font:16px/1.9 sans-serif;text-align:center;padding:30% 28px 0;direction:rtl">' +
    '<h1 style="font-size:21px">الهاتف يحتاج تحديثًا صغيرًا</h1><p style="color:#A9BECF;margin-top:12px">دفترك محفوظ كما هو. حدّث برنامج عرض الصفحات في أندرويد من متجر Play، ثم افتح التطبيق من جديد.</p>' +
    '<p style="margin-top:26px"><a style="display:inline-block;background:#1F74C2;color:#fff;text-decoration:none;border-radius:14px;padding:12px 26px" href="https://play.google.com/store/apps/details?id=com.google.android.webview">فتح صفحة التحديث</a></p></div>';
  window.TOO_OLD = true;
})();
