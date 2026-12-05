"""Comprehensive backend regression & DoD test suite for Ashna POS, Express & Cloud (Kabul 2026)."""

from __future__ import annotations

import io
import json
from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient
from openpyxl import load_workbook
import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "ashna_test.sqlite3"
    monkeypatch.setenv("ASHNA_DB_PATH", str(db_file))
    with TestClient(app) as c:
        yield c


def _login_headers(client: TestClient, email: str, password: str = "Ashna!2026") -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_demo_users(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert data["timezone"] == "Asia/Kabul"
    assert data["usd_rate_afn"] == 66.2

    du = client.get("/api/auth/demo-users")
    assert du.status_code == 200
    emails = {u["email"] for u in du.json()["users"]}
    assert {"operator@ashna.af", "owner@ashna.af", "cashier@ashna.af", "pharmacist@ashna.af", "agent@ashna.af", "courier@ashna.af", "customer@ashna.af"} <= emails


def test_dod1_xb8505_20_scan_burst_and_quick_sku(client: TestClient):
    """DoD #1: 20 consecutive XB-8505 scans across EAN-13, weighable 20..29, GS1 DataMatrix, HesabPay QR & 25k master catalog + 3s quick-sku."""
    headers = _login_headers(client, "operator@ashna.af")

    # Fetch non-expired GS1 code from FEFO endpoint
    fefo = client.get("/api/pos/pharmacy/fefo", params={"store_id": 1}, headers=headers)
    assert fefo.status_code == 200
    valid_gs1 = fefo.json()["batches"][0]["gs1_code"]

    scan_sequence = [
        ("4601000001011", "product"),         # 1. Naan EAN-13
        ("8961000123456", "product"),         # 2. Green Tea EAN-13
        ("8961000123463", "product"),         # 3. Basmati Rice EAN-13
        ("2100101012508", "weighable"),       # 4. Weighable Pomegranates 1.25 kg
        ("2400201007503", "weighable"),       # 5. Weighable Lamb 0.75 kg
        (valid_gs1, "gs1_valid"),             # 6. Valid GS1 DataMatrix
        ("HESABPAY:+93799221100:TOK991", "hesabpay_qr"),  # 7. HesabPay customer QR
        ("8964000592104", "master_catalog_hit"),  # 8. Unknown store SKU in Kabul 25k catalog
        ("4601000002018", "product"),         # 9. Kabuli Pulao
        ("4601000002032", "product"),         # 10. Bolani
        ("6260123456789", "product"),         # 11. Sunflower Oil
        ("6291100112233", "product"),         # 12. Alokozay Tea
        ("2200102015001", "weighable"),       # 13. Weighable Grapes 1.5 kg
        ("4601000005019", "product"),         # 14. Doogh
        ("4601000005026", "product"),         # 15. Chaka
        ("RECEIPT:KBL-01-000001", "receipt_qr"),  # 16. Return Receipt QR
        ("HESABPAY:+93700112233:ABC42", "hesabpay_qr"),  # 17. HesabPay QR #2
        ("6220000111222", "product"),         # 18. Zamzam Water
        ("4601000001035", "product"),         # 19. Baklava
        ("4601000002025", "product"),         # 20. Beef Kebab
    ]
    assert len(scan_sequence) == 20

    for idx, (code, expected_type) in enumerate(scan_sequence, start=1):
        resp = client.post("/api/pos/scan", json={"store_id": 1, "code": code}, headers=headers)
        assert resp.status_code == 200, f"Scan #{idx} failed: {resp.text}"
        body = resp.json()
        assert body["scan_type"] == expected_type, f"Scan #{idx} ({code}) got {body['scan_type']}"
        assert body["blocked_expired"] is False
        if expected_type == "weighable":
            assert body["weight_kg"] > 0

    # 3-second Quick SKU creation from master_catalog hit
    quick = client.post(
        "/api/pos/quick-sku",
        json={"store_id": 1, "barcode": "8964000592104", "price_afn": 55.0, "stock_qty": 30},
        headers=headers,
    )
    assert quick.status_code == 200, quick.text
    assert quick.json()["product"]["price_afn"] == 55.0

    # Scanning it again now finds it in store 1
    rescan = client.post("/api/pos/scan", json={"store_id": 1, "code": "8964000592104"}, headers=headers)
    assert rescan.status_code == 200
    assert rescan.json()["scan_type"] == "product"
    assert rescan.json()["product"]["price_afn"] == 55.0


def test_dod2_billing_tiers_grace_mode_offline_sync_and_hash_chain(client: TestClient):
    """DoD #2: Welcome free, micro <50 AFN (0.25 AFN), standard (1.5 AFN), 72h grace mode, 25+ offline batch idempotency & SHA-256 hash chain."""
    headers = _login_headers(client, "operator@ashna.af")

    # 1. Welcome free receipt on store 4 (has 485 free_receipts_remaining)
    s4_prods = client.get("/api/pos/products", params={"store_id": 4}, headers=headers).json()["products"]
    s4_naan = next(p for p in s4_prods if p["barcode"] == "4601000001011")
    r_free = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 4,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": s4_naan["id"], "qty": 2}],
            "payments": {"cash_afn": 100},
        },
        headers=headers,
    )
    assert r_free.status_code == 200, r_free.text
    assert r_free.json()["receipt"]["fee_afn"] == 0.0
    assert r_free.json()["receipt"]["fee_tier"] == "welcome_free"

    # 2. Micro-receipt (< 50 AFN -> 0.25 AFN) & Standard receipt (>= 50 AFN -> 1.5 AFN) on store 1
    s1_prods = client.get("/api/pos/products", params={"store_id": 1}, headers=headers).json()["products"]
    s1_naan = next(p for p in s1_prods if p["barcode"] == "4601000001011")  # 30 AFN
    s1_tea = next(p for p in s1_prods if p["barcode"] == "8961000123456")   # 140 AFN

    r_micro = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": s1_naan["id"], "qty": 1}],
        },
        headers=headers,
    )
    assert r_micro.status_code == 200
    assert r_micro.json()["receipt"]["total_afn"] == 30.0
    assert r_micro.json()["receipt"]["fee_afn"] == 0.25
    assert r_micro.json()["receipt"]["fee_tier"] == "micro_under_50"

    r_std = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": s1_tea["id"], "qty": 1}],
        },
        headers=headers,
    )
    assert r_std.status_code == 200
    assert r_std.json()["receipt"]["total_afn"] == 140.0
    assert r_std.json()["receipt"]["fee_afn"] == 1.5
    assert r_std.json()["receipt"]["fee_tier"] == "standard"

    # 3. Deplete store 2 wallet (starts at 3.0 AFN) to 0 AFN -> 72h grace mode activates
    s2_prods = client.get("/api/pos/products", params={"store_id": 2}, headers=headers).json()["products"]
    s2_tea = next(p for p in s2_prods if p["barcode"] == "8961000123456")  # 140 AFN
    for _ in range(2):
        res = client.post(
            "/api/pos/checkout",
            json={
                "store_id": 2,
                "client_receipt_uuid": str(uuid.uuid4()),
                "items": [{"product_id": s2_tea["id"], "qty": 1}],
            },
            headers=headers,
        )
        assert res.status_code == 200

    store2_after = res.json()["store"]
    assert store2_after["wallet_balance_afn"] == 0.0
    assert store2_after["grace_until"] is not None
    assert store2_after["express_enabled"] == 0

    # Counter POS MUST STILL SUCCEED during 72h grace mode!
    grace_sale = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 2,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": s2_tea["id"], "qty": 1}],
        },
        headers=headers,
    )
    assert grace_sale.status_code == 200, grace_sale.text

    # Express storefront on store 2 MUST pause until top-up
    paused_express = client.post(
        "/api/express/orders",
        json={
            "store_id": 2,
            "nahia": "Kart-e-Char",
            "landmark_text": "Near University",
            "items": [{"product_id": s2_tea["id"], "qty": 1}],
        },
    )
    assert paused_express.status_code == 400

    # Top up store 2 wallet via field agent -> Express re-enables!
    topup = client.post(
        "/api/cloud/wallets/2/topup",
        json={"method": "field_agent", "amount_afn": 500.0},
        headers=headers,
    )
    assert topup.status_code == 200, topup.text
    assert topup.json()["store"]["express_enabled"] == 1
    assert topup.json()["store"]["grace_until"] is None

    # 4. Offline batch sync with 25 receipts + duplicate retry -> 100% idempotency & valid SHA-256 hash chain
    batch_receipts = [
        {
            "client_receipt_uuid": f"offline-kbl-test-{i:03d}",
            "items": [{"product_id": s1_naan["id"], "qty": 1 if i % 2 == 0 else 2}],
            "payments": {"cash_afn": 100},
        }
        for i in range(26)
    ]
    wallet_before_sync = client.get("/api/bootstrap", params={"store_id": 1}, headers=headers).json()["active_store"]["wallet_balance_afn"]

    sync1 = client.post(
        "/api/pos/sync-offline",
        json={"store_id": 1, "receipts": batch_receipts},
        headers=headers,
    )
    assert sync1.status_code == 200, sync1.text
    assert sync1.json()["synced"] == 26
    assert sync1.json()["duplicates_skipped"] == 0
    wallet_after_sync1 = sync1.json()["store"]["wallet_balance_afn"]
    assert wallet_after_sync1 < wallet_before_sync

    # Replay same 26 receipts + 1 overlap -> 0 newly synced, 26 duplicates skipped, wallet unchanged!
    sync2 = client.post(
        "/api/pos/sync-offline",
        json={"store_id": 1, "receipts": batch_receipts},
        headers=headers,
    )
    assert sync2.status_code == 200
    assert sync2.json()["synced"] == 0
    assert sync2.json()["duplicates_skipped"] == 26
    assert sync2.json()["store"]["wallet_balance_afn"] == wallet_after_sync1

    # Audit SHA-256 hash chain on store 1 and store 2
    for sid in (1, 2, 4):
        audit = client.get("/api/cloud/hash-audit", params={"store_id": sid}, headers=headers)
        assert audit.status_code == 200
        a = audit.json()
        assert a["valid"] is True, f"Broken hash chain on store {sid}: {a}"
        assert a["verified_count"] == a["total_receipts"]


