import React from 'react';
import { formatAfn, pickLocalized } from '../../api.js';
import { Badge, Modal } from '../../components/SharedUI.jsx';
import { ec, formatUnitLabel, toLangDigits } from './expressLocale.js';
import { useSheetViewport } from './useSheetViewport.js';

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
    inc: 'Добавить ещё',
    dec: 'Убрать одну',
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
    inc: 'یکی بیشتر',
    dec: 'یکی کمتر',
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
    inc: 'یو نور',
    dec: 'یو کم',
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
    inc: 'One more',
    dec: 'Remove one',
  },
};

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
  useSheetViewport(open);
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
  const afnDir = lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr';

  const packVal = [
    product.dosage,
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
    ...(packVal ? [{ label: L.pack, value: packVal }] : []),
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

  const footer =
    qty <= 0 ? (
      <button
        type="button"
        className="ax-ps-cta"
        disabled={isOutOfStock}
        onClick={() => !isOutOfStock && onAddToCart(product)}
        data-testid="express-sheet-add-btn"
      >
        {isOutOfStock ? ec(lang, 'outOfStock') : L.addBtn}
      </button>
    ) : (
      <div className="ax-ps-foot">
        <div className="ax-ps-stepper">
          <button
            type="button"
            className="ax-ps-step"
            aria-label={L.dec}
            onClick={() => onDecCart(product.id)}
          >
            −
          </button>
          <span className="ax-ps-qty" aria-live="polite">
            {toLangDigits(qty, lang)}
          </span>
          <button
            type="button"
            className="ax-ps-step"
            aria-label={L.inc}
            onClick={() => onIncCart(product.id)}
            disabled={isOutOfStock}
          >
            +
          </button>
        </div>
        <button
          type="button"
          className="ax-ps-cta"
          data-testid="express-sheet-open-cart"
          onClick={() => {
            if (typeof onOpenCart === 'function') {
              onOpenCart();
            } else {
              onClose();
            }
          }}
        >
          {ec(lang, 'cartPillTitle')} · <bdi dir={afnDir}>{formatAfn(lineTotal, lang)}</bdi>
        </button>
      </div>
    );

  return (
    <Modal open={open} onClose={onClose} title={title} dir={dir} className="ax-sheet ax-ps" footer={footer}>
      <div className="ax-ps-body" data-testid="express-product-sheet">
        {!liteMode && (
          <div className="ax-ps-media">
            <img
              src={product.image_url || '/media/naan.jpg'}
              alt=""
              width="640"
              height="400"
              decoding="async"
            />
          </div>
        )}

        <div className="ax-ps-price-row">
          <strong className="ax-ps-price">
            <bdi dir={afnDir}>{formatAfn(unitPrice, lang)}</bdi>
          </strong>
          {unitFormatted && <span className="ax-ps-unit">/ {unitFormatted}</span>}
          <span className="ax-ps-badges">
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
          </span>
        </div>

        {descriptionText && <p className="ax-ps-desc">{descriptionText}</p>}

        <dl className="ax-ps-specs">
          {specRows.map((row) => (
            <div key={row.label} className="ax-ps-spec">
              <dt>{row.label}</dt>
              <dd dir={row.ltr ? 'ltr' : undefined} className={row.ltr ? 'is-ltr' : undefined}>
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
