import { useCallback, useEffect, useMemo, useState } from 'react';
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
  DropdownSelect,
  EmptyState,
  Modal,
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { getNahiaName } from '../express/expressLocale.js';
import { createPosT } from './posLocale.js';

const MONO_FONT = "var(--font-mono, 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)";
const EMPTY_STORES = [];

const WALLET_COPY = {
  ru: {
    rangeToday: 'Сегодня',
    range7d: '7 дней',
    range30d: '30 дней',
    rangeAll: 'Все',
    dateFromLabel: 'С',
    dateToLabel: 'По',
    storeLabel: 'Точка',
    allStores: 'Все точки',
    pnlLabel: 'Финансовый результат',
    cardRevenueTitle: 'Общая выручка',
    cardRevenueSub: (paid, debt) => `Оплачено: ${paid} · В долг: ${debt}`,
    cardPurchasesTitle: 'Закупки (склад)',
    cardPurchasesSub: (count) => `Накладных: ${count}`,
    cardExpensesTitle: 'ЗП и расходы сотрудников',
    cardExpensesSub: (payroll, other) => `ЗП/авансы: ${payroll} · Прочие: ${other}`,
    cardProfitTitle: 'Итоговый баланс (прибыль)',
    cardProfitSub: (fee) => `Оплач. выручка − Закупки − Расходы/ЗП − Комиссия (${fee})`,
    subTabStaffShort: 'Сотрудники',
    subTabStaff: 'Сотрудники и ЗП',
    subTabExpensesShort: 'Расходы',
    subTabExpenses: 'Журнал расходов и выплат',
    subTabPlatformShort: 'Платформа',
    subTabPlatform: 'Баланс платформы',
    payrollTotalLabel: 'Фонд оплаты труда',
    perMonth: '/ мес',
    addStaffBtn: '+ Добавить сотрудника',
    editStaffBtn: 'Изменить',
    deleteStaffBtn: 'Удалить',
    payStaffBtn: 'Выплатить ЗП / Расход',
    salaryLabel: 'Оклад',
    phoneLabel: 'Телефон',
    roleLabel: 'Должность / роль',
    fullNameLabel: 'ФИО сотрудника',
    monthlySalaryLabel: 'Месячный оклад (؋ AFN)',
    staffModalAddTitle: 'Новый сотрудник',
    staffModalAddSub: 'Добавление сотрудника точки в штат и фонд оплаты труда',
    staffModalEditTitle: 'Редактировать сотрудника',
    staffModalEditSub: 'Обновление должности, телефона и месячного оклада',
    staffSavedMsg: 'Сотрудник сохранён',
    staffDeletedMsg: 'Сотрудник удалён из активного штата',
    emptyStaffTitle: 'Сотрудники не добавлены',
    emptyStaffSub: 'Добавьте кассиров, сборщиков или менеджера склада для учёта окладов и выплат.',
    addExpenseBtn: '+ Записать расход / ЗП',
    expenseModalTitle: 'Записать расход или выплату ЗП',
    expenseModalSub: 'Сумма учитывается в итоговом балансе точки за выбранную дату',
    expenseSavedMsg: 'Расход / выплата записана',
    expenseDeletedMsg: 'Запись расхода удалена',
    categoryLabel: 'Категория',
    employeeOptionalLabel: 'Сотрудник (необязательно)',
    noEmployeeOption: 'Общий расход точки (без привязки)',
    amountAfnLabel: 'Сумма (؋ AFN)',
    dateLabel: 'Дата',
    noteLabel: 'Комментарий',
    notePh: 'Например: Оклад за декабрь, доставка со склада…',
    deleteBtn: 'Удалить',
    emptyExpensesTitle: 'Расходов за период нет',
    emptyExpensesSub: 'Запишите выплату зарплаты, аванс, транспорт или аренду.',
    categories: {
      salary: 'Зарплата',
      advance: 'Аванс',
      bonus: 'Премия',
      transport: 'Транспорт',
      rent_util: 'Аренда / Коммунальные',
      other: 'Прочий расход',
    },
    agentBoardTitle: 'Лимит полевого агента',
    agentColLimit: 'Лимит агента',
    agentColUsed: 'Использовано',
    agentColAvail: 'Доступно',
    walletsSearchPh: 'Поиск точки или нахии…',
    colWelcomePack: 'Пакет 500 чеков',
    onlineLabel: 'В сети',
    offlineLabel: 'Офлайн',
    topupRowBtn: '+ Пополнить',
    topupMethodLabel: 'Канал пополнения',
    topupAmountLabel: 'Сумма (؋ AFN)',
    methodFieldAgent: 'Полевой агент',
    availShort: 'доступно',
    emptyWalletsSub: 'По поисковому запросу точек не найдено.',
    platformSubTitle: 'Предоплатный баланс комиссии платформы MS GO',
    loadingText: 'Загружаем финансовые показатели…',
    saveBtn: 'Сохранить',
    invalidAmountMsg: 'Введите сумму больше 0 ؋',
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
    pnlLabel: 'Financial summary',
    cardRevenueTitle: 'Total Revenue',
    cardRevenueSub: (paid, debt) => `Paid: ${paid} · On credit: ${debt}`,
    cardPurchasesTitle: 'Purchases (Stock)',
    cardPurchasesSub: (count) => `Invoices: ${count}`,
    cardExpensesTitle: 'Payroll & Staff Expenses',
    cardExpensesSub: (payroll, other) => `Payroll/adv: ${payroll} · Other: ${other}`,
    cardProfitTitle: 'Net Balance (Profit)',
    cardProfitSub: (fee) => `Paid rev − Purchases − Expenses/Payroll − Fee (${fee})`,
    subTabStaffShort: 'Staff',
    subTabStaff: 'Staff & Payroll',
    subTabExpensesShort: 'Expenses',
    subTabExpenses: 'Expenses & Payouts Ledger',
    subTabPlatformShort: 'Platform',
    subTabPlatform: 'Platform Balance',
    payrollTotalLabel: 'Monthly payroll',
    perMonth: '/ mo',
    addStaffBtn: '+ Add Employee',
    editStaffBtn: 'Edit',
    deleteStaffBtn: 'Remove',
    payStaffBtn: 'Pay Salary / Expense',
    salaryLabel: 'Salary',
    phoneLabel: 'Phone',
    roleLabel: 'Role / Position',
    fullNameLabel: 'Full Name',
    monthlySalaryLabel: 'Monthly Salary (؋ AFN)',
    staffModalAddTitle: 'New Employee',
    staffModalAddSub: 'Add a store team member to payroll tracking',
    staffModalEditTitle: 'Edit Employee',
    staffModalEditSub: 'Update position, phone, and monthly salary',
    staffSavedMsg: 'Employee saved',
    staffDeletedMsg: 'Employee removed from active roster',
    emptyStaffTitle: 'No employees yet',
    emptyStaffSub: 'Add cashiers, pickers, or warehouse managers to track payroll and payouts.',
    addExpenseBtn: '+ Record Expense / Payroll',
    expenseModalTitle: 'Record Expense or Salary Payout',
    expenseModalSub: 'Included in the store net balance for the selected date',
    expenseSavedMsg: 'Expense / payout recorded',
    expenseDeletedMsg: 'Expense deleted',
    categoryLabel: 'Category',
    employeeOptionalLabel: 'Employee (optional)',
    noEmployeeOption: 'Store operating expense (no employee)',
    amountAfnLabel: 'Amount (؋ AFN)',
    dateLabel: 'Date',
    noteLabel: 'Comment',
    notePh: 'e.g. Monthly salary, Mandawi transport…',
    deleteBtn: 'Delete',
    emptyExpensesTitle: 'No expenses in this period',
    emptyExpensesSub: 'Record a salary payout, advance, transport, or rent expense.',
    categories: {
      salary: 'Salary',
      advance: 'Advance',
      bonus: 'Bonus',
      transport: 'Transport',
      rent_util: 'Rent / Utilities',
      other: 'Other Expense',
    },
    agentBoardTitle: 'Field Agent Limit',
    agentColLimit: 'Agent Limit',
    agentColUsed: 'Used',
    agentColAvail: 'Available',
    walletsSearchPh: 'Search store or Nahia…',
    colWelcomePack: '500 Pack',
    onlineLabel: 'Online',
    offlineLabel: 'Offline',
    topupRowBtn: '+ Top Up',
    topupMethodLabel: 'Payment Channel',
    topupAmountLabel: 'Amount (؋ AFN)',
    methodFieldAgent: 'Field Agent',
    availShort: 'available',
    emptyWalletsSub: 'No stores match your search.',
    platformSubTitle: 'MS GO prepaid platform commission wallet',
    loadingText: 'Loading financials…',
    saveBtn: 'Save',
    invalidAmountMsg: 'Enter an amount greater than 0 ؋',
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
    pnlLabel: 'نتیجه مالی',
    cardRevenueTitle: 'درآمد کل',
    cardRevenueSub: (paid, debt) => `پرداخت‌شده: ${paid} · نسیه: ${debt}`,
    cardPurchasesTitle: 'خرید (انبار)',
    cardPurchasesSub: (count) => `بل‌های خرید: ${count}`,
    cardExpensesTitle: 'معاش و مصارف کارمندان',
    cardExpensesSub: (payroll, other) => `معاش/پیش‌کی: ${payroll} · سایر: ${other}`,
    cardProfitTitle: 'بیلانس نهایی (سود)',
    cardProfitSub: (fee) => `درآمد نقدی − خرید − مصارف/معاش − کمیسیون (${fee})`,
    subTabStaffShort: 'کارمندان',
    subTabStaff: 'کارمندان و معاش',
    subTabExpensesShort: 'مصارف',
    subTabExpenses: 'دفتر مصارف و پرداخت‌ها',
    subTabPlatformShort: 'پلتفرم',
    subTabPlatform: 'موجودی پلتفرم',
    payrollTotalLabel: 'مجموع معاش ماهانه',
    perMonth: '/ ماه',
    addStaffBtn: '+ افزودن کارمند',
    editStaffBtn: 'ویرایش',
    deleteStaffBtn: 'حذف',
    payStaffBtn: 'پرداخت معاش / مصرف',
    salaryLabel: 'معاش',
    phoneLabel: 'تلفن',
    roleLabel: 'سمت / نقش',
    fullNameLabel: 'نام کامل کارمند',
    monthlySalaryLabel: 'معاش ماهانه (؋ AFN)',
    staffModalAddTitle: 'کارمند جدید',
    staffModalAddSub: 'ثبت کارمند در فهرست معاشات شعبه',
    staffModalEditTitle: 'ویرایش کارمند',
    staffModalEditSub: 'به‌روزرسانی سمت، تلفن و معاش ماهانه',
    staffSavedMsg: 'کارمند ذخیره شد',
    staffDeletedMsg: 'کارمند غیرفعال شد',
    emptyStaffTitle: 'کارمندی ثبت نشده است',
    emptyStaffSub: 'صندوقدار یا مدیر انبار را برای مدیریت معاش اضافه کنید.',
    addExpenseBtn: '+ ثبت مصرف / معاش',
    expenseModalTitle: 'ثبت مصرف یا پرداخت معاش',
    expenseModalSub: 'در بیلانس خالص شعبه برای تاریخ انتخاب‌شده محاسبه می‌شود',
    expenseSavedMsg: 'مصرف / پرداخت ثبت شد',
    expenseDeletedMsg: 'مصرف حذف شد',
    categoryLabel: 'دسته‌بندی',
    employeeOptionalLabel: 'کارمند (اختیاری)',
    noEmployeeOption: 'مصرف عمومی شعبه (بدون کارمند)',
    amountAfnLabel: 'مبلغ (؋ AFN)',
    dateLabel: 'تاریخ',
    noteLabel: 'یادداشت',
    notePh: 'مثلاً: معاش ماهانه، کرایه ترانسپورت…',
    deleteBtn: 'حذف',
    emptyExpensesTitle: 'مصرفی در این بازه ثبت نشده',
    emptyExpensesSub: 'پرداخت معاش، پیش‌کی، ترانسپورت یا کرایه را ثبت کنید.',
    categories: {
      salary: 'معاش',
      advance: 'پیش‌کی',
      bonus: 'انعام',
      transport: 'ترانسپورت',
      rent_util: 'کرایه / برق و آب',
      other: 'سایر مصارف',
    },
    agentBoardTitle: 'سقف نماینده ساحوی',
    agentColLimit: 'سقف نماینده',
    agentColUsed: 'مصرف‌شده',
    agentColAvail: 'قابل شارژ',
    walletsSearchPh: 'جستجوی فروشگاه یا ناحیه…',
    colWelcomePack: 'بسته ۵۰۰ بل',
    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',
    topupRowBtn: '+ شارژ',
    topupMethodLabel: 'روش شارژ',
    topupAmountLabel: 'مبلغ (؋ AFN)',
    methodFieldAgent: 'نماینده ساحوی',
    availShort: 'موجود',
    emptyWalletsSub: 'فروشگاهی با این جستجو یافت نشد.',
    platformSubTitle: 'کیف‌پول پیش‌پرداخت کمیسیون MS GO',
    loadingText: 'در حال بارگذاری معلومات مالی…',
    saveBtn: 'ذخیره',
    invalidAmountMsg: 'مبلغ باید بیشتر از ۰ ؋ باشد',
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
    pnlLabel: 'مالي پایله',
    cardRevenueTitle: 'ټول عاید',
    cardRevenueSub: (paid, debt) => `تادیه شوی: ${paid} · په پور: ${debt}`,
    cardPurchasesTitle: 'پېرودنې (ګدام)',
    cardPurchasesSub: (count) => `اسناد: ${count}`,
    cardExpensesTitle: 'معاشونه او لګښتونه',
    cardExpensesSub: (payroll, other) => `معاش/پیشکي: ${payroll} · نور: ${other}`,
    cardProfitTitle: 'وروستی بیلانس (ګټه)',
    cardProfitSub: (fee) => `نغدي عاید − پېرود − لګښت/معاش − کمیسیون (${fee})`,
    subTabStaffShort: 'کارکوونکي',
    subTabStaff: 'کارکوونکي او معاش',
    subTabExpensesShort: 'لګښتونه',
    subTabExpenses: 'د لګښتونو او تادیاتو راجستر',
    subTabPlatformShort: 'پلیټفارم',
    subTabPlatform: 'د پلیټفارم بیلانس',
    payrollTotalLabel: 'میاشتنی معاش فنډ',
    perMonth: '/ میاشت',
    addStaffBtn: '+ کارکوونکی زیاتول',
    editStaffBtn: 'سمون',
    deleteStaffBtn: 'لرې کول',
    payStaffBtn: 'معاش / لګښت ورکول',
    salaryLabel: 'معاش',
    phoneLabel: 'تلیفون',
    roleLabel: 'دنده / رول',
    fullNameLabel: 'بشپړ نوم',
    monthlySalaryLabel: 'میاشتنی معاش (؋ AFN)',
    staffModalAddTitle: 'نوی کارکوونکی',
    staffModalAddSub: 'د هټۍ د معاشاتو لیست ته د کارکوونکي زیاتول',
    staffModalEditTitle: 'د کارکوونکي سمون',
    staffModalEditSub: 'دنده، تلیفون او میاشتنی معاش تازه کول',
    staffSavedMsg: 'کارکوونکی خوندي شو',
    staffDeletedMsg: 'کارکوونکی غیرفعال شو',
    emptyStaffTitle: 'کارکوونکي نشته',
    emptyStaffSub: 'د معاشاتو د مدیریت لپاره صندوقدار یا د ګدام مدیر زیات کړئ.',
    addExpenseBtn: '+ لګښت / معاش ثبتول',
    expenseModalTitle: 'د لګښت یا معاش ثبتول',
    expenseModalSub: 'د ټاکل شوې نیټې په خالص بیلانس کې حسابېږي',
    expenseSavedMsg: 'لګښت / تادیه ثبت شوه',
    expenseDeletedMsg: 'لګښت پاک شو',
    categoryLabel: 'کټګوري',
    employeeOptionalLabel: 'کارکوونکی (اختیاري)',
    noEmployeeOption: 'د هټۍ عمومي لګښت',
    amountAfnLabel: 'مبلغ (؋ AFN)',
    dateLabel: 'نیټه',
    noteLabel: 'یادښت',
    notePh: 'مثلاً: د میاشتې معاش، د ترانسپورت کرایه…',
    deleteBtn: 'پاکول',
    emptyExpensesTitle: 'په دې موده کې لګښت نشته',
    emptyExpensesSub: 'معاش، پیشکي، ترانسپورت یا کرایه ثبت کړئ.',
    categories: {
      salary: 'معاش',
      advance: 'پیشکي',
      bonus: 'بخشش',
      transport: 'ترانسپورت',
      rent_util: 'کرایه / برېښنا او اوبه',
      other: 'نور لګښتونه',
    },
    agentBoardTitle: 'د ساحوي استازي حد',
    agentColLimit: 'د استازي حد',
    agentColUsed: 'کارول شوی',
    agentColAvail: 'پاتې حد',
    walletsSearchPh: 'د هټۍ یا ناحیې لټون…',
    colWelcomePack: '۵۰۰ بلونه',
    onlineLabel: 'آنلاین',
    offlineLabel: 'آفلاین',
    topupRowBtn: '+ ډکول',
    topupMethodLabel: 'د تادیې لاره',
    topupAmountLabel: 'مبلغ (؋ AFN)',
    methodFieldAgent: 'ساحوي استازی',
    availShort: 'موجود',
    emptyWalletsSub: 'د دې لټون سره هټۍ ونه موندل شوه.',
    platformSubTitle: 'د MS GO د کمیسیون مخکینی والټ',
    loadingText: 'مالي معلومات پورته کېږي…',
    saveBtn: 'خوندي کول',
    invalidAmountMsg: 'مبلغ باید له ۰ ؋ زیات وي',
  },
};