def test_dod3_2g_lite_ussd_and_7_step_kabul_gate_delivery(client: TestClient):
    """DoD #3: /api/bootstrap?lite=1 < 14 KB, *580# USSD order, and full 7-step Express gate delivery with 75 AFN change & Halal seal #882."""
    # 1. 2G Lite < 14 KB (14336 bytes)
    lite_resp = client.get("/api/bootstrap", params={"store_id": 1, "lite": 1})
    assert lite_resp.status_code == 200
    assert len(lite_resp.content) < 14336, f"2G Lite payload too big: {len(lite_resp.content)} bytes"
    lite_json = lite_resp.json()
    assert lite_json["lite_mode"] is True
    assert all("image_url" not in p for p in lite_json["products"])

    # 2. *580# USSD flow (menu -> 1 order -> 2 repeat -> 3 status -> 4 HesabPay OTP)
    ussd_menu = client.post("/api/express/ussd", json={"session_id": "u-test-1", "phone": "+93700991122", "input": "*580#", "nahia": "Shahr-e-Naw"})
    assert ussd_menu.status_code == 200
    assert ussd_menu.json()["step"] == "menu"

    ussd_order = client.post("/api/express/ussd", json={"session_id": "u-test-1", "phone": "+93700991122", "input": "1", "nahia": "Shahr-e-Naw"})
    assert ussd_order.status_code == 200
    assert ussd_order.json()["step"] == "ordered"
    assert ussd_order.json()["order"]["total_afn"] == 120.0
    assert ussd_order.json()["order"]["ussd_source"] == 1

    ussd_repeat = client.post("/api/express/ussd", json={"session_id": "u-test-1", "phone": "+93700991122", "input": "2", "nahia": "Shahr-e-Naw"})
    assert ussd_repeat.status_code == 200
    assert ussd_repeat.json()["step"] == "repeated"

    ussd_status = client.post("/api/express/ussd", json={"session_id": "u-test-1", "phone": "+93700991122", "input": "3", "nahia": "Shahr-e-Naw"})
    assert ussd_status.status_code == 200
    assert ussd_status.json()["step"] == "status"

    ussd_otp = client.post("/api/express/ussd", json={"session_id": "u-test-1", "phone": "+93700991122", "input": "4 7712", "nahia": "Shahr-e-Naw"})
    assert ussd_otp.status_code == 200
    assert ussd_otp.json()["otp_confirmed"] is True

    # 3. Full 7-step Express order: 425 AFN in Shahr-e-Naw, leave_at_gate=true, cash_tendered_afn=500 -> change=75 AFN
    prods = client.get("/api/express/catalog", params={"store_id": 1}).json()["products"]
    pulao = next(p for p in prods if p["barcode"] == "4601000002018")  # 365 AFN
    naan = next(p for p in prods if p["barcode"] == "4601000001011")   # 30 AFN

    order_resp = client.post(
        "/api/express/orders",
        json={
            "store_id": 1,
            "customer_name": "Мариам",
            "customer_phone": "+93799221100",
            "nahia": "Shahr-e-Naw",
            "landmark_text": "У ворот мечети Хаджи Якуб, зелёные ворота",
            "voice_note_duration_sec": 12,
            "leave_at_gate": True,
            "call_on_arrival": True,
            "pickup": False,
            "payment_method": "cash_afn",
            "cash_tendered_afn": 500,
            "items": [
                {"product_id": pulao["id"], "qty": 1, "sale_unit": "unit"},
                {"product_id": naan["id"], "qty": 2, "sale_unit": "unit"},
            ],
        },
    )
    assert order_resp.status_code == 200, order_resp.text
    order = order_resp.json()["order"]
    assert order["total_afn"] == 425.0
    assert order["courier_change_afn"] == 75.0
    assert order["leave_at_gate"] == 1
    assert order["status"] == "new"

    # Step 4: POS /pick scans items, sets Halal seal #882, deducts wallet fee
    op_headers = _login_headers(client, "operator@ashna.af")
    wallet_before = client.get("/api/bootstrap", params={"store_id": 1}, headers=op_headers).json()["active_store"]["wallet_balance_afn"]

    pick_resp = client.post(
        f"/api/express/orders/{order['id']}/pick",
        json={"scanned_barcodes": ["4601000002018", "4601000001011"], "halal_seal_code": "#882"},
        headers=op_headers,
    )
    assert pick_resp.status_code == 200, pick_resp.text
    picked = pick_resp.json()
    assert picked["order"]["status"] == "ready_for_courier"
    assert picked["order"]["halal_seal_code"] == "#882"
    assert picked["courier_change_issued_afn"] == 75.0
    assert picked["store"]["wallet_balance_afn"] == pytest.approx(wallet_before - 1.5, abs=0.01)

    # Steps 5-7: Courier advances depart -> call_at_gate -> deliver -> settle_cash -> completed
    courier_headers = _login_headers(client, "courier@ashna.af")
    for action, expected_status in [
        ("depart", "en_route"),
        ("call_at_gate", "at_gate"),
        ("deliver", "delivered"),
        ("settle_cash", "completed"),
    ]:
        step = client.post(
            f"/api/express/orders/{order['id']}/courier-status",
            json={"action": action},
            headers=courier_headers,
        )
        assert step.status_code == 200, step.text
        assert step.json()["order"]["status"] == expected_status


