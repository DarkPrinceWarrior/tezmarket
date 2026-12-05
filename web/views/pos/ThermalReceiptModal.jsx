import { useEffect, useState } from 'react';
import { formatAfn, formatDualDate, pickLocalized } from '../../api.js';
import { Badge, Modal } from '../../components/SharedUI.jsx';
import { createPosT } from './posLocale.js';

const MONO_FONT = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export function getReceiptPaymentStatus(receipt, lang = 'ru') {
  const pt = createPosT(lang);
  const nasiya = Number(receipt?.nasiya_afn ?? receipt?.unpaid_afn ?? 0);
  const nonNasiyaPaid =
    receipt?.paid_afn !== undefined && receipt?.paid_afn !== null
      ? Number(receipt.paid_afn)
      : Number(receipt?.cash_afn || 0) +
        Number(receipt?.cash_usd || 0) +
        Number(receipt?.hesabpay_afn || 0) +
        Number(receipt?.mpaisa_afn || 0);
  const explicit = receipt?.payment_status;

  if (explicit === 'unpaid' || explicit === 'nasiya' || (nasiya > 0 && nonNasiyaPaid <= 0.01)) {
    return { key: 'nasiya', label: pt('statusNasiya'), tone: 'pomegranate' };
  }
  if (explicit === 'partial' || (nasiya > 0 && nonNasiyaPaid > 0.01)) {
    return { key: 'partial', label: pt('statusPartial'), tone: 'saffron' };
  }
  return { key: 'paid', label: pt('statusPaid'), tone: 'emerald' };
}

export function getReceiptCommissionMeta(receipt, lang = 'ru') {
  const pt = createPosT(lang);
  const feeAfn = Number(receipt?.fee_afn ?? 0);
  const tier =
    receipt?.fee_tier ||
    (feeAfn === 0 ? 'welcome_free' : feeAfn < 1 ? 'micro_under_50' : 'standard');

  let derivedLabel = '';
  let knownTier = true;
  if (tier === 'welcome_free') {
    derivedLabel = pt('tierWelcomeFree');
  } else if (tier === 'micro_under_50') {
    derivedLabel = pt('tierMicroUnder50');
  } else if (tier === 'offline_pending') {
    derivedLabel = pt('tierOfflinePending');
  } else if (tier === 'standard') {
    derivedLabel = pt('tierStandard');
  } else {
    knownTier = false;
    derivedLabel = formatAfn(feeAfn, lang);
  }

  const ruleLabel =
    lang === 'ru'
      ? receipt?.commission_rule_label || derivedLabel
      : knownTier
        ? derivedLabel
        : receipt?.commission_rule_label || derivedLabel;

  return {
    feeAfn,
    tier,
    label: pt('receiptPurchaseFee'),
    ruleLabel,
  };
}

function ReceiptQrSvg({ value }) {
  const seed = Array.from(String(value || 'MS-GO')).reduce(
    (acc, ch, i) => (acc + ch.charCodeAt(0) * (i + 7)) % 65521,
    17
  );
  const cells = [];
  const size = 9;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const corner =
        (r < 3 && c < 3) ||
        (r < 3 && c >= size - 3) ||
        (r >= size - 3 && c < 3);
      const fill = corner
        ? (r === 1 && c === 1) ||
          (r === 1 && c === size - 2) ||
          (r === size - 2 && c === 1) ||
          r === 0 ||
          r === 2 ||
          c === 0 ||
          c === 2 ||
          r === size - 1 ||
          c === size - 1 ||
          r === size - 3 ||
          c === size - 3
        : (seed + r * 31 + c * 17 + r * c) % 3 === 0;
      if (fill) {
        cells.push(
          <rect
            key={`${r}-${c}`}
            x={c * 8}
            y={r * 8}
            width="7"
            height="7"
            fill="#111318"
            rx="1"
          />
        );
      }
    }
  }
  return (
    <svg
      width="68"
      height="68"
      viewBox="0 0 72 72"
      dir="ltr"
      aria-label={`QR ${value}`}
      style={{
        direction: 'ltr',
        flexShrink: 0,
        borderRadius: 6,
        border: '1px solid #EEF0F4',
        padding: 3,
        background: '#FFFFFF',
      }}
    >
      <rect width="72" height="72" fill="#FFFFFF" />
      {cells}
    </svg>
  );
}

