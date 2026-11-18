import { useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import { Badge, EmptyState, Modal } from '../../components/SharedUI.jsx';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

const INN_CHIPS = ['Amoxicillin', 'Paracetamol', 'Azithromycin', 'Omeprazole'];

const PHARMACY_UI = {
  ru: {
    pageTitle: 'Аптека',
    checkBarcodeBtn: 'Проверить штрихкод',
    metricActive: 'Активные партии',
    metricSoon: 'Скоро истекают',
    metricExpired: 'Просрочено',
    tabFefo: 'Партии на складе',
    tabInn: 'Аналоги (МНН)',
    filterAll: 'Все',
    filterValid: 'Годные',
    filterSoon: 'Скоро',
    filterExpired: 'Просрочка',
    searchBatchPh: 'Поиск препарата, МНН или партии…',
    colDrug: 'Препарат',
    colInn: 'Действующее вещество',
    colBatch: 'Партия',
    colExpiry: 'Срок годности',
    colStock: 'Остаток',
    colPrice: 'Цена',
    colAction: 'Действие',
    packUnit: 'уп.',
    onePack: '1 уп.',
    oneBlister: '1 блистер',
    dispenseBtn: 'Отпустить',
    dispensedPrefix: 'Отпущено',
    stockLeftLabel: 'Остаток',
    outOfStock: 'Нет в наличии',
    blockedText: 'Заблокировано',
    substitutesShortBtn: 'Аналоги',
    expiredTag: 'Просрочена',
    daysLeft: 'дн.',
    afdaBlockedPrefix: 'Блокировка AFDA (409)',
    noBatchesTitle: 'Партий лекарств нет',
    noBatchesSub: 'Выберите аптеку в списке точек сверху.',
    noFilteredTitle: 'Совпадений не найдено',
    noFilteredSub: 'Измените поисковый запрос или сбросьте фильтр статуса.',
    resetFilterBtn: 'Сбросить фильтр',
    modalTitle: 'Проверка штрихкода и аналогов МНН',
    modalSubtitle: 'Отсканируйте код упаковки или выберите действующее вещество',
    barcodeLabel: 'Штрихкод EAN-13 / GS1',
    barcodePh: '01089012345678911727031510AMX15D',
    checkBtn: 'Проверить',
    presetValid: 'Проверить годную партию',
    presetExpiredDemo: 'Демо: проверить просроченную партию',
    jumpInnLabel: 'Быстрый подбор по МНН',
    scanValidPrefix: 'Партия допущена',
    openSubstitutesBtn: 'Аналоги МНН',
    innPh: 'Введите МНН (Amoxicillin, Paracetamol)…',
    noSubstitutesTitle: 'Аналоги не найдены',
    noSubstitutesSub: 'Сбросьте фильтр или выберите другое вещество.',
  },
  fa: {
    pageTitle: 'دواخانه',
    checkBarcodeBtn: 'بررسی بارکد',
    metricActive: 'بچ‌های فعال',
    metricSoon: 'نزدیک انقضا',
    metricExpired: 'تاریخ‌گذشته',
    tabFefo: 'بچ‌های موجودی',
    tabInn: 'جایگزین‌ها (INN)',
    filterAll: 'همه',
    filterValid: 'معتبر',
    filterSoon: 'به‌زودی',
    filterExpired: 'تاریخ‌گذشته',
    searchBatchPh: 'جستجوی دوا، ماده یا بچ…',
    colDrug: 'نام دوا',
    colInn: 'ماده موثره',
    colBatch: 'بچ',
    colExpiry: 'تاریخ انقضا',
    colStock: 'موجودی',
    colPrice: 'قیمت',
    colAction: 'عملیات',
    packUnit: 'پاکت',
    onePack: '۱ پاکت',
    oneBlister: '۱ پته',
    dispenseBtn: 'تحویل ۱ پاکت',
    dispensedPrefix: 'تحویل شد',
    stockLeftLabel: 'موجودی باقیمانده',
    outOfStock: 'ناموجود',
    blockedText: 'مسدودشده',
    substitutesShortBtn: 'جایگزین‌ها',
    expiredTag: 'تاریخ‌گذشته',
    daysLeft: 'روز',
    afdaBlockedPrefix: 'بندش AFDA (۴۰۹)',
    noBatchesTitle: 'بچ دوایی یافت نشد',
    noBatchesSub: 'شعبه دواخانه را از نوار بالا انتخاب کنید.',
    noFilteredTitle: 'موردی یافت نشد',
    noFilteredSub: 'عبارت جستجو را تغییر دهید یا فلتر را پاک کنید.',
    resetFilterBtn: 'پاک کردن فلتر',
    modalTitle: 'بررسی بارکد و جایگزین‌های INN',
    modalSubtitle: 'بارکد بسته را بررسی کنید یا ماده موثره را انتخاب نمایید',
    barcodeLabel: 'بارکد EAN-13 / GS1',
    barcodePh: '01089012345678911727031510AMX15D',
    checkBtn: 'بررسی',
    presetValid: 'بررسی بچ معتبر',
    presetExpiredDemo: 'آزمایش: بررسی بچ تاریخ‌گذشته',
    jumpInnLabel: 'انتخاب سریع ماده (INN)',
    scanValidPrefix: 'بچ مجاز است',
    openSubstitutesBtn: 'مشاهده جایگزین‌ها',
    innPh: 'ماده موثره را بنویسید (Amoxicillin)…',
    noSubstitutesTitle: 'دوای معادل یافت نشد',
    noSubstitutesSub: 'فلتر را پاک کنید یا ماده دیگری انتخاب نمایید.',
  },
  ps: {
    pageTitle: 'درملتون',
    checkBarcodeBtn: 'بارکډ کتل',
    metricActive: 'فعالې ډلې',
    metricSoon: 'ژر ختمېدونکي',
    metricExpired: 'وخت تېر',
    tabFefo: 'په ګودام کې ډلې',
    tabInn: 'بدیل درمل (INN)',
    filterAll: 'ټول',
    filterValid: 'باوري',
    filterSoon: 'ژر',
    filterExpired: 'وخت تېر',
    searchBatchPh: 'د درملو، مادې یا بچ لټون…',
    colDrug: 'درمل',
    colInn: 'عمومي ماده',
    colBatch: 'بچ',
    colExpiry: 'پای نېټه',
    colStock: 'شتون',
    colPrice: 'بیه',
    colAction: 'کړنه',
    packUnit: 'پاکټ',
    onePack: '۱ پاکټ',
    oneBlister: '۱ پته',
    dispenseBtn: 'ورکول',
    dispensedPrefix: 'وسپارل شو',
    stockLeftLabel: 'پاتې شتون',
    outOfStock: 'نشته',
    blockedText: 'بند شوی',
    substitutesShortBtn: 'بدیلونه',
    expiredTag: 'وخت تېر',
    daysLeft: 'ورځې',
    afdaBlockedPrefix: 'د AFDA بندیز (۴۰۹)',
    noBatchesTitle: 'د درملو ډلې نشته',
    noBatchesSub: 'له پورته لیست څخه درملتون وټاکئ.',
    noFilteredTitle: 'هېڅ پایله ونه موندل شوه',
    noFilteredSub: 'لټون بدل کړئ یا فلټر پاک کړئ.',
    resetFilterBtn: 'فلټر پاکول',
    modalTitle: 'د بارکډ او INN بدیلونو کتنه',
    modalSubtitle: 'د پاکټ بارکډ وګورئ یا عمومي ماده وټاکئ',
    barcodeLabel: 'EAN-13 / GS1 بارکډ',
    barcodePh: '01089012345678911727031510AMX15D',
    checkBtn: 'کتل',
    presetValid: 'باوري ډله کتل',
    presetExpiredDemo: 'نمونه: وخت تېره ډله کتل',
    jumpInnLabel: 'د INN بدیلونو چټکه ټاکنه',
    scanValidPrefix: 'ډله باوري ده',
    openSubstitutesBtn: 'بدیلونه ښودل',
    innPh: 'عمومي نوم ولیکئ (Amoxicillin)…',
    noSubstitutesTitle: 'بدیل درمل ونه موندل شول',
    noSubstitutesSub: 'فلټر پاک کړئ یا بل نوم وټاکئ.',
  },
  en: {
    pageTitle: 'Pharmacy',
    checkBarcodeBtn: 'Verify Barcode',
    metricActive: 'Active Batches',
    metricSoon: 'Expiring Soon',
    metricExpired: 'Expired',
    tabFefo: 'Stock Batches',
    tabInn: 'INN Substitutes',
    filterAll: 'All',
    filterValid: 'Valid',
    filterSoon: 'Soon',
    filterExpired: 'Expired',
    searchBatchPh: 'Search medicine, INN, or batch…',
    colDrug: 'Medicine',
    colInn: 'Active Ingredient',
    colBatch: 'Batch',
    colExpiry: 'Expiry Date',
    colStock: 'Stock',
    colPrice: 'Price',
    colAction: 'Action',
    packUnit: 'pk',
    onePack: '1 pk',
    oneBlister: '1 blister',
    dispenseBtn: 'Dispense',
    dispensedPrefix: 'Dispensed',
    stockLeftLabel: 'Remaining',
    outOfStock: 'Out of stock',
    blockedText: 'Blocked',
    substitutesShortBtn: 'Substitutes',
    expiredTag: 'Expired',
    daysLeft: 'd',
    afdaBlockedPrefix: 'AFDA Block (409)',
    noBatchesTitle: 'No medicine batches',
    noBatchesSub: 'Choose a pharmacy store from the top store selector.',
    noFilteredTitle: 'No matching batches',
    noFilteredSub: 'Adjust your search query or clear the status filter.',
    resetFilterBtn: 'Reset filter',
    modalTitle: 'Barcode & INN Substitute Lookup',
    modalSubtitle: 'Verify a pack barcode or jump straight to generic INN alternatives',
    barcodeLabel: 'EAN-13 / GS1 Barcode',
    barcodePh: '01089012345678911727031510AMX15D',
    checkBtn: 'Verify',
    presetValid: 'Verify Valid Batch',
    presetExpiredDemo: 'Demo: check expired batch',
    jumpInnLabel: 'Quick Jump to INN Substitutes',
    scanValidPrefix: 'Batch cleared',
    openSubstitutesBtn: 'View Substitutes',
    innPh: 'Enter INN generic (Amoxicillin, Paracetamol)…',
    noSubstitutesTitle: 'No substitutes found',
    noSubstitutesSub: 'Clear the filter or pick another active ingredient.',
  },
};

const CODE_PILL_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 8px',
  borderRadius: 6,
  background: 'var(--surface-subtle, #F3F4F7)',
  border: '1px solid var(--line-subtle, #EEF0F4)',
  color: 'var(--ink, #111318)',
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: '12.5px',
  fontWeight: 500,
  lineHeight: 1.4,
  fontVariantNumeric: 'tabular-nums',
};

