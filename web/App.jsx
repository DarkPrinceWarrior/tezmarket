import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, pickLocalized, setAuthToken } from './api.js';
import { DropdownSelect, dismissDetailsPopup } from './components/SharedUI.jsx';
import { LANGUAGES, createT } from './i18n.js';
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

function SidebarNavIcon({ id }) {
  const svgProps = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };

  if (id === 'express') {
    return (
      <svg {...svgProps}>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    );
  }
  if (id === 'pos:register') {
    return (
      <svg {...svgProps}>
        <path d="M3 7V5a2 2 0 0 1 2-2h2" />
        <path d="M17 3h2a2 2 0 0 1 2 2v2" />
        <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
        <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
        <path d="M8 7v10M12 7v10M16 7v10" />
      </svg>
    );
  }
  if (id === 'pos:express_pick') {
    return (
      <svg {...svgProps}>
        <path d="m16.5 9.4-9-5.19" />
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <polyline points="3.29 7 12 12 20.71 7" />
        <line x1="12" y1="22" x2="12" y2="12" />
      </svg>
    );
  }
  if (id === 'pos:pharmacy') {
    return (
      <svg {...svgProps}>
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <path d="M12 9v6M9 12h6" />
      </svg>
    );
  }
  if (id === 'pos:nasiya') {
    return (
      <svg {...svgProps}>
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        <path d="M9 7h6M9 11h4" />
      </svg>
    );
  }
  if (id === 'pos:transfers') {
    return (
      <svg {...svgProps}>
        <path d="M8 3 4 7l4 4" />
        <path d="M4 7h16" />
        <path d="m16 21 4-4-4-4" />
        <path d="M20 17H4" />
      </svg>
    );
  }
  if (id === 'courier') {
    return (
      <svg {...svgProps}>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    );
  }
  return (
    <svg {...svgProps}>
      <path d="M3 3v18h18" />
      <path d="m19 9-5 5-4-4-3 3" />
    </svg>
  );
}

