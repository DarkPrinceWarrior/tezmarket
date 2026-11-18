import React, { useEffect, useState } from 'react';
import { apiFetch, formatAfn, formatDualDate, pickLocalized } from '../../api.js';
import { Badge, EmptyState, Modal } from '../../components/SharedUI.jsx';
import { KABUL_NAHIAS, ec, formatOrderStatus, getInitials, getNahiaName, toLangDigits } from './expressLocale.js';

const STAFF_ROLES = new Set(['operator', 'owner', 'cashier', 'pharmacist', 'agent', 'courier']);

const ORDER_STEPS = [
  { id: 'new', key: 'stepNew' },
  { id: 'ready_for_courier', key: 'stepPicked' },
  { id: 'en_route', key: 'stepEnRoute' },
  { id: 'at_gate', key: 'stepGate' },
  { id: 'completed', key: 'stepDone' },
];

function stepIndexForStatus(status) {
  switch (status) {
    case 'new':
      return 0;
    case 'picking':
    case 'ready_for_courier':
      return 1;
    case 'en_route':
      return 2;
    case 'at_gate':
    case 'delivered':
      return 3;
    case 'completed':
      return 4;
    default:
      return 0;
  }
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65M13.5 2.5v2.5H11" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 2.5h2.4l1 2.8-1.4 1.1a7.6 7.6 0 0 0 4.1 4.1l1.1-1.4 2.8 1v2.4a1.2 1.2 0 0 1-1.3 1.2A10.5 10.5 0 0 1 2.3 3.8a1.2 1.2 0 0 1 1.2-1.3Z" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3.5h10a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H6.5L3 14v-2.3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.5 2.5 13.5 4.5 11.5 6.5" />
      <path d="M3 7.5v-1a2 2 0 0 1 2-2h8.5" />
      <path d="M4.5 13.5 2.5 11.5 4.5 9.5" />
      <path d="M13 8.5v1a2 2 0 0 1-2 2H2.5" />
    </svg>
  );
}

const TRACKER_LABELS = {
  ru: {
    tabCurrent: 'Текущий заказ',
    tabHistory: 'Мои заказы и адреса',
    courier: 'Курьер',
    gateLandmark: 'Ориентир',
    paymentGate: 'Оплата',
    itemsRow: 'Состав',
    editBtn: 'Изменить адрес',
    activeBadge: 'Текущий',
    repeatOrder: 'Повторить заказ',
    trackOrder: 'Отследить',
    staffTools: 'Для персонала',
    noActiveTitle: 'Нет активного заказа',
    noActiveSub: 'Оформите заказ в витрине или повторите прошлый из истории.',
    viewHistoryBtn: 'К истории заказов',
  },
  fa: {
    tabCurrent: 'سفارش فعال',
    tabHistory: 'سفارش‌ها و آدرس‌ها',
    courier: 'پیک',
    gateLandmark: 'نشانی دروازه',
    paymentGate: 'پرداخت',
    itemsRow: 'اقلام',
    editBtn: 'تغییر آدرس',
    activeBadge: 'فعلی',
    repeatOrder: 'تکرار سفارش',
    trackOrder: 'پیگیری',
    staffTools: 'ابزار کارکنان',
    noActiveTitle: 'سفارش فعالی وجود ندارد',
    noActiveSub: 'از ویترین سفارش دهید یا سفارش قبلی را تکرار کنید.',
    viewHistoryBtn: 'مشاهده تاریخچه',
  },
  ps: {
    tabCurrent: 'فعال امر',
    tabHistory: 'زما امرونه او پتې',
    courier: 'ډرایور',
    gateLandmark: 'د دروازې نښه',
    paymentGate: 'تادیه',
    itemsRow: 'توکي',
    editBtn: 'پته بدلول',
    activeBadge: 'اوسنی',
    repeatOrder: 'امر تکرارول',
    trackOrder: 'تعقیب',
    staffTools: 'د کارکوونکو وسیلې',
    noActiveTitle: 'فعال امر نشته',
    noActiveSub: 'له ویترین څخه امر وکړئ یا تېر امر تکرار کړئ.',
    viewHistoryBtn: 'د امرونو تاریخچه',
  },
  en: {
    tabCurrent: 'Current order',
    tabHistory: 'My orders & addresses',
    courier: 'Courier',
    gateLandmark: 'Landmark',
    paymentGate: 'Payment',
    itemsRow: 'Items',
    editBtn: 'Change address',
    activeBadge: 'Active',
    repeatOrder: 'Repeat order',
    trackOrder: 'Track',
    staffTools: 'Staff tools',
    noActiveTitle: 'No active order',
    noActiveSub: 'Place a new order from the storefront or repeat a previous one.',
    viewHistoryBtn: 'View order history',
  },
};

