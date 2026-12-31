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
Neutral graphite and ivory, and seven inks of one depth. An ink says where you are or where a thing goes, never decoration.

| Ink | Where |
| --- | --- |
| slate | the control page, settings, the selling page itself |
| blue | customers, debts, the deferred, partners, the company's codes |
| green | money in hand: the cash box, payments, a paid sale |
| amber | goods and what is missing |
| violet | the log of sales, backups |
| cyan | reports and the exchange rate |
| red | **only** the key that sells, what takes away (delete, cancel, expense), and what is wrong (over the limit, an error) |

Each ink has: `--c` letters, icons and the line of a picture; `--k1 --k2 --k3` three flat tints; `--f` a filled key and `--on` what is written on it;
`--x` for washes; `--h1 --h2` the deep field of a large card; `--fo` the ring around the field being written in, which is never red.
What is chosen is a raised neutral piece with a line of the ink at its foot: tabs, chips and the bar of the phone all say it the same way.

## Icons, one hand, three levels
One line of 1.75 px at every size (`vector-effect: non-scaling-stroke`), round joins, one ink to a picture. No gradient, no gloss, no shadow.
1. Functional, 16 to 26 px (`00-icons.js`, 24 grid, 88 of them): navigation, lists, buttons, fields. At the head of a row it stands on a quiet tile.
2. Feature, 34 to 68 px (`00-marks.js`, 48 grid, 20 of them): large cards, the quick keys of the home page, the figures of the control page.
   Three flat tints: f1 what is behind or in the shade, f2 the body, f3 what is near. "i" is printed solid. "h" is an engraver's hatching, left out when small.
3. Illustration, 100 to 190 px (`00-art.js`, 160 x 120 grid, 16 of them): empty places, on the ruled page of the ledger with its red margin line.
A picture holds no colour of its own; `tests/names.test.cjs` checks that.

## Scales
Letters: 11 12 13 14 15 16 17 20 22 28 34 44, named --s11 to --s44; nothing else is written in the styles. A large amount and the money
columns shrink from one of them when their place is too narrow.
Space: even numbers only, 2 4 6 8 10 12 14 16 18 20 24 28 32. Radius: 6 8 10 12 14 18. Motion: 120 ms for what is pressed, 200 for what changes,
up to 300 for what moves across the page; everything eases out and nothing bounces.

## Words
Plain, short, formal Arabic, one name for one thing everywhere: مقبوض / على الحساب، متوفر / قاربت النفاد / نفد، إيصال، دفعة، دين.
A message says what happened and what to do; it does not chat.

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

### الجولة الثانية: التفاصيل والأيقونات والتفاعل
فُحصت الحالات (تمرير المؤشر، التركيز، الضغط، الانتظار، الاختيار، الخطأ) والحركة إطارًا بإطار، وقيس تباين كل كلمة في كل صفحة.

| ما ظهر | ما تغيّر |
| --- | --- |
| الصنف يظهر على الفاتورة فجأة، والفاتورة تختفي بعد البيع فجأة | الورقة تخرج سطرًا من فم الطابعة (230 م.ث)، وتُقطع وتسقط بعد البيع (340 م.ث) |
| المجموع يتبدل بلا علامة | الرقم الذي تغيّر يتحرك مرة (200 م.ث) والباقي ثابت |
| القوائم القصيرة تفتح في وسط الشاشة على اللابتوب | تفتح بجانب الزر الذي ضُغط، ولا تخرج عن الحافة |
| أبيض على أحمر دون 4.5 في أربعة أزرار | أحمر أعمق، وكل كلمة في كل صفحة صارت 4.5 فأكثر (`tests/contrast.cjs`) |
| على ويندوز ظهر شريط التمرير القديم بأسهمه | شريط مرسوم من ألوان الدفتر |
| «معكرونة 500 / غ» على سطرين، و«قهوة 200 غ» تُقص إلى «00» | الرقم ووحدته كلمة واحدة، لا تُكسر ولا تُقص من نصفها |
| كلمة وحيدة في آخر سطر النص الموسّط | أسطر متساوية |
| خط شعري فوق أسنان الورقة على بعض الشاشات | رُسمت الحافة بحيث لا يظهر على أي كثافة (جُربت 1 و1.5 و2 و2.6 و3) |
| أزرار بصورة فقط بلا اسم لقارئ الشاشة | لكل زر اسم، ومشية كاملة بلوحة المفاتيح على كل صفحة ونافذة (`tests/keys.test.cjs`) |

من يطلب من جهازه إيقاف الحركة لا يرى أي حركة، وكل الوظائف تعمل كما هي.

### الجولة الثالثة: الاتساق والمقاسات والأداء
أعيد تصوير كل الصفحات على 320 و360 و375 و390 و768 و1024 و1180 و1280 و1366 و1440 و1920، ومع تكبير خط أندرويد 115%.

| ما ظهر | ما تغيّر |
| --- | --- |
| وضع اللابتوب على هاتف مقلوب: ثلاثة أقسام من أحد عشر، وسطر ونصف من الفاتورة | الهاتف يعطي دائمًا عرض لابتوب كامل، وتختفي أشرطته، والأقسام كلها ظاهرة، والكشف يتحرك كصفحة واحدة |
| لوحة الأرقام أطول من الشاشة في هذا الوضع | تقف بجانب المبلغ لا تحته |
| مجاميع الكشف على مقاس اللوح: الرقم فوق رمز عملته | سطر واحد، وأداة الفحص صارت تلتقط هذا الخطأ |
| سبعة وعشرون قياسًا للخط، ومسافات فردية (7 و9 و11 و13) | اثنا عشر قياسًا بأسماء، ومسافات زوجية فقط |
| الكشف والفواتير PDF بلا صلة بشكل التطبيق | خط الهامش الأحمر، والمجموع الأخير على خط مزدوج |
| زر «الكاميرا شغالة» لا يفعل شيئًا | «إيقاف الكاميرا»، ويوقفها |

السرعة على معالج أُبطئ أربع مرات، ومحل فيه 5000 صنف و300 بيعة يوميًا: من آخر رقم في الباركود إلى ظهور الصنف على الفاتورة 22 إلى 26 م.ث، وإتمام البيع 82 م.ث.

### الجولة الرابعة: الجدية (2026-12-31)
| ما ظهر في الصور | ما تغيّر |
| --- | --- |
| الأيقونات الملوّنة اللامعة (متجر بمظلة، أشخاص، علب، مفاتيح) تعطي شكل لعبة | حُذفت كلها. رسم خطّي واحد بسماكة واحدة، بحبر واحد لكل قسم وثلاث درجات مسطّحة |
| الأحمر مستعمل للبيع وللتنبيه وللتركيز على الحقول معًا | الأحمر لزر البيع وللحذف والتحذير فقط، وحلقة التركيز لا تكون حمراء أبدًا |
| الأصناف المختارة تتلوّن كاملة، وأيقونة صندوق مكررة أمام كل صنف | إطار بلون القسم مع العدد، ولسان صغير بلون القسم على حافة السطر |
| تدرجات ولمعان على الأزرار، وحركات ارتداد | أزرار مسطّحة، زوايا أصغر، وحركة قصيرة بلا ارتداد |
| فم الطابعة وسقوط الورقة | ورقة الفاتورة وحدها، وتُرفع بهدوء عند إتمام البيع |
| كلام عامي داخل التطبيق | عربية فصيحة مختصرة في كل الشاشات والرسائل |
