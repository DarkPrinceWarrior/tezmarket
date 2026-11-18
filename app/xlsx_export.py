"""Safe OpenPyXL XLSX export for ARD July 2026 BRT + 10% CIT Tax Reports."""

from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill


def _safe_cell_value(val):
    if isinstance(val, str):
        if val and val[0] in ("=", "+", "-", "@", "\t", "\r"):
            return "'" + val
        return val
    return val


def _style_header(ws, fill_hex: str = "153C30"):
    for col in ws[1]:
        col.fill = PatternFill("solid", fgColor=fill_hex)
        col.font = Font(color="FFFFFF", bold=True)
        ws.column_dimensions[col.column_letter].width = min(38, max(18, len(str(col.value or "")) + 5))


def _append_safe_row(ws, row_values: list):
    ws.append([_safe_cell_value(v) for v in row_values])
    for cell in ws[ws.max_row]:
        if isinstance(cell.value, str):
            cell.data_type = "s"


def build_tax_report_xlsx(report: dict, receipts: list[dict]) -> BytesIO:
    wb = Workbook()

    # Sheet 1: ARD Tax Summary
    ws = wb.active
    ws.title = "ARD Tax Summary"
    _append_safe_row(ws, ["Показатель / Indicator", "Значение / Value", "Примечание ARD (Июль 2026)"])
    _style_header(ws, "153C30")

    store = report["store"]
    summary_rows = [
        ["Магазин / Точка", store["name"], store["code"]],
        ["TIN / ИНН", store.get("tin") or "НЕ ЗАПОЛНЕН", "Регистрация ARD / SIGTAS"],
        ["Отчётный квартал", report["quarter"], "Григорианский / Солнечная хиджра 1405"],
        ["Годовой оборот (AFN)", report["annual_turnover_afn"], "Порог малого торговца: 2 000 000 AFN"],
        ["Режим BRT", report["brt_tier_label"], f"Ставка BRT: {report['brt_rate_pct']}%"],
        ["Валовая выручка за квартал (AFN)", report["gross_revenue_afn"], f"Количество чеков: {report['receipt_count']}"],
        ["Налог с оборота BRT (AFN)", report["brt_tax_afn"], "Business Receipts Tax"],
        ["Расчётная себестоимость COGS (AFN)", report["estimated_cogs_afn"], "По оптовым накладным в USD/PKR"],
        ["Расчётная прибыль до налога (AFN)", report["estimated_profit_afn"], "Выручка минус себестоимость"],
        ["CIT по базовой ставке 20% (AFN)", report["cit_baseline_20_afn"], "Старая ставка без электронного учёта"],
        ["CIT по реформе июля 2026 — 10% (AFN)", report["cit_electronic_10_afn"], "Льготная ставка за эл. учёт (20 Саратан 1405)"],
        ["Экономия налога CIT (AFN)", report["cit_savings_afn"], "Легальная экономия 10% для владельца"],
        ["Итого к уплате BRT + CIT 10% (AFN)", report["total_tax_due_afn"], "Готово к подаче в ARD"],
    ]
    for row in summary_rows:
        _append_safe_row(ws, row)
    ws.freeze_panes = "A2"

    # Sheet 2: Receipts Register
    ws2 = wb.create_sheet("Receipts Register")
    _append_safe_row(
        ws2,
        [
            "№ Чека", "Seq", "Канал", "Сумма (AFN)", "Комиссия Ashna (AFN)",
            "Наличные AFN", "Наличные USD", "HesabPay AFN", "M-Paisa AFN",
            "Насия (Долг) AFN", "Дата UTC", "SHA-256 Hash",
        ],
    )
    _style_header(ws2, "1E5B7A")
    for r in receipts:
        _append_safe_row(
            ws2,
            [
                r["receipt_no"], r["seq_no"], r["sale_channel"], r["total_afn"],
                r["fee_afn"], r["cash_afn"], r["cash_usd"], r["hesabpay_afn"],
                r["mpaisa_afn"], r["nasiya_afn"], r["created_at"], r["receipt_hash"],
            ],
        )
    ws2.freeze_panes = "A2"
    if ws2.max_row >= 1:
        ws2.auto_filter.ref = ws2.dimensions

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output