export function OrderTrackerView({
  open,
  mode, // 'tracker' | 'profile'
  onSwitchMode,
  onClose,
  order,
  onOrderUpdated,
  ordersHistory = [],
  onSelectOrder,
  onRepeatOrder,
  address,
  onOpenAddress,
  lang = 'ru',
  dir = 'ltr',
  currentUser,
  onSwitchWorkspace,
}) {
  const [activeTab, setActiveTab] = useState(mode || 'profile');
  const [refreshing, setRefreshing] = useState(false);
  const [callToast, setCallToast] = useState('');

  useEffect(() => {
    if (open) {
      setActiveTab(mode === 'tracker' && order ? 'tracker' : mode || 'profile');
      setCallToast('');
    }
  }, [open, mode, order]);

  const switchTab = (next) => {
    setActiveTab(next);
    if (typeof onSwitchMode === 'function') {
      onSwitchMode(next);
    }
  };

  useEffect(() => {
    if (!open || activeTab !== 'tracker' || !order?.id) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/express/orders/${order.id}`);
        const fresh = res?.order || res;
        if (alive && fresh?.id) onOrderUpdated(fresh);
      } catch {
        // ignore transient poll error
      }
    };
    const timer = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [open, activeTab, order?.id, onOrderUpdated]);

  const manualRefresh = async () => {
    if (!order?.id) return;
    setRefreshing(true);
    try {
      const res = await apiFetch(`/api/express/orders/${order.id}`);
      const fresh = res?.order || res;
      if (fresh?.id) onOrderUpdated(fresh);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  if (!open) return null;

  const L = TRACKER_LABELS[lang] || TRACKER_LABELS.ru;
  const afnDir = lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr';
  const isStaff = Boolean(currentUser?.role && STAFF_ROLES.has(currentUser.role));
  const activeIdx = order ? stepIndexForStatus(order.status) : 0;
  const isCash = order?.payment_method === 'cash_afn' || order?.payment_method === 'cash_usd';
  const sealCode = order?.halal_seal_code || '#882';
  const defaultCourier =
    lang === 'en' ? 'Ahmad Shah' : lang === 'fa' || lang === 'ps' ? 'احمد شاه' : 'Ахмад Шах';
  const defaultCustomer =
    lang === 'en' ? 'Farid Rahimi' : lang === 'fa' || lang === 'ps' ? 'فرید رحیمی' : 'Фарид Рахими';
  const courierName = order?.courier_name || defaultCourier;
  const customerPhoneDisplay = address?.customer_phone || '+93 70 842 19 04';

  const paymentMethodDisplay =
    {
      hesabpay: 'HesabPay',
      mpaisa: 'M-Paisa',
      nasiya: 'Nasiya',
      cash_afn: 'AFN',
      cash_usd: 'USD',
    }[order?.payment_method] || order?.payment_method || 'HesabPay';

  const orderItemsSummary =
    Array.isArray(order?.items) && order.items.length > 0
      ? order.items
          .map((it) => {
            const label = pickLocalized(it, 'name', lang) || it.name_ru || it.name_en || `#${it.product_id}`;
            return `${label} × ${toLangDigits(it.qty || 1, lang)}`;
          })
          .join(', ')
      : '';

  const savedAddresses = [];
  if (address?.nahia) {
    savedAddresses.push({
      id: `active-${address.nahia}`,
      nahia: address.nahia,
      name: getNahiaName(address.nahia, lang),
      landmark: address.landmark || '',
      isActive: true,
    });
  }
  for (const n of KABUL_NAHIAS) {
    if (savedAddresses.length >= 2) break;
    if (savedAddresses.some((s) => s.nahia === n.id)) continue;
    savedAddresses.push({
      id: n.id,
      nahia: n.id,
      name: n.names[lang] || n.names.ru,
      landmark: n.landmark[lang] || n.landmark.ru,
      isActive: false,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        activeTab === 'tracker' && order ? (
          <span>
            {ec(lang, 'orderTitle')}{' '}
            <span
              dir="ltr"
              style={{
                unicodeBidi: 'isolate',
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
              }}
            >
              {`#${order.order_no || order.order_number || order.id}`}
            </span>
          </span>
        ) : (
          L.tabHistory
        )
      }
      subtitle={
        activeTab === 'tracker' && order
          ? `${getNahiaName(order.nahia, lang)} · ${formatDualDate(order.created_at, lang)}`
          : `${currentUser?.name || defaultCustomer} · Kabul`
      }
      dir={dir}
      wide
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {/* Unambiguous Separation Tabs: "Текущий заказ" vs "Мои заказы и адреса" (kept outside express-order-tracker so Refresh stays first button inside tracker!) */}
        <div
          className="workspace-tabs"
          role="tablist"
          style={{
            margin: 0,
            width: '100%',
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 4,
            padding: 3,
            background: '#F1F3F7',
            border: '1px solid var(--line, #E4E7EC)',
            borderRadius: 10,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tracker'}
            className={activeTab === 'tracker' ? 'is-active' : ''}
            onClick={() => switchTab('tracker')}
            data-testid="express-tab-current-order"
            style={{
              width: '100%',
              minHeight: 36,
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid transparent',
              background: activeTab === 'tracker' ? '#FFFFFF' : 'transparent',
              color: activeTab === 'tracker' ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
              boxShadow: activeTab === 'tracker' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
              fontWeight: activeTab === 'tracker' ? 600 : 500,
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              minWidth: 0,
            }}
          >
            {order && order.status !== 'completed' && (
              <span
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#059669',
                  flexShrink: 0,
                }}
              />
            )}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {L.tabCurrent}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            className={activeTab === 'profile' ? 'is-active' : ''}
            onClick={() => switchTab('profile')}
            data-testid="express-tab-orders-addresses"
            style={{
              width: '100%',
              minHeight: 36,
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid transparent',
              background: activeTab === 'profile' ? '#FFFFFF' : 'transparent',
              color: activeTab === 'profile' ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
              boxShadow: activeTab === 'profile' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
              fontWeight: activeTab === 'profile' ? 600 : 500,
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              minWidth: 0,
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {L.tabHistory}
            </span>
            {ordersHistory.length > 0 && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: activeTab === 'profile' ? '#F1F3F7' : '#E4E7EC',
                  color: 'var(--ink-secondary, #3B3F4A)',
                  fontVariantNumeric: 'tabular-nums',
                  flexShrink: 0,
                }}
              >
                {toLangDigits(ordersHistory.length, lang)}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'tracker' ? (
          order ? (
            /* LIVE ORDER TRACKER */
            <div
              className="ax-tracker-view"
              data-testid="express-order-tracker"
              style={{ display: 'flex', flexDirection: 'column', gap: 11 }}
            >
              {/* Status Header + 5-Step Progress Track (first button MUST remain Refresh) */}
              <div
                className="data-panel"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--line, #E4E7EC)',
                  borderRadius: 12,
                  padding: '12px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 11,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <div>
                      <Badge tone={order.status === 'completed' ? 'emerald' : 'sky'}>
                        {formatOrderStatus(order.status, lang)}
                      </Badge>
                    </div>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        letterSpacing: '-0.02em',
                        color: 'var(--ink, #111318)',
                        fontVariantNumeric: 'tabular-nums',
                        lineHeight: 1.25,
                      }}
                    >
                      {order.status === 'completed' || order.status === 'delivered'
                        ? ec(lang, 'etaDelivered')
                        : ec(lang, 'etaArriving', { eta: toLangDigits(order.eta_minutes || 14, lang) })}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="button secondary small"
                    onClick={manualRefresh}
                    disabled={refreshing}
                    style={{
                      minHeight: 34,
                      borderRadius: 8,
                      border: '1px solid var(--line, #E4E7EC)',
                      background: '#FFFFFF',
                      color: 'var(--ink-secondary, #3B3F4A)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      flexShrink: 0,
                    }}
                  >
                    <RefreshIcon />
                    {ec(lang, 'refreshStatus')}
                  </button>
                </div>

                <div
                  className="ax-progress-steps"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                    gap: 6,
                  }}
                >
                  {ORDER_STEPS.map((st, idx) => {
                    const done = idx <= activeIdx;
                    return (
                      <div
                        key={st.id}
                        className={`ax-step-col ${done ? 'is-done' : ''}`}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          fontSize: 11,
                          color: done ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
                          fontWeight: done ? 600 : 500,
                          minWidth: 0,
                        }}
                      >
                        <div
                          className="ax-step-bar"
                          style={{
                            height: 5,
                            borderRadius: 99,
                            background: done ? 'var(--cobalt, #2563EB)' : 'var(--line, #E4E7EC)',
                          }}
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ec(lang, st.key)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2026 Studio Cartography Kabul Route SVG (Compact 4:1) */}
              <div
                className="ax-track-map"
                style={{
                  position: 'relative',
                  borderRadius: 12,
                  border: '1px solid var(--line, #E4E7EC)',
                  background: '#F3F4F8',
                  overflow: 'hidden',
                }}
              >
                <svg
                  viewBox="0 0 460 112"
                  dir="ltr"
                  style={{ direction: 'ltr', width: '100%', height: 'auto', display: 'block' }}
                  className="ax-track-map-svg"
                >
                  <rect width="460" height="112" fill="#F3F4F8" />
                  <rect x="34" y="13" width="98" height="32" rx="6" fill="#E9ECF2" />
                  <rect x="284" y="62" width="116" height="32" rx="6" fill="#E9ECF2" />
                  {/* Kabul River */}
                  <path
                    d="M-4 97C95 89 190 104 298 92C372 84 426 80 466 84V101C386 98 298 109 188 105C100 102 36 105 -4 109Z"
                    fill="#DBEAFE"
                    stroke="#BFDBFE"
                    strokeWidth="0.8"
                  />
                  {/* Major Roads */}
                  <path d="M0 56H460M160 0V112M318 0V112" stroke="#E2E6EE" strokeWidth="7.6" />
                  <path d="M0 56H460M160 0V112M318 0V112" stroke="#FFFFFF" strokeWidth="5.2" />
                  {/* Delivery Route */}
                  <path
                    d="M74 86L160 56H318L384 31"
                    stroke="#2563EB"
                    strokeWidth="2.4"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {/* Store Pin (#2563EB Cobalt) */}
                  <circle cx="74" cy="86" r="7.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.8" />
                  <circle cx="74" cy="86" r="2.6" fill="#FFFFFF" />
                  {/* Destination Gate Pin (#FF335F Electric Coral) */}
                  <circle cx="384" cy="31" r="11.5" fill="#FF335F" fillOpacity="0.16" />
                  <circle cx="384" cy="31" r="7.5" fill="#FF335F" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="384" cy="31" r="2.4" fill="#FFFFFF" />
                  {/* Live Courier Marker (#18181B Carbon Obsidian) */}
                  <circle
                    cx={activeIdx === 0 ? 74 : activeIdx === 1 ? 160 : activeIdx === 2 ? 270 : 366}
                    cy={activeIdx === 0 ? 86 : activeIdx === 1 ? 56 : activeIdx === 2 ? 56 : 35}
                    r="8.8"
                    fill="#18181B"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle
                    cx={activeIdx === 0 ? 74 : activeIdx === 1 ? 160 : activeIdx === 2 ? 270 : 366}
                    cy={activeIdx === 0 ? 86 : activeIdx === 1 ? 56 : activeIdx === 2 ? 56 : 35}
                    r="2.8"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>

              {/* Concise Courier & Order Details */}
              <div
                className="data-panel"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--line, #E4E7EC)',
                  borderRadius: 12,
                  overflow: 'hidden',
                }}
              >
                <div className="report-rows" style={{ padding: '2px 16px' }}>
                  <div
                    style={{
                      padding: '8px 0',
                      borderBottom: '1px solid var(--line-subtle, #EEF0F4)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 16,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: 'var(--muted, #666C7A)', flexShrink: 0 }}>{L.courier}</span>
                    <span
                      style={{
                        color: 'var(--ink, #111318)',
                        fontWeight: 500,
                        fontVariantNumeric: 'tabular-nums',
                        textAlign: 'end',
                      }}
                    >
                      {courierName} · {ec(lang, 'halalSealLabel', { seal: sealCode })}
                    </span>
                  </div>

                  <div
                    style={{
                      padding: '8px 0',
                      borderBottom: '1px solid var(--line-subtle, #EEF0F4)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 16,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: 'var(--muted, #666C7A)', flexShrink: 0 }}>{L.gateLandmark}</span>
                    <span style={{ color: 'var(--ink, #111318)', textAlign: 'end', overflowWrap: 'anywhere' }}>
                      {getNahiaName(order.nahia, lang)} · {order.landmark_text}
                    </span>
                  </div>

                  {orderItemsSummary && (
                    <div
                      style={{
                        padding: '8px 0',
                        borderBottom: '1px solid var(--line-subtle, #EEF0F4)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 16,
                        fontSize: 13,
                      }}
                    >
                      <span style={{ color: 'var(--muted, #666C7A)', flexShrink: 0 }}>{L.itemsRow}</span>
                      <span style={{ color: 'var(--ink, #111318)', textAlign: 'end', overflowWrap: 'anywhere' }}>
                        {orderItemsSummary}
                      </span>
                    </div>
                  )}

                  <div
                    style={{
                      padding: '8px 0',
                      borderBottom: 0,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 16,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: 'var(--muted, #666C7A)', flexShrink: 0 }}>{L.paymentGate}</span>
                    <span
                      style={{
                        color: isCash ? 'var(--ink, #111318)' : '#059669',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        textAlign: 'end',
                      }}
                    >
                      {isCash
                        ? ec(lang, 'cashNoteGate', {
                            total: formatAfn(order.total_afn, lang),
                            change: formatAfn(order.courier_change_afn || 0, lang),
                          })
                        : ec(lang, 'paidDigitalGate', {
                            method: paymentMethodDisplay,
                            seal: sealCode,
                          })}
                    </span>
                  </div>
                </div>
              </div>

              {callToast && (
                <div className="notice success" dir="ltr" style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
                  {callToast}
                </div>
              )}

              {/* Customer Courier Actions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <a
                  href={`tel:${order.courier_phone || '+93708421904'}`}
                  className="button secondary small"
                  onClick={(e) => {
                    e.preventDefault();
                    setCallToast(ec(lang, 'phoneCopied'));
                  }}
                  style={{
                    minHeight: 36,
                    borderRadius: 8,
                    border: '1px solid var(--line, #E4E7EC)',
                    background: '#FFFFFF',
                    color: 'var(--ink-secondary, #3B3F4A)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    textDecoration: 'none',
                  }}
                >
                  <PhoneIcon />
                  {ec(lang, 'callCourier')}
                </a>

                <a
                  href={`https://wa.me/93708421904?text=${encodeURIComponent(
                    `TezMarket #${order.order_no || order.order_number || order.id}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="button secondary small"
                  style={{
                    minHeight: 36,
                    borderRadius: 8,
                    border: '1px solid var(--line, #E4E7EC)',
                    background: '#FFFFFF',
                    color: 'var(--ink-secondary, #3B3F4A)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    textDecoration: 'none',
                  }}
                >
                  <MessageIcon />
                  {ec(lang, 'whatsappCourier')}
                </a>

                {typeof onRepeatOrder === 'function' && (
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => onRepeatOrder(order)}
                    data-testid="express-tracker-repeat-btn"
                    style={{
                      minHeight: 36,
                      borderRadius: 8,
                      border: '1px solid var(--line, #E4E7EC)',
                      background: '#FFFFFF',
                      color: 'var(--ink, #111318)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      marginInlineStart: 'auto',
                    }}
                  >
                    <RepeatIcon />
                    {L.repeatOrder}
                  </button>
                )}
              </div>

              {/* Staff-Only Operational Cross-Jumps (Never shown to regular customers/guests) */}
              {isStaff && typeof onSwitchWorkspace === 'function' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    paddingTop: 12,
                    borderTop: '1px dashed var(--line, #E4E7EC)',
                  }}
                >
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                      color: 'var(--muted, #666C7A)',
                    }}
                  >
                    {L.staffTools}
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => {
                        onClose();
                        onSwitchWorkspace('pos');
                      }}
                      data-testid="express-open-in-pos-btn"
                      style={{
                        minHeight: 32,
                        borderRadius: 8,
                        border: '1px solid var(--line, #E4E7EC)',
                        background: '#F7F8FA',
                        color: 'var(--ink-secondary, #3B3F4A)',
                        fontSize: 12,
                      }}
                    >
                      {ec(lang, 'openInPosBtn')}
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => {
                        onClose();
                        onSwitchWorkspace('courier');
                      }}
                      data-testid="express-open-in-courier-btn"
                      style={{
                        minHeight: 32,
                        borderRadius: 8,
                        border: '1px solid var(--line, #E4E7EC)',
                        background: '#F7F8FA',
                        color: 'var(--ink-secondary, #3B3F4A)',
                        fontSize: 12,
                      }}
                    >
                      {ec(lang, 'openInCourierBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              title={L.noActiveTitle}
              subtitle={L.noActiveSub}
              action={
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => switchTab('profile')}
                >
                  {L.viewHistoryBtn}
                </button>
              }
            />
          )
        ) : (
          /* MY ORDERS & ADDRESSES VIEW — Zero Duplicate Language/2G Controls + 1-Click Repeat Order */
          <div
            className="ax-profile-view"
            data-testid="express-profile-view"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {/* Clean Customer Summary Header */}
            <div
              className="data-panel account-summary"
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--line, #E4E7EC)',
                borderRadius: 12,
                padding: '15px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 13, minWidth: 0 }}>
                <div
                  className="profile-avatar"
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: '#FFF1F4',
                    border: '1px solid #FECDD3',
                    color: 'var(--brand-accent, #FF335F)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 14,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {getInitials(currentUser?.name || defaultCustomer)}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15.5, fontWeight: 600, color: 'var(--ink, #111318)', lineHeight: 1.3 }}>
                    {currentUser?.name || defaultCustomer}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted, #666C7A)', marginTop: 2 }}>
                    <span
                      dir="ltr"
                      style={{
                        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                        fontSize: 12,
                        fontVariantNumeric: 'tabular-nums',
                        unicodeBidi: 'isolate',
                      }}
                    >
                      {customerPhoneDisplay}
                    </span>{' '}
                    · HesabPay
                  </div>
                </div>
              </div>

              {order && (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => switchTab('tracker')}
                  style={{
                    minHeight: 34,
                    borderRadius: 8,
                    border: '1px solid #BFDBFE',
                    background: '#EFF6FF',
                    color: '#1E40AF',
                    fontSize: 12.5,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {L.tabCurrent} ·{' '}
                  <span dir="ltr" style={{ unicodeBidi: 'isolate', fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
                    #{order.order_no || order.order_number || order.id}
                  </span>
                </button>
              )}
            </div>

            {/* Saved Landmarks / Delivery Addresses */}
            <div
              className="data-panel"
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--line, #E4E7EC)',
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <div
                className="data-toolbar"
                style={{
                  padding: '12px 18px',
                  borderBottom: '1px solid var(--line, #E4E7EC)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div className="toolbar-title">
                  <strong style={{ fontSize: 13.5, color: 'var(--ink, #111318)' }}>
                    {ec(lang, 'savedLandmarks')}
                  </strong>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    onClose();
                    onOpenAddress();
                  }}
                  style={{ color: 'var(--cobalt, #2563EB)', fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  {L.editBtn}
                </button>
              </div>
              <div className="report-rows" style={{ padding: '2px 18px' }}>
                {savedAddresses.map((addr, idx) => (
                  <div
                    key={addr.id}
                    onClick={() => {
                      onClose();
                      onOpenAddress();
                    }}
                    style={{
                      padding: '11px 0',
                      borderBottom: idx < savedAddresses.length - 1 ? '1px solid var(--line-subtle, #EEF0F4)' : 0,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      flexWrap: 'wrap',
                      gap: 8,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      <strong style={{ color: 'var(--ink, #111318)', fontWeight: 600 }}>{addr.name}</strong>
                      {addr.isActive && (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: 5,
                            background: '#FFF1F4',
                            color: 'var(--brand-accent, #FF335F)',
                          }}
                        >
                          {L.activeBadge}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        color: 'var(--muted, #666C7A)',
                        fontSize: 12.5,
                        textAlign: 'end',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {addr.landmark}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Order History with 1-Click "Повторить заказ" */}
            <div
              className="data-panel"
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--line, #E4E7EC)',
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <div
                className="data-toolbar"
                style={{
                  padding: '12px 18px',
                  borderBottom: '1px solid var(--line, #E4E7EC)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div className="toolbar-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13.5, color: 'var(--ink, #111318)' }}>
                    {ec(lang, 'ordersHistory')}
                  </strong>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--muted, #666C7A)',
                      background: '#EEF0F5',
                      padding: '3px 8px',
                      borderRadius: 6,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {toLangDigits(ordersHistory.length, lang)}
                  </span>
                </div>
              </div>

              {ordersHistory.length === 0 ? (
                <EmptyState title={ec(lang, 'noOrdersYet')} compact />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {ordersHistory.map((ord, idx) => (
                    <div
                      key={ord.id}
                      onClick={() => {
                        onSelectOrder(ord);
                        switchTab('tracker');
                      }}
                      style={{
                        padding: '13px 18px',
                        borderBottom: idx < ordersHistory.length - 1 ? '1px solid var(--line-subtle, #EEF0F4)' : 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 200px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <strong
                            dir="ltr"
                            style={{
                              unicodeBidi: 'isolate',
                              fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                              fontSize: 13,
                              color: 'var(--ink, #111318)',
                            }}
                          >
                            {`#${ord.order_no || ord.order_number || ord.id}`}
                          </strong>
                          <Badge tone={ord.status === 'completed' ? 'emerald' : 'sky'}>
                            {formatOrderStatus(ord.status, lang)}
                          </Badge>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--muted, #666C7A)' }}>
                          {getNahiaName(ord.nahia, lang)} · {formatDualDate(ord.created_at, lang)}
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 8,
                          flexShrink: 0,
                          marginInlineStart: 'auto',
                        }}
                      >
                        <strong
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: 'var(--ink, #111318)',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <bdi dir={afnDir}>{formatAfn(ord.total_afn, lang)}</bdi>
                        </strong>

                        <button
                          type="button"
                          className="button secondary small"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOrder(ord);
                            switchTab('tracker');
                          }}
                          style={{
                            minHeight: 32,
                            borderRadius: 8,
                            padding: '0 10px',
                            fontSize: 12,
                            fontWeight: 600,
                            border: '1px solid var(--line, #E4E7EC)',
                            background: '#FFFFFF',
                            color: 'var(--ink-secondary, #3B3F4A)',
                          }}
                        >
                          {L.trackOrder}
                        </button>

                        {typeof onRepeatOrder === 'function' && (
                          <button
                            type="button"
                            className="button primary small"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRepeatOrder(ord);
                            }}
                            data-testid={`express-repeat-order-${ord.id}`}
                            style={{
                              minHeight: 32,
                              borderRadius: 8,
                              padding: '0 11px',
                              fontSize: 12,
                              fontWeight: 600,
                              background: 'var(--brand, #18181B)',
                              borderColor: 'var(--brand, #18181B)',
                              color: '#FFFFFF',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <RepeatIcon />
                            <span>{L.repeatOrder}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