def test_dod4_afda_pharmacy_safety_blister_split_fefo_and_inn(client: TestClient):
    """DoD #4: Expired GS1 DataMatrix hard-blocked (pack & blister), blister 1/3 fractional stock deduction, FEFO order & INN substitutes."""
    ph_headers = _login_headers(client, "pharmacist@ashna.af")
    expired_gs1 = "01089012345678921725100110EXP99"

    # 1. Scanning expired batch is hard-blocked
    scan_exp = client.post("/api/pos/scan", json={"store_id": 3, "code": expired_gs1}, headers=ph_headers)
    assert scan_exp.status_code == 200
    assert scan_exp.json()["scan_type"] == "expired_blocked"
    assert scan_exp.json()["blocked_expired"] is True

    # 2. Attempting checkout of expired batch (both pack and blister) is hard-blocked (400/422)
    for unit in ("pack", "blister"):
        chk = client.post(
            "/api/pos/checkout",
            json={
                "store_id": 3,
                "client_receipt_uuid": str(uuid.uuid4()),
                "items": [{"gs1_code": expired_gs1, "qty": 1, "sale_unit": unit}],
            },
            headers=ph_headers,
        )
        assert chk.status_code in (400, 422), f"Expired {unit} should be blocked, got {chk.status_code}"

    # 3. Selling 1 blister from 3-blister Amoxicillin pack deducts 1/3 (~0.333333) pack
    prods = client.get("/api/pos/products", params={"store_id": 3}, headers=ph_headers).json()["products"]
    amox = next(p for p in prods if p["barcode"] == "08901234567801")
    stock_before = amox["stock_qty"]

    blister_sale = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 3,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": amox["id"], "qty": 1, "sale_unit": "blister"}],
        },
        headers=ph_headers,
    )
    assert blister_sale.status_code == 200, blister_sale.text
    assert blister_sale.json()["receipt"]["total_afn"] == 50.0  # 150 / 3

    prods_after = client.get("/api/pos/products", params={"store_id": 3}, headers=ph_headers).json()["products"]
    amox_after = next(p for p in prods_after if p["id"] == amox["id"])
    assert amox_after["stock_qty"] == pytest.approx(stock_before - (1.0 / 3.0), abs=0.001)

    # 4. FEFO orders earliest-expiring non-expired batches first, separates expired
    fefo = client.get("/api/pos/pharmacy/fefo", params={"store_id": 3}, headers=ph_headers)
    assert fefo.status_code == 200
    batches = fefo.json()["batches"]
    assert len(batches) >= 4
    expiries = [b["expiry_date"] for b in batches]
    assert expiries == sorted(expiries)
    assert len(fefo.json()["expired_batches"]) >= 1

    # 5. INN generic substitute lookup
    subs = client.get("/api/pos/pharmacy/substitutes", params={"store_id": 3, "inn": "Amoxicillin"}, headers=ph_headers)
    assert subs.status_code == 200
    sub_names = [s["name_en"] for s in subs.json()["substitutes"]]
    assert any("Amoxicillin" in n for n in sub_names)
    assert any("Amoxiclav" in n for n in sub_names)


