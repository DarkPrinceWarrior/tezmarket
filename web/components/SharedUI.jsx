import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { formatAfn, toPersianDigits } from '../api.js';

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

function toPlainText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toPlainText).join('');
  if (isValidElement(node)) return toPlainText(node.props?.children);
  return '';
}

function parseOptionChildren(nodes) {
  const list = [];
  Children.forEach(nodes, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment || child.type === 'optgroup') {
      list.push(...parseOptionChildren(child.props?.children));
      return;
    }
    if (child.type === 'option') {
      const rawValue =
        child.props.value !== undefined
          ? child.props.value
          : toPlainText(child.props.children);
      const labelNode =
        child.props.label !== undefined ? child.props.label : child.props.children;
      list.push({
        value: String(rawValue ?? ''),
        label: labelNode,
        badge: child.props['data-badge'] || undefined,
        disabled: Boolean(child.props.disabled),
      });
    }
  });
  return list;
}

function findEnabledOptionIndex(list, start, direction) {
  if (!list.length) return -1;
  let idx = Math.max(0, Math.min(list.length - 1, start));
  while (idx >= 0 && idx < list.length) {
    if (!list[idx].disabled) return idx;
    idx += direction;
  }
  return -1;
}

export function dismissDetailsPopup(root) {
  if (!root || !root.ownerDocument) return () => {};
  const owner = root.ownerDocument;

  function popupContains(target) {
    if (!root || !target) return false;
    if (root.contains(target)) return true;
    const controls = root.querySelectorAll('[aria-controls]');
    for (const control of controls) {
      const ids = (control.getAttribute('aria-controls') || '').split(/\s+/).filter(Boolean);
      for (const id of ids) {
        if (owner.getElementById(id)?.contains(target)) return true;
      }
    }
    return false;
  }

  function handleOutside(event) {
    if (root.open && !popupContains(event.target)) {
      root.open = false;
    }
  }

  function handleEscape(event) {
    if (!root.open || event.key !== 'Escape' || event.defaultPrevented) return;
    if (
      root.querySelector(
        '[aria-haspopup="listbox"][aria-expanded="true"], [role="combobox"][aria-expanded="true"]'
      )
    ) {
      return;
    }
    const restoreFocus = popupContains(event.target);
    root.open = false;
    if (restoreFocus) {
      event.preventDefault();
      root.querySelector('summary')?.focus({ preventScroll: true });
    }
  }

  owner.addEventListener('pointerdown', handleOutside, true);
  owner.addEventListener('mousedown', handleOutside, true);
  owner.addEventListener('focusin', handleOutside);
  owner.addEventListener('keydown', handleEscape);
  return () => {
    owner.removeEventListener('pointerdown', handleOutside, true);
    owner.removeEventListener('mousedown', handleOutside, true);
    owner.removeEventListener('focusin', handleOutside);
    owner.removeEventListener('keydown', handleEscape);
  };
}

