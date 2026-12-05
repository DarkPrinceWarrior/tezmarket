import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, formatAfn, getAuthToken, pickLocalized, setAuthToken } from './api.js';
import { BrandMark, DropdownSelect, dismissDetailsPopup } from './components/SharedUI.jsx';
import {
  BottomNav,
  MobileTopBar,
  NavIcon,
  Notice,
  NotificationsPage,
  ProfilePage,
  RegisterBusinessModal,
  SectionStrip,
} from './components/MobileShell.jsx';
import { LANGUAGES, createT } from './i18n.js';
import { ROLE_HOME, allowedWorkspaces, createShellT } from './shellLocale.js';
import { ExpressWorkspace } from './views/ExpressWorkspace.jsx';
import {
  CloudWorkspace,
  CourierWorkspace,
  PosWorkspace,
} from './views/PosCloudWorkspace.jsx';

const PREF_LANG_KEY = 'ashna_pref_lang';
const PALETTE = 'carbon-coral';
const PREF_FRAME_KEY = 'ashna_pref_mobile_frame';
const PREF_WS_KEY = 'ashna_pref_workspace';
const PREF_POS_TAB_KEY = 'ashna_pref_pos_tab';
const SIDEBAR_COLLAPSED_KEY = 'ashna_sidebar_collapsed';
const NAV_GROUPS_KEY = 'ashna_nav_groups';

const VALID_WORKSPACES = ['express', 'pos', 'courier', 'cloud'];
const VALID_POS_TABS = ['register', 'express_pick', 'pharmacy', 'nasiya', 'transfers'];

const SR_ONLY_SELECT_STYLE = {
  position: 'absolute',
  width: 1,
  height: 1,
  minWidth: 0,
  minHeight: 0,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
  opacity: 0,
  pointerEvents: 'none',
};

const DEMO_PERSONA_NAMES = {
  operator: {
    ru: 'Мерадж Хотак',
    fa: 'میراج هوتک',
    ps: 'میراج هوتک',
    en: 'Meraj Hotak',
  },
  owner: {
    ru: 'Хабибулла Рахими',
    fa: 'حبیب‌الله رحیمی',
    ps: 'حبیب الله رحیمي',
    en: 'Habibullah Rahimi',
  },
  cashier: {
    ru: 'Ахмад Карими',
    fa: 'احمد کریمی',
    ps: 'احمد کریمي',
    en: 'Ahmad Karimi',
  },
  pharmacist: {
    ru: 'Др. Зармина Попал',
    fa: 'داکتر زرمینه پوپل',
    ps: 'ډاکټره زرمینه پوپل',
    en: 'Dr. Zarmina Popal',
  },
  agent: {
    ru: 'Билал Вардак',
    fa: 'بلال وردک',
    ps: 'بلال وردک',
    en: 'Bilal Wardak',
  },
  courier: {
    ru: 'Фаридулла Нури',
    fa: 'فریدالله نوری',
    ps: 'فریدالله نوري',
    en: 'Faridullah Nuri',
  },
  customer: {
    ru: 'Мариам Ахмади',
    fa: 'مریم احمدی',
    ps: 'مریم احمدي',
    en: 'Mariam Ahmadi',
  },
};

function resolvePersonaName(user, lang) {
  if (!user) return '';
  const localized = DEMO_PERSONA_NAMES[user.role]?.[lang];
  if (localized) return localized;
  return user.full_name || user.name || '';
}

function readPref(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const val = window.localStorage.getItem(key);
    return val !== null && val !== '' ? val : fallback;
  } catch {
    return fallback;
  }
}

function writePref(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, String(value));
    }
  } catch {
    // ignore storage errors
  }
}

