import { useEffect, useMemo, useRef, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  formatUsd,
  getAuthToken,
  normalizeDigits,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  DropdownSelect,
  EmptyState,
  Modal,
  PageHeader,
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { getNahiaName } from '../express/expressLocale.js';
import { createPosT } from './posLocale.js';

const CHART_COLORS = {
  cobaltStart: 'var(--ink, #111318)',
  cobalt: 'var(--ink, #111318)',
  cobaltTrend: 'var(--brand-accent, #FF335F)',
  violet: 'var(--muted, #666C7A)',
  sky: 'var(--ink, #111318)',
  rose: 'var(--danger, #E11D48)',
  grid: 'var(--line-subtle, #EEF0F4)',
  baseline: 'var(--line, #E4E7EC)',
  track: 'var(--line-subtle, #EEF0F4)',
  tick: 'var(--muted, #666C7A)',
  label: 'var(--ink, #111318)',
  value: 'var(--ink, #111318)',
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
    storeLabel: 'Точка',
    quarterLabel: 'Квартал',
    downloadExcelBtn: 'Отчёт ARD (.xlsx)',
    ledgerGmv: 'Выручка сети',
    ledgerFee: 'Комиссия',
    ledgerScanners: 'Активные сканеры',
    ledgerDeposits: 'Залоги',
    tabOverview: 'Обзор',
    tabScanners: 'Сканеры',
    tabWallets: 'Кошельки',
    tabAudit: 'Аудит',
    tabTax: 'Налоги',
    ledgerStores: 'Точки в сети',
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
      scanners: 'Сканеры',
      wallets: 'Кошельки',
      audit: 'Аудит',
      tax: 'Налоги',
    },
    loadingText: 'Загружаем показатели…',
    blockedTitle: 'Доступ ограничен для роли Кассир / Покупатель',
    blockedSub: 'Выберите роль Оператор, Владелец или Полевой агент.',

    // Tab 1: Overview (2 clean cards)
    paybackChartTitle: 'Прогноз окупаемости точки (30 дней)',
    paybackChartSub: 'Модель: расчётная комиссия 1 подключённой точки (؋) против залога $20',
    legendCommission: 'Расчётная комиссия',
    legendDeposit: 'Залог $20 (1 325 ؋)',
    dayPrefix: 'Д',
    scaleChartTitle: 'Потенциал масштабирования сети',
    scaleChartSub: 'Модель: прогноз ежемесячной выручки при росте числа точек',
    legendScaleRev: 'Прогноз выручки',
    legendScaleCapex: 'Капекс сканеров ($20)',
    stageNames: {
      s50: '50 точек',
      s100: '100 точек',
      s300: '300 точек',
      s1000: '1 000 точек',
    },
    perMonthSuffix: '/ мес',

    // Tab 2: Scanners
    scannersToolbarTitle: 'Реестр сканеров XB-8505',
    searchScannersPh: 'Поиск по серийному номеру или точке…',
    filterAll: 'Все',
    filterActive: 'В работе',
    filterWarehouse: 'На складе',
    assignPointBtn: 'Назначить точку',
    colSerialNo: 'Серийный номер',
    colPoint: 'Точка',
    colTariff: 'Тариф',
    colDepositAmount: 'Залог',
    colStatus: 'Статус',
    colActions: 'Действия',
    statusActive: 'В работе',
    statusWarehouse: 'На складе',
    statusDamaged: 'Ремонт',
    tariffDeposit50: 'Залог 50% ($20)',
    tariffAnchorZero: 'Промо ($0)',
    tariffInStock: 'На складе',
    tariffReturned: 'Возвращён',
    assignModalTitle: 'Назначить сканер точке',
    assignModalSub: 'Передача оборудования и оформление акта',
    scannerSelectLabel: 'Серийный номер XB-8505',
    tariffSelectLabel: 'Тариф залога',
    actBtnShort: 'Акт',
    returnDepositBase: 'Вернуть',
    returnToStock: 'Вернуть на склад',
    returnDamagedShort: 'В ремонт',
    emptyScannersSub: 'По выбранному фильтру сканеров не найдено.',

    // Tab 3: Wallets
    agentBoardTitle: 'Лимит полевого агента',
    topupLimitBtn: '+ Пополнить',
    topupRowBtn: '+ Пополнить',
    agentColLimit: 'Лимит агента',
    agentColUsed: 'Использовано',
    agentColAvail: 'Доступно',
    walletsSearchPh: 'Поиск точки или нахии…',
    colWelcomePack: 'Пакет 500 чеков',
    onlineLabel: 'В сети',
    offlineLabel: 'Офлайн',
    topupMethodLabel: 'Канал пополнения',
    topupAmountLabel: 'Сумма (؋ AFN)',
    methodFieldAgent: 'Полевой агент',
    availShort: 'доступно',
    emptyWalletsSub: 'По поисковому запросу точек не найдено.',

    // Tab 4: Audit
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
      express: 'ТезМаркет',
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

    // Tab 5: Taxes
    taxBoardTitle: 'Декларация 4% БРТ (ARD)',
    taxColTaxable: 'Облагаемая выручка',
    taxColExempt: 'Льгота CIT 10%',
    taxColBrtDue: 'Налог 4% БРТ',
    taxBreakdownTitle: 'Расчёт по торговым точкам',
    colTin: 'ИНН (TIN)',
    colBrtRate: 'Ставка',
    colReceipts: 'Чеков',
    colGrossRev: 'Выручка',
    colCit10: 'CIT 10%',
    colBrtTax: 'БРТ',
    colTotalArd: 'К уплате (БРТ + CIT)',
    brtTiers: {
      exempt_2m: '0% (< 2 млн ؋)',
      small_03: '0,3% БРТ',
      company_4: '4% БРТ',
    },
    xlsxShortBtn: 'Excel',

    // Handover Act
    actHeaderRu: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ОБОРУДОВАНИЯ ТЕЗМАРКЕТ',
    actHeaderFa: 'سند تحویل اسکنر تیزمارکیت',
    actModelLabel: 'Модель / مدل',
    actSerialLabel: 'Серийный номер / نمبر سریال',
    actStoreLabel: 'Торговая точка / فروشگاه',
    actTermsLabel: 'Условия залога / ضمانت',
    actNoteRu: 'Владелец точки обязуется бережно эксплуатировать сканер XB-8505. При возврате исправного устройства 100% залога ($20 / 1 325 ؋) возвращается на месте.',
    actSignBrand: 'Представитель ТезМаркет:',
    actSignPartner: 'Партнёр (точка):',
  },

  fa: {
    heroTitle: 'آمار و شبکه',
    storeLabel: 'شعبه',
    quarterLabel: 'ربع سال',
    downloadExcelBtn: 'گزارش مالیاتی ARD (.xlsx)',
    ledgerGmv: 'فروش کل شبکه',
    ledgerFee: 'کمیسیون',
    ledgerScanners: 'اسکنرهای فعال',
    ledgerDeposits: 'ضمانت‌ها',
    tabOverview: 'نمای کلی',
    tabScanners: 'اسکنرها',
    tabWallets: 'کیف‌پول‌ها',
    tabAudit: 'تفتیش',
    tabTax: 'مالیات',
    ledgerStores: 'فروشگاه‌های آنلاین',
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
      scanners: 'اسکنرها',
      wallets: 'کیف‌پول‌ها',
      audit: 'تفتیش',
      tax: 'مالیات',
    },
    loadingText: 'در حال بارگذاری…',
    blockedTitle: 'دسترسی برای نقش صندوقدار / مشتری محدود است',
    blockedSub: 'نقش اپراتور، مالک یا نماینده ساحوی را انتخاب کنید.',

    paybackChartTitle: 'پیش‌بینی بازگشت سرمایه نقطه (۳۰ روز)',
    paybackChartSub: 'مدل: کمیسیون تخمینی ۱ شعبه فعال (؋) در برابر ضمانت \u2066$20\u2069',
    legendCommission: 'کمیسیون تخمینی',
    legendDeposit: 'ضمانت \u2066$20\u2069 (۱٬۳۲۵ ؋)',
    dayPrefix: 'ر',
    scaleChartTitle: 'پتانسیل گسترش شبکه',
    scaleChartSub: 'مدل: پیش‌بینی درآمد ماهانه با افزایش تعداد شعبه‌ها',
    legendScaleRev: 'پیش‌بینی درآمد',
    legendScaleCapex: 'سرمایه اسکنرها (\u2066$20\u2069)',
    stageNames: {
      s50: '۵۰ شعبه',
      s100: '۱۰۰ شعبه',
      s300: '۳۰۰ شعبه',
      s1000: '۱٬۰۰۰ شعبه',
    },
    perMonthSuffix: '/ ماه',

    scannersToolbarTitle: 'فهرست اسکنرهای XB-8505',
    searchScannersPh: 'جستجوی سریال یا شعبه…',
    filterAll: 'همه',
    filterActive: 'در کار',
    filterWarehouse: 'در گدام',
    assignPointBtn: 'واگذاری به شعبه',
    colSerialNo: 'شماره سریال',
    colPoint: 'فروشگاه',
    colTariff: 'تعرفه',
    colDepositAmount: 'ضمانت',
    colStatus: 'وضعیت',
    colActions: 'عملیات',
    statusActive: 'در کار',
    statusWarehouse: 'در گدام',
    statusDamaged: 'ترمیم',
    tariffDeposit50: 'ضمانت ۵۰٪ (\u2066$20\u2069)',
    tariffAnchorZero: 'پرومو (\u2066$0\u2069)',
    tariffInStock: 'در گدام',
    tariffReturned: 'برگشتی',
    assignModalTitle: 'واگذاری اسکنر به فروشگاه',
    assignModalSub: 'ثبت تحویل تجهیزات و صدور سند',
    scannerSelectLabel: 'سریال XB-8505',
    tariffSelectLabel: 'طرح ضمانت',
    actBtnShort: 'سند',
    returnDepositBase: 'برگشت',
    returnToStock: 'برگشت به گدام',
    returnDamagedShort: 'ثبت خرابی',
    emptyScannersSub: 'اسکنری با این فلتر یافت نشد.',

    agentBoardTitle: 'سقف نماینده ساحوی',
    topupLimitBtn: '+ شارژ',
    topupRowBtn: '+ شارژ',
    agentColLimit: 'سقف نماینده',
    agentColUsed: 'مصرف‌شده',
    agentColAvail: 'قابل شارژ',
    walletsSearchPh: 'جستجوی فروشگاه یا ناحیه…',
    colWelcomePack: 'بسته ۵۰۰ بل',
    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',
    topupMethodLabel: 'روش شارژ',
    topupAmountLabel: 'مبلغ (؋ AFN)',
    methodFieldAgent: 'نماینده ساحوی',
    availShort: 'موجود',
    emptyWalletsSub: 'فروشگاهی با این جستجو یافت نشد.',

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
      express: 'تیزمارکیت',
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
    colTin: 'شماره TIN',
    colBrtRate: 'نرخ',
    colReceipts: 'بل‌ها',
    colGrossRev: 'فروش',
    colCit10: 'CIT ۱۰٪',
    colBrtTax: 'BRT',
    colTotalArd: 'قابل تادیه (BRT + CIT)',
    brtTiers: {
      exempt_2m: '۰٪ (< ۲ میلیون ؋)',
      small_03: '۰٫۳٪ BRT',
      company_4: '۴٪ BRT',
    },
    xlsxShortBtn: 'اکسل',

    actHeaderRu: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ОБОРУДОВАНИЯ ТЕЗМАРКЕТ',
    actHeaderFa: 'سند تحویل اسکنر تیزمارکیت',
    actModelLabel: 'Модель / مدل',
    actSerialLabel: 'Серийный номер / نمبر سریال',
    actStoreLabel: 'Торговая точка / فروشگاه',
    actTermsLabel: 'Условия залога / ضمانت',
    actNoteRu: 'Владелец точки обязуется бережно эксплуатировать сканер XB-8505. При возврате исправного устройства 100% залога ($20 / 1 325 ؋) возвращается на месте.',
    actSignBrand: 'نماینده تیزمارکیت:',
    actSignPartner: 'مالک فروشگاه:',
  },

  ps: {
    heroTitle: 'احصایه',
    storeLabel: 'هټۍ',
    quarterLabel: 'ربع',
    downloadExcelBtn: 'د ARD مالیاتي راپور (.xlsx)',
    ledgerGmv: 'د شبکې پلور',
    ledgerFee: 'کمیسیون',
    ledgerScanners: 'فعال سکنرونه',
    ledgerDeposits: 'ضمانتونه',
    tabOverview: 'کتنه',
    tabScanners: 'سکنرونه',
    tabWallets: 'والټونه',
    tabAudit: 'پلټنه',
    tabTax: 'مالیات',
    ledgerStores: 'آنلاین پلورنځي',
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
      scanners: 'سکنرونه',
      wallets: 'والټونه',
      audit: 'پلټنه',
      tax: 'مالیات',
    },
    loadingText: 'شمېرې پورته کېږي…',
    blockedTitle: 'د صندوقدار / پېرودونکي لپاره لاسرسی محدود دی',
    blockedSub: 'د چلوونکي، مالک یا استازي رول وټاکئ.',

    paybackChartTitle: 'د هټۍ د بېرته راګرځېدو اټکل (۳۰ ورځې)',
    paybackChartSub: 'موډل: د ۱ فعالې هټۍ اټکلي کمیسیون (؋) د \u2066$20\u2069 ضمانت پر وړاندې',
    legendCommission: 'اټکلي کمیسیون',
    legendDeposit: 'ضمانت \u2066$20\u2069 (۱٬۳۲۵ ؋)',
    dayPrefix: 'و',
    scaleChartTitle: 'د شبکې د پراختیا وړتیا',
    scaleChartSub: 'موډل: د هټیو له زیاتېدو سره د میاشتني عاید اټکل',
    legendScaleRev: 'د عاید اټکل',
    legendScaleCapex: 'د سکنر پانګه (\u2066$20\u2069)',
    stageNames: {
      s50: '۵۰ هټۍ',
      s100: '۱۰۰ هټۍ',
      s300: '۳۰۰ هټۍ',
      s1000: '۱٬۰۰۰ هټۍ',
    },
    perMonthSuffix: '/ میاشت',

    scannersToolbarTitle: 'د XB-8505 سکنرونو راجستر',
    searchScannersPh: 'د سریال یا هټۍ لټون…',
    filterAll: 'ټول',
    filterActive: 'په کار کې',
    filterWarehouse: 'په ګودام کې',
    assignPointBtn: 'هټۍ ته سپارل',
    colSerialNo: 'سریال نمبر',
    colPoint: 'هټۍ',
    colTariff: 'تعرفه',
    colDepositAmount: 'ضمانت',
    colStatus: 'حالت',
    colActions: 'کړنې',
    statusActive: 'په کار کې',
    statusWarehouse: 'په ګودام کې',
    statusDamaged: 'ترمیم',
    tariffDeposit50: '۵۰٪ ضمانت (\u2066$20\u2069)',
    tariffAnchorZero: 'پرومو (\u2066$0\u2069)',
    tariffInStock: 'په ګودام کې',
    tariffReturned: 'راستون شوی',
    assignModalTitle: 'هټۍ ته د سکنر سپارل',
    assignModalSub: 'د تجهیزاتو ثبت او سند جوړول',
    scannerSelectLabel: 'XB-8505 سریال نمبر',
    tariffSelectLabel: 'د ضمانت طرح',
    actBtnShort: 'سند',
    returnDepositBase: 'راستنول',
    returnToStock: 'ګودام ته راستنول',
    returnDamagedShort: 'ترمیم ته',
    emptyScannersSub: 'په دې فلټر کې سکنر ونه موندل شو.',

    agentBoardTitle: 'د ساحوي استازي حد',
    topupLimitBtn: '+ ډکول',
    topupRowBtn: '+ ډکول',
    agentColLimit: 'د استازي حد',
    agentColUsed: 'کارول شوی',
    agentColAvail: 'پاتې حد',
    walletsSearchPh: 'د هټۍ یا ناحیې لټون…',
    colWelcomePack: '۵۰۰ بلونه',
    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',
    topupMethodLabel: 'د تادیې لاره',
    topupAmountLabel: 'مبلغ (؋ AFN)',
    methodFieldAgent: 'ساحوي استازی',
    availShort: 'موجود',
    emptyWalletsSub: 'د دې لټون سره هټۍ ونه موندل شوه.',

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
      express: 'تیزمارکیټ',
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
    colTin: 'TIN شمېره',
    colBrtRate: 'کچه',
    colReceipts: 'بلونه',
    colGrossRev: 'پلور',
    colCit10: '۱۰٪ CIT',
    colBrtTax: 'BRT',
    colTotalArd: 'تادیه (BRT + CIT)',
    brtTiers: {
      exempt_2m: '۰٪ (< ۲ میلیونه ؋)',
      small_03: '۰٫۳٪ BRT',
      company_4: '۴٪ BRT',
    },
    xlsxShortBtn: 'اکسل',

    actHeaderRu: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ОБОРУДОВАНИЯ ТЕЗМАРКЕТ',
    actHeaderFa: 'سند تحویل اسکنر تیزمارکیت',
    actModelLabel: 'Модель / مدل',
    actSerialLabel: 'Серийный номер / نمبر سریال',
    actStoreLabel: 'Торговая точка / فروشگاه',
    actTermsLabel: 'Условия залога / ضمانت',
    actNoteRu: 'Владелец точки обязуется бережно эксплуатировать сканер XB-8505. При возврате исправного устройства 100% залога ($20 / 1 325 ؋) возвращается на месте.',
    actSignBrand: 'د تیزمارکیټ استازی:',
    actSignPartner: 'د هټۍ خاوند:',
  },

  en: {
    heroTitle: 'Analytics',
    storeLabel: 'Store',
    quarterLabel: 'Quarter',
    downloadExcelBtn: 'ARD Report (.xlsx)',
    ledgerGmv: 'Network Revenue',
    ledgerFee: 'Commission',
    ledgerScanners: 'Active Scanners',
    ledgerDeposits: 'Deposits',
    tabOverview: 'Overview',
    tabScanners: 'Scanners',
    tabWallets: 'Wallets',
    tabAudit: 'Audit',
    tabTax: 'Taxes',
    ledgerStores: 'Stores online',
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
      scanners: 'Scanners',
      wallets: 'Wallets',
      audit: 'Audit',
      tax: 'Taxes',
    },
    loadingText: 'Loading analytics…',
    blockedTitle: 'Analytics is restricted for Cashier / Customer roles',
    blockedSub: 'Switch role to Operator, Owner, or Field Agent.',

    paybackChartTitle: 'Store Payback Forecast (30 days)',
    paybackChartSub: 'Model: projected commission of 1 active store (؋) vs $20 deposit',
    legendCommission: 'Projected Commission',
    legendDeposit: '$20 Deposit (1,325 ؋)',
    dayPrefix: 'D',
    scaleChartTitle: 'Network Scaling Potential',
    scaleChartSub: 'Model: projected monthly revenue as active stores grow',
    legendScaleRev: 'Projected Revenue',
    legendScaleCapex: 'Scanner Capex ($20)',
    stageNames: {
      s50: '50 stores',
      s100: '100 stores',
      s300: '300 stores',
      s1000: '1,000 stores',
    },
    perMonthSuffix: '/ mo',

    scannersToolbarTitle: 'XB-8505 Scanner Register',
    searchScannersPh: 'Search serial number or store…',
    filterAll: 'All',
    filterActive: 'Active',
    filterWarehouse: 'In Stock',
    assignPointBtn: 'Assign Store',
    colSerialNo: 'Serial Number',
    colPoint: 'Store',
    colTariff: 'Plan',
    colDepositAmount: 'Deposit',
    colStatus: 'Status',
    colActions: 'Actions',
    statusActive: 'Active',
    statusWarehouse: 'In Stock',
    statusDamaged: 'Repair',
    tariffDeposit50: '50% Deposit ($20)',
    tariffAnchorZero: 'Promo ($0)',
    tariffInStock: 'In Stock',
    tariffReturned: 'Returned',
    assignModalTitle: 'Assign Scanner to Store',
    assignModalSub: 'Record allocation and handover act',
    scannerSelectLabel: 'XB-8505 Serial Number',
    tariffSelectLabel: 'Deposit Plan',
    actBtnShort: 'Act',
    returnDepositBase: 'Return',
    returnToStock: 'Return to Stock',
    returnDamagedShort: 'Damaged',
    emptyScannersSub: 'No scanners match the current filter.',

    agentBoardTitle: 'Field Agent Limit',
    topupLimitBtn: '+ Top Up',
    topupRowBtn: '+ Top Up',
    agentColLimit: 'Agent Limit',
    agentColUsed: 'Used',
    agentColAvail: 'Available',
    walletsSearchPh: 'Search store or Nahia…',
    colWelcomePack: '500 Pack',
    onlineLabel: 'Online',
    offlineLabel: 'Offline',
    topupMethodLabel: 'Payment Channel',
    topupAmountLabel: 'Amount (؋ AFN)',
    methodFieldAgent: 'Field Agent',
    availShort: 'available',
    emptyWalletsSub: 'No stores match your search.',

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
      express: 'TezMarket',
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
    colTin: 'TIN',
    colBrtRate: 'Rate',
    colReceipts: 'Receipts',
    colGrossRev: 'Revenue',
    colCit10: '10% CIT',
    colBrtTax: 'BRT',
    colTotalArd: 'Total Due (BRT + CIT)',
    brtTiers: {
      exempt_2m: '0% (< 2M ؋)',
      small_03: '0.3% BRT',
      company_4: '4% BRT',
    },
    xlsxShortBtn: 'Excel',

    actHeaderRu: 'TEZMARKET HARDWARE HANDOVER ACT',
    actHeaderFa: 'سند تحویل اسکنر تیزمارکیت',
    actModelLabel: 'Model / مدل',
    actSerialLabel: 'Serial No. / نمبر سریال',
    actStoreLabel: 'Store / فروشگاه',
    actTermsLabel: 'Deposit Terms / ضمانت',
    actNoteRu: 'The store partner agrees to maintain the XB-8505 scanner in working order. 100% of the $20 (1,325 ؋) deposit is refunded upon intact return.',
    actSignBrand: 'TezMarket Representative:',
    actSignPartner: 'Store Partner:',
  },
};

