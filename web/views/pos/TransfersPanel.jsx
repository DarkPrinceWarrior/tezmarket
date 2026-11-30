import { useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatDualDate,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  DropdownSelect,
  EmptyState,
  Modal,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, PanelFilters, PanelHeader, useIsPhone } from './panelKit.jsx';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

const TRANSFERS_UI = {
  ru: {
    pageTitle: 'Склад',
    newTransferBtn: '+ Новая накладная',
    metricTotal: 'Всего накладных',
    metricInTransit: 'В пути',
    metricReceived: 'Принято',
    filterAll: 'Все',
    filterTransit: 'В пути',
    filterReceived: 'Принято',
    filterDiscrepancy: 'Разница',
    searchPh: 'Поиск накладной, склада или товара…',
    colInvoice: 'Накладная',
    colFrom: 'Откуда',
    colItems: 'Позиций',
    colStatus: 'Статус',
    colAction: 'Действие',
    destStoreLabel: 'Точка назначения',
    storeLabelPrefix: 'Точка',
    defaultOrigin: 'Оптовый склад Мандави',
    receiveBtn: 'Принять',
    resetFilterBtn: 'Сбросить фильтр',
    itemsShort: 'поз.',
    unitsShort: 'ед.',
    statusInTransit: 'В пути',
    statusReceived: 'Принято',
    statusDiscrepancy: 'Расхождение',
    createSubtitle: 'Отправка партии со склада в торговую точку',
    noFilteredSub: 'По выбранному статусу накладных нет',
    units: {
      unit: 'шт',
      kg: 'кг',
      seer: 'сир',
      pack: 'уп.',
      blister: 'блист.',
    },
  },
  fa: {
    pageTitle: 'انبار',
    newTransferBtn: '+ سند جدید',
    metricTotal: 'همه اسناد',
    metricInTransit: 'در راه',
    metricReceived: 'تحویل‌شده',
    filterAll: 'همه',
    filterTransit: 'در راه',
    filterReceived: 'تحویل‌شده',
    filterDiscrepancy: 'مغایرت',
    searchPh: 'جستجوی سند، گدام یا جنس…',
    colInvoice: 'سند',
    colFrom: 'مبدا',
    colItems: 'اقلام',
    colStatus: 'وضعیت',
    colAction: 'عملیات',
    destStoreLabel: 'شعبه مقصد',
    storeLabelPrefix: 'شعبه',
    defaultOrigin: 'گدام عمده مندوی',
    receiveBtn: 'تحویل',
    resetFilterBtn: 'پاک کردن فلتر',
    itemsShort: 'قلم',
    unitsShort: 'واحد',
    statusInTransit: 'در راه',
    statusReceived: 'تحویل شد',
    statusDiscrepancy: 'مغایرت',
    createSubtitle: 'ارسال بار از گدام مرکزی به شعبه',
    noFilteredSub: 'سندی با این وضعیت یافت نشد',
    units: {
      unit: 'عدد',
      kg: 'کیلو',
      seer: 'سیر',
      pack: 'پاکت',
      blister: 'پته',
    },
  },
  ps: {
    pageTitle: 'ګودام',
    newTransferBtn: '+ نوی سند',
    metricTotal: 'ټول اسناد',
    metricInTransit: 'په لاره',
    metricReceived: 'رسېدلي',
    filterAll: 'ټول',
    filterTransit: 'په لاره',
    filterReceived: 'رسېدلي',
    filterDiscrepancy: 'توپیر',
    searchPh: 'د سند، ګودام یا توکي لټون…',
    colInvoice: 'سند',
    colFrom: 'له کوم ځایه',
    colItems: 'توکي',
    colStatus: 'حالت',
    colAction: 'کړنه',
    destStoreLabel: 'د مقصد هټۍ',
    storeLabelPrefix: 'هټۍ',
    defaultOrigin: 'د مندوي عمده ګودام',
    receiveBtn: 'تسلیم',
    resetFilterBtn: 'فلټر پاکول',
    itemsShort: 'توکي',
    unitsShort: 'واحد',
    statusInTransit: 'په لاره',
    statusReceived: 'رسېدلی',
    statusDiscrepancy: 'توپیر',
    createSubtitle: 'له عمده ګودام څخه هټۍ ته د توکو لېږل',
    noFilteredSub: 'په دې حالت کې سند نشته',
    units: {
      unit: 'دانه',
      kg: 'کیلو',
      seer: 'سیر',
      pack: 'پاکټ',
      blister: 'پته',
    },
  },
  en: {
    pageTitle: 'Inventory',
    newTransferBtn: '+ New Transfer',
    metricTotal: 'Total Transfers',
    metricInTransit: 'In Transit',
    metricReceived: 'Received',
    filterAll: 'All',
    filterTransit: 'In Transit',
    filterReceived: 'Received',
    filterDiscrepancy: 'Mismatch',
    searchPh: 'Search invoice, origin, or item…',
    colInvoice: 'Invoice',
    colFrom: 'Origin',
    colItems: 'Items',
    colStatus: 'Status',
    colAction: 'Action',
    destStoreLabel: 'Destination Store',
    storeLabelPrefix: 'Store',
    defaultOrigin: 'Mandawi Wholesale Warehouse',
    receiveBtn: 'Receive',
    resetFilterBtn: 'Reset filter',
    itemsShort: 'items',
    unitsShort: 'pcs',
    statusInTransit: 'In Transit',
    statusReceived: 'Received',
    statusDiscrepancy: 'Discrepancy',
    createSubtitle: 'Dispatch stock from wholesale warehouse to store',
    noFilteredSub: 'No transfers match the selected status',
    units: {
      unit: 'pcs',
      kg: 'kg',
      seer: 'seer',
      pack: 'pk',
      blister: 'blist.',
    },
  },
};

