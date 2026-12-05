"""SQLite database schema, connection, transaction, and security helpers."""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import hmac
import os
from pathlib import Path
import secrets
import sqlite3
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
KABUL_TZ = ZoneInfo("Asia/Kabul")
USD_RATE_AFN = 66.2
PKR_1000_RATE_AFN = 230.0
GENESIS_HASH = "GENESIS_ASHNA_KBL_2026"

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('operator','owner','cashier','pharmacist','agent','courier','customer')),
    password_hash TEXT NOT NULL,
    store_id INTEGER REFERENCES stores(id),
    agent_deposit_limit_afn REAL NOT NULL DEFAULT 0,
    agent_balance_used_afn REAL NOT NULL DEFAULT 0,
    phone TEXT NOT NULL DEFAULT '',
    title_ru TEXT NOT NULL DEFAULT '',
    title_fa TEXT NOT NULL DEFAULT '',
    title_ps TEXT NOT NULL DEFAULT '',
    title_en TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    name_fa TEXT NOT NULL DEFAULT '',
    name_ps TEXT NOT NULL DEFAULT '',
    name_en TEXT NOT NULL DEFAULT '',
    store_type TEXT NOT NULL CHECK(store_type IN ('darkstore','supermarket','pharmacy','minimarket','retail','hardware','bakery_cafe','wholesale')),
    nahia TEXT NOT NULL,
    address TEXT NOT NULL,
    tin TEXT NOT NULL DEFAULT '',
    annual_turnover_afn REAL NOT NULL DEFAULT 0,
    brt_tier TEXT NOT NULL CHECK(brt_tier IN ('exempt_2m','small_03','company_4')) DEFAULT 'company_4',
    eta_minutes INTEGER NOT NULL DEFAULT 18,
    wallet_balance_afn REAL NOT NULL DEFAULT 0,
    free_receipts_remaining INTEGER NOT NULL DEFAULT 0,
    grace_until TEXT,
    express_enabled INTEGER NOT NULL DEFAULT 1,
    usd_rate_afn REAL NOT NULL DEFAULT 66.2,
    pkr_1000_rate_afn REAL NOT NULL DEFAULT 230.0,
    last_receipt_hash TEXT NOT NULL DEFAULT 'GENESIS_ASHNA_KBL_2026',
    receipt_seq INTEGER NOT NULL DEFAULT 0,
    online_status TEXT NOT NULL DEFAULT 'online'
);

CREATE TABLE IF NOT EXISTS nahias (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name_ru TEXT NOT NULL,
    name_fa TEXT NOT NULL,
    name_ps TEXT NOT NULL,
    name_en TEXT NOT NULL,
    center_lat REAL NOT NULL,
    center_lng REAL NOT NULL,
    default_store_id INTEGER NOT NULL REFERENCES stores(id),
    landmarks_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    sku TEXT NOT NULL,
    barcode TEXT NOT NULL DEFAULT '',
    name_ru TEXT NOT NULL,
    name_fa TEXT NOT NULL,
    name_ps TEXT NOT NULL,
    name_en TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('general','bakery','hot_food','grocery','fruits','dairy_meat','pharmacy','beverages','household','hardware','electronics')),
    price_afn REAL NOT NULL CHECK(price_afn >= 0),
    wholesale_usd REAL NOT NULL DEFAULT 0 CHECK(wholesale_usd >= 0),
    unit TEXT NOT NULL CHECK(unit IN ('unit','kg','seer','pack')) DEFAULT 'unit',
    blisters_per_pack INTEGER NOT NULL DEFAULT 1 CHECK(blisters_per_pack >= 1),
    inn_generic TEXT NOT NULL DEFAULT '',
    dosage TEXT NOT NULL DEFAULT '',
    form TEXT NOT NULL DEFAULT '',
    afda_reg_no TEXT NOT NULL DEFAULT '',
    halal_certified INTEGER NOT NULL DEFAULT 1,
    thermobox_temp_c INTEGER,
    fresh_baked_at TEXT,
    image_url TEXT NOT NULL DEFAULT '',
    stock_qty REAL NOT NULL DEFAULT 0 CHECK(stock_qty >= 0),
    min_stock_qty REAL NOT NULL DEFAULT 5,
    is_featured INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_store_barcode
    ON products(store_id, barcode) WHERE barcode != '';