export function DropdownSelect({
  value,
  onChange,
  onValueChange,
  options,
  children,
  placeholder = '—',
  ariaLabel,
  title,
  id,
  disabled = false,
  align = 'start',
  size = 'md',
  className = '',
  name,
  style,
  'aria-label': ariaLabelAttr,
  'data-testid': dataTestId,
}) {
  const listboxId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef([]);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState(null);

  const resolvedAriaLabel = ariaLabel || ariaLabelAttr;

  const parsedOptions = useMemo(() => {
    if (Array.isArray(options)) {
      return options.map((opt) => {
        if (Array.isArray(opt)) {
          const [val, lbl, optDisabled] = opt;
          return {
            value: String(val ?? ''),
            label: lbl ?? String(val ?? ''),
            disabled: Boolean(optDisabled),
          };
        }
        if (opt !== null && typeof opt === 'object') {
          const rawVal = opt.value !== undefined ? opt.value : opt.id;
          return {
            value: String(rawVal ?? ''),
            label: opt.label !== undefined ? opt.label : String(rawVal ?? ''),
            badge: opt.badge,
            disabled: Boolean(opt.disabled),
          };
        }
        return {
          value: String(opt ?? ''),
          label: String(opt ?? ''),
          disabled: false,
        };
      });
    }
    return parseOptionChildren(children);
  }, [options, children]);

  const strValue = String(value ?? '');
  const selectedIndex = parsedOptions.findIndex((opt) => opt.value === strValue);
  const selectedOption = selectedIndex >= 0 ? parsedOptions[selectedIndex] : null;
  const hasMatchingOption = selectedIndex >= 0;

  const computeMenuCoords = useCallback(() => {
    const anchor = triggerRef.current || rootRef.current;
    if (
      !anchor ||
      typeof anchor.getBoundingClientRect !== 'function' ||
      typeof window === 'undefined'
    ) {
      return null;
    }

    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const margin = 10;
    const gap = 6;

    const dirAttr =
      anchor.closest?.('[dir]')?.getAttribute('dir') ||
      (typeof document !== 'undefined' ? document.documentElement?.dir : '') ||
      'ltr';
    const isRtl = dirAttr === 'rtl';

    const maxViewportWidth = Math.max(160, vw - margin * 2);
    const minWidth = Math.min(maxViewportWidth, Math.max(Math.round(rect.width), 200));
    const maxWidth = Math.min(maxViewportWidth, Math.max(Math.round(rect.width), 360));

    const measuredWidth = menuRef.current?.offsetWidth || 0;
    const measuredHeight = menuRef.current?.offsetHeight || 0;
    const effectiveWidth = Math.min(
      maxWidth,
      Math.max(minWidth, measuredWidth > 0 ? measuredWidth : minWidth)
    );
    const estHeight =
      measuredHeight > 0
        ? Math.min(300, measuredHeight)
        : Math.min(300, Math.max(52, parsedOptions.length * 38 + 12));
    const spaceBelow = vh - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openAbove = spaceBelow < Math.min(estHeight, 180) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      110,
      Math.min(300, Math.floor(openAbove ? spaceAbove : spaceBelow))
    );

    const anchorRight = (!isRtl && align === 'end') || (isRtl && align !== 'end');
    const rawLeft = anchorRight ? rect.right - effectiveWidth : rect.left;
    const clampedLeft = Math.max(
      margin,
      Math.min(rawLeft, vw - effectiveWidth - margin)
    );
    const left = Math.round(clampedLeft);
    const right = 'auto';
    const offscreen = rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw;

    return {
      position: 'fixed',
      zIndex: 1200,
      insetInlineStart: 'auto',
      insetInlineEnd: 'auto',
      left,
      right,
      top: openAbove ? 'auto' : Math.round(Math.max(margin, rect.bottom + gap)),
      bottom: openAbove ? Math.round(Math.max(margin, vh - rect.top + gap)) : 'auto',
      minWidth,
      maxWidth,
      maxHeight,
      dir: isRtl ? 'rtl' : 'ltr',
      offscreen,
    };
  }, [align, parsedOptions.length]);

  const commitSelection = (nextVal, restoreTriggerFocus = false) => {
    const normalized = String(nextVal ?? '');
    const syntheticEvent = {
      target: { value: normalized, name },
      currentTarget: { value: normalized, name },
      value: normalized,
    };
    if (typeof onChange === 'function') {
      onChange(syntheticEvent);
    }
    if (typeof onValueChange === 'function') {
      onValueChange(normalized);
    }
    setOpen(false);
    if (restoreTriggerFocus) {
      triggerRef.current?.focus?.({ preventScroll: true });
    }
  };

  const openMenu = (preferredDirection = 1) => {
    if (disabled || parsedOptions.length === 0) return;
    let initialIdx = selectedIndex;
    if (initialIdx < 0 || parsedOptions[initialIdx]?.disabled) {
      initialIdx =
        preferredDirection >= 0
          ? findEnabledOptionIndex(parsedOptions, 0, 1)
          : findEnabledOptionIndex(parsedOptions, parsedOptions.length - 1, -1);
    }
    setActiveIndex(initialIdx >= 0 ? initialIdx : 0);
    setMenuPosition(computeMenuCoords());
    setOpen(true);
  };

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !document.addEventListener) {
      return undefined;
    }

    const syncPosition = () => {
      const next = computeMenuCoords();
      if (!next) return;
      if (next.offscreen) {
        setOpen(false);
        return;
      }
      setMenuPosition(next);
    };

    const handleScroll = (event) => {
      const target = event?.target;
      if (target && (target === menuRef.current || menuRef.current?.contains(target))) {
        return;
      }
      setOpen(false);
    };

    const handleResize = () => {
      setOpen(false);
    };

    const handleOutside = (event) => {
      const target = event.target;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleDocumentKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus?.({ preventScroll: true });
      }
    };

    syncPosition();
    const rafId =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => syncPosition())
        : null;

    window.addEventListener?.('resize', handleResize);
    document.addEventListener('scroll', handleScroll, true);
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, true);
    document.addEventListener('keydown', handleDocumentKeyDown, true);
    return () => {
      if (rafId !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener?.('resize', handleResize);
      document.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
      document.removeEventListener('keydown', handleDocumentKeyDown, true);
    };
  }, [open, computeMenuCoords]);

  useEffect(() => {
    if (!open) return;
    const menuEl = menuRef.current;
    const activeBtn = optionRefs.current[activeIndex];
    if (menuEl && activeBtn && typeof menuEl.scrollTop === 'number') {
      const btnTop = activeBtn.offsetTop;
      const btnBottom = btnTop + activeBtn.offsetHeight;
      if (btnTop < menuEl.scrollTop) {
        menuEl.scrollTop = btnTop;
      } else if (btnBottom > menuEl.scrollTop + menuEl.clientHeight) {
        menuEl.scrollTop = btnBottom - menuEl.clientHeight;
      }
    }
  }, [open, activeIndex]);

  const handleKeyDown = (event) => {
    if (disabled) return;

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus?.({ preventScroll: true });
      return;
    }

    if (event.key === 'Tab' && open) {
      setOpen(false);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const dir = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        openMenu(dir);
        return;
      }
      setActiveIndex((prev) => {
        const candidate = Math.max(0, Math.min(parsedOptions.length - 1, prev + dir));
        const nextIdx = findEnabledOptionIndex(parsedOptions, candidate, dir);
        if (nextIdx >= 0) {
          optionRefs.current[nextIdx]?.focus?.({ preventScroll: true });
          return nextIdx;
        }
        return prev;
      });
      return;
    }

    if (event.key === 'Home' && open && parsedOptions.length > 0) {
      event.preventDefault();
      const firstIdx = findEnabledOptionIndex(parsedOptions, 0, 1);
      if (firstIdx >= 0) {
        setActiveIndex(firstIdx);
        optionRefs.current[firstIdx]?.focus?.({ preventScroll: true });
      }
      return;
    }

    if (event.key === 'End' && open && parsedOptions.length > 0) {
      event.preventDefault();
      const lastIdx = findEnabledOptionIndex(parsedOptions, parsedOptions.length - 1, -1);
      if (lastIdx >= 0) {
        setActiveIndex(lastIdx);
        optionRefs.current[lastIdx]?.focus?.({ preventScroll: true });
      }
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openMenu(1);
      } else {
        const activeOpt = parsedOptions[activeIndex];
        if (activeOpt && !activeOpt.disabled) {
          commitSelection(activeOpt.value, true);
        }
      }
    }
  };

  const sizeClass = size === 'sm' ? 'ui-select--sm' : 'ui-select--md';
  const triggerHeight = size === 'sm' ? 36 : 38;
  const canPortal = typeof document !== 'undefined' && Boolean(document.body);

  const menuDir = menuPosition?.dir;
  const menuStyle = menuPosition
    ? {
        position: menuPosition.position,
        zIndex: menuPosition.zIndex,
        insetInlineStart: menuPosition.insetInlineStart,
        insetInlineEnd: menuPosition.insetInlineEnd,
        left: menuPosition.left,
        right: menuPosition.right,
        top: menuPosition.top,
        bottom: menuPosition.bottom,
        minWidth: menuPosition.minWidth,
        maxWidth: menuPosition.maxWidth,
        maxHeight: menuPosition.maxHeight,
      }
    : { position: 'fixed', zIndex: 1200 };

  const menuElement = open ? (
    <div
      id={listboxId}
      ref={menuRef}
      role="listbox"
      dir={menuDir}
      aria-label={resolvedAriaLabel}
      className={`ui-select-menu ${align === 'end' ? 'ui-select-menu--end' : ''}`.trim()}
      style={menuStyle}
      onKeyDown={handleKeyDown}
    >
      {parsedOptions.map((opt, idx) => {
        const isSelected = opt.value === strValue;
        const isActive = idx === activeIndex;
        return (
          <button
            key={`${opt.value}-${idx}`}
            ref={(el) => {
              optionRefs.current[idx] = el;
            }}
            type="button"
            role="option"
            aria-selected={isSelected}
            disabled={opt.disabled}
            className={`ui-select-option ${isSelected ? 'is-selected' : ''} ${isActive ? 'is-active' : ''} ${opt.disabled ? 'is-disabled' : ''}`.trim()}
            onMouseEnter={() => {
              if (!opt.disabled) setActiveIndex(idx);
            }}
            onClick={() => {
              if (!opt.disabled) commitSelection(opt.value, true);
            }}
          >
            <span
              className="ui-select-option-content"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
                flex: 1,
              }}
            >
              <span
                className="ui-select-option-label"
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {opt.label}
              </span>
              {opt.badge && (
                <span
                  className="ui-select-option-badge"
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: 'var(--muted)',
                    background: 'var(--surface-subtle, #F3F4F7)',
                    padding: '1px 6px',
                    borderRadius: 5,
                    flexShrink: 0,
                  }}
                >
                  {opt.badge}
                </span>
              )}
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
  ) : null;

  return (
    <div
      ref={rootRef}
      className={`ui-select ${sizeClass} ${open ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
      style={{
        ...(open ? { zIndex: 260 } : undefined),
        ...style,
      }}
      data-testid={dataTestId}
    >
      <select
        className="sr-only"
        style={SR_ONLY_SELECT_STYLE}
        id={id}
        name={name}
        aria-label={resolvedAriaLabel}
        value={strValue}
        disabled={disabled}
        tabIndex={-1}
        onChange={(e) => commitSelection(e.target.value, false)}
      >
        {!hasMatchingOption && (
          <option value={strValue}>{toPlainText(placeholder)}</option>
        )}
        {parsedOptions.map((opt, idx) => (
          <option key={`${opt.value}-${idx}`} value={opt.value} disabled={opt.disabled}>
            {toPlainText(opt.label)}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className={`ui-select-trigger ${!selectedOption ? 'is-placeholder' : ''}`.trim()}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={resolvedAriaLabel}
        title={title || (selectedOption ? toPlainText(selectedOption.label) : undefined)}
        style={{ minHeight: triggerHeight, height: size === 'sm' ? 36 : undefined }}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            openMenu(1);
          }
        }}
        onKeyDown={handleKeyDown}
      >
        <span
          className="ui-select-value"
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
          }}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className="ui-select-chevron"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={open ? { transform: 'rotate(180deg)' } : undefined}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (canPortal ? createPortal(menuElement, document.body) : menuElement)}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  dir,
  wide = false,
  className = '',
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      dir={dir}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={`modal modal-card ${wide ? 'modal--wide modal-card--wide' : ''} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : 'Dialog'}
      >
        {(title || subtitle || onClose) && (
          <header className="modal-head modal-header">
            <div className="modal-titles">
              {title && (
                <h2 id={titleId} className="modal-title">
                  {title}
                </h2>
              )}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                className="icon-button modal-close"
                onClick={onClose}
                aria-label="Close"
              >
                <svg
                  width="18"
                  height="18"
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
            )}
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-actions">{footer}</footer>}
      </div>
    </div>
  );
}