def test_hardware_deposit_ard_tax_and_cashier_rbac(client: TestClient):
    """Hardware XB-8505 deposit/return, ARD July 2026 BRT + 10% CIT XLSX report, and Cashier RBAC restrictions."""
    op_headers = _login_headers(client, "operator@ashna.af")

    # 1. Assign XB8505-KBL-006 with 50% deposit ($20 / 1325 AFN) and return intact ($20 full refund)
    assign_50 = client.post(
        "/api/cloud/scanners/assign",
        json={"serial_no": "XB8505-KBL-006", "store_id": 2, "deposit_mode": "deposit_50"},
        headers=op_headers,
    )
    assert assign_50.status_code == 200, assign_50.text
    s6 = assign_50.json()["scanner"]
    assert s6["deposit_usd"] == 20.0
    assert s6["deposit_afn"] == 1325.0

    ret_intact = client.post(
        "/api/cloud/scanners/XB8505-KBL-006/return",
        json={"condition": "intact", "repair_cost_usd": 0.0},
        headers=op_headers,
    )
    assert ret_intact.status_code == 200, ret_intact.text
    assert ret_intact.json()["scanner"]["refund_usd"] == 20.0
    assert ret_intact.json()["scanner"]["refund_afn"] == 1325.0

    # Assign XB8505-KBL-007 with 50% deposit and return damaged ($6 repair deduction -> $14 refund)
    assign_dmg = client.post(
        "/api/cloud/scanners/assign",
        json={"serial_no": "XB8505-KBL-007", "store_id": 4, "deposit_mode": "deposit_50"},
        headers=op_headers,
    )
    assert assign_dmg.status_code == 200
    ret_dmg = client.post(
        "/api/cloud/scanners/XB8505-KBL-007/return",
        json={"condition": "damaged", "repair_cost_usd": 6.0},
        headers=op_headers,
    )
    assert ret_dmg.status_code == 200
    assert ret_dmg.json()["scanner"]["refund_usd"] == 14.0

    # Assign XB8505-KBL-008 as $0 anchor promo
    assign_promo = client.post(
        "/api/cloud/scanners/assign",
        json={"serial_no": "XB8505-KBL-008", "store_id": 1, "deposit_mode": "anchor_zero"},
        headers=op_headers,
    )
    assert assign_promo.status_code == 200
    assert assign_promo.json()["scanner"]["deposit_usd"] == 0.0

    # 2. Cashier RBAC: cannot see wholesale_usd or delete finalized receipts or read tax report
    cashier_headers = _login_headers(client, "cashier@ashna.af")
    c_prods = client.get("/api/pos/products", params={"store_id": 2}, headers=cashier_headers).json()["products"]
    assert len(c_prods) > 0
    assert all("wholesale_usd" not in p for p in c_prods)

    receipts = client.get("/api/pos/receipts", params={"store_id": 2}, headers=cashier_headers).json()["receipts"]
    assert len(receipts) > 0
    del_resp = client.delete(f"/api/pos/receipts/{receipts[0]['id']}", headers=cashier_headers)
    assert del_resp.status_code == 403

    tax_forbidden = client.get("/api/cloud/tax-report", params={"store_id": 1}, headers=cashier_headers)
    assert tax_forbidden.status_code == 403

    # 3. July 2026 ARD Tax JSON + XLSX
    tax_json = client.get("/api/cloud/tax-report", params={"store_id": 1, "quarter": "2026-Q4"}, headers=op_headers)
    assert tax_json.status_code == 200
    tj = tax_json.json()
    assert tj["brt_rate_pct"] == 4.0
    assert tj["cit_electronic_10_afn"] == pytest.approx(tj["cit_baseline_20_afn"] * 0.5, abs=0.05)

    tax_xlsx = client.get("/api/cloud/tax-report.xlsx", params={"store_id": 1, "quarter": "2026-Q4"}, headers=op_headers)
    assert tax_xlsx.status_code == 200
    assert tax_xlsx.content[:4] == b"PK\x03\x04"
    wb = load_workbook(io.BytesIO(tax_xlsx.content))
    assert len(wb.sheetnames) >= 1


def test_nasiya_debt_limit_repay_and_in_transit_transfer(client: TestClient):
    """Verify Nasiya credit limit enforcement + repayment and Mandawi in-transit scan confirmation."""
    headers = _login_headers(client, "operator@ashna.af")
    nasiya_list = client.get("/api/pos/nasiya", params={"store_id": 1}, headers=headers).json()["customers"]
    cust = nasiya_list[0]
    s1_prods = client.get("/api/pos/products", params={"store_id": 1}, headers=headers).json()["products"]
    lamb = next(p for p in s1_prods if p["barcode"] == "2400201000000")  # 540 AFN/kg

    # Exceed credit limit -> 400
    over_limit = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": lamb["id"], "qty": 20}],
            "payments": {"nasiya_afn": 10800.0},
            "nasiya_customer_id": cust["id"],
        },
        headers=headers,
    )
    assert over_limit.status_code == 400

    # Repay 250 AFN
    repay = client.post(f"/api/pos/nasiya/{cust['id']}/repay", json={"amount_afn": 250.0}, headers=headers)
    assert repay.status_code == 200
    assert repay.json()["customer"]["balance_afn"] == pytest.approx(cust["balance_afn"] - 250.0, abs=0.01)

    # Confirm in-transit stock transfer increases store 1 rice stock
    transfers = client.get("/api/pos/transfers", params={"store_id": 1}, headers=headers).json()["transfers"]
    in_tr = next(t for t in transfers if t["status"] == "in_transit")
    rice_before = next(p for p in s1_prods if p["barcode"] == "8961000123463")["stock_qty"]

    confirm = client.post(f"/api/pos/transfers/{in_tr['id']}/confirm-scan", json={"scanned_items": []}, headers=headers)
    assert confirm.status_code == 200
    assert confirm.json()["transfer"]["status"] == "received"

    s1_after = client.get("/api/pos/products", params={"store_id": 1}, headers=headers).json()["products"]
    rice_after = next(p for p in s1_after if p["barcode"] == "8961000123463")["stock_qty"]
    assert rice_after == pytest.approx(rice_before + 50.0, abs=0.01)


def test_seer_unit_bakery_void_scan_quick_switch_and_agent_limit(client: TestClient):
    """Verify Kabul seer=7kg unit, 1-click tandoor bake batch, anti-fraud void-scan, quick_switch login, and field agent limit."""
    # Quick switch login + /api/auth/me
    sw = client.post("/api/auth/login", json={"email": "agent@ashna.af", "quick_switch": True})
    assert sw.status_code == 200
    agent_headers = {"Authorization": f"Bearer {sw.json()['token']}"}
    me = client.get("/api/auth/me", headers=agent_headers)
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "agent"

    # Field agent limit: 25000 - 4500 = 20500 AFN remaining -> 21000 AFN topup must fail
    over_agent = client.post(
        "/api/cloud/wallets/1/topup",
        json={"method": "field_agent", "amount_afn": 21000.0},
        headers=agent_headers,
    )
    assert over_agent.status_code == 400

    # Kabul seer (7.0 kg) checkout
    op_headers = _login_headers(client, "operator@ashna.af")
    prods = client.get("/api/pos/products", params={"store_id": 1}, headers=op_headers).json()["products"]
    rice = next(p for p in prods if p["barcode"] == "8961000123463")  # 130 AFN/kg
    rice_before = rice["stock_qty"]
    seer_sale = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": rice["id"], "qty": 1, "sale_unit": "seer"}],
        },
        headers=op_headers,
    )
    assert seer_sale.status_code == 200
    assert seer_sale.json()["receipt"]["total_afn"] == pytest.approx(130.0 * 7.0, abs=0.01)
    prods_after = client.get("/api/pos/products", params={"store_id": 1}, headers=op_headers).json()["products"]
    rice_after = next(p for p in prods_after if p["id"] == rice["id"])
    assert rice_after["stock_qty"] == pytest.approx(rice_before - 7.0, abs=0.01)

    # 1-click bakery tandoor batch
    bake = client.post("/api/pos/bake-batch", json={"store_id": 1, "qty": 40}, headers=op_headers)
    assert bake.status_code == 200
    assert bake.json()["thermobox_temp_c"] == 65
    assert bake.json()["flour_deducted_kg"] == 8.0

    # Anti-fraud void scan
    void = client.post(
        "/api/pos/void-scan",
        json={"store_id": 1, "barcode": "8961000123456", "product_name": "Green Tea", "price_afn": 140.0},
        headers=op_headers,
    )
    assert void.status_code == 200
    assert void.json()["logged"] is True


