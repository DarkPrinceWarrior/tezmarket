"""Core business services for Ashna POS (XB-8505), AFDA Pharmacy, Express & Cloud."""

from datetime import date, datetime, timedelta
from decimal import Decimal
import json
import re
import sqlite3
import uuid

from .db import (
    USD_RATE_AFN,
    compute_receipt_hash,
    future_utc,
    normalize_digits,
    now_kabul,
    now_utc,
    record,
    records,
    round_afn,
    round_qty,
    today_kabul,
)


class RuleViolation(Exception):
    def __init__(self, status: int, message: str):
        self.status = status
        self.message = message
        super().__init__(message)


CASHIER_HIDDEN_FIELDS = ("wholesale_usd",)

COMMISSION_RULES = [
    {
        "tier": "welcome_free",
        "title_ru": "Приветственный пакет",
        "condition_ru": "Первые 500 чеков новой точки",
        "fee_afn": 0.0,
        "fee_display": "0 ؋",
        "description_ru": "Приветственный пакет (первые 500 чеков новой точки) — 0 ؋ за чек",
    },
    {
        "tier": "micro_under_50",
        "title_ru": "Микропокупка",
        "condition_ru": "Сумма чека < 50 ؋",
        "fee_afn": 0.25,
        "fee_display": "0.25 ؋",
        "description_ru": "Микропокупка (сумма чека < 50 ؋) — 0.25 ؋ за чек",
    },
    {
        "tier": "standard",
        "title_ru": "Стандартный чек",
        "condition_ru": "Сумма чека ≥ 50 ؋",
        "fee_afn": 1.50,
        "fee_display": "1.50 ؋",
        "description_ru": "Стандартный чек (сумма чека ≥ 50 ؋) — 1.50 ؋ за чек",
    },
]


def describe_commission(fee_tier: str, fee_afn: float, total_afn: float) -> str:
    tier = (fee_tier or "").strip()
    fee = float(fee_afn or 0.0)
    total = float(total_afn or 0.0)
    if tier == "welcome_free":
        return "Приветственный пакет (500 чеков): 0 ؋"
    if tier == "micro_under_50":
        return f"Микрочек (< 50 ؋): {fee:.2f} ؋"
    if tier == "standard":
        return f"Стандартный чек (≥ 50 ؋): {fee:.2f} ؋"
    if fee <= 0.0:
        return "Приветственный пакет (500 чеков): 0 ؋"
    if total < 50.0:
        return f"Микрочек (< 50 ؋): {fee:.2f} ؋"
    return f"Стандартный чек (≥ 50 ؋): {fee:.2f} ؋"


def classify_receipt_payment(receipt: dict, usd_rate: float = USD_RATE_AFN) -> dict:
    total_afn = round_afn(float(receipt.get("total_afn") or 0.0))
    nasiya_afn = round_afn(max(0.0, float(receipt.get("nasiya_afn") or 0.0)))
    rate = float(usd_rate or USD_RATE_AFN)
    gross_paid = (
        float(receipt.get("cash_afn") or 0.0)
        + float(receipt.get("cash_usd") or 0.0) * rate
        + float(receipt.get("hesabpay_afn") or 0.0)
        + float(receipt.get("mpaisa_afn") or 0.0)
    )
    change_afn = float(receipt.get("change_afn") or 0.0)
    paid_afn = round_afn(min(total_afn, max(0.0, gross_paid - change_afn)))
    unpaid_afn = nasiya_afn if nasiya_afn > 0.01 else 0.0
    if nasiya_afn <= 0.01:
        payment_status = "paid"
    elif paid_afn <= 0.01:
        payment_status = "unpaid"
    else:
        payment_status = "partial"
    return {
        "paid_afn": paid_afn,
        "unpaid_afn": unpaid_afn,
        "payment_status": payment_status,
    }


def enrich_receipt(receipt: dict, usd_rate: float = USD_RATE_AFN) -> dict:
    r = dict(receipt)
    if "items" not in r:
        try:
            r["items"] = json.loads(r.get("items_json") or "[]")
        except (TypeError, ValueError):
            r["items"] = []
    pay_info = classify_receipt_payment(r, usd_rate=usd_rate)
    r["paid_afn"] = pay_info["paid_afn"]
    r["unpaid_afn"] = pay_info["unpaid_afn"]
    r["payment_status"] = pay_info["payment_status"]
    r["commission_rule_label"] = describe_commission(
        r.get("fee_tier") or "standard",
        float(r.get("fee_afn") or 0.0),
        float(r.get("total_afn") or 0.0),
    )
    return r


def sanitize_product(product: dict, role: str) -> dict:
    p = dict(product)
    if role in ("cashier", "customer", "courier", "guest"):
        for f in CASHIER_HIDDEN_FIELDS:
            p.pop(f, None)
    return p


def _parse_yymmdd(yymmdd: str) -> str:
    yy = int(yymmdd[0:2])
    mm = int(yymmdd[2:4])
    dd = int(yymmdd[4:6])
    year = 2000 + yy
    if dd == 0:
        if mm == 12:
            dd = 31
        else:
            dd = (date(year, mm + 1, 1) - timedelta(days=1)).day
    parsed = date(year, mm, dd)
    return parsed.strftime("%Y-%m-%d")


