import React, { useEffect, useState } from 'react';
import { apiFetch, normalizeDigits } from '../../api.js';
import { Modal } from '../../components/SharedUI.jsx';
import { ec, toLangDigits } from './expressLocale.js';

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
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <span>{L.prefix}</span>
          <span
            dir="ltr"
            style={{
              unicodeBidi: 'isolate',
              fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            }}
          >
            *580#
          </span>
          <span>{L.suffix}</span>
        </span>
      }
      subtitle={
        <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
          *580# · AWCC / Roshan / Etisalat / Salaam · 2G GSM
        </span>
      }
      dir={dir}
    >
      <div
        className="ax-ussd-shell"
        data-testid="express-ussd-modal"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        {/* Sleek #111318 Carbon Obsidian GSM Terminal with #E4E7EC JetBrains Mono */}
        <div
          className="ax-ussd-frame"
          style={{
            borderRadius: 12,
            overflow: 'hidden',
            border: '1px solid #27272A',
            background: '#111318',
          }}
        >
          <div
            className="ax-ussd-topbar"
            dir="ltr"
            style={{
              direction: 'ltr',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 14px',
              background: '#18181B',
              borderBottom: '1px solid #27272A',
              color: '#9CA3AF',
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#E4E7EC' }}>
              <span style={{ color: '#60A5FA', display: 'inline-flex' }}>
                <SignalIcon />
              </span>
              <span>GSM · 2G EDGE</span>
            </span>
            <span
              dir="ltr"
              style={{
                fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 12.5,
                fontWeight: 600,
                color: '#FFFFFF',
                fontVariantNumeric: 'tabular-nums',
                unicodeBidi: 'isolate',
              }}
            >
              *580#
            </span>
          </div>

          <pre
            className="ax-ussd-terminal"
            data-testid="express-ussd-screen"
            dir={screenHasRtl ? 'rtl' : 'ltr'}
            style={{
              margin: 0,
              background: '#111318',
              color: '#E4E7EC',
              border: 0,
              borderRadius: 0,
              padding: '14px 16px',
              fontFamily: screenHasRtl
                ? 'inherit'
                : "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
              fontSize: 12.5,
              lineHeight: 1.7,
              whiteSpace: 'pre-wrap',
              fontVariantNumeric: 'tabular-nums',
              direction: screenHasRtl ? 'rtl' : 'ltr',
              textAlign: screenHasRtl ? 'right' : 'left',
              overflowWrap: 'anywhere',
            }}
          >
            {screenText}
          </pre>
        </div>

        {error && (
          <div className="notice error" style={{ margin: 0 }}>
            {error}
          </div>
        )}

        {createdOrderId && (
          <button
            type="button"
            className="button primary small ax-ussd-track-btn"
            onClick={() => {
              onOrderCreated(createdOrderId);
              onClose();
            }}
            data-testid="express-ussd-open-order"
            style={{
              minHeight: 38,
              borderRadius: 8,
              background: 'var(--brand-accent, #FF335F)',
              borderColor: 'var(--brand-accent, #FF335F)',
              color: '#FFFFFF',
              padding: '0 14px',
              fontWeight: 600,
              alignSelf: 'flex-start',
            }}
          >
            {ec(lang, 'ussdOpenOrder', { id: toLangDigits(createdOrderId, lang) })}
          </button>
        )}

        {/* Crisp 38px 5-Column GSM Quick Keypad (always LTR order 1-2-3-4-0) */}
        <div
          className="ax-ussd-quick-keys"
          dir="ltr"
          style={{
            direction: 'ltr',
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          {['1', '2', '3', '4', '0'].map((num) => (
            <button
              key={num}
              type="button"
              className="button secondary small ax-ussd-key"
              disabled={busy}
              onClick={() => sendUssd(num)}
              data-testid={`express-ussd-key-${num}`}
              dir="ltr"
              style={{
                height: 38,
                minHeight: 38,
                borderRadius: 8,
                border: '1px solid var(--line, #E4E7EC)',
                background: '#FFFFFF',
                color: 'var(--ink, #111318)',
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                fontSize: 13.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {toLangDigits(num, lang)}
            </button>
          ))}
        </div>

        {/* Clean Input + Carbon Send Button + Subscriber Phone */}
        <form
          className="ax-ussd-form"
          onSubmit={(e) => {
            e.preventDefault();
            sendUssd(inputVal);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              dir="ltr"
              className="ax-input"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="1 / 2 / 3 / 4 / 0"
              data-testid="express-ussd-input"
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 40,
                height: 40,
                boxSizing: 'border-box',
                borderRadius: 8,
                border: '1px solid var(--line, #E4E7EC)',
                background: '#FFFFFF',
                color: 'var(--ink, #111318)',
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                padding: '0 12px',
                fontSize: 13.5,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
            <button
              type="submit"
              className="button primary"
              disabled={busy || !inputVal.trim()}
              data-testid="express-ussd-send"
              style={{
                minHeight: 40,
                height: 40,
                boxSizing: 'border-box',
                borderRadius: 8,
                background: 'var(--brand, #18181B)',
                borderColor: 'var(--brand, #18181B)',
                color: '#FFFFFF',
                padding: '0 16px',
                fontSize: 13,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              {ec(lang, 'ussdSend')}
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              paddingTop: 2,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 200px' }}>
              <label htmlFor="ax-ussd-phone" style={{ fontSize: 12, color: 'var(--muted, #666C7A)', whiteSpace: 'nowrap' }}>
                {ec(lang, 'phoneLabel')}
              </label>
              <input
                id="ax-ussd-phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+93 70 842 19 04"
                aria-label="Phone"
                style={{
                  flex: 1,
                  minWidth: 120,
                  minHeight: 34,
                  height: 34,
                  boxSizing: 'border-box',
                  borderRadius: 8,
                  border: '1px solid var(--line, #E4E7EC)',
                  background: '#FFFFFF',
                  color: 'var(--ink, #111318)',
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  padding: '0 10px',
                  fontSize: 12.5,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </div>

            <button
              type="button"
              className="text-button"
              onClick={resetDial}
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--cobalt, #2563EB)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                whiteSpace: 'nowrap',
              }}
            >
              <span>{L.resetPrefix}</span>
              <span
                dir="ltr"
                style={{
                  unicodeBidi: 'isolate',
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                }}
              >
                *580#
              </span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