def test_enterprise_registration_reorder_and_photo_invoice(client: TestClient):
    """Verify enterprise registration with business type, min_stock_qty auto-reorder + Excel export, and multi-item photo-report invoices."""
    # 1. Register new hardware enterprise -> store_type == hardware, role == owner
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Саид Амин",
            "email": "said.hardware@kabul.af",
            "password": "TestPassword!2026",
            "phone": "+93700889911",
            "store_name": "Кабул Инструмент",
            "store_type": "hardware",
            "nahia": "Shahr-e-Naw",
        },
    )
    assert reg.status_code == 200, reg.text
    reg_data = reg.json()
    assert reg_data["store"]["store_type"] == "hardware"
    assert reg_data["user"]["role"] == "owner"
    store_id = reg_data["store"]["id"]
    headers = {"Authorization": f"Bearer {reg_data['token']}"}

    # 2. Add new product with min_stock_qty=10, stock_qty=10 -> automatically in reorder queue!
    created = client.post(
        "/api/pos/products",
        json={
            "store_id": store_id,
            "name_ru": "Молоток 500г",
            "price_afn": 250.0,
            "stock_qty": 10.0,
            "min_stock_qty": 10.0,
            "unit": "unit",
        },
        headers=headers,
    )
    assert created.status_code == 200, created.text
    hammer = created.json()["product"]
    assert hammer["min_stock_qty"] == 10.0

    reorder = client.get("/api/pos/reorder", params={"store_id": store_id}, headers=headers)
    assert reorder.status_code == 200
    low_ids = {p["id"] for p in reorder.json()["low_stock_items"]}
    assert hammer["id"] in low_ids

    # 3. Export Excel reorder list
    xlsx = client.post(
        "/api/pos/reorder/export.xlsx",
        json={
            "store_id": store_id,
            "lang": "ru",
            "items": [
                {
                    "sku": hammer["sku"],
                    "barcode": hammer["barcode"],
                    "name": hammer["name_ru"],
                    "stock_qty": 10,
                    "min_stock_qty": 10,
                    "order_qty": 15,
                    "unit": "шт",
                    "unit_cost_afn": 180,
                }
            ],
        },
        headers=headers,
    )
    assert xlsx.status_code == 200
    assert xlsx.content[:2] == b"PK"

    # 4. Create multi-item Photo-Report invoice (1x1 transparent PNG + existing hammer + inline new drill)
    tiny_png_b64 = (
        "data:image/png;base64,"
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    )
    inv = client.post(
        "/api/pos/transfers",
        json={
            "invoice_type": "photo_report",
            "supplier_name": "Рынок Чоук",
            "to_store_id": store_id,
            "receipt_photo_data": tiny_png_b64,
            "notes": "Куплено на месте у поставщика",
            "items": [
                {"product_id": hammer["id"], "qty": 12, "unit_cost_afn": 180},
                {
                    "is_new": True,
                    "name": "Дрель ударная 750Вт",
                    "qty": 3,
                    "sale_price_afn": 2400,
                    "unit_cost_afn": 1950,
                    "min_stock_qty": 5,
                    "unit": "unit",
                },
            ],
        },
        headers=headers,
    )
    assert inv.status_code == 200, inv.text
    trf = inv.json()["transfer"]
    assert trf["invoice_type"] == "photo_report"
    assert trf["status"] == "received"
    assert trf["receipt_photo_url"].startswith("/api/uploads/")
    assert len(trf["items"]) == 2

    # Photo URL is served cleanly
    photo_resp = client.get(trf["receipt_photo_url"])
    assert photo_resp.status_code == 200
    assert photo_resp.content[:4] == b"\x89PNG"

    # Hammer stock increased from 10 -> 22 (no longer low stock!), Drill created with qty 3 <= min 5 (IS low stock!)
    reorder2 = client.get("/api/pos/reorder", params={"store_id": store_id}, headers=headers).json()
    low_names = {p["name_ru"] for p in reorder2["low_stock_items"]}
    assert "Молоток 500г" not in low_names
    assert "Дрель ударная 750Вт" in low_names


def test_single_store_role_isolation(client: TestClient):
    """Owner, cashier, pharmacist, and courier see ONLY their own store even if another store_id is requested."""
    # Platform operator sees all seeded stores
    op_headers = _login_headers(client, "operator@ashna.af")
    op_boot = client.get("/api/bootstrap", params={"store_id": 1}, headers=op_headers).json()
    assert len(op_boot["stores"]) >= 4

    # Store owner (store_id=1) sees ONLY store 1 even when asking for store_id=3
    owner_headers = _login_headers(client, "owner@ashna.af")
    owner_boot = client.get("/api/bootstrap", params={"store_id": 3}, headers=owner_headers).json()
    assert [s["id"] for s in owner_boot["stores"]] == [1]
    assert owner_boot["active_store"]["id"] == 1
    assert all(p["store_id"] == 1 for p in owner_boot["products"])

    # Owner's Cloud Analytics overview & scanners are strictly scoped to store 1
    owner_cloud = client.get("/api/cloud/overview", headers=owner_headers).json()
    assert [s["id"] for s in owner_cloud["stores"]] == [1]

    # Owner's Express storefront preview is strictly scoped to store 1
    owner_cat = client.get("/api/express/catalog", params={"store_id": 3}, headers=owner_headers).json()
    assert owner_cat["nearest_store"]["id"] == 1

    # Pharmacist (store_id=3) sees ONLY store 3 even when requesting store_id=1
    ph_headers = _login_headers(client, "pharmacist@ashna.af")
    ph_boot = client.get("/api/bootstrap", params={"store_id": 1}, headers=ph_headers).json()
    assert [s["id"] for s in ph_boot["stores"]] == [3]
    assert ph_boot["active_store"]["id"] == 3

    # Cashier sees ONLY their assigned store even when requesting a different store_id
    cash_headers = _login_headers(client, "cashier@ashna.af")
    cash_me = client.get("/api/auth/me", headers=cash_headers).json()["user"]
    cash_sid = cash_me["store_id"]
    other_sid = 1 if cash_sid != 1 else 3
    cash_boot = client.get("/api/bootstrap", params={"store_id": other_sid}, headers=cash_headers).json()
    assert [s["id"] for s in cash_boot["stores"]] == [cash_sid]
    assert cash_boot["active_store"]["id"] == cash_sid

    # Courier sees ONLY their assigned store in bootstrap and express orders
    cour_headers = _login_headers(client, "courier@ashna.af")
    cour_me = client.get("/api/auth/me", headers=cour_headers).json()["user"]
    cour_sid = cour_me["store_id"]
    cour_other = 1 if cour_sid != 1 else 3
    cour_boot = client.get("/api/bootstrap", params={"store_id": cour_other}, headers=cour_headers).json()
    assert [s["id"] for s in cour_boot["stores"]] == [cour_sid]
    cour_orders = client.get("/api/express/orders", params={"store_id": cour_other}, headers=cour_headers).json()["orders"]
    assert all(o["store_id"] == cour_sid for o in cour_orders)