const MONO_TEXT_STYLE = {
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: '12.5px',
  fontWeight: 500,
  color: 'var(--ink-secondary, #3B3F4A)',
  fontVariantNumeric: 'tabular-nums',
};

const HEADER_BTN_STYLE = {
  minHeight: 38,
  height: 38,
  paddingBlock: 0,
};

const TOOLBAR_STYLE = {
  padding: '16px 20px',
  gap: 12,
  alignItems: 'center',
};

const SEARCH_BOX_STYLE = {
  minHeight: 38,
  height: 38,
  minWidth: 'min(100%, 300px)',
  maxWidth: 380,
  flex: '1 1 300px',
};

const TABS_TRACK_STYLE = {
  minHeight: 38,
  padding: 3,
  alignItems: 'center',
};

const TAB_BTN_STYLE = {
  minHeight: 30,
  padding: '4px 12px',
};

const ROW_ACTIONS_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 8,
};

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function fmtCount(val, lang) {
  const s = String(val ?? 0);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(s) : s;
}

function formatQty(val, lang) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return fmtCount(0, lang);
  const rounded = Math.round(num * 100) / 100;
  const str = String(rounded);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(str) : str;
}

export function PharmacyAfdaPanel({
  lang,
  dir,
  t,
  activeStoreId,
  onReloadStoreData,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = PHARMACY_UI[lang] || PHARMACY_UI.ru;

  const [fefoData, setFefoData] = useState({ batches: [], expired_batches: [] });
  const [mainTab, setMainTab] = useState('fefo');
  const [bucketFilter, setBucketFilter] = useState('all');
  const [batchSearch, setBatchSearch] = useState('');
  const [innQuery, setInnQuery] = useState('');
  const [substitutes, setSubstitutes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [blockedError, setBlockedError] = useState('');
  const [successNote, setSuccessNote] = useState('');
  const [dispensingKey, setDispensingKey] = useState('');

  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanModalResult, setScanModalResult] = useState(null);
  const [scanBusy, setScanBusy] = useState(false);

  const validPreset = useMemo(() => {
    const firstValid = fefoData.batches.find((b) => b.gs1_code);
    return {
      code: firstValid?.gs1_code || '01089012345678911727031510AMX15D',
      batchNo: firstValid?.batch_no || 'AMX15D',
    };
  }, [fefoData.batches]);

  const expiredPreset = useMemo(() => {
    const firstExpired = fefoData.expired_batches.find((b) => b.gs1_code);
    return {
      code: firstExpired?.gs1_code || '01089012345678921725100110EXP99',
      batchNo: firstExpired?.batch_no || 'EXP99',
    };
  }, [fefoData.expired_batches]);

  const loadPharmacy = async (inn = innQuery) => {
    setLoading(true);
    try {
      const [fefoRes, subRes] = await Promise.all([
        apiFetch(`/api/pos/pharmacy/fefo?store_id=${activeStoreId}`),
        apiFetch(`/api/pos/pharmacy/substitutes?store_id=${activeStoreId}&inn=${encodeURIComponent(inn)}`),
      ]);
      const nextFefo = {
        batches: fefoRes?.batches || [],
        expired_batches: fefoRes?.expired_batches || [],
      };
      const nextSubs = subRes?.substitutes || [];
      setFefoData(nextFefo);
      setSubstitutes(nextSubs);
      return { fefo: nextFefo, substitutes: nextSubs };
    } catch (err) {
      setBlockedError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPharmacy('');
  }, [activeStoreId]);

  const handleInnSearch = async (nextInn) => {
    setInnQuery(nextInn);
    setMainTab('inn');
    try {
      const subRes = await apiFetch(
        `/api/pos/pharmacy/substitutes?store_id=${activeStoreId}&inn=${encodeURIComponent(nextInn)}`
      );
      setSubstitutes(subRes?.substitutes || []);
    } catch (err) {
      setBlockedError(err.message);
    }
  };

  const handleQuickDispense = async (batchOrProd, saleUnit = 'pack') => {
    setBlockedError('');
    setSuccessNote('');
    const isBatch = Boolean(batchOrProd.batch_no);
    const busyKey = `${isBatch ? `b-${batchOrProd.id}` : `p-${batchOrProd.id}`}-${saleUnit}`;
    setDispensingKey(busyKey);
    try {
      const res = await apiFetch('/api/pos/checkout', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          sale_channel: 'pos',
          items: [
            {
              product_id: isBatch ? batchOrProd.product_id : batchOrProd.id,
              qty: 1,
              sale_unit: saleUnit,
              batch_no: isBatch ? batchOrProd.batch_no : undefined,
              gs1_code: isBatch ? batchOrProd.gs1_code : undefined,
            },
          ],
          payments: {},
        },
      });
      playScannerBeep('cash');
      const [fresh] = await Promise.all([loadPharmacy(innQuery), onReloadStoreData?.()]);

      const drugName = pickLocalized(batchOrProd, 'name', lang) || batchOrProd.name_ru || '';
      const unitLabel = saleUnit === 'blister' ? ui.oneBlister : ui.onePack;
      const metaParts = [isBatch ? batchOrProd.batch_no : null, unitLabel].filter(Boolean).join(', ');

      let remainingQty = null;
      if (fresh) {
        if (isBatch) {
          const updatedBatch = fresh.fefo.batches.find(
            (b) => b.id === batchOrProd.id || b.batch_no === batchOrProd.batch_no
          );
          remainingQty = updatedBatch ? updatedBatch.qty_packs : 0;
        } else {
          const updatedSub = fresh.substitutes.find((s) => s.id === batchOrProd.id);
          if (updatedSub) remainingQty = updatedSub.stock_qty;
        }
      }

      const stockSuffix =
        remainingQty !== null
          ? ` · ${ui.stockLeftLabel}: ${formatQty(remainingQty, lang)} ${ui.packUnit}`
          : '';
      setSuccessNote(
        `${ui.dispensedPrefix}: ${drugName} (${metaParts}) · ${res.receipt.receipt_no} · ${formatAfn(
          res.receipt.total_afn,
          lang
        )}${stockSuffix}`
      );
    } catch (err) {
      playScannerBeep('expired');
      setBlockedError(err.message);
    } finally {
      setDispensingKey('');
    }
  };

  const runModalScan = async (rawCode) => {
    const cleanCode = normalizeDigits(rawCode).trim();
    if (!cleanCode) return;
    setScanBusy(true);
    setScanModalResult(null);
    try {
      const res = await apiFetch('/api/pos/scan', {
        method: 'POST',
        body: { store_id: activeStoreId || 3, code: cleanCode },
      });
      if (res?.blocked_expired) {
        playScannerBeep('expired');
        const msg = res.message || `${pt('expiredDefaultMsg')} (${res.batch_no || ''})`;
        setBlockedError(msg);
        setScanModalResult({ tone: 'error', text: msg, inn: res.product?.inn_generic || '' });
      } else {
        playScannerBeep('ok');
        const prodName = res?.product ? pickLocalized(res.product, 'name', lang) : cleanCode;
        const batchInfo = res?.batch_no || res?.fefo_batch?.batch_no || 'FEFO';
        const expInfo = res?.expiry_date || res?.fefo_batch?.expiry_date || '';
        setScanModalResult({
          tone: 'success',
          text: `${ui.scanValidPrefix}: ${prodName} · ${batchInfo}${expInfo ? ` (${expInfo})` : ''}`,
          inn: res?.product?.inn_generic || '',
        });
      }
    } catch (err) {
      playScannerBeep('expired');
      setBlockedError(err.message);
      setScanModalResult({ tone: 'error', text: err.message, inn: '' });
    } finally {
      setScanBusy(false);
    }
  };

  const handleModalScan = async (e) => {
    e?.preventDefault();
    await runModalScan(barcodeInput);
  };

  const allBatches = useMemo(
    () => [...fefoData.expired_batches, ...fefoData.batches],
    [fefoData]
  );

  const expiringSoonCount = useMemo(
    () => fefoData.batches.filter((b) => b.bucket === '30d' || b.bucket === '60d').length,
    [fefoData.batches]
  );

  const visibleBatches = useMemo(() => {
    const q = normalizeDigits(batchSearch).trim().toLowerCase();
    return allBatches.filter((b) => {
      if (bucketFilter === 'valid' && b.is_expired) return false;
      if (bucketFilter === 'soon' && (b.is_expired || b.days_to_expiry > 60)) return false;
      if (bucketFilter === 'expired' && !b.is_expired) return false;
      if (q) {
        const hay = [
          b.name_ru,
          b.name_fa,
          b.name_ps,
          b.name_en,
          b.inn_generic,
          b.batch_no,
          b.afda_reg_no,
          b.gs1_code,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allBatches, bucketFilter, batchSearch]);

  return (
    <div className="overview-page" style={{ display: 'grid', gap: 20, minWidth: 0 }}>
      <section
        className="page-intro"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px 16px',
          marginBottom: 0,
        }}
      >
        <h1 style={{ margin: 0, lineHeight: 1.2 }}>{ui.pageTitle}</h1>
        <div className="toolbar-actions" style={{ flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="button primary"
            style={HEADER_BTN_STYLE}
            onClick={() => {
              setBarcodeInput(validPreset.code);
              setScanModalOpen(true);
              setScanModalResult(null);
            }}
          >
            {ui.checkBarcodeBtn}
          </button>
        </div>
      </section>

      {blockedError && (
        <div
          className="notice error"
          role="alert"
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <strong>{ui.afdaBlockedPrefix}:</strong> {blockedError}
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={() => setBlockedError('')}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
      )}

      {successNote && (
        <div
          className="notice success"
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{successNote}</span>
          <button
            type="button"
            className="icon-button"
            onClick={() => setSuccessNote('')}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
      )}

      <div className="metric-ledger" style={{ marginBottom: 0 }}>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(fefoData.batches.length, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricActive}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(expiringSoonCount, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricSoon}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(fefoData.expired_batches.length, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricExpired}
            </span>
          </div>
        </div>
      </div>

      <section className="data-panel">
        <div
          className="panel-heading"
          style={{ padding: '16px 20px', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}
        >
          <div
            className="workspace-tabs"
            role="tablist"
            aria-label={ui.pageTitle}
            style={TABS_TRACK_STYLE}
          >
            <button
              type="button"
              role="tab"
              style={TAB_BTN_STYLE}
              aria-selected={mainTab === 'fefo'}
              aria-current={mainTab === 'fefo' ? 'page' : undefined}
              className={mainTab === 'fefo' ? 'is-active' : ''}
              onClick={() => setMainTab('fefo')}
            >
              {ui.tabFefo}
            </button>
            <button
              type="button"
              role="tab"
              style={TAB_BTN_STYLE}
              aria-selected={mainTab === 'inn'}
              aria-current={mainTab === 'inn' ? 'page' : undefined}
              className={mainTab === 'inn' ? 'is-active' : ''}
              onClick={() => setMainTab('inn')}
            >
              {ui.tabInn}
            </button>
          </div>

          <button
            type="button"
            className="button secondary"
            style={HEADER_BTN_STYLE}
            onClick={() => loadPharmacy(innQuery)}
            disabled={loading}
          >
            {t('common.refresh')}
          </button>
        </div>

        {mainTab === 'fefo' ? (
          <>
            <div className="data-toolbar" style={TOOLBAR_STYLE}>
              <label className="search-box" style={SEARCH_BOX_STYLE}>
                <SearchIcon />
                <input
                  type="search"
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  placeholder={ui.searchBatchPh}
                  aria-label={ui.searchBatchPh}
                />
              </label>
              <div
                className="workspace-tabs"
                role="tablist"
                aria-label={ui.tabFefo}
                style={TABS_TRACK_STYLE}
              >
                {[
                  { id: 'all', label: ui.filterAll },
                  { id: 'valid', label: ui.filterValid },
                  { id: 'soon', label: ui.filterSoon },
                  { id: 'expired', label: ui.filterExpired },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    style={TAB_BTN_STYLE}
                    aria-selected={bucketFilter === f.id}
                    aria-current={bucketFilter === f.id ? 'page' : undefined}
                    className={bucketFilter === f.id ? 'is-active' : ''}
                    onClick={() => setBucketFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleBatches.length === 0 ? (
              <EmptyState
                title={allBatches.length === 0 ? ui.noBatchesTitle : ui.noFilteredTitle}
                subtitle={allBatches.length === 0 ? ui.noBatchesSub : ui.noFilteredSub}
                action={
                  allBatches.length > 0 ? (
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => {
                        setBatchSearch('');
                        setBucketFilter('all');
                      }}
                    >
                      {ui.resetFilterBtn}
                    </button>
                  ) : null
                }
              />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{ui.colDrug}</th>
                      <th>{ui.colInn}</th>
                      <th>{ui.colBatch}</th>
                      <th>{ui.colExpiry}</th>
                      <th className="right number-value">{ui.colStock}</th>
                      <th className="right" style={{ textAlign: 'end' }}>
                        {ui.colAction}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleBatches.map((b) => {
                      const tone =
                        b.is_expired || b.bucket === 'expired'
                          ? 'danger'
                          : b.bucket === '30d' || b.bucket === '60d'
                          ? 'saffron'
                          : 'emerald';
                      const statusLabel =
                        b.days_to_expiry < 0
                          ? ui.expiredTag
                          : `${fmtCount(b.days_to_expiry, lang)} ${ui.daysLeft}`;
                      const depleted = Number(b.qty_packs || 0) <= 0;
                      const blisterBusy = dispensingKey === `b-${b.id}-blister`;
                      const packBusy = dispensingKey === `b-${b.id}-pack`;

                      return (
                        <tr key={b.id}>
                          <td title={b.afda_reg_no || undefined}>
                            <strong>{pickLocalized(b, 'name', lang)}</strong>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => handleInnSearch(b.inn_generic || '')}
                            >
                              <span dir="ltr">{b.inn_generic}</span>
                            </button>
                          </td>
                          <td>
                            <code dir="ltr" style={CODE_PILL_STYLE}>
                              {b.batch_no}
                            </code>
                          </td>
                          <td>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span dir="ltr" style={MONO_TEXT_STYLE}>
                                {b.expiry_date}
                              </span>
                              <Badge tone={tone}>{statusLabel}</Badge>
                            </span>
                          </td>
                          <td className="right number-value">
                            {formatQty(b.qty_packs, lang)} {ui.packUnit}
                          </td>
                          <td className="right" style={{ textAlign: 'end' }}>
                            <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                              {b.is_expired ? (
                                <>
                                  <Badge tone="danger">{ui.blockedText}</Badge>
                                  {b.inn_generic && (
                                    <button
                                      type="button"
                                      className="button secondary small"
                                      onClick={() => handleInnSearch(b.inn_generic)}
                                    >
                                      {ui.substitutesShortBtn}
                                    </button>
                                  )}
                                </>
                              ) : depleted ? (
                                <Badge tone="neutral">{ui.outOfStock}</Badge>
                              ) : (
                                <>
                                  {b.blisters_per_pack > 1 && (
                                    <button
                                      type="button"
                                      className="button secondary small"
                                      disabled={Boolean(dispensingKey)}
                                      onClick={() => handleQuickDispense(b, 'blister')}
                                    >
                                      {blisterBusy ? '…' : ui.oneBlister}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="button primary small"
                                    disabled={Boolean(dispensingKey)}
                                    onClick={() => handleQuickDispense(b, 'pack')}
                                  >
                                    {packBusy ? '…' : ui.dispenseBtn}
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="data-toolbar" style={TOOLBAR_STYLE}>
              <form
                className="search-box"
                style={SEARCH_BOX_STYLE}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleInnSearch(normalizeDigits(innQuery));
                }}
              >
                <SearchIcon />
                <input
                  type="search"
                  value={innQuery}
                  onChange={(e) => setInnQuery(e.target.value)}
                  placeholder={ui.innPh}
                  aria-label={ui.colInn}
                />
              </form>

              <div
                className="workspace-tabs"
                role="tablist"
                aria-label={ui.tabInn}
                style={TABS_TRACK_STYLE}
              >
                <button
                  type="button"
                  role="tab"
                  style={TAB_BTN_STYLE}
                  aria-selected={innQuery === ''}
                  aria-current={innQuery === '' ? 'page' : undefined}
                  className={innQuery === '' ? 'is-active' : ''}
                  onClick={() => handleInnSearch('')}
                >
                  {ui.filterAll}
                </button>
                {INN_CHIPS.map((inn) => {
                  const active = innQuery.toLowerCase() === inn.toLowerCase();
                  return (
                    <button
                      key={inn}
                      type="button"
                      role="tab"
                      style={TAB_BTN_STYLE}
                      aria-selected={active}
                      aria-current={active ? 'page' : undefined}
                      className={active ? 'is-active' : ''}
                      onClick={() => handleInnSearch(inn)}
                    >
                      <span dir="ltr">{inn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {substitutes.length === 0 ? (
              <EmptyState title={ui.noSubstitutesTitle} subtitle={ui.noSubstitutesSub} />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{ui.colDrug}</th>
                      <th>{ui.colInn}</th>
                      <th className="right number-value">{ui.colPrice}</th>
                      <th className="right number-value">{ui.colStock}</th>
                      <th className="right" style={{ textAlign: 'end' }}>
                        {ui.colAction}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {substitutes.map((s) => (
                      <tr key={s.id}>
                        <td title={s.afda_reg_no || undefined}>
                          <strong>{pickLocalized(s, 'name', lang)}</strong>
                        </td>
                        <td>
                          <span dir="ltr">{s.inn_generic}</span>
                          {s.dosage ? <span className="muted"> · {s.dosage}</span> : null}
                        </td>
                        <td className="right number-value">{formatAfn(s.price_afn, lang)}</td>
                        <td className="right number-value">
                          {formatQty(s.stock_qty, lang)} {ui.packUnit}
                        </td>
                        <td className="right" style={{ textAlign: 'end' }}>
                          <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                            {Number(s.stock_qty || 0) <= 0 ? (
                              <Badge tone="neutral">{ui.outOfStock}</Badge>
                            ) : (
                              <>
                                {s.blisters_per_pack > 1 && (
                                  <button
                                    type="button"
                                    className="button secondary small"
                                    disabled={Boolean(dispensingKey)}
                                    onClick={() => handleQuickDispense(s, 'blister')}
                                  >
                                    {dispensingKey === `p-${s.id}-blister` ? '…' : ui.oneBlister}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="button primary small"
                                  disabled={Boolean(dispensingKey)}
                                  onClick={() => handleQuickDispense(s, 'pack')}
                                >
                                  {dispensingKey === `p-${s.id}-pack` ? '…' : ui.dispenseBtn}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <Modal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        title={ui.modalTitle}
        subtitle={ui.modalSubtitle}
        dir={resolvedDir}
      >
        <form onSubmit={handleModalScan} style={{ display: 'grid', gap: 16 }}>
          <div className="field">
            <label htmlFor="pharmacy-barcode-input">{ui.barcodeLabel}</label>
            <input
              id="pharmacy-barcode-input"
              type="text"
              dir="ltr"
              style={{
                fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: '13px',
              }}
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder={ui.barcodePh}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="button secondary small"
              disabled={scanBusy}
              onClick={() => {
                setBarcodeInput(validPreset.code);
                runModalScan(validPreset.code);
              }}
            >
              <span>{ui.presetValid}</span>
              <code dir="ltr" style={CODE_PILL_STYLE}>
                {validPreset.batchNo}
              </code>
            </button>
            <button
              type="button"
              className="button secondary small"
              disabled={scanBusy}
              onClick={() => {
                setBarcodeInput(expiredPreset.code);
                runModalScan(expiredPreset.code);
              }}
            >
              <span>{ui.presetExpiredDemo}</span>
              <code dir="ltr" style={CODE_PILL_STYLE}>
                {expiredPreset.batchNo}
              </code>
            </button>
          </div>

          {scanModalResult && (
            <div
              className={`notice ${scanModalResult.tone === 'error' ? 'error' : 'success'}`}
              style={{
                margin: 0,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <span>{scanModalResult.text}</span>
              {scanModalResult.inn && (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setScanModalOpen(false);
                    handleInnSearch(scanModalResult.inn);
                  }}
                >
                  {ui.openSubstitutesBtn}
                </button>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gap: 8 }}>
            <span className="field-help">{ui.jumpInnLabel}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {INN_CHIPS.map((inn) => (
                <button
                  key={inn}
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setScanModalOpen(false);
                    handleInnSearch(inn);
                  }}
                >
                  <span dir="ltr">{inn}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setScanModalOpen(false)}
            >
              {t('common.close')}
            </button>
            <button type="submit" className="button primary" disabled={scanBusy}>
              {ui.checkBtn}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