def parse_gs1_datamatrix(raw_code: str) -> dict | None:
    code = normalize_digits(raw_code.strip()).replace("\x1d", "")
    # Format 1: Parenthesized HRI (01)14digits(17)6digits(10)batch...
    m_hri = re.match(
        r"^\(01\)(\d{14})(?:.*?\(17\)(\d{6}))?(?:.*?\(10\)([^\(]+))?(?:.*?\(21\)([^\(]+))?$",
        code,
    )
    if m_hri:
        gtin = m_hri.group(1)
        yymmdd = m_hri.group(2)
        batch_no = (m_hri.group(3) or "BATCH").strip()
        expiry_date = _parse_yymmdd(yymmdd) if yymmdd else None
        return {"gtin": gtin, "expiry_date": expiry_date, "batch_no": batch_no, "raw": code}

    # Format 2: Raw GS1 string starting with 01 + 14-digit GTIN + 17 + 6-digit YYMMDD + 10 + batch
    m_raw = re.match(r"^01(\d{14})17(\d{6})10(.+)$", code)
    if m_raw:
        gtin = m_raw.group(1)
        yymmdd = m_raw.group(2)
        batch_part = m_raw.group(3).split("(21)")[0].strip()
        try:
            expiry_date = _parse_yymmdd(yymmdd)
        except ValueError:
            return None
        return {"gtin": gtin, "expiry_date": expiry_date, "batch_no": batch_part, "raw": code}

    return None


def _find_product_by_barcode(db: sqlite3.Connection, store_id: int, barcode: str) -> dict | None:
    p = record(
        db,
        "SELECT * FROM products WHERE store_id=? AND barcode=? AND active=1",
        (store_id, barcode),
    )
    if p:
        return p
    stripped = barcode.lstrip("0")
    if stripped:
        p = record(
            db,
            "SELECT * FROM products WHERE store_id=? AND ltrim(barcode, '0')=? AND active=1",
            (store_id, stripped),
        )
    return p


def scan_barcode(
    db: sqlite3.Connection,
    store_id: int,
    raw_code: str,
    role: str = "operator",
    user_id: int | None = None,
) -> dict:
    code = normalize_digits((raw_code or "").strip())
    if not code:
        raise RuleViolation(400, "Штрихкод или QR-код пуст")

    upper = code.upper()

    # 1. HesabPay QR card: HESABPAY:<phone>:<token>
    if upper.startswith("HESABPAY:"):
        parts = code.split(":", 2)
        phone = parts[1] if len(parts) > 1 else ""
        token = parts[2] if len(parts) > 2 else ""
        return {
            "scan_type": "hesabpay_qr",
            "blocked_expired": False,
            "wallet_provider": "HesabPay",
            "phone": phone,
            "token": token,
            "verified": True,
            "code": code,
        }

    # 2. Return Receipt QR: RECEIPT:<receipt_no>
    if upper.startswith("RECEIPT:"):
        receipt_no = code.split(":", 1)[1].strip()
        rec = record(db, "SELECT * FROM receipts WHERE receipt_no=?", (receipt_no,))
        if not rec:
            return {
                "scan_type": "receipt_not_found",
                "blocked_expired": False,
                "receipt_no": receipt_no,
                "code": code,
            }
        store_row = record(db, "SELECT usd_rate_afn FROM stores WHERE id=?", (rec["store_id"],))
        rec["items"] = json.loads(rec["items_json"])
        enriched = enrich_receipt(rec, usd_rate=store_row["usd_rate_afn"] if store_row else USD_RATE_AFN)
        return {
            "scan_type": "receipt_qr",
            "blocked_expired": False,
            "receipt": enriched,
            "code": code,
        }

    # 3. GS1 DataMatrix (2D Pharmacy barcode)
    gs1 = parse_gs1_datamatrix(code)
    if gs1:
        gtin = gs1["gtin"]
        prod = _find_product_by_barcode(db, store_id, gtin)
        batch = record(
            db,
            """SELECT * FROM medicine_batches
               WHERE store_id=? AND gtin=? AND (batch_no=? OR gs1_code=?)
               ORDER BY id DESC LIMIT 1""",
            (store_id, gtin, gs1["batch_no"], gs1["raw"]),
        )
        expiry_date = gs1["expiry_date"] or (batch["expiry_date"] if batch else None)
        today_str = today_kabul()
        is_expired = bool(
            (expiry_date and expiry_date < today_str)
            or (batch and batch["is_expired_flag"] == 1)
        )
        sanitized_prod = sanitize_product(prod, role) if prod else None
        if is_expired:
            db.execute(
                """INSERT INTO void_scans(store_id, user_id, barcode, product_name, price_afn, reason, created_at)
                   VALUES(?,?,?,?,?,?,?)""",
                (
                    store_id,
                    user_id,
                    code,
                    (prod["name_ru"] if prod else gtin),
                    (prod["price_afn"] if prod else 0.0),
                    "afda_expired_blocked",
                    now_utc(),
                ),
            )
            return {
                "scan_type": "expired_blocked",
                "blocked_expired": True,
                "reason": "AFDA_EXPIRED_BATCH",
                "message": f"AFDA БЛОКИРОВКА: Препарат просрочен ({expiry_date}, партия {gs1['batch_no']})",
                "gtin": gtin,
                "batch_no": gs1["batch_no"],
                "expiry_date": expiry_date,
                "product": sanitized_prod,
                "batch": batch,
                "code": code,
            }
        return {
            "scan_type": "gs1_valid",
            "blocked_expired": False,
            "gtin": gtin,
            "batch_no": gs1["batch_no"],
            "expiry_date": expiry_date,
            "product": sanitized_prod,
            "batch": batch,
            "code": code,
        }

    # 4. Weighable EAN-13 (Prefix 20..29)
    if len(code) == 13 and code.isdigit() and 20 <= int(code[:2]) <= 29:
        prefix_plu = code[:7]
        weight_grams = int(code[7:12])
        weight_kg = round(weight_grams / 1000.0, 3) if weight_grams > 0 else 1.0
        prod = record(
            db,
            "SELECT * FROM products WHERE store_id=? AND barcode LIKE ? AND active=1 LIMIT 1",
            (store_id, f"{prefix_plu}%"),
        )
        if prod:
            return {
                "scan_type": "weighable",
                "blocked_expired": False,
                "weight_kg": weight_kg,
                "sale_unit": "kg",
                "product": sanitize_product(prod, role),
                "code": code,
            }

    # 5. Exact store product match (EAN-13 / SKU)
    prod = _find_product_by_barcode(db, store_id, code)
    if prod:
        # Check if pharmacy product only has expired batches
        batches = records(
            db,
            "SELECT * FROM medicine_batches WHERE store_id=? AND product_id=? ORDER BY expiry_date ASC",
            (store_id, prod["id"]),
        )
        today_str = today_kabul()
        valid_batches = [b for b in batches if b["is_expired_flag"] == 0 and b["expiry_date"] >= today_str and b["qty_packs"] > 0]
        if prod["category"] == "pharmacy" and batches and not valid_batches:
            return {
                "scan_type": "expired_blocked",
                "blocked_expired": True,
                "reason": "AFDA_EXPIRED_BATCH",
                "message": "AFDA БЛОКИРОВКА: Все партии препарата на складе просрочены",
                "product": sanitize_product(prod, role),
                "batch": batches[0],
                "expiry_date": batches[0]["expiry_date"],
                "batch_no": batches[0]["batch_no"],
                "code": code,
            }
        return {
            "scan_type": "product",
            "blocked_expired": False,
            "product": sanitize_product(prod, role),
            "fefo_batch": valid_batches[0] if valid_batches else None,
            "code": code,
        }

    # 6. Master Kabul Barcode Dictionary (25k regional SKUs)
    master = record(db, "SELECT * FROM master_catalog WHERE barcode=?", (code,))
    if master:
        m = dict(master)
        if role in ("cashier", "customer", "courier", "guest"):
            m.pop("wholesale_usd", None)
        return {
            "scan_type": "master_catalog_hit",
            "blocked_expired": False,
            "master_item": m,
            "code": code,
        }

    return {
        "scan_type": "not_found",
        "blocked_expired": False,
        "barcode": code,
        "code": code,
    }


