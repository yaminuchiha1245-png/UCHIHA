# دفتر الديون 2.1 — لغة التصميم

The app is a shop's ledger. Everything drawn on the screen comes from that one idea, so it is recognised without its logo.

## What was weak before (audit, 2026-12-30: 31 phone screens, 23 laptop screens)
1. Small icons were a stock line set (Lucide). The section pictures were flat, one colour, and the same drawing served 20 px and 33 px.
2. Every picture sat in a tinted square with a border, every block in a card with a border, cards inside cards: a template dashboard.
3. Colour contradicted itself: debts are blue on the laptop and red on the phone's home. Loud gradients and circles on every large card.
4. A coloured haze at the head of every page and a glow under the sell button: effects without a reason.
5. Two designs of digits side by side: the font draws digits lower and wider next to Arabic letters, so 30,950 ل.س and $422 did not match.
6. Spacing in 9, 10, 11, 12, 13, 14 px and radii of 10, 11, 12, 13, 14, 15, 16, 20: no scale.
7. Empty places were a small icon and a sentence, or a blank panel on the laptop.
8. 640 to 1000 px wide (a tablet): one phone column in the middle and nothing beside it.
9. The same picture repeated down every row of a list says nothing.

## Direction: «الدفتر»
- الغلاف (cover): the darkest surface. It holds the navigation: the side of the laptop view, the bar of the phone, the lock.
- الصفحة (page): one step lighter; the content lies on it.
- الألسنة (index tabs): every section has its colour, and the open one is a tab of the cover that joins the page.
- السطور (ruled lines): rows are ruled, not boxed. Words begin at the margin line.
- خطّا المجموع (double rule): a final total stands on a double line, as an accountant writes it.

## Colour
Neutral graphite and ivory, so the seven colours of the sections stay true: red sells, blue customers, amber goods, green money in hand,
violet the shop, cyan the figures, slate the settings. A colour says where you are or where a thing goes, never decoration.

## Icons, one hand, three levels
1. Functional, 16 to 24 px (00-icons.js): 24 grid, 1.75 line, round joins, a 20% fill inside the shape and one solid point.
2. Feature, 24 to 64 px (00-marks.js): 48 grid, objects without outline. Three materials: enamel (the section's colour in three depths),
   paper, metal. Light comes from above: lighter top, thin highlight on the upper edge, deep below, a short soft shadow on the ground.
   Brass is kept for the part a hand touches (clasp, key, knob, coin). Class "fine" is dropped at small sizes.
3. Illustration, 80 to 160 px (00-art.js): 160 x 120 grid, the same materials, for empty places, the first screens and the lock.

## Scales
space 4 8 12 16 20 24 32 · radius 8 12 16 20 28 · type 12 13 14 15.5 17 20 26 34 44 · motion 120 / 200 / 280 ms

## سجل المراجعة

### الجولة الأولى: التكوين والهوية
المقاسات التي صُوّرت وفُحصت: 320×568، 360×600، 360×640، 375×667، 375×812، 390×844، 412×915، 768×1024، 1024×768، 1280×600، 1366×650، 1440×900، 1920×1080.

| ما ظهر في الصور | ما تغيّر |
| --- | --- |
| عند 1024 الجداول مقصوصة والعمود الأهم (الموجود) غائب | تحت 1180 تصير الأقسام شريطًا ضيقًا بصور وأسماء، فتأخذ الصفحة 126 بكسل زيادة، والأعمدة تُختار حسب العرض |
| أسماء الأقسام في الشريط مائلة إلى اليمين، وآخرها مخفي | عرض كامل للزر، وارتفاع القسم يُحسب من ارتفاع النافذة حتى تظهر الأحد عشر كلها |
| ورقة الفاتورة الجارية بلا أصل | تخرج من فم طابعة ثابت، والفاتورة الطويلة ترجع إليه عند التمرير |
| أرقام لوحة التحكم تشبه أي لوحة | كل رقم له لسان بلون قسمه عند رأسه، مثل أصناف البيع |
| خطوط الرسم البياني بلا معنى | مقياس مدوّر بالدولار على الخطين، واليوم الحالي أوضح من غيره |
| الدفعات والنواقص والمؤجل والسجل واستلام البضاعة ولوحة الأكواد بعمود واحد على اللابتوب | صفحة عريضة لكل واحدة: جدول ومجاميع، أو أعمدة تنتقل بينها النواقص، أو رف وورقة استلام |
| مجموع الدين والمدفوع يدفع خانة البحث خارج الشاشة | نزلا إلى أسفل الكشف فوق خط مزدوج، حيث يكتبهما المحاسب |
| صفحة فارغة فيها رسمتان متكررتان | حالة فارغة واحدة تقول كيف تبدأ |
| نافذة كود العميل تفتح فارغة على اللابتوب (خطأ وظيفي) | تعثر على صفحتها سواء كانت قسمًا أو صفحة فوق أخرى |
| زر رجوع لا يفعل شيئًا على أقسام اللابتوب | لا يظهر إلا حيث يوجد ما يُرجع إليه |
