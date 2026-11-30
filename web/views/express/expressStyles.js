// Scoped TezMarket Express CSS — 2026 Carbon & Coral Studio Commerce System (RTL/LTR logical properties)

export const EXPRESS_SCOPED_CSS = `
.ax-root {
  --ax-ink: #111318;
  --ax-ink-secondary: #3B3F4A;
  --ax-muted: #666C7A;
  --ax-border: #E4E7EC;
  --ax-border-subtle: #EEF0F4;
  --ax-border-card: #E4E7EC;
  --ax-canvas: #F7F8FA;
  --ax-screen: #FFFFFF;
  --ax-tile: #F3F4F7;
  --ax-tile-hover: #E7E9EF;
  --ax-chip: #EEF0F5;
  --ax-primary: #18181B;
  --ax-primary-hover: #27272A;
  --ax-accent: #FF335F;
  --ax-accent-hover: #E6244F;
  --ax-accent-soft: #FFF1F4;
  --ax-accent-ink: #BE123C;
  --ax-cobalt: #2563EB;
  --ax-cobalt-hover: #1D4ED8;
  --ax-cobalt-soft: #EFF6FF;
  --ax-cobalt-ink: #1E40AF;
  --ax-success: #059669;
  --ax-success-ink: #065F46;
  --ax-success-soft: #ECFDF5;
  --ax-saffron: #D97706;
  --ax-saffron-soft: #FFFBEB;
  --ax-danger: #E11D48;
  --ax-danger-ink: #9F1239;
  --ax-danger-soft: #FFF1F2;
  --ax-sky-ink: #1E40AF;
  --ax-sky-soft: #EFF6FF;
  --ax-bezel: #D0D5DD;
  color: var(--ax-ink);
  font-size: 14px;
}

/* Mobile 390x844 Preview Layout */
.ax-showcase-layout {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
  justify-content: center;
  padding: 8px 0 32px;
}

.ax-figma-jumper {
  width: 260px;
  background: var(--ax-screen);
  border: 1px solid var(--ax-border);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.ax-jumper-title {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ax-muted);
}

.ax-jumper-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ax-jumper-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: start;
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--ax-border);
  background: var(--ax-screen);
  color: var(--ax-ink-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-jumper-btn:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-jumper-btn.is-active {
  background: var(--ax-primary);
  color: #FFFFFF;
  border-color: var(--ax-primary);
  font-weight: 600;
}

.ax-jumper-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  border-radius: 5px;
  background: var(--ax-chip);
  color: var(--ax-muted);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ax-jumper-btn.is-active .ax-jumper-num {
  background: rgba(255, 255, 255, 0.18);
  color: #FFFFFF;
}

.ax-phone-bezel {
  width: 390px;
  max-width: 100%;
  height: 844px;
  background: var(--ax-canvas);
  border: 2px solid var(--ax-bezel);
  border-radius: 28px;
  box-shadow: 0 20px 44px -10px rgba(15, 23, 42, 0.14), 0 4px 10px -2px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  position: relative;
}

.ax-ios-statusbar {
  height: 38px;
  flex-shrink: 0;
  padding-inline: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ax-ink);
  background: var(--ax-screen);
  border-bottom: 1px solid var(--ax-border);
}

.ax-ios-signals {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--ax-muted);
}

.ax-ios-battery {
  width: 22px;
  height: 11px;
  border: 1.4px solid currentColor;
  border-radius: 3px;
  padding: 1.5px;
  display: inline-flex;
  align-items: center;
}

.ax-ios-battery::after {
  content: '';
  display: block;
  width: 100%;
  height: 100%;
  background: currentColor;
  border-radius: 1px;
}

.ax-phone-viewport {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
}

.ax-ios-home-indicator {
  height: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ax-screen);
  border-top: 1px solid var(--ax-border);
}

.ax-ios-home-indicator span {
  width: 128px;
  height: 4px;
  border-radius: 999px;
  background: #98A2B3;
}

/* Adaptive Web Container */
.ax-web-shell {
  width: 100%;
  max-width: 1460px;
  margin-inline: auto;
  min-width: 0;
}

@media (max-width: 768px) {
  .ax-figma-jumper {
    display: none;
  }
}

/* Storefront Root */
.ax-storefront {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 100%;
  min-width: 0;
  max-width: 100%;
  position: relative;
}

.ax-storefront.is-mobile-frame {
  gap: 14px;
  background: var(--ax-canvas);
}

/* 2026 Single-Row Commerce Toolbar — Exact 40px Control Alignment */
.ax-header,
.ax-toolbar-bar {
  position: relative;
  z-index: 15;
  background: transparent;
  border: 0;
  border-radius: 0;
  padding: 2px 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  min-width: 0;
}

.ax-storefront.is-mobile-frame .ax-header {
  position: sticky;
  top: 0;
  z-index: 15;
  background: var(--ax-screen);
  border-radius: 0;
  border-top: 0;
  border-inline: 0;
  border-bottom: 1px solid var(--ax-border);
  padding: 10px 14px;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 860px) {
  .ax-header,
  .ax-toolbar-bar {
    padding: 2px 0;
    flex-wrap: wrap;
    gap: 8px;
  }
}

.ax-header-loc {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  min-width: 0;
  flex: 0 0 auto;
}

.ax-storefront.is-mobile-frame .ax-header-loc {
  flex: 1 1 100%;
  justify-content: flex-start;
  gap: 8px;
}

@media (max-width: 860px) {
  .ax-header-loc {
    flex: 1 1 100%;
    justify-content: flex-start;
    gap: 8px;
  }
}

.ax-addr-trigger {
  box-sizing: border-box;
  height: 40px;
  min-height: 40px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: var(--ax-screen);
  border: 1px solid var(--ax-border);
  border-radius: 10px;
  padding-block: 0;
  padding-inline: 7px 11px;
  margin-inline-start: 0;
  cursor: pointer;
  text-align: start;
  min-width: 0;
  max-width: 100%;
  color: var(--ax-ink);
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.ax-addr-trigger:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
}

.ax-addr-trigger:focus-visible {
  outline: none;
  border-color: var(--ax-cobalt);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16);
}

.ax-pin-dot {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--ax-accent-soft);
  color: var(--ax-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ax-addr-prefix {
  font-size: 12px;
  font-weight: 500;
  color: var(--ax-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.ax-addr-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ax-addr-line {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ax-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ax-addr-chevron {
  color: var(--ax-muted);
  flex-shrink: 0;
  opacity: 0.85;
}

.ax-eta-pill {
  box-sizing: border-box;
  height: 28px;
  display: inline-flex;
  align-items: center;
  background: #EFF6FF;
  color: var(--ax-cobalt);
  border: 1px solid rgba(37, 99, 235, 0.14);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 0 9px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
  line-height: 1;
}

/* Search Box — Sleek 40px Full-Span Search Bar (overrides global .search-box 380px cap) */
.ax-root .ax-search-box,
.ax-root .search-box.ax-search-box {
  box-sizing: border-box;
  flex: 1 1 220px;
  width: auto;
  min-width: 140px;
  max-width: none;
  min-height: 40px;
  height: 40px;
  background: #FFFFFF;
  border: 1px solid var(--ax-border);
  border-radius: 10px;
  padding-inline: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ax-muted);
  box-shadow: none;
  transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.ax-root .ax-search-box:hover:not(:focus-within),
.ax-root .search-box.ax-search-box:hover:not(:focus-within) {
  background: #FFFFFF;
  border-color: #CBD5E1;
}

.ax-storefront.is-mobile-frame .ax-search-box,
.ax-storefront.is-mobile-frame .search-box.ax-search-box {
  flex: 1 1 120px;
  min-width: 0;
  max-width: none;
  height: 38px;
  min-height: 38px;
  padding-inline: 9px;
  gap: 6px;
}

@media (max-width: 680px) {
  .ax-root .ax-search-box,
  .ax-root .search-box.ax-search-box {
    flex: 1 1 120px;
    min-width: 0;
    max-width: none;
    padding-inline: 9px;
    gap: 6px;
  }
  .ax-search-input {
    font-size: 13px;
  }
}

.ax-root .ax-search-box:focus-within,
.ax-root .search-box.ax-search-box:focus-within {
  background: #FFFFFF;
  border-color: var(--ax-cobalt);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16);
}

.ax-search-ic {
  color: var(--ax-muted);
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.ax-root .ax-search-box:focus-within .ax-search-ic {
  color: var(--ax-cobalt);
}

.ax-search-input {
  flex: 1 1 0%;
  width: 100%;
  height: 100%;
  min-height: 28px;
  border: 0;
  background: transparent;
  color: var(--ax-ink);
  font-size: 13.5px;
  outline: none;
  min-width: 0;
}

.ax-search-input[type="search"]::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.ax-search-input::placeholder {
  color: var(--ax-muted);
}

.ax-clear-btn {
  border: 0;
  background: transparent;
  color: var(--ax-muted);
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.ax-clear-btn:hover {
  background: var(--ax-chip);
  color: var(--ax-ink);
}

/* Right Action Cluster & Floating Filters Popover */
.ax-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  min-width: 0;
}

.ax-storefront.is-mobile-frame .ax-header-actions {
  gap: 6px;
}

@media (max-width: 640px) {
  .ax-header-actions {
    gap: 6px;
  }
}

.ax-quick-filter-menu {
  position: relative;
  z-index: 25;
}

.ax-quick-filter-menu[open] {
  z-index: 35;
}

.ax-storefront.is-mobile-frame .ax-quick-filter-menu {
  position: static;
}

@media (max-width: 640px) {
  .ax-quick-filter-menu {
    position: static;
  }
}

.ax-quick-filter-menu > summary {
  box-sizing: border-box;
  list-style: none;
  height: 40px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.ax-quick-filter-menu > summary::-webkit-details-marker {
  display: none;
}

.ax-quick-filter-menu > summary:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-quick-filter-menu.has-active > summary {
  background: #EFF6FF;
  border-color: #BFDBFE;
  color: var(--ax-cobalt-ink);
}

.ax-quick-filter-menu[open] > summary {
  background: #FFFFFF;
  border-color: var(--ax-cobalt);
  color: var(--ax-ink);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
}

.ax-quick-filter-menu .active-filter-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ax-cobalt);
  flex-shrink: 0;
}

.ax-quick-filter-panel {
  position: absolute;
  z-index: 35;
  inset-block-start: calc(100% + 8px);
  inset-inline-end: 0;
  width: min(340px, calc(100vw - 32px));
  background: var(--ax-screen);
  border: 1px solid #E2E6EE;
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 16px 36px -6px rgba(15, 23, 42, 0.14), 0 4px 10px -2px rgba(15, 23, 42, 0.06);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ax-qf-divider {
  border-top: 1px solid var(--ax-border-subtle);
  padding-top: 12px;
}

.ax-qf-network-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ax-qf-network-row .ax-util-btn {
  flex: 1 1 auto;
  min-height: 36px;
}

.ax-storefront.is-mobile-frame .ax-quick-filter-panel {
  inset-inline: 12px;
  width: auto;
  max-width: none;
}

@media (max-width: 640px) {
  .ax-quick-filter-panel {
    inset-inline: 12px;
    width: auto;
    max-width: none;
  }
}

.ax-qf-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ax-qf-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ax-qf-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ax-muted);
}

.ax-qf-reset {
  border: 0;
  background: transparent;
  color: var(--ax-cobalt);
  font-size: 12px;
  font-weight: 600;
  padding: 2px 0;
  cursor: pointer;
}

.ax-qf-reset:hover {
  text-decoration: underline;
}

.ax-qf-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ax-util-btn {
  box-sizing: border-box;
  min-height: 36px;
  border-radius: 8px;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  font-size: 12.5px;
  font-weight: 600;
  padding-inline: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-util-btn:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-util-btn.is-active {
  background: var(--ax-primary);
  border-color: var(--ax-primary);
  color: #FFFFFF;
}

.ax-icon-btn {
  box-sizing: border-box;
  min-width: 40px;
  height: 40px;
  min-height: 40px;
  padding-inline: 12px;
  border-radius: 10px;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-icon-btn:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-icon-btn.is-active {
  background: var(--ax-primary);
  border-color: var(--ax-primary);
  color: #FFFFFF;
}

.ax-icon-btn.has-live-order {
  border-color: rgba(255, 51, 95, 0.3);
  color: var(--ax-ink);
}

.ax-icon-btn.has-live-order:hover {
  background: var(--ax-accent-soft);
  border-color: rgba(255, 51, 95, 0.45);
}

.ax-profile-label-short {
  display: none;
}

.ax-orders-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--ax-chip);
  color: var(--ax-ink-secondary);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.ax-orders-badge.is-live {
  background: var(--ax-accent-soft);
  color: var(--ax-accent-ink);
  border: 1px solid rgba(255, 51, 95, 0.25);
}

.ax-storefront.is-mobile-frame .ax-addr-trigger,
.ax-storefront.is-mobile-frame .ax-quick-filter-menu > summary,
.ax-storefront.is-mobile-frame .ax-icon-btn {
  height: 38px;
  min-height: 38px;
  padding-inline: 9px;
  font-size: 12.5px;
  gap: 5px;
}

.ax-storefront.is-mobile-frame .ax-profile-label-full {
  display: none;
}

.ax-storefront.is-mobile-frame .ax-profile-label-short {
  display: inline;
}

@media (max-width: 680px) {
  .ax-profile-label-full {
    display: none;
  }
  .ax-profile-label-short {
    display: inline;
  }
  .ax-quick-filter-menu > summary,
  .ax-icon-btn {
    padding-inline: 9px;
    gap: 5px;
    font-size: 12.5px;
  }
}

@media (max-width: 480px) {
  .ax-header,
  .ax-toolbar-bar {
    gap: 6px;
  }
  .ax-header-actions {
    gap: 5px;
  }
  .ax-quick-filter-menu > summary,
  .ax-icon-btn {
    padding-inline: 8px;
    gap: 4px;
    font-size: 12.5px;
  }
}

.ax-qf-store-select {
  width: 100%;
}

.ax-qf-store-select .ui-select {
  width: 100%;
  display: flex;
}

.ax-lang-mini {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--ax-tile);
  border: 1px solid var(--ax-border);
  border-radius: 8px;
  padding: 3px;
  gap: 3px;
}

.ax-lang-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--ax-muted);
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 6px;
  min-height: 28px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}

.ax-lang-btn.is-active {
  background: var(--ax-screen);
  color: var(--ax-ink);
  border-color: var(--ax-border);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
}

/* Active Order Live Banner */
.ax-active-order-banner {
  padding: 11px 16px;
  border-radius: 12px;
  background: #EFF6FF;
  color: var(--ax-cobalt-ink);
  border: 1px solid #BFDBFE;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  text-align: start;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.ax-active-order-banner:hover {
  background: #DBEAFE;
  border-color: #93C5FD;
}

.ax-storefront.is-mobile-frame .ax-active-order-banner {
  margin-inline: 14px;
}

.ax-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--ax-cobalt);
  flex-shrink: 0;
}

.ax-active-order-text {
  flex: 1;
  min-width: 0;
}

/* Desktop 2-Column Layout */
.ax-web-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 22px;
  align-items: start;
  min-width: 0;
}

.ax-scroll-content {
  padding: 0 0 88px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  max-width: 100%;
}

.ax-storefront.is-mobile-frame .ax-scroll-content {
  padding: 0 14px 88px;
  gap: 14px;
}

.ax-scroll-content.is-web-main {
  padding: 0;
  gap: 18px;
}

/* Right Sticky Cart Card — Crisp 2026 14px Studio Card (300px) */
.ax-cart-rail {
  box-sizing: border-box;
  background: #FFFFFF;
  border: 1px solid var(--ax-border);
  border-radius: 14px;
  padding: 20px;
  position: sticky;
  top: 84px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
}

.ax-cart-rail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ax-cart-rail-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.ax-cart-count-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--ax-accent-soft);
  color: var(--ax-accent-ink);
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ax-cart-rail-title {
  margin: 0;
  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--ax-ink);
}

[dir="rtl"] .ax-cart-rail-title {
  font-family: 'Vazirmatn', sans-serif;
  letter-spacing: 0;
}

.ax-cart-rail-empty-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ax-cart-rail-empty {
  margin: 0;
  padding: 2px 0 0;
  color: var(--ax-muted);
  font-size: 13px;
  line-height: 1.5;
  text-align: start;
}

.ax-cart-rail-free-hint {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--ax-tile);
  border: 1px solid var(--ax-border-subtle);
  color: var(--ax-ink-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.ax-cart-rail-free-hint svg {
  color: var(--ax-cobalt);
  flex-shrink: 0;
}

.ax-cart-rail-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.ax-cart-rail-hint {
  font-size: 12px;
  font-weight: 500;
  color: var(--ax-muted);
  line-height: 1.4;
}

.ax-cart-rail-hint.is-done {
  color: var(--ax-cobalt);
  font-weight: 600;
}

.ax-rail-progress-track {
  height: 5px;
  border-radius: 999px;
  background: var(--ax-chip);
  overflow: hidden;
}

.ax-rail-progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--ax-cobalt);
  transition: width 0.24s ease;
}

.ax-cart-rail-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 320px;
  overflow-y: auto;
  padding-inline-end: 2px;
}

.ax-cart-rail-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--ax-border-subtle);
}

.ax-cart-rail-item:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.ax-cart-rail-thumb {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--ax-tile);
  border: 1px solid var(--ax-border);
}

.ax-cart-rail-item-meta {
  flex: 1;
  min-width: 0;
}

.ax-cart-rail-item-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--ax-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ax-cart-rail-item-price {
  font-size: 12px;
  color: var(--ax-muted);
  font-variant-numeric: tabular-nums;
}

.ax-rail-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--ax-tile);
  border: 1px solid var(--ax-border);
  border-radius: 8px;
  padding: 2px;
  flex-shrink: 0;
}

.ax-rail-step-btn {
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  border: 0;
  border-radius: 6px;
  background: var(--ax-screen);
  color: var(--ax-ink);
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s ease;
}

.ax-rail-step-btn:hover {
  background: var(--ax-chip);
}

.ax-rail-step-qty {
  min-width: 18px;
  text-align: center;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ax-ink);
  font-variant-numeric: tabular-nums;
}

.ax-cart-rail-footer {
  border-top: 1px solid var(--ax-border);
  padding-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ax-cart-rail-total-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13.5px;
  color: var(--ax-muted);
}

.ax-cart-rail-total-row strong {
  font-size: 18px;
  font-weight: 700;
  color: var(--ax-ink);
  font-variant-numeric: tabular-nums;
}

/* Sleek 36px Horizontal Category Pill Bar */
.ax-cat-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.ax-storefront.is-mobile-frame .ax-cat-bar {
  flex-wrap: nowrap;
  overflow-x: auto;
  padding-bottom: 4px;
  gap: 6px;
  scrollbar-width: none;
}

.ax-storefront.is-mobile-frame .ax-cat-bar::-webkit-scrollbar {
  display: none;
}

@media (max-width: 960px) {
  .ax-cat-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 4px;
    gap: 6px;
    scrollbar-width: none;
  }
  .ax-cat-bar::-webkit-scrollbar {
    display: none;
  }
  .ax-cat-pill {
    padding: 0 10px;
    font-size: 12.5px;
  }
}

.ax-cat-pill {
  box-sizing: border-box;
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.ax-cat-pill:hover:not(.is-active) {
  background: #F3F4F7;
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-cat-pill.is-active {
  background: var(--ax-primary);
  border-color: var(--ax-primary);
  color: #FFFFFF;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
}

/* Sections & Active Filter Header */
.ax-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.ax-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ax-section-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}

.ax-h2 {
  margin: 0;
  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
  font-size: 17px;
  font-weight: 700;
  color: var(--ax-ink);
  letter-spacing: -0.025em;
  line-height: 1.35;
}

[dir="rtl"] .ax-h2 {
  font-family: 'Vazirmatn', sans-serif;
  letter-spacing: 0;
}

.ax-storefront.is-mobile-frame .ax-h2 {
  font-size: 16px;
}

.ax-active-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #BFDBFE;
  border-radius: 999px;
  background: #EFF6FF;
  color: var(--ax-cobalt-ink);
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.ax-active-filter-pill:hover {
  background: #DBEAFE;
  border-color: #93C5FD;
}

.ax-clear-all-btn {
  border: 0;
  background: transparent;
  color: var(--ax-cobalt);
  font-size: 12.5px;
  font-weight: 600;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}

.ax-clear-all-btn:hover {
  background: var(--ax-cobalt-soft);
  color: var(--ax-cobalt-hover);
}

.ax-count-muted {
  font-size: 12px;
  font-weight: 600;
  color: var(--ax-muted);
  background: var(--ax-chip);
  padding: 3px 8px;
  border-radius: 6px;
  font-variant-numeric: tabular-nums;
}

/* Filter Chips (inside QuickFilters popover & modals) */
.ax-chips-scroll {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.ax-filter-chip {
  box-sizing: border-box;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  border-radius: 8px;
  min-height: 34px;
  padding: 5px 11px;
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-filter-chip:hover:not(.is-active) {
  background: #F3F4F7;
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-filter-chip.is-active {
  background: var(--ax-primary);
  color: #FFFFFF;
  border-color: var(--ax-primary);
  font-weight: 600;
}

/* Free Delivery Progress Bar (inside Cart Modal) */
.ax-free-bar {
  background: var(--ax-tile);
  color: var(--ax-ink);
  border: 1px solid var(--ax-border);
  border-radius: 10px;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
}

.ax-free-bar-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.ax-free-bar-top strong {
  font-weight: 600;
  color: var(--ax-ink);
  font-variant-numeric: tabular-nums;
}

.ax-free-track {
  height: 6px;
  border-radius: 999px;
  background: var(--ax-border);
  overflow: hidden;
}

.ax-free-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--ax-cobalt);
  transition: width 0.25s ease;
}

/* 2026 Studio Product Grid & Cards — Exact Row Baseline Alignment */
.ax-product-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}

.ax-product-grid.is-mobile-cols {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 1180px) {
  .ax-product-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .ax-product-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.ax-prod-card {
  box-sizing: border-box;
  height: 100%;
  background: #FFFFFF;
  border: 1px solid #E4E7EC;
  border-radius: 14px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  overflow: hidden;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.ax-prod-card:hover {
  border-color: #CBD5E1;
  box-shadow: 0 6px 20px -6px rgba(15, 23, 42, 0.07);
}

.ax-storefront.is-mobile-frame .ax-prod-card {
  padding: 10px;
  gap: 8px;
}

.ax-prod-well {
  position: relative;
  height: 164px;
  flex-shrink: 0;
  border-radius: 10px;
  overflow: hidden;
  background: #F3F4F7;
  cursor: pointer;
}

.ax-storefront.is-mobile-frame .ax-prod-well {
  height: 132px;
}

@media (max-width: 680px) {
  .ax-prod-well {
    height: 132px;
  }
}

.ax-prod-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s ease;
}

.ax-prod-card:hover .ax-prod-img {
  transform: scale(1.02);
}

.ax-prod-badge {
  position: absolute;
  top: 8px;
  inset-inline-start: 8px;
  padding: 3px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  z-index: 2;
  background: #EFF6FF;
  color: var(--ax-cobalt);
  border: 1px solid rgba(37, 99, 235, 0.2);
}

.ax-fav-btn {
  position: absolute;
  top: 8px;
  inset-inline-end: 8px;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.94);
  color: var(--ax-muted);
  cursor: pointer;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  opacity: 0;
  transition: opacity 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.ax-prod-card:hover .ax-fav-btn,
.ax-prod-card:focus-within .ax-fav-btn,
.ax-fav-btn:focus-visible,
.ax-fav-btn.is-fav {
  opacity: 1;
}

@media (hover: none) {
  .ax-fav-btn {
    opacity: 0.8;
  }
}

.ax-fav-btn:hover {
  background: #FFFFFF;
  color: var(--ax-ink);
}

.ax-fav-btn.is-fav {
  color: var(--ax-accent);
}

.ax-prod-scrim {
  position: absolute;
  inset: 0;
  background: rgba(17, 19, 24, 0.34);
  backdrop-filter: blur(1.5px);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #FFFFFF;
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  z-index: 2;
}

.ax-prod-body {
  flex: 1 1 auto;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ax-prod-title {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.35;
  min-height: 37px;
  letter-spacing: -0.01em;
  color: #111318;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: break-word;
}

.ax-storefront.is-mobile-frame .ax-prod-title {
  font-size: 13px;
  min-height: 35px;
}

@media (max-width: 680px) {
  .ax-prod-title {
    font-size: 13px;
    min-height: 35px;
  }
}

[dir="rtl"] .ax-prod-title {
  line-height: 1.42;
  min-height: 39px;
  letter-spacing: 0;
}

.ax-prod-meta {
  font-size: 12.5px;
  color: #666C7A;
  line-height: 1.35;
  min-height: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ax-prod-action {
  margin-top: auto;
  padding-top: 2px;
}

/* 2026 StepperPill inside TezMarket Express (38px height, #F3F4F7 -> #FF335F Coral active) */
.ax-root .stepper-pill {
  box-sizing: border-box;
  width: 100%;
  height: 38px;
  min-height: 38px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: #F3F4F7;
  color: #111318;
  font-size: 13.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 12px;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.ax-root .stepper-pill:hover:not(:disabled):not(.stepper-pill--active) {
  background: #E6E8EF;
  border-color: #D5D9E2;
  color: #111318;
}

.ax-root .stepper-pill.stepper-pill--active {
  background: var(--ax-accent);
  border-color: var(--ax-accent);
  color: #FFFFFF;
  justify-content: space-between;
  padding: 0 6px;
  box-shadow: 0 3px 10px -2px rgba(255, 51, 95, 0.28);
}

.ax-root .stepper-pill.stepper-pill--compact {
  height: 34px;
  min-height: 34px;
  border-radius: 8px;
  font-size: 12.5px;
}

.ax-root .stepper-pill--active .stepper-btn {
  width: 26px;
  height: 26px;
  min-width: 26px;
  min-height: 26px;
  border-radius: 7px;
  border: 0;
  background: rgba(255, 255, 255, 0.2);
  color: #FFFFFF;
  font-size: 15px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.14s ease;
}

.ax-root .stepper-pill--active .stepper-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.3);
}

/* 2G Lite Mode */
.ax-lite-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ax-lite-banner {
  background: var(--ax-tile);
  border: 1px solid var(--ax-border);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ax-lite-badge-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.ax-lite-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ax-ink);
}

.ax-lite-sub {
  font-size: 12.5px;
  color: var(--ax-muted);
}

.ax-lite-actions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.ax-lite-card {
  background: var(--ax-screen);
  border: 1px solid var(--ax-border);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ax-lite-card.is-carbon {
  background: var(--ax-primary);
  color: #FFFFFF;
  border-color: var(--ax-primary);
}

.ax-lite-card-title {
  font-size: 13.5px;
  font-weight: 600;
}

.ax-lite-card-sub {
  font-size: 12px;
  opacity: 0.82;
  margin-top: 2px;
}

.ax-lite-products-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
  align-items: stretch;
}

.ax-lite-prod-card {
  border: 1px solid var(--ax-border);
  background: var(--ax-screen);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
}

.ax-lite-prod-main {
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ax-lite-prod-badges {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-bottom: 2px;
}

/* Floating Sticky Cart Bar (Mobile / Tablet / Phone Bezel) */
.ax-sticky-cart-dock {
  position: sticky;
  bottom: 10px;
  z-index: 20;
  margin: 0 0 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ax-storefront.is-mobile-frame .ax-sticky-cart-dock {
  margin: 0 14px 10px;
}

.ax-sticky-cart-pill {
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  height: 46px;
  border-radius: 12px;
  border: 1px solid var(--ax-accent);
  background: var(--ax-accent);
  color: #FFFFFF;
  padding-inline: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  box-shadow: 0 8px 22px -4px rgba(255, 51, 95, 0.35);
  font-weight: 600;
  font-size: 13.5px;
  transition: background 0.16s ease, transform 0.16s ease;
}

.ax-sticky-cart-pill:hover {
  background: var(--ax-accent-hover);
  border-color: var(--ax-accent-hover);
}

.ax-cart-pill-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ax-cart-pill-right {
  background: rgba(255, 255, 255, 0.18);
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ax-cart-mini-progress {
  height: 4px;
  border-radius: 999px;
  background: var(--ax-border);
  margin-inline: 16px;
  overflow: hidden;
}

.ax-cart-mini-progress span {
  display: block;
  height: 100%;
  background: var(--ax-cobalt);
  transition: width 0.22s ease;
}

/* Shared Buttons & Controls inside Express Modals (2026 Studio Tokens) */
.ax-primary-cta {
  box-sizing: border-box;
  width: 100%;
  height: 44px;
  min-height: 44px;
  border-radius: 10px;
  border: 1px solid var(--ax-accent);
  background: var(--ax-accent);
  color: #FFFFFF;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  box-shadow: 0 4px 14px -3px rgba(255, 51, 95, 0.28);
  transition: background 0.16s ease, border-color 0.16s ease;
}

.ax-primary-cta:hover:not(:disabled) {
  background: var(--ax-accent-hover);
  border-color: var(--ax-accent-hover);
}

.ax-primary-cta:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ax-btn-primary-sm {
  box-sizing: border-box;
  border: 1px solid var(--ax-primary);
  border-radius: 8px;
  background: var(--ax-primary);
  color: #FFFFFF;
  font-size: 12.5px;
  font-weight: 600;
  min-height: 36px;
  padding: 6px 14px;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 0.15s ease;
}

.ax-btn-primary-sm:hover:not(:disabled) {
  background: var(--ax-primary-hover);
}

.ax-btn-white-sm {
  box-sizing: border-box;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  background: #FFFFFF;
  color: #111318;
  font-size: 12.5px;
  font-weight: 600;
  min-height: 36px;
  padding: 6px 14px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease;
}

.ax-btn-white-sm:hover {
  background: #F3F4F7;
}

.ax-btn-outline-sm {
  box-sizing: border-box;
  border: 1px solid var(--ax-border);
  border-radius: 8px;
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  font-size: 12.5px;
  font-weight: 600;
  min-height: 34px;
  padding: 6px 12px;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-btn-outline-sm:hover {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-btn-danger-sm {
  border: 1px solid #FECDD3;
  border-radius: 8px;
  background: #FFF1F2;
  color: #9F1239;
  font-size: 12.5px;
  font-weight: 600;
  min-height: 34px;
  padding: 6px 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ax-link-btn {
  border: 0;
  background: transparent;
  color: var(--ax-cobalt);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
  min-height: 28px;
}

.ax-link-btn:hover {
  text-decoration: underline;
}

.ax-field-label {
  display: block;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ax-muted);
  margin-bottom: 6px;
}

.ax-input,
.ax-textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--ax-border);
  border-radius: 8px;
  background-color: var(--ax-screen);
  color: var(--ax-ink);
  padding-block: 8px;
  padding-inline: 12px;
  min-height: 40px;
  font-size: 13.5px;
  font-family: inherit;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.ax-input:focus,
.ax-textarea:focus {
  outline: none;
  border-color: var(--ax-cobalt);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16);
}

.ax-textarea {
  min-height: 66px;
  line-height: 1.5;
}

.ax-error-text {
  color: var(--ax-danger-ink);
  background: var(--ax-danger-soft);
  border: 1px solid #FECDD3;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  margin-top: 6px;
}

/* Modal Content Helpers (ProductSheet, KabulAddressModal, CartCheckoutDrawer, OrderTrackerView, UssdModal) */
.ax-product-sheet {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ax-addr-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ax-kabul-map-wrap {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--ax-border);
  background: #F3F4F8;
}

.ax-kabul-map-svg {
  width: 100%;
  height: auto;
  display: block;
  cursor: crosshair;
}

.ax-nahia-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* Cart & Checkout Helpers */
.ax-cart-view,
.ax-checkout-view,
.ax-tracker-view,
.ax-profile-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ax-cart-items-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.ax-cart-item-row {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--ax-screen);
  padding: 12px 14px;
}

.ax-cart-thumb {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--ax-tile);
  border: 1px solid var(--ax-border);
}

.ax-cart-item-info {
  flex: 1;
  min-width: 0;
}

.ax-cart-item-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--ax-ink);
}

.ax-cart-item-sub {
  font-size: 12.5px;
  color: var(--ax-muted);
  font-variant-numeric: tabular-nums;
}

.ax-addr-recap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  border: 1px solid var(--ax-border);
  background: var(--ax-tile);
  border-radius: 10px;
  padding: 10px 14px;
  text-align: start;
}

.ax-bill-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ax-bill-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ax-bill-btn {
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink-secondary);
  border-radius: 8px;
  min-height: 34px;
  padding: 5px 11px;
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ax-bill-btn:hover:not(.is-active) {
  background: var(--ax-tile);
  border-color: #CBD5E1;
  color: var(--ax-ink);
}

.ax-bill-btn.is-active {
  background: var(--ax-primary);
  color: #FFFFFF;
  border-color: var(--ax-primary);
  font-weight: 600;
}

.ax-change-preview {
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ax-cobalt-ink);
  background: #EFF6FF;
  border: 1px solid #DBEAFE;
  padding: 8px 12px;
  border-radius: 8px;
}

.ax-qr-box {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  background: var(--ax-tile);
  border-radius: 10px;
  padding: 12px 14px;
  border: 1px solid var(--ax-border);
}

.ax-qr-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.ax-qr-info code {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11.5px;
  color: var(--ax-muted);
  word-break: break-all;
}

/* Order Tracker & Profile Helpers */
.ax-progress-steps {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}

.ax-step-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--ax-muted);
  min-width: 0;
}

.ax-step-col.is-done {
  color: var(--ax-ink);
  font-weight: 600;
}

.ax-step-bar {
  height: 5px;
  border-radius: 999px;
  background: var(--ax-border);
}

.ax-step-col.is-done .ax-step-bar {
  background: var(--ax-cobalt);
}

.ax-track-map {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--ax-border);
  background: #F3F4F8;
}

.ax-track-map-svg {
  width: 100%;
  height: auto;
  display: block;
}

/* USSD *580# Modal — Sleek #111318 Carbon Obsidian Terminal with JetBrains Mono */
.ax-ussd-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ax-ussd-frame {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #27272A;
  background: #111318;
  box-shadow: 0 10px 26px -8px rgba(15, 23, 42, 0.25);
}

.ax-ussd-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  background: #18181B;
  border-bottom: 1px solid #27272A;
  color: #9CA3AF;
  font-size: 12px;
  font-weight: 500;
}

.ax-ussd-terminal {
  margin: 0;
  background: #111318;
  color: #E4E7EC;
  border: 0;
  border-radius: 0;
  padding: 14px 16px;
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  font-variant-numeric: tabular-nums;
  direction: ltr;
  text-align: left;
}

.ax-ussd-quick-keys {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.ax-ussd-key {
  height: 38px;
  min-height: 38px;
  border-radius: 8px;
  border: 1px solid var(--ax-border);
  background: #FFFFFF;
  color: var(--ax-ink);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 13.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  padding: 0;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.ax-ussd-key:hover:not(:disabled) {
  background: var(--ax-tile);
  border-color: #CBD5E1;
}

.ax-ussd-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ax-ussd-track-btn {
  align-self: flex-start;
}

.ax-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
/* === storefront 2026 (m-storefront): toolbar, chips, product grid, cart bar, product sheet === */
.ax-root .ax-storefront .ax-sf-bar {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  grid-template-areas: "loc search filters orders";
  align-items: center;
  gap: 8px;
  padding: 0;
  background: transparent;
  border: 0;
}

.ax-root .ax-sf-addr {
  grid-area: loc;
  height: 44px;
  min-height: 44px;
  padding-block: 0;
  padding-inline: 8px 10px;
  gap: 8px;
  border-radius: 12px;
  max-width: 100%;
}

.ax-root .ax-sf-addr .ax-addr-copy {
  flex: 1 1 auto;
  min-width: 0;
  gap: 1px;
}

.ax-root .ax-sf-addr-top {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
}

.ax-root .ax-sf-addr .ax-addr-prefix {
  font-size: 12px;
  font-weight: 500;
}

.ax-root .ax-sf-addr .ax-eta-pill {
  height: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ax-accent-ink);
  font-size: 12px;
  font-weight: 700;
}

.ax-root .ax-sf-addr .ax-addr-line {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.25;
}

.ax-root .ax-sf-search {
  grid-area: search;
  height: 44px;
  min-height: 44px;
  border-radius: 12px;
  padding-inline: 12px;
  gap: 8px;
  min-width: 0;
}

.ax-root .ax-sf-search .ax-search-input {
  font-size: 16px;
  min-height: 40px;
}

.ax-root .ax-sf-search .ax-clear-btn {
  width: 32px;
  height: 32px;
  font-size: 18px;
}

.ax-root .ax-sf-filters {
  grid-area: filters;
}

.ax-root .ax-sf-filters > summary,
.ax-root .ax-sf-orders {
  position: relative;
  height: 44px;
  min-height: 44px;
  min-width: 44px;
  padding-inline: 14px;
  border-radius: 12px;
  font-size: 14px;
  gap: 8px;
  justify-content: center;
}

.ax-root .ax-sf-orders {
  grid-area: orders;
}

.ax-root .ax-sf-filters.has-active > summary {
  background: var(--ax-accent-soft);
  border-color: rgba(255, 51, 95, 0.35);
  color: var(--ax-ink);
}

.ax-root .ax-sf-filters[open] > summary {
  border-color: var(--ax-ink);
  box-shadow: 0 0 0 3px rgba(17, 19, 24, 0.1);
}

.ax-root .ax-sf-filters .active-filter-dot {
  background: var(--ax-accent);
}

.ax-root .ax-sf-orders .ax-orders-badge {
  min-width: 20px;
}

.ax-root .ax-sf-orders .ax-profile-label-full {
  display: inline;
}

.ax-root .ax-sf-orders .ax-profile-label-short {
  display: none;
}

.ax-root .ax-qf-reset {
  color: var(--ax-accent-ink);
  min-height: 32px;
}

.ax-root .ax-filter-chip.is-active {
  background: var(--ax-primary);
  border-color: var(--ax-primary);
  color: #FFFFFF;
}

.ax-root .ax-sf-label {
  white-space: nowrap;
}

/* Category chips */
.ax-root .ax-cat-pill {
  height: 44px;
  min-height: 44px;
  padding: 0 18px;
  font-size: 14px;
  scroll-snap-align: start;
}

/* Product grid: borderless Samokat-style tiles (one surface = the photo) */
.ax-root .ax-storefront .ax-product-grid {
  column-gap: 12px;
  row-gap: 20px;
  align-items: start;
}

.ax-root .ax-storefront .ax-prod-card {
  position: relative;
  height: auto;
  padding: 0;
  gap: 8px;
  background: transparent;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  overflow: visible;
}

.ax-root .ax-storefront .ax-prod-card:hover {
  border-color: transparent;
  box-shadow: none;
}

.ax-root .ax-storefront .ax-prod-well {
  height: auto;
  aspect-ratio: 1 / 1;
  border-radius: 16px;
  background: var(--ax-tile);
  cursor: pointer;
}

.ax-root .ax-prod-card .ax-prod-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ax-root .ax-prod-badge {
  inset-block-start: 8px;
  inset-inline-start: 8px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.94);
  color: var(--ax-ink);
  font-size: 11px;
}

.ax-root .ax-fav-btn {
  inset-block-start: 0;
  inset-inline-end: 0;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 0;
  background: transparent;
  opacity: 1;
  font-size: 15px;
}

.ax-root .ax-fav-btn:hover {
  background: transparent;
}

.ax-root .ax-fav-ic {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.92);
  color: var(--ax-ink-secondary);
}

.ax-root .ax-fav-btn.is-fav .ax-fav-ic {
  color: var(--ax-accent);
}

.ax-root .ax-prod-add {
  position: absolute;
  inset-block-end: 8px;
  inset-inline-end: 8px;
  z-index: 3;
  display: flex;
  align-items: center;
}

.ax-root .ax-prod-add.is-stepper {
  inset-inline-start: 8px;
  justify-content: space-between;
  border-radius: 14px;
  background: var(--ax-primary);
  color: #FFFFFF;
  box-shadow: 0 6px 16px -6px rgba(17, 19, 24, 0.5);
}

.ax-root .ax-prod-plus,
.ax-root .ax-prod-step {
  width: 44px;
  height: 44px;
  min-width: 44px;
  padding: 0;
  border: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 24px;
  font-weight: 500;
  line-height: 1;
}

.ax-root .ax-prod-plus {
  border-radius: 14px;
  background: #FFFFFF;
  color: var(--ax-ink);
  box-shadow: 0 2px 10px rgba(17, 19, 24, 0.18);
  transition: background 0.15s ease, color 0.15s ease;
}

.ax-root .ax-prod-plus:hover:not(:disabled) {
  background: var(--ax-accent);
  color: #FFFFFF;
}

.ax-root .ax-prod-plus:disabled,
.ax-root .ax-prod-step:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ax-root .ax-prod-step {
  background: transparent;
  color: #FFFFFF;
}

.ax-root .ax-prod-qty {
  flex: 1 1 auto;
  text-align: center;
  font-size: 15px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ax-root .ax-prod-body {
  cursor: default;
  gap: 2px;
  padding-inline: 2px;
}

.ax-root .ax-prod-price {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 6px;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--ax-ink);
  font-variant-numeric: tabular-nums;
}

.ax-root .ax-prod-unit {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--ax-muted);
}

.ax-root .ax-storefront .ax-prod-title {
  min-height: calc(2 * 1.35em);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: 0;
  -webkit-line-clamp: 2;
  color: var(--ax-ink);
}

[dir="rtl"] .ax-root .ax-storefront .ax-prod-title,
.ax-root[dir="rtl"] .ax-storefront .ax-prod-title {
  line-height: 1.5;
  min-height: calc(2 * 1.5em);
}

.ax-root .ax-prod-open {
  display: inline;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.ax-root .ax-prod-open::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 1;
}

.ax-root .ax-prod-open:focus-visible {
  outline: none;
}

.ax-root .ax-prod-card:has(.ax-prod-open:focus-visible) .ax-prod-well {
  outline: 2px solid var(--ax-ink);
  outline-offset: 2px;
}

.ax-root .ax-prod-meta {
  min-height: 0;
  font-size: 12px;
  white-space: normal;
}

.ax-root .ax-prod-meta.is-out {
  color: var(--ax-danger-ink);
  font-weight: 600;
}

.ax-root .ax-prod-add,
.ax-root .ax-fav-btn,
.ax-root .ax-prod-badge {
  z-index: 3;
}

/* Sticky cart bar: carbon surface, count badge, free-delivery hint + progress line inside */
.ax-root .ax-sticky-cart-dock,
.ax-root .ax-storefront.is-mobile-frame .ax-sticky-cart-dock {
  position: sticky;
  bottom: calc(var(--bottom-nav-h, 0px) + 12px + env(safe-area-inset-bottom, 0px));
  z-index: 20;
  margin: 0;
}

.ax-root .ax-sf-cartbar {
  position: relative;
  height: auto;
  min-height: 56px;
  padding: 8px 16px;
  gap: 18px;
  overflow: hidden;
  border: 0;
  border-radius: 16px;
  background: var(--ax-primary);
  color: #FFFFFF;
  text-align: start;
  box-shadow: 0 10px 24px -8px rgba(17, 19, 24, 0.55);
}

.ax-root .ax-sf-cartbar:hover {
  background: var(--ax-primary-hover);
  border-color: transparent;
}

.ax-root .ax-sf-cart-ic {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
}

.ax-root .ax-sf-cart-count {
  position: absolute;
  inset-block-start: -7px;
  inset-inline-end: -9px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--ax-accent);
  color: var(--ax-ink);
  font-size: 11px;
  font-weight: 800;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.ax-root .ax-sf-cart-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.ax-root .ax-sf-cart-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
}

.ax-root .ax-sf-cart-hint {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  color: rgba(255, 255, 255, 0.82);
  overflow-wrap: anywhere;
}

.ax-root .ax-sf-cartbar .ax-cart-pill-right {
  flex: 0 0 auto;
  padding: 0;
  background: transparent;
  font-size: 16px;
  font-weight: 800;
}

.ax-root .ax-sf-cart-progress {
  position: absolute;
  inset-inline: 0;
  inset-block-end: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.18);
}

.ax-root .ax-sf-cart-progress > span {
  display: block;
  height: 100%;
  background: var(--ax-accent);
  transition: width 0.22s ease;
}

/* Category chips: one scrollable row at every width (never wrap to a second row) */
.ax-root .ax-cat-bar {
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  overscroll-behavior-x: contain;
}

.ax-root .ax-cat-bar::-webkit-scrollbar {
  display: none;
}

/* Desktop cart rail: palette-locked accents, 2-line item names */
.ax-root .ax-cart-rail .ax-eta-pill {
  background: var(--ax-accent-soft);
  color: var(--ax-accent-ink);
  border-color: rgba(255, 51, 95, 0.25);
}

.ax-root .ax-rail-progress-fill {
  background: var(--ax-accent);
}

.ax-root .ax-cart-rail-item-name {
  white-space: normal;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: clip;
  overflow-wrap: anywhere;
}

/* Section header: title + count, one reset action (no duplicate pills) */
.ax-root .ax-clear-all-btn {
  min-height: 44px;
  padding-inline: 4px;
  color: var(--ax-accent-ink);
  font-size: 14px;
  font-weight: 600;
}

.ax-root .ax-count-muted {
  font-variant-numeric: tabular-nums;
}

/* 2G Lite: one compact surface + hairline rows, product list as flat rows */
.ax-root .ax-lite-panel {
  gap: 0;
  padding: 4px 16px;
  background: var(--ax-tile);
  border-radius: 16px;
}

.ax-root .ax-lite-badge-row {
  padding-block: 10px;
}

.ax-root .ax-lite-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-block: 8px;
  border-top: 1px solid var(--ax-border);
}

.ax-root .ax-lite-row .ax-lite-card-title {
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
  color: var(--ax-ink);
}

.ax-root .ax-lite-row button {
  flex: 0 0 auto;
  min-height: 44px;
  padding-inline: 14px;
  border-radius: 12px;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
}

.ax-root .ax-lite-row .ax-btn-primary-sm {
  background: var(--ax-primary);
  border-color: var(--ax-primary);
  color: #FFFFFF;
  box-shadow: none;
}

.ax-root .ax-lite-products-grid {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.ax-root .ax-lite-prod-card {
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border: 0;
  border-bottom: 1px solid var(--ax-border-subtle);
  border-radius: 0;
  background: transparent;
}

.ax-root .ax-lite-prod-main {
  flex: 1 1 auto;
  min-width: 0;
}

.ax-root .ax-lite-prod-cta {
  flex: 0 0 140px;
}

.ax-root .ax-lite-prod-cta .stepper-pill {
  height: 44px;
  min-height: 44px;
  border-radius: 12px;
  font-size: 14px;
}

.ax-root .ax-lite-prod-cta .stepper-pill--active .stepper-btn {
  width: 40px;
  height: 40px;
  min-width: 40px;
  min-height: 40px;
  font-size: 20px;
}

/* Phones & small tablets */
@media (max-width: 860px) {
  .ax-root .ax-storefront .ax-sf-bar {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "loc orders"
      "search filters";
  }
  .ax-root .ax-storefront,
  .ax-root .ax-scroll-content {
    gap: 12px;
  }
}

@media (max-width: 768px) {
  .ax-root .ax-cat-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 8px;
    margin-inline: -16px;
    padding: 2px 16px;
    scroll-padding-inline: 16px;
    scroll-snap-type: x proximity;
    overscroll-behavior-x: contain;
  }
  .ax-root .ax-storefront.is-mobile-frame .ax-cat-bar {
    margin-inline: -14px;
    padding-inline: 14px;
  }
}

@media (max-width: 640px) {
  .ax-root .ax-sf-filters > summary,
  .ax-root .ax-sf-orders {
    width: 44px;
    padding-inline: 0;
  }
  .ax-root .ax-sf-label {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .ax-root .ax-sf-orders .ax-orders-badge {
    position: absolute;
    inset-block-start: -6px;
    inset-inline-end: -6px;
    min-width: 20px;
    background: var(--ax-accent);
    border: 2px solid var(--ax-canvas);
    color: var(--ax-ink);
  }
  .ax-root .ax-sf-orders .ax-orders-badge.is-live {
    background: var(--ax-accent);
    color: var(--ax-ink);
  }
  .ax-root .ax-quick-filter-panel {
    inset-inline: 0;
  }
  .ax-root .ax-filter-chip {
    min-height: 44px;
    padding-inline: 14px;
  }
  .ax-root .ax-util-btn,
  .ax-root .ax-qf-network-row .ax-util-btn {
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ax-root .ax-prod-plus,
  .ax-root .ax-sf-cart-progress > span {
    transition: none;
  }
}
/* product sheet */
.ax-root .ax-ps-body,
.modal-backdrop .ax-ps .ax-ps-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  padding-block-end: 8px;
}

.modal-backdrop .ax-ps .ax-ps-media {
  aspect-ratio: 16 / 10;
  max-height: 260px;
  width: 100%;
  border-radius: 16px;
  overflow: hidden;
  background: var(--ax-tile, #F3F4F7);
}

.modal-backdrop .ax-ps .ax-ps-media img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.modal-backdrop .ax-ps .ax-ps-price-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 8px;
}

.modal-backdrop .ax-ps .ax-ps-price {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: var(--ink, #111318);
}

.modal-backdrop .ax-ps .ax-ps-unit {
  font-size: 14px;
  color: var(--muted, #666C7A);
}

.modal-backdrop .ax-ps .ax-ps-badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-inline-start: auto;
  align-self: center;
}

.modal-backdrop .ax-ps .ax-ps-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--muted, #666C7A);
}

.modal-backdrop .ax-ps .ax-ps-specs {
  margin: 0;
  border-top: 1px solid var(--line-subtle, #EEF0F4);
}

.modal-backdrop .ax-ps .ax-ps-spec {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line-subtle, #EEF0F4);
  font-size: 14px;
  line-height: 1.4;
}

.modal-backdrop .ax-ps .ax-ps-spec:last-child {
  border-bottom: 0;
}

.modal-backdrop .ax-ps .ax-ps-spec dt {
  margin: 0;
  flex-shrink: 0;
  color: var(--muted, #666C7A);
}

.modal-backdrop .ax-ps .ax-ps-spec dd {
  margin: 0;
  text-align: end;
  font-weight: 500;
  color: var(--ink, #111318);
  overflow-wrap: anywhere;
}

.modal-backdrop .ax-ps .ax-ps-spec dd.is-ltr {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 13px;
  unicode-bidi: isolate;
}

.modal-backdrop .ax-ps .ax-ps-foot {
  display: flex;
  align-items: center;
  gap: 12px;
}

.modal-backdrop .ax-ps .ax-ps-stepper {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  background: var(--chip-bg, #EEF0F5);
  border-radius: 12px;
}

.modal-backdrop .ax-ps .ax-ps-step {
  width: 44px;
  height: 48px;
  border: 0;
  background: transparent;
  color: var(--ink, #111318);
  font-size: 22px;
  font-weight: 500;
  line-height: 1;
  border-radius: 12px;
  cursor: pointer;
  touch-action: manipulation;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.modal-backdrop .ax-ps .ax-ps-step:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.modal-backdrop .ax-ps .ax-ps-qty {
  min-width: 28px;
  text-align: center;
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.modal-backdrop .ax-ps .ax-ps-cta {
  flex: 1 1 auto;
  width: 100%;
  min-height: 48px;
  padding: 8px 16px;
  border-radius: 12px;
  border: 1px solid var(--brand-accent, #FF335F);
  background: var(--brand-accent, #FF335F);
  color: #FFFFFF;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  touch-action: manipulation;
}

.modal-backdrop .ax-ps .ax-ps-foot .ax-ps-cta {
  width: auto;
  min-width: 0;
}

.modal-backdrop .ax-ps .ax-ps-cta:hover:not(:disabled) {
  background: var(--brand-accent-hover, #E6244F);
  border-color: var(--brand-accent-hover, #E6244F);
}

.modal-backdrop .ax-ps .ax-ps-cta:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
/* === /storefront 2026 === */
`;