def create_quick_sku(db: sqlite3.Connection, payload: dict, role: str = "operator") -> dict:
    store_id = int(payload.get("store_id") or 1)
    barcode = normalize_digits(str(payload.get("barcode") or "").strip())
    if not barcode:
        raise RuleViolation(400, "Штрихкод обязателен для быстрого заведения")

    store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    if not store:
        raise RuleViolation(404, "Торговая точка не найдена")

    master = record(db, "SELECT * FROM master_catalog WHERE barcode=?", (barcode,))
    price_afn = float(payload.get("price_afn") or (master["suggested_price_afn"] if master else 0))
    if price_afn <= 0:
        raise RuleViolation(400, "Цена продажи в AFN должна быть больше 0")

    stock_qty = float(payload.get("stock_qty") if payload.get("stock_qty") is not None else 20.0)
    min_stock_qty = float(payload.get("min_stock_qty") if payload.get("min_stock_qty") is not None else 5.0)
    if min_stock_qty < 0:
        min_stock_qty = 0.0
    name_ru = (payload.get("name_ru") or (master["name_ru"] if master else f"Новый товар {barcode}")).strip()
    name_fa = (payload.get("name_fa") or (master["name_fa"] if master else name_ru)).strip()
    name_ps = (payload.get("name_ps") or (master["name_ps"] if master else name_fa)).strip()
    name_en = (payload.get("name_en") or (master["name_en"] if master else name_ru)).strip()
    category = payload.get("category") or (master["category"] if master else "general")
    unit = payload.get("unit") or (master["unit"] if master else "unit")
    wholesale_usd = float(payload.get("wholesale_usd") or (master["wholesale_usd"] if master else round(price_afn / USD_RATE_AFN * 0.8, 2)))
    blisters_per_pack = int(payload.get("blisters_per_pack") or (master["blisters_per_pack"] if master else 1))
    inn_generic = payload.get("inn_generic") or (master["inn_generic"] if master else "")
    afda_reg_no = payload.get("afda_reg_no") or (master["afda_reg_no"] if master else "")
    image_url = payload.get("image_url") or (master["image_url"] if master else "/media/tea.jpg")

    existing = _find_product_by_barcode(db, store_id, barcode)
    if existing:
        db.execute(
            """UPDATE products SET price_afn=?, stock_qty=stock_qty+?, min_stock_qty=?, name_ru=?, name_fa=?
               WHERE id=?""",
            (price_afn, stock_qty, min_stock_qty, name_ru, name_fa, existing["id"]),
        )
        updated = record(db, "SELECT * FROM products WHERE id=?", (existing["id"],))
        return sanitize_product(updated, role)

    sku = f"S{store_id}-QK-{barcode[-6:]}"
    cur = db.execute(
        """INSERT INTO products(
            store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
            price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
            afda_reg_no, halal_certified, image_url, stock_qty, min_stock_qty, is_featured, active
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,1)""",
        (
            store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
            price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
            afda_reg_no, image_url, stock_qty, min_stock_qty, 1,
        ),
    )
    created = record(db, "SELECT * FROM products WHERE id=?", (cur.lastrowid,))
    return sanitize_product(created, role)


def _deduct_pharmacy_batches_fefo(
    db: sqlite3.Connection,
    store_id: int,
    product_id: int,
    qty_packs_needed: float,
    specified_batch_no: str | None = None,
) -> list[dict]:
    today_str = today_kabul()
    all_batches = records(
        db,
        "SELECT * FROM medicine_batches WHERE store_id=? AND product_id=? ORDER BY expiry_date ASC, id ASC",
        (store_id, product_id),
    )
    if specified_batch_no:
        target = next((b for b in all_batches if b["batch_no"] == specified_batch_no), None)
        if target and (target["is_expired_flag"] == 1 or target["expiry_date"] < today_str):
            raise RuleViolation(
                400,
                f"AFDA BLOCK: Партия {specified_batch_no} просрочена ({target['expiry_date']})",
            )
        if target:
            new_qty = max(0.0, round_qty(Decimal(str(target["qty_packs"])) - Decimal(str(qty_packs_needed))))
            db.execute("UPDATE medicine_batches SET qty_packs=? WHERE id=?", (new_qty, target["id"]))
            return [{"batch_no": target["batch_no"], "expiry_date": target["expiry_date"], "qty_packs": qty_packs_needed}]

    if not all_batches:
        return []

    valid_batches = [
        b for b in all_batches
        if b["is_expired_flag"] == 0 and b["expiry_date"] >= today_str and b["qty_packs"] > 0
    ]
    if not valid_batches:
        raise RuleViolation(
            400,
            "AFDA BLOCK: Все доступные партии лекарства просрочены",
        )

    remaining = Decimal(str(qty_packs_needed))
    used = []
    for b in valid_batches:
        if remaining <= Decimal("0"):
            break
        avail = Decimal(str(b["qty_packs"]))
        take = min(avail, remaining)
        new_qty = round_qty(avail - take)
        db.execute("UPDATE medicine_batches SET qty_packs=? WHERE id=?", (new_qty, b["id"]))
        used.append({"batch_no": b["batch_no"], "expiry_date": b["expiry_date"], "qty_packs": float(take)})
        remaining -= take
    return used


