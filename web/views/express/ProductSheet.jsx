import React from 'react';
import { formatAfn, pickLocalized } from '../../api.js';
import { Badge, Modal } from '../../components/SharedUI.jsx';
import { ec, formatUnitLabel, toLangDigits } from './expressLocale.js';

const SHEET_LABELS = {
  ru: {
    pack: 'Фасовка',
    producer: 'Производитель',
    conditions: 'Условия',
    afdaReg: 'Рег. AFDA',
    producerLocal: 'ТезМаркет Кабул',
    producerPharma: 'AFDA Сертифицировано',
    condHot: 'Термобокс 65 °C',
    condCool: '4–18 °C · герметичная упаковка',
    condPharma: '15–25 °C · сухое место',
    blisters: 'блист.',
    addBtn: 'В корзину',
    goToCart: 'Перейти в корзину',
    inCart: 'В корзине',
    hotBadge: 'Горячее 65 °C',
    freshBadge: 'Свежая партия',
  },
  fa: {
    pack: 'بسته‌بندی',
    producer: 'تولیدکننده',
    conditions: 'شرایط نگهداری',
    afdaReg: 'ثبت AFDA',
    producerLocal: 'تیزمارکیت کابل',
    producerPharma: 'تاییدشده AFDA',
    condHot: 'ترموباکس ۶۵ درجه',
    condCool: '۴–۱۸ درجه · بسته‌بندی بهداشتی',
    condPharma: '۱۵–۲۵ درجه · جای خشک',
    blisters: 'پته',
    addBtn: 'افزودن به سبد',
    goToCart: 'مشاهده سبد خرید',
    inCart: 'در سبد',
    hotBadge: 'داغ ۶۵ درجه',
    freshBadge: 'تازه و آماده',
  },
  ps: {
    pack: 'بسته بندي',
    producer: 'تولیدکوونکی',
    conditions: 'د ساتنې شرایط',
    afdaReg: 'د AFDA ثبت',
    producerLocal: 'تیزمارکیټ کابل',
    producerPharma: 'د AFDA تایید شوی',
    condHot: 'ترموباکس ۶۵ درجې',
    condCool: '۴–۱۸ درجې · پاکه بسته',
    condPharma: '۱۵–۲۵ درجې · وچ ځای',
    blisters: 'پتې',
    addBtn: 'کڅوړې ته',
    goToCart: 'کڅوړه وګورئ',
    inCart: 'کڅوړه کې',
    hotBadge: 'ګرم ۶۵ درجې',
    freshBadge: 'تازه تولید',
  },
  en: {
    pack: 'Pack',
    producer: 'Producer',
    conditions: 'Conditions',
    afdaReg: 'AFDA Reg',
    producerLocal: 'TezMarket Kabul',
    producerPharma: 'AFDA Certified',
    condHot: '65 °C Thermobox',
    condCool: '4–18 °C · Sealed pack',
    condPharma: '15–25 °C · Dry storage',
    blisters: 'blisters',
    addBtn: 'Add to cart',
    goToCart: 'Go to cart',
    inCart: 'In cart',
    hotBadge: 'Hot 65 °C',
    freshBadge: 'Fresh batch',
  },
};

function ArrowEndIcon({ rtl }) {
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
      <path d="M3.5 8h9M9 4.25 12.75 8 9 11.75" />
    </svg>
  );
}

