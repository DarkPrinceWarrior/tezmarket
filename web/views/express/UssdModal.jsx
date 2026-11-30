import React, { useEffect, useState } from 'react';
import { apiFetch, normalizeDigits } from '../../api.js';
import { Modal } from '../../components/SharedUI.jsx';
import { ec, toLangDigits } from './expressLocale.js';
import { useSheetViewport } from './useSheetViewport.js';

function SignalIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M2.5 13V10.5M6 13V8M9.5 13V5.5M13 13V3" />
    </svg>
  );
}

const DEFAULT_SCREENS = {
  ru:
    'TEZMARKET *580#\n1. Быстрый заказ: Наан + Чай (120 AFN)\n2. Повторить прошлый заказ (405 AFN)\n3. Проверить статус заказа\n4. Подтвердить код HesabPay OTP',
  fa:
    'TEZMARKET *580#\n1. سفارش فوری: نان + چای هل‌دار (120 AFN)\n2. تکرار آخرین سفارش (405 AFN)\n3. بررسی وضعیت سفارش فعال\n4. تایید کد HesabPay OTP',
  ps:
    'TEZMARKET *580#\n1. چټک امر: نان + شین چای (120 AFN)\n2. وروستی امر تکرار کړئ (405 AFN)\n3. د فعال امر حالت وګورئ\n4. د HesabPay OTP تایید کړئ',
  en:
    'TEZMARKET *580#\n1. Fast Naan + Cardamom Tea (120 AFN)\n2. Repeat Last Order (405 AFN)\n3. Check Active Order Status\n4. Confirm HesabPay OTP',
};

const USSD_TITLE_SUFFIX = {
  ru: { prefix: 'USSD', suffix: '· Офлайн-заказ', resetPrefix: 'Сбросить', errorConn: 'Ошибка соединения USSD' },
  fa: { prefix: 'USSD', suffix: '· سفارش آفلاین', resetPrefix: 'شماره‌گیری مجدد', errorConn: 'خطای اتصال USSD' },
  ps: { prefix: 'USSD', suffix: '· آفلاین امر', resetPrefix: 'بیا ډایل کړئ', errorConn: 'د USSD اړیکې تېروتنه' },
  en: { prefix: 'USSD', suffix: '· Offline Order', resetPrefix: 'Redial', errorConn: 'USSD connection error' },
};

export function UssdModal({
  open,
  onClose,
  address = {},
  onOrderCreated,
  lang = 'ru',
  dir = 'ltr',
}) {
  const [sessionId, setSessionId] = useState(() => `ussd-${Date.now()}`);
  const [phone, setPhone] = useState(address?.customer_phone || '+93 70 842 19 04');
  const [inputVal, setInputVal] = useState('');
  const [hasDialed, setHasDialed] = useState(false);
  const [screenText, setScreenText] = useState(() => DEFAULT_SCREENS[lang] || DEFAULT_SCREENS.ru);
  const [createdOrderId, setCreatedOrderId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!hasDialed) {
      setScreenText(DEFAULT_SCREENS[lang] || DEFAULT_SCREENS.ru);
    }
  }, [lang, hasDialed]);

  useEffect(() => {
    if (open) {
      setError('');
      if (address?.customer_phone) setPhone(address.customer_phone);
    }
  }, [open, address?.customer_phone]);

  useSheetViewport(open);

  const L = USSD_TITLE_SUFFIX[lang] || USSD_TITLE_SUFFIX.ru;

  const sendUssd = async (code) => {
    const clean = normalizeDigits(code).trim();
    if (!clean) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch('/api/express/ussd', {
        method: 'POST',
        body: {
          session_id: sessionId,
          phone: normalizeDigits(phone),
          input: clean,
          nahia: address?.nahia || 'Shahr-e-Naw',
        },
      });
      setHasDialed(true);
      setScreenText(res.menu_text || res.screen || res.message || JSON.stringify(res));
      setInputVal('');
      const ordId = res.order?.id || res.order_id;
      if (ordId) {
        setCreatedOrderId(ordId);
      }
    } catch (err) {
      setError(err.message || L.errorConn);
    } finally {
      setBusy(false);
    }
  };

  const resetDial = () => {
    setSessionId(`ussd-${Date.now()}`);
    setCreatedOrderId(null);
    setError('');
    setInputVal('');
    setHasDialed(false);
    setScreenText(DEFAULT_SCREENS[lang] || DEFAULT_SCREENS.ru);
  };

  const screenHasRtl = /[\u0600-\u06FF]/.test(screenText);

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="ax-sheet"
      title={
        <span className="ax-us-title">
          <span>{L.prefix}</span>
          <bdi dir="ltr" className="ax-us-code">
            *580#
          </bdi>
          <span>{L.suffix}</span>
        </span>
      }
      dir={dir}
      footer={
        <form
          className="ax-us-send"
          onSubmit={(e) => {
            e.preventDefault();
            sendUssd(inputVal);
          }}
        >
          <input
            type="text"
            dir="ltr"
            className="ax-co-input ax-us-input"
            inputMode="numeric"
            enterKeyHint="send"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="1 / 2 / 3 / 4 / 0"
            aria-label="USSD"
            data-testid="express-ussd-input"
          />
          <button
            type="submit"
            className="button primary ax-co-cta ax-us-send-btn"
            disabled={busy || !inputVal.trim()}
            data-testid="express-ussd-send"
          >
            {ec(lang, 'ussdSend')}
          </button>
        </form>
      }
    >
      <div className="ax-us" data-testid="express-ussd-modal">
        <div className="ax-us-frame">
          <div className="ax-us-top" dir="ltr">
            <span className="ax-us-top-l">
              <SignalIcon />
              <span>GSM · 2G EDGE</span>
            </span>
            <span className="ax-us-top-r">*580#</span>
          </div>
          <pre
            className="ax-us-screen"
            data-testid="express-ussd-screen"
            dir={screenHasRtl ? 'rtl' : 'ltr'}
          >
            {screenText}
          </pre>
        </div>

        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}

        {createdOrderId && (
          <button
            type="button"
            className="button primary ax-co-cta ax-us-open"
            onClick={() => {
              onOrderCreated(createdOrderId);
              onClose();
            }}
            data-testid="express-ussd-open-order"
          >
            {ec(lang, 'ussdOpenOrder', { id: toLangDigits(createdOrderId, lang) })}
          </button>
        )}

        <div className="ax-us-keys" dir="ltr">
          {['1', '2', '3', '4', '0'].map((num) => (
            <button
              key={num}
              type="button"
              className="button secondary ax-us-key"
              disabled={busy}
              onClick={() => sendUssd(num)}
              data-testid={`express-ussd-key-${num}`}
            >
              {toLangDigits(num, lang)}
            </button>
          ))}
        </div>

        <div className="ax-us-meta">
          <div className="ax-co-field ax-us-phone">
            <label htmlFor="ax-ussd-phone">{ec(lang, 'phoneLabel')}</label>
            <input
              id="ax-ussd-phone"
              className="ax-co-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+93 70 842 19 04"
            />
          </div>
          <button type="button" className="ax-co-link" onClick={resetDial}>
            {L.resetPrefix} <bdi dir="ltr">*580#</bdi>
          </button>
        </div>
      </div>
    </Modal>
  );
}
