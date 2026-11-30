import { useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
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
  StatStrip,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, PanelFilters, PanelHeader, useIsPhone } from './panelKit.jsx';
import { getNahiaName } from '../express/expressLocale.js';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

const PICK_UI = {
  ru: {
    pageTitle: 'Сборка заказов',
    metricQueued: 'В очереди',
    metricInRoute: 'Передано курьеру',
    metricDelivered: 'Доставлено',
    headerCourierBtn: 'К доставке',
    tabActive: 'Активные',
    tabAll: 'Все заказы',
    searchPh: 'Поиск заказа, клиента или района…',
    colOrder: 'Заказ #',
    colAddress: 'Район и ориентир',
    colItems: 'Позиций',
    colTotal: 'Сумма',
    colStatus: 'Статус',
    colAction: 'Действие',
    itemsWord: 'поз.',
    itemsBtn: 'Состав',
    handoverBtn: 'Передать курьеру',
    toCourierBtn: 'К курьеру',
    resetFilterBtn: 'Сбросить фильтр',
    statusNew: 'Ожидает сборки',
    statusReady: 'Готов курьеру',
    statusEnRoute: 'В пути',
    statusAtGate: 'У ворот',
    statusDelivered: 'Доставлен',
    statusDone: 'Завершён',
    payMethods: {
      cash_afn: 'Наличные AFN',
      cash_usd: 'Наличные USD',
      hesabpay: 'HesabPay QR',
      mpaisa: 'M-Paisa',
    },
    emptySub: 'Новых заказов для этой точки пока нет',
    noFilteredSub: 'По выбранному фильтру заказов нет',
  },
  fa: {
    pageTitle: 'بسته‌بندی سفارش‌ها',
    metricQueued: 'در صف',
    metricInRoute: 'تحویل به پیک',
    metricDelivered: 'تحویل‌شده',
    headerCourierBtn: 'بخش پیک',
    tabActive: 'فعال',
    tabAll: 'همه',
    searchPh: 'جستجوی سفارش، مشتری یا ناحیه…',
    colOrder: 'سفارش #',
    colAddress: 'ناحیه و نشانی',
    colItems: 'اقلام',
    colTotal: 'مبلغ',
    colStatus: 'وضعیت',
    colAction: 'عملیات',
    itemsWord: 'قلم',
    itemsBtn: 'اقلام',
    handoverBtn: 'تحویل به پیک',
    toCourierBtn: 'به پیک',
    resetFilterBtn: 'پاک کردن فلتر',
    statusNew: 'منتظر جمع‌آوری',
    statusReady: 'آماده پیک',
    statusEnRoute: 'در راه',
    statusAtGate: 'در دروازه',
    statusDelivered: 'تحویل شد',
    statusDone: 'تکمیل‌شده',
    payMethods: {
      cash_afn: 'نقدی AFN',
      cash_usd: 'نقدی USD',
      hesabpay: 'حساب‌پی QR',
      mpaisa: 'ام‌پایسا',
    },
    emptySub: 'سفارش جدیدی برای این شعبه وجود ندارد',
    noFilteredSub: 'سفارشی با این فلتر یافت نشد',
  },
  ps: {
    pageTitle: 'د فرمایشونو چمتو کول',
    metricQueued: 'په کتار کې',
    metricInRoute: 'پیک ته سپارل شوي',
    metricDelivered: 'سپارل شوي',
    headerCourierBtn: 'رسولو ته',
    tabActive: 'فعال',
    tabAll: 'ټول',
    searchPh: 'د فرمایش، پېرودونکي یا ناحیې لټون…',
    colOrder: 'فرمایش #',
    colAddress: 'ناحیه او نښه',
    colItems: 'توکي',
    colTotal: 'مبلغ',
    colStatus: 'حالت',
    colAction: 'کړنه',
    itemsWord: 'توکي',
    itemsBtn: 'توکي',
    handoverBtn: 'پیک ته سپارل',
    toCourierBtn: 'پیک ته',
    resetFilterBtn: 'فلټر پاکول',
    statusNew: 'چمتو کولو ته منتظر',
    statusReady: 'پیک ته چمتو',
    statusEnRoute: 'په لاره',
    statusAtGate: 'په دروازه کې',
    statusDelivered: 'وسپارل شو',
    statusDone: 'بشپړ شو',
    payMethods: {
      cash_afn: 'نغدې AFN',
      cash_usd: 'نغد USD',
      hesabpay: 'حساب‌پې QR',
      mpaisa: 'ام‌پایسا',
    },
    emptySub: 'د دې هټۍ لپاره نوی فرمایش نشته',
    noFilteredSub: 'په دې فلټر کې فرمایش نشته',
  },
  en: {
    pageTitle: 'Order Picking',
    metricQueued: 'In Queue',
    metricInRoute: 'Handed to Courier',
    metricDelivered: 'Delivered',
    headerCourierBtn: 'Deliveries',
    tabActive: 'Active',
    tabAll: 'All Orders',
    searchPh: 'Search order #, customer, or nahia…',
    colOrder: 'Order #',
    colAddress: 'Nahia & Landmark',
    colItems: 'Items',
    colTotal: 'Total',
    colStatus: 'Status',
    colAction: 'Action',
    itemsWord: 'items',
    itemsBtn: 'Items',
    handoverBtn: 'Hand to Courier',
    toCourierBtn: 'Open Courier',
    resetFilterBtn: 'Reset filter',
    statusNew: 'Awaiting Pick',
    statusReady: 'Ready for Courier',
    statusEnRoute: 'En Route',
    statusAtGate: 'At Gate',
    statusDelivered: 'Delivered',
    statusDone: 'Completed',
    payMethods: {
      cash_afn: 'Cash AFN',
      cash_usd: 'Cash USD',
      hesabpay: 'HesabPay QR',
      mpaisa: 'M-Paisa',
    },
    emptySub: 'No orders in queue for this store yet',
    noFilteredSub: 'No orders match the selected filter',
  },
};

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

