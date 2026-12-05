import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DropdownSelect,
  EmptyState,
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { ThermalReceiptModal } from './ThermalReceiptModal.jsx';
import { createPosT } from './posLocale.js';

const MONO_FONT = "var(--font-mono, 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)";
const EMPTY_STORES = [];
const EMPTY_CHANNELS = {};

const RECEIPTS_COPY = {
  ru: {
    rangeToday: 'Сегодня',
    range7d: '7 дней',
    range30d: '30 дней',
    rangeAll: 'Все',
    dateFromLabel: 'С',
    dateToLabel: 'По',
    storeLabel: 'Точка',
    allStores: 'Все точки',
    statusAll: 'Все',
    statusPaid: 'Оплачены',
    statusUnpaid: 'Не оплачены',
    statusFilterLabel: 'Статус оплаты',
    searchPh: 'Поиск по номеру чека, товару или клиенту…',
    sumReceipts: 'Чеков',
    sumTotal: 'Общая сумма',
    sumPaid: 'Оплачено',
    sumUnpaid: 'Не оплачено (долг)',
    sumFee: 'Комиссия за период',
    paidShort: 'оплач.',
    debtShort: 'долг',
    badgePaid: 'Оплачен',
    badgeUnpaid: 'Не оплачен · Насия',
    badgePartial: 'Частично оплачен',
    debtLabel: 'Долг',
    customerLabel: 'Клиент',
    commissionPrefix: 'Комиссия с покупки:',
    ruleWelcome: 'Приветственный пакет (500 чеков): 0 ؋',
    ruleMicro: 'Микрочек (< 50 ؋): 0.25 ؋',
    ruleStandard: 'Стандартный чек (≥ 50 ؋): 1.50 ؋',
    rulesTitle: 'Правила расчёта комиссии',
    rulesHint: 'Нажмите на чек для просмотра деталей и печати',
    rulesList: [
      {
        tier: 'welcome_free',
        title: 'Приветственный пакет (500 чеков)',
        fee: '0 ؋',
        desc: 'Первые 500 чеков для новой точки бесплатно',
      },
      {
        tier: 'micro_under_50',
        title: 'Микропокупка (< 50 ؋)',
        fee: '0.25 ؋',
        desc: 'Фиксированная микрокомиссия на мелкие чеки',
      },
      {
        tier: 'standard',
        title: 'Стандартный чек (≥ 50 ؋)',
        fee: '1.50 ؋',
        desc: 'Фиксированная комиссия с покупки независимо от суммы',
      },
    ],
    payCashAfn: 'Наличные',
    payCashUsd: 'USD',
    payHesab: 'HesabPay',
    payMpaisa: 'M-Paisa',
    payNasiya: 'Насия',
    moreItems: 'ещё',
    openReceipt: 'Открыть чек',
    loadingText: 'Загружаем чеки…',
    emptyTitle: 'Чеки не найдены',
    emptySub: 'Измените период, статус оплаты или поисковый запрос.',
    refreshBtn: 'Обновить',
  },
  en: {
    rangeToday: 'Today',
    range7d: '7 days',
    range30d: '30 days',
    rangeAll: 'All time',
    dateFromLabel: 'From',
    dateToLabel: 'To',
    storeLabel: 'Store',
    allStores: 'All stores',
    statusAll: 'All',
    statusPaid: 'Paid',
    statusUnpaid: 'Unpaid',
    statusFilterLabel: 'Payment status',
    searchPh: 'Search by receipt #, item, or customer…',
    sumReceipts: 'Receipts',
    sumTotal: 'Total amount',
    sumPaid: 'Paid',
    sumUnpaid: 'Unpaid (Debt)',
    sumFee: 'Period commission',
    paidShort: 'paid',
    debtShort: 'debt',
    badgePaid: 'Paid',
    badgeUnpaid: 'Unpaid · Credit',
    badgePartial: 'Partially paid',
    debtLabel: 'Debt',
    customerLabel: 'Customer',
    commissionPrefix: 'Purchase fee:',
    ruleWelcome: 'Welcome pack (500 receipts): 0 ؋',
    ruleMicro: 'Micro receipt (< 50 ؋): 0.25 ؋',
    ruleStandard: 'Standard receipt (≥ 50 ؋): 1.50 ؋',
    rulesTitle: 'Commission rules',
    rulesHint: 'Tap any receipt card to inspect items & print',
    rulesList: [
      {
        tier: 'welcome_free',
        title: 'Welcome pack (500 receipts)',
        fee: '0 ؋',
        desc: 'First 500 receipts for a new store are free',
      },
      {
        tier: 'micro_under_50',
        title: 'Micro purchase (< 50 ؋)',
        fee: '0.25 ؋',
        desc: 'Fixed micro-fee on small receipts',
      },
      {
        tier: 'standard',
        title: 'Standard receipt (≥ 50 ؋)',
        fee: '1.50 ؋',
        desc: 'Fixed purchase fee regardless of total amount',
      },
    ],
    payCashAfn: 'Cash',
    payCashUsd: 'USD',
    payHesab: 'HesabPay',
    payMpaisa: 'M-Paisa',
    payNasiya: 'Nasiya',
    moreItems: 'more',
    openReceipt: 'Open receipt',
    loadingText: 'Loading receipts…',
    emptyTitle: 'No receipts found',
    emptySub: 'Adjust the date range, payment status, or search query.',
    refreshBtn: 'Refresh',
  },
  fa: {
    rangeToday: 'امروز',
    range7d: '۷ روز',
    range30d: '۳۰ روز',
    rangeAll: 'همه وقت',
    dateFromLabel: 'از',
    dateToLabel: 'تا',
    storeLabel: 'شعبه',
    allStores: 'همه شعبه‌ها',
    statusAll: 'همه',
    statusPaid: 'پرداخت‌شده',
    statusUnpaid: 'پرداخت‌نشده',
    statusFilterLabel: 'وضعیت پرداخت',
    searchPh: 'جستجو بر اساس شماره بل، جنس یا مشتری…',
    sumReceipts: 'تعداد بل‌ها',
    sumTotal: 'مجموع کل',
    sumPaid: 'پرداخت‌شده',
    sumUnpaid: 'باقی‌مانده (قرض)',
    sumFee: 'کمیسیون دوره',
    paidShort: 'پرداخت',
    debtShort: 'قرض',
    badgePaid: 'پرداخت‌شده',
    badgeUnpaid: 'پرداخت‌نشده · نسیه',
    badgePartial: 'پرداخت جزئی',
    debtLabel: 'قرض',
    customerLabel: 'مشتری',
    commissionPrefix: 'کمیسیون خرید:',
    ruleWelcome: 'بسته خوش‌آمدگویی (۵۰۰ بل): ۰ ؋',
    ruleMicro: 'بل خرد (< ۵۰ ؋): ۰٫۲۵ ؋',
    ruleStandard: 'بل استاندارد (≥ ۵۰ ؋): ۱٫۵۰ ؋',
    rulesTitle: 'قوانین محاسبه کمیسیون',
    rulesHint: 'برای جزئیات کامل و چاپ روی کارت بل کلیک کنید',
    rulesList: [
      {
        tier: 'welcome_free',
        title: 'بسته خوش‌آمدگویی (۵۰۰ بل)',
        fee: '۰ ؋',
        desc: '۵۰۰ بل اول برای شعبه جدید رایگان است',
      },
      {
        tier: 'micro_under_50',
        title: 'خرید خرد (< ۵۰ ؋)',
        fee: '۰٫۲۵ ؋',
        desc: 'کمیسیون ثابت برای خریدهای کوچک',
      },
      {
        tier: 'standard',
        title: 'بل استاندارد (≥ ۵۰ ؋)',
        fee: '۱٫۵۰ ؋',
        desc: 'کمیسیون ثابت از هر خرید صرف‌نظر از مبلغ',
      },
    ],
    payCashAfn: 'نقدی',
    payCashUsd: 'دالر',
    payHesab: 'حساب‌پی',
    payMpaisa: 'ام‌پیسا',
    payNasiya: 'نسیه',
    moreItems: 'دیگر',
    openReceipt: 'نمایش بل',
    loadingText: 'در حال بارگذاری بل‌ها…',
    emptyTitle: 'بلی یافت نشد',
    emptySub: 'بازه زمانی، وضعیت پرداخت یا عبارت جستجو را تغییر دهید.',
    refreshBtn: 'تازه‌سازی',
  },
  ps: {
    rangeToday: 'نن',
    range7d: '۷ ورځې',
    range30d: '۳۰ ورځې',
    rangeAll: 'ټول وخت',
    dateFromLabel: 'له',
    dateToLabel: 'تر',
    storeLabel: 'هټۍ',
    allStores: 'ټولې هټۍ',
    statusAll: 'ټول',
    statusPaid: 'تادیه شوي',
    statusUnpaid: 'ناتادیه شوي',
    statusFilterLabel: 'د تادیې حالت',
    searchPh: 'د بل شمېرې، توکي یا پېرودونکي لټون…',
    sumReceipts: 'بلونه',
    sumTotal: 'ټوله اندازه',
    sumPaid: 'تادیه شوې',
    sumUnpaid: 'پاتې (پور)',
    sumFee: 'د دورې کمیسیون',
    paidShort: 'تادیه',
    debtShort: 'پور',
    badgePaid: 'تادیه شوی',
    badgeUnpaid: 'ناتادیه شوی · نسیه',
    badgePartial: 'نیمایي تادیه شوی',
    debtLabel: 'پور',
    customerLabel: 'پېرودونکی',
    commissionPrefix: 'د پېرود کمیسیون:',
    ruleWelcome: 'د هرکلي کڅوړه (۵۰۰ بلونه): ۰ ؋',
    ruleMicro: 'کوچنی بل (< ۵۰ ؋): ۰٫۲۵ ؋',
    ruleStandard: 'معیاري بل (≥ ۵۰ ؋): ۱٫۵۰ ؋',
    rulesTitle: 'د کمیسیون د محاسبې اصول',
    rulesHint: 'د بشپړ تفصیل او چاپ لپاره پر بل کلیک وکړئ',
    rulesList: [
      {
        tier: 'welcome_free',
        title: 'د هرکلي کڅوړه (۵۰۰ بلونه)',
        fee: '۰ ؋',
        desc: 'د نوې هټۍ لومړني ۵۰۰ بلونه وړیا دي',
      },
      {
        tier: 'micro_under_50',
        title: 'کوچنۍ پېرودنه (< ۵۰ ؋)',
        fee: '۰٫۲۵ ؋',
        desc: 'د کوچنیو بلونو لپاره ثابت کمیسیون',
      },
      {
        tier: 'standard',
        title: 'معیاري بل (≥ ۵۰ ؋)',
        fee: '۱٫۵۰ ؋',
        desc: 'پرته له مبلغ څخه ثابت د پېرود کمیسیون',
      },
    ],
    payCashAfn: 'نغدې',
    payCashUsd: 'ډالر',
    payHesab: 'حساب‌پې',
    payMpaisa: 'اېم‌پیسا',
    payNasiya: 'نسیه',
    moreItems: 'نور',
    openReceipt: 'بل کتل',
    loadingText: 'بلونه پورته کېږي…',
    emptyTitle: 'بل ونه موندل شو',
    emptySub: 'د وخت دوره، د تادیې حالت یا لټون بدل کړئ.',
    refreshBtn: 'بیا پورته کول',
  },
};

