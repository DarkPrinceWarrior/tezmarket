"""FastAPI application for Ashna POS (XB-8505), Ashna Express & Ashna Cloud."""

import base64
from contextlib import asynccontextmanager, closing
from datetime import datetime, timedelta
import json
import math
import os
import re
import secrets
import sqlite3
import time
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response as RawResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import services as svc
from .db import (
    GENESIS_HASH,
    PKR_1000_RATE_AFN,
    ROOT,
    USD_RATE_AFN,
    connect,
    ensure_initialized,
    get_uploads_dir,
    normalize_digits,
    now_kabul,
    now_utc,
    password_hash,
    password_matches,
    record,
    records,
    round_afn,
    round_qty,
    today_kabul,
    token_digest,
    transaction,
)
from .xlsx_export import build_reorder_xlsx, build_tax_report_xlsx

COOKIE_NAME = "ashna_session"
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes")
SESSION_TTL = 60 * 60 * 24 * 7

CATEGORIES = [
    {"id": "bakery", "name_ru": "Пекарня и тандыр", "name_fa": "نانوایی و تنور", "name_ps": "نانوايي او تندور", "name_en": "Bakery & Tandoor", "tone": "warm"},
    {"id": "hot_food", "name_ru": "Горячая еда 65°C", "name_fa": "غذای گرم ۶۵°C", "name_ps": "ګرم خواړه ۶۵°C", "name_en": "Hot Food 65°C", "tone": "pomegranate"},
    {"id": "grocery", "name_ru": "Продукты и чай", "name_fa": "خواروبار و چای", "name_ps": "خوراکي توکي او چای", "name_en": "Grocery & Tea", "tone": "emerald"},
    {"id": "fruits", "name_ru": "Фрукты и орехи", "name_fa": "میوه و چهارمغز", "name_ps": "مېوې او وچې مېوې", "name_en": "Fruits & Nuts", "tone": "warm"},
    {"id": "dairy_meat", "name_ru": "Молочное и мясо", "name_fa": "لبنیات و گوشت حلال", "name_ps": "لبنیات او حلال غوښه", "name_en": "Dairy & Halal Meat", "tone": "sky"},
    {"id": "pharmacy", "name_ru": "Аптека AFDA", "name_fa": "دواخانه AFDA", "name_ps": "د AFDA درملتون", "name_en": "AFDA Pharmacy", "tone": "emerald"},
]

STORIES = [
    {
        "id": "st-naan",
        "title_ru": "Горячий наан 65 °C из тандыра",
        "title_fa": "نان داغ ۶۵°C از تنور",
        "title_ps": "د تندور ګرمه ډوډۍ ۶۵°C",
        "title_en": "Hot Tandoor Naan 65 °C",
        "badge": "15 мин",
        "tone": "warm",
        "image_url": "/media/naan.jpg",
        "category": "bakery",
    },
    {
        "id": "st-afda",
        "title_ru": "Аптека AFDA · без просрочки",
        "title_fa": "دواخانه AFDA · تضمین تاریخ",
        "title_ps": "AFDA درملتون · له تاریخ تېر نه",
        "title_en": "AFDA Pharmacy · Zero Expiry",
        "badge": "AFDA",
        "tone": "emerald",
        "image_url": "/media/dairy.jpg",
        "category": "pharmacy",
    },
    {
        "id": "st-pomegranate",
        "title_ru": "Свежий гранат Кандагара",
        "title_fa": "انار تازه قندهار",
        "title_ps": "د کندهار تازه انار",
        "title_en": "Fresh Kandahar Pomegranates",
        "badge": "Хит",
        "tone": "pomegranate",
        "image_url": "/media/pomegranate.jpg",
        "category": "fruits",
    },
    {
        "id": "st-combo",
        "title_ru": "Кабули Палау за 18 мин",
        "title_fa": "قابلی پلو در ۱۸ دقیقه",
        "title_ps": "قابلي پلاو په ۱۸ دقیقو کې",
        "title_en": "Kabuli Pulao in 18 min",
        "badge": "65 °C",
        "tone": "sky",
        "image_url": "/media/pulao.jpg",
        "category": "hot_food",
    },
]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    with closing(connect()) as db:
        ensure_initialized(db)
    yield


app = FastAPI(title="Ashna POS & Ashna Express", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(svc.RuleViolation)
async def handle_rule_violation(_request: Request, exc: svc.RuleViolation):
    return JSONResponse({"detail": exc.message}, status_code=exc.status)


@app.exception_handler(sqlite3.IntegrityError)
async def handle_integrity_error(_request: Request, _exc: sqlite3.IntegrityError):
    return JSONResponse({"detail": "Конфликт данных: запись уже существует"}, status_code=409)


def get_db():
    with closing(connect()) as db:
        ensure_initialized(db)
        yield db


DB = Annotated[sqlite3.Connection, Depends(get_db)]


def _extract_token(request: Request) -> str:
    auth = request.headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return request.cookies.get(COOKIE_NAME, "")


def resolve_optional_user(request: Request, db: DB) -> dict:
    token = _extract_token(request)
    if token:
        row = record(
            db,
            """SELECT u.id, u.email, u.name, u.role, u.store_id, u.agent_deposit_limit_afn,
                      u.agent_balance_used_afn, u.phone, u.title_ru, u.title_fa, u.title_ps, u.title_en
               FROM sessions s JOIN users u ON u.id=s.user_id
               WHERE s.token_hash=? AND s.expires_at>? AND u.active=1""",
            (token_digest(token), int(time.time())),
        )
        if row:
            return {**row, "authenticated": True}
    return {
        "id": None,
        "email": "guest@ashna.af",
        "name": "Гость Кабула",
        "role": "guest",
        "store_id": 1,
        "agent_deposit_limit_afn": 0.0,
        "agent_balance_used_afn": 0.0,
        "phone": "",
        "title_ru": "Покупатель (Гость)",
        "title_fa": "مهمان",
        "title_ps": "مېلمه",
        "title_en": "Guest",
        "authenticated": False,
    }


OptionalUser = Annotated[dict, Depends(resolve_optional_user)]


def _forbid_roles(user: dict, *blocked_roles: str):
    if user.get("authenticated") and user.get("role") in blocked_roles:
        raise HTTPException(403, "Недостаточно прав для этого действия")


def _scoped_store_id(user: dict) -> int | None:
    """Return the user's mandatory store_id for single-store roles (owner, cashier, pharmacist, courier).
    Platform-wide roles (operator, agent) and shoppers (customer, guest) return None.
    """
    if (
        user.get("authenticated")
        and user.get("role") in ("owner", "cashier", "pharmacist", "courier")
        and user.get("store_id")
    ):
        return int(user["store_id"])
    return None


class LoginBody(BaseModel):
    email: str
    password: str = ""
    quick_switch: bool = False


class RegisterBody(BaseModel):
    name: str
    email: str
    password: str = "Ashna!2026"
    phone: str = "+93700000000"
    store_name: str
    store_type: str = "retail"
    nahia: str = "Shahr-e-Naw"
    address: str = ""


class ProductCreateBody(BaseModel):
    store_id: int = 1
    name_ru: str
    name_en: str = ""
    name_fa: str = ""
    name_ps: str = ""
    barcode: str = ""
    category: str = "general"
    price_afn: float
    wholesale_usd: float = 0.0
    unit: str = "unit"
    stock_qty: float = 0.0
    min_stock_qty: float = 5.0
    inn_generic: str = ""
    batch_no: str = ""
    expiry_date: str = ""


class ProductPatchBody(BaseModel):
    name_ru: str | None = None
    category: str | None = None
    price_afn: float | None = None
    wholesale_usd: float | None = None
    unit: str | None = None
    stock_qty: float | None = None
    min_stock_qty: float | None = None


class ReorderExportBody(BaseModel):
    store_id: int = 1
    items: list[dict[str, Any]] = Field(default_factory=list)
    lang: str = "ru"


class ScanBody(BaseModel):
    store_id: int = 1
    code: str


class QuickSkuBody(BaseModel):
    store_id: int = 1
    barcode: str
    price_afn: float
    stock_qty: float = 20.0
    min_stock_qty: float = 5.0
    name_ru: str = ""
    name_fa: str = ""
    name_ps: str = ""
    name_en: str = ""
    category: str = ""
    unit: str = ""


class CheckoutBody(BaseModel):
    store_id: int = 1
    client_receipt_uuid: str = ""
    sale_channel: str = "pos"
    items: list[dict[str, Any]]
    payments: dict[str, Any] = Field(default_factory=dict)
    nasiya_customer_id: int | None = None
    created_at: str | None = None


class SyncOfflineBody(BaseModel):
    store_id: int = 1
    receipts: list[dict[str, Any]]


class VoidScanBody(BaseModel):
    store_id: int = 1
    barcode: str = ""
    product_name: str = ""
    price_afn: float = 0.0
    reason: str = "voided_before_sale"


class BakeBatchBody(BaseModel):
    store_id: int = 1
    product_id: int | None = None
    qty: float = 40.0
    flour_kg: float | None = None


class ExpressOrderBody(BaseModel):
    store_id: int = 1
    customer_name: str = "Покупатель Кабула"
    customer_phone: str = "+93700000000"
    nahia: str = "Shahr-e-Naw"
    gps_lat: float | None = None
    gps_lng: float | None = None
    landmark_text: str = ""
    voice_note_duration_sec: int = 0
    leave_at_gate: bool = True
    call_on_arrival: bool = True
    pickup: bool = False
    payment_method: str = "cash_afn"
    cash_tendered_afn: float = 0.0
    cash_tendered_usd: float = 0.0
    items: list[dict[str, Any]]


class PickOrderBody(BaseModel):
    scanned_barcodes: list[str] = Field(default_factory=list)
    halal_seal_code: str = ""


class CourierStatusBody(BaseModel):
    action: str


class UssdBody(BaseModel):
    session_id: str = "ussd-default"
    phone: str = "+93700998877"
    input: str = ""
    nahia: str = "Shahr-e-Naw"


class NasiyaCreateBody(BaseModel):
    store_id: int = 1
    name: str
    phone: str
    nahia: str = "Shahr-e-Naw"
    credit_limit_afn: float = 5000.0


class NasiyaRepayBody(BaseModel):
    amount_afn: float
    note: str = "Погашение долга Насия"


class TransferCreateBody(BaseModel):
    invoice_type: str = "transfer"  # 'transfer' | 'purchase' | 'photo_report'
    from_location: str = "Оптовый склад Мандави"
    supplier_name: str = ""
    to_store_id: int = 1
    items: list[dict[str, Any]] = Field(default_factory=list)
    total_afn: float = 0.0
    notes: str = ""
    receipt_photo_data: str = ""


class TransferConfirmBody(BaseModel):
    scanned_items: list[dict[str, Any]] = Field(default_factory=list)


class ScannerAssignBody(BaseModel):
    scanner_id: int | str | None = None
    serial_no: str = ""
    store_id: int
    deposit_mode: str = "deposit_50"


class ScannerReturnBody(BaseModel):
    condition: str = "intact"
    repair_cost_usd: float = 0.0


class WalletTopupBody(BaseModel):
    method: str = "hesabpay"
    amount_afn: float
    reference: str = ""


class StaffCreateBody(BaseModel):
    store_id: int | None = None
    full_name: str
    role_title: str = ""
    phone: str = ""
    monthly_salary_afn: float = 0.0
    hired_at: str = ""
    notes: str = ""


class StaffPatchBody(BaseModel):
    full_name: str | None = None
    role_title: str | None = None
    phone: str | None = None
    monthly_salary_afn: float | None = None
    hired_at: str | None = None
    notes: str | None = None
    active: int | None = None


class StaffExpenseCreateBody(BaseModel):
    store_id: int | None = None
    staff_id: int | None = None
    category: str = "salary"
    amount_afn: float
    note: str = ""
    expense_date: str = ""


# ---------------------------------------------------------------------------
# 1. Health & Auth
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "ashna-pos-express",
        "timezone": "Asia/Kabul",
        "usd_rate_afn": USD_RATE_AFN,
        "pkr_1000_rate_afn": PKR_1000_RATE_AFN,
    }


@app.get("/api/auth/demo-users")
def demo_users(db: DB):
    rows = records(
        db,
        """SELECT id, email, name, role, store_id, agent_deposit_limit_afn,
                  agent_balance_used_afn, phone, title_ru, title_fa, title_ps, title_en
           FROM users WHERE active=1 ORDER BY id""",
    )
    return {"users": rows, "demo_password_hint": "Ashna!2026"}


