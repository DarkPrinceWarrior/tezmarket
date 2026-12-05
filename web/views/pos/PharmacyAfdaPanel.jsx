import { useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  EmptyState,
  Modal,
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, PanelFilters, PanelHeader, useIsPhone } from './panelKit.jsx';
import { createPosT } from './posLocale.js';
import { ReorderView } from './ReorderView.jsx';
import { playScannerBeep } from './sound.js';

const INN_CHIPS = ['Amoxicillin', 'Paracetamol', 'Azithromycin', 'Omeprazole'];

const PHARMACY_UI = {
  ru: {
    pageTitle: 'Аптека',
    catalogTitle: 'Товары и заказы',
    checkBarcodeBtn: 'Проверить штрихкод',
    orderBtn: 'Заказать',
    metricActive: 'Активные партии',
    metricSoon: 'Скоро истекают',
    metricExpired: 'Просрочено',
    metricReorder: 'К заказу',
    metricAllItems: 'Всего товаров',
    metricInStock: 'В наличии',
    tabFefo: 'Партии',
    tabReorder: 'Заказ',
    tabInn: 'Замены',
    tabAllItems: 'Остатки',
    innExplain: 'Подбор замены по действующему веществу, если нужного препарата нет в наличии',
    filterAll: 'Все',
    filterValid: 'Годные',
    filterSoon: 'Скоро',
    filterExpired: 'Просрочка',
    searchBatchPh: 'Поиск препарата, вещества или партии…',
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
    substitutesShortBtn: 'Замены',
    expiredTag: 'Просрочена',
    daysLeft: 'дн.',
    afdaBlockedPrefix: 'Блокировка AFDA',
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
    catalogTitle: 'کالاها و سفارش',
    checkBarcodeBtn: 'بررسی بارکد',
    orderBtn: 'سفارش',
    metricActive: 'بچ‌های فعال',
    metricSoon: 'نزدیک انقضا',
    metricExpired: 'تاریخ‌گذشته',
    metricReorder: 'برای سفارش',
    metricAllItems: 'همه کالاها',
    metricInStock: 'موجود',
    tabFefo: 'بچ‌ها',
    tabReorder: 'سفارش',
    tabInn: 'جایگزین‌ها',
    tabAllItems: 'موجودی',
    innExplain: 'یافتن داروی جایگزین با همان ماده مؤثره در صورت نبودن موجودی',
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
    afdaBlockedPrefix: 'بندش AFDA',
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
    catalogTitle: 'توکي او سپارښت',
    checkBarcodeBtn: 'بارکډ کتل',
    orderBtn: 'سپارښت',
    metricActive: 'فعالې ډلې',
    metricSoon: 'ژر ختمېدونکي',
    metricExpired: 'وخت تېر',
    metricReorder: 'د سپارښت وړ',
    metricAllItems: 'ټول توکي',
    metricInStock: 'موجود',
    tabFefo: 'ډلې',
    tabReorder: 'سپارښت',
    tabInn: 'بدیل درمل',
    tabAllItems: 'شتون',
    innExplain: 'د هماغه اغېزمنې مادې سره بدیل درمل موندل کله چې مطلوب درمل نه وي',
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
    afdaBlockedPrefix: 'د AFDA بندیز',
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
    catalogTitle: 'Items & Reorder',
    checkBarcodeBtn: 'Verify Barcode',
    orderBtn: 'Order List',
    metricActive: 'Active Batches',
    metricSoon: 'Expiring Soon',
    metricExpired: 'Expired',
    metricReorder: 'To Order',
    metricAllItems: 'All Items',
    metricInStock: 'In Stock',
    tabFefo: 'Batches',
    tabReorder: 'Order',
    tabInn: 'Substitutes',
    tabAllItems: 'Stock',
    innExplain: 'Find alternative medicines with the same active ingredient when out of stock',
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
    afdaBlockedPrefix: 'AFDA Block',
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

const ROW_ACTIONS_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 8,
};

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
  activeStore,
  onReloadStoreData,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = PHARMACY_UI[lang] || PHARMACY_UI.ru;
  const isPharmacyStore = !activeStore?.store_type || activeStore.store_type === 'pharmacy';

  const [fefoData, setFefoData] = useState({ batches: [], expired_batches: [], low_stock_count: 0 });
  const [storeProducts, setStoreProducts] = useState([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [mainTab, setMainTab] = useState(() => (isPharmacyStore ? 'fefo' : 'reorder'));
  const [bucketFilter, setBucketFilter] = useState('all');
  const [batchSearch, setBatchSearch] = useState('');
  const [innQuery, setInnQuery] = useState('');
  const [substitutes, setSubstitutes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [blockedError, setBlockedError] = useState('');
  const [successNote, setSuccessNote] = useState('');
  const [dispensingKey, setDispensingKey] = useState('');
  const isPhone = useIsPhone();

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
      const [fefoRes, subRes, reorderRes] = await Promise.all([
        apiFetch(`/api/pos/pharmacy/fefo?store_id=${activeStoreId}`),
        apiFetch(`/api/pos/pharmacy/substitutes?store_id=${activeStoreId}&inn=${encodeURIComponent(inn)}`),
        apiFetch(`/api/pos/reorder?store_id=${activeStoreId}`),
      ]);
      const nextFefo = {
        batches: fefoRes?.batches || [],
        expired_batches: fefoRes?.expired_batches || [],
        low_stock_count: Number(reorderRes?.low_stock_count ?? fefoRes?.low_stock_count ?? 0),
      };
      const nextSubs = subRes?.substitutes || [];
      setFefoData(nextFefo);
      setLowStockCount(nextFefo.low_stock_count);
      setStoreProducts(reorderRes?.all_products || []);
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
    setMainTab(isPharmacyStore ? 'fefo' : 'reorder');
    loadPharmacy('');
  }, [activeStoreId, isPharmacyStore]);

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

  const expiryMeta = (b) => ({
    tone:
      b.is_expired || b.bucket === 'expired'
        ? 'danger'
        : b.bucket === '30d' || b.bucket === '60d'
          ? 'warning'
          : 'success',
    label: b.days_to_expiry < 0 ? ui.expiredTag : `${fmtCount(b.days_to_expiry, lang)} ${ui.daysLeft}`,
  });

  const dispenseButtons = (item, keyPrefix) => (
    <>
      {item.blisters_per_pack > 1 && (
        <button
          type="button"
          className="button secondary small"
          disabled={Boolean(dispensingKey)}
          onClick={() => handleQuickDispense(item, 'blister')}
        >
          {dispensingKey === `${keyPrefix}-${item.id}-blister` ? '…' : ui.oneBlister}
        </button>
      )}
      <button
        type="button"
        className="button primary small"
        disabled={Boolean(dispensingKey)}
        onClick={() => handleQuickDispense(item, 'pack')}
      >
        {dispensingKey === `${keyPrefix}-${item.id}-pack` ? '…' : ui.dispenseBtn}
      </button>
    </>
  );

  const batchActions = (b) => {
    if (b.is_expired) {
      return b.inn_generic ? (
        <button
          type="button"
          className="button secondary small"
          onClick={() => handleInnSearch(b.inn_generic)}
        >
          {ui.substitutesShortBtn}
        </button>
      ) : null;
    }
    if (Number(b.qty_packs || 0) <= 0) return null;
    return dispenseButtons(b, 'b');
  };

  const substituteActions = (s) =>
    Number(s.stock_qty || 0) <= 0 ? null : dispenseButtons(s, 'p');

  const innOptions = [
    { value: '', label: ui.filterAll },
    ...INN_CHIPS.map((inn) => ({ value: inn, label: inn })),
  ];
  const resetBatchFilters = () => {
    setBatchSearch('');
    setBucketFilter('all');
  };
  const activeShare = allBatches.length ? fefoData.batches.length / allBatches.length : 0;

  const nonPharmacyFiltered = useMemo(() => {
    const q = normalizeDigits(batchSearch).trim().toLowerCase();
    return storeProducts.filter((p) => {
      if (!q) return true;
      const hay = [p.name_ru, p.name_fa, p.name_ps, p.name_en, p.sku, p.barcode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [storeProducts, batchSearch]);

  const inStockCount = useMemo(
    () => storeProducts.filter((p) => Number(p.stock_qty || 0) > Number(p.min_stock_qty ?? 5)).length,
    [storeProducts]
  );

  return (
    <div className="overview-page pos-panel">
      <PanelHeader
        title={isPharmacyStore ? ui.pageTitle : ui.catalogTitle}
        hideTitleOnPhone
        onRefresh={() => loadPharmacy(innQuery)}
        refreshing={loading}
        refreshLabel={t('common.refresh')}
        primary={
          isPharmacyStore
            ? {
                label: ui.checkBarcodeBtn,
                onClick: () => {
                  setBarcodeInput(validPreset.code);
                  setScanModalOpen(true);
                  setScanModalResult(null);
                },
              }
            : {
                label: `${ui.orderBtn} (${fmtCount(lowStockCount, lang)})`,
                onClick: () => setMainTab('reorder'),
              }
        }
      />

      {blockedError && (
        <div className="notice error pos-feedback" role="alert">
          <span>
            <strong>{ui.afdaBlockedPrefix}:</strong> {blockedError}
          </span>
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
      <Feedback
        feedback={successNote ? { tone: 'success', text: successNote } : null}
        onClose={() => setSuccessNote('')}
        closeLabel={t('common.close')}
      />

      {isPharmacyStore ? (
        <>
          <StatStrip
            className="stat-strip--grid2"
            label={ui.pageTitle}
            items={[
              {
                key: 'active',
                label: ui.metricActive,
                value: fmtCount(fefoData.batches.length, lang),
                tone: 'success',
                progress: activeShare,
                active: mainTab === 'fefo' && (bucketFilter === 'all' || bucketFilter === 'valid'),
                onClick: () => {
                  setMainTab('fefo');
                  setBucketFilter('valid');
                },
              },
              {
                key: 'soon',
                label: ui.metricSoon,
                value: fmtCount(expiringSoonCount, lang),
                tone: 'warning',
                progress: fefoData.batches.length ? expiringSoonCount / fefoData.batches.length : 0,
                active: mainTab === 'fefo' && bucketFilter === 'soon',
                onClick: () => {
                  setMainTab('fefo');
                  setBucketFilter('soon');
                },
              },
              {
                key: 'expired',
                label: ui.metricExpired,
                value: fmtCount(fefoData.expired_batches.length, lang),
                tone: 'danger',
                progress: allBatches.length ? fefoData.expired_batches.length / allBatches.length : 0,
                active: mainTab === 'fefo' && bucketFilter === 'expired',
                onClick: () => {
                  setMainTab('fefo');
                  setBucketFilter('expired');
                },
              },
              {
                key: 'reorder',
                label: ui.metricReorder,
                value: fmtCount(lowStockCount, lang),
                tone: lowStockCount > 0 ? 'accent' : 'default',
                progress: storeProducts.length ? lowStockCount / storeProducts.length : 0,
                active: mainTab === 'reorder',
                onClick: () => setMainTab('reorder'),
              },
            ]}
          />

          <Segmented
            ariaLabel={ui.pageTitle}
            value={mainTab}
            onChange={setMainTab}
            options={[
              { value: 'fefo', label: ui.tabFefo, testId: 'pharmacy-tab-fefo' },
              { value: 'reorder', label: `${ui.tabReorder} (${fmtCount(lowStockCount, lang)})`, testId: 'pharmacy-tab-reorder' },
              { value: 'inn', label: ui.tabInn, testId: 'pharmacy-tab-substitutes' },
            ]}
          />
        </>
      ) : (
        <>
          <StatStrip
            className="stat-strip--grid2"
            label={ui.catalogTitle}
            items={[
              {
                key: 'reorder',
                label: ui.metricReorder,
                value: fmtCount(lowStockCount, lang),
                tone: lowStockCount > 0 ? 'accent' : 'default',
                progress: storeProducts.length ? lowStockCount / storeProducts.length : 0,
                active: mainTab === 'reorder',
                onClick: () => setMainTab('reorder'),
              },
              {
                key: 'all',
                label: ui.metricAllItems,
                value: fmtCount(storeProducts.length, lang),
                tone: 'default',
                progress: 1,
                active: mainTab === 'catalog',
                onClick: () => setMainTab('catalog'),
              },
              {
                key: 'instock',
                label: ui.metricInStock,
                value: fmtCount(inStockCount, lang),
                tone: 'success',
                progress: storeProducts.length ? inStockCount / storeProducts.length : 0,
                active: false,
                onClick: () => setMainTab('catalog'),
              },
            ]}
          />

          <Segmented
            ariaLabel={ui.catalogTitle}
            value={mainTab === 'catalog' ? 'catalog' : 'reorder'}
            onChange={setMainTab}
            options={[
              { value: 'reorder', label: `${ui.tabReorder} (${fmtCount(lowStockCount, lang)})`, testId: 'catalog-tab-reorder' },
              { value: 'catalog', label: ui.tabAllItems, testId: 'catalog-tab-stock' },
            ]}
          />
        </>
      )}

      {mainTab === 'reorder' ? (
        <ReorderView
          lang={lang}
          dir={resolvedDir}
          t={t}
          activeStoreId={activeStoreId}
          onCountChange={setLowStockCount}
          onReloadStoreData={onReloadStoreData}
        />
      ) : !isPharmacyStore ? (
        <>
          <input
            type="search"
            value={batchSearch}
            onChange={(e) => setBatchSearch(e.target.value)}
            placeholder={t('common.search', 'Поиск товара…')}
            style={{ width: '100%', minHeight: 44, paddingInline: 12, borderRadius: 8, border: '1px solid var(--line)', fontSize: 16 }}
          />
          <DataCardList label={ui.tabAllItems}>
            {nonPharmacyFiltered.map((p) => (
              <DataCard
                key={p.id}
                title={pickLocalized(p, 'name', lang)}
                subtitle={p.sku || p.barcode}
                status={{
                  label: p.is_low_stock ? ui.metricReorder : ui.metricInStock,
                  tone: p.is_low_stock ? 'danger' : 'success',
                }}
                amount={<bdi dir={resolvedDir}>{formatAfn(p.price_afn, lang)}</bdi>}
                facts={[
                  { label: ui.colStock, value: `${formatQty(p.stock_qty, lang)} ${t(`pos.unit.${p.unit}`, p.unit)}` },
                  { label: ui.metricReorder, value: `≤ ${formatQty(p.min_stock_qty, lang)}` },
                ]}
              />
            ))}
          </DataCardList>
        </>
      ) : mainTab === 'fefo' ? (
        <>
          <PanelFilters
            search={batchSearch}
            onSearch={setBatchSearch}
            placeholder={ui.searchBatchPh}
            ariaLabel={ui.tabFefo}
            value={bucketFilter}
            onChange={setBucketFilter}
            options={[
              { value: 'all', label: ui.filterAll },
              { value: 'valid', label: ui.filterValid },
              { value: 'soon', label: ui.filterSoon },
              { value: 'expired', label: ui.filterExpired },
            ]}
          />

          {visibleBatches.length === 0 ? (
            <EmptyState
              title={allBatches.length === 0 ? ui.noBatchesTitle : ui.noFilteredTitle}
              subtitle={allBatches.length === 0 ? ui.noBatchesSub : ui.noFilteredSub}
              action={
                allBatches.length > 0 ? (
                  <button type="button" className="button secondary small" onClick={resetBatchFilters}>
                    {ui.resetFilterBtn}
                  </button>
                ) : null
              }
            />
          ) : isPhone ? (
            <DataCardList label={ui.tabFefo}>
              {visibleBatches.map((b) => {
                const meta = expiryMeta(b);
                const depleted = Number(b.qty_packs || 0) <= 0;
                return (
                  <DataCard
                    key={b.id}
                    title={pickLocalized(b, 'name', lang)}
                    subtitle={b.inn_generic ? <span dir="ltr">{b.inn_generic}</span> : null}
                    status={
                      !b.is_expired && depleted
                        ? { tone: 'neutral', label: ui.outOfStock }
                        : { tone: meta.tone, label: meta.label }
                    }
                    amount={formatQty(b.qty_packs, lang)}
                    amountSub={ui.packUnit}
                    facts={[
                      { label: ui.colBatch, value: <Mono>{b.batch_no}</Mono> },
                      { label: ui.colExpiry, value: <Mono>{b.expiry_date}</Mono> },
                    ]}
                    actions={batchActions(b)}
                  />
                );
              })}
            </DataCardList>
          ) : (
            <section className="data-panel">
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
                      const meta = expiryMeta(b);
                      const depleted = Number(b.qty_packs || 0) <= 0;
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
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span dir="ltr" style={MONO_TEXT_STYLE}>
                                {b.expiry_date}
                              </span>
                              <Badge tone={meta.tone === 'warning' ? 'saffron' : meta.tone === 'danger' ? 'danger' : 'emerald'}>
                                {meta.label}
                              </Badge>
                            </span>
                          </td>
                          <td className="right number-value">
                            {formatQty(b.qty_packs, lang)} {ui.packUnit}
                          </td>
                          <td className="right" style={{ textAlign: 'end' }}>
                            <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                              {b.is_expired ? <Badge tone="danger">{ui.blockedText}</Badge> : null}
                              {!b.is_expired && depleted ? <Badge tone="neutral">{ui.outOfStock}</Badge> : null}
                              {batchActions(b)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>{ui.innExplain}</div>
          <PanelFilters
            search={innQuery}
            onSearch={setInnQuery}
            onSubmit={() => handleInnSearch(normalizeDigits(innQuery))}
            placeholder={ui.innPh}
            ariaLabel={ui.tabInn}
            value={INN_CHIPS.includes(innQuery) ? innQuery : ''}
            onChange={handleInnSearch}
            select={innOptions}
          />

          {substitutes.length === 0 ? (
            <EmptyState title={ui.noSubstitutesTitle} subtitle={ui.noSubstitutesSub} />
          ) : isPhone ? (
            <DataCardList label={ui.tabInn}>
              {substitutes.map((s) => {
                const out = Number(s.stock_qty || 0) <= 0;
                return (
                  <DataCard
                    key={s.id}
                    title={pickLocalized(s, 'name', lang)}
                    subtitle={
                      <>
                        <span dir="ltr">{s.inn_generic}</span>
                        {s.dosage ? ` · ${s.dosage}` : ''}
                      </>
                    }
                    status={out ? { tone: 'neutral', label: ui.outOfStock } : null}
                    amount={formatAfn(s.price_afn, lang)}
                    amountSub={`${formatQty(s.stock_qty, lang)} ${ui.packUnit}`}
                    actions={substituteActions(s)}
                  />
                );
              })}
            </DataCardList>
          ) : (
            <section className="data-panel">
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
                            {Number(s.stock_qty || 0) <= 0 ? <Badge tone="neutral">{ui.outOfStock}</Badge> : null}
                            {substituteActions(s)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <Modal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        title={ui.modalTitle}
        dir={resolvedDir}
        footer={
          <button type="submit" form="pharmacy-scan-form" className="button primary" disabled={scanBusy}>
            {ui.checkBtn}
          </button>
        }
      >
        <form id="pharmacy-scan-form" onSubmit={handleModalScan} className="pos-sheet-form">
          <div className="field">
            <label htmlFor="pharmacy-barcode-input">{ui.barcodeLabel}</label>
            <input
              id="pharmacy-barcode-input"
              type="text"
              dir="ltr"
              style={{ ...MONO_TEXT_STYLE, fontSize: 16 }}
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder={ui.barcodePh}
            />
          </div>

          <div className="pos-chip-row">
            <button
              type="button"
              className="button secondary small"
              disabled={scanBusy}
              onClick={() => {
                setBarcodeInput(validPreset.code);
                runModalScan(validPreset.code);
              }}
            >
              {ui.presetValid} · <Mono>{validPreset.batchNo}</Mono>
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
              {ui.presetExpiredDemo} · <Mono>{expiredPreset.batchNo}</Mono>
            </button>
          </div>

          {scanModalResult && (
            <div
              className={`notice pos-feedback ${scanModalResult.tone === 'error' ? 'error' : 'success'}`}
              role="status"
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
        </form>
      </Modal>
    </div>
  );
}