const CATEGORY_TONES = {
  salary: 'sky',
  advance: 'saffron',
  bonus: 'emerald',
  transport: 'neutral',
  rent_util: 'violet',
  rent: 'violet',
  other: 'neutral',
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

function pickSelectValue(eventOrValue) {
  if (eventOrValue && typeof eventOrValue === 'object') {
    if (eventOrValue.target && eventOrValue.target.value !== undefined) return eventOrValue.target.value;
    if (eventOrValue.value !== undefined) return eventOrValue.value;
  }
  return eventOrValue ?? '';
}

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export function CloudWalletTab({
  lang = 'ru',
  dir = 'ltr',
  t,
  currentUser,
  activeStoreId = 1,
  stores = EMPTY_STORES,
  agent = null,
  isPhone = false,
  onRefreshBootstrap,
  onRefreshCloud,
  onFeedback,
}) {
  const copy = WALLET_COPY[lang] || WALLET_COPY.ru;
  const pt = createPosT(lang);
  const isOperator = currentUser?.role === 'operator';
  const showStorePicker = isOperator && stores.length > 1;

  const [storeFilter, setStoreFilter] = useState(() => String(activeStoreId || 1));
  const [rangePreset, setRangePreset] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [subTab, setSubTab] = useState('staff');

  const [finance, setFinance] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [walletSearch, setWalletSearch] = useState('');

  // Staff modal state
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    full_name: '',
    role_title: '',
    phone: '+93700',
    monthly_salary_afn: '',
  });
  const [staffModalErr, setStaffModalErr] = useState('');

  // Expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    category: 'salary',
    staff_id: '',
    amount_afn: '',
    expense_date: getKabulTodayIso(),
    note: '',
  });
  const [expenseModalErr, setExpenseModalErr] = useState('');

  // Platform topup modal state
  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupStoreId, setTopupStoreId] = useState(String(activeStoreId || 1));
  const [topupMethod, setTopupMethod] = useState('hesabpay');
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupModalErr, setTopupModalErr] = useState('');

  useEffect(() => {
    setStoreFilter(String(activeStoreId || 1));
    setTopupStoreId(String(activeStoreId || 1));
  }, [activeStoreId]);

  const effectiveTargetStoreId = useMemo(() => {
    if (storeFilter && storeFilter !== 'all') return Number(storeFilter);
    return Number(activeStoreId || stores[0]?.id || 1);
  }, [storeFilter, activeStoreId, stores]);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (storeFilter && storeFilter !== 'all') {
        qs.set('store_id', String(storeFilter));
      }
      qs.set('date_from', dateFrom);
      qs.set('date_to', dateTo);
      const res = await apiFetch(`/api/cloud/finance?${qs.toString()}`);
      setFinance(res);
    } catch (err) {
      setError(err?.message || 'Error');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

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

  const summary = finance?.summary || finance || {};
  const totalRevenue = Number(summary.total_revenue_afn ?? 0);
  const paidRevenue = Number(summary.paid_revenue_afn ?? 0);
  const unpaidRevenue = Number(summary.unpaid_nasiya_afn ?? summary.unpaid_revenue_afn ?? 0);
  const purchasesTotal = Number(summary.total_purchases_afn ?? 0);
  const purchasesCount = Number(summary.purchases_count ?? 0);
  const staffExpensesTotal = Number(summary.total_staff_expenses_afn ?? 0);
  const salaryPaid = Number(summary.salary_paid_afn ?? summary.payroll_expenses_afn ?? 0);
  const otherExpenses = Number(summary.other_expenses_afn ?? 0);
  const commissionTotal = Number(summary.total_commission_afn ?? summary.total_fee_afn ?? 0);
  const netProfit = Number(
    summary.net_profit_afn ??
      (paidRevenue - purchasesTotal - staffExpensesTotal - commissionTotal)
  );
  const staffList = useMemo(
    () => (Array.isArray(finance?.staff) ? finance.staff.filter((m) => m.active !== 0 && m.active !== false) : []),
    [finance]
  );
  const expensesList = useMemo(
    () => (Array.isArray(finance?.expenses) ? finance.expenses : []),
    [finance]
  );
  const monthlyPayroll = useMemo(() => {
    if (summary.monthly_payroll_afn !== undefined && summary.monthly_payroll_afn !== null) {
      return Number(summary.monthly_payroll_afn);
    }
    return staffList.reduce((acc, m) => acc + Number(m.monthly_salary_afn || 0), 0);
  }, [summary.monthly_payroll_afn, staffList]);

  const openAddStaffModal = () => {
    setEditingStaff(null);
    setStaffForm({
      full_name: '',
      role_title: '',
      phone: '+93700',
      monthly_salary_afn: '',
    });
    setStaffModalErr('');
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (emp) => {
    setEditingStaff(emp);
    setStaffForm({
      full_name: emp.full_name || emp.name || '',
      role_title: emp.role_title || emp.position || '',
      phone: emp.phone || '',
      monthly_salary_afn: String(emp.monthly_salary_afn ?? ''),
    });
    setStaffModalErr('');
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setStaffModalErr('');
    const fullName = staffForm.full_name.trim();
    if (!fullName) {
      setStaffModalErr(copy.fullNameLabel);
      return;
    }
    const salaryNum = Number(normalizeDigits(staffForm.monthly_salary_afn || '0'));
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      setStaffModalErr(copy.invalidAmountMsg);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        store_id: editingStaff?.store_id || effectiveTargetStoreId,
        full_name: fullName,
        role_title: staffForm.role_title.trim(),
        phone: normalizeDigits(staffForm.phone.trim()),
        monthly_salary_afn: salaryNum,
      };
      if (editingStaff) {
        await apiFetch(`/api/cloud/staff/${editingStaff.id}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        await apiFetch('/api/cloud/staff', {
          method: 'POST',
          body: payload,
        });
      }
      setStaffModalOpen(false);
      onFeedback?.({ tone: 'emerald', text: copy.staffSavedMsg });
      await loadFinance();
    } catch (err) {
      setStaffModalErr(err?.message || 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivateStaff = async (emp) => {
    setSaving(true);
    try {
      await apiFetch(`/api/cloud/staff/${emp.id}`, {
        method: 'PATCH',
        body: { active: 0 },
      });
      onFeedback?.({ tone: 'emerald', text: `${emp.full_name || emp.name} · ${copy.staffDeletedMsg}` });
      await loadFinance();
    } catch (err) {
      onFeedback?.({ tone: 'danger', text: err?.message || 'Error' });
    } finally {
      setSaving(false);
    }
  };

  const openExpenseModal = (presetEmployee = null) => {
    setExpenseForm({
      category: 'salary',
      staff_id: presetEmployee ? String(presetEmployee.id) : '',
      amount_afn:
        presetEmployee && Number(presetEmployee.monthly_salary_afn) > 0
          ? String(presetEmployee.monthly_salary_afn)
          : '',
      expense_date: getKabulTodayIso(),
      note: '',
    });
    setExpenseModalErr('');
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setExpenseModalErr('');
    const amt = Number(normalizeDigits(expenseForm.amount_afn || '0'));
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpenseModalErr(copy.invalidAmountMsg);
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/cloud/staff-expenses', {
        method: 'POST',
        body: {
          store_id: effectiveTargetStoreId,
          staff_id: expenseForm.staff_id ? Number(expenseForm.staff_id) : null,
          category: expenseForm.category,
          amount_afn: amt,
          expense_date: expenseForm.expense_date || getKabulTodayIso(),
          note: expenseForm.note.trim(),
        },
      });
      setExpenseModalOpen(false);
      onFeedback?.({ tone: 'emerald', text: copy.expenseSavedMsg });
      await loadFinance();
    } catch (err) {
      setExpenseModalErr(err?.message || 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (exp) => {
    setSaving(true);
    try {
      await apiFetch(`/api/cloud/staff-expenses/${exp.id}`, { method: 'DELETE' });
      onFeedback?.({ tone: 'emerald', text: copy.expenseDeletedMsg });
      await loadFinance();
    } catch (err) {
      onFeedback?.({ tone: 'danger', text: err?.message || 'Error' });
    } finally {
      setSaving(false);
    }
  };

  const handleTopupSubmit = async (e) => {
    e.preventDefault();
    setTopupModalErr('');
    const targetId = Number(topupStoreId || activeStoreId || 1);
    const amt = Number(normalizeDigits(topupAmount || '0'));
    if (!Number.isFinite(amt) || amt <= 0) {
      setTopupModalErr(copy.invalidAmountMsg);
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch(`/api/cloud/wallets/${targetId}/topup`, {
        method: 'POST',
        body: {
          method: topupMethod,
          amount_afn: amt,
          reference: `${topupMethod.toUpperCase()}-${Date.now()}`,
        },
      });
      onFeedback?.({
        tone: 'emerald',
        text: `${pickLocalized(res.store, 'name', lang)} · +${formatAfn(amt, lang)} → ${formatAfn(res.store.wallet_balance_afn, lang)}`,
      });
      setTopupModalOpen(false);
      await Promise.all([loadFinance(), onRefreshCloud?.(), onRefreshBootstrap?.()]);
    } catch (err) {
      setTopupModalErr(err?.message || 'Error');
    } finally {
      setSaving(false);
    }
  };

  const storeOptions = useMemo(
    () => [
      { value: 'all', label: copy.allStores },
      ...stores.map((s) => ({
        value: String(s.id),
        label: pickLocalized(s, 'name', lang) || s.name,
      })),
    ],
    [stores, copy.allStores, lang]
  );

  const categoryOptions = useMemo(
    () => [
      { value: 'salary', label: copy.categories.salary },
      { value: 'advance', label: copy.categories.advance },
      { value: 'bonus', label: copy.categories.bonus },
      { value: 'transport', label: copy.categories.transport },
      { value: 'rent_util', label: copy.categories.rent_util },
      { value: 'other', label: copy.categories.other },
    ],
    [copy.categories]
  );

  const expenseStaffOptions = useMemo(
    () => [
      { value: '', label: copy.noEmployeeOption },
      ...staffList.map((m) => ({
        value: String(m.id),
        label: m.role_title ? `${m.full_name} · ${m.role_title}` : m.full_name,
        badge: Number(m.monthly_salary_afn) > 0 ? formatAfn(m.monthly_salary_afn, lang) : undefined,
      })),
    ],
    [staffList, copy.noEmployeeOption, lang]
  );

  const filteredStores = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter((s) => {
      const localName = pickLocalized(s, 'name', lang);
      const localNahia = getNahiaName(s.nahia, lang);
      return (
        String(localName || '').toLowerCase().includes(q) ||
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.nahia || '').toLowerCase().includes(q) ||
        String(localNahia || '').toLowerCase().includes(q)
      );
    });
  }, [stores, walletSearch, lang]);

  const agentLimit = Number(agent?.agent_deposit_limit_afn || 0);
  const agentUsed = Number(agent?.agent_balance_used_afn || 0);
  const agentRemaining = agent ? Math.max(0, agentLimit - agentUsed) : 0;

  const topupStoreOptions = stores.map((s) => ({
    value: String(s.id),
    label: pickLocalized(s, 'name', lang) || s.name,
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

  const selectedTopupStore = stores.find((s) => Number(s.id) === Number(topupStoreId)) || stores[0];

  const storeState = (s) => {
    const inGrace = Boolean(s.grace_until || Number(s.wallet_balance_afn) <= 0);
    const isOffline = !inGrace && s.online_status === 'offline';
    return {
      label: inGrace ? t('cloud.grace72h') : isOffline ? copy.offlineLabel : copy.onlineLabel,
      tone: inGrace ? 'saffron' : isOffline ? 'neutral' : 'emerald',
    };
  };

  const presetChips = [
    { key: 'today', label: copy.rangeToday },
    { key: '7d', label: copy.range7d },
    { key: '30d', label: copy.range30d },
    { key: 'all', label: copy.rangeAll },
  ];

  const profitPositive = netProfit >= 0;

  const pnlCards = [
    {
      key: 'revenue',
      title: copy.cardRevenueTitle,
      value: formatAfn(totalRevenue, lang),
      sub: copy.cardRevenueSub(formatAfn(paidRevenue, lang), formatAfn(unpaidRevenue, lang)),
      highlight: null,
    },
    {
      key: 'purchases',
      title: copy.cardPurchasesTitle,
      value: formatAfn(purchasesTotal, lang),
      sub: copy.cardPurchasesSub(formatCount(purchasesCount, lang)),
      highlight: null,
    },
    {
      key: 'expenses',
      title: copy.cardExpensesTitle,
      value: formatAfn(staffExpensesTotal, lang),
      sub: copy.cardExpensesSub(formatAfn(salaryPaid, lang), formatAfn(otherExpenses, lang)),
      highlight: null,
    },
    {
      key: 'profit',
      title: copy.cardProfitTitle,
      value: formatAfn(netProfit, lang),
      sub: copy.cardProfitSub(formatAfn(commissionTotal, lang)),
      highlight: profitPositive ? 'emerald' : 'vermilion',
    },
  ];

  const getCategoryLabel = (cat) => {
    if (cat === 'rent') return copy.categories.rent_util;
    return copy.categories[cat] || cat || copy.categories.other;
  };

  return (
    <div className="cloud-section" style={{ gap: 14, minWidth: 0 }}>
      {/* Period Filter Bar */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid #DCDAD4',
          borderRadius: 12,
          padding: isPhone ? 12 : 16,
          display: 'grid',
          gap: 10,
          minWidth: 0,
        }}
      >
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
            <div style={{ minWidth: isPhone ? '100%' : 220 }}>
              <DropdownSelect
                ariaLabel={copy.storeLabel}
                size="md"
                value={String(storeFilter)}
                onChange={(e) => setStoreFilter(String(pickSelectValue(e)))}
                options={storeOptions}
              />
            </div>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
            maxWidth: isPhone ? '100%' : 380,
          }}
        >
          <label className="field" style={{ margin: 0, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: '#5A5E66', fontWeight: 500 }}>{copy.dateFromLabel}</span>
            <input
              type="date"
              dir="ltr"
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
        </div>
      </section>

      {error && (
        <div className="notice error cloud-notice" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="button secondary small"
            style={{ minHeight: 44 }}
            onClick={loadFinance}
          >
            {t('common.refresh', 'Обновить')}
          </button>
        </div>
      )}

      {/* 4 Core Financial P&L Cards (2x2 on mobile, 4-col on desktop) */}
      <div
        data-testid="wallet-pnl-grid"
        role="group"
        aria-label={copy.pnlLabel}
        style={{
          display: 'grid',
          gridTemplateColumns: isPhone ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
          gap: isPhone ? 10 : 12,
          minWidth: 0,
        }}
      >
        {pnlCards.map((card) => {
          const isEmerald = card.highlight === 'emerald';
          const isVermilion = card.highlight === 'vermilion';
          const borderColor = isEmerald ? '#1F7A54' : isVermilion ? '#B23E25' : '#DCDAD4';
          const bg = isEmerald ? '#F3FAF6' : isVermilion ? '#FDF5F3' : '#FFFFFF';
          const valColor = isEmerald ? '#165B3E' : isVermilion ? '#B23E25' : '#0E0F12';

          return (
            <div
              key={card.key}
              style={{
                background: bg,
                border: `${card.highlight ? '1.5px' : '1px'} solid ${borderColor}`,
                borderRadius: 12,
                padding: isPhone ? 12 : 16,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                minWidth: 0,
                boxShadow: '0 1px 2px rgba(14, 15, 18, 0.04)',
              }}
            >
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: '#5A5E66',
                  lineHeight: 1.35,
                }}
              >
                {card.title}
              </span>
              <strong
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: isPhone ? 17 : 21,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  color: valColor,
                  fontVariantNumeric: 'tabular-nums',
                  overflowWrap: 'anywhere',
                }}
              >
                {card.value}
              </strong>
              <span
                style={{
                  fontSize: 11.5,
                  lineHeight: 1.35,
                  color: '#5A5E66',
                  overflowWrap: 'anywhere',
                }}
              >
                {card.sub}
              </span>
            </div>
          );
        })}
      </div>

      {/* Sub-tabs inside Wallet */}
      <Segmented
        ariaLabel={copy.pnlLabel}
        value={subTab}
        onChange={setSubTab}
        options={[
          { value: 'staff', label: isPhone ? copy.subTabStaffShort : copy.subTabStaff },
          { value: 'expenses', label: isPhone ? copy.subTabExpensesShort : copy.subTabExpenses },
          { value: 'platform', label: isPhone ? copy.subTabPlatformShort : copy.subTabPlatform },
        ]}
      />

      {loading && !finance && <div className="data-panel loading-panel">{copy.loadingText}</div>}

      {/* SUB-TAB 1: STAFF & PAYROLL */}
      {subTab === 'staff' && (
        <section style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid #DCDAD4',
              borderRadius: 12,
              padding: isPhone ? 12 : 16,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
              <strong style={{ fontSize: 15, fontWeight: 700, color: '#0E0F12' }}>
                {copy.subTabStaff}
              </strong>
              <span style={{ fontSize: 13, color: '#5A5E66' }}>
                {copy.payrollTotalLabel}:{' '}
                <strong style={{ color: '#0E0F12', fontFamily: MONO_FONT, fontVariantNumeric: 'tabular-nums' }}>
                  {formatAfn(monthlyPayroll, lang)} {copy.perMonth}
                </strong>
              </span>
            </div>
            <button
              type="button"
              data-testid="wallet-add-staff-btn"
              className="button primary"
              style={{
                minHeight: 44,
                background: '#0E0F12',
                borderColor: '#0E0F12',
                color: '#FFFFFF',
                flex: isPhone ? '1 1 100%' : '0 0 auto',
              }}
              onClick={openAddStaffModal}
            >
              {copy.addStaffBtn}
            </button>
          </div>

          {staffList.length === 0 ? (
            <EmptyState compact title={copy.emptyStaffTitle} subtitle={copy.emptyStaffSub} />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(320px, 1fr))',
                gap: 12,
                minWidth: 0,
              }}
            >
              {staffList.map((emp) => (
                <article
                  key={emp.id}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #DCDAD4',
                    borderRadius: 12,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
                      <strong style={{ fontSize: 15.5, fontWeight: 700, color: '#0E0F12', overflowWrap: 'anywhere' }}>
                        {emp.full_name || emp.name}
                      </strong>
                      {emp.role_title && (
                        <span style={{ fontSize: 13, color: '#5A5E66' }}>{emp.role_title}</span>
                      )}
                      {emp.phone && (
                        <span
                          dir="ltr"
                          style={{
                            fontFamily: MONO_FONT,
                            fontSize: 12.5,
                            color: '#5A5E66',
                            width: 'fit-content',
                          }}
                        >
                          {emp.phone}
                        </span>
                      )}
                    </div>
                    <div style={{ textAlign: 'end', flexShrink: 0 }}>
                      <div style={{ fontSize: 11.5, color: '#5A5E66' }}>{copy.salaryLabel}</div>
                      <strong
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 15,
                          fontWeight: 700,
                          color: '#0E0F12',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatAfn(emp.monthly_salary_afn, lang)}
                      </strong>
                      <div style={{ fontSize: 11, color: '#5A5E66' }}>{copy.perMonth}</div>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px solid #E7E5DF',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="button accent"
                      style={{
                        minHeight: 44,
                        width: '100%',
                        background: '#B23E25',
                        borderColor: '#B23E25',
                        color: '#FFFFFF',
                      }}
                      disabled={saving}
                      onClick={() => openExpenseModal(emp)}
                    >
                      {copy.payStaffBtn}
                    </button>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        className="button secondary"
                        style={{ minHeight: 44 }}
                        disabled={saving}
                        onClick={() => openEditStaffModal(emp)}
                      >
                        {copy.editStaffBtn}
                      </button>
                      <button
                        type="button"
                        className="button danger"
                        style={{ minHeight: 44 }}
                        disabled={saving}
                        onClick={() => handleDeactivateStaff(emp)}
                      >
                        {copy.deleteStaffBtn}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 2: EXPENSES & PAYOUTS LEDGER */}
      {subTab === 'expenses' && (
        <section style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid #DCDAD4',
              borderRadius: 12,
              padding: isPhone ? 12 : 16,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
              <strong style={{ fontSize: 15, fontWeight: 700, color: '#0E0F12' }}>
                {copy.subTabExpenses}
              </strong>
              <span style={{ fontSize: 13, color: '#5A5E66' }}>
                {formatCount(expensesList.length, lang)} ·{' '}
                <strong style={{ color: '#0E0F12', fontFamily: MONO_FONT, fontVariantNumeric: 'tabular-nums' }}>
                  {formatAfn(staffExpensesTotal, lang)}
                </strong>
              </span>
            </div>
            <button
              type="button"
              data-testid="wallet-add-expense-btn"
              className="button primary"
              style={{
                minHeight: 44,
                background: '#0E0F12',
                borderColor: '#0E0F12',
                color: '#FFFFFF',
                flex: isPhone ? '1 1 100%' : '0 0 auto',
              }}
              onClick={() => openExpenseModal(null)}
            >
              {copy.addExpenseBtn}
            </button>
          </div>

          {expensesList.length === 0 ? (
            <EmptyState compact title={copy.emptyExpensesTitle} subtitle={copy.emptyExpensesSub} />
          ) : (
            <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
              {expensesList.map((exp) => {
                const matchedStaff =
                  exp.staff_name ||
                  staffList.find((m) => Number(m.id) === Number(exp.staff_id))?.full_name ||
                  '';
                const catTone = CATEGORY_TONES[exp.category] || 'neutral';
                return (
                  <article
                    key={exp.id}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #DCDAD4',
                      borderRadius: 12,
                      padding: isPhone ? 14 : 16,
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      minWidth: 0,
                    }}
                  >
                    <div style={{ display: 'grid', gap: 6, minWidth: 0, flex: '1 1 220px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                        <Badge tone={catTone}>{getCategoryLabel(exp.category)}</Badge>
                        {matchedStaff && (
                          <strong style={{ fontSize: 14, fontWeight: 600, color: '#0E0F12' }}>
                            {matchedStaff}
                          </strong>
                        )}
                      </div>
                      {exp.note && (
                        <span style={{ fontSize: 13, color: '#0E0F12', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                          {exp.note}
                        </span>
                      )}
                      <span
                        dir="ltr"
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 12,
                          color: '#5A5E66',
                          width: 'fit-content',
                        }}
                      >
                        {exp.expense_date || String(exp.created_at || '').slice(0, 10)}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: isPhone ? 'space-between' : 'flex-end',
                        gap: 12,
                        width: isPhone ? '100%' : 'auto',
                        paddingTop: isPhone ? 8 : 0,
                        borderTop: isPhone ? '1px solid #E7E5DF' : 0,
                      }}
                    >
                      <strong
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 16,
                          fontWeight: 700,
                          color: '#B23E25',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        −{formatAfn(exp.amount_afn, lang)}
                      </strong>
                      <button
                        type="button"
                        className="button danger small"
                        style={{ minHeight: 44, paddingInline: 14 }}
                        disabled={saving}
                        onClick={() => handleDeleteExpense(exp)}
                      >
                        {copy.deleteBtn}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: PLATFORM BALANCE (compact secondary view for commission wallet & top-up) */}
      {subTab === 'platform' && (
        <section style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          {agent && isOperator && (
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
          )}

          {stores.length > 1 && (
            <label
              className="search-box cloud-search"
              aria-label={t('common.search')}
              style={{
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
                value={walletSearch}
                onChange={(e) => setWalletSearch(e.target.value)}
                placeholder={copy.walletsSearchPh}
                style={{ minHeight: 44, height: 44, fontSize: isPhone ? 16 : 13 }}
              />
            </label>
          )}

          {filteredStores.length === 0 ? (
            <EmptyState compact title={t('common.empty')} subtitle={copy.emptyWalletsSub} />
          ) : isPhone ? (
            <DataCardList className="cloud-cards" label={copy.subTabPlatform}>
              {filteredStores.map((s) => (
                <DataCard
                  key={s.id}
                  title={pickLocalized(s, 'name', lang) || s.name}
                  subtitle={getNahiaName(s.nahia, lang)}
                  status={storeState(s)}
                  amount={formatAfn(s.wallet_balance_afn, lang)}
                  amountSub={pt('walletLabel')}
                  facts={[
                    {
                      label: copy.colWelcomePack,
                      value: (
                        <span dir="ltr" style={{ unicodeBidi: 'isolate', fontFamily: MONO_FONT }}>
                          {formatCount(s.free_receipts_remaining, lang)} / {formatCount(500, lang)}
                        </span>
                      ),
                    },
                  ]}
                  actions={
                    <button
                      type="button"
                      className="button secondary small"
                      style={{ minHeight: 44 }}
                      onClick={() => {
                        setTopupStoreId(String(s.id));
                        setTopupAmount('500');
                        setTopupModalErr('');
                        setTopupModalOpen(true);
                      }}
                    >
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
                  <strong>{copy.platformSubTitle}</strong>
                  <span className="tabular">{formatCount(filteredStores.length, lang)}</span>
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
                            <strong>{pickLocalized(s, 'name', lang) || s.name}</strong>
                            <span className="cell-secondary">{getNahiaName(s.nahia, lang)}</span>
                          </td>
                          <td className="number-value" style={{ fontFamily: MONO_FONT }}>
                            {formatAfn(s.wallet_balance_afn, lang)}
                          </td>
                          <td>
                            <Badge tone={s.free_receipts_remaining > 0 ? 'sky' : 'neutral'}>
                              <span dir="ltr" style={{ unicodeBidi: 'isolate', fontFamily: MONO_FONT }}>
                                {formatCount(s.free_receipts_remaining, lang)} / {formatCount(500, lang)}
                              </span>
                            </Badge>
                          </td>
                          <td>
                            <Badge tone={state.tone}>{state.label}</Badge>
                          </td>
                          <td style={{ textAlign: 'end' }}>
                            <button
                              type="button"
                              className="button secondary small"
                              style={{ minHeight: 44 }}
                              onClick={() => {
                                setTopupStoreId(String(s.id));
                                setTopupAmount('500');
                                setTopupModalErr('');
                                setTopupModalOpen(true);
                              }}
                            >
                              {copy.topupRowBtn}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </section>
      )}

      {/* ADD / EDIT EMPLOYEE MODAL */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editingStaff ? copy.staffModalEditTitle : copy.staffModalAddTitle}
        subtitle={editingStaff ? copy.staffModalEditSub : copy.staffModalAddSub}
        dir={dir}
      >
        <form onSubmit={handleSaveStaff} style={{ display: 'grid', gap: 14, background: '#FFFFFF' }}>
          {staffModalErr && (
            <div className="notice error" role="alert">
              <span>{staffModalErr}</span>
            </div>
          )}

          <div className="field">
            <label>{copy.fullNameLabel}</label>
            <input
              type="text"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13 }}
              value={staffForm.full_name}
              onChange={(e) => setStaffForm((p) => ({ ...p, full_name: e.target.value }))}
              required
            />
          </div>

          <div className="field">
            <label>{copy.roleLabel}</label>
            <input
              type="text"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13 }}
              value={staffForm.role_title}
              onChange={(e) => setStaffForm((p) => ({ ...p, role_title: e.target.value }))}
            />
          </div>

          <div className="field">
            <label>{copy.phoneLabel}</label>
            <input
              type="tel"
              dir="ltr"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13, fontFamily: MONO_FONT }}
              value={staffForm.phone}
              onChange={(e) => setStaffForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <div className="field">
            <label>{copy.monthlySalaryLabel}</label>
            <input
              type="text"
              inputMode="decimal"
              dir="ltr"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13, fontFamily: MONO_FONT }}
              value={staffForm.monthly_salary_afn}
              onChange={(e) => setStaffForm((p) => ({ ...p, monthly_salary_afn: e.target.value }))}
              required
            />
          </div>

          <div className="modal-actions" style={{ background: '#FFFFFF' }}>
            <button
              type="button"
              className="button secondary"
              style={{ minHeight: 44 }}
              onClick={() => setStaffModalOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button primary"
              style={{ minHeight: 44, background: '#0E0F12', borderColor: '#0E0F12', color: '#FFFFFF' }}
              disabled={saving}
            >
              {copy.saveBtn}
            </button>
          </div>
        </form>
      </Modal>

      {/* RECORD EXPENSE / PAYOUT MODAL */}
      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={copy.expenseModalTitle}
        subtitle={copy.expenseModalSub}
        dir={dir}
      >
        <form onSubmit={handleSaveExpense} style={{ display: 'grid', gap: 14, background: '#FFFFFF' }}>
          {expenseModalErr && (
            <div className="notice error" role="alert">
              <span>{expenseModalErr}</span>
            </div>
          )}

          <div className="field">
            <label>{copy.categoryLabel}</label>
            <DropdownSelect
              ariaLabel={copy.categoryLabel}
              size="md"
              value={expenseForm.category}
              onChange={(e) => setExpenseForm((p) => ({ ...p, category: String(pickSelectValue(e)) }))}
              options={categoryOptions}
            />
          </div>

          <div className="field">
            <label>{copy.employeeOptionalLabel}</label>
            <DropdownSelect
              ariaLabel={copy.employeeOptionalLabel}
              size="md"
              value={expenseForm.staff_id}
              onChange={(e) => setExpenseForm((p) => ({ ...p, staff_id: String(pickSelectValue(e)) }))}
              options={expenseStaffOptions}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
              gap: 12,
            }}
          >
            <div className="field">
              <label>{copy.amountAfnLabel}</label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                className="input"
                style={{ minHeight: 44, fontSize: isPhone ? 16 : 13, fontFamily: MONO_FONT }}
                value={expenseForm.amount_afn}
                onChange={(e) => setExpenseForm((p) => ({ ...p, amount_afn: e.target.value }))}
                required
              />
            </div>

            <div className="field">
              <label>{copy.dateLabel}</label>
              <input
                type="date"
                dir="ltr"
                className="input"
                style={{ minHeight: 44, fontSize: isPhone ? 16 : 13, fontFamily: MONO_FONT }}
                value={expenseForm.expense_date}
                onChange={(e) => setExpenseForm((p) => ({ ...p, expense_date: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="field">
            <label>{copy.noteLabel}</label>
            <input
              type="text"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13 }}
              value={expenseForm.note}
              onChange={(e) => setExpenseForm((p) => ({ ...p, note: e.target.value }))}
              placeholder={copy.notePh}
            />
          </div>

          <div className="modal-actions" style={{ background: '#FFFFFF' }}>
            <button
              type="button"
              className="button secondary"
              style={{ minHeight: 44 }}
              onClick={() => setExpenseModalOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button primary"
              style={{ minHeight: 44, background: '#0E0F12', borderColor: '#0E0F12', color: '#FFFFFF' }}
              disabled={saving}
            >
              {t('common.confirm')}
            </button>
          </div>
        </form>
      </Modal>

      {/* PLATFORM WALLET TOP-UP MODAL */}
      <Modal
        open={topupModalOpen}
        onClose={() => setTopupModalOpen(false)}
        title={t('cloud.topupWallet')}
        subtitle={selectedTopupStore ? pickLocalized(selectedTopupStore, 'name', lang) || selectedTopupStore.name : ''}
        dir={dir}
      >
        <form onSubmit={handleTopupSubmit} style={{ display: 'grid', gap: 14, background: '#FFFFFF' }}>
          {topupModalErr && (
            <div className="notice error" role="alert">
              <span>{topupModalErr}</span>
            </div>
          )}

          {stores.length > 1 && (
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
          )}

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
              inputMode="decimal"
              dir="ltr"
              className="input"
              style={{ minHeight: 44, fontSize: isPhone ? 16 : 13, fontFamily: MONO_FONT }}
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value)}
              placeholder={pt('topupAmountPh')}
              required
            />
          </div>

          <div className="modal-actions" style={{ background: '#FFFFFF' }}>
            <button
              type="button"
              className="button secondary"
              style={{ minHeight: 44 }}
              onClick={() => setTopupModalOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button primary"
              style={{ minHeight: 44, background: '#0E0F12', borderColor: '#0E0F12', color: '#FFFFFF' }}
              disabled={saving}
            >
              {t('common.confirm')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
