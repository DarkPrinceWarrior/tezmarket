"""FastAPI application for Ashna POS (XB-8505), Ashna Express & Ashna Cloud."""

from contextlib import asynccontextmanager, closing
from datetime import timedelta
import json
import os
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
    PKR_1000_RATE_AFN,
    ROOT,
    USD_RATE_AFN,
    connect,
    ensure_initialized,
    normalize_digits,
    now_kabul,
    now_utc,
    password_matches,
    record,
    records,
    round_afn,
    round_qty,
    token_digest,
    transaction,
)
from .xlsx_export import build_tax_report_xlsx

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


class LoginBody(BaseModel):
    email: str
    password: str = ""
    quick_switch: bool = False


class ScanBody(BaseModel):
    store_id: int = 1
    code: str


class QuickSkuBody(BaseModel):
    store_id: int = 1
    barcode: str
    price_afn: float
    stock_qty: float = 20.0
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
    from_location: str = "Оптовый склад Мандави"
    to_store_id: int = 1
    items: list[dict[str, Any]]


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
    store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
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

    stores_list = records(db, "SELECT * FROM stores ORDER BY id")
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
    resolved_store = None
    if store_id:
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
def express_list_orders(db: DB, store_id: int | None = None, status: str = ""):
    sql = "SELECT * FROM express_orders WHERE 1=1"
    args: list[Any] = []
    if store_id:
        sql += " AND store_id=?"
        args.append(store_id)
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
    rows = records(db, "SELECT * FROM products WHERE store_id=? AND active=1 ORDER BY id", (store_id,))
    return {"products": [svc.sanitize_product(r, role) for r in rows]}


@app.get("/api/pos/receipts")
def pos_receipts(db: DB, store_id: int = 1, limit: int = 30):
    rows = records(
        db,
        "SELECT * FROM receipts WHERE store_id=? ORDER BY seq_no DESC LIMIT ?",
        (store_id, limit),
    )
    return {"receipts": [{**r, "items": json.loads(r["items_json"])} for r in rows]}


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
def pos_pharmacy_fefo(db: DB, store_id: int = 3):
    today_date = now_kabul().date()
    rows = records(
        db,
        """SELECT mb.*, p.name_ru, p.name_fa, p.name_ps, p.name_en, p.inn_generic,
                  p.dosage, p.form, p.afda_reg_no, p.price_afn, p.blisters_per_pack
           FROM medicine_batches mb
           JOIN products p ON p.id = mb.product_id
           WHERE mb.store_id=? AND mb.qty_packs > 0
           ORDER BY mb.expiry_date ASC, mb.id ASC""",
        (store_id,),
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

    return {
        "store_id": store_id,
        "batches": active_fefo,
        "expired_batches": expired_batches,
    }


@app.get("/api/pos/pharmacy/substitutes")
def pos_pharmacy_substitutes(db: DB, user: OptionalUser, store_id: int = 3, inn: str = ""):
    role = user.get("role", "guest")
    clean_inn = inn.strip().lower()
    if not clean_inn:
        rows = records(
            db,
            "SELECT * FROM products WHERE store_id=? AND category='pharmacy' AND active=1 ORDER BY inn_generic, price_afn",
            (store_id,),
        )
    else:
        rows = records(
            db,
            """SELECT * FROM products
               WHERE store_id=? AND category='pharmacy' AND active=1 AND LOWER(inn_generic) LIKE ?
               ORDER BY price_afn ASC""",
            (store_id, f"%{clean_inn}%"),
        )
    return {
        "store_id": store_id,
        "inn": inn,
        "substitutes": [svc.sanitize_product(r, role) for r in rows],
    }


@app.get("/api/pos/nasiya")
def pos_nasiya_list(db: DB, store_id: int = 1):
    customers = records(
        db,
        "SELECT * FROM nasiya_customers WHERE store_id=? ORDER BY balance_afn DESC, id ASC",
        (store_id,),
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
def pos_transfers_list(db: DB, store_id: int | None = None):
    if store_id:
        rows = records(db, "SELECT * FROM stock_transfers WHERE to_store_id=? ORDER BY id DESC", (store_id,))
    else:
        rows = records(db, "SELECT * FROM stock_transfers ORDER BY id DESC")
    return {"transfers": [{**r, "items": json.loads(r["items_json"])} for r in rows]}


@app.post("/api/pos/transfers")
def pos_transfers_create(body: TransferCreateBody, db: DB, user: OptionalUser):
    _forbid_roles(user, "customer", "courier")
    now_iso = now_utc()
    trf_no = f"TRF-MDW-{int(time.time())}"
    with transaction(db):
        cur = db.execute(
            """INSERT INTO stock_transfers(transfer_no, from_location, to_store_id, status, items_json, created_at)
               VALUES(?,?,?,'in_transit',?,?)""",
            (trf_no, body.from_location, body.to_store_id, json.dumps(body.items, ensure_ascii=False), now_iso),
        )
        trf = record(db, "SELECT * FROM stock_transfers WHERE id=?", (cur.lastrowid,))
    trf["items"] = body.items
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
def cloud_hash_audit(db: DB, store_id: int = 1):
    return svc.audit_hash_chain(db, store_id)


@app.get("/api/cloud/tax-report")
def cloud_tax_report(db: DB, user: OptionalUser, store_id: int = 1, quarter: str = "2026-Q4"):
    _forbid_roles(user, "cashier", "customer")
    return svc.compute_tax_report(db, store_id, quarter)


@app.get("/api/cloud/tax-report.xlsx")
def cloud_tax_report_xlsx(db: DB, user: OptionalUser, store_id: int = 1, quarter: str = "2026-Q4"):
    _forbid_roles(user, "cashier", "customer")
    report = svc.compute_tax_report(db, store_id, quarter)
    receipts = records(
        db,
        "SELECT * FROM receipts WHERE store_id=? ORDER BY seq_no DESC",
        (store_id,),
    )
    stream = build_tax_report_xlsx(report, receipts)
    filename = f"ashna_ard_tax_{store_id}_{quarter}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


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
                return FileResponse(candidate, media_type="application/manifest+json")
            return FileResponse(candidate)
        index = DIST_DIR / "index.html"
        if index.exists():
            return FileResponse(index)
    return JSONResponse({"service": "ashna-pos-express", "status": "api_ready"})