def process_pos_checkout(
    db: sqlite3.Connection,
    payload: dict,
    user_id: int | None = None,
    role: str = "operator",
) -> dict:
    store_id = int(payload.get("store_id") or 1)
    client_uuid = (payload.get("client_receipt_uuid") or str(uuid.uuid4())).strip()

    # Idempotency check
    existing_rec = record(db, "SELECT * FROM receipts WHERE client_receipt_uuid=?", (client_uuid,))
    if existing_rec:
        store = record(db, "SELECT * FROM stores WHERE id=?", (existing_rec["store_id"],))
        existing_rec["items"] = json.loads(existing_rec["items_json"])
        enriched = enrich_receipt(existing_rec, usd_rate=store["usd_rate_afn"] if store else USD_RATE_AFN)
        return {"receipt": enriched, "store": store, "idempotent_replay": True}

    store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    if not store:
        raise RuleViolation(404, "Торговая точка не найдена")

    items_in = payload.get("items") or []
    if not items_in:
        raise RuleViolation(400, "Корзина пуста")

    sale_channel = payload.get("sale_channel") or "pos"
    if sale_channel not in ("pos", "express", "ussd", "offline_sync"):
        sale_channel = "pos"

    today_str = today_kabul()
    receipt_lines = []
    subtotal_dec = Decimal("0.00")

    for line in items_in:
        qty_raw = Decimal(str(line.get("qty") or 1))
        if qty_raw <= 0:
            raise RuleViolation(400, "Количество товара должно быть больше нуля")

        # Validate GS1 code if supplied
        gs1_batch_no = line.get("batch_no")
        if line.get("gs1_code"):
            gs1 = parse_gs1_datamatrix(line["gs1_code"])
            if gs1:
                if gs1["expiry_date"] and gs1["expiry_date"] < today_str:
                    raise RuleViolation(
                        400,
                        f"AFDA BLOCK: Просроченный препарат ({gs1['expiry_date']}, партия {gs1['batch_no']})",
                    )
                gs1_batch_no = gs1["batch_no"]

        prod = None
        if line.get("product_id"):
            prod = record(
                db,
                "SELECT * FROM products WHERE id=? AND store_id=? AND active=1",
                (int(line["product_id"]), store_id),
            )
        if not prod and line.get("barcode"):
            prod = _find_product_by_barcode(db, store_id, normalize_digits(str(line["barcode"])))
        if not prod and line.get("gs1_code"):
            gs1 = parse_gs1_datamatrix(line["gs1_code"])
            if gs1:
                prod = _find_product_by_barcode(db, store_id, gs1["gtin"])

        if not prod:
            raise RuleViolation(404, f"Товар не найден в точке #{store_id}")

        sale_unit = (line.get("sale_unit") or prod["unit"] or "unit").lower()
        if sale_unit not in ("unit", "pack", "blister", "kg", "seer"):
            sale_unit = prod["unit"]

        blisters_per_pack = max(1, int(prod["blisters_per_pack"] or 1))
        base_price = Decimal(str(prod["price_afn"]))

        if sale_unit == "seer":
            stock_deduct_dec = qty_raw * Decimal("7.0")
            unit_price_dec = base_price * Decimal("7.0")
        elif sale_unit == "blister":
            stock_deduct_dec = qty_raw / Decimal(blisters_per_pack)
            unit_price_dec = base_price / Decimal(blisters_per_pack)
        else:
            stock_deduct_dec = qty_raw
            unit_price_dec = base_price

        line_total = round_afn(unit_price_dec * qty_raw)
        subtotal_dec += Decimal(str(line_total))

        # Pharmacy AFDA check & FEFO deduction
        batch_used = []
        if prod["category"] == "pharmacy" or gs1_batch_no:
            batch_used = _deduct_pharmacy_batches_fefo(
                db, store_id, prod["id"], float(stock_deduct_dec), gs1_batch_no
            )

        # Deduct stock
        current_stock = Decimal(str(prod["stock_qty"]))
        new_stock = round_qty(max(Decimal("0"), current_stock - stock_deduct_dec))
        db.execute("UPDATE products SET stock_qty=? WHERE id=?", (new_stock, prod["id"]))

        receipt_lines.append({
            "product_id": prod["id"],
            "sku": prod["sku"],
            "barcode": prod["barcode"],
            "name_ru": prod["name_ru"],
            "name_fa": prod["name_fa"],
            "name_ps": prod["name_ps"],
            "name_en": prod["name_en"],
            "qty": float(qty_raw),
            "sale_unit": sale_unit,
            "stock_deducted": round_qty(stock_deduct_dec),
            "unit_price_afn": round_afn(unit_price_dec),
            "line_total_afn": line_total,
            "afda_reg_no": prod["afda_reg_no"],
            "dosage": prod["dosage"],
            "batches": batch_used,
        })

    subtotal_afn = round_afn(subtotal_dec)
    total_afn = subtotal_afn

    payments = payload.get("payments") or {}
    cash_afn = float(payments.get("cash_afn") or 0.0)
    cash_usd = float(payments.get("cash_usd") or 0.0)
    hesabpay_afn = float(payments.get("hesabpay_afn") or 0.0)
    mpaisa_afn = float(payments.get("mpaisa_afn") or 0.0)
    nasiya_afn = float(payments.get("nasiya_afn") or 0.0)
    nasiya_customer_id = payload.get("nasiya_customer_id")

    # Default to exact cash_afn if no payments provided
    if cash_afn == 0 and cash_usd == 0 and hesabpay_afn == 0 and mpaisa_afn == 0 and nasiya_afn == 0:
        cash_afn = total_afn

    # Nasiya credit limit enforcement
    if nasiya_afn > 0:
        if not nasiya_customer_id:
            raise RuleViolation(400, "Выберите соседа для записи долга Насия")
        nc = record(
            db,
            "SELECT * FROM nasiya_customers WHERE id=? AND store_id=?",
            (int(nasiya_customer_id), store_id),
        )
        if not nc:
            raise RuleViolation(404, "Покупатель Насия не найден")
        new_debt = round_afn(nc["balance_afn"] + nasiya_afn)
        if new_debt > nc["credit_limit_afn"] + 0.01:
            raise RuleViolation(
                400,
                f"Превышен лимит Насия ({nc['credit_limit_afn']} AFN). Текущий долг: {nc['balance_afn']} AFN",
            )
    else:
        nc = None
        new_debt = 0.0

    paid_equivalent = (
        cash_afn
        + round_afn(cash_usd * store["usd_rate_afn"])
        + hesabpay_afn
        + mpaisa_afn
        + nasiya_afn
    )
    change_afn = round_afn(max(0.0, paid_equivalent - total_afn))

    # Hash chain calculation
    next_seq = int(store["receipt_seq"]) + 1
    prev_hash = store["last_receipt_hash"]
    receipt_no = f"KBL-{store_id:02d}-{next_seq:06d}"
    created_at = payload.get("created_at") or now_utc()
    receipt_hash = compute_receipt_hash(prev_hash, receipt_no, store_id, total_afn, created_at)

    # Per-receipt fee & 72h grace mode
    free_rem = int(store["free_receipts_remaining"] or 0)
    wallet_bal = float(store["wallet_balance_afn"] or 0.0)
    if free_rem > 0:
        fee_afn = 0.0
        fee_tier = "welcome_free"
        new_free = free_rem - 1
        new_wallet = wallet_bal
    elif total_afn < 50.0:
        fee_afn = 0.25
        fee_tier = "micro_under_50"
        new_free = 0
        new_wallet = round_afn(wallet_bal - fee_afn)
    else:
        fee_afn = 1.5
        fee_tier = "standard"
        new_free = 0
        new_wallet = round_afn(wallet_bal - fee_afn)

    if new_wallet <= 0.0:
        new_wallet = 0.0
        grace_until = store["grace_until"] or future_utc(72)
        express_enabled = 0
    else:
        grace_until = store["grace_until"]
        express_enabled = store["express_enabled"]

    cur = db.execute(
        """INSERT INTO receipts(
            store_id, seq_no, client_receipt_uuid, receipt_no, sale_channel, cashier_id,
            subtotal_afn, total_afn, fee_afn, fee_tier, cash_afn, cash_usd, hesabpay_afn,
            mpaisa_afn, nasiya_afn, change_afn, nasiya_customer_id, items_json, prev_hash,
            receipt_hash, created_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            store_id, next_seq, client_uuid, receipt_no, sale_channel, user_id,
            subtotal_afn, total_afn, fee_afn, fee_tier, cash_afn, cash_usd, hesabpay_afn,
            mpaisa_afn, nasiya_afn, change_afn, nasiya_customer_id,
            json.dumps(receipt_lines, ensure_ascii=False), prev_hash, receipt_hash, created_at,
        ),
    )
    receipt_id = cur.lastrowid

    if nc and nasiya_afn > 0:
        db.execute(
            "UPDATE nasiya_customers SET balance_afn=?, updated_at=? WHERE id=?",
            (new_debt, created_at, nc["id"]),
        )
        db.execute(
            """INSERT INTO nasiya_ledger(
                store_id, customer_id, receipt_id, entry_type, amount_afn, balance_after_afn, note, created_at
            ) VALUES(?,?,?,?,?,?,?,?)""",
            (store_id, nc["id"], receipt_id, "charge", nasiya_afn, new_debt, f"Чек {receipt_no}", created_at),
        )

    db.execute(
        """UPDATE stores SET
            wallet_balance_afn=?, free_receipts_remaining=?, grace_until=?,
            express_enabled=?, last_receipt_hash=?, receipt_seq=?
           WHERE id=?""",
        (new_wallet, new_free, grace_until, express_enabled, receipt_hash, next_seq, store_id),
    )

    rec = record(db, "SELECT * FROM receipts WHERE id=?", (receipt_id,))
    rec["items"] = receipt_lines
    updated_store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    enriched = enrich_receipt(rec, usd_rate=updated_store["usd_rate_afn"] if updated_store else USD_RATE_AFN)
    return {"receipt": enriched, "store": updated_store, "idempotent_replay": False}


def _next_halal_seal_num(db: sqlite3.Connection) -> int:
    rows = records(db, "SELECT halal_seal_code FROM express_orders")
    max_num = 881
    for r in rows:
        m = re.search(r"(\d+)", str(r.get("halal_seal_code") or ""))
        if m:
            max_num = max(max_num, int(m.group(1)))
    return max_num + 1


def create_express_order(db: sqlite3.Connection, payload: dict, user_id: int | None = None) -> dict:
    store_id = int(payload.get("store_id") or 1)
    store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    if not store:
        raise RuleViolation(404, "Даркстор или точка не найдены")
    if not store["express_enabled"]:
        raise RuleViolation(400, "Витрина Ashna Express временно на паузе из-за нулевого кошелька точки")

    items_in = payload.get("items") or []
    if not items_in:
        raise RuleViolation(400, "Корзина заказа пуста")

    order_items = []
    subtotal_dec = Decimal("0.00")
    for line in items_in:
        pid = int(line.get("product_id"))
        qty = float(line.get("qty") or 1)
        if qty <= 0:
            raise RuleViolation(400, "Количество товара должно быть больше 0")
        prod = record(db, "SELECT * FROM products WHERE id=? AND store_id=? AND active=1", (pid, store_id))
        if not prod:
            raise RuleViolation(404, f"Товар #{pid} не найден в магазине #{store_id}")
        sale_unit = line.get("sale_unit") or prod["unit"]
        blisters = max(1, int(prod["blisters_per_pack"] or 1))
        unit_price = Decimal(str(prod["price_afn"]))
        if sale_unit == "blister":
            unit_price = unit_price / Decimal(blisters)
        elif sale_unit == "seer":
            unit_price = unit_price * Decimal("7.0")
        line_total = round_afn(unit_price * Decimal(str(qty)))
        subtotal_dec += Decimal(str(line_total))
        order_items.append({
            "product_id": prod["id"],
            "name_ru": prod["name_ru"],
            "name_fa": prod["name_fa"],
            "name_ps": prod["name_ps"],
            "name_en": prod["name_en"],
            "barcode": prod["barcode"],
            "qty": qty,
            "sale_unit": sale_unit,
            "price_afn": round_afn(unit_price),
            "line_total_afn": line_total,
        })

    subtotal_afn = round_afn(subtotal_dec)
    pickup = 1 if payload.get("pickup") else 0
    delivery_fee_afn = 0.0 if (pickup or subtotal_afn >= 350.0) else 35.0
    total_afn = round_afn(subtotal_afn + delivery_fee_afn)

    payment_method = payload.get("payment_method") or "cash_afn"
    cash_tendered_afn = float(payload.get("cash_tendered_afn") or 0.0)
    cash_tendered_usd = float(payload.get("cash_tendered_usd") or 0.0)

    if payment_method == "cash_usd" and cash_tendered_usd > 0:
        effective_afn = round_afn(cash_tendered_usd * store["usd_rate_afn"])
        courier_change_afn = round_afn(max(0.0, effective_afn - total_afn))
    elif payment_method == "cash_afn" and cash_tendered_afn > 0:
        courier_change_afn = round_afn(max(0.0, cash_tendered_afn - total_afn))
    else:
        courier_change_afn = 0.0

    seal_num = _next_halal_seal_num(db)
    halal_seal_code = f"#{seal_num}"
    order_no = f"ORD-KBL-{seal_num:04d}"
    nahia = (payload.get("nahia") or store["nahia"] or "Shahr-e-Naw").strip()
    nahia_row = record(db, "SELECT * FROM nahias WHERE slug=?", (nahia,))
    gps_lat = float(payload.get("gps_lat") or (nahia_row["center_lat"] if nahia_row else 34.5333))
    gps_lng = float(payload.get("gps_lng") or (nahia_row["center_lng"] if nahia_row else 69.1722))
    now_iso = now_utc()

    cur = db.execute(
        """INSERT INTO express_orders(
            order_no, store_id, customer_id, customer_name, customer_phone, nahia,
            gps_lat, gps_lng, landmark_text, voice_note_duration_sec, leave_at_gate,
            call_on_arrival, pickup, payment_method, cash_tendered_afn, cash_tendered_usd,
            subtotal_afn, delivery_fee_afn, total_afn, courier_change_afn, halal_seal_code,
            status, items_json, ussd_source, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'new',?,?,?,?)""",
        (
            order_no, store_id, user_id,
            (payload.get("customer_name") or "Покупатель Кабула").strip(),
            normalize_digits(str(payload.get("customer_phone") or "+93700000000")),
            nahia, gps_lat, gps_lng,
            (payload.get("landmark_text") or "У ворот двора, позвонить по приезду").strip(),
            int(payload.get("voice_note_duration_sec") or 0),
            1 if payload.get("leave_at_gate", True) else 0,
            1 if payload.get("call_on_arrival", True) else 0,
            pickup, payment_method, cash_tendered_afn, cash_tendered_usd,
            subtotal_afn, delivery_fee_afn, total_afn, courier_change_afn,
            halal_seal_code, json.dumps(order_items, ensure_ascii=False),
            1 if payload.get("ussd_source") else 0, now_iso, now_iso,
        ),
    )
    order = record(db, "SELECT * FROM express_orders WHERE id=?", (cur.lastrowid,))
    order["items"] = order_items
    order["eta_minutes"] = store["eta_minutes"]
    return order


def pick_express_order(db: sqlite3.Connection, order_id: int, payload: dict, user_id: int | None = None) -> dict:
    order = record(db, "SELECT * FROM express_orders WHERE id=?", (order_id,))
    if not order:
        raise RuleViolation(404, "Экспресс-заказ не найден")
    if order["status"] != "new":
        raise RuleViolation(400, f"Нельзя собрать заказ в статусе '{order['status']}'")

    scanned = payload.get("scanned_barcodes") or []
    for code in scanned:
        scan_res = scan_barcode(db, order["store_id"], str(code), user_id=user_id)
        if scan_res.get("blocked_expired"):
            raise RuleViolation(400, scan_res.get("message") or "AFDA BLOCK: Просроченный товар")

    items = json.loads(order["items_json"])
    halal_seal = (payload.get("halal_seal_code") or order["halal_seal_code"]).strip()

    # Record receipt & deduct inventory & wallet fee
    if order["payment_method"] == "hesabpay":
        payments = {"hesabpay_afn": order["total_afn"]}
    elif order["payment_method"] == "mpaisa":
        payments = {"mpaisa_afn": order["total_afn"]}
    elif order["payment_method"] == "cash_usd":
        payments = {"cash_usd": order["cash_tendered_usd"]}
    else:
        payments = {"cash_afn": order["cash_tendered_afn"] or order["total_afn"]}

    checkout_res = process_pos_checkout(
        db,
        {
            "store_id": order["store_id"],
            "client_receipt_uuid": f"express-order-{order['id']}",
            "sale_channel": "ussd" if order["ussd_source"] else "express",
            "items": items,
            "payments": payments,
        },
        user_id=user_id,
    )
    receipt = checkout_res["receipt"]
    now_iso = now_utc()
    db.execute(
        """UPDATE express_orders SET
            halal_seal_code=?, receipt_id=?, status='ready_for_courier', updated_at=?
           WHERE id=?""",
        (halal_seal, receipt["id"], now_iso, order_id),
    )
    updated = record(db, "SELECT * FROM express_orders WHERE id=?", (order_id,))
    updated["items"] = items
    return {
        "order": updated,
        "receipt": receipt,
        "store": checkout_res["store"],
        "courier_change_issued_afn": updated["courier_change_afn"],
    }


COURIER_TRANSITIONS = {
    "depart": ("ready_for_courier", "en_route"),
    "call_at_gate": ("en_route", "at_gate"),
    "deliver": ("at_gate", "delivered"),
    "settle_cash": ("delivered", "completed"),
}


def advance_courier_status(db: sqlite3.Connection, order_id: int, action: str) -> dict:
    order = record(db, "SELECT * FROM express_orders WHERE id=?", (order_id,))
    if not order:
        raise RuleViolation(404, "Заказ не найден")
    if action not in COURIER_TRANSITIONS:
        raise RuleViolation(400, f"Неизвестное действие курьера: {action}")
    expected_from, target_status = COURIER_TRANSITIONS[action]
    if order["status"] != expected_from:
        raise RuleViolation(
            400,
            f"Действие '{action}' требует статус '{expected_from}', сейчас '{order['status']}'",
        )
    now_iso = now_utc()
    db.execute(
        "UPDATE express_orders SET status=?, updated_at=? WHERE id=?",
        (target_status, now_iso, order_id),
    )
    updated = record(db, "SELECT * FROM express_orders WHERE id=?", (order_id,))
    updated["items"] = json.loads(updated["items_json"])
    return updated


def handle_ussd(db: sqlite3.Connection, payload: dict) -> dict:
    session_id = (payload.get("session_id") or str(uuid.uuid4())).strip()
    phone = normalize_digits(str(payload.get("phone") or "+93700998877")).strip()
    raw_input = normalize_digits(str(payload.get("input") or "")).strip()
    nahia = (payload.get("nahia") or "Shahr-e-Naw").strip()
    now_iso = now_utc()

    sess = record(db, "SELECT * FROM ussd_sessions WHERE session_id=?", (session_id,))
    if not sess:
        db.execute(
            "INSERT INTO ussd_sessions(session_id, phone, nahia, step, updated_at) VALUES(?,?,?,'menu',?)",
            (session_id, phone, nahia, now_iso),
        )

    if raw_input in ("", "*580#", "0"):
        menu_text = (
            "Ashna Express *580#\n"
            "1. Быстрый комбо Наан + Болани (120 AFN)\n"
            "2. Повторить последний заказ\n"
            "3. Проверить статус заказа\n"
            "4. Подтвердить HesabPay OTP"
        )
        return {"session_id": session_id, "step": "menu", "menu_text": menu_text, "end_session": False}

    if raw_input == "1":
        # Create 120 AFN combo order (2x Naan 30=60 + 1x Bolani? Wait: 1x Naan 30 + 1x Alokozay Tea 90 = 120 AFN!)
        naan = record(db, "SELECT id FROM products WHERE store_id=1 AND barcode='4601000001011'")
        tea = record(db, "SELECT id FROM products WHERE store_id=1 AND barcode='6291100112233'")
        items = [
            {"product_id": naan["id"], "qty": 1, "sale_unit": "unit"},
            {"product_id": tea["id"], "qty": 1, "sale_unit": "pack"},
        ]
        order = create_express_order(
            db,
            {
                "store_id": 1,
                "customer_name": f"USSD {phone}",
                "customer_phone": phone,
                "nahia": nahia,
                "landmark_text": f"USSD *580# · {nahia} (ориентир по звонку)",
                "leave_at_gate": True,
                "payment_method": "cash_afn",
                "cash_tendered_afn": 500,
                "pickup": True,  # 120 AFN exact combo without extra delivery fee
                "ussd_source": True,
                "items": items,
            },
        )
        db.execute(
            "UPDATE ussd_sessions SET last_order_id=?, step='ordered', updated_at=? WHERE session_id=?",
            (order["id"], now_iso, session_id),
        )
        return {
            "session_id": session_id,
            "step": "ordered",
            "end_session": True,
            "order": order,
            "menu_text": (
                f"Заказ {order['order_no']} принят!\n"
                f"Сумма: {order['total_afn']} AFN · Пломба {order['halal_seal_code']}\n"
                f"Район: {nahia} · Курьер позвонит у ворот."
            ),
        }

    if raw_input == "2":
        prev = record(
            db,
            "SELECT * FROM express_orders WHERE customer_phone=? ORDER BY id DESC LIMIT 1",
            (phone,),
        )
        if prev:
            prev_items = json.loads(prev["items_json"])
            items = [{"product_id": i["product_id"], "qty": i["qty"], "sale_unit": i.get("sale_unit", "unit")} for i in prev_items]
        else:
            naan = record(db, "SELECT id FROM products WHERE store_id=1 AND barcode='4601000001011'")
            tea = record(db, "SELECT id FROM products WHERE store_id=1 AND barcode='6291100112233'")
            items = [{"product_id": naan["id"], "qty": 1, "sale_unit": "unit"}, {"product_id": tea["id"], "qty": 1, "sale_unit": "pack"}]

        order = create_express_order(
            db,
            {
                "store_id": 1,
                "customer_name": f"USSD {phone}",
                "customer_phone": phone,
                "nahia": prev["nahia"] if prev else nahia,
                "landmark_text": prev["landmark_text"] if prev else f"USSD *580# · {nahia}",
                "leave_at_gate": True,
                "payment_method": "cash_afn",
                "cash_tendered_afn": 500,
                "pickup": bool(prev["pickup"]) if prev else True,
                "ussd_source": True,
                "items": items,
            },
        )
        db.execute(
            "UPDATE ussd_sessions SET last_order_id=?, step='repeated', updated_at=? WHERE session_id=?",
            (order["id"], now_iso, session_id),
        )
        return {
            "session_id": session_id,
            "step": "repeated",
            "end_session": True,
            "order": order,
            "menu_text": f"Повторный заказ {order['order_no']} оформлен! Пломба {order['halal_seal_code']}, сумма {order['total_afn']} AFN.",
        }

    if raw_input == "3":
        latest = record(
            db,
            "SELECT * FROM express_orders WHERE customer_phone=? ORDER BY id DESC LIMIT 1",
            (phone,),
        )
        if not latest:
            latest = record(db, "SELECT * FROM express_orders ORDER BY id DESC LIMIT 1")
        if latest:
            latest["items"] = json.loads(latest["items_json"])
        return {
            "session_id": session_id,
            "step": "status",
            "end_session": True,
            "order": latest,
            "menu_text": (
                f"Заказ {latest['order_no']}: статус '{latest['status']}', "
                f"пломба {latest['halal_seal_code']}, сдача {latest['courier_change_afn']} AFN."
                if latest else "Активных заказов не найдено."
            ),
        }

    if raw_input.startswith("4"):
        otp = raw_input[1:].strip() or "4821"
        db.execute(
            "UPDATE ussd_sessions SET otp_code=?, step='hesabpay_confirmed', updated_at=? WHERE session_id=?",
            (otp, now_iso, session_id),
        )
        return {
            "session_id": session_id,
            "step": "hesabpay_confirmed",
            "end_session": True,
            "otp_confirmed": True,
            "otp_code": otp,
            "menu_text": f"Оплата HesabPay подтверждена по USSD *580# (OTP {otp}). Спасибо!",
        }

    return {
        "session_id": session_id,
        "step": "invalid",
        "end_session": False,
        "menu_text": "Неверный выбор. Введите 1, 2, 3 или 4.",
    }


def audit_hash_chain(db: sqlite3.Connection, store_id: int) -> dict:
    rows = records(
        db,
        "SELECT * FROM receipts WHERE store_id=? ORDER BY seq_no ASC",
        (store_id,),
    )
    expected_prev = "GENESIS_ASHNA_KBL_2026"
    verified = 0
    broken_seq = None
    head_hash = expected_prev
    for r in rows:
        recomputed = compute_receipt_hash(
            expected_prev, r["receipt_no"], r["store_id"], r["total_afn"], r["created_at"]
        )
        if r["prev_hash"] != expected_prev or r["receipt_hash"] != recomputed:
            broken_seq = r["seq_no"]
            break
        verified += 1
        expected_prev = r["receipt_hash"]
        head_hash = r["receipt_hash"]

    return {
        "store_id": store_id,
        "valid": broken_seq is None,
        "total_receipts": len(rows),
        "verified_count": verified,
        "broken_seq": broken_seq,
        "head_hash": head_hash,
    }


def compute_tax_report(db: sqlite3.Connection, store_id: int, quarter: str = "2026-Q4") -> dict:
    store = record(db, "SELECT * FROM stores WHERE id=?", (store_id,))
    if not store:
        raise RuleViolation(404, "Торговая точка не найдена")

    receipts = records(
        db,
        "SELECT * FROM receipts WHERE store_id=? ORDER BY seq_no DESC",
        (store_id,),
    )
    gross_revenue = round_afn(sum(r["total_afn"] for r in receipts))
    total_fees = round_afn(sum(r["fee_afn"] for r in receipts))

    # Determine BRT rate per July 2026 Afghanistan Revenue Department (ARD) rules
    annual_turnover = float(store["annual_turnover_afn"] or 0.0)
    tier = store["brt_tier"]
    if tier == "exempt_2m" or annual_turnover < 2_000_000.0:
        brt_rate = 0.0
        brt_label = "Малый торговец (< 2 млн AFN/год) · 0% BRT"
    elif tier == "small_03":
        brt_rate = 0.003
        brt_label = "Малый торговец (> 2 млн AFN/год) · 0.3% BRT"
    else:
        brt_rate = 0.04
        brt_label = "Юрлицо / Супермаркет / Аптека · 4% BRT"

    brt_tax = round_afn(gross_revenue * brt_rate)
    estimated_cogs = round_afn(gross_revenue * 0.72)
    estimated_profit = round_afn(max(0.0, gross_revenue - estimated_cogs - brt_tax - total_fees))
    cit_baseline_20 = round_afn(estimated_profit * 0.20)
    cit_electronic_10 = round_afn(estimated_profit * 0.10)
    cit_savings = round_afn(cit_baseline_20 - cit_electronic_10)
    total_tax_due = round_afn(brt_tax + cit_electronic_10)

    return {
        "store": store,
        "quarter": quarter,
        "receipt_count": len(receipts),
        "annual_turnover_afn": annual_turnover,
        "brt_tier": tier,
        "brt_tier_label": brt_label,
        "brt_rate_pct": round(brt_rate * 100, 2),
        "gross_revenue_afn": gross_revenue,
        "brt_tax_afn": brt_tax,
        "estimated_cogs_afn": estimated_cogs,
        "estimated_profit_afn": estimated_profit,
        "cit_baseline_20_afn": cit_baseline_20,
        "cit_electronic_10_afn": cit_electronic_10,
        "cit_savings_afn": cit_savings,
        "total_tax_due_afn": total_tax_due,
        "ard_reform_note": "Реформа ИЭА от 11–12 июля 2026 (20 Саратан 1405): снижение CIT с 20% до 10% при прозрачном эл. учёте.",
    }
