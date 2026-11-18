import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api.js';
import { PosRegisterView } from './pos/PosRegisterView.jsx';
import { ExpressPickPanel } from './pos/ExpressPickPanel.jsx';
import { PharmacyAfdaPanel } from './pos/PharmacyAfdaPanel.jsx';
import { NasiyaLedgerPanel } from './pos/NasiyaLedgerPanel.jsx';
import { TransfersPanel } from './pos/TransfersPanel.jsx';
import { CourierGateView } from './pos/CourierGateView.jsx';
import { CloudOperatorView } from './pos/CloudOperatorView.jsx';

const VALID_POS_TABS = ['register', 'express_pick', 'pharmacy', 'nasiya', 'transfers'];

export function PosWorkspace(props) {
  const {
    lang,
    dir,
    t,
    currentUser,
    activeStoreId,
    stores = [],
    onRefreshBootstrap,
    bootstrapData,
    onSwitchWorkspace,
    posTab,
    onChangePosTab,
    setPosTab,
  } = props;

  const [internalTab, setInternalTab] = useState(() =>
    currentUser?.role === 'pharmacist' ? 'pharmacy' : 'register'
  );

  const tab = VALID_POS_TABS.includes(posTab) ? posTab : internalTab;

  const selectTab = useCallback(
    (nextTab) => {
      if (!VALID_POS_TABS.includes(nextTab)) return;
      setInternalTab(nextTab);
      if (typeof onChangePosTab === 'function') {
        onChangePosTab(nextTab);
      } else if (typeof setPosTab === 'function') {
        setPosTab(nextTab);
      }
    },
    [onChangePosTab, setPosTab]
  );

  useEffect(() => {
    if (currentUser?.role === 'pharmacist') {
      selectTab('pharmacy');
    } else if (currentUser?.role === 'cashier') {
      selectTab('register');
    }
  }, [currentUser?.role, selectTab]);

  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [nasiyaCustomers, setNasiyaCustomers] = useState([]);

  const activeStore = useMemo(() => {
    const fallbackName =
      lang === 'en'
        ? 'TezMarket'
        : lang === 'fa'
          ? 'تیزمارکیت'
          : lang === 'ps'
            ? 'تیزمارکیټ'
            : 'ТезМаркет';
    return (
      stores.find((s) => Number(s.id) === Number(activeStoreId)) ||
      bootstrapData?.active_store ||
      stores[0] ||
      { id: activeStoreId || 1, name: fallbackName, usd_rate_afn: 66.2 }
    );
  }, [stores, activeStoreId, bootstrapData, lang]);

  const loadStoreData = useCallback(async () => {
    const sid = Number(activeStoreId || 1);
    try {
      const [prodRes, fefoRes, nasRes] = await Promise.all([
        apiFetch(`/api/pos/products?store_id=${sid}`),
        apiFetch(`/api/pos/pharmacy/fefo?store_id=${sid}`),
        apiFetch(`/api/pos/nasiya?store_id=${sid}`),
      ]);
      setProducts(prodRes?.products || []);
      setBatches([
        ...(fefoRes?.expired_batches || []),
        ...(fefoRes?.batches || []),
      ]);
      setNasiyaCustomers(nasRes?.customers || []);
    } catch {
      if (Array.isArray(bootstrapData?.products)) {
        setProducts(bootstrapData.products);
      }
    }
  }, [activeStoreId, bootstrapData]);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData, currentUser?.role]);

  const posTabs = [
    { id: 'register', label: t('pos.tab.register') },
    { id: 'express_pick', label: t('pos.tab.expressPick') },
    { id: 'pharmacy', label: t('pos.tab.pharmacy') },
    { id: 'nasiya', label: t('pos.tab.nasiya') },
    { id: 'transfers', label: t('pos.tab.transfers') },
  ];

  return (
    <div className="workspace-stack">
      <style>{'@media (min-width: 961px) { .pos-mobile-subtabs { display: none !important; } }'}</style>
      <nav
        className="workspace-tabs pos-tabs pos-mobile-subtabs"
        aria-label={t('pos.sectionsLabel')}
      >
        {posTabs.map((item) => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={isActive ? 'is-active' : undefined}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => selectTab(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === 'register' && (
        <PosRegisterView
          lang={lang}
          dir={dir}
          t={t}
          activeStoreId={Number(activeStoreId || 1)}
          activeStore={activeStore}
          currentUser={currentUser}
          products={products}
          batches={batches}
          nasiyaCustomers={nasiyaCustomers}
          onReloadStoreData={loadStoreData}
          onRefreshBootstrap={onRefreshBootstrap}
        />
      )}

      {tab === 'express_pick' && (
        <ExpressPickPanel
          lang={lang}
          dir={dir}
          t={t}
          activeStoreId={Number(activeStoreId || 1)}
          onReloadStoreData={loadStoreData}
          onRefreshBootstrap={onRefreshBootstrap}
          onSwitchWorkspace={onSwitchWorkspace}
        />
      )}

      {tab === 'pharmacy' && (
        <PharmacyAfdaPanel
          lang={lang}
          dir={dir}
          t={t}
          activeStoreId={Number(activeStoreId || 1)}
          currentUser={currentUser}
          onReloadStoreData={loadStoreData}
        />
      )}

      {tab === 'nasiya' && (
        <NasiyaLedgerPanel
          lang={lang}
          dir={dir}
          t={t}
          activeStoreId={Number(activeStoreId || 1)}
          nasiyaCustomers={nasiyaCustomers}
          onReloadStoreData={loadStoreData}
        />
      )}

      {tab === 'transfers' && (
        <TransfersPanel
          lang={lang}
          dir={dir}
          t={t}
          activeStoreId={Number(activeStoreId || 1)}
          stores={stores}
          onReloadStoreData={loadStoreData}
        />
      )}
    </div>
  );
}

export function CourierWorkspace(props) {
  return (
    <CourierGateView
      lang={props.lang}
      dir={props.dir}
      t={props.t}
      activeStoreId={props.activeStoreId}
      stores={props.stores}
      onRefreshBootstrap={props.onRefreshBootstrap}
      onSwitchWorkspace={props.onSwitchWorkspace}
    />
  );
}

export function CloudWorkspace(props) {
  return (
    <CloudOperatorView
      lang={props.lang}
      dir={props.dir}
      t={props.t}
      currentUser={props.currentUser}
      activeStoreId={props.activeStoreId}
      setActiveStoreId={props.setActiveStoreId}
      onRefreshBootstrap={props.onRefreshBootstrap}
      subCrumb={props.subCrumb}
      setSubCrumb={props.setSubCrumb}
    />
  );
}
