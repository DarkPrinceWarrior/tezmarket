import { useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  normalizeDigits,
  toPersianDigits,
} from '../../api.js';
import { Badge, DropdownSelect, EmptyState, Modal } from '../../components/SharedUI.jsx';
import { KABUL_NAHIAS, getNahiaName } from '../express/expressLocale.js';
import { createPosT } from './posLocale.js';

const NASIYA_UI = {
  ru: {
    pageTitle: 'Долги клиентов',
    newClientBtn: '+ Новый клиент',
    metricTotalDebt: 'Общий долг',
    metricDebtors: 'Клиентов с долгом',
    metricFreeLimit: 'Свободный лимит',
    searchPh: 'Поиск клиента, нахии или телефона…',
    filterAll: 'Все',
    filterWithDebt: 'С долгом',
    filterNoDebt: 'Без долга',
    colClient: 'Клиент',
    colPhone: 'Телефон',
    colDebt: 'Долг',
    colLimit: 'Лимит',
    colAction: 'Действие',
    repayBtn: 'Погасить',
    historyBtn: 'История',
    whatsappBtn: 'WhatsApp',
    createSubtitle: 'Регистрация постоянного покупателя для отпуска в долг',
    noFilteredSub: 'По выбранному фильтру записей нет',
    emptySub: 'Клиентов с кредитной линией пока нет',
    resetFilterBtn: 'Сбросить фильтр',
    clientAddedMsg: 'Клиент добавлен',
    repaidMsg: 'Принято погашение',
    invalidAmountMsg: 'Введите сумму погашения больше 0 ؋',
    nameExamplePh: 'Например: Семья Хакимзада',
    limitExamplePh: 'Например: 5000',
    repayExamplePh: 'Например: 500',
    quickHalfBtn: '50%',
    quickFullBtn: 'Весь долг',
    copiedBtn: 'Скопировано ✓',
    brandName: 'ТезМаркет',
  },
  fa: {
    pageTitle: 'قرض مشتریان',
    newClientBtn: '+ مشتری جدید',
    metricTotalDebt: 'مجموع قرض',
    metricDebtors: 'مشتریان بدهکار',
    metricFreeLimit: 'سقف آزاد',
    searchPh: 'جستجوی نام، ناحیه یا تلفن…',
    filterAll: 'همه',
    filterWithDebt: 'بدهکار',
    filterNoDebt: 'بی‌قرض',
    colClient: 'مشتری',
    colPhone: 'تلفن',
    colDebt: 'قرض',
    colLimit: 'سقف',
    colAction: 'عملیات',
    repayBtn: 'تصفیه',
    historyBtn: 'تاریخچه',
    whatsappBtn: 'واتساپ',
    createSubtitle: 'ثبت مشتری ثابت برای خرید نسیه',
    noFilteredSub: 'حسابی با این فلتر یافت نشد',
    emptySub: 'مشتری نسیه در این شعبه ثبت نشده است',
    resetFilterBtn: 'پاک کردن فلتر',
    clientAddedMsg: 'مشتری ثبت شد',
    repaidMsg: 'پرداخت ثبت شد',
    invalidAmountMsg: 'مبلغ تصفیه باید بیشتر از ۰ ؋ باشد',
    nameExamplePh: 'مثلاً: فامیل حکیم‌زاده',
    limitExamplePh: 'مثلاً: 5000',
    repayExamplePh: 'مثلاً: 500',
    quickHalfBtn: '۵۰٪',
    quickFullBtn: 'همه قرض',
    copiedBtn: 'کاپی شد ✓',
    brandName: 'تیزمارکیت',
  },
  ps: {
    pageTitle: 'د پېرودونکو پور',
    newClientBtn: '+ نوی پېرودونکی',
    metricTotalDebt: 'ټول پور',
    metricDebtors: 'پوروړي مشتریان',
    metricFreeLimit: 'آزاد حد',
    searchPh: 'د نوم، ناحیې یا تلیفون لټون…',
    filterAll: 'ټول',
    filterWithDebt: 'پوروړي',
    filterNoDebt: 'بې پوره',
    colClient: 'پېرودونکی',
    colPhone: 'تلیفون',
    colDebt: 'پور',
    colLimit: 'حد',
    colAction: 'کړنه',
    repayBtn: 'تادیه',
    historyBtn: 'تاریخچه',
    whatsappBtn: 'واټساپ',
    createSubtitle: 'د نسیې پیرود لپاره د ثابت پېرودونکي ثبتول',
    noFilteredSub: 'په دې فلټر کې حساب نشته',
    emptySub: 'په دې هټۍ کې لا د نسیې ثبت نشته',
    resetFilterBtn: 'فلټر پاکول',
    clientAddedMsg: 'پېرودونکی ثبت شو',
    repaidMsg: 'تادیه ثبت شوه',
    invalidAmountMsg: 'مبلغ باید تر ۰ ؋ زیات وي',
    nameExamplePh: 'مثلاً: د حکیم‌زاده کورنۍ',
    limitExamplePh: 'مثلاً: 5000',
    repayExamplePh: 'مثلاً: 500',
    quickHalfBtn: '۵۰٪',
    quickFullBtn: 'ټول پور',
    copiedBtn: 'کاپي شو ✓',
    brandName: 'تیزمارکیټ',
  },
  en: {
    pageTitle: 'Client Credit',
    newClientBtn: '+ New Client',
    metricTotalDebt: 'Total Debt',
    metricDebtors: 'Clients with Debt',
    metricFreeLimit: 'Available Limit',
    searchPh: 'Search name, nahia, or phone…',
    filterAll: 'All',
    filterWithDebt: 'With Debt',
    filterNoDebt: 'Zero Debt',
    colClient: 'Client',
    colPhone: 'Phone',
    colDebt: 'Debt',
    colLimit: 'Limit',
    colAction: 'Action',
    repayBtn: 'Repay',
    historyBtn: 'History',
    whatsappBtn: 'WhatsApp',
    createSubtitle: 'Register a neighborhood customer for store credit',
    noFilteredSub: 'No client records match the current filter',
    emptySub: 'No credit accounts in this store yet',
    resetFilterBtn: 'Reset filter',
    clientAddedMsg: 'Client added',
    repaidMsg: 'Repayment recorded',
    invalidAmountMsg: 'Enter a repayment amount greater than 0 ؋',
    nameExamplePh: 'e.g. Hakimzada Family',
    limitExamplePh: 'e.g. 5000',
    repayExamplePh: 'e.g. 500',
    quickHalfBtn: '50%',
    quickFullBtn: 'Full Debt',
    copiedBtn: 'Copied ✓',
    brandName: 'TezMarket',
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

const MONO_INPUT_STYLE = {
  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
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

export function NasiyaLedgerPanel({
  lang,
  dir,
  t,
  activeStoreId,
  nasiyaCustomers = [],
  onReloadStoreData,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = NASIYA_UI[lang] || NASIYA_UI.ru;

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+93700');
  const [nahia, setNahia] = useState('Shahr-e-Naw');
  const [creditLimit, setCreditLimit] = useState('5000');
  const [creating, setCreating] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debtFilter, setDebtFilter] = useState('all');

  const [repayTarget, setRepayTarget] = useState(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayNote, setRepayNote] = useState('');
  const [repayError, setRepayError] = useState('');
  const [repaying, setRepaying] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [whatsappCustomer, setWhatsappCustomer] = useState(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onReloadStoreData?.();
    } finally {
      setRefreshing(false);
    }
  };

  const nahiaOptions = useMemo(() => {
    const opts = KABUL_NAHIAS.map((n) => ({
      value: n.id,
      label: getNahiaName(n.id, lang),
    }));
    if (nahia && !opts.some((o) => o.value === nahia)) {
      opts.unshift({ value: nahia, label: nahia });
    }
    return opts;
  }, [lang, nahia]);

  const summary = useMemo(() => {
    const totalReceivable = nasiyaCustomers.reduce((s, c) => s + Number(c.balance_afn || 0), 0);
    const totalLimit = nasiyaCustomers.reduce((s, c) => s + Number(c.credit_limit_afn || 0), 0);
    const activeDebtors = nasiyaCustomers.filter((c) => Number(c.balance_afn || 0) > 0).length;
    const freeLimitAfn = Math.max(0, totalLimit - totalReceivable);
    return { totalReceivable, activeDebtors, freeLimitAfn };
  }, [nasiyaCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = normalizeDigits(searchQuery).trim().toLowerCase();
    return nasiyaCustomers.filter((c) => {
      const bal = Number(c.balance_afn || 0);
      if (debtFilter === 'with_debt' && bal <= 0) return false;
      if (debtFilter === 'zero_debt' && bal > 0) return false;
      if (q) {
        const localizedNahia = getNahiaName(c.nahia, lang);
        const hay = [c.name, c.phone, c.nahia, localizedNahia]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [nasiyaCustomers, debtFilter, searchQuery, lang]);

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const createdName = name.trim();
      const limitVal = Number(normalizeDigits(creditLimit)) || 5000;
      await apiFetch('/api/pos/nasiya', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          name: createdName,
          phone: normalizeDigits(phone.trim()),
          nahia: (nahia || 'Shahr-e-Naw').trim(),
          credit_limit_afn: limitVal,
        },
      });
      setName('');
      setPhone('+93700');
      setCreateOpen(false);
      setFeedback({
        tone: 'success',
        text: `${ui.clientAddedMsg}: ${createdName} · ${formatAfn(limitVal, lang)}`,
      });
      await onReloadStoreData?.();
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleRepay = async (e) => {
    e.preventDefault();
    if (!repayTarget || repaying) return;
    const amt = Number(normalizeDigits(repayAmount));
    if (!Number.isFinite(amt) || amt <= 0) {
      setRepayError(ui.invalidAmountMsg);
      return;
    }
    setRepayError('');
    setFeedback(null);
    setRepaying(true);
    try {
      const res = await apiFetch(`/api/pos/nasiya/${repayTarget.id}/repay`, {
        method: 'POST',
        body: {
          amount_afn: amt,
          note: repayNote || pt('repayEntry'),
        },
      });
      setFeedback({
        tone: 'success',
        text: `${ui.repaidMsg}: ${repayTarget.name} · ${formatAfn(res.repaid_afn, lang)}`,
      });
      setRepayTarget(null);
      setRepayAmount('');
      setRepayNote('');
      await onReloadStoreData?.();
    } catch (err) {
      setRepayError(err.message);
    } finally {
      setRepaying(false);
    }
  };

  const buildWhatsappText = (cust) => {
    const nahiaLabel = getNahiaName(cust.nahia, 'fa');
    return (
      `سلام علیکم ${cust.name}!\n` +
      `صورت‌حساب نسیه (${ui.brandName} · ${nahiaLabel}):\n` +
      `قرض فعلی شما: ${cust.balance_afn} ؋ AFN (سقف اعتبار: ${cust.credit_limit_afn} ؋).\n` +
      `---\n` +
      `Здравствуйте, ${cust.name}! Ваш остаток долга (${ui.brandName}): ${cust.balance_afn} ؋ AFN (лимит ${cust.credit_limit_afn} ؋).`
    );
  };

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
            className="button secondary"
            style={HEADER_BTN_STYLE}
            onClick={handleRefresh}
            disabled={refreshing}
          >
            {t('common.refresh')}
          </button>
          <button
            type="button"
            className="button primary"
            style={HEADER_BTN_STYLE}
            onClick={() => setCreateOpen(true)}
          >
            {ui.newClientBtn}
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`notice ${feedback.tone === 'error' ? 'error' : 'success'}`}
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="icon-button"
            onClick={() => setFeedback(null)}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
      )}

      <div className="metric-ledger" style={{ marginBottom: 0 }}>
        <div className="metric-cell">
          <strong className="tabular">{formatAfn(summary.totalReceivable, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricTotalDebt}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{fmtCount(summary.activeDebtors, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricDebtors}
            </span>
          </div>
        </div>
        <div className="metric-cell">
          <strong className="tabular">{formatAfn(summary.freeLimitAfn, lang)}</strong>
          <div className="metric-cell-bottom">
            <span style={{ fontSize: '12.5px', color: 'var(--muted, #666C7A)' }}>
              {ui.metricFreeLimit}
            </span>
          </div>
        </div>
      </div>

      <section className="data-panel">
        <div className="data-toolbar" style={TOOLBAR_STYLE}>
          <label className="search-box" style={SEARCH_BOX_STYLE}>
            <SearchIcon />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ui.searchPh}
              aria-label={ui.searchPh}
            />
          </label>
          <div
            className="workspace-tabs"
            role="tablist"
            aria-label={ui.pageTitle}
            style={TABS_TRACK_STYLE}
          >
            {[
              { id: 'all', label: ui.filterAll },
              { id: 'with_debt', label: ui.filterWithDebt },
              { id: 'zero_debt', label: ui.filterNoDebt },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                style={TAB_BTN_STYLE}
                aria-selected={debtFilter === f.id}
                aria-current={debtFilter === f.id ? 'page' : undefined}
                className={debtFilter === f.id ? 'is-active' : ''}
                onClick={() => setDebtFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCustomers.length === 0 ? (
          <EmptyState
            title={t('common.empty')}
            subtitle={nasiyaCustomers.length === 0 ? ui.emptySub : ui.noFilteredSub}
            action={
              nasiyaCustomers.length === 0 ? (
                <button
                  type="button"
                  className="button primary small"
                  onClick={() => setCreateOpen(true)}
                >
                  {ui.newClientBtn}
                </button>
              ) : (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setSearchQuery('');
                    setDebtFilter('all');
                  }}
                >
                  {ui.resetFilterBtn}
                </button>
              )
            }
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ui.colClient}</th>
                  <th>{ui.colPhone}</th>
                  <th className="right number-value">{ui.colDebt}</th>
                  <th className="right number-value">{ui.colLimit}</th>
                  <th className="right" style={{ textAlign: 'end' }}>
                    {ui.colAction}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((c) => {
                  const bal = Number(c.balance_afn || 0);
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <span className="cell-secondary">{getNahiaName(c.nahia, lang)}</span>
                      </td>
                      <td>
                        <code dir="ltr" style={CODE_PILL_STYLE}>
                          {c.phone}
                        </code>
                      </td>
                      <td
                        className="right number-value"
                        style={bal <= 0 ? { color: 'var(--muted, #666C7A)', fontWeight: 500 } : undefined}
                      >
                        {formatAfn(bal, lang)}
                      </td>
                      <td
                        className="right number-value"
                        style={{ fontWeight: 500, color: 'var(--muted, #666C7A)' }}
                      >
                        {formatAfn(c.credit_limit_afn, lang)}
                      </td>
                      <td className="right" style={{ textAlign: 'end' }}>
                        <div className="row-actions" style={ROW_ACTIONS_STYLE}>
                          <button
                            type="button"
                            className="button primary small"
                            disabled={bal <= 0}
                            onClick={() => {
                              setRepayTarget(c);
                              setRepayAmount(String(c.balance_afn));
                              setRepayNote('');
                              setRepayError('');
                            }}
                          >
                            {ui.repayBtn}
                          </button>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => setHistoryTarget(c)}
                          >
                            {ui.historyBtn}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* New Client Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={pt('newDebtorTitle')}
        subtitle={ui.createSubtitle}
        dir={resolvedDir}
      >
        <form onSubmit={handleCreateCustomer} style={{ display: 'grid', gap: 16 }}>
          <div
            className="form-grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' }}
          >
            <div className="field">
              <label htmlFor="nasiya-name-input">{pt('neighborNamePh')}</label>
              <input
                id="nasiya-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={ui.nameExamplePh}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="nasiya-nahia-select">{pt('nahiaPh')}</label>
              <DropdownSelect
                id="nasiya-nahia-select"
                ariaLabel={pt('nahiaPh')}
                value={nahia}
                options={nahiaOptions}
                onChange={(e) => setNahia(String(e?.target?.value ?? e?.value ?? 'Shahr-e-Naw'))}
              />
            </div>
            <div className="field">
              <label htmlFor="nasiya-phone-input">{pt('phoneLabel')}</label>
              <input
                id="nasiya-phone-input"
                type="text"
                dir="ltr"
                style={MONO_INPUT_STYLE}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+93700..."
                required
              />
            </div>
            <div className="field">
              <label htmlFor="nasiya-limit-input">{t('pos.nasiyaLimit')}</label>
              <input
                id="nasiya-limit-input"
                type="text"
                dir="ltr"
                style={MONO_INPUT_STYLE}
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder={ui.limitExamplePh}
              />
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setCreateOpen(false)}
            >
              {t('common.cancel')}
            </button>
            <button type="submit" className="button primary" disabled={creating}>
              {pt('addNasiyaBtn')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Repay Modal */}
      <Modal
        open={Boolean(repayTarget)}
        onClose={() => {
          setRepayTarget(null);
          setRepayError('');
        }}
        title={t('pos.nasiyaRepay')}
        subtitle={
          repayTarget
            ? `${repayTarget.name} · ${pt('debtLabel')} ${formatAfn(repayTarget.balance_afn, lang)}`
            : ''
        }
        dir={resolvedDir}
      >
        <form onSubmit={handleRepay} style={{ display: 'grid', gap: 16 }}>
          <div className="field">
            <label htmlFor="nasiya-repay-amount">{pt('repayAmountPh')}</label>
            <input
              id="nasiya-repay-amount"
              type="text"
              dir="ltr"
              style={MONO_INPUT_STYLE}
              value={repayAmount}
              onChange={(e) => {
                setRepayAmount(e.target.value);
                if (repayError) setRepayError('');
              }}
              placeholder={ui.repayExamplePh}
              required
            />
            {repayTarget && Number(repayTarget.balance_afn) > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    const half = Math.max(1, Math.round(Number(repayTarget.balance_afn) / 2));
                    setRepayAmount(String(half));
                    setRepayError('');
                  }}
                >
                  {ui.quickHalfBtn} ({formatAfn(Math.max(1, Math.round(Number(repayTarget.balance_afn) / 2)), lang)})
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setRepayAmount(String(repayTarget.balance_afn));
                    setRepayError('');
                  }}
                >
                  {ui.quickFullBtn} ({formatAfn(repayTarget.balance_afn, lang)})
                </button>
              </div>
            )}
          </div>
          {repayError && (
            <div className="notice error" role="alert" style={{ margin: 0 }}>
              {repayError}
            </div>
          )}
          <div className="field">
            <label htmlFor="nasiya-repay-note">{pt('repayNotePh')}</label>
            <input
              id="nasiya-repay-note"
              type="text"
              value={repayNote}
              onChange={(e) => setRepayNote(e.target.value)}
              placeholder={pt('repayNotePh')}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setRepayTarget(null);
                setRepayError('');
              }}
            >
              {t('common.cancel')}
            </button>
            <button type="submit" className="button primary" disabled={repaying}>
              {repaying ? '…' : t('common.confirm')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Ledger History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={pt('historyModalTitle')}
        subtitle={
          historyTarget ? (
            <span>
              {historyTarget.name} ·{' '}
              <span dir="ltr" style={MONO_INPUT_STYLE}>
                {historyTarget.phone}
              </span>
            </span>
          ) : (
            ''
          )
        }
        dir={resolvedDir}
        wide
      >
        {historyTarget && (
          <div style={{ display: 'grid', gap: 16 }}>
            {!Array.isArray(historyTarget.ledger) || historyTarget.ledger.length === 0 ? (
              <EmptyState title={pt('noHistory')} />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{pt('colDate')}</th>
                      <th>{pt('colLastEntry')}</th>
                      <th className="right number-value">{pt('colAmount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyTarget.ledger.map((l) => {
                      const isRepay = l.entry_type === 'repayment';
                      return (
                        <tr key={l.id}>
                          <td>{formatDualDate(l.created_at, lang)}</td>
                          <td>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <Badge tone={isRepay ? 'emerald' : 'saffron'}>
                                {isRepay ? pt('repayEntry') : pt('chargeEntry')}
                              </Badge>
                              {l.note ? (
                                <span style={{ color: 'var(--muted, #666C7A)', fontSize: 13 }}>
                                  {l.note}
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="right number-value">
                            {isRepay ? '−' : '+'}
                            {formatAfn(l.amount_afn, lang)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  const target = historyTarget;
                  setHistoryTarget(null);
                  setWhatsappCustomer(target);
                }}
              >
                <span dir="ltr">{ui.whatsappBtn}</span>
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => setHistoryTarget(null)}
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* WhatsApp Dari / RU Statement Modal */}
      <Modal
        open={Boolean(whatsappCustomer)}
        onClose={() => {
          setWhatsappCustomer(null);
          setCopied(false);
        }}
        title={t('pos.nasiyaWhatsapp')}
        subtitle={
          whatsappCustomer?.phone ? (
            <span dir="ltr" style={MONO_INPUT_STYLE}>
              {whatsappCustomer.phone}
            </span>
          ) : (
            ''
          )
        }
        dir={resolvedDir}
      >
        {whatsappCustomer && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="field">
              <textarea rows={6} readOnly value={buildWhatsappText(whatsappCustomer)} />
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  const text = buildWhatsappText(whatsappCustomer);
                  if (navigator?.clipboard?.writeText) {
                    navigator.clipboard.writeText(text).catch(() => {});
                  }
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2200);
                }}
              >
                {copied ? ui.copiedBtn : pt('copyDariRu')}
              </button>
              <a
                href={`https://wa.me/${String(whatsappCustomer.phone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                  buildWhatsappText(whatsappCustomer)
                )}`}
                target="_blank"
                rel="noreferrer"
                className="button primary"
              >
                {pt('openWhatsapp')}
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