CREATE INDEX IF NOT EXISTS idx_products_store_cat ON products(store_id, category);

CREATE TABLE IF NOT EXISTS medicine_batches (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    gtin TEXT NOT NULL,
    batch_no TEXT NOT NULL,
    expiry_date TEXT NOT NULL,
    gs1_code TEXT NOT NULL,
    qty_packs REAL NOT NULL DEFAULT 0 CHECK(qty_packs >= 0),
    is_expired_flag INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_batches_store_prod ON medicine_batches(store_id, product_id, expiry_date);

CREATE TABLE IF NOT EXISTS master_catalog (
    barcode TEXT PRIMARY KEY,
    origin_country TEXT NOT NULL,
    name_ru TEXT NOT NULL,
    name_fa TEXT NOT NULL,
    name_ps TEXT NOT NULL,
    name_en TEXT NOT NULL,
    category TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'unit',
    suggested_price_afn REAL NOT NULL,
    wholesale_usd REAL NOT NULL DEFAULT 0,
    blisters_per_pack INTEGER NOT NULL DEFAULT 1,
    inn_generic TEXT NOT NULL DEFAULT '',
    afda_reg_no TEXT NOT NULL DEFAULT '',
    halal_certified INTEGER NOT NULL DEFAULT 1,
    image_url TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS nasiya_customers (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    nahia TEXT NOT NULL DEFAULT '',
    credit_limit_afn REAL NOT NULL DEFAULT 5000,
    balance_afn REAL NOT NULL DEFAULT 0 CHECK(balance_afn >= 0),
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nasiya_ledger (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    customer_id INTEGER NOT NULL REFERENCES nasiya_customers(id),
    receipt_id INTEGER REFERENCES receipts(id),
    entry_type TEXT NOT NULL CHECK(entry_type IN ('charge','repayment')),
    amount_afn REAL NOT NULL CHECK(amount_afn > 0),
    balance_after_afn REAL NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS receipts (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    seq_no INTEGER NOT NULL,
    client_receipt_uuid TEXT NOT NULL UNIQUE,
    receipt_no TEXT NOT NULL UNIQUE,
    sale_channel TEXT NOT NULL CHECK(sale_channel IN ('pos','express','ussd','offline_sync')),
    cashier_id INTEGER REFERENCES users(id),
    subtotal_afn REAL NOT NULL,
    total_afn REAL NOT NULL,
    fee_afn REAL NOT NULL DEFAULT 0,
    fee_tier TEXT NOT NULL DEFAULT 'standard',
    cash_afn REAL NOT NULL DEFAULT 0,
    cash_usd REAL NOT NULL DEFAULT 0,
    hesabpay_afn REAL NOT NULL DEFAULT 0,
    mpaisa_afn REAL NOT NULL DEFAULT 0,
    nasiya_afn REAL NOT NULL DEFAULT 0,
    change_afn REAL NOT NULL DEFAULT 0,
    nasiya_customer_id INTEGER REFERENCES nasiya_customers(id),
    items_json TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    receipt_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_receipts_store_seq ON receipts(store_id, seq_no);

CREATE TABLE IF NOT EXISTS void_scans (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    user_id INTEGER REFERENCES users(id),
    barcode TEXT NOT NULL,
    product_name TEXT NOT NULL DEFAULT '',
    price_afn REAL NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT 'voided_before_sale',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS express_orders (
    id INTEGER PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    customer_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL DEFAULT '',
    customer_phone TEXT NOT NULL DEFAULT '',
    nahia TEXT NOT NULL,
    gps_lat REAL NOT NULL DEFAULT 34.5333,
    gps_lng REAL NOT NULL DEFAULT 69.1722,
    landmark_text TEXT NOT NULL DEFAULT '',
    voice_note_duration_sec INTEGER NOT NULL DEFAULT 0,
    leave_at_gate INTEGER NOT NULL DEFAULT 1,
    call_on_arrival INTEGER NOT NULL DEFAULT 1,
    pickup INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'cash_afn',
    cash_tendered_afn REAL NOT NULL DEFAULT 0,
    cash_tendered_usd REAL NOT NULL DEFAULT 0,
    subtotal_afn REAL NOT NULL,
    delivery_fee_afn REAL NOT NULL DEFAULT 0,
    total_afn REAL NOT NULL,
    courier_change_afn REAL NOT NULL DEFAULT 0,
    halal_seal_code TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('new','ready_for_courier','en_route','at_gate','delivered','completed')) DEFAULT 'new',
    items_json TEXT NOT NULL,
    receipt_id INTEGER REFERENCES receipts(id),
    courier_name TEXT NOT NULL DEFAULT 'Faridullah Noori',
    courier_phone TEXT NOT NULL DEFAULT '+93700554433',
    courier_rating REAL NOT NULL DEFAULT 4.95,
    ussd_source INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ussd_sessions (
    session_id TEXT PRIMARY KEY,
    phone TEXT NOT NULL,
    nahia TEXT NOT NULL DEFAULT 'Shahr-e-Naw',
    step TEXT NOT NULL DEFAULT 'menu',
    last_order_id INTEGER REFERENCES express_orders(id),
    otp_code TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scanners (
    id INTEGER PRIMARY KEY,
    serial_no TEXT NOT NULL UNIQUE,
    model TEXT NOT NULL DEFAULT 'XB-8505',
    wholesale_cost_usd REAL NOT NULL DEFAULT 40.0,
    store_id INTEGER REFERENCES stores(id),
    deposit_mode TEXT NOT NULL CHECK(deposit_mode IN ('in_stock','deposit_50','anchor_zero','returned')) DEFAULT 'in_stock',
    deposit_usd REAL NOT NULL DEFAULT 0,
    deposit_afn REAL NOT NULL DEFAULT 0,
    repair_cost_usd REAL NOT NULL DEFAULT 0,
    refund_usd REAL NOT NULL DEFAULT 0,
    refund_afn REAL NOT NULL DEFAULT 0,
    condition TEXT NOT NULL DEFAULT 'intact',
    assigned_at TEXT,
    returned_at TEXT,
    act_no TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS wallet_topups (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    method TEXT NOT NULL CHECK(method IN ('hesabpay','mpaisa','field_agent')),
    amount_afn REAL NOT NULL CHECK(amount_afn > 0),
    actor_id INTEGER REFERENCES users(id),
    reference TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_transfers (
    id INTEGER PRIMARY KEY,
    transfer_no TEXT NOT NULL UNIQUE,
    invoice_type TEXT NOT NULL DEFAULT 'transfer',
    from_location TEXT NOT NULL,
    supplier_name TEXT NOT NULL DEFAULT '',
    to_store_id INTEGER NOT NULL REFERENCES stores(id),
    status TEXT NOT NULL CHECK(status IN ('in_transit','received','discrepancy')) DEFAULT 'in_transit',
    items_json TEXT NOT NULL,
    total_afn REAL NOT NULL DEFAULT 0,
    receipt_photo_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    discrepancy_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    received_at TEXT
);

CREATE TABLE IF NOT EXISTS staff_members (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    full_name TEXT NOT NULL,
    role_title TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    monthly_salary_afn REAL NOT NULL DEFAULT 0 CHECK(monthly_salary_afn >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    hired_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_staff_store ON staff_members(store_id);

CREATE TABLE IF NOT EXISTS staff_expenses (
    id INTEGER PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    staff_id INTEGER REFERENCES staff_members(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK(category IN ('salary','advance','bonus','transport','rent_util','other')) DEFAULT 'salary',
    amount_afn REAL NOT NULL CHECK(amount_afn > 0),
    note TEXT NOT NULL DEFAULT '',
    expense_date TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staff_expenses_store_date ON staff_expenses(store_id, expense_date);
"""


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def now_kabul() -> datetime:
    return datetime.now(KABUL_TZ)


def today_kabul() -> str:
    return now_kabul().strftime("%Y-%m-%d")


def future_utc(hours: int = 72) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat(timespec="seconds")


def get_db_path(path=None) -> Path:
    return Path(path or os.environ.get("ASHNA_DB_PATH") or (ROOT / "data" / "ashna_express.sqlite3"))


def connect(path=None) -> sqlite3.Connection:
    file = get_db_path(path)
    file.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(file, timeout=15, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA busy_timeout = 15000")
    return db


@contextmanager
def transaction(db: sqlite3.Connection):
    if db.in_transaction:
        yield
        return
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise


def records(db: sqlite3.Connection, sql: str, args=()) -> list[dict]:
    return [dict(row) for row in db.execute(sql, args)]


def record(db: sqlite3.Connection, sql: str, args=()) -> dict | None:
    row = db.execute(sql, args).fetchone()
    return dict(row) if row else None


def scalar(db: sqlite3.Connection, sql: str, args=()):
    row = db.execute(sql, args).fetchone()
    return row[0] if row else None


def round_afn(value: float | Decimal) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def round_qty(value: float | Decimal) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP))


def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
    return f"{salt}:{digest}"


def password_matches(password: str, stored: str) -> bool:
    if ":" not in stored:
        return False
    salt = stored.split(":", 1)[0]
    return hmac.compare_digest(password_hash(password, salt), stored)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def normalize_digits(text: str) -> str:
    if not text:
        return ""
    trans = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    return text.translate(trans)


def compute_receipt_hash(prev_hash: str, receipt_no: str, store_id: int, total_afn: float, created_at: str) -> str:
    payload = f"{prev_hash}|{receipt_no}|{store_id}|{float(total_afn):.2f}|{created_at}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def get_uploads_dir(path=None) -> Path:
    d = get_db_path(path).parent / "uploads"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _ensure_migrations(db: sqlite3.Connection):
    cols = {r[1] for r in db.execute("PRAGMA table_info(stock_transfers)").fetchall()}
    additions = [
        ("invoice_type", "TEXT NOT NULL DEFAULT 'transfer'"),
        ("supplier_name", "TEXT NOT NULL DEFAULT ''"),
        ("total_afn", "REAL NOT NULL DEFAULT 0"),
        ("receipt_photo_url", "TEXT NOT NULL DEFAULT ''"),
        ("notes", "TEXT NOT NULL DEFAULT ''"),
    ]
    for col, ddl in additions:
        if col not in cols:
            db.execute(f"ALTER TABLE stock_transfers ADD COLUMN {col} {ddl}")

    db.execute(
        """CREATE TABLE IF NOT EXISTS staff_members (
            id INTEGER PRIMARY KEY,
            store_id INTEGER NOT NULL REFERENCES stores(id),
            full_name TEXT NOT NULL,
            role_title TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            monthly_salary_afn REAL NOT NULL DEFAULT 0 CHECK(monthly_salary_afn >= 0),
            active INTEGER NOT NULL DEFAULT 1,
            hired_at TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT ''
        )"""
    )
    db.execute("CREATE INDEX IF NOT EXISTS idx_staff_store ON staff_members(store_id)")

    db.execute(
        """CREATE TABLE IF NOT EXISTS staff_expenses (
            id INTEGER PRIMARY KEY,
            store_id INTEGER NOT NULL REFERENCES stores(id),
            staff_id INTEGER REFERENCES staff_members(id) ON DELETE SET NULL,
            category TEXT NOT NULL CHECK(category IN ('salary','advance','bonus','transport','rent_util','other')) DEFAULT 'salary',
            amount_afn REAL NOT NULL CHECK(amount_afn > 0),
            note TEXT NOT NULL DEFAULT '',
            expense_date TEXT NOT NULL,
            created_at TEXT NOT NULL
        )"""
    )
    db.execute("CREATE INDEX IF NOT EXISTS idx_staff_expenses_store_date ON staff_expenses(store_id, expense_date)")

    seeded = db.execute("SELECT value FROM settings WHERE key='seeded'").fetchone()
    if seeded and seeded[0] == "1":
        has_staff = db.execute("SELECT 1 FROM staff_members LIMIT 1").fetchone()
        if not has_staff:
            from .seed import seed_staff_and_expenses
            with transaction(db):
                seed_staff_and_expenses(db)


def ensure_initialized(db: sqlite3.Connection):
    row = db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='settings'"
    ).fetchone()
    if row:
        seeded = db.execute("SELECT value FROM settings WHERE key='seeded'").fetchone()
        if seeded and seeded[0] == "1":
            _ensure_migrations(db)
            return
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript(SCHEMA)
    _ensure_migrations(db)
    from .seed import seed
    with transaction(db):
        seed(db)