@app.post("/api/auth/login")
def login(body: LoginBody, response: Response, db: DB):
    email = body.email.strip().lower()
    u = record(db, "SELECT * FROM users WHERE email=? AND active=1", (email,))
    if not u:
        raise HTTPException(401, "Пользователь не найден")
    if not body.quick_switch and not password_matches(body.password, u["password_hash"]):
        raise HTTPException(401, "Неверный пароль")

    token = secrets.token_urlsafe(32)
    with transaction(db):
        db.execute("DELETE FROM sessions WHERE expires_at<=?", (int(time.time()),))
        db.execute(
            "INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?,?,?)",
            (token_digest(token), u["id"], int(time.time()) + SESSION_TTL),
        )
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_TTL,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )
    user_pub = {k: v for k, v in u.items() if k != "password_hash"}
    user_pub["authenticated"] = True
    return {"token": token, "user": user_pub}


@app.post("/api/auth/register")
def register_enterprise(body: RegisterBody, response: Response, db: DB):
    allowed_types = {
        "pharmacy", "supermarket", "minimarket", "darkstore",
        "retail", "hardware", "bakery_cafe", "wholesale",
    }
    store_type = (body.store_type or "retail").strip().lower()
    if store_type not in allowed_types:
        raise HTTPException(400, "Неизвестный тип предприятия")

    name = body.name.strip()
    email = body.email.strip().lower()
    store_name = body.store_name.strip()
    if not name or not email or not store_name:
        raise HTTPException(400, "Заполните имя, email и название предприятия")
    if len(body.password or "") < 4:
        raise HTTPException(400, "Пароль должен содержать минимум 4 символа")

    exists = record(db, "SELECT id FROM users WHERE email=?", (email,))
    if exists:
        raise HTTPException(409, "Пользователь с таким email уже зарегистрирован")

    role_for_type = "pharmacist" if store_type == "pharmacy" else "owner"
    title_map = {
        "pharmacy": ("Владелец аптеки", "مالک دواخانه", "د درملتون څښتن", "Pharmacy Owner"),
        "supermarket": ("Владелец супермаркета", "مالک سوپرمارکت", "د سوپرمارکیټ څښتن", "Supermarket Owner"),
        "minimarket": ("Владелец магазина", "مالک دوکان", "د هټۍ څښتن", "Store Owner"),
        "retail": ("Владелец розничной точки", "مالک فروشگاه", "د پلورنځي څښتن", "Retail Owner"),
        "hardware": ("Владелец хозтоваров", "مالک فروشگاه ابزار", "د وسایلو پلورنځی", "Hardware Store Owner"),
        "bakery_cafe": ("Владелец пекарни / кафе", "مالک نانوایی / کافه", "د نانوايي څښتن", "Bakery / Cafe Owner"),
        "wholesale": ("Владелец оптового склада", "مالک گدام عمده", "د عمده ګودام څښتن", "Wholesale Owner"),
        "darkstore": ("Владелец точки доставки", "مالک فروشگاه اکسپرس", "د چټک پلورنځي څښتن", "Express Store Owner"),
    }
    t_ru, t_fa, t_ps, t_en = title_map.get(store_type, title_map["retail"])
    code_prefix = store_type[:2].upper()
    store_code = f"KBL-{code_prefix}-{int(time.time()) % 100000}"

    starter_by_type = {
        "pharmacy": [
            ("PHM-101", "8901234567801", "Амоксициллин 500 мг (3 блистера)", "آموکسی‌سیلین ۵۰۰", "آموکسی‌سیلین ۵۰۰", "Amoxicillin 500mg", "pharmacy", 120.0, 1.0, "pack", 3, "Amoxicillin", 8.0, 15.0),
            ("PHM-102", "8901234567825", "Парацетамол 500 мг (2 блистера)", "پاراستامول ۵۰۰", "پاراسیټامول ۵۰۰", "Paracetamol 500mg", "pharmacy", 65.0, 0.5, "pack", 2, "Paracetamol", 22.0, 10.0),
            ("PHM-103", "8901234567849", "Азитромицин 500 мг (1 блистер)", "ازیترومایسین ۵۰۰", "ازیترومایسین ۵۰۰", "Azithromycin 500mg", "pharmacy", 160.0, 1.4, "pack", 1, "Azithromycin", 6.0, 12.0),
        ],
        "hardware": [
            ("HRD-101", "4609000100011", "LED лампа 12W E27", "لامپ ال‌ای‌دی ۱۲ وات", "۱۲ واټه LED ګروپ", "LED Bulb 12W E27", "hardware", 95.0, 0.9, "unit", 1, "", 18.0, 10.0),
            ("HRD-102", "4609000100028", "Изолента ПВХ 20м", "تیپ برق ۲۰ متر", "د برېښنا ټیپ ۲۰م", "Electrical Tape 20m", "hardware", 45.0, 0.4, "unit", 1, "", 5.0, 12.0),
            ("HRD-103", "4609000100035", "Набор отверток 6 шт.", "ست پیچ‌کش ۶ عددی", "د پیچکشو سیټ ۶ عدده", "Screwdriver Set 6pc", "hardware", 340.0, 3.2, "pack", 1, "", 9.0, 6.0),
        ],
        "bakery_cafe": [
            ("BAK-101", "4609000200010", "Наан тандырный горячий", "نان تنوری داغ", "ګرمه تندوري ډوډۍ", "Hot Tandoor Naan", "bakery", 30.0, 0.25, "unit", 1, "", 40.0, 15.0),
            ("BAK-102", "4609000200027", "Чай зелёный с кардамоном", "چای سبز هل‌دار", "شین چای له هیل سره", "Cardamom Green Tea", "beverages", 80.0, 0.7, "unit", 1, "", 12.0, 15.0),
        ],
    }
    default_starters = [
        ("GEN-101", "4609000300019", "Чай чёрный 25 пакетиков", "چای سیاه ۲۵ عددی", "تور چای ۲۵ پاکټه", "Black Tea 25 bags", "grocery", 90.0, 0.85, "pack", 1, "", 14.0, 10.0),
        ("GEN-102", "4609000300026", "Вода питьевая 1.5 л", "آب آشامیدنی ۱.۵ لیتر", "د څښلو اوبه ۱.۵ ل", "Drinking Water 1.5L", "beverages", 25.0, 0.2, "unit", 1, "", 8.0, 20.0),
        ("GEN-103", "4609000300033", "Стиральный порошок 1 кг", "پودر لباسشویی ۱ کیلو", "د کالو مینځلو پوډر ۱ کیلو", "Laundry Detergent 1kg", "household", 145.0, 1.4, "pack", 1, "", 5.0, 10.0),
    ]
    starters = starter_by_type.get(store_type, default_starters)

    with transaction(db):
        cur_s = db.execute(
            """INSERT INTO stores(
                code, name, name_fa, name_ps, name_en, store_type, nahia, address,
                tin, annual_turnover_afn, brt_tier, eta_minutes, wallet_balance_afn,
                free_receipts_remaining, express_enabled, usd_rate_afn, pkr_1000_rate_afn,
                last_receipt_hash, receipt_seq, online_status
            ) VALUES(?,?,?,?,?,?,?,?, '', 0, 'exempt_2m', 20, 100.0, 500, 1, ?, ?, ?, 0, 'online')""",
            (
                store_code, store_name, store_name, store_name, store_name,
                store_type, body.nahia or "Shahr-e-Naw",
                body.address.strip() or (body.nahia or "Kabul"),
                USD_RATE_AFN, PKR_1000_RATE_AFN, GENESIS_HASH,
            ),
        )
        store_id = cur_s.lastrowid

        for idx, st in enumerate(starters, 1):
            sku, bc, n_ru, n_fa, n_ps, n_en, cat, price, wh_usd, unit, blist, inn, qty, min_qty = st
            cur_p = db.execute(
                """INSERT INTO products(
                    store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                    price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
                    halal_certified, image_url, stock_qty, min_stock_qty, is_featured, active
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,'/media/tea.jpg',?,?,1,1)""",
                (
                    store_id, f"S{store_id}-{sku}", f"{bc}{store_id % 10}",
                    n_ru, n_fa, n_ps, n_en, cat, price, wh_usd, unit, blist, inn, qty, min_qty,
                ),
            )
            if store_type == "pharmacy":
                exp_str = (now_kabul().date() + timedelta(days=20 if idx == 1 else 240)).strftime("%Y-%m-%d")
                db.execute(
                    """INSERT INTO medicine_batches(
                        store_id, product_id, gtin, batch_no, expiry_date, gs1_code, qty_packs, is_expired_flag
                    ) VALUES(?,?,?,?,?,?,?,0)""",
                    (
                        store_id, cur_p.lastrowid, f"0{bc}", f"B{store_id}{idx:02d}",
                        exp_str, f"010{bc}1727060110B{store_id}{idx:02d}", qty,
                    ),
                )

        pw_h = password_hash(body.password)
        cur_u = db.execute(
            """INSERT INTO users(
                email, name, role, password_hash, store_id, agent_deposit_limit_afn,
                agent_balance_used_afn, phone, title_ru, title_fa, title_ps, title_en, active
            ) VALUES(?,?,?,?,?,0,0,?,?,?,?,?,1)""",
            (email, name, role_for_type, pw_h, store_id, body.phone or "+93700000000", t_ru, t_fa, t_ps, t_en),
        )
        user_id = cur_u.lastrowid
        token = secrets.token_urlsafe(32)
        db.execute(
            "INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?,?,?)",
            (token_digest(token), user_id, int(time.time()) + SESSION_TTL),
        )
        u = record(db, "SELECT * FROM users WHERE id=?", (user_id,))
        store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))

    response.set_cookie(
        COOKIE_NAME, token, max_age=SESSION_TTL, httponly=True,
        secure=COOKIE_SECURE, samesite="lax", path="/",
    )
    user_pub = {k: v for k, v in u.items() if k != "password_hash"}
    user_pub["authenticated"] = True
    return {"token": token, "user": user_pub, "store": store}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response, db: DB):
    token = _extract_token(request)
    if token:
        with transaction(db):
            db.execute("DELETE FROM sessions WHERE token_hash=?", (token_digest(token),))
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")
    return {"ok": True}


@app.get("/api/auth/me")
def auth_me(user: OptionalUser):
    return {"user": user, "authenticated": user.get("authenticated", False)}


# ---------------------------------------------------------------------------
# 2. Bootstrap & Express & USSD
# ---------------------------------------------------------------------------

