import { useEffect, useRef } from 'react';
import { DataCard, DataCardList, DropdownSelect, EmptyState, Segmented } from './SharedUI.jsx';
import { LANGUAGES } from '../i18n.js';

export function NavIcon({ id, size = 22 }) {
  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };

  switch (id) {
    case 'express':
      return (
        <svg {...svgProps}>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      );
    case 'pos:register':
      return (
        <svg {...svgProps}>
          <path d="M3 7V5a2 2 0 0 1 2-2h2" />
          <path d="M17 3h2a2 2 0 0 1 2 2v2" />
          <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
          <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
          <path d="M8 7v10M12 7v10M16 7v10" />
        </svg>
      );
    case 'pos:express_pick':
      return (
        <svg {...svgProps}>
          <path d="m16.5 9.4-9-5.19" />
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <polyline points="3.29 7 12 12 20.71 7" />
          <line x1="12" y1="22" x2="12" y2="12" />
        </svg>
      );
    case 'pos:pharmacy':
      return (
        <svg {...svgProps}>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M12 9v6M9 12h6" />
        </svg>
      );
    case 'pos:nasiya':
      return (
        <svg {...svgProps}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          <path d="M9 7h6M9 11h4" />
        </svg>
      );
    case 'pos:transfers':
      return (
        <svg {...svgProps}>
          <path d="M8 3 4 7l4 4" />
          <path d="M4 7h16" />
          <path d="m16 21 4-4-4-4" />
          <path d="M20 17H4" />
        </svg>
      );
    case 'pos':
      return (
        <svg {...svgProps}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M16 15h0" />
        </svg>
      );
    case 'courier':
      return (
        <svg {...svgProps}>
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case 'cloud':
      return (
        <svg {...svgProps}>
          <path d="M3 3v18h18" />
          <path d="m19 9-5 5-4-4-3 3" />
        </svg>
      );
    case 'more':
      return (
        <svg {...svgProps}>
          <circle cx="5" cy="12" r="1.2" />
          <circle cx="12" cy="12" r="1.2" />
          <circle cx="19" cy="12" r="1.2" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...svgProps}>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      );
    case 'back':
      return (
        <svg {...svgProps}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case 'user':
      return (
        <svg {...svgProps}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'check':
      return (
        <svg {...svgProps}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    default:
      return (
        <svg {...svgProps}>
          <path d="M3 3v18h18" />
          <path d="m19 9-5 5-4-4-3 3" />
        </svg>
      );
  }
}

export function BrandMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="10" style={{ fill: 'var(--brand, #18181B)' }} />
      <path
        d="M12 15.5h16l-1.5 13a2 2 0 0 1-2 1.75h-9a2 2 0 0 1-2-1.75L12 15.5Z"
        stroke="#FFFFFF"
        strokeWidth="2.15"
        strokeLinejoin="round"
      />
      <path d="M16 15.5v-2.25a4 4 0 0 1 8 0v2.25" stroke="#FFFFFF" strokeWidth="2.15" strokeLinecap="round" />
      <path d="M21.4 18.9 18 23.4h2.8l-.85 3.8 3.45-4.4h-2.75l.75-3.9Z" fill="#FF335F" />
    </svg>
  );
}