const TONE_MAP = {
  emerald: 'emerald',
  active: 'emerald',
  success: 'emerald',
  pomegranate: 'pomegranate',
  coral: 'pomegranate',
  danger: 'danger',
  urgent: 'danger',
  error: 'danger',
  saffron: 'saffron',
  warning: 'saffron',
  attention: 'saffron',
  sky: 'sky',
  cobalt: 'sky',
  info: 'sky',
  violet: 'violet',
  neutral: 'neutral',
};

const STATUS_CLASS_MAP = {
  emerald: 'status-active',
  pomegranate: 'status-urgent',
  danger: 'status-urgent',
  saffron: 'status-attention',
  sky: 'status-sky',
  violet: 'status-sky',
  neutral: 'status-neutral',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  const safeTone = TONE_MAP[tone] || 'neutral';
  const statusCls = STATUS_CLASS_MAP[safeTone] || 'status-neutral';
  return (
    <span className={`status-badge badge badge--${safeTone} ${statusCls} ${className}`.trim()}>
      {children}
    </span>
  );
}

export function StepperPill({
  count = 0,
  priceAfn = 0,
  unitLabel,
  onAdd,
  onInc,
  onDec,
  lang = 'ru',
  disabled = false,
  compact = false,
  qtyOnly = false,
}) {
  const isRtlDigits = lang === 'fa' || lang === 'ps';
  const bidiDir = isRtlDigits ? 'rtl' : 'ltr';
  const countLabel = isRtlDigits ? toPersianDigits(count) : String(count);

  if (count <= 0) {
    return (
      <button
        type="button"
        className={`stepper-pill tabular ${compact ? 'stepper-pill--compact' : ''}`.trim()}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled && onAdd) onAdd();
        }}
        disabled={disabled}
      >
        <span className="stepper-plus" aria-hidden="true">
          +
        </span>
        <span className="stepper-price tabular">
          <bdi dir={bidiDir}>{formatAfn(priceAfn, lang)}</bdi>
        </span>
        {unitLabel && <span className="stepper-unit">/ {unitLabel}</span>}
      </button>
    );
  }

  return (
    <div
      className={`stepper-pill stepper-pill--active tabular ${compact ? 'stepper-pill--compact' : ''}`.trim()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="stepper-btn"
        aria-label="Decrease"
        onClick={() => !disabled && onDec && onDec()}
        disabled={disabled}
      >
        −
      </button>
      <span className="stepper-total tabular">
        {qtyOnly || compact ? (
          <bdi dir={bidiDir}>{countLabel}</bdi>
        ) : (
          <>
            <bdi dir={bidiDir}>{formatAfn(Number(priceAfn) * Number(count), lang)}</bdi>
            {' · '}
            <bdi dir={bidiDir}>{countLabel}</bdi>
          </>
        )}
      </span>
      <button
        type="button"
        className="stepper-btn"
        aria-label="Increase"
        onClick={() => !disabled && onInc && onInc()}
        disabled={disabled}
      >
        +
      </button>
    </div>
  );
}

