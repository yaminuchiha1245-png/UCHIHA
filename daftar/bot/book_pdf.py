"""One customer's statement on paper: every currency by itself, the oldest record first, with what was owed after each. Kept in memory only."""
from __future__ import annotations

import io
from datetime import datetime
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas

from books import TZ, dec, money, parts, when
from user_report_pdf import register_font, rtl, safe_text

INK, SOFT, LINE, HEAD, BLUE, GREEN, RED = (colors.HexColor(x) for x in ("#10202E", "#5C6B78", "#D5DDE4", "#F1F5F8", "#1C5FA8", "#1B7A4B", "#B3382C"))
W, H = A4
L, R = 36, W - 36
F = "DebtArabic"
# right edge and width of each column: date, what, added, paid, balance
COLS = ((R - 8, 82), (R - 96, 168), (R - 272, 82), (R - 358, 82), (R - 444, 76))


def render(x: dict[str, Any]) -> bytes:
    register_font()
    out = io.BytesIO()
    c = canvas.Canvas(out, pagesize=A4)
    c.setTitle("Statement")
    who, state = x["customer"], {"y": 0.0, "n": 0}

    def txt(v: Any, right: float, y: float, size: float = 9.5, color: Any = INK, width: float = 500) -> None:
        raw = safe_text(v, 170)
        c.setFont(F, size)
        c.setFillColor(color)
        while raw:
            s = raw if raw.isascii() else rtl(raw)
            if pdfmetrics.stringWidth(s, F, size) <= width:
                c.drawRightString(right, y, s)
                return
            raw = raw[:-2].rstrip("…") + "…" if len(raw) > 2 else ""

    def foot() -> None:
        c.setStrokeColor(LINE)
        c.line(L, 44, R, 44)
        txt("حتى " + when(x["at"]), R, 30, 8, SOFT)
        c.setFont(F, 8)
        c.setFillColor(SOFT)
        c.drawString(L, 30, str(state["n"]))

    def page() -> None:
        if state["n"]:
            foot()
            c.showPage()
        state["n"] += 1
        txt(x["name"], R, H - 48, 15, INK, 300)
        txt("كشف حساب", L + 150, H - 48, 13, SOFT, 150)
        if x.get("phone"):
            txt(x["phone"], R, H - 64, 8.5, SOFT, 200)
        txt(datetime.now(TZ).strftime("%d/%m/%Y"), L + 150, H - 64, 8.5, SOFT, 150)
        c.setStrokeColor(INK)
        c.line(L, H - 74, R, H - 74)
        state["y"] = H - 96

    def need(h: float) -> bool:
        if state["y"] - h < 56:
            page()
            return True
        return False

    def header() -> None:
        y = state["y"]
        c.setFillColor(HEAD)
        c.rect(L, y - 7, R - L, 20, stroke=0, fill=1)
        for (right, w), t in zip(COLS, ("التاريخ", "البيان", "عليه", "دفع", "الباقي")):
            txt(t, right, y, 8.5, SOFT, w)
        state["y"] = y - 22

    page()
    txt(who["name"], R, state["y"], 13, INK, 330)
    if who.get("phone"):
        txt(who["phone"], L + 150, state["y"], 9.5, SOFT, 150)
    state["y"] -= 24
    txt("الباقي عليه: " + (parts(x["due"], "  و  ") or "لا شيء"), R, state["y"], 12, BLUE)
    state["y"] -= 18
    for t, v in (("مجموع المشتريات: ", x["bought"]), ("مجموع الدفعات: ", x["paid"])):
        if parts(v):
            txt(t + parts(v, "  و  "), R, state["y"], 9, SOFT)
            state["y"] -= 14
    state["y"] -= 10
    lines = list(reversed(x["lines"]))
    for cur in ("SYP", "USD", "TRY"):
        mine = [e for e in lines if e["cur"] == cur]
        if not mine:
            continue
        need(90)
        txt("حساب ال" + {"SYP": "سوري", "USD": "دولار", "TRY": "تركي القديم"}[cur], R, state["y"], 11, INK)
        state["y"] -= 20
        header()
        for e in mine:
            if need(22):
                header()
            y, pay = state["y"], e["kind"] == "payment"
            bad = e.get("counts") is False
            what = "تحويل رصيد" if e.get("fx") else "دفعة" if pay else e.get("note") or "شراء"
            vals = (when(e["at"]), what + (" (غير محسوبة)" if bad else ""), "" if pay else money(cur, e["amount"]), money(cur, e["amount"]) if pay else "", money(cur, e["after"]))
            for i, ((right, w), v) in enumerate(zip(COLS, vals)):
                if v:
                    txt(v, right, y, 8.3 if i == 0 else 9, RED if bad else SOFT if i == 0 else GREEN if i == 3 else INK, w)
            c.setStrokeColor(LINE)
            c.line(L, y - 7, R, y - 7)
            state["y"] = y - 20
        state["y"] -= 14
    if int(x.get("count") or 0) > len(lines):
        need(20)
        txt(f"آخر {len(lines)} حركة من أصل {x['count']}", R, state["y"], 8.5, SOFT)
    foot()
    c.save()
    return out.getvalue()
