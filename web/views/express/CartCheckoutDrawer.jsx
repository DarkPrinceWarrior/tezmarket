import React, { useEffect, useState } from 'react';
import { apiFetch, formatAfn, formatUsd, normalizeDigits, pickLocalized } from '../../api.js';
import { EmptyState, Modal, Segmented } from '../../components/SharedUI.jsx';
import { ec, formatUnitLabel, getNahiaName, toLangDigits } from './expressLocale.js';
import { useSheetViewport } from './useSheetViewport.js';

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 14s4.5-3.9 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10.1 8 14 8 14Z" />
      <circle cx="8" cy="6.5" r="1.5" />
    </svg>
  );
}

const CHECKOUT_LABELS = {
  ru: {
    editItems: 'Изменить товары',
    editAddr: 'Изменить',
    pickup: 'Самовывоз',
    deliverySection: 'Получение',
    contactSection: 'Контакты',
    commentLabel: 'Комментарий курьеру',
    commentPlaceholder: 'Код домофона, цвет калитки, этаж...',
    payUsdTab: 'USD',
    qrHint: 'Отсканируйте QR в приложении HesabPay',
    gateTag: 'У ворот',
    voiceTag: 'Голосовой ориентир',
    orderFailed: 'Не удалось оформить заказ. Попробуйте ещё раз.',
    decrease: 'Меньше',
    increase: 'Больше',
    pickupHint: 'Заберите заказ в магазине — доставка 0 ؋',
  },
  fa: {
    editItems: 'ویرایش کالاها',
    editAddr: 'تغییر',
    pickup: 'تحویل حضوری',
    deliverySection: 'تحویل',
    contactSection: 'تماس',
    commentLabel: 'توضیحات برای پیک',
    commentPlaceholder: 'رنگ دروازه، کوچه یا تماس...',
    payUsdTab: 'دالر USD',
    qrHint: 'کد QR را در برنامه حساب‌پی اسکن کنید',
    gateTag: 'تحویل در دروازه',
    voiceTag: 'نشانی صوتی',
    orderFailed: 'ثبت سفارش ناموفق بود. دوباره تلاش کنید.',
    decrease: 'کمتر',
    increase: 'بیشتر',
    pickupHint: 'سفارش را از فروشگاه بگیرید — هزینه پیک ۰ ؋',
  },
  ps: {
    editItems: 'توکي سمول',
    editAddr: 'بدلول',
    pickup: 'پخپله اخیستل',
    deliverySection: 'رسول',
    contactSection: 'اړیکه',
    commentLabel: 'ډرایور ته یادښت',
    commentPlaceholder: 'د دروازې رنګ، کوڅه یا اړیکه...',
    payUsdTab: 'ډالر USD',
    qrHint: 'په حساب‌پې اپلیکیشن کې QR کوډ سکن کړئ',
    gateTag: 'په دروازه کې',
    voiceTag: 'غږیزه نښه',
    orderFailed: 'امر ثبت نه شو. مهرباني وکړئ بیا هڅه وکړئ.',
    decrease: 'لږ',
    increase: 'ډیر',
    pickupHint: 'امر له پلورنځي واخلئ — د رسولو لګښت ۰ ؋',
  },
  en: {
    editItems: 'Edit items',
    editAddr: 'Change',
    pickup: 'Pickup',
    deliverySection: 'Delivery',
    contactSection: 'Contact',
    commentLabel: 'Courier note',
    commentPlaceholder: 'Gate color, intercom, or instructions...',
    payUsdTab: 'USD',
    qrHint: 'Scan QR in your HesabPay app',
    gateTag: 'Leave at gate',
    voiceTag: 'Voice note',
    orderFailed: 'Could not place order. Please try again.',
    decrease: 'Decrease',
    increase: 'Increase',
    pickupHint: 'Collect your order in store — delivery 0 ؋',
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

  useSheetViewport(open);

  useEffect(() => {
    if (open) {
      setError('');
      if (address?.customer_phone) setCustomerPhone(address.customer_phone);
    }
  }, [open, address]);

  const L = CHECKOUT_LABELS[lang] || CHECKOUT_LABELS.ru;
  const afnDir = lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr';
  const money = (value) => <bdi dir={afnDir}>{formatAfn(value, lang)}</bdi>;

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

  const minutesWord = lang === 'en' ? 'min' : lang === 'fa' ? 'دقیقه' : lang === 'ps' ? 'دقیقې' : 'мин';
  const isCheckout = mode === 'checkout' && cartItems.length > 0;

  const billOptions = [
    { value: 'exact', label: ec(lang, 'exactChange'), testId: 'express-bill-exact' },
    { value: '500', label: ec(lang, 'bill500'), testId: 'express-bill-500' },
    { value: '1000', label: ec(lang, 'bill1000'), testId: 'express-bill-1000' },
    { value: '2000', label: ec(lang, 'bill2000'), testId: 'express-bill-2000' },
  ].map((o) => ({ ...o, label: <bdi dir={afnDir}>{o.label}</bdi> }));

  const usdOptions = ['10', '20', '50'].map((u) => ({
    value: u,
    label: (
      <bdi dir="ltr">
        ${toLangDigits(u, lang)}
      </bdi>
    ),
    testId: `express-usd-${u}`,
  }));

  const paymentOptions = [
    { value: 'cash_afn', testId: 'express-pay-cash-afn', label: ec(lang, 'payCashAfn') },
    { value: 'hesabpay', testId: 'express-pay-hesabpay', label: ec(lang, 'payHesab') },
    { value: 'cash_usd', testId: 'express-pay-cash-usd', label: L.payUsdTab },
  ];

  const deliveryOptions = [
    { value: 'courier', testId: 'express-delivery-courier', label: ec(lang, 'courierDelivery', { eta: toLangDigits(etaMinutes, lang) }) },
    { value: 'pickup', testId: 'express-delivery-pickup', label: L.pickup },
  ];

  const renderItems = () => (
    <ul className="ax-co-items">
      {cartItems.map(({ product, qty }) => {
        const title = pickLocalized(product, 'name', lang) || product.name_ru;
        const unitLabel = formatUnitLabel(product.unit, lang);
        const lineTotal = Number(product.price_afn || 0) * qty;
        return (
          <li key={product.id} className={`ax-co-item${liteMode ? ' ax-co-item--bare' : ''}`}>
            {!liteMode && (
              <img
                src={product.image_url || '/media/naan.jpg'}
                alt=""
                className="ax-co-thumb"
                loading="lazy"
              />
            )}
            <div className="ax-co-item-main">
              <div className="ax-co-item-title">{title}</div>
              <div className="ax-co-item-sub">
                {qty > 1 ? (
                  <>
                    {unitLabel} · {money(product.price_afn)}
                  </>
                ) : (
                  unitLabel
                )}
              </div>
            </div>
            <div className="ax-co-item-foot">
              <strong className="ax-co-item-total">{money(lineTotal)}</strong>
              <div className="ax-co-stepper" role="group" aria-label={title}>
                <button
                  type="button"
                  className="ax-co-step-btn"
                  aria-label={L.decrease}
                  onClick={() => onDecCart(product.id)}
                >
                  −
                </button>
                <span className="ax-co-step-qty">{toLangDigits(qty, lang)}</span>
                <button
                  type="button"
                  className="ax-co-step-btn"
                  aria-label={L.increase}
                  onClick={() => onIncCart(product.id)}
                >
                  +
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );

  const renderSummary = () => (
    <div className="ax-co-sum">
      <div className="ax-co-row">
        <span>
          {ec(lang, 'goodsLabel')} ({ec(lang, 'itemsCount', { n: toLangDigits(totalUnits, lang) })})
        </span>
        <span className="ax-co-row-val">{money(subtotalAfn)}</span>
      </div>
      <div className="ax-co-row">
        <span>{ec(lang, 'deliveryLabel')}</span>
        <span className={`ax-co-row-val${deliveryFeeAfn === 0 ? ' is-free' : ''}`}>
          {deliveryFeeAfn === 0 ? ec(lang, 'freeLabel') : money(deliveryFeeAfn)}
        </span>
      </div>
    </div>
  );

  const footer = cartItems.length === 0 ? null : (
    <div className="ax-co-foot-wrap">
      {isCheckout && error && (
        <div className="ax-co-err" role="alert">
          {error}
        </div>
      )}
      <div className="ax-co-foot">
      <div className="ax-co-foot-total">
        <span className="ax-co-foot-label">{ec(lang, 'totalLabel')}</span>
        <strong className="ax-co-foot-amount">{money(totalAfn)}</strong>
      </div>
      {isCheckout ? (
        <button
          type="button"
          className="button primary ax-co-cta"
          disabled={submitting}
          onClick={handlePlaceOrder}
          data-testid="express-place-order-btn"
        >
          {submitting ? ec(lang, 'submittingOrder') : ec(lang, 'placeOrderBtn')}
        </button>
      ) : (
        <button
          type="button"
          className="button primary ax-co-cta"
          onClick={() => onSwitchMode('checkout')}
          data-testid="express-to-checkout-btn"
        >
          {ec(lang, 'toCheckout')}
        </button>
      )}
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="ax-sheet"
      title={isCheckout ? ec(lang, 'checkoutTitle') : ec(lang, 'cartTitle')}
      subtitle={
        isCheckout ? (
          <button
            type="button"
            className="ax-co-link ax-co-link--head"
            onClick={() => onSwitchMode('cart')}
            data-testid="express-checkout-back-btn"
          >
            {L.editItems}
          </button>
        ) : (
          `${getNahiaName(address.nahia, lang)} · ${toLangDigits(etaMinutes, lang)} ${minutesWord}`
        )
      }
      footer={footer}
      dir={dir}
    >
      {cartItems.length === 0 ? (
        <EmptyState
          title={ec(lang, 'cartTitle')}
          subtitle={ec(lang, 'noOrdersYet')}
          action={
            <button type="button" className="button primary ax-co-cta" onClick={onClose}>
              {ec(lang, 'backCatalog')}
            </button>
          }
        />
      ) : !isCheckout ? (
        <div className="ax-co" data-testid="express-cart-view">
          {renderItems()}

          {remainingForFree > 0 && (
            <div className="ax-co-free">
              <div className="ax-co-free-text">
                {ec(lang, 'freeDeliveryLeft', { left: formatAfn(remainingForFree, lang) })}
              </div>
              <div className="ax-co-free-bar" aria-hidden="true">
                <span style={{ width: `${freePct}%` }} />
              </div>
            </div>
          )}

          {renderSummary()}
        </div>
      ) : (
        <div className="ax-co" data-testid="express-checkout-view">
          <section className="ax-co-sec ax-co-sec--lead">
            <h3 className="ax-co-sec-title">{L.deliverySection}</h3>
            <Segmented
              ariaLabel={L.deliverySection}
              value={pickup ? 'pickup' : 'courier'}
              onChange={(v) => setPickup(v === 'pickup')}
              options={deliveryOptions}
            />
            {pickup ? (
              <p className="ax-co-note">{L.pickupHint}</p>
            ) : (
              <div className="ax-co-addr">
                <span className="ax-co-addr-icon">
                  <PinIcon />
                </span>
                <div className="ax-co-addr-main">
                  <div className="ax-co-addr-name">
                    <strong>{getNahiaName(address.nahia, lang)}</strong>
                    {address.leave_at_gate && <span className="ax-co-tag">{L.gateTag}</span>}
                    {Number(address.voice_note_duration_sec || 0) > 0 && (
                      <span className="ax-co-tag">
                        {L.voiceTag} · {toLangDigits(address.voice_note_duration_sec, lang)}s
                      </span>
                    )}
                  </div>
                  {address.landmark && <div className="ax-co-addr-lm">{address.landmark}</div>}
                </div>
                <button
                  type="button"
                  className="ax-co-link"
                  onClick={onOpenAddress}
                  data-testid="express-checkout-edit-addr"
                >
                  {L.editAddr}
                </button>
              </div>
            )}
          </section>

          <section className="ax-co-sec">
            <h3 className="ax-co-sec-title">{L.contactSection}</h3>
            <div className="ax-co-field">
              <label htmlFor="ax-cust-phone">{ec(lang, 'phoneLabel')}</label>
              <input
                id="ax-cust-phone"
                className="ax-co-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
            {!pickup && (
              <div className="ax-co-field">
                <label htmlFor="ax-cust-comment">{L.commentLabel}</label>
                <input
                  id="ax-cust-comment"
                  className="ax-co-input"
                  type="text"
                  enterKeyHint="done"
                  value={orderComment}
                  onChange={(e) => setOrderComment(e.target.value)}
                  placeholder={L.commentPlaceholder}
                />
              </div>
            )}
          </section>

          <section className="ax-co-sec">
            <h3 className="ax-co-sec-title">{ec(lang, 'paymentMethodLabel')}</h3>
            <Segmented
              ariaLabel={ec(lang, 'paymentMethodLabel')}
              value={paymentMethod}
              onChange={setPaymentMethod}
              options={paymentOptions}
            />

            {paymentMethod === 'cash_afn' && (
              <div className="ax-co-pay">
                <div className="ax-co-pay-label">{ec(lang, 'changeBillTitle')}</div>
                <Segmented
                  ariaLabel={ec(lang, 'changeBillTitle')}
                  value={billChoice}
                  onChange={setBillChoice}
                  options={billOptions}
                />
                <div className="ax-co-pay-result" data-testid="express-change-preview">
                  {ec(lang, 'courierBringsChange', { change: formatAfn(courierChangeAfn, lang) })}
                </div>
              </div>
            )}

            {paymentMethod === 'hesabpay' && (
              <div className="ax-co-qr">
                <svg
                  className="ax-co-qr-img"
                  viewBox="0 0 88 88"
                  dir="ltr"
                  style={{ direction: 'ltr' }}
                  role="img"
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
                <div className="ax-co-qr-info">
                  <span className="ax-co-qr-hint">{L.qrHint}</span>
                  <code className="ax-co-qr-code" dir="ltr">
                    HESABPAY:TEZMARKET-KBL:{totalAfn}:AFN
                  </code>
                  <button
                    type="button"
                    className={`button secondary ax-co-qr-btn${hesabConfirmed ? ' is-done' : ''}`}
                    onClick={() => setHesabConfirmed(true)}
                    data-testid="express-hesab-confirm-btn"
                  >
                    {hesabConfirmed ? ec(lang, 'hesabConfirmed') : ec(lang, 'hesabConfirmBtn')}
                  </button>
                </div>
              </div>
            )}

            {paymentMethod === 'cash_usd' && (
              <div className="ax-co-pay">
                <div className="ax-co-pay-label">
                  {ec(lang, 'usdEquiv', {
                    usd: toLangDigits(totalUsd, lang),
                    rate: toLangDigits(usdRate, lang),
                  })}
                </div>
                <Segmented
                  ariaLabel="USD"
                  value={usdBill}
                  onChange={setUsdBill}
                  options={usdOptions}
                />
                <div className="ax-co-pay-result">
                  {ec(lang, 'courierBringsChange', { change: formatAfn(courierChangeAfn, lang) })} ·{' '}
                  <bdi dir="ltr">({formatUsd(Number(usdBill))})</bdi>
                </div>
              </div>
            )}
          </section>

          <section className="ax-co-sec">{renderSummary()}</section>
        </div>
      )}
    </Modal>
  );
}
