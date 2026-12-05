import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  getAuthToken,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  EmptyState,
  Modal,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, useIsPhone } from './panelKit.jsx';
import { downloadReorderPdf } from './reorderPdf.js';

const REORDER_UI = {
  ru: {
    autoHint: 'Товары с остатком не выше минимума добавляются автоматически',
    addItemBtn: '+ Добавить товар',
    downloadPdf: 'Скачать PDF',
    downloadExcel: 'Скачать Excel',
    emptyTitle: 'Заказывать пока нечего',
    emptySub: 'Все товары выше минимального остатка. Вы можете добавить товар в заказ вручную.',
    stockLabel: 'Остаток',
    minLabel: 'Минимум',
    orderQtyLabel: 'К заказу',
    estSumLabel: 'Сумма',
    editMinBtn: 'Мин.',
    removeBtn: 'Убрать',
    addModalTitle: 'Добавить товар в список заказа',
    searchPh: 'Поиск товара по названию или штрихкоду…',
    addBtn: 'В заказ',
    addedTag: 'В списке',
    editMinTitle: 'Минимум на складе',
    editMinSub: 'Когда остаток достигнет этого числа, товар автоматически попадёт в список заказа',
    saveBtn: 'Сохранить',
    cancelBtn: 'Отмена',
    totalPositions: 'Позиций в заказе',
    totalSum: 'Оценка закупки',
    pdfDone: 'PDF-список заказа скачан',
    xlsxDone: 'Excel-список заказа скачан',
    minSaved: 'Минимальный остаток обновлён',
  },
  en: {
    autoHint: 'Items at or below minimum stock are added automatically',
    addItemBtn: '+ Add Item',
    downloadPdf: 'Download PDF',
    downloadExcel: 'Download Excel',
    emptyTitle: 'Nothing to reorder',
    emptySub: 'All products are above their minimum stock threshold. You can add items manually.',
    stockLabel: 'In stock',
    minLabel: 'Min',
    orderQtyLabel: 'Order qty',
    estSumLabel: 'Est. cost',
    editMinBtn: 'Min',
    removeBtn: 'Remove',
    addModalTitle: 'Add product to order list',
    searchPh: 'Search product by name or barcode…',
    addBtn: 'Add',
    addedTag: 'In list',
    editMinTitle: 'Minimum stock threshold',
    editMinSub: 'When stock drops to or below this value, the item is automatically queued for ordering',
    saveBtn: 'Save',
    cancelBtn: 'Cancel',
    totalPositions: 'Items to order',
    totalSum: 'Est. purchase',
    pdfDone: 'Purchase order PDF downloaded',
    xlsxDone: 'Purchase order Excel downloaded',
    minSaved: 'Minimum stock updated',
  },
  fa: {
    autoHint: 'کالاهایی که موجودی آن‌ها به حداقل یا کمتر برسد خودکار اضافه می‌شوند',
    addItemBtn: '+ افزودن کالا',
    downloadPdf: 'دانلود PDF',
    downloadExcel: 'دانلود اکسل',
    emptyTitle: 'موردی برای سفارش نیست',
    emptySub: 'موجودی همه کالاها بالاتر از حداقل است. می‌توانید به صورت دستی کالا اضافه کنید.',
    stockLabel: 'موجودی',
    minLabel: 'حداقل',
    orderQtyLabel: 'تعداد سفارش',
    estSumLabel: 'برآورد هزینه',
    editMinBtn: 'حداقل',
    removeBtn: 'حذف',
    addModalTitle: 'افزودن کالا به لیست سفارش',
    searchPh: 'جستجوی نام یا بارکد کالا…',
    addBtn: 'افزودن',
    addedTag: 'در لیست',
    editMinTitle: 'حداقل موجودی انبار',
    editMinSub: 'وقتی موجودی به این عدد برسد، کالا خودکار وارد لیست سفارش می‌شود',
    saveBtn: 'ذخیره',
    cancelBtn: 'انصراف',
    totalPositions: 'اقلام سفارش',
    totalSum: 'جمع تقریبی',
    pdfDone: 'فایل PDF لیست سفارش دانلود شد',
    xlsxDone: 'فایل اکسل لیست سفارش دانلود شد',
    minSaved: 'حداقل موجودی ذخیره شد',
  },
  ps: {
    autoHint: 'هغه توکي چې شتون یې لږترلږه حد ته ورسېږي په اوتومات ډول اضافه کېږي',
    addItemBtn: '+ توکی زیاتول',
    downloadPdf: 'PDF ښکته کول',
    downloadExcel: 'اکسل ښکته کول',
    emptyTitle: 'د سپارښت لپاره توکی نشته',
    emptySub: 'ټول توکي له لږترلږه حد څخه زیات دي. تاسو کولی شئ په لاسي ډول توکی اضافه کړئ.',
    stockLabel: 'شتون',
    minLabel: 'لږترلږه',
    orderQtyLabel: 'سپارښت',
    estSumLabel: 'اټکل شوې بیه',
    editMinBtn: 'حد',
    removeBtn: 'لرې کول',
    addModalTitle: 'د سپارښت لیست ته توکی زیاتول',
    searchPh: 'د توکي نوم یا بارکډ لټون…',
    addBtn: 'زیاتول',
    addedTag: 'په لیست کې',
    editMinTitle: 'په ګودام کې لږترلږه شتون',
    editMinSub: 'کله چې شتون دې شمېرې ته ورسېږي، توکی په اوتومات ډول د سپارښت لیست ته اضافه کېږي',
    saveBtn: 'خوندي کول',
    cancelBtn: 'لغوه',
    totalPositions: 'د سپارښت توکي',
    totalSum: 'ټولیزه بیه',
    pdfDone: 'د سپارښت PDF ښکته شو',
    xlsxDone: 'د سپارښت اکسل ښکته شو',
    minSaved: 'لږترلږه حد تازه شو',
  },
};