function getKabulTodayIso() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kabul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const d = new Date(Date.now() + 4.5 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

function shiftIsoDate(isoStr, deltaDays) {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatCount(n, lang) {
  const num = Math.round(Number(n ?? 0));
  const sep = lang === 'fa' || lang === 'ps' ? '٬' : ' ';
  const str = String(num).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(str) : str;
}

function formatQty(q, lang) {
  const num = Number(Number(q || 0).toFixed(2));
  const str = String(num);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(str) : str;
}

function parseReceiptItems(receipt) {
  if (Array.isArray(receipt?.items)) return receipt.items;
  if (typeof receipt?.items_json === 'string' && receipt.items_json) {
    try {
      const parsed = JSON.parse(receipt.items_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function getCommissionRuleText(receipt, lang, copy) {
  if (lang === 'ru' && receipt?.commission_rule_label) {
    return receipt.commission_rule_label;
  }
  const tier = String(receipt?.fee_tier || '').trim();
  const fee = Number(receipt?.fee_afn ?? 0);
  const total = Number(receipt?.total_afn ?? 0);
  if (tier === 'welcome_free' || fee <= 0) return copy.ruleWelcome;
  if (tier === 'micro_under_50' || (fee > 0 && fee < 1 && total < 50)) return copy.ruleMicro;
  return copy.ruleStandard;
}

function getPaymentStatusInfo(receipt, copy) {
  const total = Number(receipt?.total_afn ?? 0);
  const nasiya = Number(receipt?.nasiya_afn ?? 0);
  const rawStatus = String(receipt?.payment_status || '').toLowerCase();
  let status = rawStatus;
  if (!['paid', 'unpaid', 'partial'].includes(status)) {
    if (nasiya <= 0.01) status = 'paid';
    else if (nasiya >= total - 0.01) status = 'unpaid';
    else status = 'partial';
  }
  const unpaidAfn =
    receipt?.unpaid_afn !== undefined && receipt?.unpaid_afn !== null
      ? Number(receipt.unpaid_afn)
      : Math.max(0, nasiya);
  const paidAfn =
    receipt?.paid_afn !== undefined && receipt?.paid_afn !== null
      ? Number(receipt.paid_afn)
      : Math.max(0, total - unpaidAfn);

  if (status === 'unpaid') {
    return { status, label: copy.badgeUnpaid, tone: 'danger', unpaidAfn, paidAfn };
  }
  if (status === 'partial') {
    return { status, label: copy.badgePartial, tone: 'saffron', unpaidAfn, paidAfn };
  }
  return { status: 'paid', label: copy.badgePaid, tone: 'emerald', unpaidAfn: 0, paidAfn };
}

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export function CloudReceiptsTab({
  lang = 'ru',
  dir = 'ltr',
  t,
  currentUser,
  activeStoreId = 1,
  stores = EMPTY_STORES,
  isPhone = false,
  channels = EMPTY_CHANNELS,
  resolveStoreName,
}) {
  const copy = RECEIPTS_COPY[lang] || RECEIPTS_COPY.ru;
  const pt = createPosT(lang);
  const isOperator = currentUser?.role === 'operator';
  const showStorePicker = isOperator && stores.length > 1;

  const [storeFilter, setStoreFilter] = useState(() => String(activeStoreId || 1));
  const [rangePreset, setRangePreset] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [payStatus, setPayStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [receipts, setReceipts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  useEffect(() => {
    setStoreFilter(String(activeStoreId || 1));
  }, [activeStoreId]);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => clearTimeout(id);
  }, [search]);

  const applyRangePreset = (preset) => {
    const today = getKabulTodayIso();
    setRangePreset(preset);
    if (preset === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === '7d') {
      setDateFrom(shiftIsoDate(today, -6));
      setDateTo(today);
    } else if (preset === '30d') {
      setDateFrom(shiftIsoDate(today, -29));
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  };

  const handleDateChange = (which, val) => {
    setRangePreset('custom');
    if (which === 'from') setDateFrom(val);
    else setDateTo(val);
  };

  const fetchReceipts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (storeFilter && storeFilter !== 'all') {
        qs.set('store_id', String(storeFilter));
      }
      qs.set('date_from', dateFrom);
      qs.set('date_to', dateTo);
      qs.set('payment_status', payStatus);
      qs.set('q', debouncedSearch.trim());

      const res = await apiFetch(`/api/cloud/receipts?${qs.toString()}`);
      setReceipts(Array.isArray(res?.receipts) ? res.receipts : []);
      setSummary(res?.summary || res || null);
    } catch (err) {
      setError(err?.message || 'Error');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, dateFrom, dateTo, payStatus, debouncedSearch]);

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  const computedSummary = useMemo(() => {
    const fallback = receipts.reduce(
      (acc, r) => {
        const info = getPaymentStatusInfo(r, copy);
        const total = Number(r?.total_afn ?? 0);
        const fee = Number(r?.fee_afn ?? 0);
        acc.totalCount += 1;
        if (info.status === 'paid') acc.paidCount += 1;
        else acc.unpaidCount += 1;
        acc.totalAfn += total;
        acc.paidAfn += info.paidAfn;
        acc.unpaidAfn += info.unpaidAfn;
        acc.totalFeeAfn += fee;
        return acc;
      },
      { totalCount: 0, paidCount: 0, unpaidCount: 0, totalAfn: 0, paidAfn: 0, unpaidAfn: 0, totalFeeAfn: 0 }
    );

    const s = summary || {};
    return {
      totalCount: Number(s.total_count ?? s.receipts_count ?? s.count ?? fallback.totalCount),
      paidCount: Number(s.paid_count ?? fallback.paidCount),
      unpaidCount: Number(s.unpaid_count ?? fallback.unpaidCount),
      totalAfn: Number(s.total_sum_afn ?? s.total_afn ?? s.total_amount_afn ?? s.total_gmv_afn ?? fallback.totalAfn),
      paidAfn: Number(s.paid_sum_afn ?? s.paid_afn ?? s.total_paid_afn ?? fallback.paidAfn),
      unpaidAfn: Number(s.unpaid_sum_afn ?? s.unpaid_afn ?? s.total_unpaid_afn ?? fallback.unpaidAfn),
      totalFeeAfn: Number(s.total_fee_afn ?? s.fee_afn ?? fallback.totalFeeAfn),
    };
  }, [summary, receipts, copy]);

  const storeOptions = useMemo(() => {
    return [
      { value: 'all', label: copy.allStores },
      ...stores.map((s) => ({
        value: String(s.id),
        label: pickLocalized(s, 'name', lang) || s.name,
      })),
    ];
  }, [stores, copy.allStores, lang]);

  const selectedStoreForModal = useMemo(() => {
    if (!selectedReceipt) return stores[0] || null;
    return (
      stores.find((s) => Number(s.id) === Number(selectedReceipt.store_id)) ||
      stores.find((s) => Number(s.id) === Number(activeStoreId)) ||
      stores[0] ||
      null
    );
  }, [selectedReceipt, stores, activeStoreId]);

  const presetChips = [
    { key: 'today', label: copy.rangeToday },
    { key: '7d', label: copy.range7d },
    { key: '30d', label: copy.range30d },
    { key: 'all', label: copy.rangeAll },
  ];

  const getStoreLabel = (r) => {
    if (typeof resolveStoreName === 'function') {
      const resolved = resolveStoreName(r.store_id, r.store_name);
      if (resolved) return resolved;
    }
    const found = stores.find((s) => Number(s.id) === Number(r.store_id));
    if (found) return pickLocalized(found, 'name', lang) || found.name;
    return r.store_name || `#${r.store_id}`;
  };

  return (
    <div className="cloud-section" style={{ gap: 14, minWidth: 0 }}>
      {/* Filter Toolbar */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid #DCDAD4',
          borderRadius: 12,
          padding: isPhone ? 12 : 16,
          display: 'grid',
          gap: 12,
          minWidth: 0,
        }}
      >
        {/* Quick Range Chips */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={
              isPhone
                ? { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, width: '100%' }
                : { display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 }
            }
          >
            {presetChips.map((chip) => {
              const active = rangePreset === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => applyRangePreset(chip.key)}
                  aria-pressed={active}
                  style={{
                    minHeight: 40,
                    paddingInline: isPhone ? 6 : 14,
                    borderRadius: 8,
                    border: active ? '1px solid #0E0F12' : '1px solid #DCDAD4',
                    background: active ? '#0E0F12' : '#FFFFFF',
                    color: active ? '#FFFFFF' : '#0E0F12',
                    fontSize: isPhone ? 12 : 13,
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {showStorePicker && (
            <div style={{ minWidth: isPhone ? '100%' : 210 }}>
              <DropdownSelect
                ariaLabel={copy.storeLabel}
                size="md"
                value={String(storeFilter)}
                onChange={(e) => setStoreFilter(String(e?.target?.value ?? e?.value ?? 'all'))}
                options={storeOptions}
              />
            </div>
          )}
        </div>

        {/* Date From / Date To + Search */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPhone
              ? 'repeat(2, minmax(0, 1fr))'
              : 'minmax(150px, 180px) minmax(150px, 180px) minmax(0, 1fr)',
            gap: 10,
            alignItems: 'end',
          }}
        >
          <label className="field" style={{ margin: 0, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: '#5A5E66', fontWeight: 500 }}>{copy.dateFromLabel}</span>
            <input
              type="date"
              dir="ltr"
              data-testid="receipts-date-from"
              value={dateFrom}
              onChange={(e) => handleDateChange('from', e.target.value)}
              style={{
                minHeight: 44,
                height: 44,
                fontSize: isPhone ? 16 : 13,
                fontFamily: MONO_FONT,
                border: '1px solid #DCDAD4',
                background: '#FFFFFF',
                color: '#0E0F12',
                borderRadius: 8,
                paddingInline: 10,
              }}
            />
          </label>

          <label className="field" style={{ margin: 0, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: '#5A5E66', fontWeight: 500 }}>{copy.dateToLabel}</span>
            <input
              type="date"
              dir="ltr"
              data-testid="receipts-date-to"
              value={dateTo}
              onChange={(e) => handleDateChange('to', e.target.value)}
              style={{
                minHeight: 44,
                height: 44,
                fontSize: isPhone ? 16 : 13,
                fontFamily: MONO_FONT,
                border: '1px solid #DCDAD4',
                background: '#FFFFFF',
                color: '#0E0F12',
                borderRadius: 8,
                paddingInline: 10,
              }}
            />
          </label>

          <label
            className="search-box cloud-search"
            aria-label={t('common.search')}
            style={{
              gridColumn: isPhone ? '1 / -1' : undefined,
              minHeight: 44,
              border: '1px solid #DCDAD4',
              background: '#FFFFFF',
              borderRadius: 8,
              margin: 0,
            }}
          >
            <SearchIcon />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.searchPh}
              style={{
                minHeight: 44,
                height: 44,
                fontSize: isPhone ? 16 : 13,
                color: '#0E0F12',
              }}
            />
          </label>
        </div>

        {/* Payment Status Segmented Filter */}
        <div data-testid="receipts-status-filter" style={{ minWidth: 0 }}>
          <Segmented
            ariaLabel={copy.statusFilterLabel}
            value={payStatus}
            onChange={setPayStatus}
            options={[
              { value: 'all', label: copy.statusAll },
              { value: 'paid', label: copy.statusPaid },
              { value: 'unpaid', label: copy.statusUnpaid },
            ]}
          />
        </div>
      </section>

      {error && (
        <div className="notice error cloud-notice" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="button secondary small"
            style={{ minHeight: 44 }}
            onClick={fetchReceipts}
          >
            {copy.refreshBtn}
          </button>
        </div>
      )}

      {/* Compact Summary Strip */}
      <StatStrip
        className="stat-strip--grid2"
        label={copy.sumReceipts}
        items={[
          {
            key: 'count',
            label: copy.sumReceipts,
            value: formatCount(computedSummary.totalCount, lang),
            sub: `${formatCount(computedSummary.paidCount, lang)} ${copy.paidShort} · ${formatCount(computedSummary.unpaidCount, lang)} ${copy.debtShort}`,
          },
          {
            key: 'total',
            label: copy.sumTotal,
            value: formatAfn(computedSummary.totalAfn, lang),
          },
          {
            key: 'paid',
            label: copy.sumPaid,
            value: formatAfn(computedSummary.paidAfn, lang),
            tone: 'success',
          },
          {
            key: 'unpaid',
            label: copy.sumUnpaid,
            value: formatAfn(computedSummary.unpaidAfn, lang),
            tone: computedSummary.unpaidAfn > 0 ? 'danger' : 'default',
          },
          {
            key: 'fee',
            label: copy.sumFee,
            value: formatAfn(computedSummary.totalFeeAfn, lang),
            tone: 'accent',
          },
        ]}
      />

      {/* Collapsible Commission Rules Note */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid #DCDAD4',
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          onClick={() => setRulesOpen((prev) => !prev)}
          aria-expanded={rulesOpen}
          style={{
            width: '100%',
            minHeight: 44,
            padding: '10px 14px',
            background: '#FFFFFF',
            border: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            cursor: 'pointer',
            color: '#0E0F12',
            textAlign: 'start',
          }}
        >
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', minWidth: 0 }}>
            <strong style={{ fontSize: 13.5, fontWeight: 600 }}>{copy.rulesTitle}</strong>
            <span style={{ fontSize: 12, color: '#5A5E66' }}>{copy.rulesHint}</span>
          </span>
          <span
            dir="ltr"
            aria-hidden="true"
            style={{
              fontFamily: MONO_FONT,
              fontSize: 12,
              color: '#B23E25',
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {rulesOpen ? '−' : '0 / 0.25 / 1.50 ؋ +'}
          </span>
        </button>

        {rulesOpen && (
          <div
            style={{
              borderTop: '1px solid #E7E5DF',
              padding: '12px 14px',
              display: 'grid',
              gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))',
              gap: 10,
              background: '#F7F6F4',
            }}
          >
            {copy.rulesList.map((rule) => (
              <div
                key={rule.tier}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #DCDAD4',
                  borderRadius: 10,
                  padding: '10px 12px',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <strong style={{ fontSize: 13, color: '#0E0F12' }}>{rule.title}</strong>
                  <span
                    dir="ltr"
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 13,
                      fontWeight: 700,
                      color: rule.tier === 'welcome_free' ? '#165B3E' : '#B23E25',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {rule.fee}
                  </span>
                </div>
                <span style={{ fontSize: 12, color: '#5A5E66', lineHeight: 1.4 }}>{rule.desc}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Receipt Cards Grid */}
      {loading && receipts.length === 0 ? (
        <div className="data-panel loading-panel">{copy.loadingText}</div>
      ) : receipts.length === 0 ? (
        <EmptyState compact title={copy.emptyTitle} subtitle={copy.emptySub} />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(330px, 1fr))',
            gap: 12,
            minWidth: 0,
          }}
        >
          {receipts.map((r) => {
            const payInfo = getPaymentStatusInfo(r, copy);
            const items = parseReceiptItems(r);
            const previewItems = items.slice(0, 3);
            const extraCount = Math.max(0, items.length - previewItems.length);
            const feeVal = Number(r?.fee_afn ?? 0);
            const ruleLabel = getCommissionRuleText(r, lang, copy);

            const channelTags = [];
            if (Number(r.cash_afn) > 0) channelTags.push(`${copy.payCashAfn} ${formatAfn(r.cash_afn, lang)}`);
            if (Number(r.cash_usd) > 0) channelTags.push(`${copy.payCashUsd} $${r.cash_usd}`);
            if (Number(r.hesabpay_afn) > 0) channelTags.push(`${copy.payHesab} ${formatAfn(r.hesabpay_afn, lang)}`);
            if (Number(r.mpaisa_afn) > 0) channelTags.push(`${copy.payMpaisa} ${formatAfn(r.mpaisa_afn, lang)}`);
            if (Number(r.nasiya_afn) > 0) channelTags.push(`${copy.payNasiya} ${formatAfn(r.nasiya_afn, lang)}`);

            return (
              <article
                key={r.id || r.receipt_no}
                data-testid="cloud-receipt-card"
                role="button"
                tabIndex={0}
                onClick={() => setSelectedReceipt(r)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedReceipt(r);
                  }
                }}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #DCDAD4',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  minWidth: 0,
                  cursor: 'pointer',
                  textAlign: 'start',
                  boxShadow: '0 1px 2px rgba(14, 15, 18, 0.04)',
                  transition: 'border-color 0.14s ease, box-shadow 0.14s ease',
                }}
              >
                {/* Header: Receipt #, Date, Store, Status Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                    <span
                      dir="ltr"
                      style={{
                        display: 'inline-flex',
                        width: 'fit-content',
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: '#F0EFEA',
                        border: '1px solid #DCDAD4',
                        color: '#0E0F12',
                        fontFamily: MONO_FONT,
                        fontSize: 12.5,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {r.receipt_no}
                    </span>
                    <span style={{ fontSize: 12, color: '#5A5E66', lineHeight: 1.35 }}>
                      {formatDualDate(r.created_at, lang)}
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 500, color: '#0E0F12' }}>
                      {getStoreLabel(r)}
                    </span>
                  </div>
                  <div style={{ flexShrink: 0 }}>
                    <Badge tone={payInfo.tone}>{payInfo.label}</Badge>
                  </div>
                </div>

                {/* Amount Row */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 8,
                    paddingTop: 4,
                  }}
                >
                  <strong
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 21,
                      fontWeight: 700,
                      color: '#0E0F12',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatAfn(r.total_afn, lang)}
                  </strong>

                  {payInfo.unpaidAfn > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                      <span
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: '#B23E25',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {copy.debtLabel}: {formatAfn(payInfo.unpaidAfn, lang)}
                      </span>
                      {r.nasiya_customer_name && (
                        <span style={{ fontSize: 12, color: '#5A5E66' }}>
                          {copy.customerLabel}: {r.nasiya_customer_name}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Explicit Commission Block */}
                <div
                  data-testid="receipt-card-commission"
                  style={{
                    background: '#F7F6F4',
                    border: '1px solid #DCDAD4',
                    borderRadius: 8,
                    padding: '8px 10px',
                    display: 'grid',
                    gap: 3,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: '#0E0F12' }}>
                      {copy.commissionPrefix}
                    </span>
                    <strong
                      style={{
                        fontFamily: MONO_FONT,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: feeVal <= 0 ? '#165B3E' : '#B23E25',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatAfn(feeVal, lang)}
                    </strong>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#5A5E66', lineHeight: 1.35 }}>
                    {ruleLabel}
                  </div>
                </div>

                {/* Items Preview */}
                {previewItems.length > 0 && (
                  <div
                    style={{
                      borderTop: '1px solid #E7E5DF',
                      paddingTop: 10,
                      display: 'grid',
                      gap: 5,
                    }}
                  >
                    {previewItems.map((it, idx) => {
                      const itemName = pickLocalized(it, 'name', lang) || it.name_ru || it.name || '—';
                      const qty = formatQty(it.qty ?? 1, lang);
                      const lineTotal =
                        it.line_total_afn ??
                        Number(it.qty ?? 1) * Number(it.unit_price_afn ?? it.price_afn ?? 0);
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            gap: 8,
                            fontSize: 12.5,
                            color: '#0E0F12',
                          }}
                        >
                          <span
                            style={{
                              minWidth: 0,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {itemName} <span style={{ color: '#5A5E66' }}>× {qty}</span>
                          </span>
                          <span
                            style={{
                              fontFamily: MONO_FONT,
                              fontSize: 12,
                              fontWeight: 500,
                              color: '#5A5E66',
                              whiteSpace: 'nowrap',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formatAfn(lineTotal, lang)}
                          </span>
                        </div>
                      );
                    })}
                    {extraCount > 0 && (
                      <div style={{ fontSize: 11.5, color: '#5A5E66' }}>
                        +{formatCount(extraCount, lang)} {copy.moreItems}
                      </div>
                    )}
                  </div>
                )}

                {/* Payment Channels + Sale Channel */}
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 8,
                    borderTop: '1px solid #E7E5DF',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, minWidth: 0 }}>
                    {r.sale_channel && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: '#ECEBE6',
                          color: '#0E0F12',
                        }}
                      >
                        {channels[r.sale_channel] || r.sale_channel}
                      </span>
                    )}
                    {channelTags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: '#F7F6F4',
                          border: '1px solid #DCDAD4',
                          color: '#5A5E66',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#B23E25', whiteSpace: 'nowrap' }}>
                    {copy.openReceipt}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ThermalReceiptModal
        open={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        receipt={selectedReceipt}
        store={selectedStoreForModal}
        lang={lang}
        dir={dir}
        t={t}
      />
    </div>
  );
}
