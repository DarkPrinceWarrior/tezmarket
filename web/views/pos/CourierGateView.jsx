import { useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import { Badge, EmptyState, Modal } from '../../components/SharedUI.jsx';
import { getNahiaName } from '../express/expressLocale.js';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

const NEXT_STEP_ACTIONS = {
  ready_for_courier: 'depart',
  en_route: 'call_at_gate',
  at_gate: 'deliver',
  delivered: 'settle_cash',
};

const COURIER_UI = {
  ru: {
    pageTitle: 'Доставка курьером',
    metricQueued: 'В очереди',
    metricInRoute: 'В пути',
    metricDelivered: 'Доставлено',
    tabActive: 'Активные',
    tabAll: 'Все заказы',
    searchPh: 'Поиск заказа, нахии или ориентира…',
    colOrder: 'Заказ #',
    colAddress: 'Район и ориентир',
    colItems: 'Позиций',
    colTotal: 'Сумма',
    colStatus: 'Статус',
    colAction: 'Действие',
    itemsWord: 'поз.',
    detailsBtn: 'Детали',
    resetFilterBtn: 'Сбросить фильтр',
    nextSteps: {
      ready_for_courier: 'Начать доставку',
      en_route: 'У ворот',
      at_gate: 'Доставлено',
      delivered: 'Сдать кассу',
    },
    payMethods: {
      cash_afn: 'Наличные AFN',
      cash_usd: 'Наличные USD',
      hesabpay: 'HesabPay QR',
      mpaisa: 'M-Paisa',
    },
    emptySub: 'Нет заказов на доставку. Соберите заказ в разделе «Сборка заказов».',
    noFilteredSub: 'Активных доставок по фильтру нет',
  },
  fa: {
    pageTitle: 'تحویل پیک',
    metricQueued: 'در صف',
    metricInRoute: 'در راه',
    metricDelivered: 'تحویل‌شده',
    tabActive: 'فعال',
    tabAll: 'همه',
    searchPh: 'جستجوی سفارش، ناحیه یا نشانی…',
    colOrder: 'سفارش #',
    colAddress: 'ناحیه و نشانی',
    colItems: 'اقلام',
    colTotal: 'مبلغ',
    colStatus: 'وضعیت',
    colAction: 'عملیات',
    itemsWord: 'قلم',
    detailsBtn: 'جزئیات',
    resetFilterBtn: 'پاک کردن فلتر',
    nextSteps: {
      ready_for_courier: 'شروع ارسال',
      en_route: 'در دروازه',
      at_gate: 'تحویل شد',
      delivered: 'تسویه صندوق',
    },
    payMethods: {
      cash_afn: 'نقدی AFN',
      cash_usd: 'نقدی USD',
      hesabpay: 'حساب‌پی QR',
      mpaisa: 'ام‌پایسا',
    },
    emptySub: 'سفارشی برای ارسال نیست. ابتدا در بخش بسته‌بندی آماده کنید.',
    noFilteredSub: 'سفارش فعالی با این فلتر نیست',
  },
  ps: {
    pageTitle: 'د پیک رسول',
    metricQueued: 'په کتار کې',
    metricInRoute: 'په لاره',
    metricDelivered: 'سپارل شوي',
    tabActive: 'فعال',
    tabAll: 'ټول',
    searchPh: 'د فرمایش، ناحیې یا نښې لټون…',
    colOrder: 'فرمایش #',
    colAddress: 'ناحیه او نښه',
    colItems: 'توکي',
    colTotal: 'مبلغ',
    colStatus: 'حالت',
    colAction: 'کړنه',
    itemsWord: 'توکي',
    detailsBtn: 'جزییات',
    resetFilterBtn: 'فلټر پاکول',
    nextSteps: {
      ready_for_courier: 'تګ پیلول',
      en_route: 'په دروازه کې',
      at_gate: 'وسپارل شو',
      delivered: 'صندوق ته سپارل',
    },
    payMethods: {
      cash_afn: 'نغدې AFN',
      cash_usd: 'نغد USD',
      hesabpay: 'حساب‌پې QR',
      mpaisa: 'ام‌پایسا',
    },
    emptySub: 'د رسولو لپاره فرمایش نشته. لومړی یې په چمتو کولو کې جوړ کړئ.',
    noFilteredSub: 'په دې فلټر کې فعال فرمایش نشته',
  },
  en: {
    pageTitle: 'Courier Delivery',
    metricQueued: 'In Queue',
    metricInRoute: 'En Route',
    metricDelivered: 'Delivered',
    tabActive: 'Active',
    tabAll: 'All Orders',
    searchPh: 'Search order #, nahia, or landmark…',
    colOrder: 'Order #',
    colAddress: 'Nahia & Landmark',
    colItems: 'Items',
    colTotal: 'Total',
    colStatus: 'Status',
    colAction: 'Action',
    itemsWord: 'items',
    detailsBtn: 'Details',
    resetFilterBtn: 'Reset filter',
    nextSteps: {
      ready_for_courier: 'Start Delivery',
      en_route: 'At Gate',
      at_gate: 'Delivered',
      delivered: 'Settle Cash',
    },
    payMethods: {
      cash_afn: 'Cash AFN',
      cash_usd: 'Cash USD',
      hesabpay: 'HesabPay QR',
      mpaisa: 'M-Paisa',
    },
    emptySub: 'No deliveries ready. Pick an order in Order Picking first.',
    noFilteredSub: 'No active deliveries match the filter',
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

const HEADER_BTN_STYLE = {
  minHeight: 38,
  height: 38,
  paddingBlock: 0,
};

const TOOLBAR_STYLE = {
  padding: '16px 20px',
  gap: 12,
  alignItems: 'center',
};

const SEARCH_BOX_STYLE = {
  minHeight: 38,
  height: 38,
  minWidth: 'min(100%, 300px)',
  maxWidth: 380,
  flex: '1 1 300px',
};

const TABS_TRACK_STYLE = {
  minHeight: 38,
  padding: 3,
  alignItems: 'center',
};

const TAB_BTN_STYLE = {
  minHeight: 30,
  padding: '4px 12px',
};

const ROW_ACTIONS_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 8,
};

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function VoiceIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      dir="ltr"
      aria-hidden="true"
    >
      <path d="M2.5 6.2H5l3.5-2.7v9L5 9.8H2.5V6.2Z" strokeLinejoin="round" />
      <path d="M11 5.6a3.5 3.5 0 0 1 0 4.8M12.8 4a5.8 5.8 0 0 1 0 8" strokeLinecap="round" />
    </svg>
  );
}

