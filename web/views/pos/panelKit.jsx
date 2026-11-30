import { useEffect, useState } from 'react';
import { DropdownSelect, PageHeader, Segmented } from '../../components/SharedUI.jsx';

/**
 * Shared chrome for the POS back-office panels (transfers, nasiya, pharmacy,
 * express pick, courier). One header, one filter row, one phone breakpoint —
 * so the five screens cannot drift apart. Styles: block `mobile:m-pos-panels`.
 */

const PHONE_QUERY = '(max-width: 768px)';

export function useIsPhone() {
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(PHONE_QUERY).matches
      : false;
  const [phone, setPhone] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(PHONE_QUERY);
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

export function SearchIcon() {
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

function RefreshIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

/** Title + icon refresh + at most one primary action. */
export function PanelHeader({ title, onRefresh, refreshing, refreshLabel, primary, hideTitleOnPhone = false }) {
  return (
    <PageHeader
      className={`pos-panel-header${hideTitleOnPhone ? ' pos-panel-header--notitle' : ''}`}
      title={title}
      actions={
        <>
          {onRefresh ? (
            <button
              type="button"
              className="icon-button pos-refresh"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={refreshLabel}
              title={refreshLabel}
            >
              <RefreshIcon />
            </button>
          ) : null}
          {primary ? (
            <button
              type="button"
              className="button primary pos-primary"
              onClick={primary.onClick}
              disabled={primary.disabled}
            >
              {primary.label}
            </button>
          ) : null}
        </>
      }
    />
  );
}

/** Search + segmented filter as one compact block (no outer box). */
export function PanelFilters({
  search,
  onSearch,
  placeholder,
  options,
  value,
  onChange,
  ariaLabel,
  onSubmit,
  select,
}) {
  const Tag = onSubmit ? 'form' : 'div';
  return (
    <div className="pos-filters">
      {onSearch ? (
        <Tag
          className="pos-search"
          onSubmit={
            onSubmit
              ? (e) => {
                  e.preventDefault();
                  onSubmit();
                }
              : undefined
          }
        >
          <SearchIcon />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
        </Tag>
      ) : null}
      {select ? (
        <DropdownSelect
          ariaLabel={ariaLabel}
          value={value}
          options={select}
          onChange={(e) => onChange(String(e?.target?.value ?? e?.value ?? ''))}
        />
      ) : options && options.length > 1 ? (
        <Segmented options={options} value={value} onChange={onChange} ariaLabel={ariaLabel} />
      ) : null}
    </div>
  );
}

/** Dismissible one-line message. */
export function Feedback({ feedback, onClose, closeLabel }) {
  if (!feedback) return null;
  return (
    <div
      className={`notice pos-feedback ${feedback.tone === 'error' ? 'error' : 'success'}`}
      role={feedback.tone === 'error' ? 'alert' : 'status'}
    >
      <span>{feedback.text}</span>
      <button type="button" className="icon-button" onClick={onClose} aria-label={closeLabel}>
        ×
      </button>
    </div>
  );
}

/** Left-to-right mono token (codes, phones, batch numbers) inside any direction. */
export function Mono({ children }) {
  return (
    <span dir="ltr" className="pos-mono">
      {children}
    </span>
  );
}