function pickSelectValue(eventOrValue) {
  if (eventOrValue && typeof eventOrValue === 'object') {
    if (eventOrValue.target && eventOrValue.target.value !== undefined) {
      return eventOrValue.target.value;
    }
    if (eventOrValue.value !== undefined) {
      return eventOrValue.value;
    }
  }
  return eventOrValue ?? '';
}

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
        backgroundColor: '#ECFDF5',
        color: '#059669',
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
        backgroundColor: muted ? '#F8F9FB' : '#F3F4F7',
        border: '1px solid #E4E7EC',
        color: muted ? '#666C7A' : '#111318',
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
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

function ScannerPaybackChart({ series = [], copy, lang }) {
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
            const dayLabel = lang === 'fa' || lang === 'ps' ? formatLocalCount(pt.day, lang) : `${copy.dayPrefix}${formatLocalCount(pt.day, lang)}`;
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
  setActiveStoreId,
  stores = [],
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
  const [scanners, setScanners] = useState([]);
  const [hashAudit, setHashAudit] = useState(null);
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [taxReport, setTaxReport] = useState(null);
  const [storeTaxReports, setStoreTaxReports] = useState([]);
  const [quarter, setQuarter] = useState('2026-Q4');
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);

  const [scannerSearch, setScannerSearch] = useState('');
  const [scannerFilter, setScannerFilter] = useState('all');
  const [walletSearch, setWalletSearch] = useState('');
  const [voidSearch, setVoidSearch] = useState('');

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignScannerId, setAssignScannerId] = useState('');
  const [assignStoreId, setAssignStoreId] = useState(String(activeStoreId || 1));
  const [assignMode, setAssignMode] = useState('deposit_50');

  const [damageTarget, setDamageTarget] = useState(null);
  const [repairCostUsd, setRepairCostUsd] = useState('8');
  const [actScanner, setActScanner] = useState(null);

  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupStoreId, setTopupStoreId] = useState(String(activeStoreId || 1));
  const [topupMethod, setTopupMethod] = useState('hesabpay');
  const [topupAmount, setTopupAmount] = useState('500');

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
  }, [tab, lang, setSubCrumb]);

  const loadCloudData = async () => {
    if (isBlockedRole) return;
    setLoading(true);
    try {
      const storeNum = Number(activeStoreId || 1);
      const [ov, sc, ha, recs, tx] = await Promise.all([
        apiFetch('/api/cloud/overview'),
        apiFetch('/api/cloud/scanners'),
        apiFetch(`/api/cloud/hash-audit?store_id=${storeNum}`),
        apiFetch(`/api/pos/receipts?store_id=${storeNum}&limit=12`),
        apiFetch(`/api/cloud/tax-report?store_id=${storeNum}&quarter=${encodeURIComponent(quarter)}`),
      ]);
      setOverview(ov);
      setScanners(sc?.scanners || []);
      setHashAudit(ha);
      setRecentReceipts(recs?.receipts || []);
      setTaxReport(tx);

      const allStores = ov?.stores?.length ? ov.stores : stores;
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
  };

  useEffect(() => {
    setAssignStoreId(String(activeStoreId || 1));
    setTopupStoreId(String(activeStoreId || 1));
  }, [activeStoreId]);

  useEffect(() => {
    loadCloudData();
  }, [activeStoreId, quarter, currentUser?.role]);

  const storesList = overview?.stores?.length ? overview.stores : stores;
  const resolveStoreName = (storeId, fallbackName = '') => {
    if (storeId !== null && storeId !== undefined && storeId !== '') {
      const found = storesList.find((s) => Number(s.id) === Number(storeId));
      if (found) {
        const localized = pickLocalized(found, 'name', lang);
        if (localized) return localized;
      }
    }
    return fallbackName;
  };

  const agent = overview?.agent;
  const agentLimit = Number(agent?.agent_deposit_limit_afn || 0);
  const agentUsed = Number(agent?.agent_balance_used_afn || 0);
  const agentRemaining = agent ? Math.max(0, agentLimit - agentUsed) : 0;

  const availableScanners = useMemo(
    () => scanners.filter((s) => s.deposit_mode === 'in_stock' || s.deposit_mode === 'returned'),
    [scanners]
  );

  const filteredScanners = useMemo(() => {
    const q = scannerSearch.trim().toLowerCase();
    return scanners.filter((sc) => {
      const isActive = sc.deposit_mode === 'deposit_50' || sc.deposit_mode === 'anchor_zero';
      if (scannerFilter === 'active' && !isActive) return false;
      if (scannerFilter === 'warehouse' && isActive) return false;
      if (!q) return true;
      const storeLabel = resolveStoreName(sc.store_id, sc.store_name);
      return (
        String(sc.serial_no || '').toLowerCase().includes(q) ||
        String(storeLabel || '').toLowerCase().includes(q) ||
        String(sc.store_name || '').toLowerCase().includes(q) ||
        String(sc.act_no || '').toLowerCase().includes(q)
      );
    });
  }, [scanners, scannerSearch, scannerFilter, storesList, lang]);

  const filteredStores = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    if (!q) return storesList;
    return storesList.filter((s) => {
      const localName = pickLocalized(s, 'name', lang);
      const localNahia = getNahiaName(s.nahia, lang);
      return (
        String(localName || '').toLowerCase().includes(q) ||
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.nahia || '').toLowerCase().includes(q) ||
        String(localNahia || '').toLowerCase().includes(q)
      );
    });
  }, [storesList, walletSearch, lang]);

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
  }, [overview?.void_scans, voidSearch, storesList, lang]);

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

  const openAssignModal = (scanner = null) => {
    setAssignScannerId(scanner ? String(scanner.id) : '');
    setAssignStoreId(String(activeStoreId || storesList[0]?.id || 1));
    setAssignMode('deposit_50');
    setAssignModalOpen(true);
  };

  const openTopupModal = (store = null) => {
    setTopupStoreId(String(store?.id || activeStoreId || storesList[0]?.id || 1));
    setTopupAmount('500');
    setTopupModalOpen(true);
  };

  const handleAssignScanner = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/api/cloud/scanners/assign', {
        method: 'POST',
        body: {
          scanner_id: assignScannerId ? Number(assignScannerId) : null,
          store_id: Number(assignStoreId),
          deposit_mode: assignMode,
        },
      });
      setFeedback({
        tone: 'emerald',
        text: `${res.scanner.serial_no} · ${resolveStoreName(res.scanner.store_id, res.scanner.store_name)}`,
      });
      setAssignScannerId('');
      setAssignModalOpen(false);
      await loadCloudData();
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    }
  };

  const handleReturnScanner = async (scanner, condition, repairUsd = 0) => {
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/cloud/scanners/${scanner.id}/return`, {
        method: 'POST',
        body: { condition, repair_cost_usd: Number(repairUsd) || 0 },
      });
      setFeedback({
        tone: 'emerald',
        text: `${res.scanner.serial_no} · ${pt('refundedLabel')} ${formatUsd(res.scanner.refund_usd)}`,
      });
      setDamageTarget(null);
      await loadCloudData();
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    }
  };

  const handleTopupSubmit = async (e) => {
    e.preventDefault();
    const targetId = Number(topupStoreId || activeStoreId || 1);
    setFeedback(null);
    try {
      const amt = Number(normalizeDigits(topupAmount));
      const res = await apiFetch(`/api/cloud/wallets/${targetId}/topup`, {
        method: 'POST',
        body: {
          method: topupMethod,
          amount_afn: amt,
          reference: `${topupMethod.toUpperCase()}-${Date.now()}`,
        },
      });
      setFeedback({
        tone: 'emerald',
        text: `${pickLocalized(res.store, 'name', lang)} · +${formatAfn(amt, lang)} → ${formatAfn(res.store.wallet_balance_afn, lang)}`,
      });
      setTopupModalOpen(false);
      await Promise.all([loadCloudData(), onRefreshBootstrap?.()]);
    } catch (err) {
      setFeedback({ tone: 'danger', text: err.message });
    }
  };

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
      a.download = `tezmarket_ard_tax_${sid}_${quarter}.xlsx`;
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
  const scannerSummary = overview?.scanner_summary || {};
  const selectedTopupStore = storesList.find((s) => Number(s.id) === Number(topupStoreId)) || storesList[0];

  const cloudTabs = [
    { id: 'overview', label: copy.tabOverview },
    { id: 'scanners', label: copy.tabScanners },
    { id: 'wallets', label: copy.tabWallets },
    { id: 'audit', label: copy.tabAudit },
    { id: 'tax', label: copy.tabTax },
  ];

  const tariffLabel = (mode) => {
    if (mode === 'deposit_50') return copy.tariffDeposit50;
    if (mode === 'anchor_zero') return copy.tariffAnchorZero;
    if (mode === 'returned') return copy.tariffReturned;
    return copy.tariffInStock;
  };

  const storeSelectOptions = storesList.map((s) => ({
    value: String(s.id),
    label: pickLocalized(s, 'name', lang),
  }));

  const quarterOptions = [
    { value: '2026-Q4', label: '2026-Q4' },
    { value: '2026-Q3', label: '2026-Q3' },
  ];

  const assignScannerOptions = [
    {
      value: '',
      label: `${pt('autoSelectSn')} (${availableScanners.length})`,
    },
    ...availableScanners.map((sc) => ({
      value: String(sc.id),
      label: sc.serial_no,
      badge: tariffLabel(sc.deposit_mode),
    })),
  ];

  const assignTariffOptions = [
    { value: 'deposit_50', label: t('cloud.deposit50') },
    { value: 'anchor_zero', label: t('cloud.anchorZero') },
  ];

  const topupStoreOptions = storesList.map((s) => ({
    value: String(s.id),
    label: pickLocalized(s, 'name', lang),
    badge: formatAfn(s.wallet_balance_afn, lang),
  }));

  const topupMethodOptions = [
    { value: 'hesabpay', label: 'HesabPay QR (حساب‌پی)' },
    { value: 'mpaisa', label: 'M-Paisa (Roshan)' },
    {
      value: 'field_agent',
      label: `${copy.methodFieldAgent}${agent?.name ? ` · ${agent.name}` : ''}`,
      badge: `${copy.availShort} ${formatAfn(agentRemaining, lang)}`,
    },
  ];

  const taxHasData = taxRows.some(
    (r) => Number(r.receipt_count || 0) > 0 || Number(r.gross_revenue_afn || 0) > 0
  );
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

  const scannerActions = (sc) => {
    const isAssigned = sc.deposit_mode === 'deposit_50' || sc.deposit_mode === 'anchor_zero';
    const hasDeposit = Number(sc.deposit_usd || 0) > 0;
    const returnLabel = hasDeposit ? copy.returnDepositBase : copy.returnToStock;
    return (
      <>
        {!isAssigned ? (
          <button type="button" className="button secondary small" onClick={() => openAssignModal(sc)}>
            {copy.assignPointBtn}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="button secondary small"
              onClick={() => handleReturnScanner(sc, 'intact', 0)}
            >
              {returnLabel}
            </button>
            <button
              type="button"
              className="button danger small"
              title={t('cloud.returnDamaged')}
              onClick={() => {
                setDamageTarget(sc);
                setRepairCostUsd('8');
              }}
            >
              {copy.returnDamagedShort}
            </button>
          </>
        )}
        <button type="button" className="button secondary small" onClick={() => setActScanner(sc)}>
          {copy.actBtnShort}
        </button>
      </>
    );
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

      {!overview && loading && <div className="data-panel loading-panel">{copy.loadingText}</div>}

      {/* TAB 1: OVERVIEW — stat strip, one chart (switchable), per-store comparison */}
      {tabContentKey === 'overview' && overview && (
        <>
          <StatStrip
            label={copy.heroTitle}
            items={[
              { key: 'gmv', label: copy.ledgerGmv, value: formatAfn(overview.total_gmv_afn, lang) },
              {
                key: 'fee',
                label: copy.ledgerFee,
                value: formatAfn(overview.total_fee_afn, lang),
                progress: Number(overview.total_gmv_afn) > 0 ? Math.min(1, (Number(overview.total_fee_afn) / Number(overview.total_gmv_afn)) * 10) : 0,
                tone: 'accent',
              },
              {
                key: 'scanners',
                label: copy.ledgerScanners,
                value: (
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    {formatLocalCount(scannerSummary.assigned ?? 0, lang)} / {formatLocalCount(scannerSummary.total ?? 0, lang)}
                  </span>
                ),
                ring: Number(scannerSummary.total) > 0 ? Number(scannerSummary.assigned || 0) / Number(scannerSummary.total) : 0,
                onClick: () => {
                  setTab('scanners');
                  setFeedback(null);
                },
              },
              {
                key: 'deposits',
                label: copy.ledgerDeposits,
                value: <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatUsd(scannerSummary.deposits_held_usd)}</span>,
                onClick: () => {
                  setTab('scanners');
                  setFeedback(null);
                },
              },
              {
                key: 'online',
                label: copy.ledgerStores,
                value: (
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    {formatLocalCount(onlineStores, lang)} / {formatLocalCount(storesList.length, lang)}
                  </span>
                ),
                ring: storesList.length ? onlineStores / storesList.length : 0,
                tone: 'success',
              },
            ]}
          />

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
              <ScannerPaybackChart series={unitEcon.payback_30d_series} copy={copy} lang={lang} />
            ) : (
              <NetworkScaleChart copy={copy} lang={lang} />
            )}
          </section>

          {compareRows.length > 0 && (
            <section className="cloud-section">
              <PageHeader
                title={<>{copy.compareTitle} · <bdi dir="ltr">{quarter}</bdi></>}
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

      {/* TAB 2: SCANNERS */}
      {tabContentKey === 'scanners' && (
        <>
          <div className="cloud-toolbar">
            {searchBox(scannerSearch, setScannerSearch, copy.searchScannersPh)}
            <button
              type="button"
              className="button primary cloud-add"
              disabled={availableScanners.length === 0}
              onClick={() => openAssignModal(null)}
              aria-label={copy.assignPointBtn}
              title={copy.assignPointBtn}
            >
              <span aria-hidden="true">+</span>
              <span className="cloud-add-label">{copy.assignPointBtn}</span>
            </button>
          </div>
          <Segmented
            ariaLabel={copy.colStatus}
            value={scannerFilter}
            onChange={setScannerFilter}
            options={[
              { value: 'all', label: copy.filterAll },
              { value: 'active', label: copy.filterActive },
              { value: 'warehouse', label: copy.filterWarehouse },
            ]}
          />

          {filteredScanners.length === 0 ? (
            <EmptyState compact title={t('common.empty')} subtitle={copy.emptyScannersSub} />
          ) : isPhone ? (
            <DataCardList className="cloud-cards" label={copy.scannersToolbarTitle}>
              {filteredScanners.map((sc) => {
                const isAssigned = sc.deposit_mode === 'deposit_50' || sc.deposit_mode === 'anchor_zero';
                const isDamaged = sc.condition === 'damaged';
                return (
                  <DataCard
                    key={sc.id}
                    title={<span dir="ltr" className="cloud-mono">{sc.serial_no}</span>}
                    subtitle={resolveStoreName(sc.store_id, sc.store_name) || pt('warehouseAddress')}
                    status={{
                      label: isDamaged ? copy.statusDamaged : isAssigned ? copy.statusActive : copy.statusWarehouse,
                      tone: isDamaged ? 'danger' : isAssigned ? 'emerald' : 'neutral',
                    }}
                    amount={<span dir="ltr">{formatUsd(sc.deposit_usd)}</span>}
                    amountSub={copy.colDepositAmount}
                    facts={[{ label: copy.colTariff, value: tariffLabel(sc.deposit_mode) }]}
                    actions={scannerActions(sc)}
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
                      <th scope="col">{copy.colSerialNo}</th>
                      <th scope="col">{copy.colPoint}</th>
                      <th scope="col">{copy.colTariff}</th>
                      <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                        {copy.colDepositAmount}
                      </th>
                      <th scope="col">{copy.colStatus}</th>
                      <th scope="col" className="right" style={{ textAlign: 'end' }}>
                        {copy.colActions}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredScanners.map((sc) => {
                      const isAssigned = sc.deposit_mode === 'deposit_50' || sc.deposit_mode === 'anchor_zero';
                      const isDamaged = sc.condition === 'damaged';
                      return (
                        <tr key={sc.id}>
                          <td>
                            <MonoPill>{sc.serial_no}</MonoPill>
                          </td>
                          <td>{resolveStoreName(sc.store_id, sc.store_name) || pt('warehouseAddress')}</td>
                          <td>{tariffLabel(sc.deposit_mode)}</td>
                          <td className="number-value">
                            <span dir="ltr">{formatUsd(sc.deposit_usd)}</span>
                          </td>
                          <td>
                            <Badge tone={isDamaged ? 'danger' : isAssigned ? 'emerald' : 'neutral'}>
                              {isDamaged ? copy.statusDamaged : isAssigned ? copy.statusActive : copy.statusWarehouse}
                            </Badge>
                          </td>
                          <td style={{ textAlign: 'end' }}>
                            <div className="row-actions" style={{ display: 'inline-flex', justifyContent: 'flex-end', gap: 8 }}>
                              {scannerActions(sc)}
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
      )}

      {/* TAB 3: WALLETS — agent limit strip, one store list */}
      {tabContentKey === 'wallets' && (
        <>
          <StatStrip
            label={`${copy.agentBoardTitle}${agent?.name ? ` · ${agent.name}` : ''}`}
            items={[
              { key: 'limit', label: copy.agentColLimit, value: formatAfn(agentLimit, lang) },
              {
                key: 'used',
                label: copy.agentColUsed,
                value: formatAfn(agentUsed, lang),
                progress: agentLimit > 0 ? agentUsed / agentLimit : 0,
                tone: agentLimit > 0 && agentUsed / agentLimit > 0.8 ? 'danger' : 'accent',
              },
              { key: 'avail', label: copy.agentColAvail, value: formatAfn(agentRemaining, lang), tone: 'success' },
            ]}
          />
          {searchBox(walletSearch, setWalletSearch, copy.walletsSearchPh)}

          {filteredStores.length === 0 ? (
            <EmptyState compact title={t('common.empty')} subtitle={copy.emptyWalletsSub} />
          ) : isPhone ? (
            <DataCardList className="cloud-cards" label={pt('walletsTitle')}>
              {filteredStores.map((s) => (
                <DataCard
                  key={s.id}
                  title={pickLocalized(s, 'name', lang)}
                  subtitle={getNahiaName(s.nahia, lang)}
                  status={storeState(s)}
                  amount={formatAfn(s.wallet_balance_afn, lang)}
                  amountSub={pt('walletLabel')}
                  facts={[
                    {
                      label: copy.colWelcomePack,
                      value: (
                        <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                          {formatLocalCount(s.free_receipts_remaining, lang)} / {formatLocalCount(500, lang)}
                        </span>
                      ),
                    },
                  ]}
                  actions={
                    <button type="button" className="button secondary small" onClick={() => openTopupModal(s)}>
                      {copy.topupRowBtn}
                    </button>
                  }
                />
              ))}
            </DataCardList>
          ) : (
            <section className="data-panel">
              <div className="data-toolbar">
                <div className="toolbar-title">
                  <strong>{pt('walletsTitle')}</strong>
                  <span className="tabular">{formatLocalCount(filteredStores.length, lang)}</span>
                </div>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">{pt('colStore')}</th>
                      <th scope="col" className="right number-value" style={{ textAlign: 'end' }}>
                        {pt('colWallet')}
                      </th>
                      <th scope="col">{copy.colWelcomePack}</th>
                      <th scope="col">{pt('colStatusGrace')}</th>
                      <th scope="col" className="right" style={{ textAlign: 'end' }}>
                        {pt('colAction')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStores.map((s) => {
                      const state = storeState(s);
                      return (
                        <tr key={s.id}>
                          <td>
                            <strong>{pickLocalized(s, 'name', lang)}</strong>
                            <span className="cell-secondary">{getNahiaName(s.nahia, lang)}</span>
                          </td>
                          <td className="number-value">{formatAfn(s.wallet_balance_afn, lang)}</td>
                          <td>
                            <Badge tone={s.free_receipts_remaining > 0 ? 'sky' : 'neutral'}>
                              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                                {formatLocalCount(s.free_receipts_remaining, lang)} / {formatLocalCount(500, lang)}
                              </span>
                            </Badge>
                          </td>
                          <td>
                            <Badge tone={state.tone}>{state.label}</Badge>
                          </td>
                          <td style={{ textAlign: 'end' }}>
                            <div className="row-actions" style={{ display: 'inline-flex', justifyContent: 'flex-end', gap: 8 }}>
                              <button type="button" className="button secondary small" onClick={() => openTopupModal(s)}>
                                {copy.topupRowBtn}
                              </button>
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
      )}

      {/* TAB 4: AUDIT — chain status strip, receipts | cancelled scans */}
      {tabContentKey === 'audit' && (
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
                  ring: Number(hashAudit.total_receipts) > 0 ? Number(hashAudit.verified_count || 0) / Number(hashAudit.total_receipts) : 1,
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
              ) : isPhone ? (
                <DataCardList className="cloud-cards" label={pt('hashAuditTitle')}>
                  {recentReceipts.map((r) => (
                    <DataCard
                      key={r.id}
                      title={<span dir="ltr" className="cloud-mono">{r.receipt_no}</span>}
                      subtitle={formatDualDate(r.created_at, lang)}
                      status={{ label: copy.channels[r.sale_channel] || r.sale_channel, tone: 'neutral' }}
                      amount={formatAfn(r.total_afn, lang)}
                      facts={[
                        {
                          label: copy.colPrevNextHash,
                          value: (
                            <span dir="ltr" className="cloud-mono cloud-hash">
                              {String(r.prev_hash || '').slice(0, 6)}… → {String(r.receipt_hash || '').slice(0, 8)}…
                            </span>
                          ),
                        },
                      ]}
                    />
                  ))}
                </DataCardList>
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
                                <span style={{ color: 'var(--muted, #666C7A)', fontSize: 12 }} aria-hidden="true">→</span>
                                <MonoPill>{String(r.receipt_hash || '').slice(0, 12)}…</MonoPill>
                              </div>
                            </td>
                            <td className="number-value" style={{ fontWeight: 400, color: 'var(--muted, #666C7A)' }}>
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
              ) : isPhone ? (
                <DataCardList className="cloud-cards" label={pt('antiFraudTitle')}>
                  {filteredVoids.map((v) => (
                    <DataCard
                      key={v.id}
                      title={v.product_name}
                      subtitle={resolveStoreName(v.store_id, v.store_name) || `#${v.store_id}`}
                      status={{
                        label: copy.voidReasons[v.reason] || v.reason,
                        tone: v.reason === 'afda_expired_blocked' ? 'danger' : 'saffron',
                      }}
                      amount={formatAfn(v.price_afn, lang)}
                      facts={[
                        { label: pt('colTime'), value: formatDualDate(v.created_at, lang) },
                        v.barcode ? { label: copy.colBarcode, value: <span dir="ltr" className="cloud-mono">{v.barcode}</span> } : null,
                      ].filter(Boolean)}
                    />
                  ))}
                </DataCardList>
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
                            <td className="number-value" style={{ fontWeight: 400, color: 'var(--muted, #666C7A)' }}>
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

      {/* TAB 5: TAXES — centered quarter switch, totals strip, per-store cards */}
      {tabContentKey === 'tax' && taxReport && (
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
                progress: taxTotals.taxableAfn + taxTotals.exemptRevenueAfn > 0 ? taxTotals.taxableAfn / (taxTotals.taxableAfn + taxTotals.exemptRevenueAfn) : 0,
              },
            ]}
          />

          <PageHeader title={copy.taxBreakdownTitle} meta={formatLocalCount(taxRows.length, lang)} />
          {isPhone ? (
            <DataCardList className="cloud-cards" label={copy.taxBreakdownTitle}>
              {taxRows.map((row) => {
                const st = row.store || {};
                const hasData = Number(row.receipt_count || 0) > 0 || Number(row.gross_revenue_afn || 0) > 0;
                const tierLabel = copy.brtTiers[row.brt_tier] || `${row.brt_rate_pct}% BRT`;
                return (
                  <DataCard
                    key={st.id || row.quarter}
                    title={pickLocalized(st, 'name', lang) || st.name}
                    subtitle={<span dir="ltr" className="cloud-mono">{st.tin || 'AFG-KBL'}</span>}
                    status={{ label: tierLabel, tone: Number(row.brt_rate_pct) === 0 ? 'emerald' : 'sky' }}
                    amount={formatAfn(row.total_tax_due_afn, lang)}
                    amountSub={copy.colTotalArd}
                    facts={[
                      { label: copy.colGrossRev, value: formatAfn(row.gross_revenue_afn, lang) },
                      { label: copy.colBrtTax, value: formatAfn(row.brt_tax_afn, lang) },
                    ]}
                    actions={
                      hasData ? (
                        <button type="button" className="button secondary small" onClick={() => handleDownloadXlsx(st.id)}>
                          <SpreadsheetIcon compact />
                          <span>{copy.downloadExcelBtn}</span>
                        </button>
                      ) : null
                    }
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
          )}
        </>
      )}

      {/* ASSIGN SCANNER MODAL */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={copy.assignModalTitle}
        subtitle={copy.assignModalSub}
        dir={dir}
      >
        <form onSubmit={handleAssignScanner} style={{ display: 'grid', gap: 16 }}>
          <div className="field">
            <label>{copy.scannerSelectLabel}</label>
            <DropdownSelect
              ariaLabel={copy.scannerSelectLabel}
              size="md"
              value={String(assignScannerId)}
              onChange={(e) => setAssignScannerId(String(pickSelectValue(e)))}
              options={assignScannerOptions}
            />
          </div>

          <div className="field">
            <label>{copy.storeLabel}</label>
            <DropdownSelect
              ariaLabel={copy.storeLabel}
              size="md"
              value={String(assignStoreId)}
              onChange={(e) => setAssignStoreId(String(pickSelectValue(e)))}
              options={storeSelectOptions}
            />
          </div>

          <div className="field">
            <label>{copy.tariffSelectLabel}</label>
            <DropdownSelect
              ariaLabel={copy.tariffSelectLabel}
              size="md"
              value={assignMode}
              onChange={(e) => setAssignMode(String(pickSelectValue(e)))}
              options={assignTariffOptions}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setAssignModalOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button primary"
              disabled={availableScanners.length === 0}
            >
              {t('cloud.assignScanner')}
            </button>
          </div>
        </form>
      </Modal>

      {/* WALLET TOP-UP MODAL */}
      <Modal
        open={topupModalOpen}
        onClose={() => setTopupModalOpen(false)}
        title={t('cloud.topupWallet')}
        subtitle={selectedTopupStore ? pickLocalized(selectedTopupStore, 'name', lang) : ''}
        dir={dir}
      >
        <form onSubmit={handleTopupSubmit} style={{ display: 'grid', gap: 16 }}>
          <div className="field">
            <label>{copy.storeLabel}</label>
            <DropdownSelect
              ariaLabel={copy.storeLabel}
              size="md"
              value={String(topupStoreId)}
              onChange={(e) => setTopupStoreId(String(pickSelectValue(e)))}
              options={topupStoreOptions}
            />
          </div>

          <div className="field">
            <label>{copy.topupMethodLabel}</label>
            <DropdownSelect
              ariaLabel={copy.topupMethodLabel}
              size="md"
              value={topupMethod}
              onChange={(e) => setTopupMethod(String(pickSelectValue(e)))}
              options={topupMethodOptions}
            />
          </div>

          <div className="field">
            <label>{copy.topupAmountLabel}</label>
            <input
              type="text"
              dir="ltr"
              className="input"
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value)}
              placeholder={pt('topupAmountPh')}
              required
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setTopupModalOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button type="submit" className="button primary">
              {t('common.confirm')}
            </button>
          </div>
        </form>
      </Modal>

      {/* DAMAGED SCANNER RETURN MODAL */}
      <Modal
        open={Boolean(damageTarget)}
        onClose={() => setDamageTarget(null)}
        title={t('cloud.returnDamaged')}
        subtitle={damageTarget?.serial_no ? <MonoPill>{damageTarget.serial_no}</MonoPill> : undefined}
        dir={dir}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="field">
            <label>{pt('repairCostLabel')}</label>
            <input
              type="text"
              dir="ltr"
              className="input"
              value={repairCostUsd}
              onChange={(e) => setRepairCostUsd(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setDamageTarget(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="button danger"
              onClick={() => handleReturnScanner(damageTarget, 'damaged', normalizeDigits(repairCostUsd))}
            >
              {t('common.confirm')}
            </button>
          </div>
        </div>
      </Modal>

      {/* BILINGUAL HANDOVER ACT MODAL */}
      <Modal
        open={Boolean(actScanner)}
        onClose={() => setActScanner(null)}
        title={t('cloud.handoverAct')}
        subtitle={
          actScanner ? (
            <span dir="ltr">{`${actScanner.serial_no} · ${actScanner.act_no || 'DRAFT'}`}</span>
          ) : undefined
        }
        dir={dir}
        wide
      >
        {actScanner && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  fontWeight: 600,
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--line, #E4E7EC)',
                }}
              >
                <span>{copy.actHeaderRu}</span>
                <span dir="rtl">{copy.actHeaderFa}</span>
              </div>

              <div className="report-rows" style={{ padding: 0 }}>
                <div>
                  <span className="muted">{copy.actModelLabel}</span>
                  <strong>{actScanner.model} (USB HID 2D CMOS)</strong>
                </div>
                <div>
                  <span className="muted">{copy.actSerialLabel}</span>
                  <MonoPill>{actScanner.serial_no}</MonoPill>
                </div>
                <div>
                  <span className="muted">{copy.actStoreLabel}</span>
                  <strong>{resolveStoreName(actScanner.store_id, actScanner.store_name) || pt('warehouseAddress')}</strong>
                </div>
                <div>
                  <span className="muted">{copy.actTermsLabel}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {tariffLabel(actScanner.deposit_mode)} —{' '}
                    <span dir="ltr">{formatUsd(actScanner.deposit_usd)}</span> ({formatAfn(actScanner.deposit_afn, lang)})
                  </strong>
                </div>
              </div>

              <div dir="rtl" style={{ lineHeight: 1.6, paddingBlock: 4 }}>
                مالک فروشگاه متعهد می‌شود اسکنر XB-8505 را سالم نگه دارد. در صورت بازگشت سالم اسکنر، ۱۰۰٪ ضمانت ($20 / ۱٬۳۲۵ ؋) مسترد می‌گردد.
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--muted, #666C7A)', lineHeight: 1.55 }}>
                {copy.actNoteRu}
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 16,
                  paddingTop: 12,
                  borderTop: '1px solid var(--line, #E4E7EC)',
                }}
              >
                <span>{copy.actSignBrand} _____________</span>
                <span>{copy.actSignPartner} _____________</span>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setActScanner(null)}
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => window.print()}
              >
                {t('common.print')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