function readJsonPref(key, fallback) {
  try {
    const raw = readPref(key, '');
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const MOBILE_QUERY = '(max-width: 960px)';
const NOTIFY_ROLES = ['cashier', 'pharmacist', 'operator', 'owner', 'courier', 'customer'];
const NOTIFY_STATUSES = {
  cashier: ['new'],
  pharmacist: ['new'],
  operator: ['new'],
  owner: ['new'],
  courier: ['ready_for_courier', 'en_route', 'at_gate'],
  customer: ['new', 'ready_for_courier', 'en_route', 'at_gate'],
};
const ORDER_STATUS_META = {
  new: { key: 'orderNew', tone: 'warning' },
  ready_for_courier: { key: 'orderReady', tone: 'info' },
  en_route: { key: 'orderEnRoute', tone: 'info' },
  at_gate: { key: 'orderAtGate', tone: 'success' },
};
const POS_TAB_DEFS = [
  { tab: 'register', label: 'tabRegister' },
  { tab: 'express_pick', label: 'tabPick' },
  { tab: 'pharmacy', label: 'tabPharmacy' },
  { tab: 'nasiya', label: 'tabNasiya' },
  { tab: 'transfers', label: 'tabTransfers' },
];

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export default function App() {
  const [lang, setLangState] = useState(() => {
    const saved = readPref(PREF_LANG_KEY, 'ru');
    return LANGUAGES.some((l) => l.code === saved) ? saved : 'ru';
  });

  const [registerOpen, setRegisterOpen] = useState(false);

  const [mobileFrame, setMobileFrameState] = useState(() => {
    return readPref(PREF_FRAME_KEY, 'false') === 'true';
  });

  const [workspace, setWorkspaceState] = useState(() => {
    const saved = readPref(PREF_WS_KEY, 'express');
    return VALID_WORKSPACES.includes(saved) ? saved : 'express';
  });

  const [posTab, setPosTabState] = useState(() => {
    const saved = readPref(PREF_POS_TAB_KEY, 'register');
    return VALID_POS_TABS.includes(saved) ? saved : 'register';
  });

  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => {
    const saved = readPref(SIDEBAR_COLLAPSED_KEY, '0');
    return saved === '1' || saved === 'true';
  });

  const [closedGroups, setClosedGroups] = useState(() => {
    const parsed = readJsonPref(NAV_GROUPS_KEY, {});
    return parsed && typeof parsed === 'object' ? parsed : {};
  });

  const [screen, setScreen] = useState(null);
  const [authReady, setAuthReady] = useState(() => !getAuthToken());
  const [notifOrders, setNotifOrders] = useState([]);
  const [expressProfileSignal, setExpressProfileSignal] = useState(0);
  const [activeStoreId, setActiveStoreId] = useState(1);
  const [bootstrapData, setBootstrapData] = useState(null);
  const [demoUsers, setDemoUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [subCrumb, setSubCrumb] = useState(null);
  const [liteMode, setLiteMode] = useState(false);
  const [expressUssdSignal, setExpressUssdSignal] = useState(0);
  const isMobile = useMediaQuery(MOBILE_QUERY);

  const dragRef = useRef(null);
  const profilePopoverRef = useRef(null);

  const closeProfilePopover = useCallback(() => {
    if (profilePopoverRef.current) profilePopoverRef.current.open = false;
  }, []);

  const onToggleLite = useCallback(() => {
    setLiteMode((v) => !v);
  }, []);

  const langObj = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0],
    [lang]
  );
  const dir = langObj.dir;
  const t = useMemo(() => createT(lang), [lang]);

  useEffect(() => dismissDetailsPopup(profilePopoverRef.current), []);

  const setLang = useCallback((nextLang) => {
    const valid = LANGUAGES.some((l) => l.code === nextLang) ? nextLang : 'ru';
    setLangState(valid);
    writePref(PREF_LANG_KEY, valid);
  }, []);

  const setMobileFrame = useCallback((nextVal) => {
    setMobileFrameState((prev) => {
      const resolved = typeof nextVal === 'function' ? Boolean(nextVal(prev)) : Boolean(nextVal);
      writePref(PREF_FRAME_KEY, resolved ? 'true' : 'false');
      return resolved;
    });
  }, []);

  const setPosTab = useCallback((nextTab) => {
    if (VALID_POS_TABS.includes(nextTab)) {
      setPosTabState(nextTab);
      writePref(PREF_POS_TAB_KEY, nextTab);
      setSubCrumb(null);
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsedState((prev) => {
      const next = !prev;
      writePref(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      return next;
    });
  }, []);

  const toggleGroup = useCallback((groupKey) => {
    setClosedGroups((prev) => {
      const next = { ...prev, [groupKey]: !prev[groupKey] };
      writePref(NAV_GROUPS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const onSwitchWorkspace = useCallback(
    (nextWs) => {
      if (typeof nextWs === 'string' && nextWs.startsWith('pos:')) {
        const subTab = nextWs.slice(4);
        if (VALID_POS_TABS.includes(subTab)) {
          setPosTab(subTab);
        }
        setWorkspaceState('pos');
        writePref(PREF_WS_KEY, 'pos');
        setSubCrumb(null);
        return;
      }
      if (VALID_WORKSPACES.includes(nextWs)) {
        setWorkspaceState(nextWs);
        writePref(PREF_WS_KEY, nextWs);
        setSubCrumb(null);
      }
    },
    [setPosTab]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    document.documentElement.dataset.palette = PALETTE;
    document.title = t('app.title');
  }, [dir, lang, t]);

  const onRefreshBootstrap = useCallback(
    async (storeIdOverride) => {
      const targetStore = storeIdOverride ?? activeStoreId;
      setLoadingBootstrap(true);
      try {
        const data = await apiFetch(
          `/api/bootstrap?store_id=${encodeURIComponent(targetStore)}&lite=0`
        );
        setBootstrapData(data);
        return data;
      } catch {
        return null;
      } finally {
        setLoadingBootstrap(false);
      }
    },
    [activeStoreId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const usersResp = await apiFetch('/api/auth/demo-users');
        if (!cancelled) {
          const list = Array.isArray(usersResp) ? usersResp : usersResp?.users || [];
          setDemoUsers(list);
        }
      } catch {
        // ignore if backend starting
      }
      try {
        const meResp = await apiFetch('/api/auth/me');
        if (!cancelled && meResp) {
          const meUser = meResp.user || meResp;
          setCurrentUser(meUser);
          if (meUser?.store_id) {
            setActiveStoreId(Number(meUser.store_id));
          }
          if (!readPref(PREF_WS_KEY, '') && meUser?.role && ROLE_HOME[meUser.role]) {
            setWorkspaceState(ROLE_HOME[meUser.role]);
          }
          if (meUser?.role === 'pharmacist') {
            setPosTab('pharmacy');
          } else if (meUser?.role === 'cashier' || meUser?.role === 'owner') {
            setPosTab('register');
          }
        }
      } catch {
        // unauthenticated guest mode is allowed
      }
      if (!cancelled) setAuthReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [setPosTab]);

  useEffect(() => {
    const timer = setTimeout(() => setAuthReady(true), 6000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    onRefreshBootstrap(activeStoreId);
  }, [activeStoreId, onRefreshBootstrap]);

  const stores = useMemo(() => {
    if (Array.isArray(bootstrapData?.stores)) return bootstrapData.stores;
    return [];
  }, [bootstrapData]);

  const storeOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: pickLocalized(s, 'name', lang) || s.name,
      })),
    [stores, lang]
  );

  const selectedStoreLabel = useMemo(() => {
    const match = storeOptions.find((opt) => opt.value === String(activeStoreId));
    return match?.label || '';
  }, [storeOptions, activeStoreId]);

  const routeWorkspaceForRole = useCallback(
    (role) => {
      if (role === 'pharmacist') {
        setPosTab('pharmacy');
        onSwitchWorkspace('pos');
      } else if (role === 'cashier' || role === 'owner') {
        setPosTab('register');
        onSwitchWorkspace('pos');
      } else if (role === 'courier') {
        onSwitchWorkspace('courier');
      } else if (role === 'operator' || role === 'agent') {
        onSwitchWorkspace('cloud');
      } else if (role === 'customer') {
        onSwitchWorkspace('express');
      }
    },
    [onSwitchWorkspace, setPosTab]
  );

  const handlePersonaChange = async (email) => {
    closeProfilePopover();
    setSubCrumb(null);
    dismissScreen();
    if (!email) {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setAuthToken('');
      setCurrentUser(null);
      await onRefreshBootstrap(activeStoreId);
      return;
    }
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email, quick_switch: true },
      });
      if (res?.access_token || res?.token) {
        setAuthToken(res.access_token || res.token);
      }
      const userObj = res?.user || demoUsers.find((u) => u.email === email) || null;
      setCurrentUser(userObj);
      const nextStoreId = userObj?.store_id ? Number(userObj.store_id) : activeStoreId;
      if (userObj?.store_id) {
        setActiveStoreId(nextStoreId);
      }
      await onRefreshBootstrap(nextStoreId);
      routeWorkspaceForRole(userObj?.role);
    } catch {
      const fallbackUser = demoUsers.find((u) => u.email === email) || null;
      setCurrentUser(fallbackUser);
      const nextStoreId = fallbackUser?.store_id ? Number(fallbackUser.store_id) : activeStoreId;
      if (fallbackUser?.store_id) {
        setActiveStoreId(nextStoreId);
      }
      await onRefreshBootstrap(nextStoreId);
      routeWorkspaceForRole(fallbackUser?.role);
    } finally {
      closeProfilePopover();
    }
  };

  const activeStoreObj = useMemo(() => {
    const list = bootstrapData?.stores || [];
    return list.find((s) => Number(s.id) === Number(activeStoreId)) || bootstrapData?.active_store || list[0] || null;
  }, [bootstrapData, activeStoreId]);
  const isPharmacyStore = activeStoreObj?.store_type === 'pharmacy';

  const navGroups = useMemo(
    () => [
      {
        key: 'delivery',
        heading: t('nav.groupDelivery'),
        items: [
          {
            id: 'express',
            label: t('nav.expressLabel'),
            workspace: 'express',
          },
        ],
      },
      {
        key: 'pos',
        heading: t('nav.groupPos'),
        items: [
          { id: 'pos:register', label: t('pos.tab.register'), workspace: 'pos', posTab: 'register' },
          { id: 'pos:express_pick', label: t('pos.tab.expressPick'), workspace: 'pos', posTab: 'express_pick' },
          {
            id: 'pos:pharmacy',
            icon: isPharmacyStore ? 'pos:pharmacy' : 'pos:catalog',
            label: isPharmacyStore ? t('pos.tab.pharmacy') : createShellT(lang)('tabCatalog'),
            workspace: 'pos',
            posTab: 'pharmacy',
          },
          { id: 'pos:nasiya', label: t('pos.tab.nasiya'), workspace: 'pos', posTab: 'nasiya' },
          { id: 'pos:transfers', label: t('pos.tab.transfers'), workspace: 'pos', posTab: 'transfers' },
        ],
      },
      {
        key: 'network',
        heading: t('nav.groupNetwork'),
        items: [
          { id: 'courier', label: t('nav.courier'), workspace: 'courier' },
          { id: 'cloud', label: t('nav.cloud'), workspace: 'cloud' },
        ],
      },
    ],
    [t, isPharmacyStore, lang]
  );

  const currentSectionTitle = useMemo(() => {
    if (workspace === 'express') return t('nav.expressLabel');
    if (workspace === 'pos') {
      const posMap = {
        register: t('pos.tab.register'),
        express_pick: t('pos.tab.expressPick'),
        pharmacy: isPharmacyStore ? t('pos.tab.pharmacy') : createShellT(lang)('tabCatalog'),
        nasiya: t('pos.tab.nasiya'),
        transfers: t('pos.tab.transfers'),
      };
      return posMap[posTab] || t('pos.tab.register');
    }
    if (workspace === 'courier') return t('nav.courier');
    return t('nav.cloud');
  }, [workspace, posTab, t, isPharmacyStore, lang]);

  const getRoleLabel = useCallback(
    (role) => {
      switch (role) {
        case 'operator':
          return t('auth.role.operator');
        case 'owner':
          return t('auth.role.owner');
        case 'cashier':
          return t('auth.role.cashier');
        case 'pharmacist':
          return t('auth.role.pharmacist');
        case 'agent':
          return t('auth.role.agent');
        case 'courier':
          return t('auth.role.courier');
        case 'customer':
          return t('auth.role.customer');
        default:
          return t('auth.role.guest');
      }
    },
    [t]
  );

  const userRoleCode =
    currentUser?.role && currentUser.role !== 'guest' ? currentUser.role : 'guest';
  const isGuest = !currentUser || userRoleCode === 'guest';
  const roleLabel = getRoleLabel(userRoleCode);
  const displayName = !isGuest
    ? resolvePersonaName(currentUser, lang) || roleLabel
    : t('auth.guestShort');
  const avatarInitials = isGuest
    ? String(displayName).trim().charAt(0).toUpperCase() || 'Г'
    : String(displayName)
        .trim()
        .split(/\s+/)
        .map((w) => w.charAt(0))
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'M';

  const allowed = useMemo(() => allowedWorkspaces(userRoleCode), [userRoleCode]);
  const ts = useMemo(() => createShellT(lang), [lang]);
  const canNotify = NOTIFY_ROLES.includes(userRoleCode);
  const resolveUserName = useCallback((u) => resolvePersonaName(u, lang), [lang]);

  // ---- overlay screens (profile / more / notifications) with system-back support
  const openScreen = useCallback((name) => {
    try {
      if (window.history.state?.tmScreen) window.history.replaceState({ tmScreen: name }, '');
      else window.history.pushState({ tmScreen: name }, '');
    } catch {
      // history unavailable
    }
    setScreen(name);
  }, []);

  const dismissScreen = useCallback(() => {
    setScreen(null);
    try {
      if (window.history.state?.tmScreen) window.history.back();
    } catch {
      // history unavailable
    }
  }, []);

  useEffect(() => {
    const onPop = (event) => setScreen(event.state?.tmScreen || null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // ---- role gate: a role never lands on a workspace it cannot open
  useEffect(() => {
    if (!authReady) return;
    if (!allowed.includes(workspace)) {
      onSwitchWorkspace(ROLE_HOME[userRoleCode] || 'express');
    }
  }, [authReady, allowed, workspace, userRoleCode, onSwitchWorkspace]);

  // ---- notifications are derived from live express orders, never invented
  useEffect(() => {
    if (!canNotify) {
      setNotifOrders([]);
      return undefined;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const res = await apiFetch(`/api/express/orders?store_id=${encodeURIComponent(activeStoreId)}`);
        if (!cancelled) setNotifOrders(Array.isArray(res?.orders) ? res.orders : []);
      } catch {
        // keep the previous list
      }
    };
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [canNotify, activeStoreId, currentUser?.id]);

  const notifications = useMemo(() => {
    const statuses = NOTIFY_STATUSES[userRoleCode];
    if (!statuses) return [];
    return notifOrders
      .filter((o) => statuses.includes(o.status))
      .filter((o) => userRoleCode !== 'customer' || Number(o.customer_id) === Number(currentUser?.id))
      .map((o) => {
        const meta = ORDER_STATUS_META[o.status] || { key: 'orderActive', tone: 'neutral' };
        return {
          id: o.id,
          status: o.status,
          title: o.order_no,
          subtitle: [o.nahia, userRoleCode === 'customer' ? '' : o.customer_name].filter(Boolean).join(' · '),
          statusLabel: ts(meta.key),
          tone: meta.tone,
          amount: formatAfn(o.total_afn, lang),
        };
      });
  }, [notifOrders, userRoleCode, currentUser?.id, ts, lang]);

  const onOpenNotification = useCallback(
    (n) => {
      dismissScreen();
      if (userRoleCode === 'courier') {
        onSwitchWorkspace('courier');
      } else if (userRoleCode === 'customer') {
        onSwitchWorkspace('express');
        setExpressProfileSignal((v) => v + 1);
      } else {
        onSwitchWorkspace('pos:express_pick');
      }
      void n;
    },
    [dismissScreen, onSwitchWorkspace, userRoleCode]
  );

  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((g) => ({ ...g, items: g.items.filter((item) => allowed.includes(item.workspace)) }))
        .filter((g) => g.items.length > 0),
    [navGroups, allowed]
  );

  const posSectionLabel = (tab) => {
    if (tab === 'pharmacy') return isPharmacyStore ? ts('tabPharmacy') : ts('tabCatalog');
    return ts(POS_TAB_DEFS.find((d) => d.tab === tab)?.label || 'tabRegister');
  };
  const hasMore = userRoleCode === 'operator' || userRoleCode === 'owner';
  const posNavForRole = userRoleCode === 'cashier' || userRoleCode === 'pharmacist';

  const goWorkspace = (ws, tab) => {
    if (screen) dismissScreen();
    if (tab) setPosTab(tab);
    onSwitchWorkspace(ws);
  };

  const handleRegisteredBusiness = useCallback(
    async (res) => {
      if (res?.token) setAuthToken(res.token);
      if (res?.user) setCurrentUser(res.user);
      const newStoreId = Number(res?.store?.id || res?.user?.store_id || 1);
      setActiveStoreId(newStoreId);
      try {
        const usersResp = await apiFetch('/api/auth/demo-users');
        setDemoUsers(usersResp?.users || []);
      } catch {
        // ignore
      }
      await onRefreshBootstrap(newStoreId);
      setScreen(null);
      setPosTab('register');
      onSwitchWorkspace('pos');
    },
    [onRefreshBootstrap, onSwitchWorkspace, setPosTab]
  );

  const bottomItems = (() => {
    if (!isMobile) return [];
    if (posNavForRole) {
      return POS_TAB_DEFS.map((d) => ({
        id: `pos:${d.tab}`,
        icon: d.tab === 'pharmacy' ? (isPharmacyStore ? 'pos:pharmacy' : 'pos:catalog') : `pos:${d.tab}`,
        label: posSectionLabel(d.tab),
        active: !screen && workspace === 'pos' && posTab === d.tab,
        onClick: () => goWorkspace('pos', d.tab),
      }));
    }
    if (hasMore) {
      const allWs = userRoleCode === 'owner'
        ? [
            { id: 'pos', label: ts('wsPos') },
            { id: 'cloud', label: ts('wsCloud') },
            { id: 'express', label: ts('wsExpress') },
          ]
        : [
            { id: 'cloud', label: ts('wsCloud') },
            { id: 'pos', label: ts('wsPos') },
            { id: 'express', label: ts('wsExpress') },
            { id: 'courier', label: ts('wsCourier') },
          ];
      const wsItems = allWs
        .filter((item) => allowed.includes(item.id))
        .map((item) => ({
          ...item,
          active: !screen && workspace === item.id,
          onClick: () => goWorkspace(item.id),
        }));
      return [
        ...wsItems,
        {
          id: 'more',
          label: ts('more'),
          active: screen === 'more' || screen === 'profile',
          onClick: () => openScreen('more'),
        },
      ];
    }
    return [];
  })();

  const sectionStripItems =
    isMobile && hasMore && workspace === 'pos' && !screen
      ? POS_TAB_DEFS.map((d) => ({
          id: d.tab,
          label: posSectionLabel(d.tab),
          active: posTab === d.tab,
          onClick: () => setPosTab(d.tab),
        }))
      : [];

  const screenTitle =
    screen === 'notifications'
      ? ts('notifications')
      : screen === 'more'
      ? ts('more')
      : screen === 'profile'
      ? isGuest
        ? ts('signInTitle')
        : ts('profile')
      : null;

  const mobileSectionTitle = (() => {
    if (workspace === 'express') return t('nav.expressLabel');
    if (workspace === 'pos') return posSectionLabel(posTab);
    if (workspace === 'courier') return t('nav.courier');
    return t('nav.cloud');
  })();

  const resetSubCrumb = () => {
    if (typeof subCrumb?.onReset === 'function') subCrumb.onReset();
    setSubCrumb(null);
  };

  const mobileTitle = screenTitle || subCrumb?.label || mobileSectionTitle;
  const mobileBack = screen ? dismissScreen : subCrumb ? resetSubCrumb : null;

  const notFoundPath =
    typeof window !== 'undefined' &&
    window.location &&
    !['/', '/index.html'].includes(window.location.pathname);

  const sharedProps = {
    lang,
    setLang,
    dir,
    t,
    palette: PALETTE,
    setPalette: () => {},
    mobileFrame,
    setMobileFrame,
    currentUser,
    setCurrentUser,
    demoUsers,
    activeStoreId,
    setActiveStoreId,
    stores,
    onRefreshBootstrap,
    bootstrapData,
    onSwitchWorkspace,
    posTab,
    onChangePosTab: setPosTab,
    setPosTab,
    subCrumb,
    setSubCrumb,
    liteMode,
    setLiteMode,
    onToggleLite,
    expressProfileSignal,
    expressUssdSignal,
  };

  const isMobileExpress = workspace === 'express';

  function handleDragMove(event) {
    if (!dragRef.current || dragRef.current.changed) return;
    const rtlFactor = dir === 'rtl' ? -1 : 1;
    const delta = (event.clientX - dragRef.current.x) * rtlFactor;
    if ((sidebarCollapsed && delta > 32) || (!sidebarCollapsed && delta < -32)) {
      dragRef.current.changed = true;
      toggleSidebarCollapsed();
    }
  }

  const bellProps = canNotify
    ? { count: notifications.length, label: ts('notifications'), onClick: () => openScreen('notifications') }
    : null;

  const brandActionLabel = sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar');

  const hasBottomNav = bottomItems.length > 1;
  useEffect(() => {
    // lets portaled sheets and floating bars read --bottom-nav-h from <html>
    document.documentElement.dataset.bottomNav = hasBottomNav ? '1' : '0';
  }, [hasBottomNav]);

  const workspaceHost = !authReady ? null : !allowed.includes(workspace) ? (
    <Notice text={ts('noAccess')} />
  ) : (
    <>
      {workspace === 'express' && <ExpressWorkspace {...sharedProps} />}
      {workspace === 'pos' && <PosWorkspace {...sharedProps} />}
      {workspace === 'courier' && <CourierWorkspace {...sharedProps} />}
      {workspace === 'cloud' && <CloudWorkspace {...sharedProps} />}
    </>
  );

  const screenNode =
    screen === 'notifications' ? (
      <NotificationsPage ts={ts} items={notifications} onOpen={onOpenNotification} />
    ) : (screen === 'profile' || screen === 'more') && isMobile ? (
      <ProfilePage
        brandName={t('app.brand')}
        ts={ts}
        t={t}
        lang={lang}
        setLang={setLang}
        isGuest={isGuest}
        displayName={displayName}
        roleLabel={roleLabel}
        avatarInitials={avatarInitials}
        demoUsers={demoUsers}
        currentUser={currentUser}
        resolveName={resolveUserName}
        getRoleLabel={getRoleLabel}
        onPersona={handlePersonaChange}
        onSignOut={() => handlePersonaChange('')}
        onOpenRegister={() => setRegisterOpen(true)}
        storeOptions={storeOptions}
        activeStoreId={activeStoreId}
        setActiveStoreId={setActiveStoreId}
        showExpressTools={workspace === 'express' || hasMore}
        liteMode={liteMode}
        onToggleLite={onToggleLite}
        onUssd={() => {
          setExpressUssdSignal((n) => n + 1);
          goWorkspace('express');
        }}
      />
    ) : null;

  const stageClass = `content main-stage ${isMobileExpress && !screen ? 'main-stage--mobile-express' : ''}`.trim();

  if (notFoundPath) {
    return (
      <div className="app-shell app-shell--notice" dir={dir} data-palette={PALETTE}>
        <Notice text={ts('notFound')} />
      </div>
    );
  }

  if (isMobile) {
    return (
      <div
        className={`app-shell m-shell ${bottomItems.length ? 'has-bottom-nav' : ''}`.trim()}
        dir={dir}
        data-palette={PALETTE}
      >
        <MobileTopBar
          title={mobileTitle}
          onBack={mobileBack}
          backLabel={ts('back')}
          onHome={() => goWorkspace(ROLE_HOME[userRoleCode] || 'express')}
          bell={screen === 'notifications' ? null : bellProps}
          avatar={
            hasMore || screen === 'profile'
              ? null
              : {
                  label: isGuest ? ts('signInTitle') : t('auth.profileSettings'),
                  initials: isGuest ? <NavIcon id="user" size={16} /> : avatarInitials,
                  onClick: () => openScreen('profile'),
                }
          }
        />
        <SectionStrip items={sectionStripItems} label={ts('sectionsOf')} />
        <main id="workspace-content" tabIndex={-1} className={`${stageClass} m-stage`}>
          {screenNode}
          <div className="ws-host" hidden={Boolean(screenNode)}>
            {workspaceHost}
          </div>
        </main>
        <BottomNav items={bottomItems} label={t('nav.mainNavigation')} />
        <RegisterBusinessModal
          open={registerOpen}
          onClose={() => setRegisterOpen(false)}
          lang={lang}
          dir={dir}
          ts={ts}
          nahias={bootstrapData?.nahias || []}
          onRegistered={handleRegisteredBusiness}
        />
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`.trim()}
      dir={dir}
      data-palette={PALETTE}
    >
      <a
        className="skip-link no-print"
        href="#workspace-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('workspace-content')?.focus();
        }}
      >
        {t('nav.skipToContent')}
      </a>

      <aside id="main-navigation" className="sidebar no-print">
        <div className="sidebar-top">
          <button
            type="button"
            className="brand-toggle"
            onClick={toggleSidebarCollapsed}
            aria-label={brandActionLabel}
            title={brandActionLabel}
            aria-expanded={!sidebarCollapsed}
            aria-controls="sidebar-links"
          >
            <div className="brand">
              <div className="brand-mark">
                <BrandMark size={36} />
              </div>
              <div className="brand-copy">
                <strong className="brand-lockup" dir="ltr">
                  <span>MS</span>{' '}
                  <span className="brand-go-pill">GO</span>
                </strong>
                <span>{t('app.subtitle')}</span>
              </div>
            </div>
          </button>
        </div>

        <nav id="sidebar-links" aria-label={t('nav.mainNavigation')}>
          {visibleNavGroups.map((group) => {
            const isExpanded = !closedGroups[group.key];
            const showItems = isExpanded || sidebarCollapsed;
            return (
              <div className="nav-group" key={group.key}>
                <button
                  type="button"
                  className="nav-heading"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.key)}
                >
                  <span>{group.heading}</span>
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {showItems &&
                  group.items.map((item) => {
                    const isSelected =
                      !screen &&
                      (item.posTab
                        ? workspace === 'pos' && posTab === item.posTab
                        : workspace === item.workspace);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        aria-label={item.label}
                        aria-current={isSelected ? 'page' : undefined}
                        className={`nav-item ${isSelected ? 'selected' : ''}`.trim()}
                        onClick={() => {
                          if (screen) dismissScreen();
                          if (item.posTab) {
                            setPosTab(item.posTab);
                          }
                          onSwitchWorkspace(item.workspace);
                        }}
                      >
                        <NavIcon id={item.icon || item.id} size={18} />
                        <span className="nav-text">{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div
          className="sidebar-drag"
          role="separator"
          tabIndex={0}
          aria-label={t('nav.resizeSidebar')}
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={sidebarCollapsed ? 0 : 1}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            dragRef.current = { x: event.clientX, changed: false };
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={handleDragMove}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onKeyDown={(event) => {
            if (['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) {
              event.preventDefault();
              toggleSidebarCollapsed();
            }
          }}
        />
      </aside>

      <div className="main-area">
        <header className="topbar no-print">
          <div className="topbar-left">
            <nav className="breadcrumb-track breadcrumbs" aria-label={t('nav.breadcrumb')}>
              {screen === 'notifications' ? (
                <strong aria-current="page">{ts('notifications')}</strong>
              ) : (
                <>
                  {workspace === 'express' &&
                    (subCrumb && subCrumb.label ? (
                      <>
                        <button
                          type="button"
                          className="workspace-crumb crumb-link"
                          onClick={resetSubCrumb}
                        >
                          {t('nav.expressLabel')}
                        </button>
                        <span aria-hidden="true" className="crumb-divider">
                          /
                        </span>
                        <strong aria-current="page">{subCrumb.label}</strong>
                      </>
                    ) : (
                      <strong aria-current="page">{t('nav.expressLabel')}</strong>
                    ))}

                  {workspace === 'pos' && (
                    <>
                      <button
                        type="button"
                        className="workspace-crumb crumb-link"
                        onClick={() => setPosTab('register')}
                      >
                        {t('nav.posParent')}
                      </button>
                      <span aria-hidden="true" className="crumb-divider">
                        /
                      </span>
                      <strong aria-current="page">{currentSectionTitle}</strong>
                    </>
                  )}

                  {workspace === 'courier' && (
                    <>
                      <span>{t('nav.logisticsParent')}</span>
                      <span aria-hidden="true" className="crumb-divider">
                        /
                      </span>
                      <strong aria-current="page">{t('nav.courier')}</strong>
                    </>
                  )}

                  {workspace === 'cloud' && (
                    <>
                      <button
                        type="button"
                        className="workspace-crumb crumb-link"
                        onClick={resetSubCrumb}
                      >
                        {t('nav.cloud')}
                      </button>
                      <span aria-hidden="true" className="crumb-divider">
                        /
                      </span>
                      <strong aria-current="page">
                        {subCrumb?.label || t('cloud.tab.overviewShort')}
                      </strong>
                    </>
                  )}
                </>
              )}
            </nav>
          </div>

          <div className="topbar-right shell-controls">
            {storeOptions.length > 1 ? (
              <DropdownSelect
                size="sm"
                align="end"
                ariaLabel={t('auth.store')}
                title={
                  selectedStoreLabel
                    ? `${t('auth.store')}: ${selectedStoreLabel}`
                    : t('auth.store')
                }
                value={String(activeStoreId)}
                onChange={(e) => setActiveStoreId(Number(e.target.value))}
                options={storeOptions}
                className="topbar-store-select"
              />
            ) : selectedStoreLabel ? (
              <span
                className="topbar-store-badge"
                data-testid="topbar-single-store-badge"
                title={selectedStoreLabel}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  height: 36,
                  paddingInline: 12,
                  borderRadius: 8,
                  border: '1px solid var(--line, #DCDAD4)',
                  background: 'var(--surface, #FFFFFF)',
                  color: 'var(--ink, #0E0F12)',
                  fontSize: 13,
                  fontWeight: 500,
                  maxWidth: 260,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {selectedStoreLabel}
              </span>
            ) : null}

            <div
              className="lang-switcher"
              role="group"
              aria-label={t('auth.language')}
              style={{
                height: 36,
                minHeight: 36,
                boxSizing: 'border-box',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {LANGUAGES.map((l) => {
                const isActive = lang === l.code;
                return (
                  <button
                    key={l.code}
                    type="button"
                    className={`lang-btn ${isActive ? 'lang-btn--active' : ''}`.trim()}
                    aria-pressed={isActive}
                    onClick={() => setLang(l.code)}
                    title={l.native}
                    style={{
                      height: 28,
                      minHeight: 28,
                      paddingBlock: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>

            {bellProps && (
              <button
                type="button"
                className="icon-button m-bell"
                onClick={bellProps.onClick}
                aria-label={
                  bellProps.count > 0
                    ? `${bellProps.label} (${bellProps.count})`
                    : bellProps.label
                }
                style={{ width: 36, height: 36, minHeight: 36, position: 'relative' }}
              >
                <NavIcon id="bell" size={18} />
                {bellProps.count > 0 && (
                  <span className="m-badge tabular" aria-hidden="true">
                    {bellProps.count > 9 ? '9+' : bellProps.count}
                  </span>
                )}
              </button>
            )}

            <span className="topbar-divider" aria-hidden="true" style={{ height: 22 }} />

            <details
              ref={profilePopoverRef}
              className="topbar-popover"
              style={{ position: 'relative', zIndex: 230 }}
            >
              <summary
                className="profile-button"
                aria-label={t('auth.profileSettings')}
                title={isGuest ? displayName : `${displayName} · ${roleLabel}`}
                style={{
                  height: 36,
                  minHeight: 36,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  paddingBlock: 0,
                  paddingInline: '4px 10px',
                }}
              >
                <span
                  aria-hidden="true"
                  className="profile-avatar"
                  style={{ width: 26, height: 26, fontSize: 11 }}
                >
                  {avatarInitials}
                </span>
                <span className="profile-copy" style={{ gap: 1 }}>
                  <strong style={{ lineHeight: 1.15 }}>{displayName}</strong>
                  {!isGuest && (
                    <span style={{ fontSize: 10, lineHeight: 1.1 }}>{roleLabel}</span>
                  )}
                </span>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ color: 'var(--muted)', flexShrink: 0, opacity: 0.85 }}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>

              <div className="topbar-popover-panel" style={{ zIndex: 230 }}>
                <div className="field" style={{ gap: 6 }}>
                  <label htmlFor="topbar-persona-select">{t('auth.persona')}</label>
                  <select
                    id="topbar-persona-select"
                    className="sr-only"
                    style={SR_ONLY_SELECT_STYLE}
                    aria-label={t('auth.persona')}
                    tabIndex={-1}
                    value={isGuest ? '' : currentUser?.email || ''}
                    onChange={(e) => handlePersonaChange(e.target.value)}
                  >
                    <option value="">{t('auth.guestShort')}</option>
                    {demoUsers.map((u) => {
                      const uName = resolvePersonaName(u, lang) || getRoleLabel(u.role);
                      return (
                        <option key={u.email} value={u.email}>
                          {uName} · {getRoleLabel(u.role)}
                        </option>
                      );
                    })}
                  </select>

                  <div
                    role="listbox"
                    aria-label={t('auth.persona')}
                    className="persona-role-list"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      maxHeight: 360,
                      overflowY: 'auto',
                      marginInline: -4,
                      paddingInline: 4,
                    }}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isGuest}
                      data-testid="persona-option-guest"
                      className={`ui-select-option ${isGuest ? 'is-selected' : ''}`.trim()}
                      style={{ paddingInline: 8, gap: 6 }}
                      onClick={() => handlePersonaChange('')}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <span
                          style={{
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t('auth.guestShort')}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 500,
                            whiteSpace: 'nowrap',
                            color: isGuest ? 'currentColor' : 'var(--muted)',
                            background: isGuest
                              ? 'rgba(37, 99, 235, 0.1)'
                              : 'var(--surface-subtle, #F3F4F7)',
                            padding: '1px 6px',
                            borderRadius: 5,
                            flexShrink: 0,
                          }}
                        >
                          {t('auth.role.guest')}
                        </span>
                      </span>
                      {isGuest && (
                        <svg
                          className="ui-select-check"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={{ flexShrink: 0 }}
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>

                    {demoUsers.map((u) => {
                      const isSelected = !isGuest && currentUser?.email === u.email;
                      const uName = resolvePersonaName(u, lang) || getRoleLabel(u.role);
                      const rLabel = getRoleLabel(u.role);
                      return (
                        <button
                          key={u.email}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-testid={`persona-option-${u.role}`}
                          className={`ui-select-option ${isSelected ? 'is-selected' : ''}`.trim()}
                          style={{ paddingInline: 8, gap: 6 }}
                          onClick={() => handlePersonaChange(u.email)}
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <span
                              style={{
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {uName}
                            </span>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 500,
                                whiteSpace: 'nowrap',
                                color: isSelected ? 'currentColor' : 'var(--muted)',
                                background: isSelected
                                  ? 'rgba(37, 99, 235, 0.1)'
                                  : 'var(--surface-subtle, #F3F4F7)',
                                padding: '1px 6px',
                                borderRadius: 5,
                                flexShrink: 0,
                              }}
                            >
                              {rLabel}
                            </span>
                          </span>
                          {isSelected && (
                            <svg
                              className="ui-select-check"
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                              style={{ flexShrink: 0 }}
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {workspace === 'express' && (
                  <details className="topbar-advanced">
                    <summary>
                      <span>{t('auth.advanced')}</span>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </summary>
                    <div className="topbar-advanced-body">
                      <div className="sidebar-toggles">
                        <button
                          type="button"
                          className={`shell-pill-btn ${liteMode ? 'shell-pill-btn--active' : ''}`.trim()}
                          aria-pressed={liteMode}
                          data-testid="topbar-lite-toggle"
                          onClick={onToggleLite}
                        >
                          <span>{t('express.liteMode')}</span>
                        </button>
                        <button
                          type="button"
                          className="shell-pill-btn"
                          data-testid="topbar-ussd-btn"
                          onClick={() => {
                            setExpressUssdSignal((n) => n + 1);
                            closeProfilePopover();
                          }}
                        >
                          <span>{t('express.ussdBtn')}</span>
                        </button>
                      </div>

                      <div className="field">
                        <span>{t('frame.label')}</span>
                        <div className="workspace-tabs" style={{ width: '100%' }}>
                          <button
                            type="button"
                            style={{ flex: 1 }}
                            className={!mobileFrame ? 'is-active' : undefined}
                            aria-pressed={!mobileFrame}
                            onClick={() => setMobileFrame(false)}
                          >
                            {t('frame.webClean')}
                          </button>
                          <button
                            type="button"
                            style={{ flex: 1 }}
                            className={mobileFrame ? 'is-active' : undefined}
                            aria-pressed={mobileFrame}
                            onClick={() => setMobileFrame(true)}
                          >
                            {t('frame.phoneClean')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </details>
                )}
                <div style={{ paddingTop: 8, borderTop: '1px solid var(--line-subtle)' }}>
                  <button
                    type="button"
                    className="btn btn--primary"
                    style={{ width: '100%', minHeight: 38, fontSize: 13 }}
                    data-testid="topbar-register-business-btn"
                    onClick={() => {
                      closeProfilePopover();
                      setRegisterOpen(true);
                    }}
                  >
                    + {ts('registerBusinessBtn')}
                  </button>
                </div>
              </div>
            </details>
          </div>
        </header>

        <main id="workspace-content" tabIndex={-1} className={stageClass}>
          {loadingBootstrap && !bootstrapData && (
            <div className="loading-panel">{t('common.loading')}</div>
          )}
          {screenNode}
          <div className="ws-host" hidden={Boolean(screenNode)}>
            {workspaceHost}
          </div>
        </main>
      </div>
      <RegisterBusinessModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        lang={lang}
        dir={dir}
        ts={ts}
        nahias={bootstrapData?.nahias || []}
        onRegistered={handleRegisteredBusiness}
      />
    </div>
  );
}
