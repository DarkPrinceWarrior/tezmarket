#!/usr/bin/env python3
"""Build comprehensive Russian Developer & User PDF Manual for MS GO with real screenshots."""

from pathlib import Path
import re
import shutil

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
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
SHOTS = Path("/tmp/ms_go_v6/shots")
LOGO_PATH = ROOT / "public" / "icons" / "ms-go-logo.png"
OUT_DOCS = ROOT / "docs" / "MS_GO_Developer_Manual_RU.pdf"
OUT_ARTIFACT = Path(
    "/home/ruslan_safaev/.gemini/antigravity/brain/311b1a05-348f-4801-84c0-741a0b60e86c/MS_GO_Developer_Manual_RU.pdf"
)

# Register DejaVu fonts for crisp Cyrillic + monospace code rendering
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
pdfmetrics.registerFont(TTFont("DejaVu", str(FONT_DIR / "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("DejaVu-Bold", str(FONT_DIR / "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFont(TTFont("DejaVu-Mono", str(FONT_DIR / "DejaVuSansMono.ttf")))
pdfmetrics.registerFont(TTFont("DejaVu-Mono-Bold", str(FONT_DIR / "DejaVuSansMono-Bold.ttf")))

# MS Services / MS GO Architectural Light Palette
INK = colors.HexColor("#0E0F12")
INK_SEC = colors.HexColor("#4B505A")
MUTED = colors.HexColor("#686D76")
CANVAS = colors.HexColor("#F7F6F4")
SUBTLE = colors.HexColor("#F0EFEA")
BORDER = colors.HexColor("#DCDAD4")
VERMILION = colors.HexColor("#B23E25")
EMERALD = colors.HexColor("#1F7A54")
WHITE = colors.white

PAGE_W, PAGE_H = A4
MARGIN = 15 * mm
CONTENT_W = PAGE_W - 2 * MARGIN

STYLES = getSampleStyleSheet()
S_COVER_KICKER = ParagraphStyle(
    "CoverKicker", fontName="DejaVu-Bold", fontSize=10, leading=14, textColor=VERMILION, alignment=TA_CENTER
)
S_COVER_TITLE = ParagraphStyle(
    "CoverTitle", fontName="DejaVu-Bold", fontSize=24, leading=30, textColor=INK, alignment=TA_CENTER
)
S_COVER_SUB = ParagraphStyle(
    "CoverSub", fontName="DejaVu", fontSize=11.5, leading=16, textColor=INK_SEC, alignment=TA_CENTER
)
S_H1 = ParagraphStyle(
    "H1", fontName="DejaVu-Bold", fontSize=15, leading=20, textColor=INK, spaceBefore=6, spaceAfter=6
)
S_H2 = ParagraphStyle(
    "H2", fontName="DejaVu-Bold", fontSize=11.5, leading=15, textColor=VERMILION, spaceBefore=6, spaceAfter=4
)
S_BODY = ParagraphStyle(
    "Body", fontName="DejaVu", fontSize=9.2, leading=13.5, textColor=INK, spaceAfter=4
)
S_SMALL = ParagraphStyle(
    "Small", fontName="DejaVu", fontSize=8.3, leading=11.8, textColor=INK_SEC, spaceAfter=2
)
S_CELL = ParagraphStyle(
    "Cell", fontName="DejaVu", fontSize=8.2, leading=11.2, textColor=INK
)
S_CELL_BOLD = ParagraphStyle(
    "CellBold", fontName="DejaVu-Bold", fontSize=8.2, leading=11.2, textColor=INK
)
S_CELL_HEAD = ParagraphStyle(
    "CellHead", fontName="DejaVu-Bold", fontSize=8.2, leading=11.0, textColor=WHITE
)
S_MONO = ParagraphStyle(
    "Mono", fontName="DejaVu-Mono", fontSize=7.8, leading=10.8, textColor=INK
)
S_CAPTION = ParagraphStyle(
    "Caption", fontName="DejaVu", fontSize=7.8, leading=10.5, textColor=MUTED, alignment=TA_CENTER
)


def p(text: str, style=S_BODY) -> Paragraph:
    safe = text.replace("؋", "AFN")
    safe = re.sub(r"&(?!amp;|lt;|gt;|quot;|apos;|#)", "&amp;", safe)
    return Paragraph(safe, style)


def fitted_img(path: Path, max_w: float, max_h: float) -> Image:
    with PILImage.open(path) as im:
        w, h = im.size
    ratio = min(max_w / w, max_h / h)
    img = Image(str(path), width=w * ratio, height=h * ratio)
    img.hAlign = "CENTER"
    return img


def make_table(headers: list[str], rows: list[list[str]], col_widths: list[float], mono_cols: set[int] | None = None):
    mono_cols = mono_cols or set()
    data = [[p(h, S_CELL_HEAD) for h in headers]]
    for row in rows:
        cells = []
        for idx, val in enumerate(row):
            if idx == 0:
                cells.append(p(val, S_MONO if idx in mono_cols else S_CELL_BOLD))
            elif idx in mono_cols:
                cells.append(p(val, S_MONO))
            else:
                cells.append(p(val, S_CELL))
        data.append(cells)

    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), INK),
                ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, CANVAS]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return tbl


def section_header(num: str, title: str, subtitle: str = ""):
    bar = Table(
        [[p(f"РАЗДЕЛ {num}", ParagraphStyle("Tag", fontName="DejaVu-Bold", fontSize=8, leading=10, textColor=WHITE)),
          p(title, ParagraphStyle("SecT", fontName="DejaVu-Bold", fontSize=13, leading=16, textColor=INK))]],
        colWidths=[24 * mm, CONTENT_W - 24 * mm],
    )
    bar.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), VERMILION),
                ("BACKGROUND", (1, 0), (1, 0), SUBTLE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ]
        )
    )
    elems = [bar, Spacer(1, 3 * mm)]
    if subtitle:
        elems.append(p(subtitle, S_SMALL))
        elems.append(Spacer(1, 2 * mm))
    return elems


def screen_block_mobile(
    title: str,
    shot_name: str,
    caption: str,
    summary: str,
    actions: list[list[str]],
    extra_shot: str | None = None,
    extra_caption: str = "",
):
    """Side-by-side mobile screenshot + concise summary, followed by exhaustive button/action table."""
    elems = [p(title, S_H2)]
    img_path = SHOTS / shot_name
    if extra_shot and (SHOTS / extra_shot).exists():
        img1 = fitted_img(img_path, 52 * mm, 108 * mm)
        img2 = fitted_img(SHOTS / extra_shot, 52 * mm, 108 * mm)
        right_w = CONTENT_W - 110 * mm
        top = Table(
            [
                [img1, img2, p(summary, S_BODY)],
                [p(caption, S_CAPTION), p(extra_caption, S_CAPTION), p("", S_SMALL)],
            ],
            colWidths=[54 * mm, 54 * mm, right_w],
        )
        top.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                    ("BOX", (1, 0), (1, 0), 0.5, BORDER),
                    ("BACKGROUND", (0, 0), (1, 0), CANVAS),
                    ("LEFTPADDING", (0, 0), (-1, -1), 3),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
    else:
        img = fitted_img(img_path, 58 * mm, 118 * mm)
        right_w = CONTENT_W - 64 * mm
        top = Table(
            [
                [img, p(summary, S_BODY)],
                [p(caption, S_CAPTION), p("", S_SMALL)],
            ],
            colWidths=[62 * mm, right_w],
        )
        top.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                    ("BACKGROUND", (0, 0), (0, 0), CANVAS),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )

    elems.append(top)
    elems.append(Spacer(1, 3 * mm))
    elems.append(
        make_table(
            ["Элемент / Кнопка", "Что делает (UI и бизнес-логика)", "API / Таблица БД"],
            actions,
            [42 * mm, 92 * mm, CONTENT_W - 134 * mm],
            mono_cols={2},
        )
    )
    elems.append(Spacer(1, 4 * mm))
    return elems


