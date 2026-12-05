import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  formatUsd,
  getAuthToken,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  EmptyState,
  PageHeader,
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { getNahiaName } from '../express/expressLocale.js';
import { CloudReceiptsTab } from './CloudReceiptsTab.jsx';
import { CloudWalletTab } from './CloudWalletTab.jsx';
import { createPosT } from './posLocale.js';

const MONO_FONT = "var(--font-mono, 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)";
const EMPTY_STORES = [];

const CHART_COLORS = {
  cobaltStart: 'var(--ink, #0E0F12)',
  cobalt: 'var(--ink, #0E0F12)',
  cobaltTrend: 'var(--brand-accent, #B23E25)',
  violet: 'var(--muted, #5A5E66)',
  sky: 'var(--ink, #0E0F12)',
  rose: 'var(--danger, #B5262C)',
  grid: 'var(--line-subtle, #E7E5DF)',
  baseline: 'var(--line, #DCDAD4)',
  track: 'var(--line-subtle, #E7E5DF)',
  tick: 'var(--muted, #5A5E66)',
  label: 'var(--ink, #0E0F12)',
  value: 'var(--ink, #0E0F12)',
};

const SCALE_PROJECTIONS = [
  { key: 's50', stores: 50, monthlyUsd: 4750, capexUsd: 1000 },
  { key: 's100', stores: 100, monthlyUsd: 9500, capexUsd: 2000 },
  { key: 's300', stores: 300, monthlyUsd: 28500, capexUsd: 6000 },
  { key: 's1000', stores: 1000, monthlyUsd: 95000, capexUsd: 20000 },
];

