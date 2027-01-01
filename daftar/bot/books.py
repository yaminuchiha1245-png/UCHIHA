"""The shops' books inside Telegram.

The administrator opens every shop. The owner of a shop and his partners come in with an invitation the administrator makes, and see their own
shop only. Reading only: nothing here writes to a book. Who may see what is decided by the server for every single request, never here.
"""
from __future__ import annotations

import html
import logging
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

log = logging.getLogger("books")
TZ = timezone(timedelta(hours=3))
HOME = ("🏠 الرئيسية", "home")
SIGN = {"SYP": "ل.س", "USD": "$", "TRY": "₺"}
NAMES = {"SYP": "سوري", "USD": "دولار", "TRY": "تركي قديم"}
TOKEN = re.compile(r"^/start(?:@\w+)?\s+([a-f0-9]{32})$")
PER = 12
WORDS = {
    "INVITE": "هذا الرابط مستعمل أو انتهت مدته. اطلب رابطًا جديدًا من الإدارة.",
    "NOT_LINKED": "حسابك غير مربوط بمحل. اطلب رابط الدخول من الإدارة وافتحه من هنا.",
    "INACTIVE": "اشتراك هذا المحل متوقف. تواصل مع الإدارة.",
    "NO_COPY": "لا توجد نسخة لهذا المحل على السيرفر بعد.",
    "NOT_FOUND": "لم يعد موجودًا. ارجع وافتح القائمة من جديد.",
    "FORBIDDEN": "ليست لديك صلاحية لهذه الصفحة.",
}


def dec(v: Any) -> Decimal:
    try:
        d = Decimal(str(v))
        return d if d.is_finite() else Decimal(0)
    except (InvalidOperation, ValueError, TypeError):
        return Decimal(0)


def money(cur: str, v: Any) -> str:
    d = dec(v).quantize(Decimal("0.01"))
    t = f"{d:,.0f}" if d == d.to_integral_value() else f"{d:,.2f}"
    return f"${t}" if cur == "USD" else f"{t} {SIGN.get(cur, cur)}"


def parts(due: dict[str, Any], join: str = " + ") -> str:
    return join.join(money(c, due[c]) for c in ("SYP", "USD", "TRY") if dec(due.get(c)) > 0)