export function EmptyState({ title, subtitle, action, compact = false }) {
  return (
    <div className={`empty-state ${compact ? 'compact' : ''}`.trim()}>
      {title && <h3 className="empty-state-title">{title}</h3>}
      {subtitle && <p className="empty-state-subtitle">{subtitle}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

export function QuickFilters({
  label = 'Фильтры',
  active = false,
  activeCount = 0,
  children,
  className = '',
}) {
  const panelId = useId();
  const rootRef = useRef(null);
  const isActive = Boolean(active || Number(activeCount) > 0);

  useEffect(() => dismissDetailsPopup(rootRef.current), []);

  return (
    <details ref={rootRef} className={`task-quick-filters ${className}`.trim()}>
      <summary aria-controls={panelId}>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
        <span>{label}</span>
        {Number(activeCount) > 0 ? (
          <span className="count-pill tabular">{activeCount}</span>
        ) : isActive ? (
          <span className="active-filter-dot" aria-hidden="true" />
        ) : null}
      </summary>
      <div id={panelId} className="task-quick-panel">
        {children}
      </div>
    </details>
  );
}

export function MetricLedger({ items = [], className = '' }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className={`metric-ledger ${className}`.trim()}>
      {items.map((item, idx) => {
        const key = item.key || item.label || idx;
        const inner = (
          <>
            {item.icon && <div className="metric-cell-top">{item.icon}</div>}
            <strong className="tabular">{item.value}</strong>
            <div className="metric-cell-bottom">
              <span>{item.label}</span>
              {item.sub ? (
                <span className="muted tabular">{item.sub}</span>
              ) : typeof item.onClick === 'function' ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="lucide-arrow-up-right"
                  aria-hidden="true"
                >
                  <path d="M7 17 17 7M7 7h10v10" />
                </svg>
              ) : null}
            </div>
          </>
        );

        if (typeof item.onClick === 'function') {
          return (
            <button
              key={key}
              type="button"
              className="metric-cell"
              onClick={item.onClick}
            >
              {inner}
            </button>
          );
        }

        return (
          <div key={key} className="metric-cell">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

export function DataPanel({
  title,
  count,
  search,
  onSearch,
  searchPlaceholder = '',
  filters,
  actions,
  children,
  className = '',
}) {
  const hasToolbar = Boolean(
    title ||
      (count !== undefined && count !== null) ||
      typeof onSearch === 'function' ||
      filters ||
      actions
  );

  return (
    <section className={`data-panel ${className}`.trim()}>
      {hasToolbar && (
        <div className="data-toolbar">
          <div className="toolbar-title">
            {title && <strong>{title}</strong>}
            {count !== undefined && count !== null && (
              <span className="tabular">{count}</span>
            )}
          </div>
          <div className="toolbar-actions">
            {typeof onSearch === 'function' && (
              <label className="search-box">
                <svg
                  width="15"
                  height="15"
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
                <input
                  type="search"
                  value={search ?? ''}
                  onChange={(e) => onSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                />
              </label>
            )}
            {filters}
            {actions}
          </div>
        </div>
      )}
      <div className="table-scroll">{children}</div>
    </section>
  );
}