export function ThermalReceiptModal({ open, onClose, receipt, store, lang, dir, t }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [open, receipt?.receipt_no, receipt?.client_receipt_uuid]);

  if (!receipt) return null;
  const pt = createPosT(lang);

  const items = Array.isArray(receipt.items)
    ? receipt.items
    : (() => {
        try {
          return JSON.parse(receipt.items_json || '[]');
        } catch {
          return [];
        }
      })();

  const fallbackBrand = 'MS GO';
  const storeName = pickLocalized(store, 'name', lang) || store?.name || fallbackBrand;
  const formatQty = (q) => Number(Number(q || 0).toFixed(2));
  const receiptNo = receipt.receipt_no || receipt.client_receipt_uuid || 'OFFLINE-DRAFT';
  const shortHash = receipt.receipt_hash
    ? `${receipt.receipt_hash.slice(0, 14)}…${receipt.receipt_hash.slice(-6)}`
    : 'LOCAL-OFFLINE';
  const prevShort = receipt.prev_hash ? `${receipt.prev_hash.slice(0, 12)}…` : 'GENESIS';
  const payStatus = getReceiptPaymentStatus(receipt, lang);
  const commissionMeta = getReceiptCommissionMeta(receipt, lang);

  const copyReceiptText = () => {
    const brandHeader = storeName.includes(fallbackBrand)
      ? storeName
      : `${fallbackBrand} · ${storeName}`;
    const feeLine = commissionMeta.ruleLabel.includes('؋')
      ? `${commissionMeta.label}: ${commissionMeta.ruleLabel}`
      : `${commissionMeta.label}: ${formatAfn(commissionMeta.feeAfn, lang)} · ${commissionMeta.ruleLabel}`;
    const lines = [
      brandHeader,
      `${receiptNo} · ${payStatus.label}`,
      formatDualDate(receipt.created_at, lang),
      ...items.map(
        (it) =>
          `- ${pickLocalized(it, 'name', lang) || it.name_ru} x ${formatQty(it.qty)} (${it.sale_unit || 'unit'}) = ${formatAfn(it.line_total_afn, lang)}`
      ),
      `${pt('receiptTotal')}: ${formatAfn(receipt.total_afn, lang)}`,
      feeLine,
      `SHA-256: ${shortHash}`,
    ];
    if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(lines.join('\n'))
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        })
        .catch(() => {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('pos.receiptPreview')}
      subtitle={
        <span dir="ltr" style={{ fontFamily: MONO_FONT, fontSize: 12 }}>
          {receiptNo}
        </span>
      }
      dir={dir}
      footer={
        <>
          <button type="button" className="button secondary pos-receipt-action" onClick={copyReceiptText}>
            {copied ? pt('receiptCopied') : pt('receiptCopyWhatsapp')}
          </button>
          <button
            type="button"
            className="button primary pos-receipt-action"
            style={{
              background: 'var(--brand, #18181B)',
              borderColor: 'var(--brand, #18181B)',
              color: '#FFFFFF',
            }}
            onClick={() => window.print()}
          >
            {pt('print80mm')}
          </button>
        </>
      }
    >
      <div className="pos-receipt-stage">
        <style>{`
          .pos-receipt-stage { padding: 4px 0; }
          .pos-receipt-action { min-height: 48px; flex: 1 1 0; }
          @media (max-width: 699px) {
            .pos-receipt-stage .thermal-receipt { box-shadow: none !important; }
          }
        `}</style>
        <div
          className="thermal-receipt"
          style={{
            width: 328,
            maxWidth: '100%',
            marginInline: 'auto',
            background: '#FFFFFF',
            color: '#111318',
            border: '1px solid #E4E7EC',
            borderRadius: 10,
            boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.08)',
            padding: '20px 18px',
            fontFamily: MONO_FONT,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 12 }}>
            <div
              dir="ltr"
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.14em',
                color: '#B23E25',
                marginBottom: 3,
              }}
            >
              MS GO
            </div>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#111318', letterSpacing: '-0.01em' }}>
              {storeName}
            </div>
            <div style={{ color: '#666C7A', fontSize: 11.5, marginTop: 2 }}>
              {store?.address || 'Kabul, Afghanistan'}
            </div>
            {store?.tin && (
              <div style={{ color: '#666C7A', fontSize: 11 }}>
                TIN: <span dir="ltr">{store.tin}</span>
              </div>
            )}
            <div
              style={{
                marginTop: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
              <span
                dir="ltr"
                style={{
                  display: 'inline-block',
                  padding: '2px 8px',
                  borderRadius: 5,
                  background: '#F3F4F7',
                  fontWeight: 600,
                  fontSize: 11.5,
                  color: '#111318',
                }}
              >
                {receiptNo}
              </span>
              <Badge tone={payStatus.tone}>{payStatus.label}</Badge>
            </div>
            <div dir="ltr" style={{ fontSize: 11, color: '#666C7A', marginTop: 4 }}>
              {formatDualDate(receipt.created_at, lang)}
            </div>
          </div>

          <div
            style={{
              borderTop: '1px dashed #D5D9E2',
              borderBottom: '1px dashed #D5D9E2',
              paddingBlock: 10,
              marginBlock: 10,
              display: 'grid',
              gap: 8,
            }}
          >
            {items.map((it, idx) => (
              <div key={idx} style={{ display: 'grid', gap: 2 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 8,
                    fontWeight: 600,
                    color: '#111318',
                  }}
                >
                  <span>{pickLocalized(it, 'name', lang) || it.name_ru || it.name_fa}</span>
                  <span style={{ whiteSpace: 'nowrap' }}>{formatAfn(it.line_total_afn, lang)}</span>
                </div>
                <div style={{ fontSize: 11, color: '#666C7A' }}>
                  <span dir="ltr">{formatQty(it.qty)}</span> ×{' '}
                  {t(`pos.unit.${it.sale_unit || 'unit'}`, it.sale_unit || 'unit')} ·{' '}
                  {formatAfn(it.unit_price_afn ?? it.price_afn, lang)}
                </div>
                {(it.afda_reg_no || (it.batches && it.batches.length > 0)) && (
                  <div dir="ltr" style={{ fontSize: 10.5, color: '#3B3F4A' }}>
                    AFDA {it.afda_reg_no || ''} {it.dosage || ''}{' '}
                    {it.batches?.map((b) => `| ${b.batch_no} (${b.expiry_date})`).join(' ')}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              fontWeight: 700,
              fontSize: 14.5,
              color: '#111318',
              marginBottom: 8,
            }}
          >
            <span>{pt('receiptTotal')}</span>
            <span>{formatAfn(receipt.total_afn, lang)}</span>
          </div>

          <div style={{ fontSize: 11.5, color: '#666C7A', display: 'grid', gap: 3 }}>
            {Number(receipt.cash_afn) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{pt('receiptCashAfn')}</span>
                <span>{formatAfn(receipt.cash_afn, lang)}</span>
              </div>
            )}
            {Number(receipt.cash_usd) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{pt('receiptCashUsd')}</span>
                <span dir="ltr">${receipt.cash_usd}</span>
              </div>
            )}
            {Number(receipt.hesabpay_afn) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span dir="ltr">HesabPay</span>
                <span>{formatAfn(receipt.hesabpay_afn, lang)}</span>
              </div>
            )}
            {Number(receipt.mpaisa_afn) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span dir="ltr">M-Paisa</span>
                <span>{formatAfn(receipt.mpaisa_afn, lang)}</span>
              </div>
            )}
            {Number(receipt.nasiya_afn) > 0 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  color: 'var(--warning-ink, #92400E)',
                  fontWeight: 600,
                }}
              >
                <span>{t('pos.nasiyaSelect')}</span>
                <span>{formatAfn(receipt.nasiya_afn, lang)}</span>
              </div>
            )}
            {Number(receipt.change_afn) > 0 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontWeight: 600,
                  color: '#111318',
                }}
              >
                <span>{t('pos.change')}</span>
                <span>{formatAfn(receipt.change_afn, lang)}</span>
              </div>
            )}
          </div>

          <div
            data-testid="receipt-commission-box"
            style={{
              marginTop: 10,
              padding: '8px 10px',
              borderRadius: 8,
              background: '#F7F6F4',
              border: '1px solid #E7E5DF',
              display: 'grid',
              gap: 3,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600, color: '#50545D' }}>
                {commissionMeta.label}
              </span>
              <strong style={{ fontSize: 12, color: '#0E0F12', whiteSpace: 'nowrap' }}>
                <bdi dir={dir}>{formatAfn(commissionMeta.feeAfn, lang)}</bdi>
              </strong>
            </div>
            <div style={{ fontSize: 10.5, color: '#5A5E66', lineHeight: 1.35 }}>
              {commissionMeta.ruleLabel}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px dashed #D5D9E2',
            }}
          >
            <ReceiptQrSvg value={`RECEIPT:${receiptNo}`} />
            <div
              style={{
                fontSize: 10.5,
                color: '#666C7A',
                flex: 1,
                minWidth: 0,
                wordBreak: 'break-all',
                display: 'grid',
                gap: 2,
              }}
            >
              <div style={{ fontWeight: 600, color: '#111318', fontSize: 11 }}>
                {pt('receiptChainTitle')}
              </div>
              <div>
                {pt('receiptPrev')}: <span dir="ltr">{prevShort}</span>
              </div>
              <div>
                {pt('receiptHash')}: <span dir="ltr">{shortHash}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
