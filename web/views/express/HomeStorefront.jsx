import React, { useEffect, useId, useRef, useState } from 'react';
import { formatAfn, normalizeDigits, pickLocalized } from '../../api.js';
import { Badge, DropdownSelect, EmptyState, StepperPill } from '../../components/SharedUI.jsx';
import {
  BENTO_CATEGORIES,
  ec,
  formatOrderStatus,
  formatUnitLabel,
  getNahiaName,
  toLangDigits,
} from './expressLocale.js';

export function HomeStorefront({
  lang,
  setLang,
  dir,
  liteMode,
  onToggleLite,
  payloadBytes,
  address,
  onOpenAddress,
  stores,
  activeStoreId,
  onSelectStore,
  etaMinutes,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  activeFilter,
  onSelectFilter,
  favorites,
  onToggleFavorite,
  products,
  cartItems = [],
  cartMap,
  cartCount,
  cartSubtotal,
  freeThreshold = 350,
  onAddToCart,
  onIncCart,
  onDecCart,
  onOpenProduct,
  onOpenCart,
  onOpenProfile,
  onOpenUssd,
  onRepeatLastOrder,
  hasOrders = false,
  ordersCount = 0,
  activeOrdersCount = 0,
  activeOrder,
  liveOrder = null,
  mobileFrame,
}) {
  const [isDesktopWide, setIsDesktopWide] = useState(false);
  const filterMenuRef = useRef(null);
  const filterPanelId = useId();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(min-width: 1080px)');
    const sync = () => setIsDesktopWide(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  useEffect(() => {
    const root = filterMenuRef.current;
    if (!root || !root.ownerDocument) return undefined;
    const owner = root.ownerDocument;
    const onOutside = (event) => {
      if (root.open && !root.contains(event.target)) {
        root.open = false;
      }
    };
    const onEscape = (event) => {
      if (!root.open || event.key !== 'Escape' || event.defaultPrevented) return;
      if (root.querySelector('[aria-expanded="true"]')) return;
      const restore = root.contains(event.target);
      root.open = false;
      if (restore) {
        event.preventDefault();
        root.querySelector('summary')?.focus({ preventScroll: true });
      }
    };
    owner.addEventListener('pointerdown', onOutside, true);
    owner.addEventListener('mousedown', onOutside, true);
    owner.addEventListener('focusin', onOutside);
    owner.addEventListener('keydown', onEscape);
    return () => {
      owner.removeEventListener('pointerdown', onOutside, true);
      owner.removeEventListener('mousedown', onOutside, true);
      owner.removeEventListener('focusin', onOutside);
      owner.removeEventListener('keydown', onEscape);
    };
  }, []);

  const showCartRail = !mobileFrame && isDesktopWide;
  const nahiaLabel = getNahiaName(address.nahia, lang);
  const etaShort = ec(lang, 'deliveryEtaShort', { eta: toLangDigits(etaMinutes, lang) });

  const remainingForFree = Math.max(0, freeThreshold - cartSubtotal);
  const freePct = Math.min(100, Math.round((cartSubtotal / Math.max(1, freeThreshold)) * 100));

  const rawKb = payloadBytes ? (payloadBytes / 1024).toFixed(1) : '12.4';
  const savingPct = payloadBytes
    ? Math.max(78, Math.min(94, Math.round((1 - payloadBytes / 98304) * 100)))
    : 87;

  const filterChips = [
    { id: 'all', label: ec(lang, 'allChip') },
    { id: 'hot', label: ec(lang, 'hotChip') },
    { id: 'halal', label: ec(lang, 'halalChip') },
    { id: 'afda', label: ec(lang, 'afdaChip') },
    { id: 'under150', label: ec(lang, 'under150Chip') },
    { id: 'fav', label: `${ec(lang, 'favChip')} (${toLangDigits(favorites.length, lang)})` },
  ];

  const hasFilterIndicator = activeFilter !== 'all' || liteMode;
  const hasAnyResettableFilter =
    activeFilter !== 'all' || selectedCategory !== 'all' || Boolean(searchQuery.trim());
  const activeFilterObj = filterChips.find((c) => c.id === activeFilter);
  const activeCategoryObj = BENTO_CATEGORIES.find((c) => c.id === selectedCategory);
  const showSectionHeader = hasAnyResettableFilter || liteMode;
  const ordersBadgeCount = activeOrdersCount > 0 ? activeOrdersCount : ordersCount;
  const ordersBtnTitle = liveOrder
    ? `${ec(lang, 'profileBtn')} · ${liveOrder.order_number || `#${liveOrder.id}`} (${formatOrderStatus(liveOrder.status, lang)})`
    : ec(lang, 'profileBtn');

  const handleResetAllFilters = () => {
    onSelectCategory('all');
    onSelectFilter('all');
    onSearchChange('');
  };

  const handleSelectQuickFilter = (chipId) => {
    onSelectFilter(chipId);
    if (filterMenuRef.current) {
      filterMenuRef.current.open = false;
    }
  };

  const renderMainCatalog = () => (
    <div className={`ax-scroll-content ${showCartRail ? 'is-web-main' : ''}`}>
      {liteMode && (
        <section className="ax-lite-panel" data-testid="express-2g-lite-panel">
          <div className="ax-lite-banner">
            <div className="ax-lite-badge-row">
              <Badge tone="sky">
                <span dir="ltr">2G EDGE · 32 kbps</span>
              </Badge>
              <Badge tone="neutral">
                <span dir="ltr">
                  {toLangDigits(rawKb, lang)} KB · −{toLangDigits(savingPct, lang)}%
                </span>
              </Badge>
            </div>
            <div className="ax-lite-title">{ec(lang, 'liteBannerTitle')}</div>
            <div className="ax-lite-sub">
              {ec(lang, 'liteBannerSub', {
                kb: toLangDigits(rawKb, lang),
                pct: toLangDigits(savingPct, lang),
              })}
            </div>
          </div>

          <div className="ax-lite-actions-grid">
            <div className="ax-lite-card">
              <div>
                <div className="ax-lite-card-title">{ec(lang, 'liteRepeatTitle')}</div>
                <div className="ax-lite-card-sub">{ec(lang, 'liteRepeatSub')}</div>
              </div>
              <button type="button" className="ax-btn-primary-sm" onClick={onRepeatLastOrder}>
                {ec(lang, 'liteRepeatBtn')}
              </button>
            </div>

            <div className="ax-lite-card is-carbon">
              <div>
                <div className="ax-lite-card-title">{ec(lang, 'ussdCardTitle')}</div>
                <div className="ax-lite-card-sub">{ec(lang, 'ussdCardSub')}</div>
              </div>
              <button type="button" className="ax-btn-white-sm" onClick={onOpenUssd}>
                <span dir="ltr">{ec(lang, 'ussdOpenBtn')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Sleek 36px Horizontal Category Pill Bar */}
      <nav className="ax-cat-bar" aria-label={ec(lang, 'catalogTitle')}>
        <button
          type="button"
          className={`ax-cat-pill ${selectedCategory === 'all' ? 'is-active' : ''}`}
          onClick={() => onSelectCategory('all')}
          aria-pressed={selectedCategory === 'all'}
          data-testid="express-cat-all"
        >
          {ec(lang, 'allChip')}
        </button>
        {BENTO_CATEGORIES.map((cat) => {
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`ax-cat-pill ${isActive ? 'is-active' : ''}`}
              onClick={() => onSelectCategory(isActive ? 'all' : cat.id)}
              aria-pressed={isActive}
              data-testid={`express-cat-${cat.id}`}
            >
              {cat.label[lang] || cat.label.ru}
            </button>
          );
        })}
      </nav>

      {/* Product Grid */}
      <section className="ax-section">
        {showSectionHeader && (
          <div className="ax-section-head">
            <div className="ax-section-head-left">
              <h2 className="ax-h2">
                {activeCategoryObj
                  ? activeCategoryObj.label[lang] || activeCategoryObj.label.ru
                  : searchQuery.trim()
                    ? ec(lang, 'searchResultsTitle')
                    : activeFilterObj?.label || ec(lang, 'popularTitle')}
              </h2>
              <span className="ax-count-muted">{toLangDigits(products.length, lang)}</span>

              {selectedCategory !== 'all' && activeCategoryObj && (
                <button
                  type="button"
                  className="ax-active-filter-pill"
                  onClick={() => onSelectCategory('all')}
                  data-testid="express-clear-category-pill"
                >
                  <span>{activeCategoryObj.label[lang] || activeCategoryObj.label.ru}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}

              {activeFilter !== 'all' && activeFilterObj && (
                <button
                  type="button"
                  className="ax-active-filter-pill"
                  onClick={() => onSelectFilter('all')}
                  data-testid="express-clear-filter-pill"
                >
                  <span>{activeFilterObj.label}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}

              {searchQuery.trim() && (
                <button
                  type="button"
                  className="ax-active-filter-pill"
                  onClick={() => onSearchChange('')}
                  data-testid="express-clear-search-pill"
                >
                  <span>«{searchQuery.trim()}»</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}

              {liteMode && (
                <button
                  type="button"
                  className="ax-active-filter-pill"
                  onClick={onToggleLite}
                  data-testid="express-clear-lite-pill"
                >
                  <span dir="ltr">{ec(lang, 'liteShort')}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>

            {hasAnyResettableFilter && (
              <button
                type="button"
                className="ax-clear-all-btn"
                onClick={handleResetAllFilters}
                data-testid="express-clear-all-filters"
              >
                {ec(lang, 'clearAllFilters')}
              </button>
            )}
          </div>
        )}

        {products.length === 0 ? (
          <EmptyState
            title={ec(lang, 'noResults')}
            subtitle={normalizeDigits(searchQuery) ? `"${searchQuery}"` : undefined}
            action={
              <button
                type="button"
                className="ax-btn-primary-sm"
                onClick={() => {
                  onSelectCategory('all');
                  onSelectFilter('all');
                  onSearchChange('');
                }}
              >
                {ec(lang, 'resetFilters')}
              </button>
            }
          />
        ) : liteMode ? (
          <div className="ax-lite-products-grid">
            {products.map((item) => {
              const qty = cartMap[item.id] || 0;
              const title = pickLocalized(item, 'name', lang) || item.name_ru || item.name_en;
              const isPharmacy = Boolean(item.afda_reg_no || item.category === 'pharmacy');
              const conciseMeta = [item.dosage, formatUnitLabel(item.unit, lang)]
                .filter(Boolean)
                .join(' · ');

              return (
                <article
                  key={item.id}
                  className="ax-lite-prod-card"
                  data-testid={`express-product-${item.id}`}
                >
                  <div className="ax-lite-prod-main" onClick={() => onOpenProduct(item)}>
                    {isPharmacy && (
                      <div className="ax-lite-prod-badges">
                        <Badge tone="sky">AFDA</Badge>
                      </div>
                    )}
                    <h3 className="ax-prod-title" title={title}>
                      {title}
                    </h3>
                    <div className="ax-prod-meta">{conciseMeta}</div>
                  </div>
                  <div className="ax-lite-prod-cta">
                    <StepperPill
                      count={qty}
                      priceAfn={item.price_afn}
                      onAdd={() => onAddToCart(item)}
                      onInc={() => onIncCart(item.id)}
                      onDec={() => onDecCart(item.id)}
                      lang={lang}
                      compact
                    />
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={`ax-product-grid ${mobileFrame ? 'is-mobile-cols' : ''}`}>
            {products.map((item) => {
              const qty = cartMap[item.id] || 0;
              const isFav = favorites.includes(item.id);
              const title = pickLocalized(item, 'name', lang) || item.name_ru || item.name_en;
              const isPharmacy = Boolean(item.afda_reg_no || item.category === 'pharmacy');
              const conciseMeta = [item.dosage, formatUnitLabel(item.unit, lang)]
                .filter(Boolean)
                .join(' · ');

              return (
                <article
                  key={item.id}
                  className="ax-prod-card"
                  data-testid={`express-product-${item.id}`}
                >
                  <div className="ax-prod-well" onClick={() => onOpenProduct(item)}>
                    <img
                      src={item.image_url || '/media/naan.jpg'}
                      alt={title}
                      className="ax-prod-img"
                      loading="lazy"
                    />
                    {isPharmacy && <span className="ax-prod-badge">AFDA</span>}
                    <button
                      type="button"
                      className={`ax-fav-btn ${isFav ? 'is-fav' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      aria-label={ec(lang, 'favBtn')}
                      aria-pressed={isFav}
                    >
                      {isFav ? '♥' : '♡'}
                    </button>

                    {qty > 0 && (
                      <div className="ax-prod-scrim">
                        <span>{toLangDigits(qty, lang)}</span>
                      </div>
                    )}
                  </div>

                  <div className="ax-prod-body" onClick={() => onOpenProduct(item)}>
                    <h3 className="ax-prod-title" title={title}>
                      {title}
                    </h3>
                    <div className="ax-prod-meta">{conciseMeta}</div>
                  </div>

                  <div className="ax-prod-action">
                    <StepperPill
                      count={qty}
                      priceAfn={item.price_afn}
                      onAdd={() => onAddToCart(item)}
                      onInc={() => onIncCart(item.id)}
                      onDec={() => onDecCart(item.id)}
                      lang={lang}
                      disabled={(item.stock_qty ?? 1) <= 0}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );

  return (
    <div
      className={`ax-storefront ${liteMode ? 'ax-lite-mode' : ''} ${mobileFrame ? 'is-mobile-frame' : ''}`}
      dir={dir}
    >
      {/* 2026 Single-Row Commerce Toolbar — Exact 40px Height Alignment */}
      <header className="ax-header ax-toolbar-bar">
        {/* Left: Delivery Destination Button + Tightly Grouped Cobalt Soft ETA Pill */}
        <div className="ax-header-loc">
          <button
            type="button"
            className="ax-addr-trigger"
            onClick={onOpenAddress}
            data-testid="express-address-trigger"
            title={`${ec(lang, 'deliverTo')}: ${nahiaLabel}${address.landmark ? ` · ${address.landmark}` : ''}`}
          >
            <span className="ax-pin-dot" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" dir="ltr">
                <path
                  d="M8 14s4.5-4.3 4.5-7.8a4.5 4.5 0 1 0-9 0C3.5 9.7 8 14 8 14Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <circle cx="8" cy="6.2" r="1.5" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </span>
            <span className="ax-addr-prefix">{ec(lang, 'deliveryPrefix')}</span>
            <span className="ax-addr-line">{nahiaLabel}</span>
            <svg
              className="ax-addr-chevron"
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4.5 6.5 8 10l3.5-3.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <span className="ax-eta-pill" data-testid="express-eta-badge">
            {etaShort}
          </span>
        </div>

        {/* Center: Sleek 40px Full-Width Search Box */}
        <div className="search-box ax-search-box">
          <span className="ax-search-ic" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" dir="ltr">
              <circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11L14.2 14.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            type="search"
            className="ax-search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={ec(lang, 'searchPlaceholder')}
            aria-label={ec(lang, 'searchPlaceholder')}
            data-testid="express-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              className="ax-clear-btn"
              onClick={() => onSearchChange('')}
              aria-label={ec(lang, 'clearSearch')}
            >
              ×
            </button>
          )}
        </div>

        {/* Right: Floating Filters Popover + Crisp My Orders Button */}
        <div className="ax-header-actions">
          <details
            ref={filterMenuRef}
            className={`ax-quick-filter-menu ${hasFilterIndicator ? 'has-active' : ''}`}
            data-testid="express-filters-menu"
          >
            <summary aria-controls={filterPanelId}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" dir="ltr" aria-hidden="true">
                <path
                  d="M2.2 3.5h11.6L9.6 8.4v4.1l-3.2 1.2V8.4L2.2 3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{ec(lang, 'filtersBtn')}</span>
              {hasFilterIndicator && <span className="active-filter-dot" aria-hidden="true" />}
            </summary>

            <div id={filterPanelId} className="ax-quick-filter-panel">
              <div className="ax-qf-group">
                <div className="ax-qf-head">
                  <span className="ax-qf-label">{ec(lang, 'filtersHeading')}</span>
                  {hasAnyResettableFilter && (
                    <button
                      type="button"
                      className="ax-qf-reset"
                      onClick={() => {
                        onSelectFilter('all');
                        onSelectCategory('all');
                        onSearchChange('');
                      }}
                    >
                      {ec(lang, 'resetFilters')}
                    </button>
                  )}
                </div>

                <div className="ax-qf-chips" role="group" aria-label={ec(lang, 'filtersHeading')}>
                  {filterChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`ax-filter-chip ${activeFilter === chip.id ? 'is-active' : ''}`}
                      aria-pressed={activeFilter === chip.id}
                      onClick={() => handleSelectQuickFilter(chip.id)}
                      data-testid={`express-filter-${chip.id}`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ax-qf-group ax-qf-divider">
                <span className="ax-qf-label">{ec(lang, 'networkHeading')}</span>
                <div className="ax-qf-network-row">
                  <button
                    type="button"
                    className={`ax-util-btn ${liteMode ? 'is-active' : ''}`}
                    onClick={onToggleLite}
                    aria-pressed={liteMode}
                    title={liteMode ? ec(lang, 'liteActiveBtn') : ec(lang, 'liteBtn')}
                    data-testid="express-lite-toggle"
                  >
                    <span dir="ltr">{ec(lang, 'liteShort')}</span>
                  </button>

                  <button
                    type="button"
                    className="ax-util-btn"
                    onClick={() => {
                      if (filterMenuRef.current) filterMenuRef.current.open = false;
                      onOpenUssd();
                    }}
                    title={ec(lang, 'ussdModalTitle')}
                    data-testid="express-ussd-btn"
                  >
                    <span dir="ltr">{ec(lang, 'ussdBtn')}</span>
                  </button>
                </div>
              </div>

              {mobileFrame && (
                <div className="ax-qf-group ax-qf-divider">
                  <span className="ax-qf-label">{ec(lang, 'selectStore')}</span>
                  <div className="ax-qf-store-select">
                    <DropdownSelect
                      value={String(activeStoreId)}
                      onChange={(e) => onSelectStore(Number(e?.target?.value ?? e?.value ?? e))}
                      options={stores.map((st) => ({
                        value: String(st.id),
                        label: `${pickLocalized(st, 'name', lang) || st.name} (${ec(
                          lang,
                          'deliveryEtaShort',
                          {
                            eta: toLangDigits(st.eta_minutes || 18, lang),
                          }
                        )})`,
                      }))}
                      ariaLabel={ec(lang, 'selectStore')}
                      size="sm"
                    />
                  </div>

                  <div className="ax-lang-mini" role="group" aria-label={ec(lang, 'langSection')}>
                    {['ru', 'fa', 'ps', 'en'].map((code) => (
                      <button
                        key={code}
                        type="button"
                        className={`ax-lang-btn ${lang === code ? 'is-active' : ''}`}
                        onClick={() => setLang(code)}
                      >
                        {code === 'fa' ? 'دری' : code === 'ps' ? 'پښتو' : code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </details>

          <button
            type="button"
            className={`ax-icon-btn ${activeOrdersCount > 0 ? 'has-live-order' : ''}`}
            onClick={onOpenProfile}
            aria-label={ordersBtnTitle}
            title={ordersBtnTitle}
            data-testid="express-profile-btn"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" dir="ltr" aria-hidden="true">
              <path
                d="M4 2.5h8a1 1 0 0 1 1 1v9.5l-2-1.3-1.5 1.3-1.5-1.3L6.5 13 5 11.7 3 13V3.5a1 1 0 0 1 1-1Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M5.5 6h5M5.5 8.5h3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span className="ax-profile-label ax-profile-label-full">{ec(lang, 'profileBtn')}</span>
            <span className="ax-profile-label ax-profile-label-short">{ec(lang, 'ordersShort')}</span>
            {ordersBadgeCount > 0 && (
              <span className={`ax-orders-badge ${activeOrdersCount > 0 ? 'is-live' : ''}`}>
                {toLangDigits(ordersBadgeCount, lang)}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Body: 2-Column Desktop Layout OR Single-Column Mobile/Tablet */}
      {showCartRail ? (
        <div className="ax-web-columns">
          {renderMainCatalog()}

          <aside className="ax-cart-rail" aria-label={ec(lang, 'cartTitle')}>
            <div className="ax-cart-rail-head">
              <div className="ax-cart-rail-title-wrap">
                <h2 className="ax-cart-rail-title">{ec(lang, 'cartTitle')}</h2>
                {cartCount > 0 && (
                  <span className="ax-cart-count-pill">{toLangDigits(cartCount, lang)}</span>
                )}
              </div>
              {cartCount > 0 && <span className="ax-eta-pill">{etaShort}</span>}
            </div>

            {cartCount === 0 ? (
              <div className="ax-cart-rail-empty-box">
                <p className="ax-cart-rail-empty">
                  {ec(lang, 'cartRailEmpty', { eta: toLangDigits(etaMinutes, lang) })}
                </p>
                <div className="ax-cart-rail-free-hint">
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" dir="ltr" aria-hidden="true">
                    <path
                      d="M1.5 4.5h8v6.5h-8V4.5Zm8 2h2.8l2.2 2.2V11h-5V6.5Z"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinejoin="round"
                    />
                    <circle cx="4.5" cy="11.5" r="1.4" stroke="currentColor" strokeWidth="1.35" />
                    <circle cx="11.8" cy="11.5" r="1.4" stroke="currentColor" strokeWidth="1.35" />
                  </svg>
                  <span>
                    {ec(lang, 'freeDeliveryHint', { threshold: formatAfn(freeThreshold, lang) })}
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="ax-cart-rail-items">
                  {cartItems.map(({ product, qty }) => {
                    const pTitle =
                      pickLocalized(product, 'name', lang) || product.name_ru || product.name_en;
                    return (
                      <div key={product.id} className="ax-cart-rail-item">
                        {!liteMode && (
                          <img
                            src={product.image_url || '/media/naan.jpg'}
                            alt=""
                            className="ax-cart-rail-thumb"
                            loading="lazy"
                          />
                        )}
                        <div className="ax-cart-rail-item-meta">
                          <div className="ax-cart-rail-item-name" title={pTitle}>
                            {pTitle}
                          </div>
                          <div className="ax-cart-rail-item-price">
                            {formatAfn(Number(product.price_afn || 0) * qty, lang)}
                          </div>
                        </div>
                        <div className="ax-rail-stepper">
                          <button
                            type="button"
                            className="ax-rail-step-btn"
                            onClick={() => onDecCart(product.id)}
                            aria-label="Decrease"
                          >
                            −
                          </button>
                          <span className="ax-rail-step-qty">{toLangDigits(qty, lang)}</span>
                          <button
                            type="button"
                            className="ax-rail-step-btn"
                            onClick={() => onIncCart(product.id)}
                            aria-label="Increase"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="ax-cart-rail-progress-wrap">
                  <div className={`ax-cart-rail-hint ${remainingForFree === 0 ? 'is-done' : ''}`}>
                    {remainingForFree > 0
                      ? ec(lang, 'freeDeliveryLeft', { left: formatAfn(remainingForFree, lang) })
                      : ec(lang, 'freeDeliveryDone')}
                  </div>
                  <div className="ax-rail-progress-track" aria-hidden="true">
                    <span className="ax-rail-progress-fill" style={{ width: `${freePct}%` }} />
                  </div>
                </div>

                <div className="ax-cart-rail-footer">
                  <div className="ax-cart-rail-total-row">
                    <span>{ec(lang, 'totalLabel')}</span>
                    <strong>{formatAfn(cartSubtotal, lang)}</strong>
                  </div>
                  <button
                    type="button"
                    className="ax-primary-cta"
                    onClick={onOpenCart}
                    data-testid="express-floating-cart-pill"
                  >
                    {ec(lang, 'toCheckout')} · {formatAfn(cartSubtotal, lang)}
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      ) : (
        <>
          {renderMainCatalog()}

          {cartCount > 0 && (
            <div className="ax-sticky-cart-dock">
              <button
                type="button"
                className="ax-sticky-cart-pill"
                onClick={onOpenCart}
                data-testid="express-floating-cart-pill"
              >
                <span className="ax-cart-pill-left">
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" dir="ltr" aria-hidden="true">
                    <path
                      d="M5 5V3.5C5 2.12 6.12 1 7.5 1H8.5C9.88 1 11 2.12 11 3.5V5M3 5H13L12.3 14H3.7L3 5Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>
                    {ec(lang, 'cartPillTitle')} ·{' '}
                    {ec(lang, 'itemsCount', { n: toLangDigits(cartCount, lang) })}
                  </span>
                </span>
                <span className="ax-cart-pill-right">
                  {formatAfn(cartSubtotal, lang)} · {etaShort}
                </span>
              </button>
              <div className="ax-cart-mini-progress">
                <span style={{ width: `${freePct}%` }} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