def screen_block_desktop(title: str, shot_name: str, caption: str, summary: str, actions: list[list[str]]):
    elems = [p(title, S_H2), p(summary, S_BODY), Spacer(1, 2 * mm)]
    img = fitted_img(SHOTS / shot_name, CONTENT_W - 6 * mm, 96 * mm)
    frame = Table([[img], [p(caption, S_CAPTION)]], colWidths=[CONTENT_W])
    frame.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                ("BACKGROUND", (0, 0), (0, 0), CANVAS),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    elems.append(frame)
    elems.append(Spacer(1, 3 * mm))
    elems.append(
        make_table(
            ["Элемент / Кнопка", "Что делает (UI и бизнес-логика)", "API / Таблица БД"],
            actions,
            [42 * mm, 92 * mm, CONTENT_W - 134 * mm],
            mono_cols={2},
        )
    )
    elems.append(Spacer(1, 4 * mm))
    return elems


def draw_header_footer(canvas, doc):
    canvas.saveState()
    if doc.page > 1:
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(MARGIN, PAGE_H - 11 * mm, PAGE_W - MARGIN, PAGE_H - 11 * mm)
        canvas.setFont("DejaVu-Bold", 8)
        canvas.setFillColor(INK)
        canvas.drawString(MARGIN, PAGE_H - 9.2 * mm, "MS GO")
        canvas.setFont("DejaVu", 8)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 9.2 * mm, "Техническое руководство разработчика и оператора (RU)")

        canvas.line(MARGIN, 11 * mm, PAGE_W - MARGIN, 11 * mm)
        canvas.drawString(MARGIN, 7.5 * mm, "https://tezmarket.onrender.com/  |  FastAPI + SQLite + React/Vite PWA")
        canvas.drawRightString(PAGE_W - MARGIN, 7.5 * mm, f"Стр. {doc.page}")
    canvas.restoreState()