def when(v: Any, clock: bool = True) -> str:
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return "—"
    d = (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(TZ)
    return d.strftime("%d/%m/%Y %H:%M" if clock else "%d/%m/%Y")


def esc(v: Any) -> str:
    return html.escape(str(v if v is not None else ""), quote=False)


class Books:
    """tg: sends and edits. call(user, action, args): asks the server in that person's name. db: the bot's own small file."""

    def __init__(self, tg: Any, call: Any, db: Any, admin_id: int):
        self.tg, self.call, self.db, self.admin = tg, call, db, admin_id
        self.name = ""
        # Buttons carry at most 64 bytes, less than a shop and a customer take together: they carry a number that stands for them.
        db.db.execute("create table if not exists book_refs(k integer primary key autoincrement, v text not null unique)")
        db.db.commit()

    def ref(self, v: str) -> str:
        q = self.db.db
        q.execute("insert or ignore into book_refs(v) values(?)", (v,))
        q.commit()
        return format(q.execute("select k from book_refs where v=?", (v,)).fetchone()[0], "x")

    def val(self, k: str) -> str:
        if not re.fullmatch(r"[0-9a-f]{1,12}", k):
            return ""
        r = self.db.db.execute("select v from book_refs where k=?", (int(k, 16),)).fetchone()
        return r[0] if r else ""

    def show(self, chat: int, mid: int | None, text: str, rows: list) -> None:
        if mid:
            self.tg.edit(chat, mid, text, rows)
        else:
            self.tg.send(chat, text, rows)

    def ask(self, user: int, action: str, mid: int | None = None, /, **args: Any) -> dict[str, Any] | None:
        x = self.call(user, action, {k: v for k, v in args.items() if v not in (None, "")})
        if x.get("ok"):
            return x
        code = str(x.get("error") or "")
        back = [[("🏪 المحلات", "bk"), HOME]] if user == self.admin else ([] if code in ("INVITE", "NOT_LINKED", "INACTIVE") else [[HOME]])
        self.show(user, mid, "⚠️ " + WORDS.get(code, "تعذر فتح الحساب الآن. جرّب بعد قليل."), back)
        return None

    # ---- what comes in. True: it was ours ----
    def message(self, user: int, text: str, sender: str = "") -> bool:
        m = TOKEN.match(text)
        if m:
            if user == self.admin:
                self.tg.send(user, "هذا رابط دخول لصاحب محل. أرسله له ليفتحه من حسابه هو.", [[HOME]])
                return True
            x = self.ask(user, "redeem", token=m.group(1), name=sender[:60])
            if x:
                self.db.clear_flow(user)
                self.tg.send(user, f"✅ أهلًا بك. صار حسابك مربوطًا بمحل <b>{esc(x['name'])}</b>.")
                self.summary(user, None, "", x)
            return True
        flow = self.db.flow(user)
        if flow and flow[0] == "book_search" and text and not text.startswith("/"):
            self.db.clear_flow(user)
            self.customers(user, None, str(flow[1].get("book") or ""), 0, text[:80])
            return True
        if user != self.admin:
            self.db.clear_flow(user)
            self.summary(user, None, "")
            return True
        return False

    def press(self, user: int, mid: int, data: str) -> bool:
        if data == "home" and user != self.admin:
            self.db.clear_flow(user)
            self.summary(user, mid, "")
            return True
        p = data.split(":")
        if p[0] not in ("bk", "bs", "bc", "bu", "bp", "bf", "br", "bw", "bi", "bx", "by", "bh"):
            return False
        self.db.clear_flow(user)
        if p[0] == "bk":
            self.shops(user, mid, len(p) > 1)
            return True
        book = "" if len(p) < 2 or p[1] == "0" else self.val(p[1])
        if user == self.admin and not book:
            self.show(user, mid, "انتهت صلاحية هذا الزر. افتح القائمة من جديد.", [[("🏪 المحلات", "bk"), HOME]])
            return True
        arg = p[2] if len(p) > 2 else ""
        if p[0] == "bs":
            self.summary(user, mid, book)
        elif p[0] == "bc":
            self.customers(user, mid, book, int(arg) if arg.isdigit() else 0, self.val(p[3]) if len(p) > 3 and p[3] != "0" else "", len(p) > 4)
        elif p[0] == "bu":
            self.customer(user, mid, book, self.val(arg))
        elif p[0] == "bp":
            self.pdf(user, book, self.val(arg))
        elif p[0] == "bf":
            self.db.set_flow(user, "book_search", {"book": book})
            self.tg.send(user, "🔎 اكتب اسم العميل أو رقم هاتفه:")
        elif p[0] == "br":
            self.recent(user, mid, book, "payment" if arg == "p" else "purchase", int(p[3]) if len(p) > 3 and p[3].isdigit() else 0)
        elif p[0] == "bh":
            if self.ask(user, "hide", mid, book=book, hidden=arg == "1"):
                self.shops(user, mid, arg != "1")
        elif p[0] == "bw":
            self.people(user, mid, book)
        elif p[0] == "bi":
            self.invite(user, book, self.val(arg) if arg != "0" else "")
        elif p[0] == "bx":
            self.show(user, mid, "إلغاء دخول هذا الحساب؟ لن يرى المحل من البوت حتى ترسل له رابطًا جديدًا.", [[("نعم، ألغِ الدخول", f"by:{p[1]}:{arg}")], [("◀️ رجوع", "bw:" + p[1])]])
        elif p[0] == "by":
            if self.ask(user, "unlink", mid, id=self.val(arg)):
                self.people(user, mid, book)
        return True

    # ---- pages ----
    def shops(self, user: int, mid: int | None, aside: bool = False) -> None:
        x = self.ask(user, "books", mid)
        if not x:
            return
        mine, rest = [s for s in x["items"] if s["hidden"] == aside], [s for s in x["items"] if s["hidden"] != aside]
        rows = []
        for s in mine[:40]:
            n = f"{s['customers']} عميل" if s["kind"] in ("cloud", "copy") else "لم يُفعّل بعد" if s["kind"] == "new" else "بلا نسخة"
            rows.append([(f"{'🧪' if aside else '⏳' if s['kind'] == 'new' else '🏪'} {s['name'][:30]} · {n}", "bs:" + self.ref(s["key"]))])
        if aside:
            self.show(user, mid, "🧪 <b>التجارب</b>\n\nمحلات وأكواد وضعتها جانبًا. لم يُحذف منها شيء." if rows else "🧪 لا توجد تجارب.", rows + [[("🏪 المحلات", "bk"), HOME]])
            return
        if rest:
            rows.append([(f"🧪 التجارب ({len(rest)})", "bk:h")])
        live = [s for s in mine if s["kind"] != "new"]
        text = [f"🏪 <b>المحلات</b>: {len(live)}"] + [f"• <b>{esc(s['name'])}</b>" + (f" · صاحبه {esc(s['owner'])}" if s.get("owner") and s["owner"] != s["name"] else "") for s in live[:25]]
        self.show(user, mid, "\n".join(text) if mine else "لا توجد محلات بعد.", rows + [[("➕ محل جديد", "code"), HOME]])

    def summary(self, user: int, mid: int | None, book: str, x: dict | None = None) -> None:
        x = x or self.ask(user, "summary", mid, book=book)
        if not x:
            return
        k, c = self.ref(book) if book else "0", x.get("card") or {}
        t = [f"🏪 <b>{esc(x['name'])}</b>"]
        if c:
            t.append(f"👤 صاحبه: {esc(c['owner'])}" + (" · ⛔ كوده موقوف" if c.get("active") is False else ""))
            if c.get("partners"):
                t.append(f"🤝 شركاؤه {len(c['partners'])}: " + "، ".join(esc(p or "شريك") for p in c["partners"][:12]))
            elif not c.get("store"):
                t.append("📱 دفتره على هاتف واحد، بلا شركاء")
        if x["kind"] == "none":
            t.append("\nلا توجد نسخة من دفتره على السيرفر. يوافق صاحبه على النسخ من إعدادات التطبيق فتظهر حساباته هنا." if c.get("used") else "\nلم يُفعّل الكود على أي جهاز بعد.")
            rows = []
        else:
            if x["kind"] == "copy":
                t.append(f"🕘 من نسخة {when(x['at'])}")
            t.append("\n<b>ديون على العملاء</b>")
            t += [f"{NAMES[u]}: <b>{money(u, x['due'][u])}</b>" for u in ("SYP", "USD", "TRY") if dec(x["due"].get(u)) > 0] or ["لا توجد ديون."]
            t.append(f"{x['owing']} عليهم دين من أصل {x['customers']} عميل")
            day = {w: parts({u: x["today"].get(f"{w}:{u}", 0) for u in SIGN}) for w in ("purchase", "payment")}
            if any(day.values()):
                t.append("\n<b>اليوم</b>")
                t += [f"{n}: {day[w]}" for w, n in (("purchase", "ديون"), ("payment", "دفعات")) if day[w]]
            rows = [[("👥 العملاء", f"bc:{k}:0"), ("🔎 بحث", f"bf:{k}")], [("🧾 آخر المشتريات", f"br:{k}:b"), ("💵 آخر الدفعات", f"br:{k}:p")]]
        if user == self.admin:
            own = ([("🔑 الكود والرصيد", "user:" + c["license"])] if c.get("license") else []) + ([("🤝 الشركاء", "pstore:" + c["store"])] if c.get("store") else [])
            rows += [own] if own else []
            if x["kind"] != "none":
                rows.append([("🔗 دخول البوت لصاحب المحل وشركائه", f"bw:{k}")])
            rows += [[("↩️ أعده إلى المحلات", f"bh:{k}:0") if c.get("hidden") else ("🧪 ضعه مع التجارب", f"bh:{k}:1")], [("🏪 المحلات", "bk"), HOME]]
        else:
            rows.append([("🔄 تحديث", f"bs:{k}")])
        self.show(user, mid, "\n".join(t), rows)

    def customers(self, user: int, mid: int | None, book: str, skip: int, term: str = "", everyone: bool = False) -> None:
        x = self.ask(user, "customers", mid, book=book, offset=skip or None, search=term, all=everyone or None)
        if not x:
            return
        k, q = self.ref(book) if book else "0", self.ref(term) if term else "0"
        end = ":a" if everyone else ""
        rows = [[(f"{c['name'][:26]} · {parts(c['due']) or 'خالص'}", f"bu:{k}:{self.ref(c['id'])}")] for c in x["items"]]
        nav = ([("السابق", f"bc:{k}:{max(0, skip - PER)}:{q}{end}")] if skip else []) + ([("التالي", f"bc:{k}:{skip + PER}:{q}{end}")] if skip + PER < x["total"] else [])
        if nav:
            rows.append(nav)
        if not term:
            rows.append([("من عليهم دين فقط", f"bc:{k}:0")] if everyone else [("كل العملاء", f"bc:{k}:0:0:a")])
        rows += [[("🔎 بحث", f"bf:{k}"), ("◀️ المحل", f"bs:{k}")]]
        head = f"نتيجة «{esc(term)}»" if term else "كل العملاء" if everyone else "عليهم دين"
        self.show(user, mid, f"👥 <b>{esc(x['name'])}</b>\n{head}: {x['total']}" + ("" if x["items"] else "\n\nلا يوجد أحد هنا."), rows)

    def line(self, e: dict[str, Any], name: bool = False) -> str:
        pay = e["kind"] == "payment"
        what = "تحويل رصيد" if e.get("fx") else "دفعة" if pay else (e.get("note") or "شراء")
        bad = " · <i>غير محسوبة، بانتظار المراجعة</i>" if e.get("counts") is False else ""
        who = f"<b>{esc(e['name'])}</b> · " if name else ""
        by = f" · {esc(e['by'])}" if e.get("by") else ""
        return f"{'🟢' if pay else '🔵'} {who}{money(e['cur'], e['amount'])} · {esc(what[:50])}{bad}\n     {when(e['at'])}{by}"

    def customer(self, user: int, mid: int | None, book: str, cid: str) -> None:
        x = self.ask(user, "customer", mid, book=book, id=cid)
        if not x:
            return
        k, c, t = self.ref(book) if book else "0", x["customer"], []
        t.append(f"👤 <b>{esc(c['name'])}</b>" + (f"\n☎️ <code>{esc(c['phone'])}</code>" if c.get("phone") else ""))
        t.append("\n<b>عليه</b>: " + (parts(x["due"]) or "لا شيء"))
        if parts(x["bought"]):
            t.append("مجموع مشترياته: " + parts(x["bought"]))
        if parts(x["paid"]):
            t.append("مجموع ما دفعه: " + parts(x["paid"]))
        if x["lines"]:
            t.append(f"\n<b>آخر الحركات</b> ({len(x['lines'])} من {x['count']})")
            t += [self.line(e) for e in x["lines"]]
        self.show(user, mid, "\n".join(t), [[("📄 كشف حساب PDF", f"bp:{k}:{self.ref(cid)}")], [("◀️ العملاء", f"bc:{k}:0"), ("🏪 المحل", f"bs:{k}")]])

    def recent(self, user: int, mid: int | None, book: str, kind: str, skip: int) -> None:
        x = self.ask(user, "recent", mid, book=book, kind=kind, offset=skip or None)
        if not x:
            return
        k, w = self.ref(book) if book else "0", "p" if kind == "payment" else "b"
        nav = ([("الأحدث", f"br:{k}:{w}:{max(0, skip - PER)}")] if skip else []) + ([("الأقدم", f"br:{k}:{w}:{skip + PER}")] if len(x["items"]) == PER else [])
        body = "\n".join(self.line(e, True) for e in x["items"]) or "لا توجد حركات."
        self.show(user, mid, f"<b>{'آخر الدفعات' if kind == 'payment' else 'آخر المشتريات'}</b> · {esc(x['name'])}\n\n{body}", ([nav] if nav else []) + [[("◀️ المحل", f"bs:{k}")]])

    def people(self, user: int, mid: int | None, book: str) -> None:
        x = self.ask(user, "people", mid, book=book)
        if not x:
            return
        k, t, rows = self.ref(book), [f"🔑 <b>دخول {esc(x['name'])}</b>", "كل واحد يرى هذا المحل فقط، قراءة بدون تعديل.\n"], []
        for m in x["items"]:
            role = "صاحب المحل" if m["role"] == "owner" else "شريك"
            t.append(f"{'✅' if m['link'] else '▫️'} {esc(m['name'] or role)} · {role}" + (f" · مربوط بـ {esc(m['telegram'] or 'تلغرام')}" if m["link"] else " · لم يدخل بعد"))
            n = (m["name"] or role)[:22]
            rows.append([(f"رابط دخول: {n}", f"bi:{k}:{self.ref(m['user']) if m['user'] else 0}")] + ([(f"إلغاء: {n}", f"bx:{k}:{self.ref(m['link'])}")] if m["link"] else []))
        self.show(user, mid, "\n".join(t), rows + [[("◀️ المحل", f"bs:{k}"), HOME]])

    def invite(self, user: int, book: str, member: str) -> None:
        x = self.ask(user, "invite", book=book, user=member)
        if not x:
            return
        if not self.name:
            self.name = str((self.tg.call("getMe").get("result") or {}).get("username") or "")
        self.tg.send(user, f"🔗 رابط دخول محل <b>{esc(x['name'])}</b>\n\nhttps://t.me/{self.name}?start={x['token']}\n\nأرسله للشخص نفسه. يعمل مرة واحدة وخلال 24 ساعة، ومن يفتحه يرى حسابات المحل.", [[("◀️ رجوع", "bw:" + self.ref(book))]])

    def pdf(self, user: int, book: str, cid: str) -> None:
        x = self.ask(user, "statement", book=book, id=cid)
        if not x:
            return
        from book_pdf import render
        try:
            blob = render(x)
        except Exception:
            log.exception("a statement could not be drawn")
            self.tg.send(user, "⚠️ تعذر تجهيز الكشف.", [[HOME]])
            return
        self.tg.send_document(user, blob, "statement-" + datetime.now(TZ).strftime("%Y-%m-%d") + ".pdf", "كشف حساب " + str(x["customer"]["name"]), "application/pdf")