@app.get("/api/bootstrap")
def bootstrap(db: DB, user: OptionalUser, store_id: int = 1, lite: int = 0):
    role = user.get("role", "guest")
    scoped_sid = _scoped_store_id(user)
    effective_sid = scoped_sid or store_id
    store = record(db, "SELECT * FROM stores WHERE id=?", (effective_sid,))
    if not store:
        store = record(db, "SELECT * FROM stores ORDER BY id LIMIT 1")
    active_sid = store["id"]

    if lite:
        prods_raw = records(
            db,
            """SELECT id, name_ru, name_fa, name_ps, name_en, category,
                      price_afn, unit, blisters_per_pack, halal_certified,
                      thermobox_temp_c, stock_qty, barcode
               FROM products WHERE store_id=? AND active=1 ORDER BY is_featured DESC, id ASC""",
            (active_sid,),
        )
        prods = [
            {k: v for k, v in p.items() if v is not None and not (k == "blisters_per_pack" and v == 1)}
            for p in prods_raw
        ]
        nahias = records(
            db,
            "SELECT slug, name_ru, name_fa, name_ps, name_en FROM nahias ORDER BY id",
        )
        compact_cats = [{k: v for k, v in c.items() if k != "tone"} for c in CATEGORIES]
        compact_store = {
            "id": store["id"],
            "name": store["name"],
            "name_fa": store["name_fa"],
            "nahia": store["nahia"],
            "eta_minutes": store["eta_minutes"],
            "express_enabled": store["express_enabled"],
        }
        payload = {
            "lite_mode": True,
            "payload_bytes": 0,
            "active_store": compact_store,
            "categories": compact_cats,
            "nahias": nahias,
            "products": prods,
            "free_delivery_threshold_afn": 350.0,
            "usd_rate_afn": USD_RATE_AFN,
        }
        raw_len = len(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        payload["payload_bytes"] = raw_len + len(str(raw_len)) - 1
        return RawResponse(
            content=json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
            media_type="application/json",
        )

    stores_list = [store] if scoped_sid else records(db, "SELECT * FROM stores ORDER BY id")
    nahias_raw = records(db, "SELECT * FROM nahias ORDER BY id")
    nahias = [{**n, "landmarks": json.loads(n["landmarks_json"])} for n in nahias_raw]
    prods_raw = records(
        db,
        "SELECT * FROM products WHERE store_id=? AND active=1 ORDER BY is_featured DESC, id ASC",
        (active_sid,),
    )
    prods = [svc.sanitize_product(p, role) for p in prods_raw]
    orders_raw = records(
        db,
        "SELECT * FROM express_orders WHERE store_id=? ORDER BY id DESC LIMIT 20",
        (active_sid,),
    )
    orders = [{**o, "items": json.loads(o["items_json"])} for o in orders_raw]

    payload = {
        "lite_mode": False,
        "payload_bytes": 0,
        "user": user,
        "stores": stores_list,
        "active_store": store,
        "nahias": nahias,
        "categories": CATEGORIES,
        "stories": STORIES,
        "products": prods,
        "orders": orders,
        "free_delivery_threshold_afn": 350.0,
        "usd_rate_afn": USD_RATE_AFN,
        "pkr_1000_rate_afn": PKR_1000_RATE_AFN,
    }
    raw_len = len(json.dumps(payload, ensure_ascii=False).encode("utf-8"))
    payload["payload_bytes"] = raw_len + len(str(raw_len)) - 1
    return RawResponse(
        content=json.dumps(payload, ensure_ascii=False),
        media_type="application/json",
    )


@app.get("/api/express/catalog")
def express_catalog(
    db: DB,
    user: OptionalUser,
    store_id: int | None = None,
    nahia: str = "",
    category: str = "",
    q: str = "",
    lite: int = 0,
):
    role = user.get("role", "guest")
    scoped_sid = _scoped_store_id(user)
    resolved_store = None
    if scoped_sid:
        resolved_store = record(db, "SELECT * FROM stores WHERE id=?", (scoped_sid,))
    elif store_id:
        resolved_store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    elif nahia:
        n = record(db, "SELECT * FROM nahias WHERE slug=?", (nahia,))
        if n:
            resolved_store = record(db, "SELECT * FROM stores WHERE id=?", (n["default_store_id"],))
    if not resolved_store:
        resolved_store = record(db, "SELECT * FROM stores ORDER BY id LIMIT 1")

    sid = resolved_store["id"]
    prods_raw = records(
        db,
        "SELECT * FROM products WHERE store_id=? AND active=1 ORDER BY is_featured DESC, id ASC",
        (sid,),
    )
    query_norm = normalize_digits(q.strip()).lower()
    filtered = []
    for p in prods_raw:
        if category and p["category"] != category:
            continue
        if query_norm:
            hay = " ".join([
                p["name_ru"], p["name_fa"], p["name_ps"], p["name_en"],
                p["inn_generic"], p["barcode"], p["sku"],
            ]).lower()
            if query_norm not in hay:
                continue
        item = svc.sanitize_product(p, role)
        if lite:
            item.pop("image_url", None)
        filtered.append(item)

    return {
        "stories": [] if lite else STORIES,
        "categories": CATEGORIES,
        "products": filtered,
        "nearest_store": resolved_store,
        "eta_minutes": resolved_store["eta_minutes"],
        "free_delivery_threshold_afn": 350.0,
        "lite_mode": bool(lite),
    }


@app.post("/api/express/orders")
def express_create_order(body: ExpressOrderBody, db: DB, user: OptionalUser):
    with transaction(db):
        order = svc.create_express_order(db, body.model_dump(), user_id=user.get("id"))
    return {"order": order}


@app.get("/api/express/orders")
def express_list_orders(db: DB, user: OptionalUser, store_id: int | None = None, status: str = ""):
    scoped_sid = _scoped_store_id(user)
    effective_sid = scoped_sid or store_id
    sql = "SELECT * FROM express_orders WHERE 1=1"
    args: list[Any] = []
    if effective_sid:
        sql += " AND store_id=?"
        args.append(effective_sid)
    if status:
        sql += " AND status=?"
        args.append(status)
    sql += " ORDER BY id DESC LIMIT 50"
    rows = records(db, sql, tuple(args))
    return {"orders": [{**r, "items": json.loads(r["items_json"])} for r in rows]}


@app.get("/api/express/orders/{order_id}")
def express_get_order(order_id: int, db: DB):
    row = record(db, "SELECT * FROM express_orders WHERE id=?", (order_id,))
    if not row:
        raise HTTPException(404, "Заказ не найден")
    row["items"] = json.loads(row["items_json"])
    store = record(db, "SELECT id, name, name_fa, eta_minutes, nahia FROM stores WHERE id=?", (row["store_id"],))
    return {"order": row, "store": store}


@app.post("/api/express/orders/{order_id}/pick")
def express_pick_order(order_id: int, body: PickOrderBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    with transaction(db):
        res = svc.pick_express_order(db, order_id, body.model_dump(), user_id=user.get("id"))
    return res


@app.post("/api/express/orders/{order_id}/courier-status")
def express_courier_status(order_id: int, body: CourierStatusBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    with transaction(db):
        order = svc.advance_courier_status(db, order_id, body.action)
    return {"order": order}


@app.post("/api/express/ussd")
def express_ussd(body: UssdBody, db: DB):
    with transaction(db):
        res = svc.handle_ussd(db, body.model_dump())
    return res


# ---------------------------------------------------------------------------
# 3. POS, XB-8505 Scanner, AFDA Pharmacy, Nasiya & Stock Transfers
# ---------------------------------------------------------------------------

@app.get("/api/pos/products")
def pos_products(db: DB, user: OptionalUser, store_id: int = 1):
    role = user.get("role", "guest")
    effective_sid = _scoped_store_id(user) or store_id
    rows = records(db, "SELECT * FROM products WHERE store_id=? AND active=1 ORDER BY id", (effective_sid,))
    return {"products": [svc.sanitize_product(r, role) for r in rows]}


@app.post("/api/pos/products")
def pos_product_create(body: ProductCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    role = user.get("role", "guest")
    target_sid = _scoped_store_id(user) or body.store_id
    store = record(db, "SELECT * FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")
    name_ru = body.name_ru.strip()
    if not name_ru:
        raise HTTPException(400, "Название товара обязательно")
    if body.price_afn <= 0:
        raise HTTPException(400, "Цена продажи должна быть больше 0")

    barcode = normalize_digits((body.barcode or "").strip())
    if not barcode:
        barcode = f"20{target_sid:02d}{int(time.time() * 10) % 1000000000:09d}"
    sku = f"S{target_sid}-P-{barcode[-6:]}"
    valid_cats = {
        "general", "bakery", "hot_food", "grocery", "fruits", "dairy_meat",
        "pharmacy", "beverages", "household", "hardware", "electronics",
    }
    category = body.category if body.category in valid_cats else (
        "pharmacy" if store["store_type"] == "pharmacy" else "general"
    )
    unit = body.unit if body.unit in ("unit", "kg", "seer", "pack") else "unit"
    stock_qty = max(0.0, float(body.stock_qty or 0.0))
    min_stock_qty = max(0.0, float(body.min_stock_qty if body.min_stock_qty is not None else 5.0))
    wholesale_usd = float(body.wholesale_usd or round(body.price_afn / USD_RATE_AFN * 0.78, 2))
    name_en = (body.name_en or name_ru).strip()
    name_fa = (body.name_fa or name_ru).strip()
    name_ps = (body.name_ps or name_fa).strip()

    with transaction(db):
        cur = db.execute(
            """INSERT INTO products(
                store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
                halal_certified, image_url, stock_qty, min_stock_qty, is_featured, active
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,1,'/media/tea.jpg',?,?,0,1)""",
            (
                target_sid, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                float(body.price_afn), wholesale_usd, unit, (body.inn_generic or "").strip(),
                stock_qty, min_stock_qty,
            ),
        )
        pid = cur.lastrowid
        if (category == "pharmacy" or store["store_type"] == "pharmacy") and stock_qty > 0:
            exp_date = (body.expiry_date or "").strip() or (now_kabul().date() + timedelta(days=365)).strftime("%Y-%m-%d")
            batch_no = (body.batch_no or "").strip() or f"B{pid:03d}"
            db.execute(
                """INSERT INTO medicine_batches(
                    store_id, product_id, gtin, batch_no, expiry_date, gs1_code, qty_packs, is_expired_flag
                ) VALUES(?,?,?,?,?,?,?,0)""",
                (target_sid, pid, f"0{barcode}", batch_no, exp_date, f"010{barcode}10{batch_no}", stock_qty),
            )
        created = record(db, "SELECT * FROM products WHERE id=?", (pid,))
    return {"product": svc.sanitize_product(created, role)}


@app.patch("/api/pos/products/{product_id}")
def pos_product_patch(product_id: int, body: ProductPatchBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    role = user.get("role", "guest")
    prod = record(db, "SELECT * FROM products WHERE id=?", (product_id,))
    if not prod:
        raise HTTPException(404, "Товар не найден")
    updates = []
    params = []
    if body.name_ru is not None and body.name_ru.strip():
        updates.extend(["name_ru=?", "name_en=CASE WHEN name_en='' THEN ? ELSE name_en END"])
        params.extend([body.name_ru.strip(), body.name_ru.strip()])
    if body.category is not None:
        updates.append("category=?")
        params.append(body.category)
    if body.price_afn is not None and body.price_afn > 0:
        updates.append("price_afn=?")
        params.append(float(body.price_afn))
    if body.wholesale_usd is not None and body.wholesale_usd >= 0:
        updates.append("wholesale_usd=?")
        params.append(float(body.wholesale_usd))
    if body.unit is not None and body.unit in ("unit", "kg", "seer", "pack"):
        updates.append("unit=?")
        params.append(body.unit)
    if body.stock_qty is not None and body.stock_qty >= 0:
        updates.append("stock_qty=?")
        params.append(float(body.stock_qty))
    if body.min_stock_qty is not None and body.min_stock_qty >= 0:
        updates.append("min_stock_qty=?")
        params.append(float(body.min_stock_qty))
    if updates:
        params.append(product_id)
        with transaction(db):
            db.execute(f"UPDATE products SET {', '.join(updates)} WHERE id=?", tuple(params))
    updated = record(db, "SELECT * FROM products WHERE id=?", (product_id,))
    return {"product": svc.sanitize_product(updated, role)}


def _compute_low_stock(db: sqlite3.Connection, store_id: int, role: str = "operator") -> tuple[list[dict], list[dict]]:
    rows = records(
        db,
        "SELECT * FROM products WHERE store_id=? AND active=1 ORDER BY (stock_qty - min_stock_qty) ASC, id ASC",
        (store_id,),
    )
    all_prods = []
    low_items = []
    for r in rows:
        san = svc.sanitize_product(r, role)
        stock = float(r["stock_qty"] or 0)
        min_q = float(r["min_stock_qty"] or 0)
        is_low = stock <= min_q
        suggested = max(1, int(math.ceil(max(min_q * 2.0 - stock, min_q, 1.0)))) if is_low else max(1, int(math.ceil(min_q or 5.0)))
        unit_cost_afn = round_afn(float(r["wholesale_usd"] or 0) * USD_RATE_AFN) or round_afn(float(r["price_afn"] or 0) * 0.78)
        enriched = {
            **san,
            "is_low_stock": is_low,
            "deficit_qty": round_qty(max(0.0, min_q - stock)),
            "suggested_order_qty": suggested,
            "unit_cost_afn": unit_cost_afn,
        }
        all_prods.append(enriched)
        if is_low:
            low_items.append(enriched)
    return low_items, all_prods


@app.get("/api/pos/reorder")
def pos_reorder_list(db: DB, user: OptionalUser, store_id: int = 1):
    role = user.get("role", "guest")
    effective_sid = _scoped_store_id(user) or store_id
    store = record(db, "SELECT * FROM stores WHERE id=?", (effective_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")
    low_items, all_prods = _compute_low_stock(db, effective_sid, role)
    return {
        "store": store,
        "low_stock_count": len(low_items),
        "low_stock_items": low_items,
        "all_products": all_prods,
    }


@app.post("/api/pos/reorder/export.xlsx")
def pos_reorder_export_xlsx(body: ReorderExportBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    effective_sid = _scoped_store_id(user) or body.store_id
    store = record(db, "SELECT * FROM stores WHERE id=?", (effective_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")
    items = body.items
    if not items:
        low_items, _ = _compute_low_stock(db, effective_sid, user.get("role", "operator"))
        items = [
            {
                "sku": p["sku"],
                "barcode": p["barcode"],
                "name": p.get(f"name_{body.lang}") or p["name_ru"],
                "stock_qty": p["stock_qty"],
                "min_stock_qty": p["min_stock_qty"],
                "order_qty": p["suggested_order_qty"],
                "unit": p["unit"],
                "unit_cost_afn": p["unit_cost_afn"],
            }
            for p in low_items
        ]
    stream = build_reorder_xlsx(store, items, lang=body.lang)
    filename = f"tezmarket_order_store{effective_sid}_{now_kabul().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _normalize_iso_date(raw: str, default: str) -> str:
    val = (raw or "").strip()
    if not val:
        return default
    candidate = val[:10]
    try:
        datetime.strptime(candidate, "%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(400, "Некорректная дата (ожидается YYYY-MM-DD)") from exc
    return candidate


@app.get("/api/cloud/receipts")
def cloud_receipts(
    db: DB,
    user: OptionalUser,
    store_id: int | None = None,
    date_from: str = "",
    date_to: str = "",
    payment_status: str = "all",
    q: str = "",
    limit: int = 120,
):
    _forbid_roles(user, "customer", "courier")
    effective_sid = _scoped_store_id(user) or store_id
    df = (date_from or "").strip()
    dt = (date_to or "").strip()
    pstatus = (payment_status or "all").strip().lower()

    sql = """SELECT r.*, s.name AS store_name, s.usd_rate_afn AS store_usd_rate_afn,
                    COALESCE(nc.name, '') AS nasiya_customer_name
             FROM receipts r
             LEFT JOIN stores s ON s.id = r.store_id
             LEFT JOIN nasiya_customers nc ON nc.id = r.nasiya_customer_id
             WHERE 1=1"""
    args: list[Any] = []
    if effective_sid:
        sql += " AND r.store_id=?"
        args.append(effective_sid)
    if df:
        sql += " AND substr(r.created_at, 1, 10) >= ?"
        args.append(df)
    if dt:
        sql += " AND substr(r.created_at, 1, 10) <= ?"
        args.append(dt)
    if pstatus == "paid":
        sql += " AND r.nasiya_afn <= 0.01"
    elif pstatus == "unpaid":
        sql += " AND r.nasiya_afn > 0.01"
    sql += " ORDER BY r.id DESC"

    rows = records(db, sql, tuple(args))
    q_norm = normalize_digits((q or "").strip()).lower()
    matched: list[dict] = []
    for r in rows:
        rate = float(r.pop("store_usd_rate_afn", None) or USD_RATE_AFN)
        item = svc.enrich_receipt(r, usd_rate=rate)
        if pstatus == "partial" and item["payment_status"] != "partial":
            continue
        if q_norm:
            hay = normalize_digits(
                " ".join([
                    str(item.get("receipt_no") or ""),
                    str(item.get("store_name") or ""),
                    str(item.get("nasiya_customer_name") or ""),
                    str(item.get("items_json") or ""),
                ])
            ).lower()
            if q_norm not in hay:
                continue
        matched.append(item)

    safe_limit = max(1, min(int(limit or 120), 500))
    summary = {
        "count": len(matched),
        "paid_count": sum(1 for r in matched if r["payment_status"] == "paid"),
        "unpaid_count": sum(1 for r in matched if r["payment_status"] in ("unpaid", "partial")),
        "total_sum_afn": round_afn(sum(float(r["total_afn"] or 0.0) for r in matched)),
        "paid_sum_afn": round_afn(sum(float(r["paid_afn"] or 0.0) for r in matched)),
        "unpaid_sum_afn": round_afn(sum(float(r["unpaid_afn"] or 0.0) for r in matched)),
        "total_fee_afn": round_afn(sum(float(r["fee_afn"] or 0.0) for r in matched)),
    }
    return {
        "receipts": matched[:safe_limit],
        "summary": summary,
        "commission_rules": svc.COMMISSION_RULES,
    }


@app.get("/api/cloud/finance")
def cloud_finance(
    db: DB,
    user: OptionalUser,
    store_id: int | None = None,
    date_from: str = "",
    date_to: str = "",
):
    _forbid_roles(user, "cashier", "customer", "courier")
    effective_sid = _scoped_store_id(user) or store_id
    df = (date_from or "").strip()
    dt = (date_to or "").strip()

    rec_sql = """SELECT r.*, s.usd_rate_afn AS store_usd_rate_afn
                 FROM receipts r
                 LEFT JOIN stores s ON s.id = r.store_id
                 WHERE 1=1"""
    rec_args: list[Any] = []
    if effective_sid:
        rec_sql += " AND r.store_id=?"
        rec_args.append(effective_sid)
    if df:
        rec_sql += " AND substr(r.created_at, 1, 10) >= ?"
        rec_args.append(df)
    if dt:
        rec_sql += " AND substr(r.created_at, 1, 10) <= ?"
        rec_args.append(dt)
    receipt_rows = records(db, rec_sql, tuple(rec_args))

    total_rev = 0.0
    paid_rev = 0.0
    unpaid_nasiya = 0.0
    total_comm = 0.0
    for r in receipt_rows:
        rate = float(r.pop("store_usd_rate_afn", None) or USD_RATE_AFN)
        pay_info = svc.classify_receipt_payment(r, usd_rate=rate)
        total_rev += float(r["total_afn"] or 0.0)
        paid_rev += pay_info["paid_afn"]
        unpaid_nasiya += pay_info["unpaid_afn"]
        total_comm += float(r["fee_afn"] or 0.0)
    total_revenue_afn = round_afn(total_rev)
    paid_revenue_afn = round_afn(paid_rev)
    unpaid_nasiya_afn = round_afn(unpaid_nasiya)
    total_commission_afn = round_afn(total_comm)

    trf_sql = "SELECT * FROM stock_transfers WHERE 1=1"
    trf_args: list[Any] = []
    if effective_sid:
        trf_sql += " AND to_store_id=?"
        trf_args.append(effective_sid)
    if df:
        trf_sql += " AND substr(created_at, 1, 10) >= ?"
        trf_args.append(df)
    if dt:
        trf_sql += " AND substr(created_at, 1, 10) <= ?"
        trf_args.append(dt)
    transfer_rows = records(db, trf_sql, tuple(trf_args))

    purchases_total = 0.0
    for trf in transfer_rows:
        t_afn = float(trf.get("total_afn") or 0.0)
        if t_afn == 0.0:
            try:
                t_items = json.loads(trf.get("items_json") or "[]")
            except (TypeError, ValueError):
                t_items = []
            t_afn = sum(
                float(it.get("qty") or 0.0) * float(it.get("unit_cost_afn") or 0.0)
                for it in t_items
            )
        purchases_total += t_afn
    total_purchases_afn = round_afn(purchases_total)

    staff_sql = """SELECT sm.*, s.name AS store_name
                   FROM staff_members sm
                   LEFT JOIN stores s ON s.id = sm.store_id
                   WHERE sm.active = 1"""
    staff_args: list[Any] = []
    if effective_sid:
        staff_sql += " AND sm.store_id=?"
        staff_args.append(effective_sid)
    staff_sql += " ORDER BY sm.store_id ASC, sm.id ASC"
    staff_rows = records(db, staff_sql, tuple(staff_args))
    monthly_payroll_afn = round_afn(sum(float(m["monthly_salary_afn"] or 0.0) for m in staff_rows))

    exp_sql = """SELECT se.*, sm.full_name AS staff_name, sm.role_title AS staff_role_title,
                        s.name AS store_name
                 FROM staff_expenses se
                 LEFT JOIN staff_members sm ON sm.id = se.staff_id
                 LEFT JOIN stores s ON s.id = se.store_id
                 WHERE 1=1"""
    exp_args: list[Any] = []
    if effective_sid:
        exp_sql += " AND se.store_id=?"
        exp_args.append(effective_sid)
    if df:
        exp_sql += " AND se.expense_date >= ?"
        exp_args.append(df)
    if dt:
        exp_sql += " AND se.expense_date <= ?"
        exp_args.append(dt)
    exp_sql += " ORDER BY se.expense_date DESC, se.id DESC"
    expense_rows = records(db, exp_sql, tuple(exp_args))

    total_staff_expenses_afn = round_afn(sum(float(e["amount_afn"] or 0.0) for e in expense_rows))
    salary_paid_afn = round_afn(
        sum(float(e["amount_afn"] or 0.0) for e in expense_rows if e["category"] in ("salary", "advance", "bonus"))
    )
    other_expenses_afn = round_afn(
        sum(float(e["amount_afn"] or 0.0) for e in expense_rows if e["category"] in ("transport", "rent_util", "other"))
    )
    net_profit_afn = round_afn(
        paid_revenue_afn - total_purchases_afn - total_staff_expenses_afn - total_commission_afn
    )
    accrual_profit_afn = round_afn(
        total_revenue_afn - total_purchases_afn - total_staff_expenses_afn - total_commission_afn
    )
    if effective_sid:
        wal_row = record(db, "SELECT COALESCE(SUM(wallet_balance_afn), 0) AS bal FROM stores WHERE id=?", (effective_sid,))
    else:
        wal_row = record(db, "SELECT COALESCE(SUM(wallet_balance_afn), 0) AS bal FROM stores")
    platform_wallet_balance_afn = round_afn(float(wal_row["bal"] if wal_row else 0.0))

    return {
        "store_id": effective_sid,
        "date_from": df,
        "date_to": dt,
        "summary": {
            "total_revenue_afn": total_revenue_afn,
            "paid_revenue_afn": paid_revenue_afn,
            "unpaid_nasiya_afn": unpaid_nasiya_afn,
            "receipts_count": len(receipt_rows),
            "total_commission_afn": total_commission_afn,
            "total_purchases_afn": total_purchases_afn,
            "purchases_count": len(transfer_rows),
            "total_staff_expenses_afn": total_staff_expenses_afn,
            "salary_paid_afn": salary_paid_afn,
            "other_expenses_afn": other_expenses_afn,
            "monthly_payroll_afn": monthly_payroll_afn,
            "active_staff_count": len(staff_rows),
            "net_profit_afn": net_profit_afn,
            "accrual_profit_afn": accrual_profit_afn,
            "platform_wallet_balance_afn": platform_wallet_balance_afn,
        },
        "staff": staff_rows,
        "expenses": expense_rows,
        "commission_rules": svc.COMMISSION_RULES,
    }


@app.post("/api/cloud/staff")
def cloud_staff_create(body: StaffCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    scoped_sid = _scoped_store_id(user)
    target_sid = scoped_sid or (body.store_id or 1)
    store = record(db, "SELECT id FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")

    full_name = (body.full_name or "").strip()
    if not full_name:
        raise HTTPException(400, "Укажите ФИО сотрудника")
    salary = round_afn(float(body.monthly_salary_afn or 0.0))
    if salary < 0:
        raise HTTPException(400, "Оклад не может быть отрицательным")
    hired_at = _normalize_iso_date(body.hired_at, today_kabul())
    phone = normalize_digits((body.phone or "").strip())

    with transaction(db):
        cur = db.execute(
            """INSERT INTO staff_members(
                store_id, full_name, role_title, phone, monthly_salary_afn, active, hired_at, notes
            ) VALUES(?,?,?,?,?,1,?,?)""",
            (target_sid, full_name, (body.role_title or "").strip(), phone, salary, hired_at, (body.notes or "").strip()),
        )
        member = record(
            db,
            "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
            (cur.lastrowid,),
        )
    return {"staff": member}


@app.patch("/api/cloud/staff/{staff_id}")
def cloud_staff_patch(staff_id: int, body: StaffPatchBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    member = record(db, "SELECT * FROM staff_members WHERE id=?", (staff_id,))
    if not member:
        raise HTTPException(404, "Сотрудник не найден")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and member["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к сотрудникам своей точки")

    updates: list[str] = []
    params: list[Any] = []
    if body.full_name is not None:
        name = body.full_name.strip()
        if not name:
            raise HTTPException(400, "ФИО сотрудника не может быть пустым")
        updates.append("full_name=?")
        params.append(name)
    if body.role_title is not None:
        updates.append("role_title=?")
        params.append(body.role_title.strip())
    if body.phone is not None:
        updates.append("phone=?")
        params.append(normalize_digits(body.phone.strip()))
    if body.monthly_salary_afn is not None:
        sal = round_afn(float(body.monthly_salary_afn))
        if sal < 0:
            raise HTTPException(400, "Оклад не может быть отрицательным")
        updates.append("monthly_salary_afn=?")
        params.append(sal)
    if body.hired_at is not None and body.hired_at.strip():
        updates.append("hired_at=?")
        params.append(_normalize_iso_date(body.hired_at, member["hired_at"]))
    if body.notes is not None:
        updates.append("notes=?")
        params.append(body.notes.strip())
    if body.active is not None:
        updates.append("active=?")
        params.append(1 if body.active else 0)

    if updates:
        params.append(staff_id)
        with transaction(db):
            db.execute(f"UPDATE staff_members SET {', '.join(updates)} WHERE id=?", tuple(params))

    updated = record(
        db,
        "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
        (staff_id,),
    )
    return {"staff": updated}


@app.delete("/api/cloud/staff/{staff_id}")
def cloud_staff_delete(staff_id: int, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    member = record(db, "SELECT * FROM staff_members WHERE id=?", (staff_id,))
    if not member:
        raise HTTPException(404, "Сотрудник не найден")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and member["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к сотрудникам своей точки")

    with transaction(db):
        db.execute("UPDATE staff_members SET active=0 WHERE id=?", (staff_id,))
        updated = record(
            db,
            "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
            (staff_id,),
        )
    return {"ok": True, "staff": updated}


@app.post("/api/cloud/staff-expenses")
def cloud_staff_expense_create(body: StaffExpenseCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    scoped_sid = _scoped_store_id(user)
    target_sid = scoped_sid or (body.store_id or 1)
    store = record(db, "SELECT id FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")

    category = (body.category or "salary").strip().lower()
    allowed_cats = {"salary", "advance", "bonus", "transport", "rent_util", "other"}
    if category not in allowed_cats:
        raise HTTPException(400, "Допустимые категории: salary, advance, bonus, transport, rent_util, other")

    amount_afn = round_afn(float(body.amount_afn or 0.0))
    if amount_afn <= 0:
        raise HTTPException(400, "Сумма расхода должна быть больше 0")

    staff_id = body.staff_id
    if staff_id is not None:
        member = record(db, "SELECT * FROM staff_members WHERE id=?", (int(staff_id),))
        if not member:
            raise HTTPException(404, "Сотрудник не найден")
        if member["store_id"] != target_sid:
            raise HTTPException(403 if scoped_sid else 400, "Сотрудник принадлежит другой торговой точке")

    expense_date = _normalize_iso_date(body.expense_date, today_kabul())
    created_at = now_utc()

    with transaction(db):
        cur = db.execute(
            """INSERT INTO staff_expenses(
                store_id, staff_id, category, amount_afn, note, expense_date, created_at
            ) VALUES(?,?,?,?,?,?,?)""",
            (target_sid, staff_id, category, amount_afn, (body.note or "").strip(), expense_date, created_at),
        )
        expense = record(
            db,
            """SELECT se.*, sm.full_name AS staff_name, sm.role_title AS staff_role_title,
                      s.name AS store_name
               FROM staff_expenses se
               LEFT JOIN staff_members sm ON sm.id = se.staff_id
               LEFT JOIN stores s ON s.id = se.store_id
               WHERE se.id=?""",
            (cur.lastrowid,),
        )
    return {"expense": expense}


@app.delete("/api/cloud/staff-expenses/{expense_id}")
def cloud_staff_expense_delete(expense_id: int, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    expense = record(db, "SELECT * FROM staff_expenses WHERE id=?", (expense_id,))
    if not expense:
        raise HTTPException(404, "Запись расхода не найдена")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and expense["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к расходам своей точки")

    with transaction(db):
        db.execute("DELETE FROM staff_expenses WHERE id=?", (expense_id,))
    return {"ok": True, "deleted_id": expense_id}


@app.get("/api/uploads/{filename}")
def get_uploaded_file(filename: str):
    safe = os.path.basename(filename)
    if not re.fullmatch(r"[A-Za-z0-9._-]{4,120}", safe):
        raise HTTPException(400, "Invalid filename")
    path = (get_uploads_dir() / safe).resolve()
    if not path.is_file() or not str(path).startswith(str(get_uploads_dir().resolve())):
        raise HTTPException(404, "File not found")
    return FileResponse(path)


@app.get("/api/pos/receipts")
def pos_receipts(db: DB, user: OptionalUser, store_id: int = 1, limit: int = 30):
    effective_sid = _scoped_store_id(user) or store_id
    rows = records(
        db,
        """SELECT r.*, s.name AS store_name, s.usd_rate_afn AS store_usd_rate_afn,
                  COALESCE(nc.name, '') AS nasiya_customer_name
           FROM receipts r
           LEFT JOIN stores s ON s.id = r.store_id
           LEFT JOIN nasiya_customers nc ON nc.id = r.nasiya_customer_id
           WHERE r.store_id=?
           ORDER BY r.seq_no DESC LIMIT ?""",
        (effective_sid, limit),
    )
    enriched = []
    for r in rows:
        rate = float(r.pop("store_usd_rate_afn", None) or USD_RATE_AFN)
        enriched.append(svc.enrich_receipt(r, usd_rate=rate))
    return {"receipts": enriched}


@app.delete("/api/pos/receipts/{receipt_id}")
def pos_delete_receipt(receipt_id: int, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    # Even operators/owners cannot delete finalized hash-chained receipts!
    raise HTTPException(403, "Проведённый чек защищён криптоцепочкой Hash Chain и не может быть удалён")


@app.post("/api/pos/scan")
def pos_scan(body: ScanBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    role = user.get("role", "guest")
    with transaction(db):
        res = svc.scan_barcode(db, body.store_id, body.code, role=role, user_id=user.get("id"))
    return res


@app.post("/api/pos/quick-sku")
def pos_quick_sku(body: QuickSkuBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    role = user.get("role", "guest")
    with transaction(db):
        product = svc.create_quick_sku(db, body.model_dump(), role=role)
    return {"product": product}


@app.post("/api/pos/checkout")
def pos_checkout(body: CheckoutBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    role = user.get("role", "guest")
    with transaction(db):
        res = svc.process_pos_checkout(db, body.model_dump(), user_id=user.get("id"), role=role)
    return res


@app.post("/api/pos/sync-offline")
def pos_sync_offline(body: SyncOfflineBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    role = user.get("role", "guest")
    synced = 0
    duplicates_skipped = 0
    results = []
    with transaction(db):
        for r in body.receipts:
            item_payload = {**r, "store_id": r.get("store_id") or body.store_id, "sale_channel": "offline_sync"}
            res = svc.process_pos_checkout(db, item_payload, user_id=user.get("id"), role=role)
            if res["idempotent_replay"]:
                duplicates_skipped += 1
            else:
                synced += 1
            results.append({
                "client_receipt_uuid": res["receipt"]["client_receipt_uuid"],
                "receipt_no": res["receipt"]["receipt_no"],
                "idempotent_replay": res["idempotent_replay"],
                "fee_afn": res["receipt"]["fee_afn"],
            })
    store = record(db, "SELECT * FROM stores WHERE id=?", (body.store_id,))
    return {
        "synced": synced,
        "duplicates_skipped": duplicates_skipped,
        "results": results,
        "store": store,
    }


@app.post("/api/pos/void-scan")
def pos_void_scan(body: VoidScanBody, db: DB, user: OptionalUser):
    now_iso = now_utc()
    with transaction(db):
        cur = db.execute(
            """INSERT INTO void_scans(store_id, user_id, barcode, product_name, price_afn, reason, created_at)
               VALUES(?,?,?,?,?,?,?)""",
            (body.store_id, user.get("id"), body.barcode, body.product_name, body.price_afn, body.reason, now_iso),
        )
    return {"id": cur.lastrowid, "logged": True, "created_at": now_iso}


@app.post("/api/pos/bake-batch")
def pos_bake_batch(body: BakeBatchBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    with transaction(db):
        target = None
        if body.product_id:
            target = record(db, "SELECT * FROM products WHERE id=? AND store_id=?", (body.product_id, body.store_id))
        if not target:
            target = record(
                db,
                "SELECT * FROM products WHERE store_id=? AND barcode='4601000001011' LIMIT 1",
                (body.store_id,),
            )
        if not target:
            raise HTTPException(404, "Хлебобулочное изделие не найдено")

        flour = record(
            db,
            "SELECT * FROM products WHERE store_id=? AND barcode='4601000001042' LIMIT 1",
            (body.store_id,),
        )
        flour_used = round_qty(body.flour_kg if body.flour_kg is not None else body.qty * 0.2)
        if flour:
            new_flour = round_qty(max(0.0, flour["stock_qty"] - flour_used))
            db.execute("UPDATE products SET stock_qty=? WHERE id=?", (new_flour, flour["id"]))

        now_iso = now_utc()
        new_stock = round_qty(target["stock_qty"] + body.qty)
        db.execute(
            "UPDATE products SET stock_qty=?, fresh_baked_at=?, thermobox_temp_c=65 WHERE id=?",
            (new_stock, now_iso, target["id"]),
        )
        updated_target = record(db, "SELECT * FROM products WHERE id=?", (target["id"],))
        updated_flour = record(db, "SELECT * FROM products WHERE id=?", (flour["id"],)) if flour else None
    return {
        "product": svc.sanitize_product(updated_target, user.get("role", "guest")),
        "flour_deducted_kg": flour_used,
        "flour_product": svc.sanitize_product(updated_flour, user.get("role", "guest")) if updated_flour else None,
        "fresh_baked_at": now_iso,
        "thermobox_temp_c": 65,
    }


@app.get("/api/pos/pharmacy/fefo")
def pos_pharmacy_fefo(db: DB, user: OptionalUser, store_id: int = 3):
    effective_sid = _scoped_store_id(user) or store_id
    today_date = now_kabul().date()
    rows = records(
        db,
        """SELECT mb.*, p.name_ru, p.name_fa, p.name_ps, p.name_en, p.inn_generic,
                  p.dosage, p.form, p.afda_reg_no, p.price_afn, p.blisters_per_pack
           FROM medicine_batches mb
           JOIN products p ON p.id = mb.product_id
           WHERE mb.store_id=? AND mb.qty_packs > 0
           ORDER BY mb.expiry_date ASC, mb.id ASC""",
        (effective_sid,),
    )
    active_fefo = []
    expired_batches = []
    for r in rows:
        exp_d = now_kabul().strptime(r["expiry_date"], "%Y-%m-%d").date()
        days_left = (exp_d - today_date).days
        is_exp = r["is_expired_flag"] == 1 or days_left < 0
        if is_exp:
            bucket = "expired"
        elif days_left <= 30:
            bucket = "30d"
        elif days_left <= 60:
            bucket = "60d"
        elif days_left <= 90:
            bucket = "90d"
        else:
            bucket = "ok"
        item = {**r, "days_to_expiry": days_left, "bucket": bucket, "is_expired": is_exp}
        if is_exp:
            expired_batches.append(item)
        else:
            active_fefo.append(item)

    low_items, _ = _compute_low_stock(db, effective_sid, "operator")
    return {
        "store_id": effective_sid,
        "batches": active_fefo,
        "expired_batches": expired_batches,
        "low_stock_count": len(low_items),
        "low_stock_items": low_items,
    }


@app.get("/api/pos/pharmacy/substitutes")
def pos_pharmacy_substitutes(db: DB, user: OptionalUser, store_id: int = 3, inn: str = ""):
    role = user.get("role", "guest")
    effective_sid = _scoped_store_id(user) or store_id
    clean_inn = inn.strip().lower()
    if not clean_inn:
        rows = records(
            db,
            "SELECT * FROM products WHERE store_id=? AND category='pharmacy' AND active=1 ORDER BY inn_generic, price_afn",
            (effective_sid,),
        )
    else:
        rows = records(
            db,
            """SELECT * FROM products
               WHERE store_id=? AND category='pharmacy' AND active=1 AND LOWER(inn_generic) LIKE ?
               ORDER BY price_afn ASC""",
            (effective_sid, f"%{clean_inn}%"),
        )
    return {
        "store_id": effective_sid,
        "inn": inn,
        "substitutes": [svc.sanitize_product(r, role) for r in rows],
    }


@app.get("/api/pos/nasiya")
def pos_nasiya_list(db: DB, user: OptionalUser, store_id: int = 1):
    effective_sid = _scoped_store_id(user) or store_id
    customers = records(
        db,
        "SELECT * FROM nasiya_customers WHERE store_id=? ORDER BY balance_afn DESC, id ASC",
        (effective_sid,),
    )
    for c in customers:
        c["ledger"] = records(
            db,
            "SELECT * FROM nasiya_ledger WHERE customer_id=? ORDER BY id DESC LIMIT 10",
            (c["id"],),
        )
    return {"customers": customers}


@app.post("/api/pos/nasiya")
def pos_nasiya_create(body: NasiyaCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    now_iso = now_utc()
    with transaction(db):
        cur = db.execute(
            """INSERT INTO nasiya_customers(store_id, name, phone, nahia, credit_limit_afn, balance_afn, updated_at)
               VALUES(?,?,?,?,?,0,?)""",
            (body.store_id, body.name.strip(), normalize_digits(body.phone.strip()), body.nahia, body.credit_limit_afn, now_iso),
        )
        cust = record(db, "SELECT * FROM nasiya_customers WHERE id=?", (cur.lastrowid,))
    return {"customer": cust}


@app.post("/api/pos/nasiya/{customer_id}/repay")
def pos_nasiya_repay(customer_id: int, body: NasiyaRepayBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    if body.amount_afn <= 0:
        raise HTTPException(400, "Сумма погашения должна быть больше 0")
    now_iso = now_utc()
    with transaction(db):
        cust = record(db, "SELECT * FROM nasiya_customers WHERE id=?", (customer_id,))
        if not cust:
            raise HTTPException(404, "Клиент Насия не найден")
        repay_amt = min(float(body.amount_afn), float(cust["balance_afn"]))
        if repay_amt <= 0:
            raise HTTPException(400, "У клиента нет активного долга")
        new_bal = round_afn(cust["balance_afn"] - repay_amt)
        db.execute(
            "UPDATE nasiya_customers SET balance_afn=?, updated_at=? WHERE id=?",
            (new_bal, now_iso, customer_id),
        )
        db.execute(
            """INSERT INTO nasiya_ledger(store_id, customer_id, receipt_id, entry_type, amount_afn, balance_after_afn, note, created_at)
               VALUES(?,?,NULL,'repayment',?,?,?,?)""",
            (cust["store_id"], customer_id, repay_amt, new_bal, body.note, now_iso),
        )
        updated = record(db, "SELECT * FROM nasiya_customers WHERE id=?", (customer_id,))
    return {"customer": updated, "repaid_afn": repay_amt}


@app.get("/api/pos/transfers")
def pos_transfers_list(db: DB, user: OptionalUser, store_id: int | None = None):
    effective_sid = _scoped_store_id(user) or store_id
    if effective_sid:
        rows = records(db, "SELECT * FROM stock_transfers WHERE to_store_id=? ORDER BY id DESC", (effective_sid,))
    else:
        rows = records(db, "SELECT * FROM stock_transfers ORDER BY id DESC")
    return {"transfers": [{**r, "items": json.loads(r["items_json"])} for r in rows]}


def _save_receipt_photo(data_url: str) -> str:
    raw = (data_url or "").strip()
    if not raw:
        return ""
    m = re.match(r"^data:image/(png|jpeg|jpg|webp);base64,(.+)$", raw, re.S)
    if not m:
        raise HTTPException(400, "Некорректный формат фото чека (ожидается PNG/JPEG/WEBP)")
    ext = "jpg" if m.group(1) in ("jpeg", "jpg") else m.group(1)
    try:
        blob = base64.b64decode(m.group(2), validate=True)
    except Exception as exc:
        raise HTTPException(400, "Не удалось декодировать фото чека") from exc
    if len(blob) > 6 * 1024 * 1024:
        raise HTTPException(413, "Фото чека превышает 6 МБ")
    fname = f"receipt_{int(time.time())}_{secrets.token_hex(4)}.{ext}"
    (get_uploads_dir() / fname).write_bytes(blob)
    return f"/api/uploads/{fname}"


@app.post("/api/pos/transfers")
def pos_transfers_create(body: TransferCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    inv_type = (body.invoice_type or "transfer").strip().lower()
    if inv_type not in ("transfer", "purchase", "photo_report"):
        raise HTTPException(400, "Некорректный тип накладной")
    if inv_type == "photo_report" and not body.receipt_photo_data and not body.items:
        raise HTTPException(400, "Прикрепите фото чека или добавьте товары")
    if inv_type in ("transfer", "purchase") and not body.items:
        raise HTTPException(400, "Добавьте хотя бы один товар в накладную")

    target_sid = _scoped_store_id(user) or body.to_store_id
    store = record(db, "SELECT * FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")

    photo_url = _save_receipt_photo(body.receipt_photo_data) if body.receipt_photo_data else ""
    now_iso = now_utc()
    prefix = {"transfer": "TRF-MDW", "purchase": "INC-SUP", "photo_report": "PHT-LOC"}[inv_type]
    trf_no = f"{prefix}-{int(time.time()) % 1000000}"

    processed_items = []
    computed_total = 0.0
    auto_receive = inv_type in ("purchase", "photo_report")

    with transaction(db):
        for raw_item in body.items:
            qty = float(raw_item.get("qty") or 0)
            if qty <= 0:
                continue
            unit_cost = float(raw_item.get("unit_cost_afn") or raw_item.get("price_afn") or 0)
            pid = raw_item.get("product_id")
            prod = None
            if pid:
                prod = record(db, "SELECT * FROM products WHERE id=? AND store_id=?", (int(pid), target_sid))
            if not prod and raw_item.get("barcode"):
                bc = normalize_digits(str(raw_item.get("barcode")))
                prod = record(db, "SELECT * FROM products WHERE barcode=? AND store_id=?", (bc, target_sid))

            if not prod and raw_item.get("is_new"):
                new_name = str(raw_item.get("name") or raw_item.get("name_ru") or "").strip()
                if not new_name:
                    continue
                sale_price = float(raw_item.get("sale_price_afn") or raw_item.get("price_afn") or max(unit_cost * 1.25, 10.0))
                min_q = max(0.0, float(raw_item.get("min_stock_qty") if raw_item.get("min_stock_qty") is not None else 5.0))
                bc = normalize_digits(str(raw_item.get("barcode") or "").strip()) or f"20{target_sid:02d}{int(time.time() * 100) % 1000000000:09d}"
                cat = raw_item.get("category") or ("pharmacy" if store["store_type"] == "pharmacy" else "general")
                unit = raw_item.get("unit") if raw_item.get("unit") in ("unit", "kg", "seer", "pack") else "unit"
                wh_usd = round((unit_cost / USD_RATE_AFN) if unit_cost > 0 else (sale_price / USD_RATE_AFN * 0.78), 2)
                cur_p = db.execute(
                    """INSERT INTO products(
                        store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                        price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
                        halal_certified, image_url, stock_qty, min_stock_qty, is_featured, active
                    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,'',1,'/media/tea.jpg',?,?,0,1)""",
                    (
                        target_sid, f"S{target_sid}-N-{bc[-6:]}", bc,
                        new_name, new_name, new_name, new_name, cat,
                        sale_price, wh_usd, unit, qty if auto_receive else 0.0, min_q,
                    ),
                )
                prod = record(db, "SELECT * FROM products WHERE id=?", (cur_p.lastrowid,))
            elif prod and auto_receive:
                db.execute("UPDATE products SET stock_qty=stock_qty+? WHERE id=?", (qty, prod["id"]))

            item_name = str(raw_item.get("name") or (prod["name_ru"] if prod else "Товар"))
            line_cost = round_afn(qty * unit_cost)
            computed_total += line_cost
            processed_items.append({
                "product_id": prod["id"] if prod else raw_item.get("product_id"),
                "barcode": prod["barcode"] if prod else str(raw_item.get("barcode") or ""),
                "name": item_name,
                "unit": (prod["unit"] if prod else raw_item.get("unit")) or "unit",
                "qty": qty,
                "unit_cost_afn": unit_cost,
                "line_total_afn": line_cost,
            })

        total_afn = round_afn(body.total_afn) if body.total_afn and body.total_afn > 0 else round_afn(computed_total)
        status = "received" if auto_receive else "in_transit"
        received_at = now_iso if auto_receive else None
        origin = (body.supplier_name or body.from_location or "Поставщик").strip()

        cur = db.execute(
            """INSERT INTO stock_transfers(
                transfer_no, invoice_type, from_location, supplier_name, to_store_id,
                status, items_json, total_afn, receipt_photo_url, notes, created_at, received_at
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                trf_no, inv_type, origin, (body.supplier_name or "").strip(), target_sid,
                status, json.dumps(processed_items, ensure_ascii=False), total_afn, photo_url,
                (body.notes or "").strip(), now_iso, received_at,
            ),
        )
        trf = record(db, "SELECT * FROM stock_transfers WHERE id=?", (cur.lastrowid,))
    trf["items"] = processed_items
    return {"transfer": trf}


@app.post("/api/pos/transfers/{transfer_id}/confirm-scan")
def pos_transfers_confirm(transfer_id: int, body: TransferConfirmBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    with transaction(db):
        trf = record(db, "SELECT * FROM stock_transfers WHERE id=?", (transfer_id,))
        if not trf:
            raise HTTPException(404, "Перемещение не найдено")
        if trf["status"] != "in_transit":
            raise HTTPException(400, "Перемещение уже подтверждено")

        expected_items = json.loads(trf["items_json"])
        scanned_map = {
            normalize_digits(str(x.get("barcode") or "")): float(x.get("qty_received") or x.get("qty") or 0)
            for x in (body.scanned_items or [])
        }
        discrepancies = []
        for item in expected_items:
            bc = str(item.get("barcode") or "")
            qty_add = scanned_map[bc] if bc in scanned_map else float(item["qty"])
            if abs(qty_add - float(item["qty"])) > 0.001:
                discrepancies.append(f"{bc}: ожидалось {item['qty']}, принято {qty_add}")
            prod = record(
                db,
                "SELECT id FROM products WHERE store_id=? AND (id=? OR barcode=?)",
                (trf["to_store_id"], item.get("product_id"), bc),
            )
            if prod and qty_add > 0:
                db.execute("UPDATE products SET stock_qty=stock_qty+? WHERE id=?", (qty_add, prod["id"]))

        status = "discrepancy" if discrepancies else "received"
        now_iso = now_utc()
        db.execute(
            "UPDATE stock_transfers SET status=?, discrepancy_note=?, received_at=? WHERE id=?",
            (status, "; ".join(discrepancies), now_iso, transfer_id),
        )
        updated = record(db, "SELECT * FROM stock_transfers WHERE id=?", (transfer_id,))
    updated["items"] = json.loads(updated["items_json"])
    return {"transfer": updated}


# ---------------------------------------------------------------------------
# 4. Ashna Cloud Operator & July 2026 ARD Tax
# ---------------------------------------------------------------------------

@app.get("/api/cloud/overview")
def cloud_overview(db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid:
        stores = records(db, "SELECT * FROM stores WHERE id=?", (scoped_sid,))
        receipts_summary = record(
            db,
            "SELECT COUNT(*) total_receipts, COALESCE(SUM(total_afn),0) total_gmv_afn, COALESCE(SUM(fee_afn),0) total_fee_afn FROM receipts WHERE store_id=?",
            (scoped_sid,),
        )
        scanners = records(db, "SELECT * FROM scanners WHERE store_id=? ORDER BY id", (scoped_sid,))
        voids = records(
            db,
            """SELECT v.*, s.name store_name FROM void_scans v
               LEFT JOIN stores s ON s.id=v.store_id
               WHERE v.store_id=?
               ORDER BY v.id DESC LIMIT 20""",
            (scoped_sid,),
        )
    else:
        stores = records(db, "SELECT * FROM stores ORDER BY id")
        receipts_summary = record(
            db,
            "SELECT COUNT(*) total_receipts, COALESCE(SUM(total_afn),0) total_gmv_afn, COALESCE(SUM(fee_afn),0) total_fee_afn FROM receipts",
        )
        scanners = records(db, "SELECT * FROM scanners ORDER BY id")
        voids = records(
            db,
            """SELECT v.*, s.name store_name FROM void_scans v
               LEFT JOIN stores s ON s.id=v.store_id
               ORDER BY v.id DESC LIMIT 20""",
        )
    agent = record(db, "SELECT id, name, email, agent_deposit_limit_afn, agent_balance_used_afn FROM users WHERE role='agent' LIMIT 1")
    in_stock_count = sum(1 for s in scanners if s["deposit_mode"] == "in_stock")
    assigned_count = sum(1 for s in scanners if s["deposit_mode"] in ("deposit_50", "anchor_zero"))
    deposits_held_usd = round(sum(s["deposit_usd"] for s in scanners if s["deposit_mode"] in ("deposit_50", "anchor_zero")), 2)
    deposits_held_afn = round_afn(sum(s["deposit_afn"] for s in scanners if s["deposit_mode"] in ("deposit_50", "anchor_zero")))

    return {
        "total_receipts": receipts_summary["total_receipts"],
        "total_gmv_afn": round_afn(receipts_summary["total_gmv_afn"]),
        "total_fee_afn": round_afn(receipts_summary["total_fee_afn"]),
        "total_fee_usd": round(receipts_summary["total_fee_afn"] / USD_RATE_AFN, 2),
        "stores": stores,
        "agent": agent,
        "scanner_summary": {
            "total": len(scanners),
            "in_stock": in_stock_count,
            "assigned": assigned_count,
            "deposits_held_usd": deposits_held_usd,
            "deposits_held_afn": deposits_held_afn,
        },
        "void_scans": voids,
        "commission_rules": svc.COMMISSION_RULES,
        "unit_economics": {
            "scanner_cost_usd": 40.0,
            "deposit_50_usd": 20.0,
            "deposit_50_afn": 1325.0,
            "net_partner_risk_usd": 20.0,
            "payback_days_supermarket": 4,
            "payback_days_dukkan": 11.5,
            "payback_30d_series": [
                {"day": 5, "commission_afn": 1875, "risk_afn": 1325},
                {"day": 10, "commission_afn": 3750, "risk_afn": 1325},
                {"day": 15, "commission_afn": 5625, "risk_afn": 1325},
                {"day": 20, "commission_afn": 7500, "risk_afn": 1325},
                {"day": 25, "commission_afn": 9375, "risk_afn": 1325},
                {"day": 30, "commission_afn": 11250, "risk_afn": 1325},
            ],
            "scale_series": [
                {"stores": 10, "monthly_usd": 950, "capital_usd": 200},
                {"stores": 30, "monthly_usd": 2850, "capital_usd": 600},
                {"stores": 50, "monthly_usd": 4750, "capital_usd": 1000},
                {"stores": 100, "monthly_usd": 9500, "capital_usd": 2000},
                {"stores": 200, "monthly_usd": 19000, "capital_usd": 4000},
                {"stores": 300, "monthly_usd": 28500, "capital_usd": 6000},
            ],
        },
    }


@app.get("/api/cloud/scanners")
def cloud_scanners(db: DB, user: OptionalUser):
    _forbid_roles(user, "customer")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid:
        rows = records(
            db,
            """SELECT sc.*, s.name store_name, s.nahia store_nahia
               FROM scanners sc LEFT JOIN stores s ON s.id=sc.store_id
               WHERE sc.store_id=?
               ORDER BY sc.id""",
            (scoped_sid,),
        )
    else:
        rows = records(
            db,
            """SELECT sc.*, s.name store_name, s.nahia store_nahia
               FROM scanners sc LEFT JOIN stores s ON s.id=sc.store_id
               ORDER BY sc.id""",
        )
    return {"scanners": rows}


@app.post("/api/cloud/scanners/assign")
def cloud_scanner_assign(body: ScannerAssignBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    if body.deposit_mode not in ("deposit_50", "anchor_zero"):
        raise HTTPException(400, "Неверный режим залога (допустимо deposit_50 или anchor_zero)")

    with transaction(db):
        store = record(db, "SELECT * FROM stores WHERE id=?", (body.store_id,))
        if not store:
            raise HTTPException(404, "Магазин не найден")

        scanner = None
        if body.scanner_id is not None:
            if str(body.scanner_id).isdigit():
                scanner = record(db, "SELECT * FROM scanners WHERE id=?", (int(body.scanner_id),))
            else:
                scanner = record(db, "SELECT * FROM scanners WHERE serial_no=?", (str(body.scanner_id),))
        elif body.serial_no:
            scanner = record(db, "SELECT * FROM scanners WHERE serial_no=?", (body.serial_no.strip(),))
        else:
            scanner = record(db, "SELECT * FROM scanners WHERE deposit_mode IN ('in_stock','returned') ORDER BY id LIMIT 1")

        if not scanner:
            raise HTTPException(404, "Свободный сканер XB-8505 не найден")

        dep_usd = 20.0 if body.deposit_mode == "deposit_50" else 0.0
        dep_afn = 1325.0 if body.deposit_mode == "deposit_50" else 0.0
        now_iso = now_utc()
        act_no = f"ACT-XB-2026-{scanner['id']:03d}"

        db.execute(
            """UPDATE scanners SET
                store_id=?, deposit_mode=?, deposit_usd=?, deposit_afn=?,
                repair_cost_usd=0, refund_usd=0, refund_afn=0, condition='intact',
                assigned_at=?, returned_at=NULL, act_no=?,
                notes=?
               WHERE id=?""",
            (
                body.store_id, body.deposit_mode, dep_usd, dep_afn, now_iso, act_no,
                f"Выдан в {store['name']} ({'Залог 50% $20' if dep_usd else 'Якорное промо $0'})",
                scanner["id"],
            ),
        )
        updated = record(
            db,
            "SELECT sc.*, s.name store_name FROM scanners sc LEFT JOIN stores s ON s.id=sc.store_id WHERE sc.id=?",
            (scanner["id"],),
        )
    return {"scanner": updated}


@app.post("/api/cloud/scanners/{scanner_id}/return")
def cloud_scanner_return(scanner_id: str, body: ScannerReturnBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    if body.condition not in ("intact", "damaged"):
        raise HTTPException(400, "Неверное состояние сканера (intact или damaged)")

    with transaction(db):
        if scanner_id.isdigit():
            scanner = record(db, "SELECT * FROM scanners WHERE id=?", (int(scanner_id),))
        else:
            scanner = record(db, "SELECT * FROM scanners WHERE serial_no=?", (scanner_id,))
        if not scanner:
            raise HTTPException(404, "Сканер не найден")

        dep_usd = float(scanner["deposit_usd"] or 0.0)
        repair_usd = float(body.repair_cost_usd or 0.0) if body.condition == "damaged" else 0.0
        refund_usd = round(max(0.0, dep_usd - repair_usd), 2)
        refund_afn = round_afn(refund_usd * USD_RATE_AFN) if refund_usd != 20.0 else (1325.0 if dep_usd == 20.0 else 0.0)
        now_iso = now_utc()

        db.execute(
            """UPDATE scanners SET
                store_id=NULL, deposit_mode='returned', repair_cost_usd=?,
                refund_usd=?, refund_afn=?, condition=?, returned_at=?,
                notes=?
               WHERE id=?""",
            (
                repair_usd, refund_usd, refund_afn, body.condition, now_iso,
                f"Возврат ({body.condition}): возвращено ${refund_usd} ({refund_afn} AFN)",
                scanner["id"],
            ),
        )
        updated = record(db, "SELECT * FROM scanners WHERE id=?", (scanner["id"],))
    return {"scanner": updated}


@app.post("/api/cloud/wallets/{store_id}/topup")
def cloud_wallet_topup(store_id: int, body: WalletTopupBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    if body.method not in ("hesabpay", "mpaisa", "field_agent"):
        raise HTTPException(400, "Допустимые методы: hesabpay, mpaisa, field_agent")
    if body.amount_afn <= 0:
        raise HTTPException(400, "Сумма пополнения должна быть больше 0")

    with transaction(db):
        store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
        if not store:
            raise HTTPException(404, "Магазин не найден")

        if body.method == "field_agent":
            agent_id = user.get("id") if user.get("role") == "agent" else None
            agent = record(
                db,
                "SELECT * FROM users WHERE id=?" if agent_id else "SELECT * FROM users WHERE role='agent' LIMIT 1",
                (agent_id,) if agent_id else (),
            )
            if agent:
                avail = float(agent["agent_deposit_limit_afn"]) - float(agent["agent_balance_used_afn"])
                if body.amount_afn > avail + 0.01:
                    raise HTTPException(
                        400,
                        f"Превышен лимит депозита полевого агента (доступно {round_afn(avail)} AFN из {agent['agent_deposit_limit_afn']} AFN)",
                    )
                db.execute(
                    "UPDATE users SET agent_balance_used_afn=agent_balance_used_afn+? WHERE id=?",
                    (body.amount_afn, agent["id"]),
                )

        new_bal = round_afn(store["wallet_balance_afn"] + body.amount_afn)
        db.execute(
            "UPDATE stores SET wallet_balance_afn=?, grace_until=NULL, express_enabled=1 WHERE id=?",
            (new_bal, store_id),
        )
        now_iso = now_utc()
        db.execute(
            """INSERT INTO wallet_topups(store_id, method, amount_afn, actor_id, reference, created_at)
               VALUES(?,?,?,?,?,?)""",
            (store_id, body.method, body.amount_afn, user.get("id"), body.reference or f"TOPUP-{int(time.time())}", now_iso),
        )
        updated_store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
        agent_after = record(db, "SELECT id, name, agent_deposit_limit_afn, agent_balance_used_afn FROM users WHERE role='agent' LIMIT 1")
    return {"store": updated_store, "agent": agent_after}


@app.get("/api/cloud/hash-audit")
def cloud_hash_audit(db: DB, user: OptionalUser, store_id: int = 1):
    effective_sid = _scoped_store_id(user) or store_id
    return svc.audit_hash_chain(db, effective_sid)


@app.get("/api/cloud/tax-report")
def cloud_tax_report(db: DB, user: OptionalUser, store_id: int = 1, quarter: str = "2026-Q4"):
    _forbid_roles(user, "cashier", "customer")
    effective_sid = _scoped_store_id(user) or store_id
    return svc.compute_tax_report(db, effective_sid, quarter)


@app.get("/api/cloud/tax-report.xlsx")
def cloud_tax_report_xlsx(db: DB, user: OptionalUser, store_id: int = 1, quarter: str = "2026-Q4"):
    _forbid_roles(user, "cashier", "customer")
    effective_sid = _scoped_store_id(user) or store_id
    report = svc.compute_tax_report(db, effective_sid, quarter)
    receipts = records(
        db,
        "SELECT * FROM receipts WHERE store_id=? ORDER BY seq_no DESC",
        (effective_sid,),
    )
    stream = build_tax_report_xlsx(report, receipts)
    filename = f"ashna_ard_tax_{effective_sid}_{quarter}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _normalize_iso_date(raw: str, default: str) -> str:
    val = (raw or "").strip()
    if not val:
        return default
    candidate = val[:10]
    try:
        datetime.strptime(candidate, "%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(400, "Некорректная дата (ожидается YYYY-MM-DD)") from exc
    return candidate


@app.get("/api/cloud/receipts")
def cloud_receipts(
    db: DB,
    user: OptionalUser,
    store_id: int | None = None,
    date_from: str = "",
    date_to: str = "",
    payment_status: str = "all",
    q: str = "",
    limit: int = 120,
):
    _forbid_roles(user, "customer", "courier")
    effective_sid = _scoped_store_id(user) or store_id
    df = (date_from or "").strip()
    dt = (date_to or "").strip()
    pstatus = (payment_status or "all").strip().lower()

    sql = """SELECT r.*, s.name AS store_name, s.usd_rate_afn AS store_usd_rate_afn,
                    COALESCE(nc.name, '') AS nasiya_customer_name
             FROM receipts r
             LEFT JOIN stores s ON s.id = r.store_id
             LEFT JOIN nasiya_customers nc ON nc.id = r.nasiya_customer_id
             WHERE 1=1"""
    args: list[Any] = []
    if effective_sid:
        sql += " AND r.store_id=?"
        args.append(effective_sid)
    if df:
        sql += " AND substr(r.created_at, 1, 10) >= ?"
        args.append(df)
    if dt:
        sql += " AND substr(r.created_at, 1, 10) <= ?"
        args.append(dt)
    if pstatus == "paid":
        sql += " AND r.nasiya_afn <= 0.01"
    elif pstatus == "unpaid":
        sql += " AND r.nasiya_afn > 0.01"
    sql += " ORDER BY r.id DESC"

    rows = records(db, sql, tuple(args))
    q_norm = normalize_digits((q or "").strip()).lower()
    matched: list[dict] = []
    for r in rows:
        rate = float(r.pop("store_usd_rate_afn", None) or USD_RATE_AFN)
        item = svc.enrich_receipt(r, usd_rate=rate)
        if pstatus == "partial" and item["payment_status"] != "partial":
            continue
        if q_norm:
            hay = normalize_digits(
                " ".join([
                    str(item.get("receipt_no") or ""),
                    str(item.get("store_name") or ""),
                    str(item.get("nasiya_customer_name") or ""),
                    str(item.get("items_json") or ""),
                ])
            ).lower()
            if q_norm not in hay:
                continue
        matched.append(item)

    safe_limit = max(1, min(int(limit or 120), 500))
    summary = {
        "count": len(matched),
        "paid_count": sum(1 for r in matched if r["payment_status"] == "paid"),
        "unpaid_count": sum(1 for r in matched if r["payment_status"] in ("unpaid", "partial")),
        "total_sum_afn": round_afn(sum(float(r["total_afn"] or 0.0) for r in matched)),
        "paid_sum_afn": round_afn(sum(float(r["paid_afn"] or 0.0) for r in matched)),
        "unpaid_sum_afn": round_afn(sum(float(r["unpaid_afn"] or 0.0) for r in matched)),
        "total_fee_afn": round_afn(sum(float(r["fee_afn"] or 0.0) for r in matched)),
    }
    return {
        "receipts": matched[:safe_limit],
        "summary": summary,
        "commission_rules": svc.COMMISSION_RULES,
    }


@app.get("/api/cloud/finance")
def cloud_finance(
    db: DB,
    user: OptionalUser,
    store_id: int | None = None,
    date_from: str = "",
    date_to: str = "",
):
    _forbid_roles(user, "cashier", "customer", "courier")
    effective_sid = _scoped_store_id(user) or store_id
    df = (date_from or "").strip()
    dt = (date_to or "").strip()

    rec_sql = """SELECT r.*, s.usd_rate_afn AS store_usd_rate_afn
                 FROM receipts r
                 LEFT JOIN stores s ON s.id = r.store_id
                 WHERE 1=1"""
    rec_args: list[Any] = []
    if effective_sid:
        rec_sql += " AND r.store_id=?"
        rec_args.append(effective_sid)
    if df:
        rec_sql += " AND substr(r.created_at, 1, 10) >= ?"
        rec_args.append(df)
    if dt:
        rec_sql += " AND substr(r.created_at, 1, 10) <= ?"
        rec_args.append(dt)
    receipt_rows = records(db, rec_sql, tuple(rec_args))

    total_rev = 0.0
    paid_rev = 0.0
    unpaid_nasiya = 0.0
    total_comm = 0.0
    for r in receipt_rows:
        rate = float(r.pop("store_usd_rate_afn", None) or USD_RATE_AFN)
        pay_info = svc.classify_receipt_payment(r, usd_rate=rate)
        total_rev += float(r["total_afn"] or 0.0)
        paid_rev += pay_info["paid_afn"]
        unpaid_nasiya += pay_info["unpaid_afn"]
        total_comm += float(r["fee_afn"] or 0.0)
    total_revenue_afn = round_afn(total_rev)
    paid_revenue_afn = round_afn(paid_rev)
    unpaid_nasiya_afn = round_afn(unpaid_nasiya)
    total_commission_afn = round_afn(total_comm)

    trf_sql = "SELECT * FROM stock_transfers WHERE 1=1"
    trf_args: list[Any] = []
    if effective_sid:
        trf_sql += " AND to_store_id=?"
        trf_args.append(effective_sid)
    if df:
        trf_sql += " AND substr(created_at, 1, 10) >= ?"
        trf_args.append(df)
    if dt:
        trf_sql += " AND substr(created_at, 1, 10) <= ?"
        trf_args.append(dt)
    transfer_rows = records(db, trf_sql, tuple(trf_args))

    purchases_total = 0.0
    for trf in transfer_rows:
        t_afn = float(trf.get("total_afn") or 0.0)
        if t_afn == 0.0:
            try:
                t_items = json.loads(trf.get("items_json") or "[]")
            except (TypeError, ValueError):
                t_items = []
            t_afn = sum(
                float(it.get("qty") or 0.0) * float(it.get("unit_cost_afn") or 0.0)
                for it in t_items
            )
        purchases_total += t_afn
    total_purchases_afn = round_afn(purchases_total)

    staff_sql = """SELECT sm.*, s.name AS store_name
                   FROM staff_members sm
                   LEFT JOIN stores s ON s.id = sm.store_id
                   WHERE sm.active = 1"""
    staff_args: list[Any] = []
    if effective_sid:
        staff_sql += " AND sm.store_id=?"
        staff_args.append(effective_sid)
    staff_sql += " ORDER BY sm.store_id ASC, sm.id ASC"
    staff_rows = records(db, staff_sql, tuple(staff_args))
    monthly_payroll_afn = round_afn(sum(float(m["monthly_salary_afn"] or 0.0) for m in staff_rows))

    exp_sql = """SELECT se.*, sm.full_name AS staff_name, sm.role_title AS staff_role_title,
                        s.name AS store_name
                 FROM staff_expenses se
                 LEFT JOIN staff_members sm ON sm.id = se.staff_id
                 LEFT JOIN stores s ON s.id = se.store_id
                 WHERE 1=1"""
    exp_args: list[Any] = []
    if effective_sid:
        exp_sql += " AND se.store_id=?"
        exp_args.append(effective_sid)
    if df:
        exp_sql += " AND se.expense_date >= ?"
        exp_args.append(df)
    if dt:
        exp_sql += " AND se.expense_date <= ?"
        exp_args.append(dt)
    exp_sql += " ORDER BY se.expense_date DESC, se.id DESC"
    expense_rows = records(db, exp_sql, tuple(exp_args))

    total_staff_expenses_afn = round_afn(sum(float(e["amount_afn"] or 0.0) for e in expense_rows))
    salary_paid_afn = round_afn(
        sum(float(e["amount_afn"] or 0.0) for e in expense_rows if e["category"] in ("salary", "advance", "bonus"))
    )
    other_expenses_afn = round_afn(
        sum(float(e["amount_afn"] or 0.0) for e in expense_rows if e["category"] in ("transport", "rent_util", "other"))
    )
    net_profit_afn = round_afn(
        paid_revenue_afn - total_purchases_afn - total_staff_expenses_afn - total_commission_afn
    )
    accrual_profit_afn = round_afn(
        total_revenue_afn - total_purchases_afn - total_staff_expenses_afn - total_commission_afn
    )
    if effective_sid:
        wal_row = record(db, "SELECT COALESCE(SUM(wallet_balance_afn), 0) AS bal FROM stores WHERE id=?", (effective_sid,))
    else:
        wal_row = record(db, "SELECT COALESCE(SUM(wallet_balance_afn), 0) AS bal FROM stores")
    platform_wallet_balance_afn = round_afn(float(wal_row["bal"] if wal_row else 0.0))

    return {
        "store_id": effective_sid,
        "date_from": df,
        "date_to": dt,
        "summary": {
            "total_revenue_afn": total_revenue_afn,
            "paid_revenue_afn": paid_revenue_afn,
            "unpaid_nasiya_afn": unpaid_nasiya_afn,
            "receipts_count": len(receipt_rows),
            "total_commission_afn": total_commission_afn,
            "total_purchases_afn": total_purchases_afn,
            "purchases_count": len(transfer_rows),
            "total_staff_expenses_afn": total_staff_expenses_afn,
            "salary_paid_afn": salary_paid_afn,
            "other_expenses_afn": other_expenses_afn,
            "monthly_payroll_afn": monthly_payroll_afn,
            "active_staff_count": len(staff_rows),
            "net_profit_afn": net_profit_afn,
            "accrual_profit_afn": accrual_profit_afn,
            "platform_wallet_balance_afn": platform_wallet_balance_afn,
        },
        "staff": staff_rows,
        "expenses": expense_rows,
        "commission_rules": svc.COMMISSION_RULES,
    }


@app.post("/api/cloud/staff")
def cloud_staff_create(body: StaffCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    scoped_sid = _scoped_store_id(user)
    target_sid = scoped_sid or (body.store_id or 1)
    store = record(db, "SELECT id FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")

    full_name = (body.full_name or "").strip()
    if not full_name:
        raise HTTPException(400, "Укажите ФИО сотрудника")
    salary = round_afn(float(body.monthly_salary_afn or 0.0))
    if salary < 0:
        raise HTTPException(400, "Оклад не может быть отрицательным")
    hired_at = _normalize_iso_date(body.hired_at, today_kabul())
    phone = normalize_digits((body.phone or "").strip())

    with transaction(db):
        cur = db.execute(
            """INSERT INTO staff_members(
                store_id, full_name, role_title, phone, monthly_salary_afn, active, hired_at, notes
            ) VALUES(?,?,?,?,?,1,?,?)""",
            (target_sid, full_name, (body.role_title or "").strip(), phone, salary, hired_at, (body.notes or "").strip()),
        )
        member = record(
            db,
            "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
            (cur.lastrowid,),
        )
    return {"staff": member}


@app.patch("/api/cloud/staff/{staff_id}")
def cloud_staff_patch(staff_id: int, body: StaffPatchBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    member = record(db, "SELECT * FROM staff_members WHERE id=?", (staff_id,))
    if not member:
        raise HTTPException(404, "Сотрудник не найден")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and member["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к сотрудникам своей точки")

    updates: list[str] = []
    params: list[Any] = []
    if body.full_name is not None:
        name = body.full_name.strip()
        if not name:
            raise HTTPException(400, "ФИО сотрудника не может быть пустым")
        updates.append("full_name=?")
        params.append(name)
    if body.role_title is not None:
        updates.append("role_title=?")
        params.append(body.role_title.strip())
    if body.phone is not None:
        updates.append("phone=?")
        params.append(normalize_digits(body.phone.strip()))
    if body.monthly_salary_afn is not None:
        sal = round_afn(float(body.monthly_salary_afn))
        if sal < 0:
            raise HTTPException(400, "Оклад не может быть отрицательным")
        updates.append("monthly_salary_afn=?")
        params.append(sal)
    if body.hired_at is not None and body.hired_at.strip():
        updates.append("hired_at=?")
        params.append(_normalize_iso_date(body.hired_at, member["hired_at"]))
    if body.notes is not None:
        updates.append("notes=?")
        params.append(body.notes.strip())
    if body.active is not None:
        updates.append("active=?")
        params.append(1 if body.active else 0)

    if updates:
        params.append(staff_id)
        with transaction(db):
            db.execute(f"UPDATE staff_members SET {', '.join(updates)} WHERE id=?", tuple(params))

    updated = record(
        db,
        "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
        (staff_id,),
    )
    return {"staff": updated}


@app.delete("/api/cloud/staff/{staff_id}")
def cloud_staff_delete(staff_id: int, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    member = record(db, "SELECT * FROM staff_members WHERE id=?", (staff_id,))
    if not member:
        raise HTTPException(404, "Сотрудник не найден")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and member["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к сотрудникам своей точки")

    with transaction(db):
        db.execute("UPDATE staff_members SET active=0 WHERE id=?", (staff_id,))
        updated = record(
            db,
            "SELECT sm.*, s.name AS store_name FROM staff_members sm LEFT JOIN stores s ON s.id=sm.store_id WHERE sm.id=?",
            (staff_id,),
        )
    return {"ok": True, "staff": updated}


@app.post("/api/cloud/staff-expenses")
def cloud_staff_expense_create(body: StaffExpenseCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    scoped_sid = _scoped_store_id(user)
    target_sid = scoped_sid or (body.store_id or 1)
    store = record(db, "SELECT id FROM stores WHERE id=?", (target_sid,))
    if not store:
        raise HTTPException(404, "Торговая точка не найдена")

    category = (body.category or "salary").strip().lower()
    allowed_cats = {"salary", "advance", "bonus", "transport", "rent_util", "other"}
    if category not in allowed_cats:
        raise HTTPException(400, "Допустимые категории: salary, advance, bonus, transport, rent_util, other")

    amount_afn = round_afn(float(body.amount_afn or 0.0))
    if amount_afn <= 0:
        raise HTTPException(400, "Сумма расхода должна быть больше 0")

    staff_id = body.staff_id
    if staff_id is not None:
        member = record(db, "SELECT * FROM staff_members WHERE id=?", (int(staff_id),))
        if not member:
            raise HTTPException(404, "Сотрудник не найден")
        if member["store_id"] != target_sid:
            raise HTTPException(403 if scoped_sid else 400, "Сотрудник принадлежит другой торговой точке")

    expense_date = _normalize_iso_date(body.expense_date, today_kabul())
    created_at = now_utc()

    with transaction(db):
        cur = db.execute(
            """INSERT INTO staff_expenses(
                store_id, staff_id, category, amount_afn, note, expense_date, created_at
            ) VALUES(?,?,?,?,?,?,?)""",
            (target_sid, staff_id, category, amount_afn, (body.note or "").strip(), expense_date, created_at),
        )
        expense = record(
            db,
            """SELECT se.*, sm.full_name AS staff_name, sm.role_title AS staff_role_title,
                      s.name AS store_name
               FROM staff_expenses se
               LEFT JOIN staff_members sm ON sm.id = se.staff_id
               LEFT JOIN stores s ON s.id = se.store_id
               WHERE se.id=?""",
            (cur.lastrowid,),
        )
    return {"expense": expense}


@app.delete("/api/cloud/staff-expenses/{expense_id}")
def cloud_staff_expense_delete(expense_id: int, db: DB, user: OptionalUser):
    _forbid_roles(user, "cashier", "customer", "courier")
    expense = record(db, "SELECT * FROM staff_expenses WHERE id=?", (expense_id,))
    if not expense:
        raise HTTPException(404, "Запись расхода не найдена")
    scoped_sid = _scoped_store_id(user)
    if scoped_sid and expense["store_id"] != scoped_sid:
        raise HTTPException(403, "Доступ разрешён только к расходам своей точки")

    with transaction(db):
        db.execute("DELETE FROM staff_expenses WHERE id=?", (expense_id,))
    return {"ok": True, "deleted_id": expense_id}


# ---------------------------------------------------------------------------
# 5. Media & Static Frontend (SPA Fallback)
# ---------------------------------------------------------------------------

MEDIA_DIR = ROOT / "public_assets"
if MEDIA_DIR.exists():
    app.mount("/media", StaticFiles(directory=MEDIA_DIR), name="media")

DIST_DIR = ROOT / "dist"
if (DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/") or full_path.startswith("media/"):
        raise HTTPException(404, "Not found")
    if DIST_DIR.exists():
        candidate = (DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(DIST_DIR.resolve())):
            if candidate.suffix == ".webmanifest":
                return FileResponse(candidate, media_type="application/manifest+json", headers={"Cache-Control": "no-cache"})
            if candidate.name == "sw.js":
                return FileResponse(candidate, headers={"Cache-Control": "no-store, no-cache, must-revalidate"})
            return FileResponse(candidate)
        index = DIST_DIR / "index.html"
        if index.exists():
            return FileResponse(index, headers={"Cache-Control": "no-store, no-cache, must-revalidate"})
    return JSONResponse({"service": "ashna-pos-express", "status": "api_ready"})