export function MobileTopBar({
  title,
  onBack,
  backLabel,
  onHome,
  bell,
  avatar,
}) {
  return (
    <header className="m-topbar no-print">
      {onBack ? (
        <button type="button" className="m-icon-btn m-back" onClick={onBack} aria-label={backLabel}>
          <NavIcon id="back" size={24} />
        </button>
      ) : (
        <button type="button" className="m-icon-btn m-brand" onClick={onHome} aria-label={title}>
          <BrandMark size={30} />
        </button>
      )}
      <h1 className="m-title">{title}</h1>
      <div className="m-actions">
        {bell && (
          <button
            type="button"
            className="m-icon-btn m-bell"
            onClick={bell.onClick}
            aria-label={bell.count > 0 ? `${bell.label} (${bell.count})` : bell.label}
          >
            <NavIcon id="bell" size={22} />
            {bell.count > 0 && (
              <span className="m-badge tabular" aria-hidden="true">
                {bell.count > 9 ? '9+' : bell.count}
              </span>
            )}
          </button>
        )}
        {avatar && (
          <button
            type="button"
            className="m-icon-btn m-avatar-btn"
            onClick={avatar.onClick}
            aria-label={avatar.label}
          >
            <span className="profile-avatar" aria-hidden="true">
              {avatar.initials}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}

export function BottomNav({ items, label }) {
  if (!items || items.length < 2) return null;
  return (
    <nav className="m-bottomnav no-print" aria-label={label} style={{ '--nav-count': items.length }}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`m-nav-item${item.active ? ' is-active' : ''}`}
          aria-current={item.active ? 'page' : undefined}
          onClick={item.onClick}
        >
          <span className="m-nav-icon">
            <NavIcon id={item.icon || item.id} size={22} />
            {item.badge > 0 && <span className="m-badge tabular">{item.badge > 9 ? '9+' : item.badge}</span>}
          </span>
          <span className="m-nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function SectionStrip({ items, label }) {
  const ref = useRef(null);
  const activeId = items.find((i) => i.active)?.id;

  useEffect(() => {
    const el = ref.current?.querySelector('.is-active');
    if (el && el.scrollIntoView) {
      try {
        el.scrollIntoView({ block: 'nearest', inline: 'center' });
      } catch {
        // ignore
      }
    }
  }, [activeId]);

  if (!items || items.length < 2) return null;
  return (
    <nav className="m-strip no-print" aria-label={label} ref={ref}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.active ? 'is-active' : undefined}
          aria-current={item.active ? 'page' : undefined}
          onClick={item.onClick}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function Check() {
  return (
    <span className="m-row-check">
      <NavIcon id="check" size={18} />
    </span>
  );
}

export function ProfilePage({
  brandName,
  ts,
  t,
  lang,
  setLang,
  isGuest,
  displayName,
  roleLabel,
  avatarInitials,
  demoUsers,
  currentUser,
  resolveName,
  getRoleLabel,
  onPersona,
  onSignOut,
  storeOptions,
  activeStoreId,
  setActiveStoreId,
  showExpressTools,
  liteMode,
  onToggleLite,
  onUssd,
}) {
  const langOptions = LANGUAGES.map((l) => ({ value: l.code, label: l.label }));

  const personaList = (
    <div className="m-group" role="listbox" aria-label={t('auth.persona')}>
      {demoUsers.map((u) => {
        const selected = !isGuest && currentUser?.email === u.email;
        return (
          <button
            key={u.email}
            type="button"
            role="option"
            aria-selected={selected}
            data-testid={`persona-option-${u.role}`}
            className={`m-row${selected ? ' is-selected' : ''}`}
            onClick={() => onPersona(u.email)}
          >
            <span className="m-row-main">
              <span className="m-row-title">{resolveName(u) || getRoleLabel(u.role)}</span>
              <span className="m-row-sub">{getRoleLabel(u.role)}</span>
            </span>
            {selected && <Check />}
          </button>
        );
      })}
    </div>
  );

  if (isGuest) {
    return (
      <section className="m-page m-login" aria-label={ts('signInTitle')}>
        <Segmented
          options={langOptions}
          value={lang}
          onChange={setLang}
          ariaLabel={t('auth.language')}
          className="m-lang"
        />
        <div className="m-login-head">
          <span className="m-login-mark">
            <BrandMark size={56} />
          </span>
          <h2>{brandName}</h2>
          <p>{ts('signInHint')}</p>
        </div>
        {personaList}
      </section>
    );
  }

  return (
    <section className="m-page" aria-label={ts('profile')}>
      <div className="m-account">
        <span className="profile-avatar large" aria-hidden="true">
          {avatarInitials}
        </span>
        <span className="m-account-copy">
          <strong>{displayName}</strong>
          <span>{roleLabel}</span>
        </span>
      </div>

      <div className="m-section">
        <h3>{ts('language')}</h3>
        <Segmented options={langOptions} value={lang} onChange={setLang} ariaLabel={t('auth.language')} className="m-lang" />
      </div>

      {storeOptions.length > 1 && (
        <div className="m-section">
          <h3>{ts('store')}</h3>
          <DropdownSelect
            ariaLabel={t('auth.store')}
            value={String(activeStoreId)}
            onChange={(e) => setActiveStoreId(Number(e.target.value))}
            options={storeOptions}
            className="m-store-select"
          />
        </div>
      )}

      {showExpressTools && (
        <div className="m-group">
          <button
            type="button"
            role="switch"
            aria-checked={liteMode}
            className="m-row"
            data-testid="topbar-lite-toggle"
            onClick={onToggleLite}
          >
            <span className="m-row-main">
              <span className="m-row-title">{t('express.liteMode')}</span>
            </span>
            <span className={`m-switch${liteMode ? ' is-on' : ''}`} aria-hidden="true" />
          </button>
          <button type="button" className="m-row" data-testid="topbar-ussd-btn" onClick={onUssd}>
            <span className="m-row-main">
              <span className="m-row-title">{t('express.ussdBtn')}</span>
            </span>
          </button>
        </div>
      )}

      <div className="m-section">
        <h3>{ts('switchUser')}</h3>
        {personaList}
      </div>

      <button type="button" className="btn btn--secondary m-signout" onClick={onSignOut}>
        {ts('signOut')}
      </button>
    </section>
  );
}

export function NotificationsPage({ ts, items, onOpen }) {
  return (
    <section className="m-page" aria-label={ts('notifications')}>
      <DataCardList
        empty={{ title: ts('notificationsNone') }}
        label={ts('notifications')}
      >
        {items.map((n) => (
          <DataCard
            key={n.id}
            title={`${ts('orderNo')} ${n.title}`}
            subtitle={n.subtitle}
            status={{ label: n.statusLabel, tone: n.tone }}
            amount={n.amount}
            onClick={() => onOpen(n)}
          />
        ))}
      </DataCardList>
    </section>
  );
}

export function Notice({ text, actionLabel, onAction }) {
  return (
    <div className="m-notice">
      <EmptyState
        title={text}
        action={
          actionLabel ? (
            <button type="button" className="btn btn--secondary" onClick={onAction}>
              {actionLabel}
            </button>
          ) : null
        }
      />
    </div>
  );
}
