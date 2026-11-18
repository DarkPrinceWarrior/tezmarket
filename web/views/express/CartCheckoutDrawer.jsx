import React, { useEffect, useState } from 'react';
import { apiFetch, formatAfn, formatUsd, normalizeDigits, pickLocalized } from '../../api.js';
import { EmptyState, Modal } from '../../components/SharedUI.jsx';
import { ec, formatUnitLabel, getNahiaName, toLangDigits } from './expressLocale.js';

function GateIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 14s4.5-3.9 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10.1 8 14 8 14Z" />
      <circle cx="8" cy="6.5" r="1.5" />
    </svg>
  );
}

function BackArrowIcon({ rtl }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={rtl ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d="M12.5 8h-9M7 4.25 3.25 8 7 11.75" />
    </svg>
  );
}

const CHECKOUT_LABELS = {
  ru: {
    backToCart: 'Назад в корзину',
    editAddr: 'Изменить адрес',
    commentLabel: 'Комментарий курьеру',
    commentPlaceholder: 'Код домофона, цвет калитки, этаж...',
    payUsdTab: 'USD',
    qrHint: 'Отсканируйте QR в приложении HesabPay',
    changeSummary: 'Сдача от курьера',
    gateTag: 'У ворот',
    voiceTag: 'Голосовой ориентир',
    orderFailed: 'Не удалось оформить заказ. Попробуйте ещё раз.',
  },
  fa: {
    backToCart: 'بازگشت به سبد',
    editAddr: 'تغییر آدرس',
    commentLabel: 'توضیحات برای پیک',
    commentPlaceholder: 'رنگ دروازه، کوچه یا تماس...',
    payUsdTab: 'دالر USD',
    qrHint: 'کد QR را در برنامه حساب‌پی اسکن کنید',
    changeSummary: 'بقیه پول از پیک',
    gateTag: 'تحویل در دروازه',
    voiceTag: 'نشانی صوتی',
    orderFailed: 'ثبت سفارش ناموفق بود. دوباره تلاش کنید.',
  },
  ps: {
    backToCart: 'بېرته کڅوړې ته',
    editAddr: 'پته بدلول',
    commentLabel: 'ډرایور ته یادښت',
    commentPlaceholder: 'د دروازې رنګ، کوڅه یا اړیکه...',
    payUsdTab: 'ډالر USD',
    qrHint: 'په حساب‌پې اپلیکیشن کې QR کوډ سکن کړئ',
    changeSummary: 'د ډرایور پاتې پیسې',
    gateTag: 'په دروازه کې',
    voiceTag: 'غږیزه نښه',
    orderFailed: 'امر ثبت نه شو. مهرباني وکړئ بیا هڅه وکړئ.',
  },
  en: {
    backToCart: 'Back to cart',
    editAddr: 'Change address',
    commentLabel: 'Courier note',
    commentPlaceholder: 'Gate color, intercom, or instructions...',
    payUsdTab: 'USD',
    qrHint: 'Scan QR in your HesabPay app',
    changeSummary: 'Courier change',
    gateTag: 'Leave at gate',
    voiceTag: 'Voice note',
    orderFailed: 'Could not place order. Please try again.',
  },
};