const CLOUD_COPY = {
  ru: {
    heroTitle: 'Аналитика',
    quarterLabel: 'Квартал',
    downloadExcelBtn: 'Отчёт ARD (.xlsx)',
    ledgerGmv: 'Общая выручка',
    ledgerFee: 'Комиссия платформы',
    ledgerReceiptsCount: 'Проведено чеков',
    ledgerStores: 'Точки',
    tabOverview: 'Обзор',
    tabReceipts: 'Чеки',
    tabWallets: 'Кошелёк',
    tabAudit: 'Аудит',
    tabTax: 'Налоги',
    chartSwitchLabel: 'График',
    chartTabPayback: 'Окупаемость',
    chartTabScale: 'Масштаб',
    compareTitle: 'Выручка по точкам',
    hashOkShort: 'Целостна',
    hashFailShort: 'Нарушена',
    auditViewReceipts: 'Чеки',
    auditViewVoids: 'Отмены',
    colBarcode: 'Штрихкод',
    crumbs: {
      overview: 'Обзор',
      receipts: 'Чеки',
      wallets: 'Кошелёк',
      audit: 'Аудит',
      tax: 'Налоги',
    },
    loadingText: 'Загружаем показатели…',
    blockedTitle: 'Доступ ограничен для роли Кассир / Покупатель',
    blockedSub: 'Выберите роль Оператор, Владелец или Полевой агент.',

    commissionRulesTitle: 'Правила расчёта комиссии',
    commissionRulesSub: 'Прозрачная поштучная тарификация без процента с оборота',
    commissionRulesFallback: [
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

    paybackChartTitle: 'Прогноз окупаемости точки (30 дней)',
    paybackChartSub: 'Модель: расчётная комиссия 1 подключённой точки (؋) против стартового порога $20',
    legendCommission: 'Расчётная комиссия',
    legendDeposit: 'Порог $20 (1 325 ؋)',
    dayPrefix: 'Д',
    scaleChartTitle: 'Потенциал масштабирования сети',
    scaleChartSub: 'Модель: прогноз ежемесячной выручки при росте числа точек',
    legendScaleRev: 'Прогноз выручки',
    legendScaleCapex: 'Стартовый капекс ($20)',
    stageNames: {
      s50: '50 точек',
      s100: '100 точек',
      s300: '300 точек',
      s1000: '1 000 точек',
    },
    perMonthSuffix: '/ мес',

    onlineLabel: 'В сети',
    offlineLabel: 'Офлайн',

    verifyShaBtn: 'Проверить цепь SHA-256',
    hashVerifiedOk: 'Цепь SHA-256 целостна',
    hashVerifiedFail: 'Нарушение цепи на чеке №',
    headHashLabel: 'Головной хеш',
    colPrevNextHash: 'Цепь SHA-256',
    voidsSearchPh: 'Поиск по штрихкоду или товару…',
    emptyReceiptsSub: 'Для выбранной точки чеков пока нет.',
    emptyVoidsSub: 'Событий отмен и блокировок не найдено.',
    channels: {
      pos: 'Касса POS',
      express: 'MS GO',
      ussd: 'USSD *580#',
      offline_sync: 'Офлайн',
    },
    voidReasons: {
      afda_expired_blocked: 'Просрочка AFDA',
      voided_before_sale: 'Отмена до оплаты',
      void_after_scan: 'Отмена после скана',
      cancelled_after_scan: 'Отмена после скана',
      removed_after_scan: 'Удаление позиции',
      cancelled_scanned_cart: 'Сброс чека',
    },

    taxBoardTitle: 'Декларация 4% БРТ (ARD)',
    taxColTaxable: 'Облагаемая выручка',
    taxColExempt: 'Льгота CIT 10%',
    taxColBrtDue: 'Налог 4% БРТ',
    taxBreakdownTitle: 'Расчёт по торговым точкам',
    colBrtRate: 'Ставка',
    colReceipts: 'Чеков',
    colGrossRev: 'Выручка',
    colBrtTax: 'БРТ',
    colTotalArd: 'К уплате (БРТ + CIT)',
    colActions: 'Действия',
    brtTiers: {
      exempt_2m: '0% (< 2 млн ؋)',
      small_03: '0,3% БРТ',
      company_4: '4% БРТ',
    },
    xlsxShortBtn: 'Excel',
  },

  fa: {
    heroTitle: 'آمار و شبکه',
    quarterLabel: 'ربع سال',
    downloadExcelBtn: 'گزارش مالیاتی ARD (.xlsx)',
    ledgerGmv: 'درآمد کل',
    ledgerFee: 'کمیسیون پلتفرم',
    ledgerReceiptsCount: 'بل‌های ثبت‌شده',
    ledgerStores: 'شعبه‌ها',
    tabOverview: 'نمای کلی',
    tabReceipts: 'بل‌ها',
    tabWallets: 'کیف‌پول',
    tabAudit: 'تفتیش',
    tabTax: 'مالیات',
    chartSwitchLabel: 'نمودار',
    chartTabPayback: 'بازگشت سرمایه',
    chartTabScale: 'گسترش',
    compareTitle: 'درآمد به تفکیک فروشگاه',
    hashOkShort: 'سالم',
    hashFailShort: 'مختل',
    auditViewReceipts: 'بل‌ها',
    auditViewVoids: 'لغوها',
    colBarcode: 'بارکد',
    crumbs: {
      overview: 'نمای کلی',
      receipts: 'بل‌ها',
      wallets: 'کیف‌پول',
      audit: 'تفتیش',
      tax: 'مالیات',
    },
    loadingText: 'در حال بارگذاری…',
    blockedTitle: 'دسترسی برای نقش صندوقدار / مشتری محدود است',
    blockedSub: 'نقش اپراتور، مالک یا نماینده ساحوی را انتخاب کنید.',

    commissionRulesTitle: 'قوانین محاسبه کمیسیون',
    commissionRulesSub: 'تعرفه ثابت به ازای هر بل بدون فیصدی از فروش',
    commissionRulesFallback: [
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

    paybackChartTitle: 'پیش‌بینی بازگشت سرمایه نقطه (۳۰ روز)',
    paybackChartSub: 'مدل: کمیسیون تخمینی ۱ شعبه فعال (؋) در برابر معیار \u2066$20\u2069',
    legendCommission: 'کمیسیون تخمینی',
    legendDeposit: 'معیار \u2066$20\u2069 (۱٬۳۲۵ ؋)',
    dayPrefix: 'ر',
    scaleChartTitle: 'پتانسیل گسترش شبکه',
    scaleChartSub: 'مدل: پیش‌بینی درآمد ماهانه با افزایش تعداد شعبه‌ها',
    legendScaleRev: 'پیش‌بینی درآمد',
    legendScaleCapex: 'هزینه اولیه (\u2066$20\u2069)',
    stageNames: {
      s50: '۵۰ شعبه',
      s100: '۱۰۰ شعبه',
      s300: '۳۰۰ شعبه',
      s1000: '۱٬۰۰۰ شعبه',
    },
    perMonthSuffix: '/ ماه',

    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',

    verifyShaBtn: 'بررسی زنجیره SHA-256',
    hashVerifiedOk: 'زنجیره SHA-256 سالم است',
    hashVerifiedFail: 'گسست در زنجیره بل شماره',
    headHashLabel: 'هش سر زنجیره',
    colPrevNextHash: 'زنجیره SHA-256',
    voidsSearchPh: 'جستجوی بارکد یا جنس…',
    emptyReceiptsSub: 'برای این شعبه هنوز بلی ثبت نشده است.',
    emptyVoidsSub: 'موردی از لغو یا بندش ثبت نشده است.',
    channels: {
      pos: 'صندوق POS',
      express: 'MS GO',
      ussd: 'کد *580#',
      offline_sync: 'آفلاین',
    },
    voidReasons: {
      afda_expired_blocked: 'تاریخ‌گذشته AFDA',
      voided_before_sale: 'لغو پیش از پرداخت',
      void_after_scan: 'لغو پس از اسکن',
      cancelled_after_scan: 'لغو پس از اسکن',
      removed_after_scan: 'حذف قلم',
      cancelled_scanned_cart: 'پاک‌سازی بل',
    },

    taxBoardTitle: 'اظهارنامه ۴٪ BRT (ARD)',
    taxColTaxable: 'عواید مشمول مالیه',
    taxColExempt: 'تخفیف CIT ۱۰٪',
    taxColBrtDue: 'مالیه ۴٪ BRT',
    taxBreakdownTitle: 'تفکیک به اساس فروشگاه‌ها',
    colBrtRate: 'نرخ',
    colReceipts: 'بل‌ها',
    colGrossRev: 'فروش',
    colBrtTax: 'BRT',
    colTotalArd: 'قابل تادیه (BRT + CIT)',
    colActions: 'عملیات',
    brtTiers: {
      exempt_2m: '۰٪ (< ۲ میلیون ؋)',
      small_03: '۰٫۳٪ BRT',
      company_4: '۴٪ BRT',
    },
    xlsxShortBtn: 'اکسل',
  },

  ps: {
    heroTitle: 'احصایه',
    quarterLabel: 'ربع',
    downloadExcelBtn: 'د ARD مالیاتي راپور (.xlsx)',
    ledgerGmv: 'ټول عاید',
    ledgerFee: 'د پلیټفارم کمیسیون',
    ledgerReceiptsCount: 'ثبت شوي بلونه',
    ledgerStores: 'هټۍ',
    tabOverview: 'کتنه',
    tabReceipts: 'بلونه',
    tabWallets: 'والټ',
    tabAudit: 'پلټنه',
    tabTax: 'مالیات',
    chartSwitchLabel: 'چارټ',
    chartTabPayback: 'بیرته ګټه',
    chartTabScale: 'پراختیا',
    compareTitle: 'د پلورنځي له مخې عاید',
    hashOkShort: 'سالمه',
    hashFailShort: 'ماته شوې',
    auditViewReceipts: 'بلونه',
    auditViewVoids: 'لغوه',
    colBarcode: 'بارکوډ',
    crumbs: {
      overview: 'کتنه',
      receipts: 'بلونه',
      wallets: 'والټ',
      audit: 'پلټنه',
      tax: 'مالیات',
    },
    loadingText: 'شمېرې پورته کېږي…',
    blockedTitle: 'د صندوقدار / پېرودونکي لپاره لاسرسی محدود دی',
    blockedSub: 'د چلوونکي، مالک یا استازي رول وټاکئ.',

    commissionRulesTitle: 'د کمیسیون د محاسبې اصول',
    commissionRulesSub: 'د پلور له سلنې پرته پر هر بل ثابت تعرفه',
    commissionRulesFallback: [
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

    paybackChartTitle: 'د هټۍ د بېرته راګرځېدو اټکل (۳۰ ورځې)',
    paybackChartSub: 'موډل: د ۱ فعالې هټۍ اټکلي کمیسیون (؋) د \u2066$20\u2069 معیار پر وړاندې',
    legendCommission: 'اټکلي کمیسیون',
    legendDeposit: 'معیار \u2066$20\u2069 (۱٬۳۲۵ ؋)',
    dayPrefix: 'و',
    scaleChartTitle: 'د شبکې د پراختیا وړتیا',
    scaleChartSub: 'موډل: د هټیو له زیاتېدو سره د میاشتني عاید اټکل',
    legendScaleRev: 'د عاید اټکل',
    legendScaleCapex: 'لومړنۍ پانګه (\u2066$20\u2069)',
    stageNames: {
      s50: '۵۰ هټۍ',
      s100: '۱۰۰ هټۍ',
      s300: '۳۰۰ هټۍ',
      s1000: '۱٬۰۰۰ هټۍ',
    },
    perMonthSuffix: '/ میاشت',

    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',

    verifyShaBtn: 'د SHA-256 ځنځیر کتل',
    hashVerifiedOk: 'د SHA-256 ځنځیر سم دی',
    hashVerifiedFail: 'په بل کې تېروتنه #',
    headHashLabel: 'سر هش',
    colPrevNextHash: 'SHA-256 ځنځیر',
    voidsSearchPh: 'د بارکډ یا توکي لټون…',
    emptyReceiptsSub: 'د دې هټۍ لپاره لا بل نه دی ثبت شوی.',
    emptyVoidsSub: 'د لغو یا بندیز کومه پېښه نشته.',
    channels: {
      pos: 'POS صندوق',
      express: 'MS GO',
      ussd: 'USSD *580#',
      offline_sync: 'آفلاین',
    },
    voidReasons: {
      afda_expired_blocked: 'وخت تېر AFDA',
      voided_before_sale: 'تر تادیې مخکې لغوه',
      void_after_scan: 'تر سکن وروسته لغوه',
      cancelled_after_scan: 'تر سکن وروسته لغوه',
      removed_after_scan: 'د توکي لرې کول',
      cancelled_scanned_cart: 'د بل پاکول',
    },

    taxBoardTitle: 'د ۴٪ BRT راپور (ARD)',
    taxColTaxable: 'مالیه وړ عواید',
    taxColExempt: '۱۰٪ CIT سپما',
    taxColBrtDue: '۴٪ BRT مالیه',
    taxBreakdownTitle: 'د هټیو له مخې تفصیل',
    colBrtRate: 'کچه',
    colReceipts: 'بلونه',
    colGrossRev: 'پلور',
    colBrtTax: 'BRT',
    colTotalArd: 'تادیه (BRT + CIT)',
    colActions: 'کړنې',
    brtTiers: {
      exempt_2m: '۰٪ (< ۲ میلیونه ؋)',
      small_03: '۰٫۳٪ BRT',
      company_4: '۴٪ BRT',
    },
    xlsxShortBtn: 'اکسل',
  },

  en: {
    heroTitle: 'Analytics',
    quarterLabel: 'Quarter',
    downloadExcelBtn: 'ARD Report (.xlsx)',
    ledgerGmv: 'Total Revenue',
    ledgerFee: 'Platform Fee',
    ledgerReceiptsCount: 'Receipts Processed',
    ledgerStores: 'Stores',
    tabOverview: 'Overview',
    tabReceipts: 'Receipts',
    tabWallets: 'Wallet',
    tabAudit: 'Audit',
    tabTax: 'Taxes',
    chartSwitchLabel: 'Chart',
    chartTabPayback: 'Payback',
    chartTabScale: 'Scale',
    compareTitle: 'Revenue by store',
    hashOkShort: 'Intact',
    hashFailShort: 'Broken',
    auditViewReceipts: 'Receipts',
    auditViewVoids: 'Voids',
    colBarcode: 'Barcode',
    crumbs: {
      overview: 'Overview',
      receipts: 'Receipts',
      wallets: 'Wallet',
      audit: 'Audit',
      tax: 'Taxes',
    },
    loadingText: 'Loading analytics…',
    blockedTitle: 'Analytics is restricted for Cashier / Customer roles',
    blockedSub: 'Switch role to Operator, Owner, or Field Agent.',

    commissionRulesTitle: 'Commission rules',
    commissionRulesSub: 'Transparent flat per-receipt billing with zero GMV percentage cut',
    commissionRulesFallback: [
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

    paybackChartTitle: 'Store Payback Forecast (30 days)',
    paybackChartSub: 'Model: projected commission of 1 active store (؋) vs $20 benchmark',
    legendCommission: 'Projected Commission',
    legendDeposit: '$20 Benchmark (1,325 ؋)',
    dayPrefix: 'D',
    scaleChartTitle: 'Network Scaling Potential',
    scaleChartSub: 'Model: projected monthly revenue as active stores grow',
    legendScaleRev: 'Projected Revenue',
    legendScaleCapex: 'Hardware Capex ($20)',
    stageNames: {
      s50: '50 stores',
      s100: '100 stores',
      s300: '300 stores',
      s1000: '1,000 stores',
    },
    perMonthSuffix: '/ mo',

    onlineLabel: 'Online',
    offlineLabel: 'Offline',

    verifyShaBtn: 'Verify SHA-256 Chain',
    hashVerifiedOk: 'SHA-256 chain intact',
    hashVerifiedFail: 'Chain break at receipt #',
    headHashLabel: 'Head Hash',
    colPrevNextHash: 'SHA-256 Chain',
    voidsSearchPh: 'Search barcode or item…',
    emptyReceiptsSub: 'No receipts recorded for this store yet.',
    emptyVoidsSub: 'No void or block events found.',
    channels: {
      pos: 'POS Register',
      express: 'MS GO',
      ussd: 'USSD *580#',
      offline_sync: 'Offline',
    },
    voidReasons: {
      afda_expired_blocked: 'AFDA Expired',
      voided_before_sale: 'Voided Before Sale',
      void_after_scan: 'Voided After Scan',
      cancelled_after_scan: 'Cancelled After Scan',
      removed_after_scan: 'Removed Item',
      cancelled_scanned_cart: 'Cleared Cart',
    },

    taxBoardTitle: '4% BRT Tax Return (ARD)',
    taxColTaxable: 'Taxable Revenue',
    taxColExempt: 'CIT 10% Relief',
    taxColBrtDue: '4% BRT Tax',
    taxBreakdownTitle: 'Store Breakdown',
    colBrtRate: 'Rate',
    colReceipts: 'Receipts',
    colGrossRev: 'Revenue',
    colBrtTax: 'BRT',
    colTotalArd: 'Total Due (BRT + CIT)',
    colActions: 'Actions',
    brtTiers: {
      exempt_2m: '0% (< 2M ؋)',
      small_03: '0.3% BRT',
      company_4: '4% BRT',
    },
    xlsxShortBtn: 'Excel',
  },
};

function formatLocalCount(n, lang) {
  const num = Number(n ?? 0);
  const str = String(Math.round(num)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'fa' || lang === 'ps' ? '٬' : ' ');
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(str) : str;
}

function useIsPhone() {
  const query = '(max-width: 768px)';
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return matches;
}

function usePlotWidth(initial = 500) {
  const ref = useRef(null);
  const [width, setWidth] = useState(initial);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) setWidth(Math.max(240, Math.floor(w)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

function SpreadsheetIcon({ compact = false }) {
  return (
    <span
      className="spreadsheet"
      aria-hidden="true"
      style={{
        width: compact ? 18 : 20,
        height: compact ? 18 : 20,
        borderRadius: 5,
        backgroundColor: '#E9F5EF',
        color: '#1F7A54',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width={compact ? 12 : 13}
        height={compact ? 12 : 13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" strokeLinejoin="round" />
        <path d="M14 3v5h5M9 13h6M9 17h6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function MonoPill({ children, muted = false, style }) {
  return (
    <span
      dir="ltr"
      className="mono-pill"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: 6,
        backgroundColor: muted ? '#F7F6F4' : '#F0EFEA',
        border: '1px solid #DCDAD4',
        color: muted ? '#5A5E66' : '#0E0F12',
        fontFamily: MONO_FONT,
        fontSize: 12,
        fontWeight: muted ? 400 : 500,
        lineHeight: 1.4,
        fontVariantNumeric: 'tabular-nums',
        direction: 'ltr',
        unicodeBidi: 'isolate',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

const chartLegendStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '8px 18px',
  fontSize: 12.5,
  fontWeight: 500,
  color: CHART_COLORS.tick,
};

function LegendDot({ color }) {
  return (
    <i
      aria-hidden="true"
      style={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        backgroundColor: color,
        display: 'inline-block',
        flexShrink: 0,
      }}
    />
  );
}

function PaybackForecastChart({ series = [], copy, lang }) {
  const [plotRef, width] = usePlotWidth(500);

  if (!series.length) return null;

  const maxVal = Math.max(...series.map((d) => Number(d.commission_afn || 0)), 12000);
  const threshold = Number(series[0]?.risk_afn || 1325);
  const height = 256;
  const left = width < 340 ? 50 : 58;
  const right = width - 12;
  const top = 28;
  const plotHeight = 180;
  const baseline = top + plotHeight;
  const plotWidth = Math.max(160, right - left);
  const slot = plotWidth / series.length;
  const barWidth = Math.min(28, Math.max(12, Math.floor(slot * 0.44)));
  const riskY = baseline - (threshold / maxVal) * plotHeight;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const showEveryValue = slot >= 56;

  const points = series
    .map((pt, idx) => {
      const val = Number(pt.commission_afn || 0);
      const cx = left + slot * (idx + 0.5);
      const cy = baseline - (val / maxVal) * plotHeight;
      return `${cx},${cy}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      <div className="chart-legend" style={chartLegendStyle}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <LegendDot color={CHART_COLORS.cobalt} />
          {copy.legendCommission}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <LegendDot color={CHART_COLORS.rose} />
          {copy.legendDeposit}
        </span>
      </div>

      <div ref={plotRef} className="ops-plot" style={{ padding: 0, border: 0, background: 'transparent', minWidth: 0 }}>
        <svg
          dir="ltr"
          direction="ltr"
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', display: 'block', direction: 'ltr' }}
          role="img"
          aria-label={copy.paybackChartTitle}
        >
          <title>{copy.paybackChartTitle}</title>

          {ticks.map((fraction) => {
            const val = Math.round(maxVal * fraction);
            const y = baseline - fraction * plotHeight;
            const axisText = formatLocalCount(val, lang);
            return (
              <g key={fraction}>
                <line
                  x1={left}
                  x2={right}
                  y1={y}
                  y2={y}
                  stroke={fraction === 0 ? CHART_COLORS.baseline : CHART_COLORS.grid}
                  strokeWidth="1"
                />
                <text
                  x={left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill={CHART_COLORS.tick}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {axisText}
                </text>
              </g>
            );
          })}

          {series.map((pt, idx) => {
            const val = Number(pt.commission_afn || 0);
            const barH = Math.max(3, (val / maxVal) * plotHeight);
            const cx = left + slot * (idx + 0.5);
            const barX = cx - barWidth / 2;
            const barY = baseline - barH;
            const showLabel = showEveryValue || idx % 2 === 1;
            const dayLabel =
              lang === 'fa' || lang === 'ps'
                ? formatLocalCount(pt.day, lang)
                : `${copy.dayPrefix}${formatLocalCount(pt.day, lang)}`;
            return (
              <g key={pt.day}>
                <title>{`${dayLabel}: ${formatAfn(val, lang)}`}</title>
                <rect
                  x={barX}
                  y={barY}
                  width={barWidth}
                  height={barH}
                  rx="4"
                  fill={CHART_COLORS.cobalt}
                  opacity="0.92"
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={barY - 9}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill={CHART_COLORS.value}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatLocalCount(val, lang)}
                  </text>
                )}
                <text
                  x={cx}
                  y={baseline + 22}
                  textAnchor="middle"
                  fontSize="12"
                  fill={CHART_COLORS.tick}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {dayLabel}
                </text>
              </g>
            );
          })}

          <polyline
            points={points}
            fill="none"
            stroke={CHART_COLORS.cobaltTrend}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {series.map((pt, idx) => {
            const val = Number(pt.commission_afn || 0);
            const cx = left + slot * (idx + 0.5);
            const cy = baseline - (val / maxVal) * plotHeight;
            return (
              <circle
                key={pt.day}
                cx={cx}
                cy={cy}
                r="3.2"
                fill={CHART_COLORS.cobaltTrend}
                stroke="var(--surface, #FFFFFF)"
                strokeWidth="1.5"
              />
            );
          })}

          <line
            x1={left}
            x2={right}
            y1={riskY}
            y2={riskY}
            stroke={CHART_COLORS.rose}
            strokeWidth="1.75"
            strokeDasharray="5 4"
          >
            <title>{copy.legendDeposit}</title>
          </line>
        </svg>
      </div>
    </div>
  );
}

function NetworkScaleChart({ copy }) {
  const [plotRef, width] = usePlotWidth(500);

  const maxRevenue = 95000;
  const rowHeight = 60;
  const svgHeight = 256;
  const padX = 6;
  const innerWidth = Math.max(180, width - padX * 2);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      <div className="chart-legend" style={chartLegendStyle}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <LegendDot color={CHART_COLORS.cobalt} />
          {copy.legendScaleRev}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <LegendDot color={CHART_COLORS.violet} />
          {copy.legendScaleCapex}
        </span>
      </div>

      <div ref={plotRef} className="ops-plot" style={{ padding: 0, border: 0, background: 'transparent', minWidth: 0 }}>
        <svg
          dir="ltr"
          direction="ltr"
          viewBox={`0 0 ${width} ${svgHeight}`}
          style={{ width: '100%', height: 'auto', display: 'block', direction: 'ltr' }}
          role="img"
          aria-label={copy.scaleChartTitle}
        >
          <title>{copy.scaleChartTitle}</title>

          {SCALE_PROJECTIONS.map((stage, idx) => {
            const y = 8 + idx * rowHeight;
            const barY = y + 24;
            const revFill = Math.max(16, (stage.monthlyUsd / maxRevenue) * innerWidth);
            const capexFill = Math.max(8, (stage.capexUsd / maxRevenue) * innerWidth);
            const labelText = copy.stageNames[stage.key] || `${stage.stores}`;
            const rightText = `\u2066${formatUsd(stage.monthlyUsd)}\u2069 ${copy.perMonthSuffix}`;

            return (
              <g key={stage.key}>
                <title>{`${labelText}: ${rightText} · Capex ${formatUsd(stage.capexUsd)}`}</title>
                <text
                  x={padX}
                  y={y + 15}
                  textAnchor="start"
                  fontSize="13"
                  fontWeight="500"
                  fill={CHART_COLORS.label}
                >
                  {labelText}
                </text>
                <text
                  x={width - padX}
                  y={y + 15}
                  textAnchor="end"
                  fontSize="13"
                  fontWeight="600"
                  fill={CHART_COLORS.value}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {rightText}
                </text>
                <rect
                  x={padX}
                  y={barY}
                  width={innerWidth}
                  height={9}
                  rx={4.5}
                  fill={CHART_COLORS.track}
                />
                <rect
                  x={padX}
                  y={barY}
                  width={revFill}
                  height={9}
                  rx={4.5}
                  fill={CHART_COLORS.cobalt}
                />
                <rect
                  x={padX}
                  y={barY + 13}
                  width={capexFill}
                  height={3.5}
                  rx={1.75}
                  fill={CHART_COLORS.violet}
                  opacity="0.88"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function CloudOperatorView({
  lang = 'ru',
  dir = 'ltr',
  t,
  currentUser,
  activeStoreId = 1,
  stores = EMPTY_STORES,
  onRefreshBootstrap,
  setSubCrumb,
}) {
  const isBlockedRole = currentUser?.role === 'cashier' || currentUser?.role === 'customer';
  const pt = createPosT(lang);
  const copy = CLOUD_COPY[lang] || CLOUD_COPY.ru;

  const [tab, setTab] = useState('overview');
  const [chartView, setChartView] = useState('payback');
  const [auditView, setAuditView] = useState('receipts');
  const isPhone = useIsPhone();
  const tabsRef = useRef(null);
  const [overview, setOverview] = useState(null);
  const [hashAudit, setHashAudit] = useState(null);
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [taxReport, setTaxReport] = useState(null);
  const [storeTaxReports, setStoreTaxReports] = useState([]);
  const [quarter, setQuarter] = useState('2026-Q4');
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [voidSearch, setVoidSearch] = useState('');
  const storesRef = useRef(stores);
  storesRef.current = stores;

  // Auto-reset hidden desktop-only (audit/tax) or removed (scanners) tabs on mobile
  useEffect(() => {
    if (tab === 'scanners' || (isPhone && (tab === 'audit' || tab === 'tax'))) {
      setTab('overview');
    }
  }, [isPhone, tab]);

  useEffect(() => {
    const active = tabsRef.current?.querySelector('button.is-active');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }, [tab]);

  useEffect(() => {
    if (typeof setSubCrumb !== 'function') return undefined;
    if (tab === 'overview') {
      setSubCrumb(null);
      return undefined;
    }
    const crumbLabel = copy.crumbs?.[tab] || copy.tabOverview;
    setSubCrumb({
      label: crumbLabel,
      onReset: () => {
        setTab('overview');
        setFeedback(null);
      },
    });
    return () => setSubCrumb(null);
  }, [tab, lang, setSubCrumb, copy.crumbs, copy.tabOverview]);

  const loadCloudData = useCallback(async () => {
    if (isBlockedRole) return;
    setLoading(true);
    try {
      const storeNum = Number(activeStoreId || 1);
      const [ov, ha, recs, tx] = await Promise.all([
        apiFetch('/api/cloud/overview'),
        apiFetch(`/api/cloud/hash-audit?store_id=${storeNum}`),
        apiFetch(`/api/pos/receipts?store_id=${storeNum}&limit=12`),
        apiFetch(`/api/cloud/tax-report?store_id=${storeNum}&quarter=${encodeURIComponent(quarter)}`),
      ]);
      setOverview(ov);
      setHashAudit(ha);
      setRecentReceipts(recs?.receipts || []);
      setTaxReport(tx);

      const allStores = ov?.stores?.length ? ov.stores : storesRef.current;
      if (allStores.length > 0) {
        const allTx = await Promise.all(
          allStores.map((s) =>
            Number(s.id) === storeNum
              ? Promise.resolve(tx)
              : apiFetch(`/api/cloud/tax-report?store_id=${s.id}&quarter=${encodeURIComponent(quarter)}`).catch(() => null)
          )
        );
        setStoreTaxReports(allTx.filter(Boolean));
      } else if (tx) {
        setStoreTaxReports([tx]);
      }
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [isBlockedRole, activeStoreId, quarter]);

  useEffect(() => {
    loadCloudData();
  }, [loadCloudData, currentUser?.role]);

  const storesList = useMemo(
    () => (overview?.stores?.length ? overview.stores : stores),
    [overview?.stores, stores]
  );

  const resolveStoreName = useCallback(
    (storeId, fallbackName = '') => {
      if (storeId !== null && storeId !== undefined && storeId !== '') {
        const found = storesList.find((s) => Number(s.id) === Number(storeId));
        if (found) {
          const localized = pickLocalized(found, 'name', lang);
          if (localized) return localized;
        }
      }
      return fallbackName;
    },
    [storesList, lang]
  );

  const filteredVoids = useMemo(() => {
    const rows = overview?.void_scans || [];
    const q = voidSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((v) => {
      const storeLabel = resolveStoreName(v.store_id, v.store_name);
      return (
        String(v.barcode || '').toLowerCase().includes(q) ||
        String(v.product_name || '').toLowerCase().includes(q) ||
        String(storeLabel || '').toLowerCase().includes(q) ||
        String(v.store_name || '').toLowerCase().includes(q)
      );
    });
  }, [overview?.void_scans, voidSearch, resolveStoreName]);

  const taxRows = useMemo(() => {
    if (storeTaxReports.length > 0) return storeTaxReports;
    return taxReport ? [taxReport] : [];
  }, [storeTaxReports, taxReport]);

  const taxTotals = useMemo(() => {
    return taxRows.reduce(
      (acc, r) => {
        const gross = Number(r.gross_revenue_afn || 0);
        const rate = Number(r.brt_rate_pct || 0);
        const brt = Number(r.brt_tax_afn || 0);
        const citSavings = Number(r.cit_savings_afn || 0);
        const totalDue = Number(r.total_tax_due_afn || 0);
        acc.receipts += Number(r.receipt_count || 0);
        if (rate > 0) acc.taxableAfn += gross;
        else acc.exemptRevenueAfn += gross;
        acc.citSavingsAfn += citSavings;
        acc.brtDueAfn += brt;
        acc.totalArdDueAfn += totalDue;
        return acc;
      },
      { receipts: 0, taxableAfn: 0, exemptRevenueAfn: 0, citSavingsAfn: 0, brtDueAfn: 0, totalArdDueAfn: 0 }
    );
  }, [taxRows]);

  const commissionRules = useMemo(() => {
    const fallbackByTier = Object.fromEntries(copy.commissionRulesFallback.map((r) => [r.tier, r]));
    const raw = overview?.commission_rules;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((item, idx) => {
        const tier = item.tier || copy.commissionRulesFallback[idx]?.tier || `rule_${idx}`;
        const fb = fallbackByTier[tier] || copy.commissionRulesFallback[idx] || {};
        const feeDisplay =
          lang === 'fa' || lang === 'ps'
            ? fb.fee || item.fee_display || formatAfn(item.fee_afn ?? 0, lang)
            : item.fee_display || fb.fee || formatAfn(item.fee_afn ?? 0, lang);
        const title =
          lang === 'ru'
            ? fb.title || item.title_ru || item.title
            : pickLocalized(item, 'title', lang) || fb.title || item.title_ru;
        const desc =
          lang === 'ru'
            ? fb.desc || item.condition_ru || item.description_ru
            : pickLocalized(item, 'description', lang) ||
              pickLocalized(item, 'condition', lang) ||
              fb.desc;
        return { tier, title, fee: feeDisplay, desc };
      });
    }
    return copy.commissionRulesFallback;
  }, [overview?.commission_rules, copy.commissionRulesFallback, lang]);

  const handleVerifyHashChain = async () => {
    setFeedback(null);
    try {
      const storeNum = Number(activeStoreId || 1);
      const [ha, recs] = await Promise.all([
        apiFetch(`/api/cloud/hash-audit?store_id=${storeNum}`),
        apiFetch(`/api/pos/receipts?store_id=${storeNum}&limit=12`),
      ]);
      setHashAudit(ha);
      setRecentReceipts(recs?.receipts || []);
      setFeedback({
        tone: ha?.valid ? 'emerald' : 'danger',
        text: ha?.valid
          ? `${copy.hashVerifiedOk}: \u2066${formatLocalCount(ha.verified_count, lang)} / ${formatLocalCount(ha.total_receipts, lang)}\u2069`
          : `${copy.hashVerifiedFail}${ha?.broken_seq}`,
      });
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    }
  };

  const handleDownloadXlsx = async (overrideStoreId = null) => {
    const sid = Number(overrideStoreId || activeStoreId || 1);
    const url = `/api/cloud/tax-report.xlsx?store_id=${sid}&quarter=${encodeURIComponent(quarter)}`;
    try {
      const token = getAuthToken();
      const resp = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `ms_go_ard_tax_${sid}_${quarter}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    }
  };

  if (isBlockedRole) {
    return (
      <section className="data-panel">
        <EmptyState title={copy.blockedTitle} subtitle={copy.blockedSub} />
      </section>
    );
  }

  const unitEcon = overview?.unit_economics || {};

  // Mobile: 3 tabs (Обзор | Чеки | Кошелёк); Desktop: 5 tabs (Обзор | Чеки | Кошелёк | Аудит | Налоги)
  const cloudTabs = isPhone
    ? [
        { id: 'overview', label: copy.tabOverview },
        { id: 'receipts', label: copy.tabReceipts },
        { id: 'wallets', label: copy.tabWallets },
      ]
    : [
        { id: 'overview', label: copy.tabOverview },
        { id: 'receipts', label: copy.tabReceipts },
        { id: 'wallets', label: copy.tabWallets },
        { id: 'audit', label: copy.tabAudit },
        { id: 'tax', label: copy.tabTax },
      ];

  const quarterOptions = [
    { value: '2026-Q4', label: '2026-Q4' },
    { value: '2026-Q3', label: '2026-Q3' },
  ];

  const onlineStores = storesList.filter((s) => s.online_status !== 'offline').length;
  const maxGross = Math.max(1, ...taxRows.map((r) => Number(r.gross_revenue_afn || 0)));
  const compareRows = [...taxRows].sort(
    (a, b) => Number(b.gross_revenue_afn || 0) - Number(a.gross_revenue_afn || 0)
  );

  const storeState = (s) => {
    const inGrace = Boolean(s.grace_until || Number(s.wallet_balance_afn) <= 0);
    const isOffline = !inGrace && s.online_status === 'offline';
    return {
      label: inGrace ? t('cloud.grace72h') : isOffline ? copy.offlineLabel : copy.onlineLabel,
      tone: inGrace ? 'saffron' : isOffline ? 'neutral' : 'emerald',
    };
  };

  const searchBox = (value, onChange, placeholder) => (
    <label className="search-box cloud-search" aria-label={t('common.search')}>
      <SearchIcon />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );

  const tabContentKey = tab;

  return (
    <div className="overview-page cloud-page" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
      <section className="page-intro cloud-page-title" style={{ marginBottom: 0 }}>
        <h1 style={{ margin: 0 }}>{copy.heroTitle}</h1>
      </section>

      <nav className="workspace-tabs cloud-tabs" aria-label={copy.heroTitle} ref={tabsRef}>
        {cloudTabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={active ? 'is-active' : undefined}
              aria-current={active ? 'page' : undefined}
              aria-pressed={active}
              onClick={() => {
                setTab(item.id);
                setFeedback(null);
              }}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div className={`notice ${feedback.tone === 'danger' ? 'error' : 'success'} cloud-notice`} role="status">
          <span>{feedback.text}</span>
          <button type="button" className="icon-button" onClick={() => setFeedback(null)} aria-label={t('common.close')}>
            ×
          </button>
        </div>
      )}

      {!overview && loading && tabContentKey === 'overview' && (
        <div className="data-panel loading-panel">{copy.loadingText}</div>
      )}

      {/* TAB 1: OVERVIEW — 4 KPI strip, commission rules card, charts, per-store comparison */}
      {tabContentKey === 'overview' && overview && (
        <>
          <StatStrip
            className="stat-strip--grid2"
            label={copy.heroTitle}
            items={[
              {
                key: 'gmv',
                label: copy.ledgerGmv,
                value: formatAfn(overview.total_gmv_afn, lang),
              },
              {
                key: 'fee',
                label: copy.ledgerFee,
                value: formatAfn(overview.total_fee_afn, lang),
                progress:
                  Number(overview.total_gmv_afn) > 0
                    ? Math.min(1, (Number(overview.total_fee_afn) / Number(overview.total_gmv_afn)) * 10)
                    : 0,
                tone: 'accent',
              },
              {
                key: 'receipts',
                label: copy.ledgerReceiptsCount,
                value: formatLocalCount(overview.total_receipts ?? 0, lang),
                onClick: () => {
                  setTab('receipts');
                  setFeedback(null);
                },
              },
              {
                key: 'stores',
                label: copy.ledgerStores,
                value: (
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    {formatLocalCount(storesList.length, lang)}
                  </span>
                ),
                sub: `${formatLocalCount(onlineStores, lang)} ${copy.onlineLabel}`,
                tone: 'success',
              },
            ]}
          />

          {/* Commission Rules Card */}
          <section
            style={{
              background: '#FFFFFF',
              border: '1px solid #DCDAD4',
              borderRadius: 12,
              padding: isPhone ? 14 : 18,
              display: 'grid',
              gap: 12,
              minWidth: 0,
            }}
            aria-labelledby="cloud-commission-rules-title"
          >
            <div style={{ display: 'grid', gap: 3 }}>
              <h2
                id="cloud-commission-rules-title"
                style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0E0F12' }}
              >
                {copy.commissionRulesTitle}
              </h2>
              <p style={{ margin: 0, fontSize: 12.5, color: '#5A5E66', lineHeight: 1.4 }}>
                {copy.commissionRulesSub}
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))',
                gap: 10,
                minWidth: 0,
              }}
            >
              {commissionRules.map((rule) => {
                const isFree = rule.tier === 'welcome_free';
                return (
                  <div
                    key={rule.tier}
                    style={{
                      background: '#F7F6F4',
                      border: '1px solid #DCDAD4',
                      borderRadius: 10,
                      padding: '12px 14px',
                      display: 'grid',
                      gap: 6,
                      minWidth: 0,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <strong style={{ fontSize: 13.5, fontWeight: 700, color: '#0E0F12' }}>
                        {rule.title}
                      </strong>
                      <span
                        dir="ltr"
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 14,
                          fontWeight: 700,
                          color: isFree ? '#165B3E' : '#B23E25',
                          background: isFree ? '#E9F5EF' : '#F3E6E2',
                          padding: '2px 8px',
                          borderRadius: 6,
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {rule.fee}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, color: '#5A5E66', lineHeight: 1.45 }}>
                      {rule.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <Segmented
            ariaLabel={copy.chartSwitchLabel}
            value={chartView}
            onChange={setChartView}
            options={[
              { value: 'payback', label: copy.chartTabPayback },
              { value: 'scale', label: copy.chartTabScale },
            ]}
          />

          <section className="cloud-chart" aria-labelledby="cloud-chart-title">
            <header className="cloud-chart-head">
              <h2 id="cloud-chart-title">{chartView === 'payback' ? copy.paybackChartTitle : copy.scaleChartTitle}</h2>
              <p>{chartView === 'payback' ? copy.paybackChartSub : copy.scaleChartSub}</p>
            </header>
            {chartView === 'payback' ? (
              <PaybackForecastChart series={unitEcon.payback_30d_series} copy={copy} lang={lang} />
            ) : (
              <NetworkScaleChart copy={copy} lang={lang} />
            )}
          </section>

          {compareRows.length > 0 && (
            <section className="cloud-section">
              <PageHeader
                title={
                  <>
                    {copy.compareTitle} · <bdi dir="ltr">{quarter}</bdi>
                  </>
                }
                meta={formatLocalCount(compareRows.length, lang)}
              />
              <DataCardList className="cloud-cards" label={copy.compareTitle}>
                {compareRows.map((row) => {
                  const st = row.store || {};
                  const full = storesList.find((s) => Number(s.id) === Number(st.id)) || st;
                  const gross = Number(row.gross_revenue_afn || 0);
                  return (
                    <DataCard
                      key={st.id || row.quarter}
                      title={pickLocalized(st, 'name', lang) || st.name}
                      subtitle={getNahiaName(st.nahia, lang)}
                      status={storeState(full)}
                      amount={formatAfn(gross, lang)}
                      facts={[
                        { label: copy.colReceipts, value: formatLocalCount(row.receipt_count || 0, lang) },
                        { label: pt('walletLabel'), value: formatAfn(full.wallet_balance_afn, lang) },
                      ]}
                    >
                      <span className="cloud-bar" aria-hidden="true">
                        <i style={{ inlineSize: `${Math.round((gross / maxGross) * 100)}%` }} />
                      </span>
                    </DataCard>
                  );
                })}
              </DataCardList>
            </section>
          )}
        </>
      )}

      {/* TAB 2: RECEIPTS */}
      {tabContentKey === 'receipts' && (
        <CloudReceiptsTab
          lang={lang}
          dir={dir}
          t={t}
          currentUser={currentUser}
          activeStoreId={activeStoreId}
          stores={storesList}
          isPhone={isPhone}
          channels={copy.channels}
          resolveStoreName={resolveStoreName}
        />
      )}

      {/* TAB 3: WALLET & P&L / STAFF / EXPENSES */}
      {tabContentKey === 'wallets' && (
        <CloudWalletTab
          lang={lang}
          dir={dir}
          t={t}
          currentUser={currentUser}
          activeStoreId={activeStoreId}
          stores={storesList}
          agent={overview?.agent}
          isPhone={isPhone}
          onRefreshBootstrap={onRefreshBootstrap}
          onRefreshCloud={loadCloudData}
          onFeedback={setFeedback}
        />
      )}

      {/* TAB 4: AUDIT (Desktop only) */}
      {!isPhone && tabContentKey === 'audit' && (
        <>
          {hashAudit && (
            <StatStrip
              label={pt('hashAuditTitle')}
              items={[
                {
                  key: 'chain',
                  label: copy.colPrevNextHash,
                  value: hashAudit.valid ? copy.hashOkShort : copy.hashFailShort,
                  sub: hashAudit.valid ? undefined : `№${hashAudit.broken_seq}`,
                  tone: hashAudit.valid ? 'success' : 'danger',
                  ring:
                    Number(hashAudit.total_receipts) > 0
                      ? Number(hashAudit.verified_count || 0) / Number(hashAudit.total_receipts)
                      : 1,
                },
                {
                  key: 'verified',
                  label: copy.colReceipts,
                  value: (
                    <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                      {formatLocalCount(hashAudit.verified_count, lang)} / {formatLocalCount(hashAudit.total_receipts, lang)}
                    </span>
                  ),
                },
                {
                  key: 'head',
                  label: copy.headHashLabel,
                  value: <span dir="ltr" className="cloud-mono">{String(hashAudit.head_hash || '').slice(0, 8)}…</span>,
                },
              ]}
            />
          )}

          <Segmented
            ariaLabel={pt('hashAuditTitle')}
            value={auditView}
            onChange={setAuditView}
            options={[
              { value: 'receipts', label: copy.auditViewReceipts },
              { value: 'voids', label: copy.auditViewVoids },
            ]}
          />

          {auditView === 'receipts' ? (
            <>
              <button type="button" className="button primary cloud-verify" onClick={handleVerifyHashChain}>
                {copy.verifyShaBtn}
              </button>
              {recentReceipts.length === 0 ? (
                <EmptyState compact title={t('common.empty')} subtitle={copy.emptyReceiptsSub} />
              ) : (
                <section className="data-panel">
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">{pt('colReceiptNo')}</th>
                          <th scope="col">{pt('colChannel')}</th>
                          <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                            {pt('colSum')}
                          </th>
                          <th scope="col">{copy.colPrevNextHash}</th>
                          <th scope="col" className="right" style={{ textAlign: 'end' }}>
                            {pt('colDateKabul')}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentReceipts.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <MonoPill>{r.receipt_no}</MonoPill>
                            </td>
                            <td>
                              <Badge tone="neutral">{copy.channels[r.sale_channel] || r.sale_channel}</Badge>
                            </td>
                            <td className="number-value">{formatAfn(r.total_afn, lang)}</td>
                            <td>
                              <div dir="ltr" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', direction: 'ltr' }}>
                                <MonoPill muted>{String(r.prev_hash || '').slice(0, 8)}…</MonoPill>
                                <span style={{ color: 'var(--muted, #5A5E66)', fontSize: 12 }} aria-hidden="true">→</span>
                                <MonoPill>{String(r.receipt_hash || '').slice(0, 12)}…</MonoPill>
                              </div>
                            </td>
                            <td className="number-value" style={{ fontWeight: 400, color: 'var(--muted, #5A5E66)' }}>
                              {formatDualDate(r.created_at, lang)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          ) : (
            <>
              {searchBox(voidSearch, setVoidSearch, copy.voidsSearchPh)}
              {filteredVoids.length === 0 ? (
                <EmptyState compact title={t('common.empty')} subtitle={copy.emptyVoidsSub} />
              ) : (
                <section className="data-panel">
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">{pt('colStore')}</th>
                          <th scope="col">{pt('colItem')}</th>
                          <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                            {pt('colSum')}
                          </th>
                          <th scope="col">{pt('colReason')}</th>
                          <th scope="col" className="right" style={{ textAlign: 'end' }}>
                            {pt('colTime')}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredVoids.map((v) => (
                          <tr key={v.id}>
                            <td>{resolveStoreName(v.store_id, v.store_name) || `#${v.store_id}`}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span>{v.product_name}</span>
                                {v.barcode && <MonoPill muted>{v.barcode}</MonoPill>}
                              </div>
                            </td>
                            <td className="number-value">{formatAfn(v.price_afn, lang)}</td>
                            <td>
                              <Badge tone={v.reason === 'afda_expired_blocked' ? 'danger' : 'saffron'}>
                                {copy.voidReasons[v.reason] || v.reason}
                              </Badge>
                            </td>
                            <td className="number-value" style={{ fontWeight: 400, color: 'var(--muted, #5A5E66)' }}>
                              {formatDualDate(v.created_at, lang)}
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
        </>
      )}

      {/* TAB 5: TAXES (Desktop only) */}
      {!isPhone && tabContentKey === 'tax' && taxReport && (
        <>
          <div className="cloud-period">
            <Segmented
              ariaLabel={copy.quarterLabel}
              value={quarter}
              onChange={setQuarter}
              options={quarterOptions.map((o) => ({ value: o.value, label: <bdi dir="ltr">{o.label}</bdi> }))}
            />
          </div>
          <StatStrip
            label={copy.taxBoardTitle}
            items={[
              { key: 'taxable', label: copy.taxColTaxable, value: formatAfn(taxTotals.taxableAfn, lang) },
              { key: 'cit', label: copy.taxColExempt, value: formatAfn(taxTotals.citSavingsAfn, lang), tone: 'success' },
              {
                key: 'brt',
                label: copy.taxColBrtDue,
                value: formatAfn(taxTotals.brtDueAfn, lang),
                tone: 'accent',
                progress:
                  taxTotals.taxableAfn + taxTotals.exemptRevenueAfn > 0
                    ? taxTotals.taxableAfn / (taxTotals.taxableAfn + taxTotals.exemptRevenueAfn)
                    : 0,
              },
            ]}
          />

          <PageHeader title={copy.taxBreakdownTitle} meta={formatLocalCount(taxRows.length, lang)} />
          <section className="data-panel">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{pt('colStore')}</th>
                    <th scope="col">{copy.colBrtRate}</th>
                    <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                      {copy.colGrossRev}
                    </th>
                    <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                      {copy.colBrtTax}
                    </th>
                    <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                      {copy.colTotalArd}
                    </th>
                    <th scope="col" className="right" style={{ textAlign: 'end' }}>
                      {copy.colActions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {taxRows.map((row) => {
                    const st = row.store || {};
                    const hasData = Number(row.receipt_count || 0) > 0 || Number(row.gross_revenue_afn || 0) > 0;
                    const tierLabel = copy.brtTiers[row.brt_tier] || `${row.brt_rate_pct}% BRT`;
                    return (
                      <tr key={st.id || row.quarter}>
                        <td>
                          <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
                            <strong>{pickLocalized(st, 'name', lang) || st.name}</strong>
                            <MonoPill muted>{st.tin || 'AFG-KBL'}</MonoPill>
                          </div>
                        </td>
                        <td>
                          <Badge tone={Number(row.brt_rate_pct) === 0 ? 'emerald' : 'sky'}>{tierLabel}</Badge>
                        </td>
                        <td className="number-value">{formatAfn(row.gross_revenue_afn, lang)}</td>
                        <td className="number-value">{formatAfn(row.brt_tax_afn, lang)}</td>
                        <td className="number-value">
                          <strong>{formatAfn(row.total_tax_due_afn, lang)}</strong>
                        </td>
                        <td style={{ textAlign: 'end' }}>
                          {hasData && (
                            <div className="row-actions" style={{ display: 'inline-flex', justifyContent: 'flex-end', gap: 8 }}>
                              <button
                                type="button"
                                className="button secondary small"
                                onClick={() => handleDownloadXlsx(st.id)}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                              >
                                <SpreadsheetIcon compact />
                                <span>{copy.xlsxShortBtn}</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