const ALL_DEFAULT_ORIGINS = new Set(Object.values(TRANSFERS_UI).map((entry) => entry.defaultOrigin));

const CODE_PILL_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 8px',
  borderRadius: 6,
  background: 'var(--surface-subtle, #F3F4F7)',
  border: '1px solid var(--line-subtle, #EEF0F4)',
  color: 'var(--ink, #111318)',
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: '12.5px',
  fontWeight: 500,
  lineHeight: 1.4,
  fontVariantNumeric: 'tabular-nums',
};

const MONO_INPUT_STYLE = {
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontVariantNumeric: 'tabular-nums',
};

const ROW_ACTIONS_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 8,
};

function fmtCount(val, lang) {
  const s = String(val ?? 0);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(s) : s;
}

function formatQty(val, lang) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return fmtCount(0, lang);
  const rounded = Math.round(num * 100) / 100;
  return fmtCount(rounded, lang);
}

export function TransfersPanel({
  lang,
  dir,
  t,
  activeStoreId,
  stores = [],
  onReloadStoreData,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = TRANSFERS_UI[lang] || TRANSFERS_UI.ru;

  const [transfers, setTransfers] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [fetchedStores, setFetchedStores] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [fromLocation, setFromLocation] = useState(() => ui.defaultOrigin);
  const [destStoreId, setDestStoreId] = useState(() => String(activeStoreId || 1));
  const [selectedProductId, setSelectedProductId] = useState('');
  const [transferQty, setTransferQty] = useState('20');
  const [creating, setCreating] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const isPhone = useIsPhone();

  useEffect(() => {
    setFromLocation((prev) => (!prev || ALL_DEFAULT_ORIGINS.has(prev) ? ui.defaultOrigin : prev));
  }, [ui.defaultOrigin]);

  const availableStores = stores.length > 0 ? stores : fetchedStores;

  const storeById = useMemo(() => {
    const map = {};
    for (const s of availableStores) {
      map[Number(s.id)] = s;
    }
    return map;
  }, [availableStores]);

  const storeOptions = useMemo(() => {
    if (availableStores.length > 0) {
      return availableStores.map((s) => ({
        value: String(s.id),
        label: pickLocalized(s, 'name', lang) || `${ui.storeLabelPrefix} #${fmtCount(s.id, lang)}`,
      }));
    }
    const sid = Number(destStoreId || activeStoreId || 1);
    return [
      {
        value: String(sid),
        label: `${ui.storeLabelPrefix} #${fmtCount(sid, lang)}`,
      },
    ];
  }, [availableStores, destStoreId, activeStoreId, lang, ui.storeLabelPrefix]);

  const productOptions = useMemo(
    () =>
      storeProducts.map((p) => ({
        value: String(p.id),
        label: pickLocalized(p, 'name', lang),
      })),
    [storeProducts, lang]
  );

  const loadTransfers = async () => {
    setLoading(true);
    try {
      const requests = [
        apiFetch(`/api/pos/transfers?store_id=${activeStoreId}`),
        apiFetch(`/api/pos/products?store_id=${activeStoreId}`),
      ];
      if (stores.length === 0 && fetchedStores.length === 0) {
        requests.push(apiFetch(`/api/bootstrap?store_id=${activeStoreId}`).catch(() => null));
      }
      const [trfRes, prodRes, bootRes] = await Promise.all(requests);
      setTransfers(trfRes?.transfers || []);
      const prods = prodRes?.products || [];
      setStoreProducts(prods);
      if (prods.length > 0) {
        setSelectedProductId((prev) =>
          prods.some((p) => String(p.id) === String(prev)) ? String(prev) : String(prods[0].id)
        );
      }
      if (Array.isArray(bootRes?.stores) && bootRes.stores.length > 0) {
        setFetchedStores(bootRes.stores);
      }
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setDestStoreId(String(activeStoreId || 1));
    loadTransfers();
  }, [activeStoreId]);

  const handleDestStoreChange = async (nextVal) => {
    const cleanId = String(nextVal || activeStoreId || 1);
    setDestStoreId(cleanId);
    try {
      const prodRes = await apiFetch(`/api/pos/products?store_id=${cleanId}`);
      const prods = prodRes?.products || [];
      setStoreProducts(prods);
      if (prods.length > 0) {
        setSelectedProductId(String(prods[0].id));
      }
    } catch {
      // Keep current storeProducts fallback
    }
  };

  const metrics = useMemo(() => {
    const total = transfers.length;
    const inTransit = transfers.filter((trf) => trf.status === 'in_transit').length;
    const received = transfers.filter((trf) => trf.status === 'received').length;
    return { total, inTransit, received };
  }, [transfers]);

  const filteredTransfers = useMemo(() => {
    const q = normalizeDigits(searchQuery).trim().toLowerCase();
    return transfers.filter((trf) => {
      if (statusFilter !== 'all' && trf.status !== statusFilter) return false;
      if (q) {
        const itemsText = (trf.items || [])
          .map((it) =>
            [it.name_ru, it.name_fa, it.name_ps, it.name_en, it.barcode]
              .filter(Boolean)
              .join(' ')
          )
          .join(' ');
        const hay = [trf.transfer_no, trf.from_location, itemsText]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transfers, statusFilter, searchQuery]);

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    const prod = storeProducts.find((p) => String(p.id) === String(selectedProductId));
    const qtyNum = Number(normalizeDigits(transferQty));
    const targetStoreId = Number(destStoreId) || Number(activeStoreId) || 1;
    if (!prod || !Number.isFinite(qtyNum) || qtyNum <= 0) return;

    setFeedback(null);
    setCreating(true);
    try {
      const res = await apiFetch('/api/pos/transfers', {
        method: 'POST',
        body: {
          from_location: fromLocation.trim() || ui.defaultOrigin,
          to_store_id: targetStoreId,
          items: [
            {
              product_id: prod.id,
              barcode: prod.barcode || prod.sku || `SKU-${prod.id}`,
              name_ru: prod.name_ru,
              name_fa: prod.name_fa,
              name_ps: prod.name_ps,
              name_en: prod.name_en,
              unit: prod.unit || 'unit',
              qty: qtyNum,
            },
          ],
        },
      });
      playScannerBeep('ok');
      setCreateOpen(false);
      setFeedback({
        tone: 'success',
        text: `${res.transfer.transfer_no} · ${ui.statusInTransit}`,
      });
      await loadTransfers();
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmTransfer = async (trf) => {
    setFeedback(null);
    setConfirmingId(trf.id);
    try {
      const res = await apiFetch(`/api/pos/transfers/${trf.id}/confirm-scan`, {
        method: 'POST',
        body: {
          scanned_items: (trf.items || []).map((it) => ({
            barcode: it.barcode,
            qty_received: it.qty,
          })),
        },
      });
      playScannerBeep('ok');
      setFeedback({
        tone: 'success',
        text: `${res.transfer.transfer_no} · ${ui.statusReceived}`,
      });
      await Promise.all([loadTransfers(), onReloadStoreData?.()]);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setConfirmingId(null);
    }
  };

  const arrow = resolvedDir === 'rtl' ? '←' : '→';
  const statusMeta = (trf) =>
    trf.status === 'in_transit'
      ? { tone: 'warning', label: ui.statusInTransit }
      : trf.status === 'discrepancy'
        ? { tone: 'danger', label: ui.statusDiscrepancy }
        : { tone: 'success', label: ui.statusReceived };
  const destLabelOf = (trf) => {
    const targetId = Number(trf.to_store_id || activeStoreId || 1);
    const destStoreObj = storeById[targetId];
    return destStoreObj
      ? pickLocalized(destStoreObj, 'name', lang)
      : `${ui.storeLabelPrefix} #${fmtCount(targetId, lang)}`;
  };
  const receiveButton = (trf) => (
    <button
      type="button"
      className="button primary small"
      disabled={confirmingId === trf.id}
      onClick={() => handleConfirmTransfer(trf)}
    >
      {confirmingId === trf.id ? '…' : ui.receiveBtn}
    </button>
  );

  const emptyState = (
    <EmptyState
      title={t('common.empty')}
      subtitle={transfers.length === 0 ? pt('transfersEmptySub') : ui.noFilteredSub}
      action={
        transfers.length === 0 ? (
          <button
            type="button"
            className="button primary small"
            onClick={() => setCreateOpen(true)}
          >
            {ui.newTransferBtn}
          </button>
        ) : (
          <button
            type="button"
            className="button secondary small"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
          >
            {ui.resetFilterBtn}
          </button>
        )
      }
    />
  );

  return (
    <div className="overview-page pos-panel">
      <PanelHeader
        title={ui.pageTitle}
        hideTitleOnPhone
        onRefresh={loadTransfers}
        refreshing={loading}
        refreshLabel={t('common.refresh')}
        primary={{ label: ui.newTransferBtn, onClick: () => setCreateOpen(true) }}
      />

      <Feedback feedback={feedback} onClose={() => setFeedback(null)} closeLabel={t('common.close')} />

      <StatStrip
        label={ui.pageTitle}
        items={[
          {
            key: 'total',
            label: ui.metricTotal,
            value: fmtCount(metrics.total, lang),
          },
          {
            key: 'transit',
            label: ui.metricInTransit,
            value: fmtCount(metrics.inTransit, lang),
            tone: 'warning',
            progress: metrics.total ? metrics.inTransit / metrics.total : 0,
          },
          {
            key: 'received',
            label: ui.metricReceived,
            value: fmtCount(metrics.received, lang),
            tone: 'success',
            progress: metrics.total ? metrics.received / metrics.total : 0,
          },
        ]}
      />

      <PanelFilters
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder={ui.searchPh}
        ariaLabel={ui.pageTitle}
        value={statusFilter}
        onChange={setStatusFilter}
        options={[
          { value: 'all', label: ui.filterAll },
          { value: 'in_transit', label: ui.filterTransit },
          { value: 'received', label: ui.filterReceived },
          { value: 'discrepancy', label: ui.filterDiscrepancy },
        ]}
      />

      {filteredTransfers.length === 0 ? (
        emptyState
      ) : isPhone ? (
        <DataCardList label={ui.pageTitle}>
          {filteredTransfers.map((trf) => {
            const items = Array.isArray(trf.items) ? trf.items : [];
            const totalQty = items.reduce((s, it) => s + Number(it.qty || 0), 0);
            const unitLabel = ui.units[items[0]?.unit || 'unit'] || items[0]?.unit || '';
            return (
              <DataCard
                key={trf.id}
                title={<Mono>{trf.transfer_no}</Mono>}
                subtitle={
                  <>
                    {trf.from_location} {arrow} {destLabelOf(trf)}
                  </>
                }
                status={statusMeta(trf)}
                amount={items.length === 1 ? formatQty(totalQty, lang) : null}
                amountSub={items.length === 1 ? unitLabel : null}
                facts={[
                  { label: ui.colItems, value: fmtCount(items.length, lang) },
                  { label: pt('colDate'), value: formatDualDate(trf.created_at, lang) },
                ]}
                actions={trf.status === 'in_transit' ? receiveButton(trf) : null}
              >
                <ul className="pos-card-lines">
                  {items.map((it, idx) => (
                    <li key={idx}>
                      <span>{pickLocalized(it, 'name', lang) || it.name_ru}</span>
                      <span className="tabular">
                        {formatQty(it.qty, lang)} {ui.units[it.unit || 'unit'] || it.unit || ui.units.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </DataCard>
            );
          })}
        </DataCardList>
      ) : (
        <section className="data-panel">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ui.colInvoice}</th>
                  <th>{ui.colFrom}</th>
                  <th>{pt('productLabel')}</th>
                  <th className="right number-value">{ui.colItems}</th>
                  <th>{ui.colStatus}</th>
                  <th className="right" style={{ textAlign: 'end' }}>
                    {ui.colAction}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredTransfers.map((trf) => {
                  const meta = statusMeta(trf);
                  const items = Array.isArray(trf.items) ? trf.items : [];
                  const totalQty = items.reduce((s, it) => s + Number(it.qty || 0), 0);
                  const unitLabel = ui.units[items[0]?.unit || 'unit'] || items[0]?.unit || '';
                  return (
                    <tr key={trf.id}>
                      <td>
                        <code dir="ltr" style={CODE_PILL_STYLE}>
                          {trf.transfer_no}
                        </code>
                        <span className="cell-secondary">{formatDualDate(trf.created_at, lang)}</span>
                      </td>
                      <td>
                        <span>{trf.from_location}</span>
                        <span className="cell-secondary">
                          {arrow} {destLabelOf(trf)}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'grid', gap: 4 }}>
                          {items.map((it, idx) => (
                            <div key={idx} style={{ lineHeight: 1.4 }}>
                              <strong>{pickLocalized(it, 'name', lang) || it.name_ru}</strong>
                              <span className="muted tabular" style={{ fontSize: '12.5px' }}>
                                {' · '}
                                {formatQty(it.qty, lang)}{' '}
                                {ui.units[it.unit || 'unit'] || it.unit || ui.units.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="right number-value">
                        {items.length <= 1
                          ? `${formatQty(totalQty, lang)} ${unitLabel}`
                          : `${fmtCount(items.length, lang)} ${ui.itemsShort} · ${formatQty(totalQty, lang)} ${ui.unitsShort}`}
                      </td>
                      <td>
                        <Badge
                          tone={meta.tone === 'warning' ? 'saffron' : meta.tone === 'danger' ? 'danger' : 'emerald'}
                        >
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="right" style={{ textAlign: 'end' }}>
                        <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                          {trf.status === 'in_transit' ? receiveButton(trf) : <span className="muted">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={pt('newTransferTitle')}
        dir={resolvedDir}
        footer={
          <>
            <button type="button" className="button secondary" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              form="transfer-create-form"
              className="button primary"
              disabled={creating || storeProducts.length === 0}
            >
              {pt('createTransferBtn')}
            </button>
          </>
        }
      >
        <form id="transfer-create-form" onSubmit={handleCreateTransfer} className="pos-sheet-form">
          <div className="field">
            <label htmlFor="transfer-dest-store-select">{ui.destStoreLabel}</label>
            <DropdownSelect
              id="transfer-dest-store-select"
              ariaLabel={ui.destStoreLabel}
              value={String(destStoreId)}
              options={storeOptions}
              onChange={(e) => handleDestStoreChange(e?.target?.value ?? e?.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-product-select">{pt('productLabel')}</label>
            <DropdownSelect
              id="transfer-product-select"
              ariaLabel={pt('productLabel')}
              value={String(selectedProductId || '')}
              options={productOptions}
              disabled={storeProducts.length === 0}
              onChange={(e) => setSelectedProductId(String(e?.target?.value ?? e?.value ?? ''))}
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-origin-input">{pt('fromWarehouseLabel')}</label>
            <input
              id="transfer-origin-input"
              type="text"
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-qty-input">{pt('qtyLabel')}</label>
            <input
              id="transfer-qty-input"
              type="number"
              inputMode="numeric"
              dir="ltr"
              style={MONO_INPUT_STYLE}
              min="1"
              step="1"
              value={transferQty}
              onChange={(e) => setTransferQty(e.target.value)}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