export function ProductSheet({
  open,
  onClose,
  product,
  cartMap = {},
  onAddToCart,
  onIncCart,
  onDecCart,
  onOpenCart,
  liteMode,
  lang = 'ru',
  dir = 'ltr',
}) {
  if (!open || !product) return null;

  const L = SHEET_LABELS[lang] || SHEET_LABELS.ru;
  const title = pickLocalized(product, 'name', lang) || product.name_ru || product.name_en;
  const qty = cartMap[product.id] || 0;
  const unitPrice = Number(product.price_afn || 0);
  const lineTotal = unitPrice * qty;
  const isPharmacy = product.category === 'pharmacy' || Boolean(product.afda_reg_no);
  const isHot = Number(product.thermobox_temp_c || 0) >= 60;
  const isOutOfStock = itemStockOrOne(product) <= 0;
  const unitFormatted = formatUnitLabel(product.unit, lang);
  const descriptionText = pickLocalized(product, 'description', lang);
  const qtyLabel = toLangDigits(qty, lang);
  const afnDir = lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr';

  const packVal = [
    product.dosage,
    unitFormatted,
    product.blisters_per_pack > 1
      ? `${toLangDigits(product.blisters_per_pack, lang)} ${L.blisters}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const producerVal =
    product.manufacturer ||
    product.brand ||
    (isPharmacy ? product.inn_generic || L.producerPharma : L.producerLocal);

  const conditionsVal = isHot ? L.condHot : isPharmacy ? L.condPharma : L.condCool;

  const specRows = [
    { label: L.pack, value: packVal },
    { label: L.producer, value: producerVal },
    { label: L.conditions, value: conditionsVal },
    ...(isPharmacy && product.afda_reg_no
      ? [{ label: L.afdaReg, value: product.afda_reg_no, ltr: true }]
      : []),
  ];

  const qualityBadges = [];
  if (isPharmacy) {
    qualityBadges.push({ key: 'afda', tone: 'sky', label: 'AFDA', ltr: true });
  }
  if (isHot) {
    qualityBadges.push({ key: 'hot', tone: 'saffron', label: L.hotBadge });
  }
  if (product.halal_certified && !isPharmacy) {
    qualityBadges.push({ key: 'halal', tone: 'emerald', label: ec(lang, 'halalPill') });
  }
  if (qualityBadges.length === 0) {
    qualityBadges.push({ key: 'fresh', tone: 'neutral', label: L.freshBadge });
  }

  return (
    <Modal open={open} onClose={onClose} title={title} dir={dir}>
      <div
        className="ax-product-sheet"
        data-testid="express-product-sheet"
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {!liteMode && (
          <div
            style={{
              position: 'relative',
              aspectRatio: '16 / 10',
              maxHeight: 240,
              width: '100%',
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid var(--line, #E4E7EC)',
              background: '#F3F4F7',
            }}
          >
            <img
              src={product.image_url || '/media/naan.jpg'}
              alt={title}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        )}

        {/* Quality / Certification Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          {qualityBadges.map((b) => (
            <Badge key={b.key} tone={b.tone}>
              {b.ltr ? (
                <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                  {b.label}
                </span>
              ) : (
                b.label
              )}
            </Badge>
          ))}
        </div>

        {/* Single Clean Price + Action Row (Zero Duplicate Price/Unit) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <strong
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: 'var(--ink, #111318)',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                <bdi dir={afnDir}>{formatAfn(qty > 0 ? lineTotal : unitPrice, lang)}</bdi>
              </strong>
              {qty === 0 && (
                <span style={{ fontSize: 13, color: 'var(--muted, #666C7A)', fontWeight: 500 }}>
                  / {unitFormatted}
                </span>
              )}
            </div>
            {qty > 1 && (
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--muted, #666C7A)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {qtyLabel} × <bdi dir={afnDir}>{formatAfn(unitPrice, lang)}</bdi>
              </span>
            )}
          </div>

          <div style={{ flex: '0 1 auto', minWidth: 156 }}>
            {qty <= 0 ? (
              <button
                type="button"
                className="stepper-pill tabular"
                disabled={isOutOfStock}
                onClick={() => !isOutOfStock && onAddToCart(product)}
                data-testid="express-sheet-add-btn"
                style={{
                  width: '100%',
                  minHeight: 42,
                  height: 42,
                  padding: '0 18px',
                  borderRadius: 10,
                  border: '1px solid var(--brand-accent, #FF335F)',
                  background: 'var(--brand-accent, #FF335F)',
                  color: '#FFFFFF',
                  fontSize: 13.5,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                  opacity: isOutOfStock ? 0.55 : 1,
                }}
              >
                {isOutOfStock ? (
                  ec(lang, 'outOfStock')
                ) : (
                  <>
                    <span aria-hidden="true">+</span>
                    <span>{L.addBtn}</span>
                  </>
                )}
              </button>
            ) : (
              <div
                className="stepper-pill stepper-pill--active tabular"
                style={{
                  width: '100%',
                  minHeight: 42,
                  height: 42,
                  padding: '0 6px',
                  borderRadius: 10,
                  background: 'var(--brand-accent, #FF335F)',
                  border: '1px solid var(--brand-accent, #FF335F)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Decrease"
                  onClick={() => onDecCart(product.id)}
                  style={{
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    borderRadius: 7,
                    border: 0,
                    background: 'rgba(255, 255, 255, 0.16)',
                    color: '#FFFFFF',
                    fontSize: 16,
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
                  className="stepper-total tabular"
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#FFFFFF',
                    fontVariantNumeric: 'tabular-nums',
                    minWidth: 44,
                    textAlign: 'center',
                  }}
                >
                  {qtyLabel}
                </span>
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Increase"
                  onClick={() => onIncCart(product.id)}
                  disabled={isOutOfStock}
                  style={{
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    borderRadius: 7,
                    border: 0,
                    background: 'rgba(255, 255, 255, 0.16)',
                    color: '#FFFFFF',
                    fontSize: 16,
                    fontWeight: 600,
                    cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clean "Перейти в корзину" Shortcut when qty > 0 */}
        {qty > 0 && (
          <button
            type="button"
            className="button primary wide"
            data-testid="express-sheet-open-cart"
            onClick={() => {
              if (typeof onOpenCart === 'function') {
                onOpenCart();
              } else {
                onClose();
              }
            }}
            style={{
              minHeight: 42,
              height: 42,
              borderRadius: 10,
              background: 'var(--brand, #18181B)',
              borderColor: 'var(--brand, #18181B)',
              color: '#FFFFFF',
              fontSize: 13.5,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <span>{L.goToCart}</span>
            <ArrowEndIcon rtl={dir === 'rtl'} />
          </button>
        )}

        {descriptionText && (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted, #666C7A)', lineHeight: 1.55 }}>
            {descriptionText}
          </p>
        )}

        <dl
          style={{
            margin: 0,
            borderTop: '1px solid var(--line, #E4E7EC)',
          }}
        >
          {specRows.map((row, idx) => (
            <div
              key={row.label}
              style={{
                padding: '11px 0',
                borderBottom:
                  idx < specRows.length - 1 ? '1px solid var(--line-subtle, #EEF0F4)' : 0,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                gap: 16,
                fontSize: 13.5,
              }}
            >
              <dt style={{ margin: 0, color: 'var(--muted, #666C7A)', flexShrink: 0 }}>{row.label}</dt>
              <dd
                dir={row.ltr ? 'ltr' : undefined}
                style={{
                  margin: 0,
                  color: 'var(--ink, #111318)',
                  fontWeight: 500,
                  textAlign: 'end',
                  fontVariantNumeric: 'tabular-nums',
                  unicodeBidi: row.ltr ? 'isolate' : undefined,
                  fontFamily: row.ltr
                    ? "'JetBrains Mono', ui-monospace, monospace"
                    : 'inherit',
                  fontSize: row.ltr ? 12.5 : 13.5,
                  overflowWrap: 'anywhere',
                }}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}

function itemStockOrOne(product) {
  return product?.stock_qty ?? 1;
}