function fmtNum(val, lang) {
  const n = Math.round(Number(val ?? 0) * 100) / 100;
  const s = String(Number.isFinite(n) ? n : 0);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(s) : s;
}

export function ReorderView({
  lang,
  dir,
  t,
  activeStoreId,
  onCountChange,
  onReloadStoreData,
}) {
  const ui = REORDER_UI[lang] || REORDER_UI.ru;
  const isPhone = useIsPhone();
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');

  const [store, setStore] = useState(null);
  const [allProducts, setAllProducts] = useState([]);
  const [orderRows, setOrderRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [editMinProduct, setEditMinProduct] = useState(null);
  const [editMinVal, setEditMinVal] = useState('5');
  const [savingMin, setSavingMin] = useState(false);

  const loadReorder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/pos/reorder?store_id=${Number(activeStoreId || 1)}`);
      setStore(res?.store || null);
      const low = Array.isArray(res?.low_stock_items) ? res.low_stock_items : [];
      const all = Array.isArray(res?.all_products) ? res.all_products : [];
      setAllProducts(all);
      if (typeof onCountChange === 'function') onCountChange(low.length);
      setOrderRows((prev) => {
        const manualExtra = prev.filter((r) => r._manual && !low.some((l) => l.id === r.id));
        const prevQtyById = new Map(prev.map((r) => [r.id, r.order_qty]));
        const autoRows = low.map((p) => ({
          ...p,
          order_qty: prevQtyById.has(p.id) ? prevQtyById.get(p.id) : p.suggested_order_qty,
          _manual: false,
        }));
        return [...autoRows, ...manualExtra];
      });
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, onCountChange]);

  useEffect(() => {
    loadReorder();
  }, [loadReorder]);

  const updateRowQty = (id, nextVal) => {
    const clean = Math.max(0, Number(normalizeDigits(String(nextVal))) || 0);
    setOrderRows((prev) => prev.map((r) => (r.id === id ? { ...r, order_qty: clean } : r)));
  };

  const removeRow = (id) => {
    setOrderRows((prev) => prev.filter((r) => r.id !== id));
  };

  const addProductToOrder = (prod) => {
    setOrderRows((prev) => {
      if (prev.some((r) => r.id === prod.id)) return prev;
      return [
        ...prev,
        {
          ...prod,
          order_qty: prod.suggested_order_qty || Math.max(1, Number(prod.min_stock_qty || 5)),
          _manual: true,
        },
      ];
    });
  };

  const handleSaveMinStock = async (e) => {
    e.preventDefault();
    if (!editMinProduct) return;
    const minVal = Math.max(0, Number(normalizeDigits(editMinVal)) || 0);
    setSavingMin(true);
    try {
      await apiFetch(`/api/pos/products/${editMinProduct.id}`, {
        method: 'PATCH',
        body: { min_stock_qty: minVal },
      });
      setEditMinProduct(null);
      setFeedback({ tone: 'success', text: ui.minSaved });
      await Promise.all([loadReorder(), onReloadStoreData?.()]);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setSavingMin(false);
    }
  };

  const activeOrderItems = useMemo(
    () => orderRows.filter((r) => Number(r.order_qty || 0) > 0),
    [orderRows]
  );

  const estimatedTotalAfn = useMemo(
    () =>
      activeOrderItems.reduce(
        (acc, r) => acc + Number(r.order_qty || 0) * Number(r.unit_cost_afn || 0),
        0
      ),
    [activeOrderItems]
  );

  const buildExportPayload = () =>
    activeOrderItems.map((r) => ({
      product_id: r.id,
      sku: r.sku,
      barcode: r.barcode,
      name: pickLocalized(r, 'name', lang),
      stock_qty: r.stock_qty,
      min_stock_qty: r.min_stock_qty,
      order_qty: r.order_qty,
      unit: t(`pos.unit.${r.unit}`, r.unit),
      unit_cost_afn: r.unit_cost_afn,
    }));

  const handleExportPdf = () => {
    if (activeOrderItems.length === 0) return;
    const ok = downloadReorderPdf({
      store,
      items: buildExportPayload(),
      lang,
      dir: resolvedDir,
    });
    if (ok) setFeedback({ tone: 'success', text: ui.pdfDone });
  };

  const handleExportExcel = async () => {
    if (activeOrderItems.length === 0) return;
    setExporting(true);
    try {
      const token = getAuthToken();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/pos/reorder/export.xlsx', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          store_id: Number(activeStoreId || 1),
          lang,
          items: buildExportPayload(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tezmarket_order_store${activeStoreId}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setFeedback({ tone: 'success', text: ui.xlsxDone });
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setExporting(false);
    }
  };

  const filteredAddCandidates = useMemo(() => {
    const q = normalizeDigits(addQuery.trim()).toLowerCase();
    return allProducts.filter((p) => {
      if (!q) return true;
      const hay = [p.name_ru, p.name_fa, p.name_ps, p.name_en, p.sku, p.barcode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allProducts, addQuery]);

  const inOrderSet = useMemo(() => new Set(orderRows.map((r) => r.id)), [orderRows]);

  return (
    <div style={{ display: 'grid', gap: 12 }} data-testid="reorder-view">
      <div style={{ display: 'grid', gap: 10 }}>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{ui.autoHint}</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: activeOrderItems.length > 0 ? 'repeat(2, minmax(0, 1fr))' : '1fr',
            gap: 8,
          }}
        >
          {activeOrderItems.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ minHeight: 44 }}
                onClick={handleExportExcel}
                disabled={exporting}
                data-testid="reorder-export-xlsx-btn"
              >
                {ui.downloadExcel}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                style={{ minHeight: 44 }}
                onClick={handleExportPdf}
                data-testid="reorder-export-pdf-btn"
              >
                {ui.downloadPdf}
              </button>
            </>
          )}
          <button
            type="button"
            className="btn btn--secondary"
            style={{ minHeight: 44, gridColumn: activeOrderItems.length > 0 ? '1 / -1' : undefined }}
            onClick={() => setAddModalOpen(true)}
            data-testid="reorder-add-manual-btn"
          >
            {ui.addItemBtn}
          </button>
        </div>
      </div>

      <Feedback feedback={feedback} onClose={() => setFeedback(null)} closeLabel={t('common.close')} />

      {activeOrderItems.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            borderRadius: 10,
            background: 'var(--surface-subtle)',
            border: '1px solid var(--line)',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ui.totalPositions}</div>
            <strong className="tabular" style={{ fontSize: 18 }}>
              {fmtNum(activeOrderItems.length, lang)}
            </strong>
          </div>
          <div style={{ textAlign: 'end' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ui.totalSum}</div>
            <strong className="tabular" style={{ fontSize: 18, fontFamily: 'var(--font-mono)' }}>
              <bdi dir={resolvedDir}>{formatAfn(estimatedTotalAfn, lang)}</bdi>
            </strong>
          </div>
        </div>
      )}

      {!loading && orderRows.length === 0 ? (
        <EmptyState
          title={ui.emptyTitle}
          subtitle={ui.emptySub}
          action={
            <button
              type="button"
              className="btn btn--primary"
              style={{ minHeight: 44 }}
              onClick={() => setAddModalOpen(true)}
            >
              {ui.addItemBtn}
            </button>
          }
        />
      ) : isPhone ? (
        <DataCardList label={ui.orderQtyLabel}>
          {orderRows.map((row) => {
            const unitTxt = t(`pos.unit.${row.unit}`, row.unit);
            const lineCost = Number(row.order_qty || 0) * Number(row.unit_cost_afn || 0);
            return (
              <DataCard
                key={row.id}
                title={pickLocalized(row, 'name', lang)}
                subtitle={row.sku || row.barcode}
                status={{
                  label: `${fmtNum(row.stock_qty, lang)} / ${ui.minLabel} ${fmtNum(row.min_stock_qty, lang)}`,
                  tone: row.is_low_stock ? 'danger' : 'neutral',
                }}
                amount={<bdi dir={resolvedDir}>{formatAfn(lineCost, lang)}</bdi>}
                amountSub={ui.estSumLabel}
                actions={
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ minWidth: 44, minHeight: 44, padding: 0, flex: '0 0 44px' }}
                      aria-label="-"
                      onClick={() => updateRowQty(row.id, Math.max(0, Number(row.order_qty || 0) - 1))}
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      aria-label={ui.orderQtyLabel}
                      value={String(row.order_qty ?? 0)}
                      onChange={(e) => updateRowQty(row.id, e.target.value)}
                      style={{
                        flex: 1,
                        minWidth: 56,
                        minHeight: 44,
                        textAlign: 'center',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 16,
                        fontWeight: 600,
                        borderRadius: 8,
                        border: '1px solid var(--line)',
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ minWidth: 44, minHeight: 44, padding: 0, flex: '0 0 44px' }}
                      aria-label="+"
                      onClick={() => updateRowQty(row.id, Number(row.order_qty || 0) + 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ minHeight: 44, paddingInline: 10, flex: '0 0 auto', fontSize: 13 }}
                      onClick={() => {
                        setEditMinProduct(row);
                        setEditMinVal(String(row.min_stock_qty ?? 5));
                      }}
                    >
                      {ui.editMinBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ minWidth: 44, minHeight: 44, padding: 0, flex: '0 0 44px', color: 'var(--danger)' }}
                      aria-label={ui.removeBtn}
                      onClick={() => removeRow(row.id)}
                    >
                      ×
                    </button>
                  </div>
                }
              >
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {ui.orderQtyLabel}: <strong className="tabular">{fmtNum(row.order_qty, lang)} {unitTxt}</strong>
                </span>
              </DataCard>
            );
          })}
        </DataCardList>
      ) : (
        <div className="table-shell">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('common.name', 'Товар')}</th>
                  <th>{ui.stockLabel}</th>
                  <th>{ui.minLabel}</th>
                  <th>{ui.orderQtyLabel}</th>
                  <th>{ui.estSumLabel}</th>
                  <th style={{ textAlign: 'end' }}>{t('common.actions', 'Действия')}</th>
                </tr>
              </thead>
              <tbody>
                {orderRows.map((row) => {
                  const unitTxt = t(`pos.unit.${row.unit}`, row.unit);
                  const lineCost = Number(row.order_qty || 0) * Number(row.unit_cost_afn || 0);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{pickLocalized(row, 'name', lang)}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          <Mono>{row.sku || row.barcode}</Mono>
                        </div>
                      </td>
                      <td>
                        <Badge tone={row.is_low_stock ? 'danger' : 'neutral'}>
                          {fmtNum(row.stock_qty, lang)} {unitTxt}
                        </Badge>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--secondary"
                          style={{ minHeight: 34, paddingInline: 10, fontSize: 13 }}
                          onClick={() => {
                            setEditMinProduct(row);
                            setEditMinVal(String(row.min_stock_qty ?? 5));
                          }}
                        >
                          <Mono>{fmtNum(row.min_stock_qty, lang)}</Mono>
                        </button>
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn--secondary"
                            style={{ minWidth: 34, minHeight: 34, padding: 0 }}
                            onClick={() => updateRowQty(row.id, Math.max(0, Number(row.order_qty || 0) - 1))}
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            value={String(row.order_qty ?? 0)}
                            onChange={(e) => updateRowQty(row.id, e.target.value)}
                            style={{
                              width: 72,
                              minHeight: 34,
                              textAlign: 'center',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 600,
                              borderRadius: 8,
                              border: '1px solid var(--line)',
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn--secondary"
                            style={{ minWidth: 34, minHeight: 34, padding: 0 }}
                            onClick={() => updateRowQty(row.id, Number(row.order_qty || 0) + 1)}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="tabular" style={{ fontWeight: 600 }}>
                        <bdi dir={resolvedDir}>{formatAfn(lineCost, lang)}</bdi>
                      </td>
                      <td style={{ textAlign: 'end' }}>
                        <button
                          type="button"
                          className="btn btn--secondary"
                          style={{ minHeight: 34, paddingInline: 10, color: 'var(--danger)' }}
                          onClick={() => removeRow(row.id)}
                        >
                          {ui.removeBtn}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual add product modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={ui.addModalTitle}
        dir={resolvedDir}
        size="md"
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <input
            type="search"
            value={addQuery}
            onChange={(e) => setAddQuery(e.target.value)}
            placeholder={ui.searchPh}
            style={{ width: '100%', minHeight: 44, paddingInline: 12, borderRadius: 8, border: '1px solid var(--line)', fontSize: 16 }}
          />
          <div style={{ display: 'grid', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
            {filteredAddCandidates.map((p) => {
              const already = inOrderSet.has(p.id);
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--line-subtle)',
                    background: 'var(--surface)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{pickLocalized(p, 'name', lang)}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {ui.stockLabel}: {fmtNum(p.stock_qty, lang)} · {ui.minLabel}: {fmtNum(p.min_stock_qty, lang)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={already ? 'btn btn--secondary' : 'btn btn--primary'}
                    style={{ minHeight: 40, paddingInline: 14, flexShrink: 0 }}
                    disabled={already}
                    onClick={() => addProductToOrder(p)}
                  >
                    {already ? ui.addedTag : ui.addBtn}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Edit min_stock_qty modal */}
      <Modal
        open={Boolean(editMinProduct)}
        onClose={() => setEditMinProduct(null)}
        title={ui.editMinTitle}
        subtitle={ui.editMinSub}
        dir={resolvedDir}
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button type="button" className="btn btn--secondary" style={{ flex: 1, minHeight: 44 }} onClick={() => setEditMinProduct(null)}>
              {ui.cancelBtn}
            </button>
            <button type="submit" form="edit-min-stock-form" className="btn btn--primary" style={{ flex: 1, minHeight: 44 }} disabled={savingMin}>
              {savingMin ? '…' : ui.saveBtn}
            </button>
          </div>
        }
      >
        <form id="edit-min-stock-form" onSubmit={handleSaveMinStock} style={{ display: 'grid', gap: 12 }}>
          <div style={{ fontWeight: 600 }}>
            {editMinProduct ? pickLocalized(editMinProduct, 'name', lang) : ''}
          </div>
          <div className="field">
            <label htmlFor="min-stock-input">{ui.editMinTitle}</label>
            <input
              id="min-stock-input"
              type="text"
              inputMode="decimal"
              dir="ltr"
              value={editMinVal}
              onChange={(e) => setEditMinVal(e.target.value)}
              style={{ fontSize: 16, minHeight: 44 }}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