def build_pdf():
    OUT_DOCS.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(OUT_DOCS),
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=16 * mm,
        bottomMargin=15 * mm,
        title="MS GO - Полное руководство разработчика и описание всех экранов (RU)",
        author="MS Services / MS GO Engineering",
    )

    story = []

    # ================= COVER PAGE =================
    story.append(Spacer(1, 5 * mm))
    if LOGO_PATH.exists():
        story.append(fitted_img(LOGO_PATH, 42 * mm, 42 * mm))
        story.append(Spacer(1, 4 * mm))
    story.append(p("MS SERVICES ECOSYSTEM  |  ДОКУМЕНТАЦИЯ ДЛЯ РАЗРАБОТЧИКОВ", S_COVER_KICKER))
    story.append(Spacer(1, 2 * mm))
    story.append(p("MS GO", S_COVER_TITLE))
    story.append(Spacer(1, 1.5 * mm))
    story.append(
        p(
            "Полное руководство по системе: архитектура, БД, роли, расчёт комиссий, "
            "каждый экран со скриншотом, каждая кнопка, фильтры и REST API",
            S_COVER_SUB,
        )
    )
    story.append(Spacer(1, 5 * mm))

    meta_rows = [
        ["Продукт / Бренд", "MS GO (касса POS, склад, аптека AFDA/FEFO, долги Насия, доставка, аналитика и финансы)"],
        ["Живое демо (Render Free)", "https://tezmarket.onrender.com/ (регион Frankfurt, автодеплой из ветки main)"],
        ["Репозиторий GitHub", "https://github.com/DarkPrinceWarrior/tezmarket (ветка main)"],
        ["Стек технологий", "Backend: FastAPI + SQLite (WAL) + OpenPyXL; Frontend: React 18 + Vite 7 + PWA (ms-go-shell-v6)"],
        ["Языки и валюта", "RU / EN / FA (Дари, RTL) / PS (Пушту, RTL); основная валюта AFN, курс 1 USD = 66.2 AFN"],
        ["Светлая тема", "Единая архитектурная светлая тема MS Services (#F7F6F4 / #FFFFFF / #0E0F12 / #B23E25 Vermilion)"],
        ["Ключевые проверки", "13/13 автотестов pytest + E2E Playwright (мобилка 390x844 и десктоп 1440x900)"],
    ]
    story.append(make_table(["Параметр", "Значение"], meta_rows, [52 * mm, CONTENT_W - 52 * mm]))
    story.append(Spacer(1, 4 * mm))

    toc_rows = [
        ["Раздел 01", "Архитектура, сохранение чеков в БД, роли и строгая изоляция точек"],
        ["Раздел 02", "Правила расчёта комиссии и ответы на архитектурные решения (Сканеры, Аудит, Налоги)"],
        ["Раздел 03", "Касса (POS): мобильные фотокарточки, карточка товара, оплата, термочек с комиссией и десктоп"],
        ["Раздел 04", "Аналитика - Обзор: мобильная и десктопная версии, карточка правил комиссии"],
        ["Раздел 05", "Аналитика - Чеки: карточки чеков, фильтр периода С-По, Оплачены / Не оплачены"],
        ["Раздел 06", "Аналитика - Кошелёк (P&amp;L): выручка, закупки, сотрудники, оклады, расходы и итоговый баланс"],
        ["Раздел 07", "Склад: накладные, остатки, автозаказ и 2-режимная накладная с Фотоотчётом"],
        ["Раздел 08", "Аптека / Товары (FEFO, Замены, К заказу + PDF/Excel), Долги (Насия) и Сборка заказов"],
        ["Раздел 09", "Витрина (Storefront MS GO), Курьер, Профиль и Регистрация предприятия"],
        ["Раздел 10", "Полный справочник REST API и таблиц SQLite для разработчиков"],
    ]
    story.append(p("Содержание руководства", S_H2))
    story.append(make_table(["Раздел", "Описание"], toc_rows, [26 * mm, CONTENT_W - 26 * mm]))
    story.append(PageBreak())

    # ================= SECTION 01: ARCHITECTURE, DB & ROLES =================
    story.extend(
        section_header(
            "01",
            "Архитектура, сохранение чеков в БД и изоляция точек",
            "Ответы на базовые вопросы разработчиков: как сохраняются чеки при оплате и как устроены роли.",
        )
    )
    story.append(
        p(
            "<b>1. Сохраняется ли чек в базе данных при оплате?</b><br/>"
            "<b>Да, гарантированно.</b> При нажатии кнопки «Оплатить» в Кассе фронтенд отправляет "
            "POST /api/pos/checkout с уникальным ключом идемпотентности client_receipt_uuid. "
            "Сервер в единой SQLite-транзакции (BEGIN IMMEDIATE): (1) проверяет, не проводился ли уже этот UUID, "
            "(2) списывает остатки товаров в таблице products и партии лекарств по FEFO в medicine_batches, "
            "(3) рассчитывает комиссию платформы (fee_afn и fee_tier), (4) вычисляет SHA-256 хеш чека в цепочке "
            "receipt_hash, (5) вставляет полную запись в таблицу <b>receipts</b> (номер KBL-XX-YYYYYY, все позиции "
            "в items_json, суммы наличных AFN/USD, HesabPay, M-Paisa, Насия, сдача, комиссия, дата), "
            "(6) если есть оплата в долг (nasiya_afn > 0) - увеличивает баланс клиента в nasiya_customers и пишет "
            "проводку в nasiya_ledger, (7) обновляет баланс кошелька точки и счётчик чеков в stores. "
            "Офлайн-чеки хранятся в localStorage (ashna_offline_pos_queue_v1) и после появления сети синхронизируются "
            "через POST /api/pos/sync-offline без дублей.",
            S_BODY,
        )
    )
    story.append(Spacer(1, 2 * mm))
    story.append(
        p(
            "<b>2. Строгая изоляция точек по ролям (_scoped_store_id):</b><br/>"
            "На сервере (app/main.py) для каждой роли, привязанной к конкретной точке (owner, cashier, pharmacist, courier), "
            "вызывается _scoped_store_id(user), который жёстко фиксирует store_id = user.store_id во всех запросах "
            "(/api/bootstrap, /api/cloud/overview, /api/cloud/receipts, /api/cloud/finance, /api/cloud/staff, "
            "/api/pos/*, /api/express/*). Даже если подменить query-параметр ?store_id=3, API вернёт данные только "
            "своей точки, а попытка изменить чужого сотрудника или расход вернёт 403 Forbidden. На фронтенде при "
            "stores.length <= 1 скрыт выпадающий список выбора чужих точек и отображается статичный бейдж точки.",
            S_BODY,
        )
    )
    story.append(Spacer(1, 2 * mm))
    roles_rows = [
        ["operator", "Нет (вся сеть)", "Обзор, Чеки, Кошелёк, Аудит, Налоги, Касса, Витрина, Курьер", "Администратор платформы MS GO, видит все точки"],
        ["owner", "Своя точка", "Касса (старт), Аналитика (Обзор/Чеки/Кошелёк), Витрина, Склад", "Владелец бизнеса. НЕ видит чужие точки и НЕ видит Курьера"],
        ["cashier", "Своя точка", "Касса, Сборка, Товары/Аптека, Насия, Склад", "Линейный кассир. Скрыты закупочные цены wholesale_usd и Аналитика"],
        ["pharmacist", "Своя точка (аптека)", "Аптека (старт), Касса, Сборка, Насия, Склад", "Фармацевт с FEFO-контролем партий и блокировкой просрочки AFDA"],
        ["courier", "Своя точка", "Только раздел Курьер", "Видит только заказы на доставку своей точки"],
        ["agent", "Нет (агент)", "Аналитика (пополнение баланса точек в рамках лимита)", "Полевой агент по приёму оплат и пополнению точек"],
        ["customer / guest", "Выбранная нахия", "Только Витрина (Storefront MS GO)", "Покупатель: каталог, корзина, заказ доставки, 2G Lite / USSD"],
    ]
    story.append(make_table(["Роль", "Привязка к точке", "Доступные разделы", "Назначение и ограничения"], roles_rows, [26 * mm, 28 * mm, 64 * mm, CONTENT_W - 118 * mm]))
    story.append(PageBreak())

    # ================= SECTION 02: COMMISSION RULES & DECISIONS =================
    story.extend(
        section_header(
            "02",
            "Правила расчёта комиссии и чистка раздела «Аналитика»",
            "Как рассчитывается комиссия на каждый чек, почему убрали «Сканеры» и скрыли «Аудит»/«Налоги» на мобильном.",
        )
    )
    comm_rows = [
        ["welcome_free", "Приветственный пакет (500 чеков)", "У точки осталось free_receipts_remaining > 0", "0 AFN", "Первые 500 чеков новой точки бесплатно; счётчик уменьшается на 1 за чек"],
        ["micro_under_50", "Микропокупка", "Бесплатные чеки закончились И сумма чека < 50 AFN", "0.25 AFN", "Фиксированная микрокомиссия на мелкие покупки (лепёшка, вода и т.п.)"],
        ["standard", "Стандартный чек", "Бесплатные чеки закончились И сумма чека >= 50 AFN", "1.50 AFN", "Фиксированная комиссия с покупки независимо от суммы (без % с оборота)"],
    ]
    story.append(
        make_table(
            ["Код (fee_tier)", "Название тарифа", "Условие применения", "Ставка", "Пояснение"],
            comm_rows,
            [27 * mm, 38 * mm, 46 * mm, 18 * mm, CONTENT_W - 129 * mm],
            mono_cols={0, 3},
        )
    )
    story.append(Spacer(1, 3 * mm))
    story.append(
        p(
            "<b>Почему раньше в Аналитике были «Сканеры» и зачем мы их убрали:</b><br/>"
            "В первоначальном ТЗ была заложена аппаратная модель аренды 2D-сканеров штрихкодов XB-8505 "
            "(себестоимость $40, выдача точке под залог 50% = $20 / 1 325 AFN или промо $0, акты приёма-передачи и "
            "возврат в ремонт). Для повседневной работы владельца магазина или аптеки вкладка «Сканеры» создавала "
            "лишний шум, поэтому она <b>полностью удалена из интерфейса Аналитики</b> (на мобильном и десктопе).",
            S_BODY,
        )
    )
    story.append(
        p(
            "<b>Почему «Аудит (SHA-256)» и «Налоги (ARD)» скрыты на мобильном:</b><br/>"
            "Криптоцепочка SHA-256 (проверка целостности журналов чеков) и квартальная налоговая декларация ARD "
            "(4% БРТ / 10% CIT с выгрузкой Excel) - это бухгалтерские отчёты для большого экрана. "
            "На смартфоне (ширина &lt; 700 px) Аналитика показывает только 3 главные рабочие вкладки: "
            "<b>Обзор | Чеки | Кошелёк</b>. На десктопе (1440 px) вкладки <b>Аудит</b> и <b>Налоги</b> остаются доступными.",
            S_BODY,
        )
    )
    story.append(PageBreak())

    # ================= SECTION 03: POS REGISTER (MOBILE + DETAIL + RECEIPT + DESKTOP) =================
    story.extend(
        section_header(
            "03",
            "Касса (POS): фотокарточки, карточка товара, оплата и термочек",
            "Главный экран продаж. Работает как витрина с фотокарточками, быстрым добавлением по «+» и карточкой товара.",
        )
    )
    story.extend(
        screen_block_mobile(
            "3.1. Мобильная Касса (сетка фотокарточек) и карточка товара",
            "01_mobile_pos_photo_cards.png",
            "Мобильная Касса (390x844): фотокарточки, степпер - 1 +, тёмная панель чека",
            "Касса оформлена как быстрый POS-терминал с визуальными фотокарточками товаров (2 колонки на телефоне). "
            "Нажатие на кнопку <b>«+»</b> в правом нижнем углу фото мгновенно добавляет товар в текущий чек с учётом "
            "множителя (x1/x2/x5/x10), не открывая лишних окон, и превращает «+» в тёмный степпер <b>«- 1 +»</b>. "
            "Нажатие на само фото или название товара открывает <b>Карточку товара</b> с крупным фото, ценой, "
            "статусом наличия/Халал/AFDA, описанием и таблицей характеристик (остаток, мин. порог заказа, SKU, штрихкод, "
            "МНН, условия хранения).",
            [
                ["Верхняя полоса (Касса / Сборка / Товары / Насия / Склад)", "Быстрое переключение модулей внутри рабочей области кассира и владельца.", "state posTab"],
                ["Сканер - демо", "Выпадающее меню тестовых штрихкодов (весовой товар, GS1 аптека, просрочка AFDA, HesabPay QR, Quick-SKU) + звук + выпечка партии.", "POST /api/pos/scan"],
                ["Онлайн / Офлайн", "Переключатель офлайн-режима DABS: при отключении сети чеки копятся в локальной очереди и затем синхронизируются одной кнопкой.", "POST /api/pos/sync-offline"],
                ["Поиск / Штрихкод + лупа", "Мгновенная фильтрация товаров по названию/артикулу/МНН или обработка скана по Enter.", "Локальный фильтр / /api/pos/scan"],
                ["Тёмная панель «Текущий чек» + «К оплате»", "Показывает сумму и число позиций. Кнопка «К оплате» открывает полноэкранный чек с выбором оплаты.", "Открывает экран оплаты"],
                ["Множители x1 / x2 / x5 / x10", "Задают количество единиц, которое добавится за одно нажатие на «+». После добавления сбрасывается в x1.", "state qtyMult"],
                ["Товары | Клавиатура", "Переключает экран между фотокарточками и цифровой клавиатурой для ручного ввода штрихкода.", "state posMode"],
                ["Все товары | В чеке | Мало", "Операционные фильтры без лишних категорий (Bakery/Hot Food убраны): все позиции, только добавленные в чек или позиции с остатком <= min_stock_qty.", "Фильтр products"],
                ["Кнопка «+» и степпер «- qty +» на фото", "Быстрое добавление/уменьшение количества товара в чеке без открытия карточки товара.", "addProductToCart / handleDecrementProduct"],
                ["Тап по фото / названию -> Карточка товара", "Открывает модалку товара (фото, описание, остаток, мин. порог, SKU, штрихкод, степпер и кнопка «Добавить в чек»).", "Modal detailProduct"],
                ["Нижняя плашка «Чек»", "Дублирует доступ к корзине при прокрутке каталога вниз. Автоматически скрывается, когда открыта карточка товара.", "openCart()"],
            ],
            extra_shot="02_mobile_pos_product_detail.png",
            extra_caption="Карточка товара: фото, описание, остаток, SKU и кнопка «Добавить в чек»",
        )
    )
    story.append(PageBreak())

    story.extend(
        screen_block_mobile(
            "3.2. Оплата и Термочек 58/80 мм (с комиссией с покупки и статусом оплаты)",
            "03_mobile_pos_checkout_receipt.png",
            "Термочек MS GO: статус «Оплачен», блок «Комиссия с покупки», QR-код возврата",
            "После нажатия <b>«Оплатить»</b> чек сохраняется в БД (таблица receipts) и сразу открывается модальное окно "
            "термочека 58/80 мм. В шапке чека выводится бренд <b>MS GO</b>, название и адрес точки, ИНН (TIN), "
            "порядковый номер <b>KBL-01-000004</b> и цветной бейдж статуса оплаты (<b>Оплачен</b> / <b>В долг · Насия</b> / "
            "<b>Частично оплачен</b>). Ниже списка позиций и итоговой суммы расположен выделенный блок "
            "<b>«Комиссия с покупки»</b> с точной суммой комиссии и применённым правилом тарифа "
            "(например, <i>Стандартный чек (>= 50 ؋): 1.50 ؋</i>).",
            [
                ["Бейдж статуса оплаты", "Зелёный «Оплачен» (если nasiya_afn = 0), красный «В долг · Насия» (если вся сумма в долг), жёлтый «Частично оплачен».", "receipts.nasiya_afn"],
                ["Блок «Комиссия с покупки»", "Показывает точную комиссию (0 / 0.25 / 1.50 AFN) и формулу применённого тарифа (commission_rule_label).", "receipts.fee_afn, fee_tier"],
                ["QR-код + Цепочка SHA-256", "QR-код вида RECEIPT:KBL-01-000004 позволяет отсканировать чек для быстрого просмотра/возврата; хеш защищает чек от подмены.", "receipts.prev_hash, receipt_hash"],
                ["Копировать для WhatsApp", "Копирует текстовую версию чека (товары, итог, статус, комиссия, хеш) в буфер обмена для отправки клиенту.", "navigator.clipboard"],
                ["Печать 80мм", "Запускает системную печать с @media print стилями под термопринтер 58/80 мм.", "window.print()"],
            ],
        )
    )

    story.extend(
        screen_block_desktop(
            "3.3. Касса на десктопе (1440x900) и новый бренд MS GO",
            "17_desktop_pos_msgo.png",
            "Десктопная Касса MS GO: логотип MS GO в сайдбаре, статичный бейдж одной точки, 3 колонки фотокарточек и живой чек справа",
            "На широком экране слева расположена сворачиваемая боковая навигация с новой эмблемой <b>MS GO</b> "
            "(геометрия Rub el Hizb + горная M + вермильоновый бейдж <b>GO</b>). У владельца точки скрыт раздел "
            "«Курьер» и нет выпадающего списка чужих точек - в верхней панели показана только его точка. "
            "Справа закреплена колонка активного чека с выбором способа оплаты (Наличные / QR-код / В долг / Разделить), "
            "быстрыми купюрами (Без сдачи, 100, 500, 1 000 AFN), кнопкой «Оплатить» и раскрывающимся списком "
            "<b>«Последние чеки»</b> (каждая строка показывает статус оплаты и комиссию).",
            [
                ["Логотип MS GO (верх сайдбара)", "Сворачивает/разворачивает левое меню; край сайдбара также тянется мышью.", "localStorage sidebar"],
                ["Бейдж точки (верхняя панель)", "Для владельца/кассира - статичное название их точки; для оператора сети - выпадающий список всех точек.", "stores.length > 1"],
                ["Переключатель языка (Рус / دری / پښتو / EN)", "Мгновенно переводит весь интерфейс и включает RTL для Дари и Пушту.", "web/i18n.js"],
                ["Вкладки оплаты (Наличные / QR-код / В долг / Разделить)", "Позволяют принять наличные AFN, USD, HesabPay QR, записать в Насия (с проверкой лимита) или разбить сумму на несколько каналов.", "POST /api/pos/checkout"],
                ["Кнопка «Оплатить»", "Финализирует продажу, сохраняет чек в БД, списывает остатки и открывает термочек.", "POST /api/pos/checkout -> receipts"],
                ["Последние чеки (раскрываемый список)", "Показывает последние 8 чеков точки со статусом оплаты и комиссией; клик открывает термочек.", "GET /api/pos/receipts"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 04: ANALYTICS - OVERVIEW =================
    story.extend(
        section_header(
            "04",
            "Аналитика - Обзор и блок «Правила расчёта комиссии»",
            "На мобильном доступны только 3 вкладки (Обзор | Чеки | Кошелёк). На десктопе добавлены Аудит и Налоги. «Сканеры» удалены везде.",
        )
    )
    story.extend(
        screen_block_mobile(
            "4.1. Мобильный Обзор Аналитики",
            "04_mobile_analytics_overview.png",
            "Мобильная Аналитика: только 3 вкладки (Обзор, Чеки, Кошелёк), KPI 2x2 и карточка «Правила расчёта комиссии»",
            "При открытии Аналитики на телефоне владелец видит ровно 3 вкладки: <b>Обзор</b>, <b>Чеки</b>, <b>Кошелёк</b>. "
            "Ни «Сканеров», ни «Аудита (SHA-256)», ни «Налогов (ARD)» на мобильном экране нет. "
            "Четыре KPI-карточки отображают общую выручку, начисленную комиссию платформы, число проведённых чеков и "
            "статус точки. Сразу под KPI выведена прозрачная карточка <b>«Правила расчёта комиссии»</b> со всеми "
            "тремя тарифами (0 AFN / 0.25 AFN / 1.50 AFN), а ниже - графики «Окупаемость» / «Масштаб» и выручка по точкам.",
            [
                ["Вкладки Обзор | Чеки | Кошелёк", "Переключение между сводкой, реестром карточек чеков и финансовым Кошельком P&L.", "CloudOperatorView.jsx"],
                ["4 карточки KPI (сетка 2x2)", "Общая выручка, Комиссия платформы, Проведено чеков, Точки (счётчик онлайн).", "GET /api/cloud/overview"],
                ["Блок «Правила расчёта комиссии»", "Подгружает commission_rules с бэкенда и наглядно объясняет все 3 тарифа без процента с оборота.", "overview.commission_rules"],
                ["Переключатель графиков Окупаемость | Масштаб", "SVG-графики прогноза окупаемости 30 дней и масштабирования сети.", "overview.unit_economics"],
            ],
        )
    )
    story.extend(
        screen_block_desktop(
            "4.2. Десктопный Обзор Аналитики (с вкладками Аудит и Налоги)",
            "20_desktop_analytics_overview.png",
            "Десктопная Аналитика: 5 вкладок (Обзор, Чеки, Кошелёк, Аудит, Налоги) - без Сканеров",
            "На десктопе (> 700 px) рядом с Обзором, Чеками и Кошельком доступны бухгалтерские вкладки "
            "<b>Аудит</b> (проверка целостности SHA-256 цепочки GET /api/cloud/hash-audit + журнал отмен void_scans) и "
            "<b>Налоги</b> (квартальный расчёт ARD 4% БРТ + 10% CIT с выгрузкой Excel GET /api/cloud/tax-report.xlsx).",
            [
                ["Вкладка «Аудит» (только десктоп)", "Проверка целостности хеш-цепи чеков SHA-256 и просмотр событий отмен / блокировок просрочки AFDA.", "GET /api/cloud/hash-audit"],
                ["Вкладка «Налоги» (только десктоп)", "Квартальный налоговый отчёт ARD по ставкам БРТ (0% / 0.3% / 4%) и CIT 10% + кнопка скачивания Excel (.xlsx).", "GET /api/cloud/tax-report(.xlsx)"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 05: ANALYTICS - RECEIPTS =================
    story.extend(
        section_header(
            "05",
            "Аналитика - Чеки (карточки, период С-По, Оплачены / Не оплачены)",
            "Все чеки из базы данных в виде карточек с фильтром по датам, фильтром статуса оплаты и комиссией на каждой карточке.",
        )
    )
    story.extend(
        screen_block_mobile(
            "5.1. Мобильный экран «Чеки»: фильтры периода, статус оплаты и карточки чеков",
            "05_mobile_analytics_receipts_all.png",
            "Фильтры «Сегодня / 7 дней / 30 дней / Все», даты С-По, «Все / Оплачены / Не оплачены» и сводка",
            "Вкладка <b>«Чеки»</b> (CloudReceiptsTab.jsx) загружает все чеки точки напрямую из таблицы receipts через "
            "<b>GET /api/cloud/receipts</b>. Пользователь может выбрать быстрый период одной кнопкой "
            "(<b>Сегодня</b>, <b>7 дней</b>, <b>30 дней</b>, <b>Все</b>) либо задать произвольный диапазон дат "
            "<b>С ... По ...</b>, а также отфильтровать чеки по статусу оплаты: <b>Все</b>, <b>Оплачены</b> или "
            "<b>Не оплачены</b> (чеки в долг Насия и частично оплаченные). Под фильтрами выводится сводка за выбранный "
            "период и сами карточки чеков с блоком <b>«Комиссия с покупки»</b>.",
            [
                ["Быстрые пресеты (Сегодня / 7 дней / 30 дней / Все)", "Автоматически заполняют поля date_from / date_to по кабульскому времени (Asia/Kabul) и перезапрашивают API.", "GET /api/cloud/receipts?date_from=&date_to="],
                ["Поля дат «С» и «По»", "Произвольный календарный период от даты до даты; фильтрация выполняется на сервере по дате создания чека.", "substr(created_at,1,10) BETWEEN"],
                ["Фильтр «Все | Оплачены | Не оплачены»", "Разделяет полностью оплаченные чеки (nasiya_afn = 0) и неоплаченные/долговые чеки Насия (nasiya_afn > 0).", "payment_status=all|paid|unpaid"],
                ["Поле поиска", "Ищет по номеру чека (KBL-01-...), названию товара внутри чека или имени клиента Насия.", "q=..."],
                ["Сводка за период (5 карточек)", "Показывает точные итоги по отфильтрованным чекам: количество (оплач./долг), Общая сумма, Оплачено, Не оплачено (долг), Комиссия за период.", "response.summary"],
                ["Спойлер «Правила расчёта комиссии»", "Клик раскрывает полную памятку по тарифам 0 / 0.25 / 1.50 AFN прямо над карточками.", "response.commission_rules"],
                ["Карточка чека (нажатие)", "Показывает номер, дату, статус оплаты, общую сумму, долг и клиента Насия, блок «Комиссия с покупки: X AFN + тариф», список позиций и способы оплаты. Клик открывает полный термочек для печати/WhatsApp.", "ThermalReceiptModal"],
            ],
            extra_shot="05b_mobile_analytics_receipts_cards.png",
            extra_caption="Карточки чеков на мобильном: статус, сумма, долг и блок комиссии",
        )
    )
    story.extend(
        screen_block_desktop(
            "5.2. Десктопный реестр карточек чеков (3 колонки)",
            "18_desktop_analytics_receipts.png",
            "Десктоп «Чеки»: 3-колоночная сетка карточек чеков с бейджами «Оплачен» / «Не оплачен · Насия» и комиссией",
            "На десктопе карточки выстраиваются в 3 колонки: наглядно видны оплаченные чеки (зелёный бейдж «Оплачен») "
            "и неоплаченные чеки в долг (красный бейдж «Не оплачен · Насия», сумма долга и имя клиента). "
            "На каждой карточке выделена строка <b>Комиссия с покупки</b> и применённое правило расчёта.",
            [
                ["Кнопка «Не оплачены» (проверено на мобильном и десктопе)", "Оставляет в списке только долговые и частично оплаченные чеки (например, KBL-01-000003 на 270 AFN клиента Устод Насир Махмуди).", "payment_status=unpaid"],
                ["Клик по любой карточке чека", "Открывает полный термочек с детализацией позиций, комиссией, QR-кодом и кнопками «Копировать для WhatsApp» / «Печать 80мм».", "selectedReceipt -> Modal"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 06: ANALYTICS - WALLET (P&L, STAFF & EXPENSES) =================
    story.extend(
        section_header(
            "06",
            "Аналитика - Кошелёк (выручка, закупки, сотрудники, ЗП, расходы и итог)",
            "Полностью переработанный финансовый модуль точки (CloudWalletTab.jsx + GET /api/cloud/finance).",
        )
    )
    story.extend(
        screen_block_mobile(
            "6.1. Мобильный Кошелёк: P&L баланс, сотрудники и журнал расходов",
            "07_mobile_analytics_wallet_pnl.png",
            "Кошелёк P&L: 4 карточки итогов + подвкладка «Сотрудники»",
            "Кошелёк перестроен в полноценный финансовый пульт владельца точки за выбранный период (Сегодня / 7 дней / "
            "30 дней / Все или даты С-По). Четыре главные карточки показывают: <b>1) Общая выручка</b> (с разбивкой "
            "Оплачено / В долг), <b>2) Закупки (склад)</b> по накладным из stock_transfers, <b>3) ЗП и расходы "
            "сотрудников</b> (разбивка на ЗП/авансы и прочие расходы), <b>4) Итоговый баланс (прибыль)</b> = "
            "<i>Оплаченная выручка - Закупки - Расходы/ЗП - Комиссия</i> (зелёная рамка при плюсе, вермильоновая при минусе).",
            [
                ["Фильтр периода (Сегодня / 7 дн / 30 дн / Все + даты С-По)", "Пересчитывает выручку, закупки, комиссию, журнал расходов и итоговый баланс строго за выбранные даты.", "GET /api/cloud/finance?date_from=&date_to="],
                ["4 карточки P&L (Выручка / Закупки / ЗП и расходы / Итог)", "Показывают кассовый финансовый результат точки по формуле: Оплач. выручка - Закупки - Расходы/ЗП - Комиссия.", "finance.summary"],
                ["Подвкладка «Сотрудники»", "Список активного персонала точки с должностью, телефоном, ежемесячным окладом и суммарным ФОТ (Фонд оплаты труда / мес).", "staff_members"],
                ["Кнопка «+ Добавить сотрудника»", "Открывает форму создания сотрудника: ФИО, должность, телефон, ежемесячный оклад (AFN).", "POST /api/cloud/staff"],
                ["Кнопка «Выплатить ЗП / Расход» на карточке сотрудника", "Открывает форму записи расхода с уже предвыбранным сотрудником и категорией «Зарплата».", "POST /api/cloud/staff-expenses"],
                ["Кнопки «Изменить» / «Удалить» на карточке сотрудника", "Редактирование оклада/должности или деактивация (мягкое удаление active=0 без потери истории выплат).", "PATCH / DELETE /api/cloud/staff/{id}"],
                ["Подвкладка «Расходы» + «+ Записать расход / ЗП»", "Журнал всех выплат и хозяйственных расходов по категориям: Зарплата, Аванс, Премия, Транспорт, Аренда/Коммунальные, Прочее. Есть кнопка удаления ошибочной записи.", "POST / DELETE /api/cloud/staff-expenses"],
                ["Подвкладка «Платформа»", "Вторичный блок технического баланса комиссий MS GO и лимита полевого агента (кнопка «+ Пополнить»).", "POST /api/cloud/wallets/{id}/topup"],
            ],
            extra_shot="08_mobile_analytics_wallet_expenses.png",
            extra_caption="Журнал выплат и расходов с категориями (Зарплата, Аванс, Транспорт, Аренда)",
        )
    )
    story.extend(
        screen_block_desktop(
            "6.2. Десктопный Кошелёк: P&L в 4 колонки + карточки сотрудников",
            "19_desktop_analytics_wallet.png",
            "Десктоп «Кошелёк»: 4 KPI-карточки в ряд, подвкладки Сотрудники / Расходы / Платформа и карточки персонала",
            "На десктопе все 4 финансовые метрики (Выручка, Закупки, ЗП и расходы, Итоговый баланс) выстраиваются в "
            "одну линию, а ниже отображаются карточки сотрудников точки с быстрой кнопкой «Выплатить ЗП / Расход».",
            [
                ["Карточка сотрудника (десктоп)", "Отображает имя, должность, телефон, оклад в месяц и 3 действия: «Выплатить ЗП / Расход», «Изменить», «Удалить».", "staff_members"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 07: WAREHOUSE =================
    story.extend(
        section_header(
            "07",
            "Склад: накладные, остатки, автозаказ и Фотоотчёт (покупка на месте)",
            "Полнофункциональный складской модуль (TransfersPanel.jsx): 3 вкладки, многопозиционные накладные и фотоотчёт.",
        )
    )
    story.extend(
        screen_block_mobile(
            "7.1. Экран «Склад» и 2-режимная «Новая накладная» (с Фотоотчётом)",
            "09_mobile_warehouse_invoices.png",
            "Склад: 4 кликабельных KPI (2x2), вкладки Накладные / Остатки / К заказу",
            "Склад разделён на 3 вкладки: <b>Накладные</b> (приход, фотоотчёты, перемещения), <b>Остатки</b> (редактирование "
            "цен, текущего остатка и минимального порога min_stock_qty, кнопка «+ Новый товар») и <b>К заказу</b> "
            "(автосписок дефицитных позиций с выгрузкой в PDF и Excel). Все 4 KPI-плитки кликабельны и сразу "
            "открывают нужную вкладку/фильтр. Кнопка <b>«+ Новая накладная»</b> открывает конструктор с 2 режимами: "
            "<b>Обычная накладная</b> и <b>Фотоотчёт (покупка на месте)</b>.",
            [
                ["KPI-плитки 2x2 (Накладных / Товаров / К заказу / В пути)", "Клик по плитке мгновенно открывает соответствующую вкладку или фильтр (например, «К заказу» -> список дефицита).", "Переключение mainTab / filter"],
                ["+ Новая накладная -> Обычная накладная", "Приход от поставщика (сразу пополняет остатки) или Перемещение в точку (статус «В пути» до приёмки). Поддерживает много товаров в одной накладной.", "POST /api/pos/transfers"],
                ["+ Новая накладная -> Фотоотчёт (покупка на месте)", "Позволяет сфотографировать бумажный чек (камера capture=environment -> сохраняется в /api/uploads/) и сразу добавить купленные товары в базу склада.", "POST /api/pos/transfers (photo_report)"],
                ["Поиск товара в накладной + «+ Создать новый товар»", "Сначала ищет среди уже сохранённых товаров склада; если товара нет - позволяет создать новый прямо внутри накладной (с ценой и минимумом на складе).", "stock_transfers + products"],
                ["Вкладка «Остатки» -> «+ Новый товар» / «Изменить»", "Создание нового товара с указанием «Минимум на складе» (min_stock_qty) и редактирование существующих остатков/порогов.", "POST/PATCH /api/pos/products"],
                ["Кнопка «Принять» на накладной «В пути»", "Подтверждает приёмку перемещения и автоматически прибавляет количество к остаткам точки.", "POST /api/pos/transfers/{id}/confirm-scan"],
            ],
            extra_shot="10_mobile_warehouse_photo_invoice.png",
            extra_caption="Модалка «Новая накладная»: режим «Фотоотчёт (покупка на месте)»",
        )
    )
    story.append(PageBreak())

    # ================= SECTION 08: PHARMACY, REORDER, NASIYA, PICK =================
    story.extend(
        section_header(
            "08",
            "Аптека / Товары (FEFO, Замены, К заказу), Насия и Сборка заказов",
            "Адаптивный 3-й модуль в зависимости от типа предприятия, учёт долгов Насия и сборка экспресс-заказов.",
        )
    )
    story.extend(
        screen_block_mobile(
            "8.1. Аптека / Товары (FEFO, Замены, К заказу + PDF/Excel) и Долги (Насия)",
            "11_mobile_pharmacy_fefo.png",
            "Аптека (фармацевт): 4 KPI (Активные партии, Скоро истекают, Просрочены, К заказу)",
            "Для предприятия типа <b>Аптека</b> 3-я вкладка называется <b>«Аптека»</b> (иконка креста) и включает "
            "контроль партий по сроку годности FEFO, жёсткую блокировку просрочки AFDA, вкладку <b>«Замены»</b> "
            "(подбор аналогов по действующему веществу МНН, переименована для понятности) и вкладку <b>«К заказу»</b> "
            "(автоматический список всех позиций, где остаток &lt;= минимуму на складе, с ручным редактированием "
            "количества и выгрузкой в <b>PDF</b> и <b>Excel .xlsx</b>). Для не-аптек (супермаркет, хозтовары, магазин) "
            "3-я вкладка автоматически меняет иконку и название на <b>«Товары»</b>.",
            [
                ["4 KPI Аптеки (Активные партии / Скоро / Просрочены / К заказу)", "Все 4 плитки кликабельны и фильтруют партии или сразу открывают страницу формирования заказа поставщику.", "GET /api/pos/pharmacy/fefo"],
                ["Проверить штрихкод", "Проверяет GS1 DataMatrix: валидную партию пропускает, просроченную жёстко блокирует и пишет в журнал аудита.", "POST /api/pos/scan"],
                ["Вкладка «Замены»", "Показывает доступные аналоги препарата по действующему веществу (МНН / INN), отсортированные по цене.", "GET /api/pos/pharmacy/substitutes"],
                ["Вкладка «К заказу» -> «Скачать PDF» / «Скачать Excel»", "Автоматически включает товары с stock_qty <= min_stock_qty; позволяет вручную менять кол-во, добавлять товары и выгружать заказ в PDF или .xlsx.", "GET /api/pos/reorder + POST /api/pos/reorder/export.xlsx"],
                ["Раздел «Насия» (справа): «+ Новый клиент» / «Погасить»", "Ведёт реестр соседей с кредитным лимитом, текущим долгом и журналом всех покупок в долг и погашений.", "GET/POST /api/pos/nasiya, /repay"],
            ],
            extra_shot="12_mobile_nasiya.png",
            extra_caption="Долги (Насия): клиенты, лимиты, остаток долга и быстрое погашение",
        )
    )

    story.extend(
        screen_block_mobile(
            "8.2. Сборка заказов (Express Pick)",
            "13_mobile_express_pick.png",
            "Сборка заказов: очередь онлайн-заказов с Витрины, пломба Халал, выдача сдачи курьеру",
            "Когда покупатель оформляет доставку на Витрине или через USSD *580#, заказ попадает в очередь «Сборка». "
            "Сборщик проверяет позиции, наклеивает пломбу Халал (например, #882) и передаёт заказ курьеру вместе "
            "с рассчитанной сдачей.",
            [
                ["Фильтр статусов (Ожидают / Готовы / Все)", "Фильтрует заказы по этапу комплектации.", "GET /api/express/orders"],
                ["Кнопка «Собрать и выдать курьеру»", "Фиксирует сборку позиций, назначает пломбу Халал, рассчитывает сдачу курьеру и переводит статус в ready_for_courier.", "POST /api/express/orders/{id}/pick"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 09: STOREFRONT, COURIER & PROFILE =================
    story.extend(
        section_header(
            "09",
            "Витрина (Storefront MS GO), Курьер, Профиль и Регистрация бизнеса",
            "Покупательский интерфейс, рабочее место курьера, смена аккаунтов и регистрация нового предприятия.",
        )
    )
    story.extend(
        screen_block_mobile(
            "9.1. Витрина покупателя (MS GO) и Экран Курьера",
            "14_mobile_storefront.png",
            "Витрина MS GO: адрес доставки по нахиям Кабула, категории, фотокарточки с «+»",
            "<b>Витрина</b> - публичный магазин быстрой доставки MS GO с выбором района (нахии Кабула), поиском, "
            "фильтрами (Халал, AFDA, до 150 AFN, Избранное), фотокарточками, режимом 2G Lite (&lt; 15 КБ трафика) и "
            "симулятором USSD *580#. <b>Курьер</b> (справа) - изолированный экран доставщика: показывает только заказы "
            "своей точки с ориентиром, суммой наличных/сдачи и кнопкой перехода на следующий этап доставки.",
            [
                ["Адрес / Нахия (верх Витрины)", "Открывает карту/выбор нахии Кабула, текстовый ориентир, флаг «Оставить у ворот» и время ETA.", "KabulAddressModal"],
                ["Категории и Фильтры Витрины", "Фильтруют каталог по категориям, Халал, AFDA, цене и избранному.", "GET /api/express/catalog"],
                ["Кнопка «+» / «- qty +» и корзина", "Добавление товаров и оформление заказа с расчётом бесплатной доставки (от 350 AFN) и сдачи курьеру.", "POST /api/express/orders"],
                ["Курьер: пошаговая кнопка действия", "Последовательно переводит заказ: «Начать доставку» (en_route) -> «У ворот» (at_gate) -> «Доставлено» (delivered) -> «Сдать кассу» (completed).", "POST /api/express/orders/{id}/courier-status"],
            ],
            extra_shot="15_mobile_courier.png",
            extra_caption="Курьер: активные заказы своей точки, ориентир и пошаговый статус",
        )
    )

    story.extend(
        screen_block_mobile(
            "9.2. Профиль («Ещё»), Переключение ролей и Регистрация предприятия",
            "16_mobile_profile_register.png",
            "Экран «Ещё / Профиль»: аккаунт, язык (RU/EN/FA/PS), смена роли и «Зарегистрировать предприятие»",
            "В разделе <b>«Ещё»</b> (или по клику на профиль на десктопе) пользователь управляет языком интерфейса "
            "(RU / EN / FA / PS с автоматическим RTL), может переключить демо-роль для тестирования, включить 2G Lite / "
            "USSD или нажать <b>«Зарегистрировать предприятие»</b> для создания новой торговой точки (Аптека, Супермаркет, "
            "Магазин у дома, Хозтовары/Стройматериалы, Пекарня/Кафе, Оптовый склад) с немедленной адаптацией иконок.",
            [
                ["Язык (Рус / EN / دری / پښتو)", "Переводит весь UI (включая Кассу, Аналитику, Чеки, Кошелёк и Склад) и переключает направление текста LTR/RTL.", "localStorage ashna_lang"],
                ["Зарегистрировать предприятие", "Создаёт нового владельца + точку выбранного типа (store_type) с изоляцией данных и автоматически подстраивает 3-ю иконку («Аптека» vs «Товары»).", "POST /api/auth/register"],
                ["Сменить пользователя (демо-роли)", "Мгновенный вход под любой ролью с автоматической перезагрузкой /api/bootstrap под нужную точку и сбросом чужого кеша.", "POST /api/auth/login"],
                ["Выйти", "Очищает токен авторизации и возвращает в гостевой режим Витрины.", "POST /api/auth/logout"],
            ],
        )
    )
    story.append(PageBreak())

    # ================= SECTION 10: DEVELOPER API & DB REFERENCE =================
    story.extend(
        section_header(
            "10",
            "Полный справочник REST API и таблиц SQLite для разработчиков",
            "Контракты бэкенда (app/main.py, app/services.py, app/db.py) для интеграции, отладки и расширения MS GO.",
        )
    )
    api_rows = [
        ["POST", "/api/auth/login", "email, password / quick_switch", "Вход и выдача Bearer-токена (таблица sessions)"],
        ["POST", "/api/auth/register", "store_name, store_type, name, email, password, nahia", "Регистрация нового предприятия (store + owner) с изоляцией"],
        ["GET", "/api/bootstrap", "store_id, lite=0|1", "Стартовые данные (stores, products, orders, nahias). Для owner/staff жёстко 1 точка"],
        ["POST", "/api/pos/scan", "store_id, code", "Умный скан: EAN-13, весовой 20..29, GS1 DataMatrix (AFDA), HesabPay QR, чек QR, Master-каталог"],
        ["POST", "/api/pos/checkout", "store_id, client_receipt_uuid, items, payments, nasiya_customer_id", "Идемпотентная оплата -> сохранение чека в receipts + комиссия + SHA-256 + списание остатков"],
        ["POST", "/api/pos/sync-offline", "store_id, receipts[]", "Пакетная синхронизация офлайн-чеков без дублей"],
        ["GET", "/api/pos/receipts", "store_id, limit", "Последние чеки точки (с commission_rule_label, paid_afn, unpaid_afn, payment_status)"],
        ["GET / POST / PATCH", "/api/pos/products", "name_ru, price_afn, stock_qty, min_stock_qty, unit", "Каталог точки, создание и редактирование товаров и порога автозаказа"],
        ["GET / POST", "/api/pos/reorder(.xlsx)", "store_id, items, lang", "Автосписок дефицитных товаров (stock <= min_stock) и экспорт заказа в Excel"],
        ["GET / POST", "/api/pos/transfers", "invoice_type (purchase|transfer|photo_report), receipt_photo_data, items[]", "Накладные, многопозиционный приход, фотоотчёт с загрузкой фото чека (/api/uploads/)"],
        ["GET", "/api/pos/pharmacy/fefo", "store_id", "Партии лекарств по FEFO, просрочка и счётчик «К заказу»"],
        ["GET", "/api/pos/pharmacy/substitutes", "store_id, inn", "Поиск замен/аналогов лекарств по МНН"],
        ["GET / POST", "/api/pos/nasiya(/repay)", "store_id, customer_id, amount_afn", "Реестр долгов Насия, выдача и погашение долга"],
        ["GET", "/api/cloud/overview", "Bearer token", "Сводка Аналитики (выручка, комиссия, чеки, точки, commission_rules) - строго по своей точке"],
        ["GET", "/api/cloud/receipts", "store_id, date_from, date_to, payment_status, q", "Все чеки карточками с фильтром периода С-По, Оплачены/Не оплачены, сводкой и комиссией"],
        ["GET", "/api/cloud/finance", "store_id, date_from, date_to", "Кошелёк P&L: выручка, закупки, ЗП/расходы, чистая прибыль, staff[], expenses[]"],
        ["POST / PATCH / DELETE", "/api/cloud/staff", "full_name, role_title, phone, monthly_salary_afn", "Управление сотрудниками точки и их окладами (изоляция по store_id)"],
        ["POST / DELETE", "/api/cloud/staff-expenses", "staff_id, category, amount_afn, note, expense_date", "Запись и удаление выплат ЗП, авансов, премий и хозяйственных расходов"],
        ["GET", "/api/cloud/hash-audit", "store_id", "Проверка целостности SHA-256 цепочки чеков (десктоп)"],
        ["GET", "/api/cloud/tax-report(.xlsx)", "store_id, quarter", "Квартальный налоговый расчёт ARD 4% БРТ + 10% CIT и выгрузка Excel (десктоп)"],
        ["GET / POST", "/api/express/catalog, /orders", "store_id, nahia, items, address", "Витрина MS GO, оформление доставки, сборка (/pick), статусы курьера (/courier-status)"],
    ]
    story.append(
        make_table(
            ["Метод", "Endpoint", "Ключевые параметры", "Назначение и поведение"],
            api_rows,
            [22 * mm, 50 * mm, 46 * mm, CONTENT_W - 118 * mm],
            mono_cols={0, 1, 2},
        )
    )
    story.append(Spacer(1, 4 * mm))

    db_rows = [
        ["stores", "Торговые точки (тип бизнеса, баланс кошелька, пакет 500 чеков, счётчик seq, last_receipt_hash)"],
        ["users / sessions", "Пользователи с ролями, привязкой store_id и активными Bearer-сессиями"],
        ["products / medicine_batches", "Товары точки (фото, цена, stock_qty, min_stock_qty) и аптечные партии FEFO с датой годности"],
        ["receipts", "Все проведённые чеки (номер, позиции JSON, способы оплаты, nasiya_afn, fee_afn, fee_tier, SHA-256)"],
        ["nasiya_customers / nasiya_ledger", "Клиенты в долг Насия, кредитные лимиты, текущие остатки и история проводок"],
        ["stock_transfers", "Складские накладные (transfer / purchase / photo_report), сумма закупки и ссылка на фото чека"],
        ["staff_members / staff_expenses", "Сотрудники точки (оклады) и журнал выплат ЗП, авансов, премий и хозяйственных расходов"],
        ["express_orders / void_scans", "Онлайн-заказы доставки с Витрины и журнал отмен/блокировок просрочки AFDA"],
    ]
    story.append(p("Основные таблицы SQLite (app/db.py, автоматическая миграция _ensure_migrations)", S_H2))
    story.append(make_table(["Таблица", "Назначение и хранимые данные"], db_rows, [52 * mm, CONTENT_W - 52 * mm], mono_cols={0}))

    doc.build(story, onFirstPage=draw_header_footer, onLaterPages=draw_header_footer)
    OUT_ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(OUT_DOCS, OUT_ARTIFACT)
    print(f"PDF generated: {OUT_DOCS} ({OUT_DOCS.stat().st_size} bytes)")
    print(f"PDF copied to artifact: {OUT_ARTIFACT}")


if __name__ == "__main__":
    build_pdf()
