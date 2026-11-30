import React, { useEffect, useState } from 'react';
import { apiFetch, formatAfn, formatDualDate, pickLocalized } from '../../api.js';
import { Badge, DataCard, DataCardList, EmptyState, Modal, Segmented } from '../../components/SharedUI.jsx';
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
    tabHistoryShort: 'Заказы и адреса',
    courier: 'Курьер',
    gateLandmark: 'Ориентир',
    paymentGate: 'Оплата',
    itemsRow: 'Состав',
    editBtn: 'Изменить адрес',
    activeBadge: 'Текущий',
    repeatOrder: 'Повторить заказ',
    repeatShort: 'Повторить',
    trackOrder: 'Отследить',
    staffTools: 'Для персонала',
    noActiveTitle: 'Нет активного заказа',
    noActiveSub: 'Оформите заказ в витрине или повторите прошлый из истории.',
    viewHistoryBtn: 'К истории заказов',
  },
  fa: {
    tabCurrent: 'سفارش فعال',
    tabHistory: 'سفارش‌ها و آدرس‌ها',
    tabHistoryShort: 'سفارش و آدرس',
    courier: 'پیک',
    gateLandmark: 'نشانی دروازه',
    paymentGate: 'پرداخت',
    itemsRow: 'اقلام',
    editBtn: 'تغییر آدرس',
    activeBadge: 'فعلی',
    repeatOrder: 'تکرار سفارش',
    repeatShort: 'تکرار',
    trackOrder: 'پیگیری',
    staffTools: 'ابزار کارکنان',
    noActiveTitle: 'سفارش فعالی وجود ندارد',
    noActiveSub: 'از ویترین سفارش دهید یا سفارش قبلی را تکرار کنید.',
    viewHistoryBtn: 'مشاهده تاریخچه',
  },
  ps: {
    tabCurrent: 'فعال امر',
    tabHistory: 'زما امرونه او پتې',
    tabHistoryShort: 'امرونه او پتې',
    courier: 'ډرایور',
    gateLandmark: 'د دروازې نښه',
    paymentGate: 'تادیه',
    itemsRow: 'توکي',
    editBtn: 'پته بدلول',
    activeBadge: 'اوسنی',
    repeatOrder: 'امر تکرارول',
    repeatShort: 'تکرار',
    trackOrder: 'تعقیب',
    staffTools: 'د کارکوونکو وسیلې',
    noActiveTitle: 'فعال امر نشته',
    noActiveSub: 'له ویترین څخه امر وکړئ یا تېر امر تکرار کړئ.',
    viewHistoryBtn: 'د امرونو تاریخچه',
  },
  en: {
    tabCurrent: 'Current order',
    tabHistory: 'My orders & addresses',
    tabHistoryShort: 'Orders & addresses',
    courier: 'Courier',
    gateLandmark: 'Landmark',
    paymentGate: 'Payment',
    itemsRow: 'Items',
    editBtn: 'Change address',
    activeBadge: 'Active',
    repeatOrder: 'Repeat order',
    repeatShort: 'Repeat',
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

  const orderItems = Array.isArray(order?.items)
    ? order.items.map((it) => ({
        product_id: it.product_id,
        label: pickLocalized(it, 'name', lang) || it.name_ru || it.name_en || `#${it.product_id}`,
        qty: toLangDigits(it.qty || 1, lang),
        total: Number.isFinite(Number(it.line_total_afn)) && it.line_total_afn != null ? Number(it.line_total_afn) : null,
      }))
    : [];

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

  const orderNo = order ? `#${order.order_no || order.order_number || order.id}` : '';
  const isTracker = activeTab === 'tracker';
  const live = Boolean(order && order.status !== 'completed');

  const tabs = [
    {
      value: 'tracker',
      testId: 'express-tab-current-order',
      label: (
        <>
          {live && <span className="ax-trk-live-dot" aria-hidden="true" />}
          <span>{L.tabCurrent}</span>
        </>
      ),
    },
    { value: 'profile', testId: 'express-tab-orders-addresses', label: L.tabHistoryShort },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="ax-trk-modal"
      title={
        isTracker && order ? (
          <span>
            {ec(lang, 'orderTitle')}{' '}
            <span dir="ltr" className="ax-trk-mono">
              {orderNo}
            </span>
          </span>
        ) : (
          L.tabHistory
        )
      }
      subtitle={
        isTracker && order ? `${getNahiaName(order.nahia, lang)} · ${formatDualDate(order.created_at, lang)}` : undefined
      }
      dir={dir}
      wide
    >
      <div className="ax-trk-view">
        {/* Tabs live outside express-order-tracker so Refresh stays the first button inside the tracker */}
        <Segmented
          className="ax-trk-tabs"
          ariaLabel={L.tabHistory}
          value={activeTab}
          onChange={switchTab}
          options={tabs}
        />

        {isTracker ? (
          order ? (
            /* LIVE ORDER TRACKER */
            <div className="ax-tracker-view ax-trk-tracker" data-testid="express-order-tracker">
              <section className="ax-trk-head">
                <div className="ax-trk-head-text">
                  <Badge tone={order.status === 'completed' ? 'emerald' : 'sky'}>
                    {formatOrderStatus(order.status, lang)}
                  </Badge>
                  <div className="ax-trk-eta">
                    {order.status === 'completed' || order.status === 'delivered'
                      ? ec(lang, 'etaDelivered')
                      : ec(lang, 'etaArriving', { eta: toLangDigits(order.eta_minutes || 14, lang) })}
                  </div>
                </div>
                <button
                  type="button"
                  className="ax-trk-refresh"
                  onClick={manualRefresh}
                  disabled={refreshing}
                  aria-label={ec(lang, 'refreshStatus')}
                  title={ec(lang, 'refreshStatus')}
                >
                  <RefreshIcon />
                </button>
              </section>

              <ol className="ax-progress-steps ax-trk-steps" aria-label={ec(lang, 'orderTitle')}>
                {ORDER_STEPS.map((st, idx) => {
                  const done = idx <= activeIdx;
                  return (
                    <li
                      key={st.id}
                      className={`ax-step-col ${done ? 'is-done' : ''} ${idx === activeIdx ? 'is-current' : ''}`}
                      aria-current={idx === activeIdx ? 'step' : undefined}
                    >
                      <span className="ax-step-bar" aria-hidden="true" />
                      <span className="ax-trk-step-label">{ec(lang, st.key)}</span>
                    </li>
                  );
                })}
              </ol>

              {/* Kabul route map */}
              <div className="ax-track-map ax-trk-map" aria-hidden="true">
                <svg viewBox="0 0 460 112" dir="ltr" className="ax-track-map-svg">
                  <rect width="460" height="112" fill="#F3F4F8" />
                  <rect x="34" y="13" width="98" height="32" rx="6" fill="#E9ECF2" />
                  <rect x="284" y="62" width="116" height="32" rx="6" fill="#E9ECF2" />
                  <path
                    d="M-4 97C95 89 190 104 298 92C372 84 426 80 466 84V101C386 98 298 109 188 105C100 102 36 105 -4 109Z"
                    fill="#DBEAFE"
                    stroke="#BFDBFE"
                    strokeWidth="0.8"
                  />
                  <path d="M0 56H460M160 0V112M318 0V112" stroke="#E2E6EE" strokeWidth="7.6" />
                  <path d="M0 56H460M160 0V112M318 0V112" stroke="#FFFFFF" strokeWidth="5.2" />
                  <path
                    d="M74 86L160 56H318L384 31"
                    stroke="#2563EB"
                    strokeWidth="2.4"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="74" cy="86" r="7.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.8" />
                  <circle cx="74" cy="86" r="2.6" fill="#FFFFFF" />
                  <circle cx="384" cy="31" r="11.5" fill="#FF335F" fillOpacity="0.16" />
                  <circle cx="384" cy="31" r="7.5" fill="#FF335F" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="384" cy="31" r="2.4" fill="#FFFFFF" />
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

              {/* Courier & delivery facts: flat rows separated by hairlines */}
              <dl className="ax-trk-rows">
                <div className="ax-trk-row">
                  <dt>{L.courier}</dt>
                  <dd>
                    {courierName} · {ec(lang, 'halalSealLabel', { seal: sealCode })}
                  </dd>
                </div>
                <div className="ax-trk-row">
                  <dt>{L.gateLandmark}</dt>
                  <dd>
                    {getNahiaName(order.nahia, lang)}
                    {order.landmark_text ? ` · ${order.landmark_text}` : ''}
                  </dd>
                </div>
                <div className="ax-trk-row">
                  <dt>{L.paymentGate}</dt>
                  <dd className={isCash ? '' : 'is-paid'}>
                    {isCash
                      ? ec(lang, 'cashNoteGate', {
                          total: formatAfn(order.total_afn, lang),
                          change: formatAfn(order.courier_change_afn || 0, lang),
                        })
                      : ec(lang, 'paidDigitalGate', {
                          method: paymentMethodDisplay,
                          seal: sealCode,
                        })}
                  </dd>
                </div>
              </dl>

              {orderItems.length > 0 && (
                <section className="ax-trk-items">
                  <h3 className="ax-trk-sec-title">{L.itemsRow}</h3>
                  <ul className="ax-trk-item-list">
                    {orderItems.map((it, i) => (
                      <li key={`${it.product_id ?? i}-${i}`} className="ax-trk-item">
                        <span className="ax-trk-item-name">{it.label}</span>
                        <span className="ax-trk-item-qty">× {it.qty}</span>
                        {it.total != null && (
                          <bdi dir={afnDir} className="ax-trk-item-sum">
                            {formatAfn(it.total, lang)}
                          </bdi>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {callToast && (
                <div className="notice success ax-trk-toast" dir="ltr">
                  {callToast}
                </div>
              )}

              <div className="ax-trk-actions">
                <a
                  href={`tel:${order.courier_phone || '+93708421904'}`}
                  className="button secondary ax-trk-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    setCallToast(ec(lang, 'phoneCopied'));
                  }}
                >
                  <PhoneIcon />
                  <span>{ec(lang, 'callCourier')}</span>
                </a>
                <a
                  href={`https://wa.me/93708421904?text=${encodeURIComponent(`TezMarket ${orderNo}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="button secondary ax-trk-btn"
                >
                  <MessageIcon />
                  <span>{ec(lang, 'whatsappCourier')}</span>
                </a>
              </div>

              {typeof onRepeatOrder === 'function' && (
                <div className="ax-trk-actions ax-trk-actions--single">
                  <button
                    type="button"
                    className="button secondary ax-trk-btn"
                    onClick={() => onRepeatOrder(order)}
                    data-testid="express-tracker-repeat-btn"
                  >
                    <RepeatIcon />
                    <span>{L.repeatOrder}</span>
                  </button>
                </div>
              )}

              {/* Staff-only operational cross-jumps (never shown to customers/guests) */}
              {isStaff && typeof onSwitchWorkspace === 'function' && (
                <section className="ax-trk-staff">
                  <h3 className="ax-trk-sec-title">{L.staffTools}</h3>
                  <div className="ax-trk-actions">
                    <button
                      type="button"
                      className="button secondary ax-trk-btn"
                      onClick={() => {
                        onClose();
                        onSwitchWorkspace('pos');
                      }}
                      data-testid="express-open-in-pos-btn"
                    >
                      {ec(lang, 'openInPosBtn')}
                    </button>
                    <button
                      type="button"
                      className="button secondary ax-trk-btn"
                      onClick={() => {
                        onClose();
                        onSwitchWorkspace('courier');
                      }}
                      data-testid="express-open-in-courier-btn"
                    >
                      {ec(lang, 'openInCourierBtn')}
                    </button>
                  </div>
                </section>
              )}
            </div>
          ) : (
            <EmptyState
              title={L.noActiveTitle}
              subtitle={L.noActiveSub}
              action={
                <button type="button" className="button secondary ax-trk-btn" onClick={() => switchTab('profile')}>
                  {L.viewHistoryBtn}
                </button>
              }
            />
          )
        ) : (
          /* MY ORDERS & ADDRESSES */
          <div className="ax-profile-view ax-trk-profile" data-testid="express-profile-view">
            <section className="ax-trk-account">
              <div className="ax-trk-avatar" aria-hidden="true">
                {getInitials(currentUser?.name || defaultCustomer)}
              </div>
              <div className="ax-trk-account-text">
                <strong>{currentUser?.name || defaultCustomer}</strong>
                <span dir="ltr" className="ax-trk-mono">
                  {customerPhoneDisplay}
                </span>
              </div>
            </section>

            <section className="ax-trk-section">
              <div className="ax-trk-sec-head">
                <h3 className="ax-trk-sec-title">{ec(lang, 'savedLandmarks')}</h3>
                <button
                  type="button"
                  className="ax-trk-link"
                  onClick={() => {
                    onClose();
                    onOpenAddress();
                  }}
                >
                  {L.editBtn}
                </button>
              </div>
              <ul className="ax-trk-addr-list">
                {savedAddresses.map((addr) => (
                  <li key={addr.id} className="ax-trk-addr">
                    <span className="ax-trk-addr-name">
                      <strong>{addr.name}</strong>
                      {addr.isActive && <span className="ax-trk-chip">{L.activeBadge}</span>}
                    </span>
                    {addr.landmark && <span className="ax-trk-addr-landmark">{addr.landmark}</span>}
                  </li>
                ))}
              </ul>
            </section>

            <section className="ax-trk-section">
              <div className="ax-trk-sec-head">
                <h3 className="ax-trk-sec-title">{ec(lang, 'ordersHistory')}</h3>
                <span className="ax-trk-count">{toLangDigits(ordersHistory.length, lang)}</span>
              </div>
              <DataCardList empty={{ title: ec(lang, 'noOrdersYet') }} label={ec(lang, 'ordersHistory')}>
                {ordersHistory.map((ord) => (
                  <DataCard
                    key={ord.id}
                    title={
                      <span dir="ltr" className="ax-trk-mono">
                        {`#${ord.order_no || ord.order_number || ord.id}`}
                      </span>
                    }
                    subtitle={`${getNahiaName(ord.nahia, lang)} · ${formatDualDate(ord.created_at, lang)}`}
                    status={{ label: formatOrderStatus(ord.status, lang), tone: ord.status === 'completed' ? 'success' : 'info' }}
                    amount={<bdi dir={afnDir}>{formatAfn(ord.total_afn, lang)}</bdi>}
                    actions={
                      <>
                        <button
                          type="button"
                          className="button secondary ax-trk-btn"
                          onClick={() => {
                            onSelectOrder(ord);
                            switchTab('tracker');
                          }}
                        >
                          {L.trackOrder}
                        </button>
                        {typeof onRepeatOrder === 'function' && (
                          <button
                            type="button"
                            className="button primary ax-trk-btn"
                            onClick={() => onRepeatOrder(ord)}
                            data-testid={`express-repeat-order-${ord.id}`}
                          >
                            <RepeatIcon />
                            <span>{L.repeatShort}</span>
                          </button>
                        )}
                      </>
                    }
                  />
                ))}
              </DataCardList>
            </section>
          </div>
        )}
      </div>
    </Modal>
  );
}
