import { useEffect, useRef, useState } from 'react';
import { normalizeDigits } from '../../api.js';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

export const MASTER_CATALOG_TEST_CODES = [
  '8964000592104',
  '8961003021011',
  '6260154001102',
  '8690504011205',
  '8901058851234',
  '6220000881234',
];

export function buildScannerPresets(products = [], batches = [], lang = 'ru') {
  const pt = createPosT(lang);

  const naanProd =
    products.find((p) => p.barcode === '4601000001011') ||
    products.find((p) => p.category === 'bakery' && p.barcode);

  const pulaoProd =
    products.find((p) => p.barcode === '4601000002018') ||
    products.find((p) => p.category === 'hot_food' && p.barcode) ||
    products.find((p) => p.barcode === '8961000123456') ||
    products.find((p) => p.category === 'grocery' && p.barcode);

  const amoxBatch =
    batches.find(
      (b) => !b.is_expired_flag && Number(b.qty_packs) > 0 && b.gtin === '08901234567801' && b.gs1_code
    ) || batches.find((b) => !b.is_expired_flag && Number(b.qty_packs) > 0 && b.gs1_code);

  const amoxFallback =
    products.find((p) => p.barcode === '08901234567801')?.barcode ||
    products.find((p) => p.category === 'pharmacy' && p.barcode)?.barcode ||
    '01089012345678011727090110AMX300';

  const existingBarcodes = new Set(products.map((p) => p.barcode));
  const unattachedMaster =
    MASTER_CATALOG_TEST_CODES.find((c) => !existingBarcodes.has(c)) ||
    MASTER_CATALOG_TEST_CODES[0];

  return [
    { id: 'naan', label: pt('demoNaan'), code: naanProd?.barcode || '4601000001011' },
    { id: 'pulao', label: pt('demoPulao'), code: pulaoProd?.barcode || '4601000002018' },
    { id: 'amox', label: pt('demoAmox'), code: amoxBatch?.gs1_code || amoxFallback },
    {
      id: 'expired',
      label: pt('demoExpired409'),
      code: '01089012345678921725100110EXP99',
      danger: true,
    },
    { id: 'ean', label: pt('demoGlobalEan'), code: unattachedMaster },
  ];
}

function SearchScanIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      aria-hidden="true"
      style={{ flexShrink: 0, color: 'var(--muted, #666C7A)' }}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" />
    </svg>
  );
}