function fmtCount(val, lang) {
  const s = String(val ?? 0);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(s) : s;
}

export function CourierGateView({
  lang,
  dir,
  t,
  activeStoreId,
  stores = [],
  onRefreshBootstrap,
  onSwitchWorkspace,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = COURIER_UI[lang] || COURIER_UI.ru;

  const [orders, setOrders] = useState([]);
  const [statusTab, setStatusTab] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailOrderId, setDetailOrderId] = useState(null);
  const [playingVoiceId, setPlayingVoiceId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [advancingId, setAdvancingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/express/orders');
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
    const queued = orders.filter((o) => o.status === 'ready_for_courier').length;
    const inRoute = orders.filter((o) =>
      ['en_route', 'at_gate'].includes(o.status)
    ).length;
    const delivered = orders.filter((o) =>
      ['delivered', 'completed'].includes(o.status)
    ).length;
    return { queued, inRoute, delivered };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = normalizeDigits(searchQuery).trim().toLowerCase();
    return orders.filter((o) => {
      if (
        statusTab === 'active' &&
        !['ready_for_courier', 'en_route', 'at_gate', 'delivered'].includes(o.status)
      ) {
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

  const statusInfo = (status) => {
    if (status === 'completed') return { tone: 'emerald', label: pt('statusCompleted') };
    if (status === 'delivered') return { tone: 'emerald', label: pt('statusDelivered') };
    if (status === 'at_gate') return { tone: 'saffron', label: pt('statusAtGate') };
    if (status === 'en_route') return { tone: 'saffron', label: pt('statusEnRoute') };
    if (status === 'ready_for_courier') return { tone: 'sky', label: pt('statusReady') };
    return { tone: 'neutral', label: pt('statusNew') };
  };

  const handleAdvance = async (order, action) => {
    setFeedback(null);
    setAdvancingId(order.id);
    try {
      const res = await apiFetch(`/api/express/orders/${order.id}/courier-status`, {
        method: 'POST',
        body: { action },
      });
      playScannerBeep('ok');
      setFeedback({
        tone: 'success',
        text: `${res.order.order_no} → ${statusInfo(res.order.status).label}`,
      });
      await Promise.all([loadOrders(), onRefreshBootstrap?.()]);
    } catch (err) {
      playScannerBeep('expired');
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setAdvancingId(null);
    }
  };

  const handleVoiceLandmark = (order) => {
    setPlayingVoiceId(order.id);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `${order.nahia}. ${order.landmark_text || 'Передать у ворот двора'}`
        );
        utter.lang = lang === 'en' ? 'en-US' : 'ru-RU';
        utter.onend = () => setPlayingVoiceId(null);
        window.speechSynthesis.speak(utter);
        setTimeout(() => setPlayingVoiceId(null), 4000);
        return;
      } catch {
        // fallback timer below
      }
    }
    setTimeout(() => setPlayingVoiceId(null), 2500);
  };

  const storeById = useMemo(() => {
    const m = {};
    for (const s of stores) m[s.id] = s;
    return m;
  }, [stores]);

  const getCashToCollect = (order) => {
    if (order.payment_method === 'cash_afn') {
      return Number(order.cash_tendered_afn || order.total_afn);
    }
    if (order.payment_method === 'cash_usd') {
      return Number(order.total_afn);
    }
    return 0;
  };

  const checkHotFood = (order) =>
    (order.items || []).some(
      (it) =>
        Number(it.thermobox_temp_c || 0) >= 60 ||
        it.category === 'bakery' ||
        it.category === 'hot_food'
    );

  return (
    <div className="overview-page" style={{ display: 'grid', gap: 20, minWidth: 0 }}>
      <section
        className="page-intro"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px 16px',
          marginBottom: 0,
        }}
      >
        <h1 style={{ margin: 0, lineHeight: 1.2 }}>{ui.pageTitle}</h1>
        <div className="toolbar-actions" style={{ flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="button secondary"
            style={HEADER_BTN_STYLE}
            onClick={loadOrders}
            disabled={loading}
          >
            {t('common.refresh')}
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`notice ${feedback.tone === 'error' ? 'error' : 'success'}`}
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="icon-button"
            onClick={() => setFeedback(null)}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
      )}

      <div className="metric-ledger" style={{ marginBottom: 0 }}>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(metrics.queued, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricQueued}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(metrics.inRoute, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricInRoute}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(metrics.delivered, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricDelivered}
            </span>
          </div>
        </div>
      </div>

      <section className="data-panel">
        <div className="data-toolbar" style={TOOLBAR_STYLE}>
          <label className="search-box" style={SEARCH_BOX_STYLE}>
            <SearchIcon />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ui.searchPh}
              aria-label={ui.searchPh}
            />
          </label>
          <div
            className="workspace-tabs"
            role="tablist"
            aria-label={ui.pageTitle}
            style={TABS_TRACK_STYLE}
          >
            <button
              type="button"
              role="tab"
              style={TAB_BTN_STYLE}
              aria-selected={statusTab === 'active'}
              aria-current={statusTab === 'active' ? 'page' : undefined}
              className={statusTab === 'active' ? 'is-active' : ''}
              onClick={() => setStatusTab('active')}
            >
              {ui.tabActive}
            </button>
            <button
              type="button"
              role="tab"
              style={TAB_BTN_STYLE}
              aria-selected={statusTab === 'all'}
              aria-current={statusTab === 'all' ? 'page' : undefined}
              className={statusTab === 'all' ? 'is-active' : ''}
              onClick={() => setStatusTab('all')}
            >
              {ui.tabAll}
            </button>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <EmptyState
            title={t('common.empty')}
            subtitle={orders.length === 0 ? ui.emptySub : ui.noFilteredSub}
            action={
              searchQuery.trim() ? (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => setSearchQuery('')}
                >
                  {ui.resetFilterBtn}
                </button>
              ) : (
                <button
                  type="button"
                  className="button primary small"
                  onClick={() => onSwitchWorkspace?.('pos:express_pick')}
                >
                  {pt('courierOpenPosPick')}
                </button>
              )
            }
          />
        ) : (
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
                  const nextAction = NEXT_STEP_ACTIONS[order.status];
                  const nextLabel = ui.nextSteps[order.status];
                  const st = statusInfo(order.status);
                  const totalQty = (order.items || []).reduce(
                    (acc, it) => acc + Number(it.qty || 1),
                    0
                  );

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
                        {fmtCount(totalQty, lang)} {ui.itemsWord}
                      </td>
                      <td className="right number-value">{formatAfn(order.total_afn, lang)}</td>
                      <td>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td className="right" style={{ textAlign: 'end' }}>
                        <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => setDetailOrderId(order.id)}
                          >
                            {ui.detailsBtn}
                          </button>
                          {nextAction && nextLabel ? (
                            <button
                              type="button"
                              className="button primary small"
                              disabled={advancingId === order.id}
                              onClick={() => handleAdvance(order, nextAction)}
                            >
                              {advancingId === order.id ? '…' : nextLabel}
                            </button>
                          ) : order.status === 'new' ? (
                            <button
                              type="button"
                              className="button secondary small"
                              onClick={() => onSwitchWorkspace?.('pos:express_pick')}
                            >
                              {pt('courierOpenPosPick')}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrderId(null)}
        title={
          detailOrder ? (
            <span dir="ltr" style={MONO_TEXT_STYLE}>
              {detailOrder.order_no}
            </span>
          ) : (
            ''
          )
        }
        subtitle={
          detailOrder
            ? `${getNahiaName(detailOrder.nahia, lang)} · ${formatDualDate(detailOrder.created_at, lang)}`
            : ''
        }
        dir={resolvedDir}
      >
        {detailOrder &&
          (() => {
            const detailStore = storeById[detailOrder.store_id];
            const detailAction = NEXT_STEP_ACTIONS[detailOrder.status];
            const detailNextLabel = ui.nextSteps[detailOrder.status];
            const detailCash = getCashToCollect(detailOrder);
            const detailSt = statusInfo(detailOrder.status);

            return (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Badge tone={detailSt.tone}>{detailSt.label}</Badge>
                  <Badge tone="emerald">
                    {t('express.halalSeal')}{' '}
                    <span dir="ltr" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {detailOrder.halal_seal_code}
                    </span>
                  </Badge>
                  {checkHotFood(detailOrder) ? (
                    <Badge tone="saffron">{pt('thermoboxCheck')}</Badge>
                  ) : null}
                </div>

                <div className="report-rows" style={{ padding: 0 }}>
                  <div>
                    <span className="muted">{pt('courierPoint')}</span>
                    <strong>
                      {pickLocalized(detailStore, 'name', lang) ||
                        `#${fmtCount(detailOrder.store_id, lang)}`}
                    </strong>
                  </div>
                  <div>
                    <span className="muted">{pt('customerLabel')}</span>
                    <span>
                      <strong>{detailOrder.customer_name}</strong> ·{' '}
                      <span dir="ltr" style={MONO_TEXT_STYLE}>
                        {detailOrder.customer_phone}
                      </span>
                    </span>
                  </div>
                  <div>
                    <span className="muted">{pt('landmarkLabel')}</span>
                    <span>
                      {detailOrder.landmark_text}
                      <span className="cell-secondary" dir="ltr" style={MONO_TEXT_STYLE}>
                        GPS: {Number(detailOrder.gps_lat).toFixed(4)},{' '}
                        {Number(detailOrder.gps_lng).toFixed(4)}
                      </span>
                    </span>
                  </div>
                  {detailOrder.leave_at_gate ? (
                    <div>
                      <span className="muted">{pt('gateModeLabel')}</span>
                      <strong>{t('courier.gateOnly')}</strong>
                    </div>
                  ) : null}
                  <div>
                    <span className="muted">{pt('itemsLabel')}</span>
                    <span>
                      {(detailOrder.items || [])
                        .map(
                          (it) =>
                            `${pickLocalized(it, 'name', lang) || it.name_ru} × ${fmtCount(it.qty, lang)}`
                        )
                        .join(' · ')}
                    </span>
                  </div>
                  <div>
                    <span className="muted">{pt('paymentLabel')}</span>
                    <span className="number-value">
                      {detailOrder.payment_method === 'cash_afn'
                        ? `${t('courier.takeCash')}: ${formatAfn(detailCash, lang)} · ${t('courier.giveChange')}: ${formatAfn(detailOrder.courier_change_afn, lang)}`
                        : `${ui.payMethods[detailOrder.payment_method] || detailOrder.payment_method} · ${formatAfn(detailOrder.total_afn, lang)}`}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`button small ${
                      playingVoiceId === detailOrder.id ? 'primary' : 'secondary'
                    }`}
                    onClick={() => handleVoiceLandmark(detailOrder)}
                  >
                    <VoiceIcon />
                    <span>
                      {playingVoiceId === detailOrder.id
                        ? `${pt('courierVoicePlaying')} (${fmtCount(detailOrder.voice_note_duration_sec || 11, lang)} s)`
                        : `${pt('courierVoicePlay')} (${fmtCount(detailOrder.voice_note_duration_sec || 11, lang)} s)`}
                    </span>
                  </button>
                  <a
                    href={`tel:${detailOrder.customer_phone}`}
                    className="button secondary small"
                  >
                    {t('common.phone')}
                  </a>
                  <a
                    href={`https://wa.me/${String(detailOrder.customer_phone || '').replace(/[^\d]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="button secondary small"
                  >
                    <span dir="ltr">{pt('whatsappLabel')}</span>
                  </a>
                </div>

                {detailAction && detailNextLabel ? (
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setDetailOrderId(null)}
                    >
                      {t('common.close')}
                    </button>
                    <button
                      type="button"
                      className="button primary"
                      onClick={async () => {
                        await handleAdvance(detailOrder, detailAction);
                        setDetailOrderId(null);
                      }}
                    >
                      {detailNextLabel}
                    </button>
                  </div>
                ) : detailOrder.status === 'completed' ? (
                  <div className="notice success" style={{ margin: 0 }}>
                    {pt('courierCompletedNote')}
                  </div>
                ) : null}
              </div>
            );
          })()}
      </Modal>
    </div>
  );
}