def test_receipt_commission_labels_persistence_and_cloud_receipts_filters(client: TestClient):
    """Receipts persist with commission rule labels and payment classification, and /api/cloud/receipts filters by date, status, and search."""
    from datetime import datetime, timezone

    op_headers = _login_headers(client, "operator@ashna.af")
    owner_headers = _login_headers(client, "owner@ashna.af")

    # 1. /api/cloud/overview includes 3-tier commission_rules
    ov = client.get("/api/cloud/overview", headers=op_headers)
    assert ov.status_code == 200
    tiers = {r["tier"] for r in ov.json()["commission_rules"]}
    assert tiers == {"welcome_free", "micro_under_50", "standard"}

    # 2. Seeded store 1 already includes both paid receipts and an unpaid Nasiya receipt
    today_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    seeded_unpaid = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "payment_status": "unpaid"},
        headers=owner_headers,
    )
    assert seeded_unpaid.status_code == 200, seeded_unpaid.text
    su_data = seeded_unpaid.json()
    assert su_data["summary"]["unpaid_count"] >= 1
    assert any(r["nasiya_afn"] > 0 and r["payment_status"] == "unpaid" for r in su_data["receipts"])
    assert any(r["nasiya_customer_name"] for r in su_data["receipts"])

    # 3. Checkout micro (<50 AFN), standard paid, and partial (cash + nasiya) across dates
    s1_prods = client.get("/api/pos/products", params={"store_id": 1}, headers=op_headers).json()["products"]
    naan = next(p for p in s1_prods if p["barcode"] == "4601000001011")  # 30 AFN
    tea = next(p for p in s1_prods if p["barcode"] == "8961000123456")   # 140 AFN
    nasiya_cust = client.get("/api/pos/nasiya", params={"store_id": 1}, headers=op_headers).json()["customers"][0]

    # Micro paid receipt on historical date 2026-11-10
    r_micro = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": naan["id"], "qty": 1}],
            "payments": {"cash_afn": 50.0},
            "created_at": "2026-11-10T09:15:00+00:00",
        },
        headers=op_headers,
    )
    assert r_micro.status_code == 200, r_micro.text
    micro_rec = r_micro.json()["receipt"]
    assert micro_rec["fee_tier"] == "micro_under_50"
    assert micro_rec["fee_afn"] == 0.25
    assert "0.25" in micro_rec["commission_rule_label"]
    assert micro_rec["payment_status"] == "paid"
    assert micro_rec["paid_afn"] == 30.0
    assert micro_rec["unpaid_afn"] == 0.0

    # Partial credit receipt (cash 40 + nasiya 100 = 140) on 2026-11-20
    r_partial = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": tea["id"], "qty": 1}],
            "payments": {"cash_afn": 40.0, "nasiya_afn": 100.0},
            "nasiya_customer_id": nasiya_cust["id"],
            "created_at": "2026-11-20T12:30:00+00:00",
        },
        headers=op_headers,
    )
    assert r_partial.status_code == 200, r_partial.text
    part_rec = r_partial.json()["receipt"]
    assert part_rec["fee_tier"] == "standard"
    assert "1.50" in part_rec["commission_rule_label"]
    assert part_rec["payment_status"] == "partial"
    assert part_rec["paid_afn"] == 40.0
    assert part_rec["unpaid_afn"] == 100.0

    # Welcome-free receipt on store 4 (485 free receipts remaining)
    s4_prods = client.get("/api/pos/products", params={"store_id": 4}, headers=op_headers).json()["products"]
    s4_naan = next(p for p in s4_prods if p["barcode"] == "4601000001011")
    r_free = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 4,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": s4_naan["id"], "qty": 2}],
            "payments": {"cash_afn": 60.0},
        },
        headers=op_headers,
    )
    assert r_free.status_code == 200
    assert r_free.json()["receipt"]["fee_tier"] == "welcome_free"
    assert "0 ؋" in r_free.json()["receipt"]["commission_rule_label"]

    # 4. GET /api/pos/receipts persists and returns enriched commission & payment fields
    pos_list = client.get("/api/pos/receipts", params={"store_id": 1, "limit": 10}, headers=owner_headers)
    assert pos_list.status_code == 200
    pos_by_no = {r["receipt_no"]: r for r in pos_list.json()["receipts"]}
    assert micro_rec["receipt_no"] in pos_by_no
    assert pos_by_no[part_rec["receipt_no"]]["payment_status"] == "partial"
    assert "1.50" in pos_by_no[part_rec["receipt_no"]]["commission_rule_label"]

    # 5. Date range + paid/unpaid + Cyrillic search filtering in /api/cloud/receipts
    nov_all = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "date_from": "2026-11-01", "date_to": "2026-11-30"},
        headers=op_headers,
    ).json()
    assert nov_all["summary"]["count"] == 2
    assert nov_all["summary"]["paid_count"] == 1
    assert nov_all["summary"]["unpaid_count"] == 1
    assert nov_all["summary"]["total_sum_afn"] == 170.0
    assert nov_all["summary"]["paid_sum_afn"] == 70.0
    assert nov_all["summary"]["unpaid_sum_afn"] == 100.0
    assert nov_all["summary"]["total_fee_afn"] == 1.75

    nov_paid = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "date_from": "2026-11-01", "date_to": "2026-11-30", "payment_status": "paid"},
        headers=op_headers,
    ).json()
    assert [r["receipt_no"] for r in nov_paid["receipts"]] == [micro_rec["receipt_no"]]

    nov_unpaid = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "date_from": "2026-11-01", "date_to": "2026-11-30", "payment_status": "unpaid"},
        headers=op_headers,
    ).json()
    assert [r["receipt_no"] for r in nov_unpaid["receipts"]] == [part_rec["receipt_no"]]

    # Cyrillic text search across items_json
    q_tea = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "date_from": "2026-11-01", "date_to": "2026-11-30", "q": "кардамоном"},
        headers=op_headers,
    ).json()
    assert [r["receipt_no"] for r in q_tea["receipts"]] == [part_rec["receipt_no"]]

    # Today receipts remain intact & customer/courier are forbidden
    today_res = client.get(
        "/api/cloud/receipts",
        params={"store_id": 1, "date_from": today_utc, "date_to": today_utc},
        headers=op_headers,
    )
    assert today_res.status_code == 200
    assert today_res.json()["summary"]["count"] >= 3

    cust_headers = _login_headers(client, "customer@ashna.af")
    cour_headers = _login_headers(client, "courier@ashna.af")
    assert client.get("/api/cloud/receipts", headers=cust_headers).status_code == 403
    assert client.get("/api/cloud/receipts", headers=cour_headers).status_code == 403