const MONO_TEXT_STYLE = {
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: '12.5px',
  fontWeight: 500,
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

export function ExpressPickPanel({
  lang,
  dir,
  t,
  activeStoreId,
  onReloadStoreData,
  onRefreshBootstrap,
  onSwitchWorkspace,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = PICK_UI[lang] || PICK_UI.ru;

  const [orders, setOrders] = useState([]);
  const [statusTab, setStatusTab] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailOrderId, setDetailOrderId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pickingId, setPickingId] = useState(null);
  const [sealInputs, setSealInputs] = useState({});
  const [scanMap, setScanMap] = useState({});
  const [feedback, setFeedback] = useState(null);
  const isPhone = useIsPhone();

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/express/orders?store_id=${activeStoreId}`);
      setOrders(res?.orders || []);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [activeStoreId]);

  const metrics = useMemo(() => {
    const queued = orders.filter((o) => o.status === 'new').length;
    const inRoute = orders.filter((o) =>
      ['ready_for_courier', 'en_route', 'at_gate'].includes(o.status)
    ).length;
    const delivered = orders.filter((o) =>
      ['delivered', 'completed'].includes(o.status)
    ).length;
    return { queued, inRoute, delivered };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = normalizeDigits(searchQuery).trim().toLowerCase();
    return orders.filter((o) => {
      if (statusTab === 'active' && ['delivered', 'completed'].includes(o.status)) {
        return false;
      }
      if (q) {
        const localizedNahia = getNahiaName(o.nahia, lang);
        const hay = [
          o.order_no,
          o.customer_name,
          o.customer_phone,
          o.nahia,
          localizedNahia,
          o.landmark_text,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusTab, searchQuery, lang]);

  const detailOrder = useMemo(
    () => orders.find((o) => o.id === detailOrderId) || null,
    [orders, detailOrderId]
  );

  const handleScanToggle = (orderId, barcode) => {
    setScanMap((prev) => {
      const curr = new Set(prev[orderId] || []);
      if (curr.has(barcode)) curr.delete(barcode);
      else curr.add(barcode);
      return { ...prev, [orderId]: Array.from(curr) };
    });
    playScannerBeep('ok');
  };

  const handlePickOrder = async (order, overrideBarcodes = null) => {
    setFeedback(null);
    setPickingId(order.id);
    const scanned =
      overrideBarcodes ||
      (scanMap[order.id]?.length ? scanMap[order.id] : null) ||
      (order.items || []).map((i) => i.barcode).filter(Boolean);
    const sealCode = (sealInputs[order.id] ?? order.halal_seal_code ?? '#882').trim();
    try {
      const res = await apiFetch(`/api/express/orders/${order.id}/pick`, {
        method: 'POST',
        body: {
          scanned_barcodes: scanned,
          halal_seal_code: sealCode,
        },
      });
      playScannerBeep('cash');
      setDetailOrderId(null);
      setFeedback({
        tone: 'success',
        text: `${res.order.order_no} · ${res.order.halal_seal_code} · ${pt('metricCourierChange')}: ${formatAfn(
          res.courier_change_issued_afn,
          lang
        )}`,
      });
      await Promise.all([loadOrders(), onReloadStoreData?.(), onRefreshBootstrap?.()]);
    } catch (err) {
      playScannerBeep('expired');
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setPickingId(null);
    }
  };

  const getStatusMeta = (status) => {
    if (status === 'new' || status === 'picking') return { tone: 'sky', label: ui.statusNew };
    if (status === 'ready_for_courier') return { tone: 'saffron', label: ui.statusReady };
    if (status === 'en_route') return { tone: 'saffron', label: ui.statusEnRoute };
    if (status === 'at_gate') return { tone: 'saffron', label: ui.statusAtGate };
    if (status === 'delivered') return { tone: 'emerald', label: ui.statusDelivered };
    return { tone: 'emerald', label: ui.statusDone };
  };

  const qtyOf = (order) => (order.items || []).reduce((acc, it) => acc + Number(it.qty || 1), 0);
  const isInRoute = (order) => ['ready_for_courier', 'en_route', 'at_gate'].includes(order.status);
  const orderActions = (order) => (
    <>
      <button type="button" className="button secondary small" onClick={() => setDetailOrderId(order.id)}>
        {ui.itemsBtn}
      </button>
      {order.status === 'new' ? (
        <button
          type="button"
          className="button primary small"
          disabled={pickingId === order.id}
          onClick={() => handlePickOrder(order)}
        >
          {pickingId === order.id ? '…' : ui.handoverBtn}
        </button>
      ) : null}
    </>
  );
  const queueShare = orders.length ? metrics.queued / orders.length : 0;

  return (
    <div className="overview-page pos-panel">
      <PanelHeader
        title={ui.pageTitle}
        hideTitleOnPhone
        onRefresh={loadOrders}
        refreshing={loading}
        refreshLabel={t('common.refresh')}
        primary={{ label: ui.headerCourierBtn, onClick: () => onSwitchWorkspace?.('courier') }}
      />

      <Feedback feedback={feedback} onClose={() => setFeedback(null)} closeLabel={t('common.close')} />

      <StatStrip
        label={ui.pageTitle}
        items={[
          {
            key: 'queued',
            label: ui.metricQueued,
            value: fmtCount(metrics.queued, lang),
            tone: 'accent',
            progress: queueShare,
          },
          {
            key: 'route',
            label: ui.metricInRoute,
            value: fmtCount(metrics.inRoute, lang),
            tone: 'warning',
            progress: orders.length ? metrics.inRoute / orders.length : 0,
          },
          {
            key: 'done',
            label: ui.metricDelivered,
            value: fmtCount(metrics.delivered, lang),
            tone: 'success',
            progress: orders.length ? metrics.delivered / orders.length : 0,
          },
        ]}
      />

      <PanelFilters
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder={ui.searchPh}
        ariaLabel={ui.pageTitle}
        value={statusTab}
        onChange={setStatusTab}
        options={[
          { value: 'active', label: ui.tabActive },
          { value: 'all', label: ui.tabAll },
        ]}
      />

      {filteredOrders.length === 0 ? (
        <EmptyState
          title={t('common.empty')}
          subtitle={orders.length === 0 ? ui.emptySub : ui.noFilteredSub}
          action={
            searchQuery.trim() ? (
              <button type="button" className="button secondary small" onClick={() => setSearchQuery('')}>
                {ui.resetFilterBtn}
              </button>
            ) : null
          }
        />
      ) : isPhone ? (
        <DataCardList label={ui.pageTitle}>
          {filteredOrders.map((order) => {
            const st = getStatusMeta(order.status);
            return (
              <DataCard
                key={order.id}
                title={<Mono>{order.order_no}</Mono>}
                subtitle={
                  <>
                    {getNahiaName(order.nahia, lang)}
                    {order.landmark_text ? ` · ${order.landmark_text}` : ''}
                  </>
                }
                status={{ tone: st.tone, label: st.label }}
                amount={formatAfn(order.total_afn, lang)}
                amountSub={`${fmtCount(qtyOf(order), lang)} ${ui.itemsWord}`}
                actions={orderActions(order)}
              />
            );
          })}
        </DataCardList>
      ) : (
        <section className="data-panel">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ui.colOrder}</th>
                  <th>{ui.colAddress}</th>
                  <th className="right number-value">{ui.colItems}</th>
                  <th className="right number-value">{ui.colTotal}</th>
                  <th>{ui.colStatus}</th>
                  <th className="right" style={{ textAlign: 'end' }}>
                    {ui.colAction}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => {
                  const st = getStatusMeta(order.status);
                  return (
                    <tr key={order.id}>
                      <td>
                        <button
                          type="button"
                          className="text-button"
                          style={{ padding: 0 }}
                          onClick={() => setDetailOrderId(order.id)}
                        >
                          <code dir="ltr" style={CODE_PILL_STYLE}>
                            {order.order_no}
                          </code>
                        </button>
                      </td>
                      <td>
                        <strong>{getNahiaName(order.nahia, lang)}</strong>
                        <span className="cell-secondary">{order.landmark_text}</span>
                      </td>
                      <td className="right number-value" style={{ fontWeight: 500 }}>
                        {fmtCount(qtyOf(order), lang)} {ui.itemsWord}
                      </td>
                      <td className="right number-value">{formatAfn(order.total_afn, lang)}</td>
                      <td>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td className="right" style={{ textAlign: 'end' }}>
                        <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                          {order.status === 'new' ? (
                            orderActions(order)
                          ) : isInRoute(order) ? (
                            <button
                              type="button"
                              className="button secondary small"
                              onClick={() => onSwitchWorkspace?.('courier')}
                            >
                              {ui.toCourierBtn}
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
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
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrderId(null)}
        title={detailOrder ? <Mono>{detailOrder.order_no}</Mono> : ''}
        subtitle={
          detailOrder
            ? `${getNahiaName(detailOrder.nahia, lang)} · ${formatDualDate(detailOrder.created_at, lang)}`
            : ''
        }
        dir={resolvedDir}
        footer={
          detailOrder && detailOrder.status === 'new' ? (
            <button
              type="button"
              className="button primary"
              disabled={pickingId === detailOrder.id}
              onClick={() => handlePickOrder(detailOrder)}
            >
              {pickingId === detailOrder.id ? '…' : t('pos.pickScanConfirm')}
            </button>
          ) : null
        }
      >
        {detailOrder && (
          <div className="pos-sheet-form">
            <dl className="pos-kv">
              <div>
                <dt>{pt('customerLabel')}</dt>
                <dd>
                  <strong>{detailOrder.customer_name}</strong> ·{' '}
                  <a href={`tel:${detailOrder.customer_phone}`} dir="ltr" className="text-button pos-mono">
                    {detailOrder.customer_phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt>{pt('landmarkLabel')}</dt>
                <dd>
                  {detailOrder.landmark_text}
                  {detailOrder.leave_at_gate ? ` · ${t('courier.gateOnly')}` : ''}
                </dd>
              </div>
              <div>
                <dt>{pt('paymentLabel')}</dt>
                <dd className="tabular">
                  {formatAfn(detailOrder.total_afn, lang)} (
                  {ui.payMethods[detailOrder.payment_method] || detailOrder.payment_method}) ·{' '}
                  {pt('courierChangeDrawer')}: {formatAfn(detailOrder.courier_change_afn, lang)}
                </dd>
              </div>
            </dl>

            <div className="pos-section">
              <strong>{pt('itemsLabel')}</strong>
              <ul className="pos-ledger">
                {(detailOrder.items || []).map((it, idx) => {
                  const bc = it.barcode || `ITEM-${it.product_id}`;
                  const checked = (scanMap[detailOrder.id] || []).includes(bc);
                  return (
                    <li key={idx}>
                      <div className="pos-ledger-main">
                        <strong>{pickLocalized(it, 'name', lang) || it.name_ru}</strong>
                        <span className="pos-ledger-note">
                          <Mono>{bc}</Mono> · {fmtCount(it.qty, lang)}{' '}
                          {t(`pos.unit.${it.sale_unit || 'unit'}`, it.sale_unit || 'unit')}
                        </span>
                      </div>
                      {detailOrder.status === 'new' && (
                        <button
                          type="button"
                          className={`button small ${checked ? 'primary' : 'secondary'}`}
                          onClick={() => handleScanToggle(detailOrder.id, bc)}
                        >
                          {checked ? pt('scanOk') : pt('scanDo')}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {detailOrder.status === 'new' && (
              <div className="field">
                <label htmlFor="pick-seal-input">{pt('sealInputLabel')}</label>
                <input
                  id="pick-seal-input"
                  type="text"
                  dir="ltr"
                  style={{ ...MONO_TEXT_STYLE, fontSize: 16 }}
                  value={sealInputs[detailOrder.id] ?? detailOrder.halal_seal_code ?? '#882'}
                  onChange={(e) =>
                    setSealInputs((prev) => ({ ...prev, [detailOrder.id]: e.target.value }))
                  }
                  placeholder="#882"
                />
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