export function CartCheckoutDrawer({
  open,
  mode, // 'cart' | 'checkout'
  onSwitchMode,
  onClose,
  cartItems = [], // [{ product, qty }]
  onIncCart,
  onDecCart,
  onClearCart,
  address = {},
  onOpenAddress,
  activeStoreId,
  etaMinutes = 15,
  freeThreshold = 350,
  usdRate = 66.2,
  currentUser,
  liteMode,
  onOrderPlaced,
  lang = 'ru',
  dir = 'ltr',
}) {
  const [pickup, setPickup] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash_afn'); // 'cash_afn' | 'hesabpay' | 'cash_usd'
  const [billChoice, setBillChoice] = useState('500'); // 'exact' | '500' | '1000' | '2000'
  const [usdBill, setUsdBill] = useState('10');
  const [hesabConfirmed, setHesabConfirmed] = useState(false);
  const [customerPhone, setCustomerPhone] = useState(address?.customer_phone || '+93 70 842 19 04');
  const [orderComment, setOrderComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (address?.customer_phone) setCustomerPhone(address.customer_phone);
    }
  }, [open, address]);

  const L = CHECKOUT_LABELS[lang] || CHECKOUT_LABELS.ru;
  const afnDir = lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr';

  const totalUnits = cartItems.reduce((sum, entry) => sum + Number(entry.qty || 0), 0);
  const subtotalAfn = cartItems.reduce(
    (sum, entry) => sum + Number(entry.product.price_afn || 0) * entry.qty,
    0
  );
  const deliveryFeeAfn = pickup || subtotalAfn >= freeThreshold || subtotalAfn === 0 ? 0 : 35;
  const totalAfn = subtotalAfn + deliveryFeeAfn;
  const remainingForFree = Math.max(0, freeThreshold - subtotalAfn);
  const freePct = Math.min(100, Math.round((subtotalAfn / Math.max(1, freeThreshold)) * 100));

  const billValueAfn =
    billChoice === 'exact'
      ? totalAfn
      : Math.max(totalAfn, Number(billChoice) || totalAfn);

  const courierChangeAfn =
    paymentMethod === 'cash_afn'
      ? Math.max(0, billValueAfn - totalAfn)
      : paymentMethod === 'cash_usd'
        ? Math.max(0, Math.round(Number(usdBill || 0) * usdRate - totalAfn))
        : 0;

  const totalUsd = Number((totalAfn / usdRate).toFixed(2));

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      const cashTenderedAfn =
        paymentMethod === 'cash_afn'
          ? billValueAfn
          : paymentMethod === 'cash_usd'
            ? Math.round(Number(usdBill || 0) * usdRate)
            : 0;

      const baseLandmark = address.landmark || 'Shahr-e-Naw Mosque Gate';
      const fullLandmark = orderComment.trim()
        ? `${baseLandmark} (${orderComment.trim()})`
        : baseLandmark;

      const payload = {
        store_id: Number(activeStoreId || 1),
        customer_name:
          currentUser?.name ||
          (lang === 'en' ? 'Farid Rahimi' : lang === 'fa' || lang === 'ps' ? 'فرید رحیمی' : 'Фарид Рахими'),
        customer_phone: normalizeDigits(customerPhone || '+93708421904'),
        nahia: address.nahia || 'Shahr-e-Naw',
        gps_lat: Number(address.gps_lat || 34.5338),
        gps_lng: Number(address.gps_lng || 69.1726),
        landmark_text: fullLandmark,
        voice_note_duration_sec: Number(address.voice_note_duration_sec || 0),
        leave_at_gate: Boolean(address.leave_at_gate),
        call_on_arrival: Boolean(address.call_on_arrival),
        delivery_slot: 'now',
        payment_method: paymentMethod,
        cash_tendered_afn: cashTenderedAfn,
        cash_tendered_usd: paymentMethod === 'cash_usd' ? Number(usdBill || 0) : 0,
        pickup: Boolean(pickup),
        items: cartItems.map((entry) => ({
          product_id: entry.product.id,
          qty: entry.qty,
        })),
      };

      const res = await apiFetch('/api/express/orders', {
        method: 'POST',
        body: payload,
      });
      const order = res?.order || res;
      onClearCart();
      onOrderPlaced(order);
    } catch (err) {
      setError(err.message || L.orderFailed);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const billButtons = [
    { id: 'exact', label: ec(lang, 'exactChange') },
    { id: '500', label: ec(lang, 'bill500') },
    { id: '1000', label: ec(lang, 'bill1000') },
    { id: '2000', label: ec(lang, 'bill2000') },
  ];

  const paymentTabs = [
    { id: 'cash_afn', testId: 'express-pay-cash-afn', label: ec(lang, 'payCashAfn') },
    { id: 'hesabpay', testId: 'express-pay-hesabpay', label: ec(lang, 'payHesab') },
    { id: 'cash_usd', testId: 'express-pay-cash-usd', label: L.payUsdTab },
  ];

  const renderItemsList = () => (
    <div
      className="data-panel ax-cart-items-list"
      style={{
        border: '1px solid var(--line, #E4E7EC)',
        borderRadius: 12,
        background: '#FFFFFF',
        overflow: 'hidden',
        gap: 0,
      }}
    >
      {cartItems.map(({ product, qty }, idx) => {
        const title = pickLocalized(product, 'name', lang) || product.name_ru;
        const unitLabel = formatUnitLabel(product.unit, lang);
        const lineTotal = Number(product.price_afn || 0) * qty;
        return (
          <div
            key={product.id}
            className="ax-cart-item-row"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '9px 12px',
              background: '#FFFFFF',
              borderRadius: 0,
              border: 0,
              borderBottom:
                idx < cartItems.length - 1
                  ? '1px solid var(--line-subtle, #EEF0F4)'
                  : 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 160px', minWidth: 0 }}>
              {!liteMode && (
                <img
                  src={product.image_url || '/media/naan.jpg'}
                  alt={title}
                  className="ax-cart-thumb"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    objectFit: 'cover',
                    flexShrink: 0,
                    border: '1px solid var(--line, #E4E7EC)',
                    background: '#F3F4F7',
                  }}
                />
              )}
              <div className="ax-cart-item-info" style={{ flex: 1, minWidth: 0 }}>
                <div
                  className="ax-cart-item-title"
                  style={{
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: 'var(--ink, #111318)',
                    lineHeight: 1.3,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {title}
                </div>
                <div
                  className="ax-cart-item-sub"
                  style={{
                    fontSize: 12,
                    color: 'var(--muted, #666C7A)',
                    marginTop: 1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {unitLabel} · <bdi dir={afnDir}>{formatAfn(product.price_afn, lang)}</bdi>
                </div>
              </div>
            </div>

            <div
              className="ax-cart-item-ctrl"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                flexShrink: 0,
                marginInlineStart: 'auto',
              }}
            >
              <strong
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--ink, #111318)',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                <bdi dir={afnDir}>{formatAfn(lineTotal, lang)}</bdi>
              </strong>
              <div
                className="stepper-pill stepper-pill--active stepper-pill--compact tabular"
                style={{
                  minHeight: 34,
                  height: 34,
                  padding: '0 4px',
                  borderRadius: 8,
                  background: '#F3F4F7',
                  border: '1px solid var(--line, #E4E7EC)',
                  color: 'var(--ink, #111318)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Decrease"
                  onClick={() => onDecCart(product.id)}
                  style={{
                    width: 26,
                    height: 26,
                    minWidth: 26,
                    borderRadius: 6,
                    border: 0,
                    background: '#FFFFFF',
                    color: 'var(--ink, #111318)',
                    fontSize: 15,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  −
                </button>
                <span
                  style={{
                    minWidth: 22,
                    textAlign: 'center',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--ink, #111318)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {toLangDigits(qty, lang)}
                </span>
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Increase"
                  onClick={() => onIncCart(product.id)}
                  style={{
                    width: 26,
                    height: 26,
                    minWidth: 26,
                    borderRadius: 6,
                    border: 0,
                    background: '#FFFFFF',
                    color: 'var(--ink, #111318)',
                    fontSize: 15,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderTotalsBreakdown = (showChangeRow = false) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        borderTop: '1px solid var(--line, #E4E7EC)',
        paddingTop: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontSize: 13,
          color: 'var(--muted, #666C7A)',
          gap: 12,
        }}
      >
        <span>
          {ec(lang, 'goodsLabel')} ({ec(lang, 'itemsCount', { n: toLangDigits(totalUnits, lang) })})
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ink, #111318)', fontWeight: 500 }}>
          <bdi dir={afnDir}>{formatAfn(subtotalAfn, lang)}</bdi>
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontSize: 13,
          color: 'var(--muted, #666C7A)',
          gap: 12,
        }}
      >
        <span>{ec(lang, 'deliveryLabel')}</span>
        <span
          style={{
            fontVariantNumeric: 'tabular-nums',
            color: deliveryFeeAfn === 0 ? '#059669' : 'var(--ink, #111318)',
            fontWeight: 600,
          }}
        >
          {deliveryFeeAfn === 0 ? ec(lang, 'freeLabel') : <bdi dir={afnDir}>{formatAfn(deliveryFeeAfn, lang)}</bdi>}
        </span>
      </div>

      {showChangeRow && paymentMethod !== 'hesabpay' && courierChangeAfn > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            fontSize: 12.5,
            color: '#1E40AF',
            gap: 12,
          }}
        >
          <span>{L.changeSummary}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
            <bdi dir={afnDir}>{formatAfn(courierChangeAfn, lang)}</bdi>
          </span>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontVariantNumeric: 'tabular-nums',
          paddingTop: 5,
          marginTop: 1,
          borderTop: '1px solid var(--line-subtle, #EEF0F4)',
          gap: 12,
        }}
      >
        <strong style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink, #111318)' }}>
          {ec(lang, 'totalLabel')}
        </strong>
        <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
          {showChangeRow && paymentMethod === 'cash_usd' && (
            <span
              dir="ltr"
              style={{
                fontSize: 12.5,
                color: 'var(--muted, #666C7A)',
                fontWeight: 500,
                unicodeBidi: 'isolate',
              }}
            >
              ≈ ${toLangDigits(totalUsd, lang)}
            </span>
          )}
          <strong style={{ fontSize: 19, fontWeight: 700, color: 'var(--ink, #111318)' }}>
            <bdi dir={afnDir}>{formatAfn(totalAfn, lang)}</bdi>
          </strong>
        </div>
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'cart' ? `${ec(lang, 'cartTitle')} · ${getNahiaName(address.nahia, lang)}` : ec(lang, 'checkoutTitle')}
      subtitle={
        mode === 'cart'
          ? `${toLangDigits(etaMinutes, lang)} ${lang === 'en' ? 'min' : lang === 'fa' ? 'دقیقه' : lang === 'ps' ? 'دقیقې' : 'мин'}`
          : undefined
      }
      dir={dir}
    >
      {cartItems.length === 0 ? (
        <EmptyState
          title={ec(lang, 'cartTitle')}
          subtitle={ec(lang, 'noOrdersYet')}
          action={
            <button
              type="button"
              className="button primary small"
              onClick={onClose}
              style={{
                minHeight: 38,
                borderRadius: 8,
                background: 'var(--brand, #18181B)',
                borderColor: 'var(--brand, #18181B)',
                color: '#FFFFFF',
              }}
            >
              {ec(lang, 'backCatalog')}
            </button>
          }
        />
      ) : mode === 'cart' ? (
        <div
          className="ax-cart-view"
          data-testid="express-cart-view"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {renderItemsList()}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: remainingForFree === 0 ? 600 : 500,
                color:
                  remainingForFree === 0
                    ? '#059669'
                    : 'var(--muted, #666C7A)',
              }}
            >
              {remainingForFree > 0
                ? ec(lang, 'freeDeliveryLeft', { left: formatAfn(remainingForFree, lang) })
                : ec(lang, 'freeDeliveryDone')}
            </div>
            <div
              style={{
                height: 5,
                borderRadius: 999,
                background: '#EEF0F5',
                overflow: 'hidden',
              }}
              aria-hidden="true"
            >
              <span
                style={{
                  display: 'block',
                  height: '100%',
                  width: `${freePct}%`,
                  borderRadius: 999,
                  background: remainingForFree === 0 ? '#059669' : 'var(--cobalt, #2563EB)',
                  transition: 'width 0.24s ease',
                }}
              />
            </div>
          </div>

          {renderTotalsBreakdown(false)}

          <button
            type="button"
            className="button primary wide ax-primary-cta"
            onClick={() => onSwitchMode('checkout')}
            data-testid="express-to-checkout-btn"
            style={{
              minHeight: 44,
              height: 44,
              borderRadius: 10,
              background: 'var(--brand-accent, #FF335F)',
              borderColor: 'var(--brand-accent, #FF335F)',
              color: '#FFFFFF',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {ec(lang, 'toCheckout')} · <bdi dir={afnDir}>{formatAfn(totalAfn, lang)}</bdi>
          </button>
        </div>
      ) : (
        /* CHECKOUT VIEW — Uncluttered Compact Human Flow */
        <div
          className="ax-checkout-view"
          data-testid="express-checkout-view"
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          {/* Clear Cart-to-Checkout Back Arrow */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: -4 }}>
            <button
              type="button"
              className="text-button"
              onClick={() => onSwitchMode('cart')}
              data-testid="express-checkout-back-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '2px 0',
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--ink-secondary, #3B3F4A)',
                cursor: 'pointer',
              }}
            >
              <BackArrowIcon rtl={dir === 'rtl'} />
              <span>{L.backToCart}</span>
            </button>
            <span
              style={{
                fontSize: 12,
                color: 'var(--muted, #666C7A)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {ec(lang, 'itemsCount', { n: toLangDigits(totalUnits, lang) })}
            </span>
          </div>

          {/* Compact Items Summary */}
          {renderItemsList()}

          {/* Delivery / Pickup Toggle */}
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
              aria-selected={!pickup}
              aria-pressed={!pickup}
              className={!pickup ? 'is-active' : ''}
              onClick={() => setPickup(false)}
              data-testid="express-delivery-courier"
              style={{
                width: '100%',
                minHeight: 34,
                padding: '5px 10px',
                borderRadius: 8,
                border: '1px solid transparent',
                background: !pickup ? '#FFFFFF' : 'transparent',
                color: !pickup ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
                boxShadow: !pickup ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                fontWeight: !pickup ? 600 : 500,
                fontSize: 13,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {ec(lang, 'courierDelivery', { eta: toLangDigits(etaMinutes, lang) })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={pickup}
              aria-pressed={pickup}
              className={pickup ? 'is-active' : ''}
              onClick={() => setPickup(true)}
              data-testid="express-delivery-pickup"
              style={{
                width: '100%',
                minHeight: 34,
                padding: '5px 10px',
                borderRadius: 8,
                border: '1px solid transparent',
                background: pickup ? '#FFFFFF' : 'transparent',
                color: pickup ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
                boxShadow: pickup ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                fontWeight: pickup ? 600 : 500,
                fontSize: 13,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {ec(lang, 'pickupSelf')}
            </button>
          </div>

          {/* Clean Address Preview + 1-Click "Изменить адрес" */}
          {!pickup && (
            <div
              className="ax-addr-recap"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 10,
                background: '#F7F8FA',
                border: '1px solid var(--line, #E4E7EC)',
                borderRadius: 10,
                padding: '9px 12px',
                cursor: 'default',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9, minWidth: 0, flex: 1 }}>
                <span style={{ color: 'var(--brand-accent, #FF335F)', display: 'inline-flex', flexShrink: 0, marginTop: 1 }}>
                  <GateIcon />
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <strong style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink, #111318)', lineHeight: 1.3 }}>
                      {getNahiaName(address.nahia, lang)}
                    </strong>
                    {address.leave_at_gate && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          color: 'var(--ink-secondary, #3B3F4A)',
                          background: '#FFFFFF',
                          border: '1px solid var(--line, #E4E7EC)',
                          borderRadius: 5,
                          padding: '1px 6px',
                        }}
                      >
                        {L.gateTag}
                      </span>
                    )}
                    {Number(address.voice_note_duration_sec || 0) > 0 && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          color: '#1E40AF',
                          background: '#EFF6FF',
                          border: '1px solid #DBEAFE',
                          borderRadius: 5,
                          padding: '1px 6px',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {L.voiceTag} · {toLangDigits(address.voice_note_duration_sec, lang)}s
                      </span>
                    )}
                  </div>
                  {address.landmark && (
                    <span
                      style={{
                        fontSize: 12.5,
                        color: 'var(--muted, #666C7A)',
                        lineHeight: 1.3,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {address.landmark}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={onOpenAddress}
                data-testid="express-checkout-edit-addr"
                style={{
                  color: 'var(--cobalt, #2563EB)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  paddingTop: 1,
                }}
              >
                {L.editAddr}
              </button>
            </div>
          )}

          {/* Responsive 2-Column Desktop / 1-Column Mobile Phone + Comment */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 10,
            }}
          >
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="ax-cust-phone">{ec(lang, 'phoneLabel')}</label>
              <input
                id="ax-cust-phone"
                type="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                style={{ fontVariantNumeric: 'tabular-nums', minHeight: 38, height: 38 }}
              />
            </div>

            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="ax-cust-comment">{L.commentLabel}</label>
              <input
                id="ax-cust-comment"
                type="text"
                value={orderComment}
                onChange={(e) => setOrderComment(e.target.value)}
                placeholder={L.commentPlaceholder}
                style={{ minHeight: 38, height: 38 }}
              />
            </div>
          </div>

          {/* 3 Unambiguous Payment Tabs: Наличные | QR HesabPay | USD */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--muted, #666C7A)' }}>
              {ec(lang, 'paymentMethodLabel')}
            </span>

            <div
              className="workspace-tabs"
              role="tablist"
              style={{
                margin: 0,
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 4,
                padding: 3,
                background: '#F1F3F7',
                border: '1px solid var(--line, #E4E7EC)',
                borderRadius: 10,
              }}
            >
              {paymentTabs.map((tab) => {
                const selected = paymentMethod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-pressed={selected}
                    className={selected ? 'is-active' : ''}
                    onClick={() => setPaymentMethod(tab.id)}
                    data-testid={tab.testId}
                    style={{
                      width: '100%',
                      minHeight: 34,
                      padding: '5px 8px',
                      borderRadius: 8,
                      border: '1px solid transparent',
                      background: selected ? '#FFFFFF' : 'transparent',
                      color: selected ? 'var(--ink, #111318)' : 'var(--muted, #666C7A)',
                      boxShadow: selected ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                      fontWeight: selected ? 600 : 500,
                      fontSize: 12.5,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'cash_afn' && (
              <div className="ax-bill-picker" style={{ borderTop: 0, paddingTop: 0, gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted, #666C7A)' }}>
                  {ec(lang, 'changeBillTitle')}
                </span>
                <div className="ax-bill-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {billButtons.map((b) => {
                    const isBill = billChoice === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`button secondary small ax-bill-btn ${isBill ? 'is-active' : ''}`}
                        onClick={() => setBillChoice(b.id)}
                        data-testid={`express-bill-${b.id}`}
                        style={{
                          minHeight: 32,
                          padding: '4px 10px',
                          borderRadius: 8,
                          border: `1px solid ${isBill ? 'var(--brand, #18181B)' : 'var(--line, #E4E7EC)'}`,
                          background: isBill ? 'var(--brand, #18181B)' : '#FFFFFF',
                          color: isBill ? '#FFFFFF' : 'var(--ink-secondary, #3B3F4A)',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: isBill ? 600 : 500,
                          fontSize: 12.5,
                        }}
                      >
                        <bdi dir={afnDir}>{b.label}</bdi>
                      </button>
                    );
                  })}
                </div>
                <div
                  className="ax-change-preview"
                  data-testid="express-change-preview"
                  style={{
                    background: '#EFF6FF',
                    border: '1px solid #DBEAFE',
                    color: '#1E40AF',
                    borderRadius: 8,
                    padding: '7px 11px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {ec(lang, 'courierBringsChange', { change: formatAfn(courierChangeAfn, lang) })}
                </div>
              </div>
            )}

            {paymentMethod === 'hesabpay' && (
              <div
                className="ax-qr-box"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--line, #E4E7EC)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <svg
                  width="58"
                  height="58"
                  viewBox="0 0 88 88"
                  dir="ltr"
                  style={{ direction: 'ltr', flexShrink: 0 }}
                  aria-label="HesabPay Merchant QR"
                >
                  <rect width="88" height="88" rx="10" fill="#FFFFFF" stroke="#E4E7EC" />
                  <rect x="8" y="8" width="22" height="22" rx="3" fill="#111318" />
                  <rect x="13" y="13" width="12" height="12" rx="1" fill="#FFFFFF" />
                  <rect x="16" y="16" width="6" height="6" fill="#111318" />
                  <rect x="58" y="8" width="22" height="22" rx="3" fill="#111318" />
                  <rect x="63" y="13" width="12" height="12" rx="1" fill="#FFFFFF" />
                  <rect x="66" y="16" width="6" height="6" fill="#111318" />
                  <rect x="8" y="58" width="22" height="22" rx="3" fill="#111318" />
                  <rect x="13" y="63" width="12" height="12" rx="1" fill="#FFFFFF" />
                  <rect x="16" y="66" width="6" height="6" fill="#111318" />
                  <rect x="36" y="14" width="6" height="6" fill="#18181B" />
                  <rect x="46" y="14" width="6" height="6" fill="#18181B" />
                  <rect x="36" y="36" width="16" height="16" rx="4" fill="#2563EB" />
                  <rect x="58" y="38" width="8" height="8" fill="#18181B" />
                  <rect x="36" y="60" width="10" height="10" fill="#18181B" />
                  <rect x="54" y="56" width="12" height="12" fill="#18181B" />
                  <rect x="70" y="68" width="10" height="10" fill="#18181B" />
                </svg>
                <div
                  className="ax-qr-info"
                  style={{
                    flex: '1 1 180px',
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary, #3B3F4A)', fontWeight: 500 }}>
                    {L.qrHint}
                  </span>
                  <code
                    dir="ltr"
                    style={{
                      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                      fontSize: 11.5,
                      color: 'var(--muted, #666C7A)',
                      unicodeBidi: 'isolate',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    HESABPAY:TEZMARKET-KBL:{totalAfn}:AFN
                  </code>
                  <button
                    type="button"
                    className="button primary small"
                    onClick={() => setHesabConfirmed(true)}
                    data-testid="express-hesab-confirm-btn"
                    style={{
                      minHeight: 32,
                      borderRadius: 8,
                      background: hesabConfirmed ? '#059669' : 'var(--brand, #18181B)',
                      borderColor: hesabConfirmed ? '#059669' : 'var(--brand, #18181B)',
                      color: '#FFFFFF',
                      fontWeight: 600,
                      alignSelf: 'flex-start',
                      marginTop: 2,
                    }}
                  >
                    {hesabConfirmed ? ec(lang, 'hesabConfirmed') : ec(lang, 'hesabConfirmBtn')}
                  </button>
                </div>
              </div>
            )}

            {paymentMethod === 'cash_usd' && (
              <div className="ax-bill-picker" style={{ borderTop: 0, paddingTop: 0, gap: 6 }}>
                <div style={{ fontSize: 12, color: 'var(--muted, #666C7A)', fontVariantNumeric: 'tabular-nums' }}>
                  {ec(lang, 'usdEquiv', {
                    usd: toLangDigits(totalUsd, lang),
                    rate: toLangDigits(usdRate, lang),
                  })}
                </div>
                <div className="ax-bill-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {['10', '20', '50'].map((u) => {
                    const isUsd = usdBill === u;
                    return (
                      <button
                        key={u}
                        type="button"
                        className={`button secondary small ax-bill-btn ${isUsd ? 'is-active' : ''}`}
                        onClick={() => setUsdBill(u)}
                        dir="ltr"
                        style={{
                          minHeight: 32,
                          padding: '4px 10px',
                          borderRadius: 8,
                          border: `1px solid ${isUsd ? 'var(--brand, #18181B)' : 'var(--line, #E4E7EC)'}`,
                          background: isUsd ? 'var(--brand, #18181B)' : '#FFFFFF',
                          color: isUsd ? '#FFFFFF' : 'var(--ink-secondary, #3B3F4A)',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: isUsd ? 600 : 500,
                          fontSize: 12.5,
                          unicodeBidi: 'isolate',
                        }}
                      >
                        ${toLangDigits(u, lang)}
                      </button>
                    );
                  })}
                </div>
                <div
                  style={{
                    background: '#EFF6FF',
                    border: '1px solid #DBEAFE',
                    color: '#1E40AF',
                    borderRadius: 8,
                    padding: '7px 11px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {ec(lang, 'courierBringsChange', { change: formatAfn(courierChangeAfn, lang) })} ·{' '}
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    ({formatUsd(Number(usdBill))})
                  </span>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="notice error" style={{ margin: 0 }}>
              {error}
            </div>
          )}

          {/* Explicit Breakdown (Goods + Delivery + Total) + Primary Electric Coral CTA */}
          {renderTotalsBreakdown(true)}

          <button
            type="button"
            className="button primary wide ax-primary-cta"
            disabled={submitting}
            onClick={handlePlaceOrder}
            data-testid="express-place-order-btn"
            style={{
              minHeight: 42,
              height: 42,
              borderRadius: 10,
              background: 'var(--brand-accent, #FF335F)',
              borderColor: 'var(--brand-accent, #FF335F)',
              color: '#FFFFFF',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {submitting ? (
              ec(lang, 'submittingOrder')
            ) : (
              <>
                {ec(lang, 'placeOrderBtn')} · <bdi dir={afnDir}>{formatAfn(totalAfn, lang)}</bdi>
              </>
            )}
          </button>
        </div>
      )}
    </Modal>
  );
}