export function ScannerDock({
  lang = 'ru',
  t,
  onScanCode,
  lastScanResult,
  products = [],
  scanning = false,
  muted = false,
  query,
  onQueryChange,
}) {
  const pt = createPosT(lang);
  const [internalQuery, setInternalQuery] = useState('');
  const [dismissedAlert, setDismissedAlert] = useState(false);

  const isControlled = query !== undefined;
  const inputValue = isControlled ? query : internalQuery;
  const setInputValue = (nextVal) => {
    if (!isControlled) setInternalQuery(nextVal);
    onQueryChange?.(nextVal);
  };

  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScanCode);
  const mutedRef = useRef(muted);
  onScanRef.current = onScanCode;
  mutedRef.current = muted;

  useEffect(() => {
    setDismissedAlert(false);
  }, [lastScanResult]);

  // Global USB HID hardware keyboard-wedge interceptor (< 50 ms bursts)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const activeEl = document.activeElement;
      const activeTag = activeEl?.tagName?.toLowerCase();
      const isFormInput =
        activeTag === 'input' ||
        activeTag === 'textarea' ||
        activeTag === 'select' ||
        activeEl?.getAttribute?.('role') === 'option' ||
        Boolean(activeEl?.closest?.('[role="listbox"]'));
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const delta = now - lastKeyTimeRef.current;

      if (e.key === 'Enter') {
        const buf = bufferRef.current.trim();
        if (buf.length >= 4 && (!isFormInput || delta < 50)) {
          if (!isFormInput) {
            e.preventDefault();
          }
          bufferRef.current = '';
          lastKeyTimeRef.current = 0;
          const normalized = normalizeDigits(buf);
          onScanRef.current?.(normalized).then((res) => {
            if (res?.blocked_expired || res?.scan_type === 'expired_blocked') {
              playScannerBeep('expired', mutedRef.current);
            } else if (res?.scan_type === 'master_catalog_hit' || res?.scan_type === 'not_found') {
              playScannerBeep('catalog', mutedRef.current);
            } else {
              playScannerBeep('ok', mutedRef.current);
            }
          });
          return;
        }
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;
        return;
      }

      if (e.key.length === 1) {
        if (delta > 65) {
          bufferRef.current = '';
        }
        if (!isFormInput || delta < 38) {
          bufferRef.current += e.key;
          lastKeyTimeRef.current = now;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const raw = inputValue.trim();
    if (!raw) return;
    const cleaned = normalizeDigits(raw);
    const exactMatch = products.find((p) => p.barcode === cleaned || p.sku === raw);
    const looksLikeBarcode =
      Boolean(exactMatch) ||
      (/[0-9]/.test(cleaned) && cleaned.length >= 4) ||
      /^(PAY:|RECEIPT:)/i.test(cleaned);

    if (looksLikeBarcode) {
      const res = await onScanCode?.(cleaned);
      if (res?.blocked_expired || res?.scan_type === 'expired_blocked') {
        playScannerBeep('expired', muted);
      } else if (res?.scan_type === 'master_catalog_hit' || res?.scan_type === 'not_found') {
        playScannerBeep('catalog', muted);
      } else {
        playScannerBeep('ok', muted);
      }
      setInputValue('');
      return;
    }

    onQueryChange?.(raw);
  };

  const isBlocked =
    Boolean(lastScanResult?.blocked_expired) || lastScanResult?.scan_type === 'expired_blocked';
  const isUnknown =
    lastScanResult?.scan_type === 'master_catalog_hit' || lastScanResult?.scan_type === 'not_found';

  const dotColor = isBlocked ? '#E11D48' : isUnknown ? '#D97706' : '#059669';
  const dotHalo = isBlocked
    ? '0 0 0 3px rgba(225, 29, 72, 0.15)'
    : isUnknown
      ? '0 0 0 3px rgba(217, 119, 6, 0.15)'
      : '0 0 0 3px rgba(5, 150, 105, 0.14)';

  const isDigitInput =
    inputValue.trim().length > 0 &&
    /^[0-9۰-۹٠-٩A-Za-z:._-]+$/.test(inputValue.trim()) &&
    /[0-9۰-۹٠-٩]/.test(inputValue);

  const alertMessage = isBlocked
    ? lastScanResult?.message || pt('expiredBlockedBanner')
    : isUnknown
      ? pt('unknownBarcodeBanner')
      : null;

  return (
    <div className="pos-scanner-dock" style={{ width: '100%', display: 'grid', gap: 8, minWidth: 0 }}>
      <style>{`
        .pos-scanner-dock {
          width: 100%;
          display: grid;
          gap: 8px;
          min-width: 0;
        }
        .pos-scanner-form {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .pos-scanner-bar {
          flex: 1 1 0% !important;
          width: 100% !important;
          min-width: 0 !important;
          max-width: none !important;
          display: flex !important;
          align-items: center;
          gap: 10px;
          height: 48px !important;
          min-height: 48px !important;
          padding-inline: 14px 6px;
          border-radius: 10px !important;
          border: 1px solid var(--line, #E4E7EC) !important;
          background: var(--surface, #FFFFFF) !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .pos-scanner-bar:focus-within {
          border-color: var(--cobalt, #2563EB) !important;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16) !important;
        }
        .pos-scanner-bar input {
          border: 0 !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
          padding: 0 !important;
        }
        .pos-scanner-bar input {
          text-overflow: ellipsis;
        }
        .pos-scanner-clear {
          width: 44px !important;
          height: 44px !important;
          min-width: 44px !important;
          min-height: 44px !important;
          padding: 0 !important;
          border-radius: 8px !important;
          background: transparent !important;
          border: 0 !important;
          color: var(--muted, #666C7A) !important;
          font-size: 20px;
          line-height: 1;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .pos-scanner-clear:hover {
          background: var(--surface-subtle, #F3F4F7) !important;
          color: var(--ink, #111318) !important;
        }
        .pos-scanner-submit {
          height: 48px !important;
          min-height: 48px !important;
          padding-inline: 20px !important;
          border-radius: 10px !important;
          background: var(--brand, #18181B) !important;
          border-color: var(--brand, #18181B) !important;
          color: #FFFFFF !important;
          font-weight: 600 !important;
          font-size: 14px !important;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .pos-scanner-submit:hover:not(:disabled) {
          background: var(--brand-hover, #27272A) !important;
          border-color: var(--brand-hover, #27272A) !important;
        }
        .pos-scanner-submit-icon {
          display: none;
        }
        @media (max-width: 520px) {
          .pos-scanner-form {
            gap: 8px;
          }
          .pos-scanner-submit {
            padding-inline: 14px !important;
            font-size: 14px !important;
          }
        }
        @media (max-width: 1180px) {
          .pos-scanner-submit {
            width: 48px;
            padding-inline: 0 !important;
          }
          .pos-scanner-submit-label {
            display: none;
          }
          .pos-scanner-submit-icon {
            display: inline-flex;
          }
        }
      `}</style>

      <form className="pos-scanner-form" onSubmit={handleSubmit}>
        <div className="search-box pos-scanner-bar">
          <span
            aria-hidden="true"
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: dotColor,
              boxShadow: dotHalo,
              flexShrink: 0,
            }}
          />
          <SearchScanIcon />
          <input
            type="text"
            dir={isDigitInput ? 'ltr' : undefined}
            aria-label={pt('scanInputPh')}
            placeholder={pt('scanInputPh')}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            style={{
              width: '100%',
              minWidth: 0,
              height: '100%',
              fontSize: 16,
              color: 'var(--ink, #111318)',
              textAlign: isDigitInput ? 'left' : undefined,
              fontFamily: isDigitInput
                ? "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                : 'inherit',
              fontVariantNumeric: 'tabular-nums',
            }}
          />
          {inputValue && (
            <button
              type="button"
              className="icon-button pos-scanner-clear"
              aria-label={t('common.clear')}
              onClick={() => setInputValue('')}
            >
              ×
            </button>
          )}
        </div>

        <button
          type="submit"
          className="button primary pos-scanner-submit"
          disabled={scanning}
          aria-label={pt('scanActionBtn')}
        >
          <span className="pos-scanner-submit-label">{pt('scanActionBtn')}</span>
          <svg
            className="pos-scanner-submit-icon"
            width="20"
            height="20"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            aria-hidden="true"
          >
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" strokeLinecap="round" />
          </svg>
        </button>
      </form>

      {!dismissedAlert && alertMessage && (
        <div
          className={`notice ${isBlocked ? 'error' : ''}`.trim()}
          style={{
            margin: 0,
            padding: '9px 14px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: 13,
            background: isBlocked ? undefined : 'var(--saffron-soft, #FFFBEB)',
            borderColor: isBlocked ? undefined : 'rgba(217, 119, 6, 0.26)',
            color: isBlocked ? undefined : 'var(--warning-ink, #92400E)',
          }}
        >
          <span>{alertMessage}</span>
          <button
            type="button"
            className="icon-button pos-dismiss"
            onClick={() => setDismissedAlert(true)}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
