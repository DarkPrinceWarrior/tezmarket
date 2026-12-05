#!/usr/bin/env python3
"""Build a visual, client-friendly Russian PDF User Manual for MS GO.

Reads dynamic screenshot manifests produced by capture agents:
  - /tmp/ms_go_client_manual/part_a/manifest.json
  - /tmp/ms_go_client_manual/part_b/manifest.json

Annotates each screenshot with collision-free numbered Vermilion badges and
crisp arrows via Pillow (saved under /tmp/ms_go_client_manual/annotated/),
lays out the A4 PDF manual via ReportLab, copies it to docs/ and the artifact
folder, and renders each page to /tmp/ms_go_client_manual/pdf_pages/page_XX.png
when pypdfium2 is installed.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from html import escape as xml_escape
import json
import math
from pathlib import Path
import re
import shutil
import sys
from typing import Any

from PIL import Image as PILImage, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path("/home/ruslan_safaev/ashna_express_pos")
DEFAULT_WORK_DIR = Path("/tmp/ms_go_client_manual")
LOGO_PATH = ROOT / "public" / "icons" / "ms-go-logo.png"
DEFAULT_OUT_DOCS = ROOT / "docs" / "MS_GO_User_Manual_RU.pdf"
DEFAULT_OUT_ARTIFACT = Path(
    "/home/ruslan_safaev/.gemini/antigravity/brain/311b1a05-348f-4801-84c0-741a0b60e86c/MS_GO_User_Manual_RU.pdf"
)

FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
DEJAVU_REGULAR = FONT_DIR / "DejaVuSans.ttf"
DEJAVU_BOLD = FONT_DIR / "DejaVuSans-Bold.ttf"

# MS GO Warm Light Architectural Palette
HEX_INK = "#0E0F12"
HEX_INK_SEC = "#4B505A"
HEX_MUTED = "#686D76"
HEX_CANVAS = "#F7F6F4"
HEX_SUBTLE = "#F0EFEA"
HEX_BORDER = "#DCDAD4"
HEX_HAIRLINE = "#E8E6E0"
HEX_VERMILION = "#B23E25"
HEX_EMERALD = "#1F7A54"

INK = colors.HexColor(HEX_INK)
INK_SEC = colors.HexColor(HEX_INK_SEC)
MUTED = colors.HexColor(HEX_MUTED)
CANVAS = colors.HexColor(HEX_CANVAS)
SUBTLE = colors.HexColor(HEX_SUBTLE)
BORDER = colors.HexColor(HEX_BORDER)
HAIRLINE = colors.HexColor(HEX_HAIRLINE)
VERMILION = colors.HexColor(HEX_VERMILION)
EMERALD = colors.HexColor(HEX_EMERALD)
WHITE = colors.white

RGB_CANVAS = (247, 246, 244, 255)
RGB_BORDER = (220, 218, 212, 255)
RGB_VERMILION = (178, 62, 37, 255)
RGB_VERMILION_TINT = (178, 62, 37, 21)  # ~8% subtle tint so controls remain 100% readable
RGB_WHITE = (255, 255, 255, 255)
RGB_HALO = (255, 255, 255, 238)
RGB_SHADOW = (14, 15, 18, 22)

PAGE_W, PAGE_H = A4
MARGIN_X = 13 * mm
TOP_MARGIN = 14.5 * mm
BOTTOM_MARGIN = 13.0 * mm
CONTENT_W = PAGE_W - 2 * MARGIN_X  # 184 mm

UNICODE_DASHES_RE = re.compile(r"[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]")

CANONICAL_SECTIONS: list[dict[str, Any]] = [
    {
        "num": "01",
        "title": "Вход, язык и регистрация точки",
        "subtitle": "Быстрый вход в аккаунт, переключение языка и создание новой торговой точки.",
        "keywords": ("login", "signin", "auth", "lang", "language", "profile", "register", "вход", "язык", "регистрац", "профил"),
        "prefixes": (1, 2),
    },
    {
        "num": "02",
        "title": "Касса: быстрые продажи и клавиатура",
        "subtitle": "Добавление товаров одним нажатием на фото и быстрый ввод штрихкода вручную.",
        "keywords": ("pos_main", "pos_cards", "pos_photo", "pos_fast", "keyboard", "keypad", "быстрые продажи", "клавиатур"),
        "prefixes": (3, 4),
    },
    {
        "num": "03",
        "title": "Карточка товара и оплата чека",
        "subtitle": "Просмотр цены и остатка товара, выбор способа оплаты и расчёт сдачи.",
        "keywords": ("product_detail", "pos_detail", "pos_checkout", "checkout_modal", "карточка товара", "оплата чека"),
        "prefixes": (5, 6),
    },
    {
        "num": "04",
        "title": "Готовый чек, комиссия и Касса на ПК",
        "subtitle": "Печать и отправка чека клиенту, строка комиссии и широкая Касса на компьютере.",
        "keywords": ("thermal", "receipt_modal", "mobile_receipt", "desktop_pos", "pos_desktop", "термочек", "готовый чек", "касса на пк", "касса на компьютере"),
        "prefixes": (7, 8),
    },
    {
        "num": "05",
        "title": "Сборка онлайн-заказов и Долги (Насия)",
        "subtitle": "Подготовка заказов для курьера и удобная тетрадь долгов покупателей.",
        "keywords": ("express_pick", "_pick", "nasiya", "debt", "сборка онлайн", "сборка заказ", "насия", "долги"),
        "prefixes": (9, 10),
    },
    {
        "num": "06",
        "title": "Аптека: сроки годности и Автозаказ (PDF/Excel)",
        "subtitle": "Контроль партий по срокам, подбор замен и список закупки в один клик.",
        "keywords": ("pharmacy", "fefo", "afda", "substitut", "reorder", "сроки годности", "автозаказ"),
        "prefixes": (11, 12),
    },
    {
        "num": "07",
        "title": "Склад: накладные, остатки и товары",
        "subtitle": "История поступлений, редактирование цен и контроль минимальных остатков.",
        "keywords": ("warehouse_invoices", "warehouse_stock", "warehouse_products", "stock_tab", "transfers", "остатки", "склад: накладные"),
        "prefixes": (13, 14),
    },
    {
        "num": "08",
        "title": "Новая накладная и Фотоотчёт покупки на месте",
        "subtitle": "Оформление прихода товара и быстрая фиксация закупки по фото бумажного чека.",
        "keywords": ("new_invoice", "photo_invoice", "photo_report", "новая накладн", "фотоотч"),
        "prefixes": (15, 16),
    },
    {
        "num": "09",
        "title": "Аналитика: обзор и правила комиссии",
        "subtitle": "Главные показатели выручки за день и прозрачная таблица стоимости чеков.",
        "keywords": ("analytics_overview", "commission_rules", "обзор аналитик", "правила комисс"),
        "prefixes": (17, 18),
    },
    {
        "num": "10",
        "title": "Аналитика: все чеки, фильтры дат и оплата",
        "subtitle": "Поиск любого чека за период и быстрый отбор неоплаченных долгов.",
        "keywords": ("analytics_receipts", "receipts_all", "receipts_filter", "receipts_unpaid", "все чеки", "фильтры дат"),
        "prefixes": (19, 20),
    },
    {
        "num": "11",
        "title": "Кошелёк: выручка, закупки, ЗП и итоговый баланс",
        "subtitle": "Сколько денег пришло, сколько ушло на товар и расходы и чистая прибыль точки.",
        "keywords": ("wallet_pnl", "wallet_balance", "wallet_overview", "итоговый баланс", "выручка и закупк"),
        "prefixes": (21, 22),
    },
    {
        "num": "12",
        "title": "Кошелёк: сотрудники и журнал расходов",
        "subtitle": "Список персонала с окладами, выдача зарплаты и запись всех трат точки.",
        "keywords": ("wallet_staff", "wallet_expenses", "wallet_desktop", "сотрудники", "журнал расходов", "кошелёк на пк"),
        "prefixes": (23, 24),
    },
    {
        "num": "13",
        "title": "Витрина для покупателей и экран Курьера",
        "subtitle": "Заказ доставки по району города и пошаговая работа курьера до ворот клиента.",
        "keywords": ("storefront", "courier", "витрин", "курьер"),
        "prefixes": (25, 26),
    },
]


@dataclass
class Callout:
    num: int
    x: float
    y: float
    w: float
    h: float
    label: str
    description: str
    side_hint: str = ""
    has_box: bool = True


@dataclass
class ShotSpec:
    shot_id: str
    order_index: int
    image_path: Path
    img_w: int
    img_h: int
    coord_scale: float
    visual_scale: float
    is_desktop: bool
    title: str
    subtitle: str
    section_hint: str
    callouts: list[Callout] = field(default_factory=list)
    annotated_path: Path | None = None


def sanitize_text(text: Any) -> str:
    """Make text font-safe for DejaVuSans and compliant with manual typography."""
    if text is None:
        return ""
    s = str(text)
    s = s.replace("؋", "AFN")
    s = re.sub(r"\bAFN\s+AFN\b", "AFN", s)
    s = UNICODE_DASHES_RE.sub("-", s)
    s = s.replace("\u00a0", " ").replace("\u202f", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def register_fonts() -> None:
    if not DEJAVU_REGULAR.exists() or not DEJAVU_BOLD.exists():
        raise FileNotFoundError(f"Missing DejaVu fonts in {FONT_DIR}")
    registered = set(pdfmetrics.getRegisteredFontNames())
    if "DejaVu" not in registered:
        pdfmetrics.registerFont(TTFont("DejaVu", str(DEJAVU_REGULAR)))
    if "DejaVu-Bold" not in registered:
        pdfmetrics.registerFont(TTFont("DejaVu-Bold", str(DEJAVU_BOLD)))


def make_styles() -> dict[str, ParagraphStyle]:
    return {
        "cover_kicker": ParagraphStyle(
            "CoverKicker", fontName="DejaVu-Bold", fontSize=9.0, leading=12.0, textColor=VERMILION, alignment=TA_CENTER
        ),
        "cover_title": ParagraphStyle(
            "CoverTitle", fontName="DejaVu-Bold", fontSize=19.5, leading=24.0, textColor=INK, alignment=TA_CENTER
        ),
        "cover_sub": ParagraphStyle(
            "CoverSub", fontName="DejaVu", fontSize=10.5, leading=14.5, textColor=INK_SEC, alignment=TA_CENTER
        ),
        "cover_h2": ParagraphStyle(
            "CoverH2", fontName="DejaVu-Bold", fontSize=10.5, leading=13.5, textColor=VERMILION, spaceAfter=5.0
        ),
        "cover_note": ParagraphStyle(
            "CoverNote", fontName="DejaVu", fontSize=8.3, leading=11.5, textColor=INK_SEC, alignment=TA_LEFT
        ),
        "sec_tag": ParagraphStyle(
            "SecTag", fontName="DejaVu-Bold", fontSize=8.0, leading=10.0, textColor=WHITE, alignment=TA_CENTER
        ),
        "sec_title": ParagraphStyle(
            "SecTitle", fontName="DejaVu-Bold", fontSize=12.0, leading=15.0, textColor=INK, alignment=TA_LEFT
        ),
        "sec_device": ParagraphStyle(
            "SecDevice", fontName="DejaVu", fontSize=7.8, leading=10.0, textColor=MUTED, alignment=TA_LEFT
        ),
        "sec_sub": ParagraphStyle(
            "SecSub", fontName="DejaVu", fontSize=8.4, leading=11.4, textColor=INK_SEC, alignment=TA_LEFT
        ),
        "shot_cap": ParagraphStyle(
            "ShotCap", fontName="DejaVu-Bold", fontSize=8.8, leading=11.4, textColor=INK, alignment=TA_CENTER
        ),
        "shot_sub": ParagraphStyle(
            "ShotSub", fontName="DejaVu", fontSize=7.7, leading=10.2, textColor=MUTED, alignment=TA_CENTER
        ),
        "tip_title": ParagraphStyle(
            "TipTitle", fontName="DejaVu-Bold", fontSize=8.6, leading=11.2, textColor=VERMILION, alignment=TA_LEFT
        ),
        "tip_body": ParagraphStyle(
            "TipBody", fontName="DejaVu", fontSize=8.2, leading=11.4, textColor=INK_SEC, alignment=TA_LEFT
        ),
        "badge_num": ParagraphStyle(
            "BadgeNum", fontName="DejaVu-Bold", fontSize=7.4, leading=9.0, textColor=WHITE, alignment=TA_CENTER
        ),
        "legend_text": ParagraphStyle(
            "LegendText", fontName="DejaVu", fontSize=7.9, leading=10.3, textColor=INK, alignment=TA_LEFT
        ),
        "legend_compact": ParagraphStyle(
            "LegendCompact", fontName="DejaVu", fontSize=7.3, leading=9.4, textColor=INK, alignment=TA_LEFT
        ),
        "tbl_head": ParagraphStyle(
            "TblHead", fontName="DejaVu-Bold", fontSize=8.0, leading=10.5, textColor=WHITE, alignment=TA_LEFT
        ),
        "tbl_head_c": ParagraphStyle(
            "TblHeadC", fontName="DejaVu-Bold", fontSize=8.0, leading=10.5, textColor=WHITE, alignment=TA_CENTER
        ),
        "tbl_cell": ParagraphStyle(
            "TblCell", fontName="DejaVu", fontSize=7.9, leading=10.5, textColor=INK, alignment=TA_LEFT
        ),
        "tbl_cell_b": ParagraphStyle(
            "TblCellB", fontName="DejaVu-Bold", fontSize=7.9, leading=10.5, textColor=INK, alignment=TA_LEFT
        ),
        "tbl_cell_bc": ParagraphStyle(
            "TblCellBC", fontName="DejaVu-Bold", fontSize=7.9, leading=10.5, textColor=INK, alignment=TA_CENTER
        ),
        "tbl_cell_c": ParagraphStyle(
            "TblCellC", fontName="DejaVu-Bold", fontSize=7.9, leading=10.5, textColor=VERMILION, alignment=TA_CENTER
        ),
    }


def p(text: str, style: ParagraphStyle) -> Paragraph:
    """Render plain text safely into a ReportLab Paragraph."""
    return Paragraph(xml_escape(sanitize_text(text), quote=False), style)


def p_markup(markup: str, style: ParagraphStyle) -> Paragraph:
    """Render trusted internal XML markup (after escaping user substrings)."""
    safe = sanitize_text(markup)
    safe = re.sub(r"&(?!amp;|lt;|gt;|quot;|apos;|#)", "&amp;", safe)
    return Paragraph(safe, style)


def humanize_shot_id(shot_id: str) -> str:
    cleaned = re.sub(r"^\d+[a-z]?_", "", shot_id)
    cleaned = cleaned.replace("_", " ").strip()
    return cleaned.capitalize() if cleaned else "Экран MS GO"


def _resolve_image_path(entry: dict[str, Any], shot_id: str, manifest_dir: Path, work_dir: Path) -> Path | None:
    candidates: list[Path] = []
    for key in ("image_path", "path", "file", "filename", "image", "screenshot", "src"):
        val = entry.get(key)
        if not val:
            continue
        raw = Path(str(val))
        if raw.is_absolute():
            candidates.append(raw)
        else:
            candidates.append(manifest_dir / raw)
            candidates.append(manifest_dir / "shots" / raw)
            candidates.append(manifest_dir / raw.name)
            candidates.append(work_dir / raw)
            candidates.append(work_dir / "shots" / raw.name)
    candidates.append(manifest_dir / f"{shot_id}.png")
    candidates.append(manifest_dir / "shots" / f"{shot_id}.png")
    candidates.append(work_dir / "shots" / f"{shot_id}.png")
    for cand in candidates:
        if cand.is_file():
            return cand
    return None


def _parse_callout(raw: Any, fallback_num: int) -> Callout | None:
    if not isinstance(raw, dict):
        return None
    num_val = raw.get("num") or raw.get("number") or raw.get("index") or raw.get("n") or fallback_num
    try:
        num = int(num_val)
    except (TypeError, ValueError):
        num = fallback_num

    box_src = raw.get("box") or raw.get("bbox") or raw.get("rect")
    x = y = w = h = 0.0
    has_box = False

    if isinstance(box_src, (list, tuple)) and len(box_src) >= 4:
        x, y, w, h = (float(box_src[0]), float(box_src[1]), float(box_src[2]), float(box_src[3]))
        has_box = w > 0 and h > 0
    elif isinstance(box_src, dict):
        x = float(box_src.get("x", box_src.get("left", 0)))
        y = float(box_src.get("y", box_src.get("top", 0)))
        w = float(box_src.get("w", box_src.get("width", 0)))
        h = float(box_src.get("h", box_src.get("height", 0)))
        has_box = w > 0 and h > 0
    elif all(k in raw for k in ("x", "y")) and ("w" in raw or "width" in raw) and ("h" in raw or "height" in raw):
        x = float(raw.get("x", 0))
        y = float(raw.get("y", 0))
        w = float(raw.get("w", raw.get("width", 0)))
        h = float(raw.get("h", raw.get("height", 0)))
        has_box = w > 0 and h > 0

    label = sanitize_text(
        raw.get("label_ru") or raw.get("label") or raw.get("title_ru") or raw.get("title") or raw.get("name") or ""
    )
    desc = sanitize_text(
        raw.get("description_ru")
        or raw.get("desc_ru")
        or raw.get("description")
        or raw.get("desc")
        or raw.get("text_ru")
        or raw.get("text")
        or raw.get("action")
        or raw.get("help")
        or ""
    )
    if not label and not desc:
        return None
    if not label and desc:
        for sep in (" - ", ": "):
            if sep in desc:
                head, tail = desc.split(sep, 1)
                if 2 <= len(head) <= 44 and tail:
                    label, desc = head.strip(), tail.strip()
                    break

    side_hint = sanitize_text(raw.get("side") or raw.get("anchor") or raw.get("placement") or "").lower()
    return Callout(
        num=num,
        x=x,
        y=y,
        w=w,
        h=h,
        label=label,
        description=desc,
        side_hint=side_hint,
        has_box=has_box,
    )


def _extract_entries(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        return [e for e in data if isinstance(e, dict)]
    if isinstance(data, dict):
        for key in ("shots", "screens", "items", "entries", "captures"):
            sub = data.get(key)
            if isinstance(sub, list):
                return [e for e in sub if isinstance(e, dict)]
            if isinstance(sub, dict):
                out = []
                for k, v in sub.items():
                    if isinstance(v, dict):
                        item = dict(v)
                        item.setdefault("id", str(k))
                        out.append(item)
                return out
        # Dict keyed directly by shot_id
        out = []
        for k, v in data.items():
            if isinstance(v, dict):
                item = dict(v)
                item.setdefault("id", str(k))
                out.append(item)
        return out
    return []


def _infer_scales(
    entry: dict[str, Any], img_w: int, img_h: int, callouts: list[Callout]
) -> tuple[float, float, bool]:
    device_str = str(entry.get("device") or entry.get("viewport") or entry.get("kind") or "").lower()
    shot_id_str = str(entry.get("id") or entry.get("shot_id") or entry.get("file") or "").lower()

    if "is_desktop" in entry:
        is_desktop = bool(entry["is_desktop"])
    elif "is_mobile" in entry:
        is_desktop = not bool(entry["is_mobile"])
    elif any(tok in device_str for tok in ("desktop", "pc", "web")):
        is_desktop = True
    elif any(tok in device_str for tok in ("mobile", "phone")):
        is_desktop = False
    elif "desktop" in shot_id_str:
        is_desktop = True
    else:
        is_desktop = img_w > img_h

    raw_w = entry.get("width") or entry.get("viewport_width") or entry.get("vw") or entry.get("w")
    raw_dpr = entry.get("dpr") or entry.get("device_scale_factor") or entry.get("scale")

    coord_scale = 1.0
    if raw_w and raw_dpr:
        vw = float(raw_w)
        dpr = float(raw_dpr)
        if abs(img_w - vw * dpr) <= 6:
            coord_scale = dpr
        elif abs(img_w - vw) <= 6:
            coord_scale = 1.0
        elif vw > 0:
            coord_scale = img_w / vw
    elif raw_dpr:
        coord_scale = float(raw_dpr)
    elif raw_w and float(raw_w) > 0:
        coord_scale = img_w / float(raw_w)
    else:
        if not is_desktop and img_w >= 650:
            coord_scale = 2.0
        else:
            coord_scale = 1.0

    # Guard against pixel coordinates paired with dpr=2
    boxed = [c for c in callouts if c.has_box]
    if coord_scale > 1.05 and boxed:
        out_of_bounds = any(
            (c.x * coord_scale >= img_w - 1) or (c.y * coord_scale >= img_h - 1)
            for c in boxed
        )
        fits_unscaled = all((c.x + c.w <= img_w + 4) and (c.y + c.h <= img_h + 4) for c in boxed)
        if out_of_bounds and fits_unscaled:
            coord_scale = 1.0

    visual_scale = (
        float(raw_dpr)
        if raw_dpr and abs(float(raw_dpr) - (2.0 if not is_desktop and img_w >= 650 else 1.0)) <= 1.0
        else (2.0 if not is_desktop and img_w >= 650 else 1.0)
    )
    if is_desktop:
        visual_scale = max(1.0, img_w / 1440.0)
    else:
        visual_scale = max(1.0, img_w / 390.0)

    return coord_scale, visual_scale, is_desktop


RUSSIAN_SHOT_TITLES: dict[int, str] = {
    1: "Профиль, язык и смена аккаунта",
    2: "Регистрация нового предприятия",
    3: "Касса - фотокарточки товаров",
    4: "Касса - ручной ввод штрихкода",
    5: "Карточка товара (описание и остаток)",
    6: "Экран оплаты чека",
    7: "Готовый термочек с комиссией",
    8: "Касса на компьютере",
    9: "Сборка онлайн-заказов",
    10: "Долги покупателей (Насия)",
    11: "Аптека - партии и сроки годности",
    12: "Список «К заказу» (PDF и Excel)",
    13: "Склад - накладные и сводка",
    14: "Новая накладная - Фотоотчёт",
    15: "Склад - остатки и новый товар",
    16: "Аналитика - обзор и тарифы комиссии",
    17: "Аналитика на компьютере",
    18: "Чеки - фильтры периода и оплаты",
    19: "Карточки чеков с комиссией",
    20: "Отбор неоплаченных чеков (Насия)",
    21: "Кошелёк - выручка, закупки и итог",
    22: "Кошелёк - сотрудники и оклады",
    23: "Кошелёк - журнал расходов и выплат",
    24: "Кошелёк на компьютере",
    25: "Витрина MS GO для покупателей",
    26: "Экран Курьера (своя точка)",
}


def _leading_num(shot_id: str) -> int | None:
    m = re.match(r"^(\d+)", shot_id.strip())
    return int(m.group(1)) if m else None


def load_manifests(manifest_paths: list[Path], work_dir: Path) -> list[ShotSpec]:
    shots: list[ShotSpec] = []
    seen_ids: set[str] = set()
    seq = 0

    for mpath in manifest_paths:
        if not mpath.is_file():
            print(f"[warn] Manifest not found, skipping: {mpath}", file=sys.stderr)
            continue
        try:
            data = json.loads(mpath.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[warn] Failed to parse {mpath}: {exc}", file=sys.stderr)
            continue

        for entry in _extract_entries(data):
            seq += 1
            raw_file = entry.get("file") or entry.get("filename") or entry.get("image") or entry.get("path") or ""
            shot_id = str(
                entry.get("id")
                or entry.get("shot_id")
                or entry.get("name")
                or entry.get("key")
                or (Path(str(raw_file)).stem if raw_file else f"shot_{seq:02d}")
            ).strip()
            if shot_id in seen_ids:
                shot_id = f"{shot_id}_{seq}"
            seen_ids.add(shot_id)

            img_path = _resolve_image_path(entry, shot_id, mpath.parent, work_dir)
            if img_path is None:
                print(f"[warn] Missing screenshot for '{shot_id}' in {mpath}", file=sys.stderr)
                continue

            try:
                with PILImage.open(img_path) as im:
                    img_w, img_h = im.size
            except Exception as exc:
                print(f"[warn] Unreadable image '{img_path}': {exc}", file=sys.stderr)
                continue

            raw_callouts = (
                entry.get("callouts")
                or entry.get("markers")
                or entry.get("annotations")
                or entry.get("badges")
                or entry.get("items")
                or entry.get("steps")
                or []
            )
            callouts: list[Callout] = []
            if isinstance(raw_callouts, list):
                for idx, rc in enumerate(raw_callouts, start=1):
                    parsed = _parse_callout(rc, idx)
                    if parsed is not None:
                        callouts.append(parsed)
            callouts.sort(key=lambda c: c.num)

            coord_scale, visual_scale, is_desktop = _infer_scales(entry, img_w, img_h, callouts)

            lead = _leading_num(shot_id)
            title = sanitize_text(
                entry.get("title_ru")
                or (RUSSIAN_SHOT_TITLES.get(lead) if lead is not None else None)
                or entry.get("title")
                or entry.get("caption_ru")
                or entry.get("caption")
                or entry.get("label")
                or humanize_shot_id(shot_id)
            )
            subtitle = sanitize_text(
                entry.get("summary_ru") or entry.get("summary") or entry.get("subtitle") or entry.get("description") or ""
            )
            section_hint = sanitize_text(
                entry.get("section")
                or entry.get("section_num")
                or entry.get("section_title")
                or entry.get("group")
                or ""
            )
            order_idx = lead * 100 + seq if lead is not None else 10000 + seq

            shots.append(
                ShotSpec(
                    shot_id=shot_id,
                    order_index=order_idx,
                    image_path=img_path,
                    img_w=img_w,
                    img_h=img_h,
                    coord_scale=coord_scale,
                    visual_scale=visual_scale,
                    is_desktop=is_desktop,
                    title=title,
                    subtitle=subtitle,
                    section_hint=section_hint,
                    callouts=callouts,
                )
            )

    shots.sort(key=lambda s: s.order_index)
    return shots


def _rect_intersects_circle(rx: float, ry: float, rw: float, rh: float, cx: float, cy: float, r: float) -> bool:
    nearest_x = min(max(cx, rx), rx + rw)
    nearest_y = min(max(cy, ry), ry + rh)
    return math.hypot(cx - nearest_x, cy - nearest_y) < r


def _dist_point_to_segment(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    dx, dy = x2 - x1, y2 - y1
    seg_len_sq = dx * dx + dy * dy
    if seg_len_sq < 1e-6:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / seg_len_sq))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def _segment_intersects_rect(
    x1: float, y1: float, x2: float, y2: float, rx: float, ry: float, rw: float, rh: float
) -> bool:
    # Fast sampling along segment (20 steps is plenty and immune to edge-case degeneracies)
    for step in range(1, 20):
        t = step / 20.0
        px = x1 + (x2 - x1) * t
        py = y1 + (y2 - y1) * t
        if rx <= px <= rx + rw and ry <= py <= ry + rh:
            return True
    return False


def _nearest_box_edge_point(cx: float, cy: float, bx: float, by: float, bw: float, bh: float) -> tuple[float, float]:
    ax = min(max(cx, bx), bx + bw)
    ay = min(max(cy, by), by + bh)
    # If badge center happened to be strictly inside the box, project to nearest edge
    if bx < cx < bx + bw and by < cy < by + bh:
        dists = [
            (abs(cx - bx), bx, cy),
            (abs((bx + bw) - cx), bx + bw, cy),
            (abs(cy - by), cx, by),
            (abs((by + bh) - cy), cx, by + bh),
        ]
        _, ax, ay = min(dists, key=lambda item: item[0])
    return ax, ay


def _place_badges(
    shot: ShotSpec,
    boxes: list[tuple[Callout, tuple[float, float, float, float]]],
    pad_x: int,
    pad_y: int,
    canvas_w: int,
    canvas_h: int,
    badge_r: float,
    ring_w: float,
) -> list[tuple[Callout, tuple[float, float, float, float], tuple[float, float], tuple[float, float]]]:
    s = shot.visual_scale
    outer_r = badge_r + ring_w
    min_dist = 2.0 * outer_r + 4.5 * s
    all_rects = [rect for _, rect in boxes]
    placed: list[tuple[float, float]] = []
    results: list[tuple[Callout, tuple[float, float, float, float], tuple[float, float], tuple[float, float]]] = []

    screen_x0, screen_y0 = float(pad_x), float(pad_y)
    screen_x1, screen_y1 = float(pad_x + shot.img_w), float(pad_y + shot.img_h)
    screen_mid_x = (screen_x0 + screen_x1) / 2.0

    for idx, (callout, rect) in enumerate(boxes):
        bx, by, bw, bh = rect
        tx = bx + bw / 2.0
        ty = by + bh / 2.0
        candidates: list[tuple[float, float]] = []

        if not shot.is_desktop:
            left_gx = pad_x / 2.0
            right_gx = pad_x + shot.img_w + pad_x / 2.0
            top_gy = pad_y / 2.0
            bot_gy = pad_y + shot.img_h + pad_y / 2.0

            if callout.side_hint == "left":
                primary_gx, secondary_gx = left_gx, right_gx
            elif callout.side_hint == "right":
                primary_gx, secondary_gx = right_gx, left_gx
            elif tx <= screen_mid_x:
                primary_gx, secondary_gx = left_gx, right_gx
            else:
                primary_gx, secondary_gx = right_gx, left_gx

            y_offsets = [0.0, -28 * s, 28 * s, -56 * s, 56 * s, -84 * s, 84 * s, -112 * s, 112 * s, -140 * s, 140 * s]
            for dy in y_offsets:
                cy = min(max(ty + dy, outer_r + 2), canvas_h - outer_r - 2)
                candidates.append((primary_gx, cy))

            # Top / bottom gutter candidates for bars hugging top or bottom edge
            if by - screen_y0 < 95 * s or callout.side_hint == "top":
                for dx in (0.0, -34 * s, 34 * s, -68 * s, 68 * s):
                    cx = min(max(tx + dx, outer_r + 2), canvas_w - outer_r - 2)
                    candidates.append((cx, top_gy))
            if screen_y1 - (by + bh) < 95 * s or callout.side_hint == "bottom":
                for dx in (0.0, -34 * s, 34 * s, -68 * s, 68 * s):
                    cx = min(max(tx + dx, outer_r + 2), canvas_w - outer_r - 2)
                    candidates.append((cx, bot_gy))

            for dy in (0.0, -28 * s, 28 * s, -56 * s, 56 * s, -84 * s, 84 * s):
                cy = min(max(ty + dy, outer_r + 2), canvas_h - outer_r - 2)
                candidates.append((secondary_gx, cy))

            # Local fallback positions around the box if both gutters are saturated
            gap = outer_r + 10 * s
            for cx, cy in (
                (bx - gap, ty),
                (bx + bw + gap, ty),
                (tx, by - gap),
                (tx, by + bh + gap),
            ):
                candidates.append(
                    (
                        min(max(cx, outer_r + 2), canvas_w - outer_r - 2),
                        min(max(cy, outer_r + 2), canvas_h - outer_r - 2),
                    )
                )
        else:
            # Desktop: place cleanly near target edges + outer margin when close to frame edge
            for mult in (1.0, 1.8, 2.7):
                gap = outer_r + 12.0 * mult
                diag = gap * 0.85
                ring_pts = [
                    (tx, by - gap),
                    (bx + bw + gap, ty),
                    (tx, by + bh + gap),
                    (bx - gap, ty),
                    (bx + bw + diag, by - diag),
                    (bx - diag, by - diag),
                    (bx + bw + diag, by + bh + diag),
                    (bx - diag, by + bh + diag),
                ]
                if callout.side_hint == "left":
                    ring_pts.insert(0, (bx - gap, ty))
                elif callout.side_hint == "right":
                    ring_pts.insert(0, (bx + bw + gap, ty))
                elif callout.side_hint == "top":
                    ring_pts.insert(0, (tx, by - gap))
                elif callout.side_hint == "bottom":
                    ring_pts.insert(0, (tx, by + bh + gap))

                for cx, cy in ring_pts:
                    candidates.append(
                        (
                            min(max(cx, outer_r + 3), canvas_w - outer_r - 3),
                            min(max(cy, outer_r + 3), canvas_h - outer_r - 3),
                        )
                    )

            # Outer desktop margins if near edge
            if bx - screen_x0 < 120:
                candidates.append((pad_x / 2.0, min(max(ty, outer_r + 3), canvas_h - outer_r - 3)))
            if screen_x1 - (bx + bw) < 120:
                candidates.append((pad_x + shot.img_w + pad_x / 2.0, min(max(ty, outer_r + 3), canvas_h - outer_r - 3)))
            if by - screen_y0 < 80:
                candidates.append((min(max(tx, outer_r + 3), canvas_w - outer_r - 3), pad_y / 2.0))
            if screen_y1 - (by + bh) < 80:
                candidates.append((min(max(tx, outer_r + 3), canvas_w - outer_r - 3), pad_y + shot.img_h + pad_y / 2.0))

        best_score = float("inf")
        best_pos = candidates[0]
        best_anchor = _nearest_box_edge_point(best_pos[0], best_pos[1], bx, by, bw, bh)

        # Evaluate candidates; separate collision-free vs forced fallback
        valid_found = False
        for cx, cy in candidates:
            collides_badge = any(math.hypot(cx - px, cy - py) < min_dist for px, py in placed)
            if collides_badge:
                continue
            valid_found = True
            ax, ay = _nearest_box_edge_point(cx, cy, bx, by, bw, bh)
            dist_to_target = math.hypot(cx - ax, cy - ay)

            score = dist_to_target * (0.35 if not shot.is_desktop else 1.0)

            # Mobile preference: stay cleanly in outer gutters (zero UI obstruction)
            if not shot.is_desktop:
                in_ui_interior = (
                    (screen_x0 - outer_r * 0.25) < cx < (screen_x1 + outer_r * 0.25)
                    and (screen_y0 - outer_r * 0.25) < cy < (screen_y1 + outer_r * 0.25)
                )
                if in_ui_interior:
                    score += 1100.0
                # Discourage crossing the screen horizontally when target is clearly on one side
                if abs(tx - screen_mid_x) > shot.img_w * 0.14:
                    if (tx < screen_mid_x and cx > screen_mid_x) or (tx > screen_mid_x and cx < screen_mid_x):
                        score += 450.0

            # Avoid covering ANY callout highlight box
            for r_idx, (orx, ory, orw, orh) in enumerate(all_rects):
                margin = 3.0 if r_idx == idx else 4.0
                if _rect_intersects_circle(orx, ory, orw, orh, cx, cy, outer_r + margin):
                    score += 1400.0

            # Avoid arrow passing through previously placed badges
            for px, py in placed:
                if _dist_point_to_segment(px, py, cx, cy, ax, ay) < outer_r + 3.5:
                    score += 550.0

            # Avoid arrow crossing unrelated callout boxes
            for r_idx, (orx, ory, orw, orh) in enumerate(all_rects):
                if r_idx == idx:
                    continue
                if _segment_intersects_rect(cx, cy, ax, ay, orx, ory, orw, orh):
                    score += 240.0

            if score < best_score:
                best_score = score
                best_pos = (cx, cy)
                best_anchor = (ax, ay)

        if not valid_found:
            # Maximize minimum clearance from placed badges
            furthest_score = -1.0
            for cx, cy in candidates:
                min_clear = min((math.hypot(cx - px, cy - py) for px, py in placed), default=9999.0)
                if min_clear > furthest_score:
                    furthest_score = min_clear
                    best_pos = (cx, cy)
                    best_anchor = _nearest_box_edge_point(cx, cy, bx, by, bw, bh)

        placed.append(best_pos)
        results.append((callout, rect, best_pos, best_anchor))

    return results


def _draw_arrow_with_halo(
    draw: ImageDraw.ImageDraw,
    sx: float,
    sy: float,
    ax: float,
    ay: float,
    shaft_w: float,
    halo_w: float,
    head_len: float,
    head_half_w: float,
    ss: int,
) -> None:
    dx = ax - sx
    dy = ay - sy
    length = math.hypot(dx, dy)
    if length < 3.0:
        return
    ux, uy = dx / length, dy / length
    px, py = -uy, ux

    actual_head = min(head_len, max(length * 0.48, 6.0))
    actual_hw = head_half_w * (actual_head / max(head_len, 1.0))

    # Stop tip slightly short of border? Kiss border at (ax, ay)
    tip_x, tip_y = ax, ay
    base_x = tip_x - ux * actual_head
    base_y = tip_y - uy * actual_head

    # Halo shaft + halo triangle
    halo_extra = max(2.2, (halo_w - shaft_w) * 0.6)
    halo_tip_x = tip_x + ux * (halo_extra * 0.6)
    halo_tip_y = tip_y + uy * (halo_extra * 0.6)
    halo_base_x = base_x - ux * (halo_extra * 0.4)
    halo_base_y = base_y - uy * (halo_extra * 0.4)
    halo_hw = actual_hw + halo_extra

    if length > actual_head * 0.6:
        draw.line(
            [(sx * ss, sy * ss), (base_x * ss, base_y * ss)],
            fill=RGB_HALO,
            width=max(2, int(round(halo_w * ss))),
        )
    draw.polygon(
        [
            (halo_tip_x * ss, halo_tip_y * ss),
            ((halo_base_x + px * halo_hw) * ss, (halo_base_y + py * halo_hw) * ss),
            ((halo_base_x - px * halo_hw) * ss, (halo_base_y - py * halo_hw) * ss),
        ],
        fill=RGB_HALO,
    )

    # Vermilion shaft + crisp triangular arrowhead
    if length > actual_head * 0.6:
        draw.line(
            [(sx * ss, sy * ss), ((base_x + ux * 1.5) * ss, (base_y + uy * 1.5) * ss)],
            fill=RGB_VERMILION,
            width=max(2, int(round(shaft_w * ss))),
        )
    draw.polygon(
        [
            (tip_x * ss, tip_y * ss),
            ((base_x + px * actual_hw) * ss, (base_y + py * actual_hw) * ss),
            ((base_x - px * actual_hw) * ss, (base_y - py * actual_hw) * ss),
        ],
        fill=RGB_VERMILION,
    )


def annotate_screenshot(shot: ShotSpec, out_dir: Path) -> Path:
    """Create high-resolution annotated PNG with bezel, highlight boxes, arrows, and numbered badges."""
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{shot.shot_id}_annotated.png"

    s = shot.visual_scale
    if not shot.is_desktop:
        pad_x = int(round(44 * s))
        pad_y = int(round(24 * s))
        badge_r = 9.5 * s  # 19px at 2x (44px outer diameter fits cleanly inside 48px top/bottom margin)
        ring_w = 1.5 * s   # 3px white outer ring at 2x
        font_px = int(round(11.8 * s))  # ~24px at 2x
        box_stroke = max(2, int(round(1.5 * s)))  # 3px at 2x
        box_radius = int(round(5.0 * s))
        shaft_w = 2.0 * s
        halo_w = 4.0 * s
        head_len = 8.0 * s
        head_hw = 3.6 * s
    else:
        pad_x = int(round(36 * s))
        pad_y = int(round(36 * s))
        badge_r = 18.5 * s
        ring_w = 3.0 * s
        font_px = int(round(21.5 * s))
        box_stroke = max(2, int(round(2.0 * s)))
        box_radius = int(round(6.0 * s))
        shaft_w = 2.6 * s
        halo_w = 5.8 * s
        head_len = 12.0 * s
        head_hw = 5.4 * s

    canvas_w = shot.img_w + 2 * pad_x
    canvas_h = shot.img_h + 2 * pad_y

    canvas = PILImage.new("RGBA", (canvas_w, canvas_h), RGB_CANVAS)

    # Frame & phone bezel
    ss = 2
    frame_layer = PILImage.new("RGBA", (canvas_w * ss, canvas_h * ss), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(frame_layer)

    if not shot.is_desktop:
        bezel_pad = int(round(3 * s))
        bezel_rad = int(round(13 * s))
        screen_rad = int(round(10 * s))
        # Subtle shadow under phone bezel
        sh_off = int(round(2 * s))
        fdraw.rounded_rectangle(
            [
                (pad_x - bezel_pad + sh_off) * ss,
                (pad_y - bezel_pad + sh_off) * ss,
                (pad_x + shot.img_w + bezel_pad + sh_off) * ss,
                (pad_y + shot.img_h + bezel_pad + sh_off) * ss,
            ],
            radius=bezel_rad * ss,
            fill=RGB_SHADOW,
        )
        fdraw.rounded_rectangle(
            [
                (pad_x - bezel_pad) * ss,
                (pad_y - bezel_pad) * ss,
                (pad_x + shot.img_w + bezel_pad) * ss,
                (pad_y + shot.img_h + bezel_pad) * ss,
            ],
            radius=bezel_rad * ss,
            fill=RGB_WHITE,
            outline=RGB_BORDER,
            width=max(2, int(round(1.5 * s))) * ss,
        )
        frame_small = frame_layer.resize((canvas_w, canvas_h), PILImage.Resampling.LANCZOS)
        canvas = PILImage.alpha_composite(canvas, frame_small)

        # Paste screenshot with subtle rounded corners inside bezel
        with PILImage.open(shot.image_path) as src_im:
            src_rgba = src_im.convert("RGBA")
        mask = PILImage.new("L", (shot.img_w * ss, shot.img_h * ss), 0)
        ImageDraw.Draw(mask).rounded_rectangle(
            [0, 0, shot.img_w * ss - 1, shot.img_h * ss - 1],
            radius=screen_rad * ss,
            fill=255,
        )
        mask_small = mask.resize((shot.img_w, shot.img_h), PILImage.Resampling.LANCZOS)
        canvas.paste(src_rgba, (pad_x, pad_y), mask_small)
    else:
        border_pad = int(round(2 * s))
        fdraw.rounded_rectangle(
            [
                (pad_x - border_pad) * ss,
                (pad_y - border_pad) * ss,
                (pad_x + shot.img_w + border_pad) * ss,
                (pad_y + shot.img_h + border_pad) * ss,
            ],
            radius=int(round(6 * s)) * ss,
            fill=RGB_WHITE,
            outline=RGB_BORDER,
            width=max(2, int(round(2 * s))) * ss,
        )
        frame_small = frame_layer.resize((canvas_w, canvas_h), PILImage.Resampling.LANCZOS)
        canvas = PILImage.alpha_composite(canvas, frame_small)
        with PILImage.open(shot.image_path) as src_im:
            src_rgba = src_im.convert("RGBA")
        canvas.paste(src_rgba, (pad_x, pad_y))

    # Scale callout boxes to padded canvas coordinates
    boxes: list[tuple[Callout, tuple[float, float, float, float]]] = []
    for c in shot.callouts:
        if not c.has_box:
            continue
        bx = pad_x + c.x * shot.coord_scale
        by = pad_y + c.y * shot.coord_scale
        bw = max(12.0, c.w * shot.coord_scale)
        bh = max(12.0, c.h * shot.coord_scale)
        # Clamp inside screenshot bounds
        x0 = max(float(pad_x + 1), min(bx, float(pad_x + shot.img_w - 8)))
        y0 = max(float(pad_y + 1), min(by, float(pad_y + shot.img_h - 8)))
        x1 = min(float(pad_x + shot.img_w - 1), max(bx + bw, x0 + 10.0))
        y1 = min(float(pad_y + shot.img_h - 1), max(by + bh, y0 + 10.0))
        boxes.append((c, (x0, y0, x1 - x0, y1 - y0)))

    placed_items = _place_badges(shot, boxes, pad_x, pad_y, canvas_w, canvas_h, badge_r, ring_w)

    # Draw highlight boxes, haloed arrows, and circular badge backgrounds at 2x supersampling
    overlay = PILImage.new("RGBA", (canvas_w * ss, canvas_h * ss), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    # 1) Target highlight frames
    for _, (bx, by, bw, bh), _, _ in placed_items:
        odraw.rounded_rectangle(
            [bx * ss, by * ss, (bx + bw) * ss, (by + bh) * ss],
            radius=box_radius * ss,
            fill=RGB_VERMILION_TINT,
            outline=RGB_VERMILION,
            width=box_stroke * ss,
        )

    # 2) Arrows from badge perimeter to nearest edge of target box
    for _, _, (cx, cy), (ax, ay) in placed_items:
        dx, dy = ax - cx, ay - cy
        dist = math.hypot(dx, dy)
        if dist > badge_r + ring_w + 3.0:
            ux, uy = dx / dist, dy / dist
            sx = cx + ux * (badge_r + ring_w - 0.8)
            sy = cy + uy * (badge_r + ring_w - 0.8)
            _draw_arrow_with_halo(odraw, sx, sy, ax, ay, shaft_w, halo_w, head_len, head_hw, ss)

    # 3) White outer ring + Vermilion circle
    outer_r = badge_r + ring_w
    for _, _, (cx, cy), _ in placed_items:
        odraw.ellipse(
            [(cx - outer_r) * ss, (cy - outer_r) * ss, (cx + outer_r) * ss, (cy + outer_r) * ss],
            fill=RGB_WHITE,
        )
        odraw.ellipse(
            [(cx - badge_r) * ss, (cy - badge_r) * ss, (cx + badge_r) * ss, (cy + badge_r) * ss],
            fill=RGB_VERMILION,
        )

    overlay_small = overlay.resize((canvas_w, canvas_h), PILImage.Resampling.LANCZOS)
    canvas = PILImage.alpha_composite(canvas, overlay_small)

    # 4) Crisp native-resolution numbers centered inside each badge
    tdraw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(str(DEJAVU_BOLD), font_px)
    for callout, _, (cx, cy), _ in placed_items:
        label_str = str(callout.num)
        fnt = font if len(label_str) <= 2 else ImageFont.truetype(str(DEJAVU_BOLD), max(10, int(font_px * 0.82)))
        tdraw.text((cx, cy), label_str, font=fnt, fill=RGB_WHITE, anchor="mm")

    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)
    shot.annotated_path = out_path
    return out_path


def _match_section_index(shot: ShotSpec) -> int | None:
    """Assign a shot to one of the 13 canonical sections (0..12), or None if extra."""
    hint = shot.section_hint.lower()
    if hint:
        m = re.match(r"^\s*0?(\d{1,2})\b", hint)
        if m:
            idx = int(m.group(1)) - 1
            if 0 <= idx < len(CANONICAL_SECTIONS):
                return idx
        for idx, sec in enumerate(CANONICAL_SECTIONS):
            if sec["title"].lower() in hint or any(kw in hint for kw in sec["keywords"]):
                return idx

    id_low = shot.shot_id.lower()
    for idx, sec in enumerate(CANONICAL_SECTIONS):
        if any(kw in id_low for kw in sec["keywords"]):
            return idx

    lead = _leading_num(shot.shot_id)
    if lead is not None:
        for idx, sec in enumerate(CANONICAL_SECTIONS):
            if lead in sec["prefixes"]:
                return idx

    title_low = shot.title.lower()
    for idx, sec in enumerate(CANONICAL_SECTIONS):
        if any(kw in title_low for kw in sec["keywords"]):
            return idx
    return None


def group_shots_into_pages(shots: list[ShotSpec]) -> list[dict[str, Any]]:
    """Group captured shots into canonical sections and deterministic page spreads."""
    buckets: dict[int, list[ShotSpec]] = {i: [] for i in range(len(CANONICAL_SECTIONS))}
    extras: list[ShotSpec] = []

    for shot in shots:
        sec_idx = _match_section_index(shot)
        if sec_idx is not None:
            buckets[sec_idx].append(shot)
        else:
            extras.append(shot)

    pages: list[dict[str, Any]] = []

    def _emit_section(num: str, title: str, subtitle: str, sec_shots: list[ShotSpec]) -> None:
        if not sec_shots:
            return
        idx = 0
        sub_page = 0
        while idx < len(sec_shots):
            cur = sec_shots[idx]
            if cur.is_desktop:
                sub_page += 1
                pages.append(
                    {
                        "kind": "desktop",
                        "section_num": num,
                        "section_title": title,
                        "section_subtitle": cur.subtitle or subtitle,
                        "shots": [cur],
                        "cont": sub_page > 1,
                    }
                )
                idx += 1
            elif idx + 1 < len(sec_shots) and not sec_shots[idx + 1].is_desktop:
                sub_page += 1
                pages.append(
                    {
                        "kind": "mobile_pair",
                        "section_num": num,
                        "section_title": title,
                        "section_subtitle": subtitle,
                        "shots": [cur, sec_shots[idx + 1]],
                        "cont": sub_page > 1,
                    }
                )
                idx += 2
            else:
                sub_page += 1
                pages.append(
                    {
                        "kind": "mobile_single",
                        "section_num": num,
                        "section_title": title,
                        "section_subtitle": cur.subtitle or subtitle,
                        "shots": [cur],
                        "cont": sub_page > 1,
                    }
                )
                idx += 1

    for idx, sec in enumerate(CANONICAL_SECTIONS):
        _emit_section(sec["num"], sec["title"], sec["subtitle"], buckets[idx])

    if extras:
        _emit_section(
            "14",
            "Дополнительные экраны",
            "Дополнительные возможности и вспомогательные окна приложения.",
            extras,
        )

    # Assign exact page numbers (Cover is page 1)
    for page_offset, pg in enumerate(pages, start=2):
        pg["page_num"] = page_offset

    return pages


def fitted_img(path: Path, max_w: float, max_h: float) -> Image:
    with PILImage.open(path) as im:
        w, h = im.size
    ratio = min(max_w / w, max_h / h)
    img = Image(str(path), width=w * ratio, height=h * ratio)
    img.hAlign = "CENTER"
    return img


def build_section_header(page_spec: dict[str, Any], styles: dict[str, ParagraphStyle]) -> list[Any]:
    num = page_spec["section_num"]
    title = page_spec["section_title"]
    if page_spec.get("cont"):
        title = f"{title} (продолжение)"
    device_label = "Компьютер" if page_spec["kind"] == "desktop" else "Телефон"

    bar = Table(
        [
            [
                p(f"ЭКРАН {num}", styles["sec_tag"]),
                p(title, styles["sec_title"]),
                p(device_label, styles["sec_device"]),
            ]
        ],
        colWidths=[22 * mm, CONTENT_W - 44 * mm, 22 * mm],
    )
    bar.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), VERMILION),
                ("BACKGROUND", (1, 0), (2, 0), SUBTLE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (2, 0), (2, 0), "RIGHT"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ]
        )
    )
    elems: list[Any] = [bar]
    sub = sanitize_text(page_spec.get("section_subtitle", ""))
    if sub:
        elems.append(Spacer(1, 1.5 * mm))
        elems.append(p(sub, styles["sec_sub"]))
    elems.append(Spacer(1, 2.0 * mm))
    return elems


def _flowables_height(flowables: list[Any], avail_w: float) -> float:
    total = 0.0
    for item in flowables:
        if isinstance(item, Spacer):
            total += float(item.height)
        else:
            _, h = item.wrap(avail_w, PAGE_H)
            total += float(h)
    return total


def build_legend_list(
    callouts: list[Callout],
    col_width: float,
    styles: dict[str, ParagraphStyle],
    compact: bool = False,
) -> Table:
    if not callouts:
        empty_tbl = Table([[p("На этом экране достаточно просто просмотреть информацию.", styles["legend_text"])]], colWidths=[col_width])
        empty_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), CANVAS),
                    ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        return empty_tbl

    text_style = styles["legend_compact"] if compact else styles["legend_text"]
    badge_col_w = 6.0 * mm
    pill_w = 4.8 * mm
    pill_h = 4.2 * mm if compact else 4.6 * mm

    rows = []
    for c in callouts:
        lbl = xml_escape(sanitize_text(c.label), quote=False)
        dsc = xml_escape(sanitize_text(c.description), quote=False)
        if lbl and dsc:
            markup = f"<b>{lbl}</b> - {dsc}"
        elif lbl:
            markup = f"<b>{lbl}</b>"
        else:
            markup = dsc

        badge_pill = Table([[p(str(c.num), styles["badge_num"])]], colWidths=[pill_w], rowHeights=[pill_h])
        badge_pill.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, 0), VERMILION),
                    ("VALIGN", (0, 0), (0, 0), "MIDDLE"),
                    ("ALIGN", (0, 0), (0, 0), "CENTER"),
                    ("LEFTPADDING", (0, 0), (0, 0), 0),
                    ("RIGHTPADDING", (0, 0), (0, 0), 0),
                    ("TOPPADDING", (0, 0), (0, 0), 0),
                    ("BOTTOMPADDING", (0, 0), (0, 0), 1.0),
                ]
            )
        )
        rows.append([badge_pill, p_markup(markup, text_style)])

    tbl = Table(rows, colWidths=[badge_col_w, col_width - badge_col_w])
    style_cmds: list[tuple[Any, ...]] = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, -1), 0),
        ("RIGHTPADDING", (0, 0), (0, -1), 1.5),
        ("LEFTPADDING", (1, 0), (1, -1), 3.0),
        ("RIGHTPADDING", (1, 0), (1, -1), 1.5),
        ("TOPPADDING", (0, 0), (-1, -1), 1.8 if compact else 2.3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.8 if compact else 2.3),
    ]
    for r_idx in range(len(rows) - 1):
        style_cmds.append(("LINEBELOW", (0, r_idx), (-1, r_idx), 0.35, HAIRLINE))
    tbl.setStyle(TableStyle(style_cmds))
    return tbl


def build_mobile_pair_page(page_spec: dict[str, Any], styles: dict[str, ParagraphStyle]) -> list[Any]:
    s1, s2 = page_spec["shots"][0], page_spec["shots"][1]
    assert s1.annotated_path is not None and s2.annotated_path is not None

    header_elems = build_section_header(page_spec, styles)
    col_w = 90 * mm
    gap_w = CONTENT_W - 2 * col_w  # 4 mm
    avail_h = PAGE_H - TOP_MARGIN - BOTTOM_MARGIN - 2.0 * mm
    header_h = _flowables_height(header_elems, CONTENT_W)

    def _assemble(img_max_h: float, compact: bool) -> tuple[list[Any], float]:
        img1 = fitted_img(s1.annotated_path, 86 * mm, img_max_h)
        img2 = fitted_img(s2.annotated_path, 86 * mm, img_max_h)

        screens_tbl = Table(
            [
                [img1, "", img2],
                [p(s1.title, styles["shot_cap"]), "", p(s2.title, styles["shot_cap"])],
            ],
            colWidths=[col_w, gap_w, col_w],
        )
        screens_tbl.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("BACKGROUND", (0, 0), (0, 0), CANVAS),
                    ("BACKGROUND", (2, 0), (2, 0), CANVAS),
                    ("BOX", (0, 0), (0, 0), 0.45, BORDER),
                    ("BOX", (2, 0), (2, 0), 0.45, BORDER),
                    ("LEFTPADDING", (0, 0), (-1, 0), 0),
                    ("RIGHTPADDING", (0, 0), (-1, 0), 0),
                    ("TOPPADDING", (0, 0), (-1, 0), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, 0), 0),
                    ("LEFTPADDING", (0, 1), (-1, 1), 1.5),
                    ("RIGHTPADDING", (0, 1), (-1, 1), 1.5),
                    ("TOPPADDING", (0, 1), (-1, 1), 3.5),
                    ("BOTTOMPADDING", (0, 1), (-1, 1), 1.0),
                ]
            )
        )

        leg1 = build_legend_list(s1.callouts, col_w, styles, compact=compact)
        leg2 = build_legend_list(s2.callouts, col_w, styles, compact=compact)
        legends_tbl = Table([[leg1, "", leg2]], colWidths=[col_w, gap_w, col_w])
        legends_tbl.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        body = [screens_tbl, Spacer(1, 2.5 * mm), legends_tbl]
        total_h = header_h + _flowables_height(body, CONTENT_W)
        return body, total_h

    img_h = 148 * mm
    body, total_h = _assemble(img_h, compact=False)
    if total_h > avail_h:
        body, total_h = _assemble(img_h, compact=True)
    if total_h > avail_h:
        excess = total_h - avail_h
        img_h = max(100 * mm, img_h - excess - 2.0 * mm)
        body, _ = _assemble(img_h, compact=True)

    return header_elems + body


def build_mobile_single_page(page_spec: dict[str, Any], styles: dict[str, ParagraphStyle]) -> list[Any]:
    shot = page_spec["shots"][0]
    assert shot.annotated_path is not None

    elems = build_section_header(page_spec, styles)
    left_w = 96 * mm
    gap_w = 6 * mm
    right_w = CONTENT_W - left_w - gap_w  # 82 mm
    avail_h = PAGE_H - TOP_MARGIN - BOTTOM_MARGIN - _flowables_height(elems, CONTENT_W) - 2.0 * mm

    img = fitted_img(shot.annotated_path, 92 * mm, min(185 * mm, avail_h - 14 * mm))
    left_card = Table([[img], [p(shot.title, styles["shot_cap"])]], colWidths=[left_w])
    left_card.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("BACKGROUND", (0, 0), (0, 0), CANVAS),
                ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (0, 0), 0),
                ("RIGHTPADDING", (0, 0), (0, 0), 0),
                ("TOPPADDING", (0, 0), (0, 0), 0),
                ("BOTTOMPADDING", (0, 0), (0, 0), 0),
                ("LEFTPADDING", (0, 1), (0, 1), 2),
                ("RIGHTPADDING", (0, 1), (0, 1), 2),
                ("TOPPADDING", (0, 1), (0, 1), 4),
                ("BOTTOMPADDING", (0, 1), (0, 1), 1),
            ]
        )
    )

    right_elems: list[Any] = []
    tip_text = shot.subtitle or "Нажмите на нужную кнопку с цифрой - ниже написано, что она делает."
    tip_box = Table(
        [[p("Что это за экран", styles["tip_title"])], [p(tip_text, styles["tip_body"])]],
        colWidths=[right_w],
    )
    tip_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (0, 0), 5),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                ("TOPPADDING", (0, 1), (0, 1), 0),
                ("BOTTOMPADDING", (0, 1), (0, 1), 5),
            ]
        )
    )
    right_elems.append(tip_box)
    right_elems.append(Spacer(1, 3.5 * mm))
    compact = len(shot.callouts) > 8
    leg = build_legend_list(shot.callouts, right_w, styles, compact=compact)
    if not compact and _flowables_height([tip_box, Spacer(1, 3.5 * mm), leg], right_w) > avail_h:
        leg = build_legend_list(shot.callouts, right_w, styles, compact=True)
    right_elems.append(leg)

    layout = Table([[left_card, "", right_elems]], colWidths=[left_w, gap_w, right_w])
    layout.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    elems.append(layout)
    return elems


def build_desktop_page(page_spec: dict[str, Any], styles: dict[str, ParagraphStyle]) -> list[Any]:
    shot = page_spec["shots"][0]
    assert shot.annotated_path is not None

    header_elems = build_section_header(page_spec, styles)
    header_h = _flowables_height(header_elems, CONTENT_W)
    avail_h = PAGE_H - TOP_MARGIN - BOTTOM_MARGIN - 2.0 * mm
    callouts = shot.callouts
    col_w = 90 * mm
    gap_w = CONTENT_W - 2 * col_w

    def _assemble(img_max_h: float, compact: bool) -> tuple[list[Any], float]:
        img = fitted_img(shot.annotated_path, 176 * mm, img_max_h)
        frame = Table(
            [[img], [p(shot.title, styles["shot_cap"])]],
            colWidths=[CONTENT_W],
        )
        frame.setStyle(
            TableStyle(
                [
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("BACKGROUND", (0, 0), (0, 0), CANVAS),
                    ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                    ("LEFTPADDING", (0, 0), (0, 0), 0),
                    ("RIGHTPADDING", (0, 0), (0, 0), 0),
                    ("TOPPADDING", (0, 0), (0, 0), 0),
                    ("BOTTOMPADDING", (0, 0), (0, 0), 0),
                    ("LEFTPADDING", (0, 1), (0, 1), 3),
                    ("RIGHTPADDING", (0, 1), (0, 1), 3),
                    ("TOPPADDING", (0, 1), (0, 1), 4.5),
                    ("BOTTOMPADDING", (0, 1), (0, 1), 1),
                ]
            )
        )

        if len(callouts) <= 1:
            leg_block: Any = build_legend_list(callouts, CONTENT_W, styles, compact=compact)
        else:
            mid = (len(callouts) + 1) // 2
            left_leg = build_legend_list(callouts[:mid], col_w, styles, compact=compact)
            right_leg = build_legend_list(callouts[mid:], col_w, styles, compact=compact)
            leg_block = Table([[left_leg, "", right_leg]], colWidths=[col_w, gap_w, col_w])
            leg_block.setStyle(
                TableStyle(
                    [
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 0),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                        ("TOPPADDING", (0, 0), (-1, -1), 0),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                    ]
                )
            )
        body = [frame, Spacer(1, 3.5 * mm), leg_block]
        return body, header_h + _flowables_height(body, CONTENT_W)

    img_h = 113 * mm
    body, total_h = _assemble(img_h, compact=False)
    if total_h > avail_h:
        body, total_h = _assemble(img_h, compact=True)
    if total_h > avail_h:
        excess = total_h - avail_h
        img_h = max(84 * mm, img_h - excess - 2.0 * mm)
        body, _ = _assemble(img_h, compact=True)

    return header_elems + body


def build_cover_page(pages: list[dict[str, Any]], styles: dict[str, ParagraphStyle]) -> list[Any]:
    elems: list[Any] = [Spacer(1, 2 * mm)]
    if LOGO_PATH.exists():
        elems.append(fitted_img(LOGO_PATH, 26 * mm, 26 * mm))
        elems.append(Spacer(1, 2.5 * mm))

    elems.append(p("ПОШАГОВАЯ ИНСТРУКЦИЯ ДЛЯ ВЛАДЕЛЬЦЕВ И СОТРУДНИКОВ", styles["cover_kicker"]))
    elems.append(Spacer(1, 1.5 * mm))
    elems.append(p("MS GO - Иллюстрированное руководство пользователя", styles["cover_title"]))
    elems.append(Spacer(1, 1.5 * mm))
    elems.append(p("Пошаговая инструкция со стрелками и обозначением каждой кнопки", styles["cover_sub"]))
    elems.append(Spacer(1, 4.5 * mm))

    # 5-row "Кто чем пользуется" card
    elems.append(p("Кто чем пользуется", styles["cover_h2"]))
    role_rows = [
        [p("Роль", styles["tbl_head"]), p("Чем пользуется в MS GO", styles["tbl_head"])],
        [
            p("Владелец", styles["tbl_cell_b"]),
            p("Видит выручку, прибыль, долги покупателей, зарплаты, расходы и работу своей точки.", styles["tbl_cell"]),
        ],
        [
            p("Кассир", styles["tbl_cell_b"]),
            p("Быстро пробивает товары, принимает наличные, QR или запись в долг (Насия) и печатает чек.", styles["tbl_cell"]),
        ],
        [
            p("Фармацевт", styles["tbl_cell_b"]),
            p("Проверяет сроки годности лекарств, подбирает замены и выгружает заказ поставщику.", styles["tbl_cell"]),
        ],
        [
            p("Курьер", styles["tbl_cell_b"]),
            p("Получает готовые заказы своей точки, видит ориентир адреса и сумму сдачи для клиента.", styles["tbl_cell"]),
        ],
        [
            p("Покупатель", styles["tbl_cell_b"]),
            p("Выбирает товары на Витрине по району города и оформляет доставку до ворот.", styles["tbl_cell"]),
        ],
    ]
    role_tbl = Table(role_rows, colWidths=[34 * mm, CONTENT_W - 34 * mm])
    role_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), INK),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, CANVAS]),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, HAIRLINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 3.6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.6),
            ]
        )
    )
    elems.append(role_tbl)
    elems.append(Spacer(1, 4.5 * mm))

    # Dynamic visual Table of Contents built from real grouped pages
    toc_entries: list[tuple[str, str, str]] = []
    seen_sections: dict[str, dict[str, Any]] = {}
    for pg in pages:
        sec_num = pg["section_num"]
        if sec_num not in seen_sections:
            seen_sections[sec_num] = {
                "num": sec_num,
                "title": pg["section_title"],
                "first": pg["page_num"],
                "last": pg["page_num"],
            }
        else:
            seen_sections[sec_num]["last"] = pg["page_num"]

    for item in seen_sections.values():
        p_range = str(item["first"]) if item["first"] == item["last"] else f"{item['first']}-{item['last']}"
        toc_entries.append((item["num"], item["title"], p_range))

    elems.append(p("Содержание инструкции", styles["cover_h2"]))
    toc_rows = [[p("Раздел", styles["tbl_head_c"]), p("Что показано на страницах", styles["tbl_head"]), p("Стр.", styles["tbl_head_c"])]]
    for sec_num, sec_title, p_range in toc_entries:
        toc_rows.append(
            [
                p(sec_num, styles["tbl_cell_c"]),
                p(sec_title, styles["tbl_cell"]),
                p(p_range, styles["tbl_cell_bc"]),
            ]
        )

    toc_tbl = Table(toc_rows, colWidths=[18 * mm, CONTENT_W - 34 * mm, 16 * mm])
    toc_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), VERMILION),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, CANVAS]),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, HAIRLINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (2, 1), (2, -1), "CENTER"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 3.0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.0),
            ]
        )
    )
    elems.append(toc_tbl)
    elems.append(Spacer(1, 4.0 * mm))

    hint_tbl = Table(
        [
            [
                p_markup(
                    "<b>Как читать инструкцию:</b> найдите красную цифру со стрелкой прямо на экране "
                    "и прочитайте пояснение с тем же номером под картинкой. Все цены и суммы указаны в афгани (AFN).",
                    styles["cover_note"],
                )
            ]
        ],
        colWidths=[CONTENT_W],
    )
    hint_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elems.append(KeepTogether([hint_tbl]))
    return elems


def draw_header_footer(canvas, doc) -> None:
    canvas.saveState()
    if doc.page > 1:
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(MARGIN_X, PAGE_H - 10.5 * mm, PAGE_W - MARGIN_X, PAGE_H - 10.5 * mm)
        canvas.setFont("DejaVu-Bold", 8.2)
        canvas.setFillColor(VERMILION)
        canvas.drawString(MARGIN_X, PAGE_H - 8.6 * mm, "MS GO")
        canvas.setFont("DejaVu", 7.8)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 8.6 * mm, "Иллюстрированное руководство пользователя")

        canvas.line(MARGIN_X, 11.2 * mm, PAGE_W - MARGIN_X, 11.2 * mm)
        canvas.setFont("DejaVu", 7.6)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN_X, 7.6 * mm, "MS GO - Касса, склад, аптека, доставка и финансы (AFN)")
        canvas.setFont("DejaVu-Bold", 7.8)
        canvas.setFillColor(INK)
        canvas.drawRightString(PAGE_W - MARGIN_X, 7.6 * mm, f"Стр. {doc.page}")
    canvas.restoreState()


def render_pdf_pages(pdf_path: Path, pages_dir: Path) -> int:
    try:
        import pypdfium2 as pdfium
    except ImportError:
        print("[info] pypdfium2 is not installed; skipping page PNG preview rendering.")
        return 0

    pages_dir.mkdir(parents=True, exist_ok=True)
    for old_png in pages_dir.glob("page_*.png"):
        old_png.unlink()

    doc = pdfium.PdfDocument(str(pdf_path))
    count = len(doc)
    for idx in range(count):
        page = doc[idx]
        bitmap = page.render(scale=2.0)
        pil_img = bitmap.to_pil()
        pil_img.save(pages_dir / f"page_{idx + 1:02d}.png", format="PNG")
    doc.close()
    print(f"Rendered {count} PDF preview pages into: {pages_dir}")
    return count


def build_manual(work_dir: Path, out_docs: Path, out_artifact: Path | None) -> int:
    register_fonts()
    styles = make_styles()

    manifest_paths = [
        work_dir / "part_a" / "manifest.json",
        work_dir / "part_b" / "manifest.json",
    ]
    shots = load_manifests(manifest_paths, work_dir)
    if not shots:
        print(
            f"[error] No valid screenshots found in {manifest_paths[0]} or {manifest_paths[1]}",
            file=sys.stderr,
        )
        return 1

    annotated_dir = work_dir / "annotated"
    for shot in shots:
        annotate_screenshot(shot, annotated_dir)

    pages = group_shots_into_pages(shots)

    story: list[Any] = []
    story.extend(build_cover_page(pages, styles))
    for pg in pages:
        story.append(PageBreak())
        if pg["kind"] == "mobile_pair":
            story.extend(build_mobile_pair_page(pg, styles))
        elif pg["kind"] == "desktop":
            story.extend(build_desktop_page(pg, styles))
        else:
            story.extend(build_mobile_single_page(pg, styles))

    out_docs.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(out_docs),
        pagesize=A4,
        leftMargin=MARGIN_X,
        rightMargin=MARGIN_X,
        topMargin=TOP_MARGIN,
        bottomMargin=BOTTOM_MARGIN,
        title="MS GO - Иллюстрированное руководство пользователя",
        author="MS GO",
    )
    doc.build(story, onFirstPage=draw_header_footer, onLaterPages=draw_header_footer)
    print(f"PDF generated: {out_docs} ({out_docs.stat().st_size} bytes, {len(pages) + 1} expected pages)")

    if out_artifact is not None:
        out_artifact.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(out_docs, out_artifact)
        print(f"PDF copied to artifact: {out_artifact}")

    render_pdf_pages(out_docs, work_dir / "pdf_pages")
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build MS GO Client-Friendly Russian PDF User Manual.")
    parser.add_argument("--work-dir", type=Path, default=DEFAULT_WORK_DIR)
    parser.add_argument("--out-docs", type=Path, default=DEFAULT_OUT_DOCS)
    parser.add_argument("--out-artifact", type=Path, default=DEFAULT_OUT_ARTIFACT)
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args()
    return build_manual(args.work_dir, args.out_docs, args.out_artifact)


if __name__ == "__main__":
    raise SystemExit(main())