export default function App() {
  const [lang, setLangState] = useState(() => {
    const saved = readPref(PREF_LANG_KEY, 'ru');
    return LANGUAGES.some((l) => l.code === saved) ? saved : 'ru';
  });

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

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState(1);
  const [bootstrapData, setBootstrapData] = useState(null);
  const [demoUsers, setDemoUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [subCrumb, setSubCrumb] = useState(null);
  const [liteMode, setLiteMode] = useState(false);
  const [expressUssdSignal, setExpressUssdSignal] = useState(0);

  const closeButtonRef = useRef(null);
  const menuButtonRef = useRef(null);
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

  useEffect(() => {
    if (!drawerOpen) return undefined;
    closeButtonRef.current?.focus({ preventScroll: true });
    if (typeof document === 'undefined' || !document.addEventListener) return undefined;
    const onDocKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setDrawerOpen(false);
        menuButtonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onDocKeyDown);
    return () => document.removeEventListener('keydown', onDocKeyDown);
  }, [drawerOpen]);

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

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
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
        setDrawerOpen(false);
        return;
      }
      if (VALID_WORKSPACES.includes(nextWs)) {
        setWorkspaceState(nextWs);
        writePref(PREF_WS_KEY, nextWs);
        setSubCrumb(null);
        setDrawerOpen(false);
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
          if (meUser?.role === 'pharmacist') {
            setPosTab('pharmacy');
          } else if (meUser?.role === 'cashier') {
            setPosTab('register');
          }
        }
      } catch {
        // unauthenticated guest mode is allowed
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setPosTab]);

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
      } else if (role === 'cashier') {
        setPosTab('register');
        onSwitchWorkspace('pos');
      } else if (role === 'courier') {
        onSwitchWorkspace('courier');
      } else if (role === 'operator' || role === 'owner' || role === 'agent') {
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
    setDrawerOpen(false);
    if (!email) {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setAuthToken('');
      setCurrentUser(null);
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
      if (userObj?.store_id) {
        setActiveStoreId(userObj.store_id);
      }
      routeWorkspaceForRole(userObj?.role);
    } catch {
      const fallbackUser = demoUsers.find((u) => u.email === email) || null;
      setCurrentUser(fallbackUser);
      if (fallbackUser?.store_id) {
        setActiveStoreId(fallbackUser.store_id);
      }
      routeWorkspaceForRole(fallbackUser?.role);
    } finally {
      closeProfilePopover();
    }
  };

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
          { id: 'pos:pharmacy', label: t('pos.tab.pharmacy'), workspace: 'pos', posTab: 'pharmacy' },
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
    [t]
  );

  const currentSectionTitle = useMemo(() => {
    if (workspace === 'express') return t('nav.expressLabel');
    if (workspace === 'pos') {
      const posMap = {
        register: t('pos.tab.register'),
        express_pick: t('pos.tab.expressPick'),
        pharmacy: t('pos.tab.pharmacy'),
        nasiya: t('pos.tab.nasiya'),
        transfers: t('pos.tab.transfers'),
      };
      return posMap[posTab] || t('pos.tab.register');
    }
    if (workspace === 'courier') return t('nav.courier');
    return t('nav.cloud');
  }, [workspace, posTab, t]);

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
        .toUpperCase() || 'Т';

  function handleSidebarKeyDown(event) {
    if (event.key === 'Escape' && drawerOpen) {
      event.preventDefault();
      closeDrawer();
      menuButtonRef.current?.focus({ preventScroll: true });
      return;
    }
    if (drawerOpen && event.key === 'Tab') {
      const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')].filter(
        (btn) => btn.offsetParent !== null
      );
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (first && last) {
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
  }

  function handleDragMove(event) {
    if (!dragRef.current || dragRef.current.changed) return;
    const rtlFactor = dir === 'rtl' ? -1 : 1;
    const delta = (event.clientX - dragRef.current.x) * rtlFactor;
    if ((sidebarCollapsed && delta > 32) || (!sidebarCollapsed && delta < -32)) {
      dragRef.current.changed = true;
      toggleSidebarCollapsed();
    }
  }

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
    expressProfileSignal: 0,
    expressUssdSignal,
  };

  const isMobileExpress = workspace === 'express';
  const brandActionLabel = drawerOpen
    ? t('nav.closeMenu')
    : sidebarCollapsed
    ? t('nav.expandSidebar')
    : t('nav.collapseSidebar');

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`.trim()}
      dir={dir}
      data-palette={PALETTE}
    >
      <a
        className="skip-link no-print"
        href="#workspace-content"
        tabIndex={drawerOpen ? -1 : 0}
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('workspace-content')?.focus();
        }}
      >
        {t('nav.skipToContent')}
      </a>

      {drawerOpen && (
        <button
          type="button"
          className="sidebar-scrim no-print"
          aria-label={t('nav.closeMenu')}
          tabIndex={-1}
          onClick={closeDrawer}
        />
      )}

      <aside
        id="main-navigation"
        className={`sidebar no-print ${drawerOpen ? 'sidebar-open is-open' : ''}`.trim()}
        onKeyDown={handleSidebarKeyDown}
        role={drawerOpen ? 'dialog' : undefined}
        aria-modal={drawerOpen || undefined}
        aria-label={drawerOpen ? t('nav.mainNavigation') : undefined}
      >
        <div className="sidebar-top">
          <button
            type="button"
            className="brand-toggle"
            onClick={drawerOpen ? closeDrawer : toggleSidebarCollapsed}
            aria-label={brandActionLabel}
            title={brandActionLabel}
            aria-expanded={drawerOpen || !sidebarCollapsed}
            aria-controls="sidebar-links"
          >
            <div className="brand">
              <div className="brand-mark">
                <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
                  <rect
                    width="40"
                    height="40"
                    rx="10"
                    fill="#18181B"
                    style={{ fill: 'var(--brand, #18181B)' }}
                  />
                  <path
                    d="M12 15.5h16l-1.5 13a2 2 0 0 1-2 1.75h-9a2 2 0 0 1-2-1.75L12 15.5Z"
                    stroke="#FFFFFF"
                    strokeWidth="2.15"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M16 15.5v-2.25a4 4 0 0 1 8 0v2.25"
                    stroke="#FFFFFF"
                    strokeWidth="2.15"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21.4 18.9 18 23.4h2.8l-.85 3.8 3.45-4.4h-2.75l.75-3.9Z"
                    fill="#FF335F"
                  />
                </svg>
              </div>
              <div className="brand-copy">
                <strong>{t('app.brand')}</strong>
                <span>{t('app.subtitle')}</span>
              </div>
            </div>
          </button>

          <button
            ref={closeButtonRef}
            type="button"
            className="icon-button mobile-close"
            aria-label={t('nav.closeMenu')}
            onClick={closeDrawer}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav id="sidebar-links" aria-label={t('nav.mainNavigation')}>
          {navGroups.map((group) => {
            const isExpanded = !closedGroups[group.key];
            const showItems = isExpanded || (sidebarCollapsed && !drawerOpen);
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
                    const isSelected = item.posTab
                      ? workspace === 'pos' && posTab === item.posTab
                      : workspace === item.workspace;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        aria-label={item.label}
                        aria-current={isSelected ? 'page' : undefined}
                        className={`nav-item ${isSelected ? 'selected' : ''}`.trim()}
                        onClick={() => {
                          if (item.posTab) {
                            setPosTab(item.posTab);
                          }
                          onSwitchWorkspace(item.workspace);
                        }}
                      >
                        <SidebarNavIcon id={item.id} />
                        <span className="nav-text">{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <span className="sidebar-footnote">{t('nav.footnote')}</span>
        </div>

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
            <button
              ref={menuButtonRef}
              type="button"
              className="icon-button menu-button"
              aria-label={t('nav.openMenu')}
              aria-controls="main-navigation"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((v) => !v)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <nav className="breadcrumb-track breadcrumbs" aria-label={t('nav.breadcrumb')}>
              {workspace === 'express' &&
                (subCrumb && subCrumb.label ? (
                  <>
                    <button
                      type="button"
                      className="workspace-crumb crumb-link"
                      onClick={() => {
                        if (typeof subCrumb.onReset === 'function') subCrumb.onReset();
                        setSubCrumb(null);
                      }}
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
                    onClick={() => {
                      if (typeof subCrumb?.onReset === 'function') subCrumb.onReset();
                      setSubCrumb(null);
                    }}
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
            </nav>
          </div>

          <div className="topbar-right shell-controls">
            {storeOptions.length > 0 && (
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
            )}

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
              </div>
            </details>
          </div>
        </header>

        <main
          id="workspace-content"
          tabIndex={-1}
          className={`content main-stage ${isMobileExpress ? 'main-stage--mobile-express' : ''}`.trim()}
        >
          {loadingBootstrap && !bootstrapData && (
            <div className="loading-panel">{t('common.loading')}</div>
          )}

          {workspace === 'express' && <ExpressWorkspace {...sharedProps} />}
          {workspace === 'pos' && <PosWorkspace {...sharedProps} />}
          {workspace === 'courier' && <CourierWorkspace {...sharedProps} />}
          {workspace === 'cloud' && <CloudWorkspace {...sharedProps} />}
        </main>
      </div>
    </div>
  );
}