def test_cloud_finance_staff_crud_net_profit_and_owner_isolation(client: TestClient):
    """Verify /api/cloud/finance aggregation, staff/expense CRUD, net_profit_afn formula, RBAC & single-store owner isolation."""
    op_headers = _login_headers(client, "operator@ashna.af")
    owner_headers = _login_headers(client, "owner@ashna.af")
    cashier_headers = _login_headers(client, "cashier@ashna.af")
    cust_headers = _login_headers(client, "customer@ashna.af")
    cour_headers = _login_headers(client, "courier@ashna.af")

    # 1. RBAC: cashier, customer, courier cannot access finance or staff/expense mutations
    for forbidden_h in (cashier_headers, cust_headers, cour_headers):
        assert client.get("/api/cloud/finance", headers=forbidden_h).status_code == 403
        assert client.post(
            "/api/cloud/staff",
            json={"full_name": "Тест", "monthly_salary_afn": 1000},
            headers=forbidden_h,
        ).status_code == 403

    # 2. Seeded finance overview for store 1 contains realistic staff & expenses
    fin0 = client.get("/api/cloud/finance", params={"store_id": 1}, headers=owner_headers)
    assert fin0.status_code == 200, fin0.text
    f0 = fin0.json()
    assert f0["store_id"] == 1
    assert len(f0["staff"]) >= 2
    assert len(f0["expenses"]) >= 3
    assert f0["summary"]["monthly_payroll_afn"] > 0
    assert {r["tier"] for r in f0["commission_rules"]} == {"welcome_free", "micro_under_50", "standard"}

    # 3. Create isolated date window (2026-10-01 .. 2026-10-31) to verify exact net_profit_afn formula
    s1_prods = client.get("/api/pos/products", params={"store_id": 1}, headers=owner_headers).json()["products"]
    tea = next(p for p in s1_prods if p["barcode"] == "8961000123456")  # 140 AFN
    nasiya_cust = client.get("/api/pos/nasiya", params={"store_id": 1}, headers=owner_headers).json()["customers"][0]

    # Stock purchase on 2026-10-11 (total_afn = 400.0) + fallback purchase (total_afn = 0 -> qty * unit_cost_afn = 150.0)
    from app.db import connect, transaction
    s_paid = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": tea["id"], "qty": 10}],
            "payments": {"cash_afn": 1400.0},
            "created_at": "2026-10-10T10:00:00+00:00",
        },
        headers=owner_headers,
    )
    assert s_paid.status_code == 200

    # Sale 2: credit Nasiya 2 * 140 = 280 AFN unpaid (fee 1.5 AFN)
    s_nasiya = client.post(
        "/api/pos/checkout",
        json={
            "store_id": 1,
            "client_receipt_uuid": str(uuid.uuid4()),
            "items": [{"product_id": tea["id"], "qty": 2}],
            "payments": {"nasiya_afn": 280.0},
            "nasiya_customer_id": nasiya_cust["id"],
            "created_at": "2026-10-12T10:00:00+00:00",
        },
        headers=owner_headers,
    )
    assert s_nasiya.status_code == 200

    # Stock purchases in October window (explicit total_afn + zero-total item cost fallback)
    with connect() as db:
        with transaction(db):
            db.execute(
                """INSERT INTO stock_transfers(
                    transfer_no, invoice_type, from_location, supplier_name, to_store_id,
                    status, items_json, total_afn, created_at, received_at
                ) VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (
                    "INC-OCT-001", "purchase", "Мандави", "Поставщик Кабул", 1,
                    "received", json.dumps([{"name": "Чай", "qty": 4, "unit_cost_afn": 100.0}]),
                    400.0, "2026-10-11T08:00:00+00:00", "2026-10-11T08:00:00+00:00",
                ),
            )
            db.execute(
                """INSERT INTO stock_transfers(
                    transfer_no, invoice_type, from_location, supplier_name, to_store_id,
                    status, items_json, total_afn, created_at, received_at
                ) VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (
                    "TRF-OCT-002", "transfer", "Мандави", "", 1,
                    "received", json.dumps([{"name": "Сахар", "qty": 3, "unit_cost_afn": 50.0}]),
                    0.0, "2026-10-13T08:00:00+00:00", "2026-10-13T08:00:00+00:00",
                ),
            )

    # Add new staff member to store 1, patch salary, then record salary & transport expenses in October
    st_create = client.post(
        "/api/cloud/staff",
        json={
            "store_id": 1,
            "full_name": "Рахим Наджиби",
            "role_title": "Кассир-контролёр",
            "phone": "+93700778899",
            "monthly_salary_afn": 15000.0,
            "hired_at": "2026-10-01",
            "notes": "Вторая смена",
        },
        headers=owner_headers,
    )
    assert st_create.status_code == 200, st_create.text
    new_staff = st_create.json()["staff"]
    assert new_staff["store_id"] == 1
    assert new_staff["monthly_salary_afn"] == 15000.0

    st_patch = client.patch(
        f"/api/cloud/staff/{new_staff['id']}",
        json={"monthly_salary_afn": 16500.0, "role_title": "Старший кассир"},
        headers=owner_headers,
    )
    assert st_patch.status_code == 200
    assert st_patch.json()["staff"]["monthly_salary_afn"] == 16500.0

    exp_sal = client.post(
        "/api/cloud/staff-expenses",
        json={
            "store_id": 1,
            "staff_id": new_staff["id"],
            "category": "salary",
            "amount_afn": 300.0,
            "note": "Оклад октябрь",
            "expense_date": "2026-10-15",
        },
        headers=owner_headers,
    )
    assert exp_sal.status_code == 200, exp_sal.text
    assert exp_sal.json()["expense"]["staff_name"] == "Рахим Наджиби"

    exp_tr = client.post(
        "/api/cloud/staff-expenses",
        json={
            "store_id": 1,
            "category": "transport",
            "amount_afn": 150.0,
            "note": "Доставка Мандави",
            "expense_date": "2026-10-16",
        },
        headers=owner_headers,
    )
    assert exp_tr.status_code == 200, exp_tr.text

    fin_oct = client.get(
        "/api/cloud/finance",
        params={"store_id": 1, "date_from": "2026-10-01", "date_to": "2026-10-31"},
        headers=owner_headers,
    )
    assert fin_oct.status_code == 200, fin_oct.text
    s = fin_oct.json()["summary"]
    assert s["receipts_count"] == 2
    assert s["total_revenue_afn"] == 1680.0
    assert s["paid_revenue_afn"] == 1400.0
    assert s["unpaid_nasiya_afn"] == 280.0
    assert s["total_commission_afn"] == 3.0
    assert s["total_purchases_afn"] == 550.0
    assert s["purchases_count"] == 2
    assert s["salary_paid_afn"] == 300.0
    assert s["other_expenses_afn"] == 150.0
    assert s["total_staff_expenses_afn"] == 450.0
    # net_profit_afn = paid_revenue(1400) - purchases(550) - staff_expenses(450) - commission(3) = 397.0
    assert s["net_profit_afn"] == pytest.approx(397.0, abs=0.01)
    # accrual_profit_afn = total_revenue(1680) - purchases(550) - staff_expenses(450) - commission(3) = 677.0
    assert s["accrual_profit_afn"] == pytest.approx(677.0, abs=0.01)

    # Delete transport expense & soft-deactivate new staff -> totals update accordingly
    del_exp = client.delete(f"/api/cloud/staff-expenses/{exp_tr.json()['expense']['id']}", headers=owner_headers)
    assert del_exp.status_code == 200
    del_staff = client.delete(f"/api/cloud/staff/{new_staff['id']}", headers=owner_headers)
    assert del_staff.status_code == 200
    assert del_staff.json()["staff"]["active"] == 0

    fin_oct2 = client.get(
        "/api/cloud/finance",
        params={"store_id": 1, "date_from": "2026-10-01", "date_to": "2026-10-31"},
        headers=owner_headers,
    ).json()
    assert all(m["id"] != new_staff["id"] for m in fin_oct2["staff"])
    assert fin_oct2["summary"]["total_staff_expenses_afn"] == 300.0
    assert fin_oct2["summary"]["net_profit_afn"] == pytest.approx(547.0, abs=0.01)

    # 4. Single-store owner isolation: owner (store_id=1) cannot read or mutate store 2 finance/staff/expenses
    fin_s2_as_op = client.get("/api/cloud/finance", params={"store_id": 2}, headers=op_headers).json()
    assert fin_s2_as_op["store_id"] == 2
    s2_staff = fin_s2_as_op["staff"][0]
    s2_exp = fin_s2_as_op["expenses"][0]

    # Asking for store_id=2 as owner(store_id=1) still scopes strictly to store 1
    fin_s2_as_owner = client.get("/api/cloud/finance", params={"store_id": 2}, headers=owner_headers).json()
    assert fin_s2_as_owner["store_id"] == 1
    assert all(m["store_id"] == 1 for m in fin_s2_as_owner["staff"])

    # Owner attempting POST staff with store_id=2 is pinned to store 1 (never leaks to store 2)
    forced_staff = client.post(
        "/api/cloud/staff",
        json={"store_id": 2, "full_name": "Изоляция Тест", "monthly_salary_afn": 10000.0},
        headers=owner_headers,
    )
    assert forced_staff.status_code == 200
    assert forced_staff.json()["staff"]["store_id"] == 1

    # Owner cannot PATCH/DELETE store 2 staff, attach expense to store 2 staff, or DELETE store 2 expense
    assert client.patch(f"/api/cloud/staff/{s2_staff['id']}", json={"monthly_salary_afn": 999}, headers=owner_headers).status_code == 403
    assert client.delete(f"/api/cloud/staff/{s2_staff['id']}", headers=owner_headers).status_code == 403
    assert client.post(
        "/api/cloud/staff-expenses",
        json={"store_id": 1, "staff_id": s2_staff["id"], "category": "salary", "amount_afn": 100.0},
        headers=owner_headers,
    ).status_code == 403
    assert client.delete(f"/api/cloud/staff-expenses/{s2_exp['id']}", headers=owner_headers).status_code == 403

    # Also verify receipts isolation for owner requesting store_id=2
    rec_s2_as_owner = client.get("/api/cloud/receipts", params={"store_id": 2}, headers=owner_headers).json()
    assert all(r["store_id"] == 1 for r in rec_s2_as_owner["receipts"])


def test_legacy_sqlite_migration_adds_staff_tables_idempotently(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Existing SQLite databases without staff_members/staff_expenses upgrade seamlessly without losing data."""
    from app.db import connect, ensure_initialized

    legacy_db = tmp_path / "legacy_render.sqlite3"
    monkeypatch.setenv("ASHNA_DB_PATH", str(legacy_db))

    # Build a full DB first, then simulate pre-migration state by dropping staff tables
    with connect() as db:
        ensure_initialized(db)
        db.execute("DROP TABLE staff_expenses")
        db.execute("DROP TABLE staff_members")
        db.commit()
        existing_receipts = db.execute("SELECT COUNT(*) FROM receipts").fetchone()[0]
        assert existing_receipts >= 5

    # Re-opening via TestClient triggers ensure_initialized -> _ensure_migrations
    with TestClient(app) as c:
        op_headers = _login_headers(c, "operator@ashna.af")
        fin = c.get("/api/cloud/finance", headers=op_headers)
        assert fin.status_code == 200, fin.text
        data = fin.json()
        assert len(data["staff"]) >= 8  # Seeded across stores 1..4
        assert len(data["expenses"]) >= 12
        assert data["summary"]["receipts_count"] == existing_receipts
