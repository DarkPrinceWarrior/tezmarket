import { useMemo, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  normalizeDigits,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  DropdownSelect,
  EmptyState,
  Modal,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, PanelFilters, PanelHeader, useIsPhone } from './panelKit.jsx';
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
  const isPhone = useIsPhone();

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

  const debtOf = (c) => Number(c.balance_afn || 0);
  const openRepay = (c) => {
    setRepayTarget(c);
    setRepayAmount(String(c.balance_afn));
    setRepayNote('');
    setRepayError('');
  };
  const customerActions = (c) => (
    <>
      <button
        type="button"
        className="button primary small"
        disabled={debtOf(c) <= 0}
        onClick={() => openRepay(c)}
      >
        {ui.repayBtn}
      </button>
      <button type="button" className="button secondary small" onClick={() => setHistoryTarget(c)}>
        {ui.historyBtn}
      </button>
    </>
  );
  const closeRepay = () => {
    setRepayTarget(null);
    setRepayError('');
  };
  const closeWhatsapp = () => {
    setWhatsappCustomer(null);
    setCopied(false);
  };
  const freeShare =
    summary.totalReceivable + summary.freeLimitAfn > 0
      ? summary.totalReceivable / (summary.totalReceivable + summary.freeLimitAfn)
      : 0;

  const emptyState = (
    <EmptyState
      title={t('common.empty')}
      subtitle={nasiyaCustomers.length === 0 ? ui.emptySub : ui.noFilteredSub}
      action={
        nasiyaCustomers.length === 0 ? (
          <button type="button" className="button primary small" onClick={() => setCreateOpen(true)}>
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
  );

  return (
    <div className="overview-page pos-panel">
      <PanelHeader
        title={ui.pageTitle}
        hideTitleOnPhone
        onRefresh={handleRefresh}
        refreshing={refreshing}
        refreshLabel={t('common.refresh')}
        primary={{ label: ui.newClientBtn, onClick: () => setCreateOpen(true) }}
      />

      <Feedback feedback={feedback} onClose={() => setFeedback(null)} closeLabel={t('common.close')} />

      <StatStrip
        label={ui.pageTitle}
        items={[
          {
            key: 'debt',
            label: ui.metricTotalDebt,
            value: formatAfn(summary.totalReceivable, lang),
            tone: 'warning',
            progress: freeShare,
          },
          {
            key: 'debtors',
            label: ui.metricDebtors,
            value: fmtCount(summary.activeDebtors, lang),
            ring: nasiyaCustomers.length ? summary.activeDebtors / nasiyaCustomers.length : 0,
          },
          {
            key: 'free',
            label: ui.metricFreeLimit,
            value: formatAfn(summary.freeLimitAfn, lang),
            tone: 'success',
          },
        ]}
      />

      <PanelFilters
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder={ui.searchPh}
        ariaLabel={ui.pageTitle}
        value={debtFilter}
        onChange={setDebtFilter}
        options={[
          { value: 'all', label: ui.filterAll },
          { value: 'with_debt', label: ui.filterWithDebt },
          { value: 'zero_debt', label: ui.filterNoDebt },
        ]}
      />

      {filteredCustomers.length === 0 ? (
        emptyState
      ) : isPhone ? (
        <DataCardList label={ui.pageTitle}>
          {filteredCustomers.map((c) => {
            const bal = debtOf(c);
            return (
              <DataCard
                key={c.id}
                title={c.name}
                subtitle={getNahiaName(c.nahia, lang)}
                status={
                  bal > 0
                    ? { tone: 'warning', label: ui.filterWithDebt }
                    : { tone: 'success', label: ui.filterNoDebt }
                }
                amount={formatAfn(bal, lang)}
                amountSub={ui.colDebt}
                facts={[
                  { label: ui.colPhone, value: <Mono>{c.phone}</Mono> },
                  { label: ui.colLimit, value: formatAfn(c.credit_limit_afn, lang) },
                ]}
                actions={customerActions(c)}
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
                  const bal = debtOf(c);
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
                          {customerActions(c)}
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

      {/* New client sheet */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={pt('newDebtorTitle')}
        dir={resolvedDir}
        footer={
          <>
            <button type="button" className="button secondary" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="nasiya-create-form" className="button primary" disabled={creating}>
              {pt('addNasiyaBtn')}
            </button>
          </>
        }
      >
        <form id="nasiya-create-form" onSubmit={handleCreateCustomer} className="pos-sheet-form">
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
              type="tel"
              inputMode="tel"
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
              inputMode="decimal"
              dir="ltr"
              style={MONO_INPUT_STYLE}
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              placeholder={ui.limitExamplePh}
            />
          </div>
        </form>
      </Modal>

      {/* Repay sheet */}
      <Modal
        open={Boolean(repayTarget)}
        onClose={closeRepay}
        title={t('pos.nasiyaRepay')}
        subtitle={
          repayTarget
            ? `${repayTarget.name} · ${pt('debtLabel')} ${formatAfn(repayTarget.balance_afn, lang)}`
            : ''
        }
        dir={resolvedDir}
        footer={
          <>
            <button type="button" className="button secondary" onClick={closeRepay}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="nasiya-repay-form" className="button primary" disabled={repaying}>
              {repaying ? '…' : t('common.confirm')}
            </button>
          </>
        }
      >
        <form id="nasiya-repay-form" onSubmit={handleRepay} className="pos-sheet-form">
          <div className="field">
            <label htmlFor="nasiya-repay-amount">{pt('repayAmountPh')}</label>
            <input
              id="nasiya-repay-amount"
              type="text"
              inputMode="decimal"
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
              <div className="pos-chip-row">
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
        </form>
      </Modal>

      {/* Ledger history sheet */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={pt('historyModalTitle')}
        subtitle={
          historyTarget ? (
            <span>
              {historyTarget.name} · <Mono>{historyTarget.phone}</Mono>
            </span>
          ) : (
            ''
          )
        }
        dir={resolvedDir}
        footer={
          historyTarget ? (
            <button
              type="button"
              className="button primary"
              onClick={() => {
                const target = historyTarget;
                setHistoryTarget(null);
                setWhatsappCustomer(target);
              }}
            >
              <span dir="ltr">{ui.whatsappBtn}</span>
            </button>
          ) : null
        }
      >
        {historyTarget &&
          (!Array.isArray(historyTarget.ledger) || historyTarget.ledger.length === 0 ? (
            <div className="pos-empty-flat">
              <EmptyState compact title={pt('noHistory')} />
            </div>
          ) : (
            <ul className="pos-ledger" aria-label={pt('historyModalTitle')}>
              {historyTarget.ledger.map((l) => {
                const isRepay = l.entry_type === 'repayment';
                return (
                  <li key={l.id}>
                    <div className="pos-ledger-main">
                      <span className="pos-ledger-date">{formatDualDate(l.created_at, lang)}</span>
                      <Badge tone={isRepay ? 'emerald' : 'saffron'}>
                        {isRepay ? pt('repayEntry') : pt('chargeEntry')}
                      </Badge>
                      {l.note ? <span className="pos-ledger-note">{l.note}</span> : null}
                    </div>
                    <strong className="tabular pos-ledger-amount" dir="ltr">
                      {isRepay ? '−' : '+'}
                      {formatAfn(l.amount_afn, lang)}
                    </strong>
                  </li>
                );
              })}
            </ul>
          ))}
      </Modal>

      {/* WhatsApp statement sheet */}
      <Modal
        open={Boolean(whatsappCustomer)}
        onClose={closeWhatsapp}
        title={t('pos.nasiyaWhatsapp')}
        subtitle={whatsappCustomer?.phone ? <Mono>{whatsappCustomer.phone}</Mono> : ''}
        dir={resolvedDir}
        footer={
          whatsappCustomer ? (
            <>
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
            </>
          ) : null
        }
      >
        {whatsappCustomer && (
          <div className="field">
            <textarea rows={6} readOnly value={buildWhatsappText(whatsappCustomer)} />
          </div>
        )}
      </Modal>
    </div>
  );
}
