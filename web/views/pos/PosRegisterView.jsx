import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  apiFetch,
  formatAfn,
  normalizeDigits,
  offlinePosQueue,
  pickLocalized,
  toPersianDigits,
} from '../../api.js';
import {
  Badge,
  DataCard,
  DataCardList,
  DropdownSelect,
  EmptyState,
  Modal,
  PageHeader,
  Segmented,
  dismissDetailsPopup,
} from '../../components/SharedUI.jsx';
import { ScannerDock, buildScannerPresets } from './ScannerDock.jsx';
import {
  ThermalReceiptModal,
  getReceiptPaymentStatus,
} from './ThermalReceiptModal.jsx';
import { createPosT } from './posLocale.js';
import { playScannerBeep } from './sound.js';

const MONO_FONT = "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function newUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function calcLineUnitPrice(product, saleUnit) {
  const base = Number(product.price_afn || 0);
  const blisters = Math.max(1, Number(product.blisters_per_pack || 1));
  if (saleUnit === 'seer') return Math.round(base * 7.0 * 100) / 100;
  if (saleUnit === 'blister') return Math.round((base / blisters) * 100) / 100;
  return base;
}

function formatTrimmedQty(value, lang = 'ru') {
  const num = Number(Number(value || 0).toFixed(2));
  const raw = String(num);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(raw) : raw;
}

const PHONE_QUERY = '(max-width: 699px)';

function useMediaQuery(query) {
  const read = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function ChevronUpIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="m4 10 4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" strokeLinecap="round" />
    </svg>
  );
}

function ChevronDownIcon({ className = '' }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BarcodeMenuIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      style={{ flexShrink: 0, color: 'var(--muted, #666C7A)' }}
    >
      <path d="M2.5 3.5v9M5.2 3.5v9M8 3.5v9M10.8 3.5v9M13.5 3.5v9" strokeLinecap="round" />
    </svg>
  );
}

function SoundIcon({ muted }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M2.5 6.2H5l3.5-2.7v9L5 9.8H2.5V6.2Z" strokeLinejoin="round" />
      {muted ? (
        <path d="M11.2 6.2 14 9M14 6.2 11.2 9" strokeLinecap="round" />
      ) : (
        <path d="M11 5.6a3.5 3.5 0 0 1 0 4.8M12.8 4a5.8 5.8 0 0 1 0 8" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function PosRegisterView({
  lang,
  dir,
  t,
  activeStoreId,
  activeStore,
  products = [],
  batches = [],
  nasiyaCustomers = [],
  onReloadStoreData,
  onRefreshBootstrap,
}) {
  const usdRate = Number(activeStore?.usd_rate_afn || 66.2);
  const pt = createPosT(lang);
  const presetsPanelId = useId();
  const quickSkuFormId = useId();
  const presetsRef = useRef(null);

  const phone = useMediaQuery(PHONE_QUERY);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState([]);
  const [tileCategory, setTileCategory] = useState('all');
  const [catalogQuery, setCatalogQuery] = useState('');

  // Scanner & presets state
  const [scanning, setScanning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lastScanResult, setLastScanResult] = useState(null);
  const [expiredModalData, setExpiredModalData] = useState(null);
  const [quickSkuModal, setQuickSkuModal] = useState(null);
  const [quickSkuPrice, setQuickSkuPrice] = useState('');
  const [quickSkuName, setQuickSkuName] = useState('');
  const [quickSkuSaving, setQuickSkuSaving] = useState(false);
  const quickPriceInputRef = useRef(null);

  // Payment state ('cash_afn' | 'hesabpay' | 'nasiya' | 'split')
  const [payMode, setPayMode] = useState('cash_afn');
  const [cashAfnInput, setCashAfnInput] = useState('');
  const [showCustomCashInput, setShowCustomCashInput] = useState(false);
  const [cashUsdInput, setCashUsdInput] = useState('');
  const [hesabpayInput, setHesabpayInput] = useState('');
  const [nasiyaInput, setNasiyaInput] = useState('');
  const [hesabpayCustomerQr, setHesabpayCustomerQr] = useState(null);
  const [selectedNasiyaId, setSelectedNasiyaId] = useState('');

  // Offline DABS queue
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState(() => offlinePosQueue.list());

  // POS Terminal state (mode, multiplier, numeric keypad, product detail modal)
  const [posMode, setPosMode] = useState('tiles'); // 'tiles' | 'keypad'
  const [qtyMult, setQtyMult] = useState(1);
  const [keypadBuf, setKeypadBuf] = useState('');
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailQty, setDetailQty] = useState(1);

  // Receipt & operational feedback
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [recentOpen, setRecentOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => dismissDetailsPopup(presetsRef.current), []);

  useEffect(() => {
    if (quickSkuModal) {
      setTimeout(() => quickPriceInputRef.current?.focus(), 60);
    }
  }, [quickSkuModal]);

  useEffect(() => {
    setStatusMsg(null);
    setLastScanResult(null);
    setSelectedNasiyaId('');
    setRecentOpen(false);
    setShowCustomCashInput(false);
    let active = true;
    apiFetch(`/api/pos/receipts?store_id=${activeStoreId}&limit=8`)
      .then((res) => {
        if (active && Array.isArray(res?.receipts)) setRecentReceipts(res.receipts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeStoreId]);

  const presetItems = useMemo(
    () => buildScannerPresets(products, batches, lang),
    [products, batches, lang]
  );

  const nasiyaOptions = useMemo(
    () => [
      { value: '', label: `— ${t('pos.nasiyaSelect')} —` },
      ...nasiyaCustomers.map((nc) => ({
        value: String(nc.id),
        label: nc.name,
        badge: `${dir === 'rtl' ? '\u2067' : '\u2066'}${formatAfn(nc.balance_afn, lang)} / ${formatAfn(nc.credit_limit_afn, lang)}\u2069`,
      })),
    ],
    [nasiyaCustomers, lang, dir, t]
  );

  const handleNasiyaChange = (eOrVal) => {
    if (typeof eOrVal === 'string' || typeof eOrVal === 'number') {
      setSelectedNasiyaId(String(eOrVal));
    } else {
      setSelectedNasiyaId(String(eOrVal?.target?.value ?? eOrVal?.value ?? ''));
    }
  };

  const addProductToCart = (product, opts = {}) => {
    if (!product) return;
    const saleUnit = opts.saleUnit || product.unit || 'unit';
    const qty = Number(opts.qty || 1);
    const batchNo = opts.batchNo || null;
    const gs1Code = opts.gs1Code || null;
    const expiryDate = opts.expiryDate || null;
    const scannedBarcode = opts.scannedBarcode || product.barcode || '';

    setCart((prev) => {
      const idx = prev.findIndex(
        (line) =>
          line.product.id === product.id &&
          line.sale_unit === saleUnit &&
          (line.batch_no || '') === (batchNo || '')
      );
      if (idx >= 0 && !opts.replaceQty) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          qty: Math.round((next[idx].qty + qty) * 1000) / 1000,
        };
        return next;
      }
      return [
        ...prev,
        {
          lineId: `${product.id}-${saleUnit}-${batchNo || 'std'}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          product,
          qty,
          sale_unit: saleUnit,
          batch_no: batchNo,
          gs1_code: gs1Code,
          expiry_date: expiryDate,
          scanned_barcode: scannedBarcode,
        },
      ];
    });
  };

  const subtotalAfn = useMemo(() => {
    return (
      Math.round(
        cart.reduce((sum, line) => {
          const unitPrice = calcLineUnitPrice(line.product, line.sale_unit);
          return sum + unitPrice * Number(line.qty || 0);
        }, 0) * 100
      ) / 100
    );
  }, [cart]);

  const effectivePayments = useMemo(() => {
    if (payMode === 'cash_afn') {
      const tendered = Number(normalizeDigits(cashAfnInput)) || subtotalAfn;
      return { cash_afn: tendered, cash_usd: 0, hesabpay_afn: 0, mpaisa_afn: 0, nasiya_afn: 0 };
    }
    if (payMode === 'hesabpay') {
      return { cash_afn: 0, cash_usd: 0, hesabpay_afn: subtotalAfn, mpaisa_afn: 0, nasiya_afn: 0 };
    }
    if (payMode === 'nasiya') {
      return { cash_afn: 0, cash_usd: 0, hesabpay_afn: 0, mpaisa_afn: 0, nasiya_afn: subtotalAfn };
    }
    return {
      cash_afn: Number(normalizeDigits(cashAfnInput)) || 0,
      cash_usd: Number(normalizeDigits(cashUsdInput)) || 0,
      hesabpay_afn: Number(normalizeDigits(hesabpayInput)) || 0,
      mpaisa_afn: 0,
      nasiya_afn: Number(normalizeDigits(nasiyaInput)) || 0,
    };
  }, [payMode, cashAfnInput, cashUsdInput, hesabpayInput, nasiyaInput, subtotalAfn]);

  const paidEquivalentAfn = useMemo(() => {
    return (
      Math.round(
        (effectivePayments.cash_afn +
          effectivePayments.cash_usd * usdRate +
          effectivePayments.hesabpay_afn +
          effectivePayments.mpaisa_afn +
          effectivePayments.nasiya_afn) *
          100
      ) / 100
    );
  }, [effectivePayments, usdRate]);

  const changeAfn = Math.max(0, Math.round((paidEquivalentAfn - subtotalAfn) * 100) / 100);

  const selectedNasiya = useMemo(
    () => nasiyaCustomers.find((c) => String(c.id) === String(selectedNasiyaId)) || null,
    [nasiyaCustomers, selectedNasiyaId]
  );

  const nasiyaExceeded = useMemo(() => {
    if (effectivePayments.nasiya_afn <= 0) return false;
    if (!selectedNasiya) return true;
    return (
      Number(selectedNasiya.balance_afn) + effectivePayments.nasiya_afn >
      Number(selectedNasiya.credit_limit_afn) + 0.01
    );
  }, [effectivePayments.nasiya_afn, selectedNasiya]);

  const handleScanCode = async (code) => {
    setScanning(true);
    setStatusMsg(null);
    try {
      let res;
      if (offlineMode) {
        const localProd = products.find((p) => p.barcode === code);
        if (localProd) {
          res = { scan_type: 'product', blocked_expired: false, product: localProd, code };
        } else {
          res = await apiFetch('/api/pos/scan', {
            method: 'POST',
            body: { store_id: activeStoreId, code },
          });
        }
      } else {
        res = await apiFetch('/api/pos/scan', {
          method: 'POST',
          body: { store_id: activeStoreId, code },
        });
      }
      setLastScanResult(res);

      if (res.blocked_expired || res.scan_type === 'expired_blocked') {
        setExpiredModalData(res);
        return res;
      }

      if (res.scan_type === 'hesabpay_qr') {
        setHesabpayCustomerQr(res);
        setPayMode('hesabpay');
        setStatusMsg({
          tone: 'success',
          text: `QR (${res.phone || 'HesabPay'}) · ${formatAfn(subtotalAfn, lang)}`,
        });
        return res;
      }

      if (res.scan_type === 'receipt_qr' && res.receipt) {
        setLastReceipt(res.receipt);
        setReceiptModalOpen(true);
        return res;
      }

      if (res.scan_type === 'master_catalog_hit' && res.master_item) {
        setQuickSkuModal({ barcode: code, master: res.master_item });
        setQuickSkuPrice(String(res.master_item.suggested_price_afn || ''));
        setQuickSkuName(pickLocalized(res.master_item, 'name', lang) || res.master_item.name_ru);
        return res;
      }

      if (res.scan_type === 'not_found') {
        setQuickSkuModal({ barcode: code, master: null });
        setQuickSkuPrice('');
        setQuickSkuName('');
        return res;
      }

      if (res.scan_type === 'weighable' && res.product) {
        addProductToCart(res.product, {
          saleUnit: 'kg',
          qty: res.weight_kg || 1,
          scannedBarcode: code,
        });
        return res;
      }

      if (res.scan_type === 'gs1_valid') {
        if (!res.product) {
          setStatusMsg({
            tone: 'error',
            text: `${pt('gtinMissingStoreMsg')} (${res.gtin})`,
          });
          return res;
        }
        addProductToCart(res.product, {
          saleUnit: res.product.unit || 'pack',
          qty: 1,
          batchNo: res.batch_no,
          gs1Code: code,
          expiryDate: res.expiry_date,
          scannedBarcode: code,
        });
        return res;
      }

      if (res.scan_type === 'product' && res.product) {
        addProductToCart(res.product, {
          saleUnit: res.product.unit || 'unit',
          qty: 1,
          batchNo: res.fefo_batch?.batch_no || null,
          expiryDate: res.fefo_batch?.expiry_date || null,
          scannedBarcode: code,
        });
        return res;
      }

      return res;
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message });
      return null;
    } finally {
      setScanning(false);
    }
  };

  const handlePresetClick = async (preset) => {
    if (presetsRef.current) {
      presetsRef.current.open = false;
    }
    const res = await handleScanCode(preset.code);
    if (res?.blocked_expired || res?.scan_type === 'expired_blocked') {
      playScannerBeep('expired', muted);
    } else if (res?.scan_type === 'master_catalog_hit' || res?.scan_type === 'not_found') {
      playScannerBeep('catalog', muted);
    } else {
      playScannerBeep('ok', muted);
    }
  };

  const handleQuickSkuSubmit = async (e) => {
    e.preventDefault();
    if (!quickSkuModal) return;
    const priceNum = Number(normalizeDigits(quickSkuPrice));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setStatusMsg({ tone: 'error', text: pt('quickPricePh') });
      return;
    }
    setQuickSkuSaving(true);
    try {
      const m = quickSkuModal.master;
      const res = await apiFetch('/api/pos/quick-sku', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          barcode: quickSkuModal.barcode,
          price_afn: priceNum,
          stock_qty: 20,
          name_ru: m ? m.name_ru : quickSkuName || `Товар ${quickSkuModal.barcode}`,
          name_fa: m ? m.name_fa : quickSkuName || `جنس ${quickSkuModal.barcode}`,
          name_ps: m ? m.name_ps : quickSkuName || `توکی ${quickSkuModal.barcode}`,
          name_en: m ? m.name_en : quickSkuName || `Item ${quickSkuModal.barcode}`,
          category: m ? m.category : 'grocery',
          unit: m ? m.unit : 'unit',
        },
      });
      if (res?.product) {
        addProductToCart(res.product, {
          saleUnit: res.product.unit || 'unit',
          qty: 1,
          scannedBarcode: res.product.barcode,
        });
        setStatusMsg({
          tone: 'success',
          text: `${pickLocalized(res.product, 'name', lang)} · ${formatAfn(res.product.price_afn, lang)}`,
        });
      }
      setQuickSkuModal(null);
      await onReloadStoreData?.();
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message });
    } finally {
      setQuickSkuSaving(false);
    }
  };

  const handleRemoveCartLine = async (line) => {
    setCart((prev) => prev.filter((item) => item.lineId !== line.lineId));
    if (!offlineMode && line.scanned_barcode) {
      apiFetch('/api/pos/void-scan', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          barcode: line.scanned_barcode,
          product_name: line.product.name_ru || line.product.name_en,
          price_afn: calcLineUnitPrice(line.product, line.sale_unit) * line.qty,
          reason: 'removed_after_scan',
        },
      }).catch(() => {});
    }
  };

  const handleStepCartLine = (line, delta) => {
    const nextQty = Math.round((Number(line.qty || 0) + delta) * 100) / 100;
    if (nextQty <= 0) {
      handleRemoveCartLine(line);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.lineId === line.lineId ? { ...item, qty: nextQty } : item))
    );
  };

  const handleDecrementProduct = (product) => {
    if (!product) return;
    const match = cart.find((item) => item.product.id === product.id);
    if (!match) return;
    handleStepCartLine(match, -1);
  };

  const handleOpenProductDetail = (product) => {
    setDetailProduct(product);
    setDetailQty(Math.max(1, qtyMult));
  };

  const handleClearVoidCart = async () => {
    if (!cart.length) return;
    if (!offlineMode) {
      const sample = cart[0];
      apiFetch('/api/pos/void-scan', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          barcode: sample.scanned_barcode || sample.product.barcode || sample.product.sku,
          product_name: `${sample.product.name_ru} (+${Math.max(0, cart.length - 1)})`,
          price_afn: subtotalAfn,
          reason: 'cancelled_scanned_cart',
        },
      }).catch(() => {});
    }
    setCart([]);
    setCashAfnInput('');
    setShowCustomCashInput(false);
    setCashUsdInput('');
    setHesabpayInput('');
    setNasiyaInput('');
    setLastScanResult(null);
    setStatusMsg({ tone: 'success', text: t('pos.clearVoid') });
  };

  const handleBakeBatch = async () => {
    if (presetsRef.current) {
      presetsRef.current.open = false;
    }
    try {
      const res = await apiFetch('/api/pos/bake-batch', {
        method: 'POST',
        body: { store_id: activeStoreId, qty: 40 },
      });
      playScannerBeep('ok', muted);
      setStatusMsg({
        tone: 'success',
        text: `${pt('bakedSuccessMsg')} · +40 (${res.flour_deducted_kg} kg)`,
      });
      await onReloadStoreData?.();
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message });
    }
  };

  const handleCheckout = async () => {
    if (!cart.length) return;
    if (effectivePayments.nasiya_afn > 0 && !selectedNasiyaId) {
      setStatusMsg({ tone: 'error', text: pt('nasiyaLimitError') });
      return;
    }
    if (nasiyaExceeded) {
      setStatusMsg({ tone: 'error', text: pt('nasiyaLimitError') });
      return;
    }

    const clientUuid = newUuid();
    const payload = {
      store_id: activeStoreId,
      client_receipt_uuid: clientUuid,
      sale_channel: offlineMode ? 'offline_sync' : 'pos',
      items: cart.map((line) => ({
        product_id: line.product.id,
        barcode: line.product.barcode,
        qty: line.qty,
        sale_unit: line.sale_unit,
        batch_no: line.batch_no || undefined,
        gs1_code: line.gs1_code || undefined,
      })),
      payments: effectivePayments,
      nasiya_customer_id: effectivePayments.nasiya_afn > 0 ? Number(selectedNasiyaId) : null,
      created_at: new Date().toISOString(),
    };

    if (offlineMode) {
      const previewItems = cart.map((line) => {
        const up = calcLineUnitPrice(line.product, line.sale_unit);
        return {
          product_id: line.product.id,
          barcode: line.product.barcode,
          name_ru: line.product.name_ru,
          name_fa: line.product.name_fa,
          name_ps: line.product.name_ps,
          name_en: line.product.name_en,
          qty: line.qty,
          sale_unit: line.sale_unit,
          batch_no: line.batch_no,
          gs1_code: line.gs1_code,
          unit_price_afn: up,
          line_total_afn: Math.round(up * line.qty * 100) / 100,
          afda_reg_no: line.product.afda_reg_no,
          dosage: line.product.dosage,
        };
      });
      const localReceipt = {
        ...payload,
        receipt_no: `OFFLINE-${offlineQueue.length + 1}`,
        subtotal_afn: subtotalAfn,
        total_afn: subtotalAfn,
        fee_afn: 0,
        fee_tier: 'offline_pending',
        ...effectivePayments,
        change_afn: changeAfn,
        items: previewItems,
        prev_hash: 'LOCAL_SQLITE_CHAIN',
        receipt_hash: `local-${clientUuid.slice(0, 16)}`,
      };
      const nextQ = offlinePosQueue.push(localReceipt);
      setOfflineQueue(nextQ);
      playScannerBeep('cash', muted);
      setLastReceipt(localReceipt);
      setReceiptModalOpen(true);
      setCart([]);
      setCashAfnInput('');
      setShowCustomCashInput(false);
      setCashUsdInput('');
      setHesabpayInput('');
      setNasiyaInput('');
      setHesabpayCustomerQr(null);
      setLastScanResult(null);
      setStatusMsg({
        tone: 'success',
        text: `${localReceipt.receipt_no} · ${pt('offlineQueueLabel')}: ${formatTrimmedQty(nextQ.length, lang)}`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/pos/checkout', {
        method: 'POST',
        body: payload,
      });
      playScannerBeep('cash', muted);
      setLastReceipt(res.receipt);
      setReceiptModalOpen(true);
      setRecentReceipts((prev) => [res.receipt, ...prev].slice(0, 8));
      setCart([]);
      setCashAfnInput('');
      setShowCustomCashInput(false);
      setCashUsdInput('');
      setHesabpayInput('');
      setNasiyaInput('');
      setHesabpayCustomerQr(null);
      setLastScanResult(null);
      setStatusMsg({
        tone: 'success',
        text: `${res.receipt.receipt_no} · ${formatAfn(res.receipt.total_afn, lang)}`,
      });
      await Promise.all([onReloadStoreData?.(), onRefreshBootstrap?.()]);
    } catch (err) {
      playScannerBeep('expired', muted);
      setStatusMsg({ tone: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    const list = offlinePosQueue.list();
    if (!list.length) return;
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/pos/sync-offline', {
        method: 'POST',
        body: {
          store_id: activeStoreId,
          receipts: list.map((r) => ({
            store_id: r.store_id || activeStoreId,
            client_receipt_uuid: r.client_receipt_uuid,
            items: r.items.map((it) => ({
              product_id: it.product_id,
              barcode: it.barcode,
              qty: it.qty,
              sale_unit: it.sale_unit,
              batch_no: it.batch_no,
              gs1_code: it.gs1_code,
            })),
            payments: r.payments,
            nasiya_customer_id: r.nasiya_customer_id || null,
            created_at: r.created_at,
          })),
        },
      });
      offlinePosQueue.removeMany(list.map((r) => r.client_receipt_uuid));
      setOfflineQueue(offlinePosQueue.list());
      setOfflineMode(false);
      playScannerBeep('ok', muted);
      setStatusMsg({
        tone: 'success',
        text: `${pt('syncShort')}: ${res.synced}`,
      });
      const recs = await apiFetch(`/api/pos/receipts?store_id=${activeStoreId}&limit=8`);
      if (recs?.receipts) setRecentReceipts(recs.receipts);
      await Promise.all([onReloadStoreData?.(), onRefreshBootstrap?.()]);
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const posTerm = useMemo(() => {
    const map = {
      ru: {
        filterAll: 'Все товары',
        filterInCart: 'В чеке',
        filterLow: 'Мало',
        modeTiles: 'Товары',
        modeKeypad: 'Клавиатура',
        saleTotal: 'Текущий чек',
        itemsShort: 'поз.',
        openTicket: 'К оплате',
        emptyTicket: 'Нажмите товар или сканируйте',
        keypadPlaceholder: 'Штрихкод или код товара',
        keypadScan: 'Найти / добавить',
        keypadClear: 'C',
        lowTag: 'Мало',
        inStockTag: 'В наличии',
        addQuickLabel: 'Добавить в чек',
        incQuickLabel: 'Увеличить количество',
        decQuickLabel: 'Уменьшить количество',
        openDetailLabel: 'Подробнее о товаре',
        detailStock: 'Остаток на складе',
        detailMinStock: 'Мин. порог заказа',
        detailSku: 'Артикул (SKU)',
        detailBarcode: 'Штрихкод',
        detailInn: 'МНН / Состав',
        detailDosage: 'Фасовка / Дозировка',
        detailAfda: 'Регистрация AFDA',
        detailStorage: 'Хранение',
        storageHot: 'Термобокс 65 °C',
        storagePharma: '15–25 °C · сухое место',
        storageStd: 'Стандартные условия',
        halalBadge: 'Халал',
        addToTicketBtn: 'Добавить в чек',
        goToTicketBtn: 'Перейти к чеку',
        descPharma: 'Фармацевтический препарат с контролем партий и сроков годности (FEFO).',
        descHot: 'Свежеприготовленный горячий продукт. Отпускается поштучно или порционно.',
        descDefault: 'Товар в наличии на складе торговой точки. Нажмите «+» для быстрого добавления в чек.',
      },
      en: {
        filterAll: 'All Items',
        filterInCart: 'In Ticket',
        filterLow: 'Low Stock',
        modeTiles: 'Items',
        modeKeypad: 'Keypad',
        saleTotal: 'Active Sale',
        itemsShort: 'items',
        openTicket: 'Charge',
        emptyTicket: 'Tap an item or scan barcode',
        keypadPlaceholder: 'Barcode or item code',
        keypadScan: 'Find / Add',
        keypadClear: 'C',
        lowTag: 'Low',
        inStockTag: 'In stock',
        addQuickLabel: 'Add to ticket',
        incQuickLabel: 'Increase quantity',
        decQuickLabel: 'Decrease quantity',
        openDetailLabel: 'View product details',
        detailStock: 'Stock on hand',
        detailMinStock: 'Min reorder level',
        detailSku: 'SKU',
        detailBarcode: 'Barcode',
        detailInn: 'Generic (INN)',
        detailDosage: 'Pack / Dosage',
        detailAfda: 'AFDA Reg.',
        detailStorage: 'Storage',
        storageHot: '65 °C Thermobox',
        storagePharma: '15–25 °C · Dry storage',
        storageStd: 'Standard shelf',
        halalBadge: 'Halal',
        addToTicketBtn: 'Add to ticket',
        goToTicketBtn: 'Go to ticket',
        descPharma: 'Certified pharmacy item with batch & expiry (FEFO) tracking.',
        descHot: 'Freshly prepared hot item. Ready for immediate counter checkout.',
        descDefault: 'Available in store inventory. Tap «+» on the card to add directly to the ticket.',
      },
      fa: {
        filterAll: 'همه کالاها',
        filterInCart: 'در فاکتور',
        filterLow: 'کمبود',
        modeTiles: 'کالاها',
        modeKeypad: 'صفحه‌کلید',
        saleTotal: 'فاکتور فعلی',
        itemsShort: 'قلم',
        openTicket: 'پرداخت',
        emptyTicket: 'کالا را لمس کنید یا بارکد بزنید',
        keypadPlaceholder: 'بارکد یا کد کالا',
        keypadScan: 'جستجو / افزودن',
        keypadClear: 'پاک',
        lowTag: 'کم',
        inStockTag: 'موجود',
        addQuickLabel: 'افزودن به فاکتور',
        incQuickLabel: 'افزایش تعداد',
        decQuickLabel: 'کاهش تعداد',
        openDetailLabel: 'جزئیات کالا',
        detailStock: 'موجودی انبار',
        detailMinStock: 'حداقل موجودی سفارش',
        detailSku: 'کد کالا (SKU)',
        detailBarcode: 'بارکد',
        detailInn: 'نام علمی (INN)',
        detailDosage: 'بسته‌بندی / دوز',
        detailAfda: 'ثبت AFDA',
        detailStorage: 'شرایط نگهداری',
        storageHot: 'ترموباکس ۶۵ درجه',
        storagePharma: '۱۵–۲۵ درجه · جای خشک',
        storageStd: 'شرایط عادی فروشگاه',
        halalBadge: 'حلال',
        addToTicketBtn: 'افزودن به فاکتور',
        goToTicketBtn: 'مشاهده فاکتور',
        descPharma: 'دوای ثبت‌شده با کنترول بچ و تاریخ انقضا (FEFO).',
        descHot: 'محصول تازه و داغ آماده فروش در صندوق.',
        descDefault: 'موجود در انبار فروشگاه. برای افزودن سریع روی علامت «+» بزنید.',
      },
      ps: {
        filterAll: 'ټول توکي',
        filterInCart: 'په بل کې',
        filterLow: 'کم',
        modeTiles: 'توکي',
        modeKeypad: 'کیلي‌پد',
        saleTotal: 'اوسنی بل',
        itemsShort: 'توکي',
        openTicket: 'تادیه',
        emptyTicket: 'توکی وټاکئ یا بارکډ سکین کړئ',
        keypadPlaceholder: 'بارکډ یا د توکي کوډ',
        keypadScan: 'موندل / زیاتول',
        keypadClear: 'پاک',
        lowTag: 'کم',
        inStockTag: 'شتون لري',
        addQuickLabel: 'بل ته زیاتول',
        incQuickLabel: 'شمېر زیاتول',
        decQuickLabel: 'شمېر کمول',
        openDetailLabel: 'د توکي جزییات',
        detailStock: 'په ګدام کې شته',
        detailMinStock: 'د فرمایش لږترلږه کچه',
        detailSku: 'د توکي کوډ (SKU)',
        detailBarcode: 'بارکډ',
        detailInn: 'علمي نوم (INN)',
        detailDosage: 'بسته / اندازه',
        detailAfda: 'د AFDA ثبت',
        detailStorage: 'ساتنه',
        storageHot: 'ترموباکس ۶۵ درجې',
        storagePharma: '۱۵–۲۵ درجې · وچ ځای',
        storageStd: 'عادي شرایط',
        halalBadge: 'حلال',
        addToTicketBtn: 'بل ته زیاتول',
        goToTicketBtn: 'بل ته تلل',
        descPharma: 'د بیچ او نیټې کنټرول (FEFO) سره ثبت شوی درمل.',
        descHot: 'تازه او ګرم محصول، د چټک پلور لپاره چمتو.',
        descDefault: 'د هټۍ په ګدام کې شته. د چټک زیاتولو لپاره پر «+» کلیک وکړئ.',
      },
    };
    return map[lang] || map.ru;
  }, [lang]);

  const cartQtyByProduct = useMemo(() => {
    const map = new Map();
    cart.forEach((l) => map.set(l.product.id, (map.get(l.product.id) || 0) + Number(l.qty || 0)));
    return map;
  }, [cart]);

  const lowStockCount = useMemo(
    () => products.filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock_qty ?? 5)).length,
    [products]
  );

  const filteredTiles = useMemo(() => {
    const q = normalizeDigits(catalogQuery.trim()).toLowerCase();
    return products.filter((p) => {
      if (tileCategory === 'in_cart' && !(cartQtyByProduct.get(p.id) > 0)) return false;
      if (tileCategory === 'low' && Number(p.stock_qty || 0) > Number(p.min_stock_qty ?? 5)) return false;

      if (q) {
        const hay = [
          p.name_ru,
          p.name_fa,
          p.name_ps,
          p.name_en,
          p.barcode,
          p.sku,
          p.inn_generic,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, tileCategory, catalogQuery, cartQtyByProduct]);

  const categoryTabs = [
    { id: 'all', label: `${posTerm.filterAll} (${formatTrimmedQty(products.length, lang)})` },
    { id: 'in_cart', label: `${posTerm.filterInCart} (${formatTrimmedQty(cart.length, lang)})` },
    { id: 'low', label: `${posTerm.filterLow} (${formatTrimmedQty(lowStockCount, lang)})` },
  ];

  const handleKeypadSubmit = () => {
    const code = normalizeDigits(keypadBuf.trim());
    if (!code) return;
    setKeypadBuf('');
    handleScanCode(code);
  };

  const paymentTabs = [
    { id: 'cash_afn', label: pt('payTabCash') },
    { id: 'hesabpay', label: pt('payTabHesab') },
    { id: 'nasiya', label: pt('payTabNasiya') },
    { id: 'split', label: pt('payTabSplit') },
  ];

  const showSplitNasiyaSelect =
    payMode === 'split' && Number(normalizeDigits(nasiyaInput)) > 0;

  const cashNum = Number(normalizeDigits(cashAfnInput)) || 0;
  const isExactSelected = cashAfnInput !== '' && Math.abs(cashNum - subtotalAfn) < 0.01;

  const openCart = () => {
    if (!cart.length) return;
    try {
      window.history.pushState({ posCart: true }, '');
    } catch {
      // history unavailable: the close button still works
    }
    setCartOpen(true);
  };

  const closeCart = () => {
    if (typeof window !== 'undefined' && window.history.state?.posCart) {
      window.history.back();
    } else {
      setCartOpen(false);
    }
  };

  // Full-page check: system Back, Escape, scroll lock; auto-close when the check empties or the viewport grows.
  useEffect(() => {
    if (!cartOpen) return undefined;
    const onPop = () => setCartOpen(false);
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closeCart();
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
    // closeCart only reads window.history
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartOpen]);

  useEffect(() => {
    if (cartOpen && (!phone || cart.length === 0)) closeCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartOpen, phone, cart.length]);

  const renderLine = (line) => {
    const unitPrice = calcLineUnitPrice(line.product, line.sale_unit);
    const lineTotal = Math.round(unitPrice * line.qty * 100) / 100;
    const canBlister = Number(line.product.blisters_per_pack || 1) > 1;
    const canSeer = line.product.unit === 'kg' || line.sale_unit === 'seer';
    const unitChoices = canBlister ? ['pack', 'blister'] : canSeer ? ['kg', 'seer'] : null;
    const name = pickLocalized(line.product, 'name', lang);
    const controls = (
      <div className="pos-line-controls">
        <div className="pos-stepper">
          <button
            type="button"
            className="pos-qty-btn"
            aria-label={t('common.decrease')}
            onClick={() => handleStepCartLine(line, -1)}
          >
            −
          </button>
          <span dir="ltr" className="pos-stepper-qty">
            {formatTrimmedQty(line.qty, lang)}
          </span>
          <button
            type="button"
            className="pos-qty-btn"
            aria-label={t('common.increase')}
            onClick={() => handleStepCartLine(line, 1)}
          >
            +
          </button>
        </div>
        {unitChoices ? (
          <div className="pos-unit-pills" role="group" aria-label={pt('colQtyUnit')}>
            {unitChoices.map((u) => {
              const activeU = line.sale_unit === u;
              return (
                <button
                  key={u}
                  type="button"
                  className={`pos-unit-pill ${activeU ? 'is-active' : ''}`.trim()}
                  aria-pressed={activeU}
                  onClick={() =>
                    setCart((prev) =>
                      prev.map((it) => (it.lineId === line.lineId ? { ...it, sale_unit: u } : it))
                    )
                  }
                >
                  {t(`pos.unit.${u}`, u)}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
    const totalNode = <bdi dir={dir}>{formatAfn(lineTotal, lang)}</bdi>;
    if (phone) {
      return (
        <DataCard
          key={line.lineId}
          title={name}
          subtitle={
            <>
              <bdi dir={dir}>{formatAfn(unitPrice, lang)}</bdi> · {t(`pos.unit.${line.sale_unit}`, line.sale_unit)}
            </>
          }
          amount={totalNode}
        >
          {controls}
        </DataCard>
      );
    }
    return (
      <div key={line.lineId} className="pos-line">
        <div className="pos-line-head">
          <span className="pos-line-name">{name}</span>
          <strong className="number-value">{totalNode}</strong>
        </div>
        {controls}
      </div>
    );
  };

  const renderTender = () => (
    <div className="pos-tender">
      <div className="pos-pay-tabs" role="group" aria-label={pt('payMethodLabel')}>
        {paymentTabs.map((m) => {
          const active = payMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              className={active ? 'is-active' : ''}
              onClick={() => setPayMode(m.id)}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {payMode === 'cash_afn' && (
        <>
          <div className="pos-tender-chips">
            <button
              type="button"
              disabled={cart.length === 0}
              className={`pos-tender-chip ${cart.length > 0 && isExactSelected ? 'is-active' : ''}`.trim()}
              onClick={() => {
                setShowCustomCashInput(false);
                setCashAfnInput(subtotalAfn > 0 ? String(subtotalAfn) : '');
              }}
            >
              {t('express.exactCash')}
            </button>
            {[100, 500, 1000].map((bill) => {
              const activeBill = cart.length > 0 && cashAfnInput !== '' && cashNum === bill;
              return (
                <button
                  key={bill}
                  type="button"
                  disabled={cart.length === 0}
                  className={`pos-tender-chip ${activeBill ? 'is-active' : ''}`.trim()}
                  onClick={() => {
                    setShowCustomCashInput(false);
                    setCashAfnInput(String(bill));
                  }}
                >
                  <bdi dir={dir}>{formatAfn(bill, lang)}</bdi>
                </button>
              );
            })}
          </div>

          {cart.length > 0 && (
            <div className="pos-cash-row">
              {showCustomCashInput ? (
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  autoFocus
                  className="pos-input"
                  aria-label={pt('cashCustomBtn')}
                  value={cashAfnInput}
                  onChange={(e) => setCashAfnInput(e.target.value)}
                  placeholder={formatAfn(subtotalAfn, lang)}
                />
              ) : (
                <button
                  type="button"
                  className="pos-text-btn"
                  onClick={() => setShowCustomCashInput(true)}
                >
                  {pt('cashCustomBtn')}
                </button>
              )}
              {subtotalAfn > 0 && changeAfn > 0 && (
                <div className="pos-change">
                  {t('pos.change')}:{' '}
                  <strong>
                    <bdi dir={dir}>{formatAfn(changeAfn, lang)}</bdi>
                  </strong>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {payMode === 'hesabpay' && (
        <div className="pos-pay-hint">
          {hesabpayCustomerQr ? (
            <strong>
              {pt('hesabCardScanned')}{' '}
              <bdi dir="ltr" style={{ fontFamily: MONO_FONT }}>
                {hesabpayCustomerQr.phone}
              </bdi>
            </strong>
          ) : (
            <span>{pt('hesabShortHint')}</span>
          )}
        </div>
      )}

      {payMode === 'nasiya' && (
        <div className="pos-nasiya">
          <DropdownSelect
            value={selectedNasiyaId}
            onChange={handleNasiyaChange}
            onValueChange={handleNasiyaChange}
            options={nasiyaOptions}
            placeholder={`— ${t('pos.nasiyaSelect')} —`}
            ariaLabel={t('pos.nasiyaSelect')}
          />
          {selectedNasiya && (
            <div className="pos-nasiya-facts">
              <span>
                {pt('debtLabel')}: <strong>{formatAfn(selectedNasiya.balance_afn, lang)}</strong>
              </span>
              <span>
                {pt('limitLabel')}: <strong>{formatAfn(selectedNasiya.credit_limit_afn, lang)}</strong>
              </span>
            </div>
          )}
          {nasiyaExceeded && <div className="notice error">{pt('nasiyaLimitError')}</div>}
        </div>
      )}

      {payMode === 'split' && (
        <div className="pos-split">
          <div className="pos-split-grid">
            {[
              ['splitCashAfn', cashAfnInput, setCashAfnInput],
              ['splitHesab', hesabpayInput, setHesabpayInput],
              ['splitUsdPh', cashUsdInput, setCashUsdInput],
              ['splitNasiya', nasiyaInput, setNasiyaInput],
            ].map(([key, value, setter]) => (
              <label key={key} className="pos-split-field">
                <span>{pt(key)}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  className="pos-input"
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                  placeholder="0"
                />
              </label>
            ))}
          </div>
          {showSplitNasiyaSelect && (
            <div className="pos-nasiya">
              <DropdownSelect
                value={selectedNasiyaId}
                onChange={handleNasiyaChange}
                onValueChange={handleNasiyaChange}
                options={nasiyaOptions}
                placeholder={`— ${t('pos.nasiyaSelect')} —`}
                ariaLabel={t('pos.nasiyaSelect')}
              />
              {nasiyaExceeded && <div className="notice error">{pt('nasiyaLimitError')}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const chargeButton = (
    <button
      type="button"
      className="button primary pos-checkout-cta"
      onClick={handleCheckout}
      disabled={!cart.length || submitting || nasiyaExceeded}
    >
      {pt('checkoutBtnLabel')}
    </button>
  );

  return (
    <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <style>{`
        .pos-page-intro {
          display: grid !important;
          grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr);
          gap: 20px;
          align-items: center !important;
          margin-bottom: 0 !important;
          position: relative;
          z-index: 60;
        }
        .pos-intro-primary {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-width: 0;
        }
        .pos-intro-primary > h1 {
          margin: 0 !important;
          line-height: 1.2;
          color: var(--ink, #111318);
        }
        .pos-intro-controls {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .pos-left-col {
          display: grid;
          gap: 16px;
          min-width: 0;
          align-content: start;
        }
        .pos-offline-pill {
          height: 38px !important;
          min-height: 38px !important;
          padding-inline: 13px !important;
          border-radius: 9px !important;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 13px !important;
          font-weight: 500 !important;
          background: #FFFFFF !important;
          border: 1px solid #E4E7EC !important;
          color: var(--ink, #111318) !important;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }
        .pos-offline-pill:hover {
          border-color: #CBD5E1 !important;
          background: #FAFBFD !important;
        }
        .pos-offline-pill.is-offline {
          background: #FFFBEB !important;
          border-color: rgba(217, 119, 6, 0.36) !important;
          color: #B45309 !important;
          font-weight: 600 !important;
        }
        .pos-offline-pill.is-offline:hover {
          background: #FEF3C7 !important;
          border-color: rgba(217, 119, 6, 0.52) !important;
        }
        .pos-scanner-presets {
          position: relative;
          z-index: 60;
        }
        .pos-scanner-presets > summary {
          height: 38px !important;
          min-height: 38px !important;
          padding-inline: 13px !important;
          border-radius: 9px !important;
          background: #FFFFFF !important;
          border: 1px solid #E4E7EC !important;
          color: var(--ink, #111318) !important;
          font-size: 13px !important;
          font-weight: 500 !important;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          list-style: none;
          cursor: pointer;
          user-select: none;
          transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
        }
        .pos-scanner-presets > summary::-webkit-details-marker {
          display: none;
        }
        .pos-scanner-presets > summary:hover {
          border-color: #CBD5E1 !important;
          background: #FAFBFD !important;
        }
        .pos-scanner-presets[open] > summary {
          border-color: var(--cobalt, #2563EB) !important;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14) !important;
        }
        .pos-scanner-presets[open] > summary .pos-presets-chevron {
          transform: rotate(180deg);
        }
        .pos-presets-chevron {
          transition: transform 0.16s ease;
          color: var(--muted, #666C7A);
        }
        .pos-scanner-presets .task-quick-panel {
          position: absolute;
          top: calc(100% + 6px);
          inset-inline-start: auto;
          inset-inline-end: 0;
          z-index: 60;
          width: min(332px, calc(100vw - 32px));
          min-width: 0;
          padding: 6px !important;
          border-radius: 12px !important;
          border: 1px solid #E4E7EC !important;
          background: #FFFFFF !important;
          box-shadow: 0 12px 32px -6px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.05) !important;
          display: grid;
          gap: 2px !important;
        }
        .pos-preset-row {
          width: 100%;
          min-height: 36px;
          padding: 6px 10px;
          border-radius: 8px;
          border: 0;
          background: transparent;
          color: #111318;
          font-size: 13px;
          font-weight: 500;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          text-align: start;
          cursor: pointer;
          transition: background-color 0.12s ease, color 0.12s ease;
        }
        .pos-preset-row:hover {
          background: #F3F4F7;
        }
        .pos-preset-row.danger {
          color: #BE123C;
        }
        .pos-preset-row.danger:hover {
          background: #FFF1F2;
        }
        .pos-preset-code {
          font-family: ${MONO_FONT};
          font-size: 11px;
          font-weight: 500;
          line-height: 1.35;
          padding: 2px 6px;
          border-radius: 5px;
          background: #F3F4F7;
          color: #666C7A;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .pos-preset-row.danger .pos-preset-code {
          background: #FFF1F2;
          color: #9F1239;
        }
        .pos-preset-footer {
          border-top: 1px solid #EEF0F4;
          margin-top: 4px;
          padding-top: 6px;
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 6px;
        }
        .pos-preset-util {
          min-height: 34px;
          padding: 6px 10px;
          border-radius: 8px;
          border: 1px solid #E4E7EC;
          background: #FAFBFD;
          color: #111318;
          font-size: 12.5px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          transition: background-color 0.12s ease, border-color 0.12s ease;
        }
        .pos-preset-util:hover {
          background: #F3F4F7;
          border-color: #CBD5E1;
        }
        .pos-catalog-panel {
          display: grid;
          gap: 12px;
          min-width: 0;
        }
        .pos-terminal-display {
          display: grid;
          gap: 10px;
          padding: 12px 14px;
          background: #0E0F12;
          color: #F4F3F1;
          border-radius: 12px;
          border: 1px solid #24272F;
        }
        .pos-td-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .pos-td-mults {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 6px;
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }
        .pos-td-mults .pos-mult-btn {
          min-height: 34px;
          border-radius: 7px;
          background: rgba(255, 255, 255, 0.08);
          color: #D1D5DB;
        }
        .pos-td-mults .pos-mult-btn.is-active {
          background: var(--brand-accent, #B23E25);
          color: #FFFFFF;
        }
        .pos-td-left {
          display: grid;
          gap: 2px;
          min-width: 0;
        }
        .pos-td-kicker {
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: #A7ACB6;
        }
        .pos-td-amount {
          font-family: var(--font-mono);
          font-size: 24px;
          font-weight: 700;
          line-height: 1.15;
          font-variant-numeric: tabular-nums;
          color: #FFFFFF;
        }
        .pos-td-sub {
          font-size: 12px;
          color: #A7ACB6;
        }
        .pos-td-cta {
          min-height: 44px;
          padding: 0 16px;
          border-radius: 10px;
          border: 0;
          background: var(--brand-accent, #B23E25);
          color: #FFFFFF;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .pos-td-cta:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .pos-controls-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .pos-mult-bar {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px;
          border-radius: 10px;
          background: var(--surface-subtle, #F0EFEA);
          border: 1px solid var(--line-subtle, #E7E5DF);
        }
        .pos-mult-btn {
          min-width: 44px;
          min-height: 38px;
          padding: 0 10px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: var(--muted, #5A5E66);
          font-family: var(--font-mono);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }
        .pos-mult-btn.is-active {
          background: var(--brand, #0E0F12);
          color: #FFFFFF;
        }
        .pos-cats {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          overscroll-behavior-x: contain;
          scrollbar-width: none;
          padding-block: 2px;
          -webkit-overflow-scrolling: touch;
        }
        .pos-cats::-webkit-scrollbar {
          display: none;
        }
        .pos-cats > button {
          flex: 0 0 auto;
          min-height: 40px;
          padding-inline: 14px;
          border: 1px solid var(--line, #DCDAD4);
          border-radius: 8px;
          background: var(--surface, #FFFFFF);
          color: var(--ink-secondary, #50545D);
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        }
        .pos-cats > button.is-active {
          background: var(--brand, #0E0F12);
          border-color: var(--brand, #0E0F12);
          color: #FFFFFF;
          font-weight: 600;
        }
        .pos-catalog-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
          gap: 12px;
        }
        @media (max-width: 699px) {
          .pos-catalog-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
          }
        }
        .pos-photo-card {
          position: relative;
          display: flex;
          flex-direction: column;
          min-width: 0;
          background: var(--surface, #FFFFFF);
          border: 1px solid var(--line, #DCDAD4);
          border-radius: 12px;
          overflow: hidden;
          transition: border-color 0.14s ease, box-shadow 0.14s ease;
        }
        .pos-photo-card.has-qty {
          border-color: var(--brand-accent, #B23E25);
          box-shadow: inset 0 0 0 1px var(--brand-accent, #B23E25);
        }
        .pos-photo-card:hover {
          border-color: var(--border-strong, #7A7972);
        }
        .pos-photo-well {
          position: relative;
          width: 100%;
          aspect-ratio: 4 / 3;
          background: var(--surface-subtle, #F0EFEA);
          overflow: hidden;
          cursor: pointer;
        }
        .pos-photo-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.2s ease;
        }
        .pos-photo-card:hover .pos-photo-img {
          transform: scale(1.03);
        }
        .pos-photo-badges {
          position: absolute;
          inset-block-start: 8px;
          inset-inline-start: 8px;
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
          pointer-events: none;
        }
        .pos-photo-tag {
          padding: 2px 7px;
          border-radius: 6px;
          font-size: 10.5px;
          font-weight: 700;
          line-height: 1.35;
          letter-spacing: 0.02em;
          background: rgba(14, 15, 18, 0.8);
          color: #FFFFFF;
          backdrop-filter: blur(4px);
        }
        .pos-photo-tag.is-low {
          background: var(--brand-accent, #B23E25);
          color: #FFFFFF;
        }
        .pos-photo-add {
          position: absolute;
          inset-block-end: 8px;
          inset-inline-end: 8px;
          z-index: 3;
          display: inline-flex;
          align-items: center;
        }
        .pos-photo-plus {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          border: 1px solid rgba(14, 15, 18, 0.1);
          background: rgba(255, 255, 255, 0.96);
          color: var(--ink, #0E0F12);
          font-size: 22px;
          font-weight: 500;
          line-height: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 3px 10px rgba(14, 15, 18, 0.16);
          cursor: pointer;
          transition: transform 0.08s ease, background-color 0.14s ease, color 0.14s ease;
        }
        .pos-photo-plus:hover {
          background: var(--brand, #0E0F12);
          color: #FFFFFF;
        }
        .pos-photo-plus:active {
          transform: scale(0.92);
        }
        .pos-photo-stepper {
          display: inline-flex;
          align-items: center;
          height: 36px;
          border-radius: 10px;
          background: var(--brand, #0E0F12);
          color: #FFFFFF;
          box-shadow: 0 3px 10px rgba(14, 15, 18, 0.22);
          overflow: hidden;
        }
        .pos-photo-step {
          width: 34px;
          height: 36px;
          border: 0;
          background: transparent;
          color: #FFFFFF;
          font-size: 17px;
          font-weight: 600;
          line-height: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .pos-photo-step:active {
          background: rgba(255, 255, 255, 0.14);
        }
        .pos-photo-qty {
          min-width: 24px;
          padding-inline: 2px;
          text-align: center;
          font-family: var(--font-mono);
          font-size: 13px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .pos-photo-body {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 10px 11px 11px;
          flex: 1;
          cursor: pointer;
        }
        .pos-photo-price-row {
          display: flex;
          align-items: baseline;
          gap: 4px;
          flex-wrap: wrap;
        }
        .pos-photo-price {
          font-family: var(--font-mono);
          font-size: 15px;
          font-weight: 700;
          color: var(--ink, #0E0F12);
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .pos-photo-unit {
          font-size: 11.5px;
          color: var(--muted, #5A5E66);
          white-space: nowrap;
        }
        .pos-photo-title {
          margin: 0;
          font-size: 13.5px;
          font-weight: 600;
          line-height: 1.3;
          color: var(--ink, #0E0F12);
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          overflow-wrap: anywhere;
        }
        .pos-photo-title-btn {
          all: unset;
          cursor: pointer;
          display: block;
          width: 100%;
        }
        .pos-photo-title-btn:focus-visible {
          outline: 2px solid var(--brand-accent, #B23E25);
          outline-offset: 2px;
          border-radius: 4px;
        }
        .pos-photo-meta {
          margin-top: auto;
          padding-top: 6px;
          border-top: 1px solid var(--line-subtle, #E7E5DF);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          font-family: var(--font-mono);
          font-size: 11px;
          color: var(--muted, #5A5E66);
          font-variant-numeric: tabular-nums;
        }
        .pos-photo-stock.is-low {
          color: var(--brand-accent, #B23E25);
          font-weight: 600;
        }
        .pos-photo-sku {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          opacity: 0.78;
        }
        .pos-detail-modal,
        .pos-detail-modal .modal-header,
        .pos-detail-modal .modal-body,
        .pos-detail-modal .modal-footer {
          background: #FFFFFF !important;
          backdrop-filter: none !important;
        }
        .pos-detail-body {
          display: grid;
          gap: 14px;
        }
        .pos-detail-media {
          width: 100%;
          aspect-ratio: 16 / 10;
          border-radius: 10px;
          overflow: hidden;
          background: var(--surface-subtle, #F0EFEA);
          border: 1px solid var(--line, #DCDAD4);
        }
        .pos-detail-media img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .pos-detail-price-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
        }
        .pos-detail-price {
          font-family: var(--font-mono);
          font-size: 22px;
          font-weight: 700;
          color: var(--ink, #0E0F12);
          font-variant-numeric: tabular-nums;
        }
        .pos-detail-desc {
          margin: 0;
          font-size: 13.5px;
          line-height: 1.5;
          color: var(--ink-secondary, #50545D);
        }
        .pos-detail-specs {
          margin: 0;
          display: grid;
          gap: 0;
          border: 1px solid var(--line, #DCDAD4);
          border-radius: 10px;
          overflow: hidden;
          background: var(--surface-subtle, #F7F6F4);
        }
        .pos-detail-spec {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
          padding: 9px 12px;
          border-bottom: 1px solid var(--line-subtle, #E7E5DF);
          font-size: 13px;
        }
        .pos-detail-spec:last-child {
          border-bottom: 0;
        }
        .pos-detail-spec dt {
          color: var(--muted, #5A5E66);
        }
        .pos-detail-spec dd {
          margin: 0;
          font-weight: 600;
          color: var(--ink, #0E0F12);
          text-align: end;
        }
        .pos-detail-foot {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
        }
        .pos-detail-stepper {
          display: inline-flex;
          align-items: center;
          height: 46px;
          border-radius: 10px;
          border: 1px solid var(--line, #DCDAD4);
          background: var(--surface, #FFFFFF);
          overflow: hidden;
          flex-shrink: 0;
        }
        .pos-detail-step {
          width: 42px;
          height: 46px;
          border: 0;
          background: transparent;
          color: var(--ink, #0E0F12);
          font-size: 20px;
          font-weight: 500;
          cursor: pointer;
        }
        .pos-detail-step:hover {
          background: var(--surface-subtle, #F0EFEA);
        }
        .pos-detail-qty {
          min-width: 32px;
          text-align: center;
          font-family: var(--font-mono);
          font-size: 15px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .pos-keypad-panel {
          display: grid;
          gap: 10px;
          padding: 14px;
          background: var(--surface, #FFFFFF);
          border: 1px solid var(--line, #DCDAD4);
          border-radius: 12px;
        }
        .pos-keypad-screen {
          min-height: 52px;
          padding: 10px 14px;
          border-radius: 8px;
          background: var(--surface-subtle, #F0EFEA);
          border: 1px solid var(--line, #DCDAD4);
          font-family: var(--font-mono);
          font-size: 20px;
          font-weight: 600;
          letter-spacing: 0.04em;
          color: var(--ink, #0E0F12);
          display: flex;
          align-items: center;
          justify-content: space-between;
          direction: ltr;
        }
        .pos-keypad-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          direction: ltr;
        }
        .pos-keypad-key {
          min-height: 54px;
          border-radius: 10px;
          border: 1px solid var(--line, #DCDAD4);
          background: var(--surface, #FFFFFF);
          color: var(--ink, #0E0F12);
          font-family: var(--font-mono);
          font-size: 20px;
          font-weight: 600;
          cursor: pointer;
        }
        .pos-keypad-key:active {
          background: var(--surface-hover, #ECEBE6);
        }
        .pos-keypad-key.is-fn {
          background: var(--surface-subtle, #F0EFEA);
          color: var(--ink-secondary, #50545D);
          font-size: 16px;
        }
        .pos-status {
          margin: 0;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .pos-dismiss {
          width: 36px !important;
          height: 36px !important;
          min-width: 36px !important;
          min-height: 36px !important;
          padding: 0 !important;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .pos-sticky-col {
          position: sticky;
          top: 84px;
          display: grid;
          gap: 12px;
          min-width: 0;
        }
        .pos-check-panel {
          border: 1px solid var(--line, #E4E7EC);
          border-radius: var(--radius-card, 12px);
          background: var(--surface, #FFFFFF);
          overflow: visible;
        }
        .pos-check-head {
          padding: 8px 12px 8px 20px;
          min-height: 56px;
          border-bottom: 1px solid var(--line-subtle, #EEF0F4);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        [dir='rtl'] .pos-check-head {
          padding: 8px 20px 8px 12px;
        }
        .pos-check-head h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 600;
          color: var(--ink, #111318);
          letter-spacing: -0.015em;
          font-variant-numeric: tabular-nums;
        }
        .pos-text-btn {
          min-height: 44px;
          padding-inline: 10px;
          background: transparent;
          border: 0;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 500;
          color: var(--muted, #666C7A);
          cursor: pointer;
          transition: color 0.14s ease, background-color 0.14s ease;
        }
        .pos-text-btn:hover {
          color: var(--ink, #111318);
          background: var(--surface-subtle, #F3F4F7);
        }
        .pos-check-empty {
          padding: 32px 20px;
          text-align: center;
          color: var(--muted, #666C7A);
          font-size: 14px;
          line-height: 1.4;
        }
        .pos-check-empty > strong {
          display: block;
          margin-bottom: 4px;
          color: var(--ink, #111318);
          font-weight: 600;
        }
        .pos-lines {
          padding: 0 20px;
          max-height: max(120px, calc(100dvh - 560px));
          overflow-y: auto;
          overscroll-behavior: contain;
        }
        .pos-line {
          display: grid;
          gap: 8px;
          padding: 12px 0;
          border-bottom: 1px solid var(--line-subtle, #EEF0F4);
        }
        .pos-line:last-child {
          border-bottom: 0;
        }
        .pos-line-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
        }
        .pos-line-name {
          min-width: 0;
          font-size: 14px;
          font-weight: 500;
          line-height: 1.4;
          color: var(--ink, #111318);
          overflow-wrap: anywhere;
        }
        .pos-line-head > strong {
          flex: 0 0 auto;
          font-size: 14px;
          font-weight: 600;
          color: var(--ink, #111318);
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .pos-line-controls {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .pos-stepper {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-variant-numeric: tabular-nums;
        }
        .pos-stepper-qty {
          min-width: 36px;
          text-align: center;
          font-size: 15px;
          font-weight: 600;
          color: var(--ink, #111318);
        }
        .pos-qty-btn {
          width: 36px !important;
          height: 36px !important;
          min-width: 36px !important;
          min-height: 36px !important;
          padding: 0 !important;
          border-radius: 8px !important;
          background: var(--surface-subtle, #F3F4F7) !important;
          border: 1px solid var(--line, #E4E7EC) !important;
          color: var(--ink, #111318) !important;
          font-size: 18px !important;
          font-weight: 600 !important;
          line-height: 1 !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 0.12s ease, border-color 0.12s ease;
        }
        .pos-qty-btn:hover {
          background: var(--line, #E4E7EC) !important;
        }
        .pos-unit-pills {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          padding: 2px;
          border-radius: 10px;
          background: var(--chip-bg, #EEF0F5);
        }
        .pos-unit-pill {
          min-height: 32px;
          padding-inline: 12px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: var(--muted, #666C7A);
          font-size: 13px;
          font-weight: 500;
          line-height: 1.2;
          white-space: nowrap;
          cursor: pointer;
        }
        .pos-unit-pill.is-active {
          background: var(--surface, #FFFFFF);
          color: var(--ink, #111318);
          font-weight: 700;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
        }
        .pos-check-total {
          padding: 16px 20px;
          border-top: 1px solid var(--line-subtle, #EEF0F4);
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
        }
        .pos-check-total > span {
          font-size: 15px;
          font-weight: 600;
          color: var(--ink, #111318);
        }
        .pos-check-total > strong {
          font-size: 24px;
          font-weight: 700;
          color: var(--ink, #111318);
          letter-spacing: -0.02em;
          line-height: 1.15;
          font-variant-numeric: tabular-nums;
        }
        .pos-check-pay {
          padding: 16px 20px 20px;
          border-top: 1px solid var(--line-subtle, #EEF0F4);
          display: grid;
          gap: 12px;
        }
        .pos-tender {
          display: grid;
          gap: 12px;
          min-width: 0;
        }
        .pos-pay-tabs {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 2px;
          padding: 2px;
          border-radius: 10px;
          background: var(--chip-bg, #EEF0F5);
        }
        .pos-pay-tabs > button {
          min-height: 44px;
          padding-inline: 8px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: var(--muted, #666C7A);
          font-size: 14px;
          font-weight: 500;
          line-height: 1.2;
          text-align: center;
          cursor: pointer;
        }
        .pos-pay-tabs > button.is-active {
          background: var(--surface, #FFFFFF);
          color: var(--ink, #111318);
          font-weight: 700;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
        }
        .pos-tender-chips {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .pos-tender-chip {
          min-height: 44px;
          padding-inline: 8px;
          border-radius: 10px;
          background: var(--surface, #FFFFFF);
          border: 1px solid var(--line, #E4E7EC);
          color: var(--ink, #111318);
          font-size: 15px;
          font-weight: 500;
          font-variant-numeric: tabular-nums;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          cursor: pointer;
          transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
        }
        .pos-tender-chip:hover:not(:disabled) {
          border-color: var(--border-strong, #CBD5E1);
        }
        .pos-tender-chip:disabled {
          opacity: 0.48;
          cursor: not-allowed;
        }
        .pos-tender-chip.is-active {
          background: var(--brand, #18181B) !important;
          border-color: var(--brand, #18181B) !important;
          color: #FFFFFF !important;
          font-weight: 600;
        }
        .pos-cash-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .pos-cash-row .pos-input {
          flex: 1 1 140px;
        }
        .pos-change {
          font-size: 14px;
          color: var(--muted, #666C7A);
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .pos-change > strong {
          color: var(--ink, #111318);
          font-weight: 700;
        }
        .pos-input {
          width: 100%;
          min-width: 0;
          min-height: 48px;
          padding: 0 14px;
          border: 1px solid var(--line, #E4E7EC);
          border-radius: 10px;
          background: var(--surface, #FFFFFF);
          color: var(--ink, #111318);
          font: inherit;
          font-size: 16px;
          font-variant-numeric: tabular-nums;
        }
        .pos-input:focus-visible {
          outline: 2px solid var(--cobalt, #2563EB);
          outline-offset: 1px;
          border-color: var(--cobalt, #2563EB);
        }
        .pos-pay-hint {
          font-size: 14px;
          line-height: 1.4;
          color: var(--muted, #666C7A);
        }
        .pos-pay-hint > strong {
          color: var(--ink, #111318);
        }
        .pos-nasiya,
        .pos-split {
          display: grid;
          gap: 12px;
          min-width: 0;
        }
        .pos-nasiya-facts {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          font-size: 13px;
          color: var(--muted, #666C7A);
          font-variant-numeric: tabular-nums;
        }
        .pos-nasiya-facts strong {
          color: var(--ink, #111318);
        }
        .pos-nasiya .notice {
          margin: 0;
        }
        .pos-split-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px 8px;
        }
        .pos-split-field {
          display: grid;
          gap: 4px;
          min-width: 0;
        }
        .pos-split-field > span {
          font-size: 12px;
          line-height: 1.3;
          color: var(--muted, #666C7A);
        }
        .pos-checkout-cta {
          width: 100%;
          min-height: 52px !important;
          border-radius: 12px !important;
          background: var(--brand, #18181B) !important;
          border-color: var(--brand, #18181B) !important;
          color: #FFFFFF !important;
          font-size: 16px !important;
          font-weight: 600 !important;
        }
        .pos-checkout-cta:hover:not(:disabled) {
          background: var(--brand-hover, #27272A) !important;
          border-color: var(--brand-hover, #27272A) !important;
        }
        .pos-recents {
          display: grid;
          gap: 4px;
        }
        .pos-recents-toggle {
          justify-self: start;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .pos-recent-chevron {
          transition: transform 0.16s ease;
          color: var(--muted, #666C7A);
        }
        .pos-recent-chevron.is-open {
          transform: rotate(180deg);
        }
        .pos-recents-list {
          display: grid;
        }
        .pos-recent-row {
          width: 100%;
          min-height: 48px;
          background: transparent;
          border: 0;
          border-bottom: 1px solid var(--line-subtle, #EEF0F4);
          padding: 8px 4px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 14px;
          color: var(--ink, #111318);
          text-align: start;
          cursor: pointer;
          font-variant-numeric: tabular-nums;
        }
        .pos-recent-row:last-child {
          border-bottom: 0;
        }
        .pos-recent-row:hover {
          background: var(--surface-subtle, #F3F4F7);
        }
        .pos-recent-no {
          font-family: ${MONO_FONT};
          font-size: 13px;
          color: var(--ink-secondary, #3B3F4A);
        }
        .pos-recent-meta {
          display: grid;
          gap: 3px;
          min-width: 0;
        }
        .pos-recent-sub {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .pos-recent-fee {
          font-size: 11.5px;
          color: var(--muted, #5A5E66);
          background: var(--surface-subtle, #F0EFEA);
          padding: 1px 6px;
          border-radius: 5px;
          white-space: nowrap;
        }
        .pos-recent-status {
          font-size: 11px;
          font-weight: 600;
          padding: 1px 6px;
          border-radius: 5px;
          white-space: nowrap;
        }
        .pos-recent-status.is-paid {
          background: var(--success-soft, #E9F5EF);
          color: var(--success-ink, #165B3E);
        }
        .pos-recent-status.is-nasiya {
          background: var(--brand-accent-soft, #F3E6E2);
          color: var(--brand-accent-ink, #8F2E19);
        }
        .pos-recent-status.is-partial {
          background: var(--saffron-soft, #FDF5E6);
          color: var(--warning-ink, #7A4606);
        }
        .pos-cartbar-spacer {
          height: 80px;
        }
        .pos-cartbar {
          position: fixed;
          inset-inline: 16px;
          bottom: calc(var(--bottom-nav-h, 0px) + env(safe-area-inset-bottom, 0px) + 12px);
          z-index: 70;
          display: flex;
          align-items: center;
          gap: 12px;
          min-height: 56px;
          padding: 0 16px;
          border: 0;
          border-radius: 14px;
          background: var(--brand, #18181B);
          color: #FFFFFF;
          font: inherit;
          font-size: 16px;
          font-weight: 600;
          text-align: start;
          box-shadow: var(--shadow-pill, 0 4px 14px rgba(15, 23, 42, 0.08));
          cursor: pointer;
        }
        .pos-cartbar-count {
          min-width: 28px;
          height: 28px;
          padding-inline: 8px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.18);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          font-variant-numeric: tabular-nums;
        }
        .pos-cartbar-label {
          flex: 1 1 auto;
          min-width: 0;
        }
        .pos-cartbar-total {
          font-size: 17px;
          font-weight: 700;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .pos-cartpage {
          position: fixed;
          inset: 0;
          z-index: 1200;
          display: flex;
          flex-direction: column;
          background: var(--canvas, #F7F8FA);
          color: var(--ink, #111318);
          overscroll-behavior: contain;
        }
        .pos-cartpage-head {
          flex: 0 0 auto;
          padding: calc(env(safe-area-inset-top, 0px) + 4px) 8px 4px 16px;
          background: var(--surface, #FFFFFF);
          border-bottom: 1px solid var(--line, #E4E7EC);
        }
        [dir='rtl'] .pos-cartpage-head {
          padding: calc(env(safe-area-inset-top, 0px) + 4px) 16px 4px 8px;
        }
        .pos-cartpage-body {
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          padding: 16px;
          display: grid;
          gap: 20px;
          align-content: start;
          -webkit-overflow-scrolling: touch;
        }
        .pos-cartpage-body .pos-qty-btn {
          width: 44px !important;
          height: 44px !important;
        }
        .pos-cartpage-body .pos-unit-pill {
          min-height: 40px;
        }
        .pos-cartpage-body .pos-tender-chip {
          min-height: 48px;
        }
        .pos-cartpage-foot {
          flex: 0 0 auto;
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
          background: var(--surface, #FFFFFF);
          border-top: 1px solid var(--line, #E4E7EC);
        }
        .pos-foot-total {
          display: grid;
          gap: 2px;
          min-width: 0;
          flex: 0 0 auto;
        }
        .pos-foot-total > span {
          font-size: 13px;
          line-height: 1.2;
          color: var(--muted, #666C7A);
        }
        .pos-foot-total > strong {
          font-size: 22px;
          font-weight: 700;
          line-height: 1.1;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .pos-cartpage-foot .pos-checkout-cta {
          flex: 1 1 auto;
          width: auto;
          min-width: 0;
        }
        .pos-line-controls .pos-unit-pills {
          flex-shrink: 0;
        }
        @media (min-width: 700px) {
          .dashboard-grid.pos-layout {
            grid-template-columns: minmax(0, 1fr) minmax(300px, 340px);
            gap: 16px;
          }
          .pos-sticky-col {
            position: sticky;
            top: 84px;
          }
        }
        @media (min-width: 1180px) {
          .dashboard-grid.pos-layout {
            grid-template-columns: minmax(0, 1.55fr) minmax(340px, 1fr);
            gap: 20px;
          }
        }
        @media (min-width: 700px) {
          .pos-pay-tabs {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
          .pos-pay-tabs > button {
            padding-inline: 2px;
            font-size: 13px;
          }
          .pos-check-pay {
            padding: 12px 16px 16px;
          }
        }
        @media (min-width: 1280px) {
          .pos-tender-chips {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
          .pos-tender-chip {
            padding-inline: 4px;
            font-size: 13px;
          }
        }
        @media (max-width: 1180px), (pointer: coarse) {
          .pos-qty-btn {
            width: 44px !important;
            height: 44px !important;
          }
          .pos-unit-pill {
            min-height: 40px;
          }
          .pos-dismiss {
            width: 44px !important;
            height: 44px !important;
            min-width: 44px !important;
            min-height: 44px !important;
          }
          .pos-preset-row,
          .pos-preset-util {
            min-height: 44px;
          }
          .pos-offline-pill,
          .pos-scanner-presets > summary,
          .pos-intro-controls .button.primary.small {
            height: 44px !important;
            min-height: 44px !important;
          }
        }
        @media (max-width: 960px) {
          .pos-page-intro {
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            flex-wrap: wrap;
            gap: 10px 8px;
          }
          .pos-intro-primary {
            display: contents;
          }
          .pos-intro-primary > h1 {
            order: 1;
            margin-inline-end: auto !important;
          }
          .pos-intro-controls {
            order: 2;
          }
          .pos-scanner-presets {
            order: 3;
          }
        }
        @media (max-width: 699px) {
          .pos-page-intro {
            flex-wrap: nowrap;
          }
          .pos-intro-primary > h1 {
            display: none;
          }
          .pos-scanner-presets {
            order: 1;
          }
          .pos-intro-controls {
            order: 2;
            margin-inline-start: auto;
            flex-wrap: nowrap;
          }
          .pos-offline-pill,
          .pos-scanner-presets > summary {
            height: 44px !important;
            min-height: 44px !important;
          }
          .pos-intro-controls .button.primary.small {
            height: 44px !important;
            min-height: 44px !important;
          }
          .pos-scanner-presets .task-quick-panel {
            inset-inline-start: 0;
            inset-inline-end: auto;
            width: min(332px, calc(100vw - 32px));
          }
          .pos-cats {
            margin-inline: -16px;
            padding-inline: 16px;
            scroll-padding-inline: 16px;
          }
        }
      `}</style>

      {/* Clean 2-Column Aligned Page Intro: Касса + Сканер·демо above left col; Онлайн/Офлайн above right col */}
      <div className="page-intro pos-page-intro">
        <div className="pos-intro-primary">
          <h1>{pt('posRegisterTitle')}</h1>

          <details ref={presetsRef} className="task-quick-filters pos-scanner-presets">
            <summary aria-controls={presetsPanelId}>
              <BarcodeMenuIcon />
              <span>{pt('scannerPresetsLabel')}</span>
              <ChevronDownIcon className="pos-presets-chevron" />
              {muted && <span className="active-filter-dot" />}
            </summary>
            <div id={presetsPanelId} className="task-quick-panel">
              {presetItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`pos-preset-row ${item.danger ? 'danger' : ''}`.trim()}
                  onClick={() => handlePresetClick(item)}
                >
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{item.label}</span>
                  <span dir="ltr" className="pos-preset-code">
                    {item.code.length > 14 ? `${item.code.slice(0, 11)}…` : item.code}
                  </span>
                </button>
              ))}

              <div className="pos-preset-footer">
                <button
                  type="button"
                  className="pos-preset-util"
                  onClick={handleBakeBatch}
                >
                  <span>{pt('bakeTandoorShort')}</span>
                </button>
                <button
                  type="button"
                  className="pos-preset-util"
                  onClick={() => setMuted((m) => !m)}
                  title={muted ? pt('soundOff') : pt('soundOn')}
                >
                  <SoundIcon muted={muted} />
                  <span>{muted ? pt('soundOff') : pt('soundOn')}</span>
                </button>
              </div>
            </div>
          </details>
        </div>

        <div className="toolbar-actions pos-intro-controls">
          <button
            type="button"
            className={`button small pos-offline-pill ${offlineMode ? 'is-offline' : 'secondary'}`.trim()}
            aria-pressed={offlineMode}
            title={offlineMode ? pt('offlineToggleHint') : pt('onlineToggleHint')}
            onClick={() => setOfflineMode((v) => !v)}
          >
            <span
              aria-hidden="true"
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: offlineMode ? '#D97706' : '#059669',
                boxShadow: offlineMode
                  ? '0 0 0 3px rgba(217, 119, 6, 0.16)'
                  : '0 0 0 3px rgba(5, 150, 105, 0.14)',
                flexShrink: 0,
              }}
            />
            <span>{offlineMode ? pt('offlineShort') : pt('onlineShort')}</span>
            {offlineMode && offlineQueue.length > 0 && (
              <span
                dir="ltr"
                style={{
                  background: 'rgba(217, 119, 6, 0.16)',
                  color: '#92400E',
                  borderRadius: 5,
                  padding: '1px 6px',
                  fontSize: 11,
                  fontFamily: MONO_FONT,
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatTrimmedQty(offlineQueue.length, lang)}
              </span>
            )}
          </button>

          {offlineQueue.length > 0 && (
            <button
              type="button"
              className="button primary small"
              style={{
                height: 38,
                minHeight: 38,
                borderRadius: 9,
                background: 'var(--brand, #18181B)',
                borderColor: 'var(--brand, #18181B)',
                color: '#FFFFFF',
              }}
              onClick={handleSyncOfflineQueue}
              disabled={submitting}
            >
              <span>{pt('syncShort')}</span>
              <span
                dir="ltr"
                style={{
                  background: 'rgba(255, 255, 255, 0.2)',
                  borderRadius: 5,
                  padding: '1px 6px',
                  fontSize: 11,
                  fontFamily: MONO_FONT,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatTrimmedQty(offlineQueue.length, lang)}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Cashier Workstation: Scanner + Catalog left, Check flush right */}
      <div className="dashboard-grid pos-layout" style={{ alignItems: 'start' }}>
        {/* Left Column: Full-Width Scanner Bar + Scan Notice + 3-Column Product Catalog */}
        <div className="pos-left-col">
          <ScannerDock
            lang={lang}
            t={t}
            onScanCode={handleScanCode}
            lastScanResult={lastScanResult}
            products={products}
            scanning={scanning}
            muted={muted}
            query={catalogQuery}
            onQueryChange={setCatalogQuery}
          />

          {statusMsg && !cartOpen && (
            <div className={`notice pos-status ${statusMsg.tone === 'error' ? 'error' : 'success'}`}>
              <span>{statusMsg.text}</span>
              <button
                type="button"
                className="icon-button pos-dismiss"
                onClick={() => setStatusMsg(null)}
                aria-label={t('common.close')}
              >
                ×
              </button>
            </div>
          )}

          <section className="pos-catalog-panel" aria-label={pt('quickTilesTitle')}>
            {phone && (
              <div className="pos-terminal-display" data-testid="pos-terminal-display">
                <div className="pos-td-top">
                  <div className="pos-td-left">
                    <span className="pos-td-kicker">
                      {posTerm.saleTotal}
                      {cart.length > 0 ? ` · ${formatTrimmedQty(cart.length, lang)} ${posTerm.itemsShort}` : ''}
                    </span>
                    <strong className="pos-td-amount">
                      <bdi dir={dir}>{formatAfn(subtotalAfn, lang)}</bdi>
                    </strong>
                    {cart.length === 0 && <span className="pos-td-sub">{posTerm.emptyTicket}</span>}
                  </div>
                  <button
                    type="button"
                    className="pos-td-cta"
                    disabled={cart.length === 0}
                    onClick={openCart}
                    data-testid="pos-terminal-charge-btn"
                  >
                    {posTerm.openTicket}
                  </button>
                </div>
                <div className="pos-td-mults" role="group" aria-label="Multiplier">
                  {[1, 2, 5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pos-mult-btn ${qtyMult === m ? 'is-active' : ''}`}
                      aria-pressed={qtyMult === m}
                      onClick={() => setQtyMult(m)}
                    >
                      ×{m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pos-controls-row">
              <Segmented
                options={[
                  { value: 'tiles', label: posTerm.modeTiles, testId: 'pos-mode-tiles' },
                  { value: 'keypad', label: posTerm.modeKeypad, testId: 'pos-mode-keypad' },
                ]}
                value={posMode}
                onChange={setPosMode}
                ariaLabel={pt('quickTilesTitle')}
              />

              {!phone && (
                <div className="pos-mult-bar" role="group" aria-label="Multiplier">
                  {[1, 2, 5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pos-mult-btn ${qtyMult === m ? 'is-active' : ''}`}
                      aria-pressed={qtyMult === m}
                      onClick={() => setQtyMult(m)}
                    >
                      ×{m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {posMode === 'keypad' ? (
              <div className="pos-keypad-panel" data-testid="pos-keypad-panel">
                <div className="pos-keypad-screen">
                  <span>{keypadBuf || posTerm.keypadPlaceholder}</span>
                </div>
                <div className="pos-keypad-grid">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className="pos-keypad-key"
                      onClick={() => setKeypadBuf((b) => (b.length < 18 ? b + d : b))}
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pos-keypad-key is-fn"
                    onClick={() => setKeypadBuf('')}
                  >
                    {posTerm.keypadClear}
                  </button>
                  <button
                    type="button"
                    className="pos-keypad-key"
                    onClick={() => setKeypadBuf((b) => (b.length < 18 ? b + '0' : b))}
                  >
                    0
                  </button>
                  <button
                    type="button"
                    className="pos-keypad-key is-fn"
                    aria-label="Backspace"
                    onClick={() => setKeypadBuf((b) => b.slice(0, -1))}
                  >
                    ⌫
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ width: '100%', minHeight: 48 }}
                  disabled={!keypadBuf.trim() || scanning}
                  onClick={handleKeypadSubmit}
                  data-testid="pos-keypad-submit"
                >
                  {posTerm.keypadScan}
                </button>
              </div>
            ) : (
              <>
                <div className="pos-cats" role="group" aria-label={pt('quickTilesTitle')}>
                  {categoryTabs.map((cat) => {
                    const active = tileCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        className={active ? 'is-active' : ''}
                        onClick={() => setTileCategory(cat.id)}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {filteredTiles.length === 0 ? (
                  <EmptyState title={t('common.empty')} subtitle={pt('catalogEmptySub')} />
                ) : (
                  <div className="pos-catalog-grid" data-testid="pos-terminal-grid">
                    {filteredTiles.map((p) => {
                      const inCart = cartQtyByProduct.get(p.id) || 0;
                      const isLow = Number(p.stock_qty || 0) <= Number(p.min_stock_qty ?? 5);
                      const isPharma = p.category === 'pharmacy' || Boolean(p.afda_reg_no);
                      const title = pickLocalized(p, 'name', lang) || p.name_ru || p.name_en;
                      const unitLabel = t(`pos.unit.${p.unit}`, p.unit);
                      return (
                        <article
                          key={p.id}
                          className={`pos-photo-card ${inCart > 0 ? 'has-qty' : ''}`.trim()}
                          data-testid={`pos-product-card-${p.id}`}
                        >
                          <div
                            className="pos-photo-well"
                            onClick={() => handleOpenProductDetail(p)}
                          >
                            <img
                              src={p.image_url || '/media/tea.jpg'}
                              alt={title}
                              className="pos-photo-img"
                              loading="lazy"
                              decoding="async"
                            />
                            {(isPharma || isLow) && (
                              <div className="pos-photo-badges">
                                {isPharma && <span className="pos-photo-tag">AFDA</span>}
                                {isLow && (
                                  <span className="pos-photo-tag is-low">{posTerm.lowTag}</span>
                                )}
                              </div>
                            )}

                            <div
                              className="pos-photo-add"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {inCart > 0 ? (
                                <div className="pos-photo-stepper">
                                  <button
                                    type="button"
                                    className="pos-photo-step"
                                    aria-label={`${posTerm.decQuickLabel}: ${title}`}
                                    data-testid={`pos-card-dec-${p.id}`}
                                    onClick={() => handleDecrementProduct(p)}
                                  >
                                    −
                                  </button>
                                  <span className="pos-photo-qty" aria-live="polite">
                                    {formatTrimmedQty(inCart, lang)}
                                  </span>
                                  <button
                                    type="button"
                                    className="pos-photo-step"
                                    aria-label={`${posTerm.incQuickLabel}: ${title}`}
                                    data-testid={`pos-card-inc-${p.id}`}
                                    onClick={() => {
                                      addProductToCart(p, {
                                        saleUnit: p.unit || 'unit',
                                        qty: qtyMult,
                                      });
                                      if (qtyMult !== 1) setQtyMult(1);
                                    }}
                                  >
                                    +
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="pos-photo-plus"
                                  aria-label={`${posTerm.addQuickLabel}: ${title}`}
                                  data-testid={`pos-card-add-${p.id}`}
                                  onClick={() => {
                                    addProductToCart(p, {
                                      saleUnit: p.unit || 'unit',
                                      qty: qtyMult,
                                    });
                                    if (qtyMult !== 1) setQtyMult(1);
                                  }}
                                >
                                  +
                                </button>
                              )}
                            </div>
                          </div>

                          <div
                            className="pos-photo-body"
                            onClick={() => handleOpenProductDetail(p)}
                          >
                            <div className="pos-photo-price-row">
                              <strong className="pos-photo-price">
                                <bdi dir={dir}>{formatAfn(p.price_afn, lang)}</bdi>
                              </strong>
                              <span className="pos-photo-unit">/ {unitLabel}</span>
                            </div>
                            <h3 className="pos-photo-title">
                              <button
                                type="button"
                                className="pos-photo-title-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenProductDetail(p);
                                }}
                                data-testid={`pos-card-open-${p.id}`}
                              >
                                {title}
                              </button>
                            </h3>
                            <div className="pos-photo-meta">
                              <span className={`pos-photo-stock ${isLow ? 'is-low' : ''}`}>
                                {formatTrimmedQty(p.stock_qty, lang)} {unitLabel}
                              </span>
                              <span className="pos-photo-sku" dir="ltr">
                                {p.sku || `#${p.id}`}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* Right Column: active check (tablet/desktop) + recent receipts. Phones use the bottom bar + full-page check. */}
        <div className="pos-sticky-col">
          {!phone && (
            <section className="pos-check-panel" aria-label={pt('currentCheckTitle')}>
              <div className="pos-check-head">
                <h2>
                  {pt('currentCheckTitle')}
                  {cart.length > 0 ? ` (${formatTrimmedQty(cart.length, lang)})` : ''}
                </h2>
                {cart.length > 0 && (
                  <button type="button" className="pos-text-btn" onClick={handleClearVoidCart}>
                    {pt('clearCheckBtn')}
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="pos-check-empty">
                  <strong>{pt('cartEmptyTitle')}</strong>
                  <span>{pt('cartEmptySub')}</span>
                </div>
              ) : (
                <div className="pos-lines">{cart.map(renderLine)}</div>
              )}

              {cart.length > 0 && (
                <div className="pos-check-total">
                  <span>{pt('totalDue')}</span>
                  <strong>
                    <bdi dir={dir}>{formatAfn(subtotalAfn, lang)}</bdi>
                  </strong>
                </div>
              )}

              <div className="pos-check-pay">
                {renderTender()}
                {chargeButton}
              </div>
            </section>
          )}

          {recentReceipts.length > 0 && (
            <div className="pos-recents">
              <button
                type="button"
                className="pos-text-btn pos-recents-toggle"
                aria-expanded={recentOpen}
                onClick={() => setRecentOpen((v) => !v)}
              >
                <span>
                  {pt('recentReceiptsShort')} ({formatTrimmedQty(recentReceipts.length, lang)})
                </span>
                <ChevronDownIcon className={`pos-recent-chevron ${recentOpen ? 'is-open' : ''}`.trim()} />
              </button>

              {recentOpen && (
                <div className="pos-recents-list">
                  {recentReceipts.map((r) => {
                    const payStatus = getReceiptPaymentStatus(r, lang);
                    return (
                      <button
                        key={r.id || r.client_receipt_uuid}
                        type="button"
                        className="pos-recent-row"
                        onClick={() => {
                          setLastReceipt(r);
                          setReceiptModalOpen(true);
                        }}
                      >
                        <span className="pos-recent-meta">
                          <span dir="ltr" className="pos-recent-no">
                            {r.receipt_no}
                          </span>
                          <span className="pos-recent-sub">
                            <span className="pos-recent-fee">
                              {pt('recentFeeShort')}:{' '}
                              <bdi dir={dir}>{formatAfn(r.fee_afn ?? 0, lang)}</bdi>
                            </span>
                            <span className={`pos-recent-status is-${payStatus.key}`}>
                              {payStatus.label}
                            </span>
                          </span>
                        </span>
                        <strong className="number-value" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                          <bdi dir={dir}>{formatAfn(r.total_afn, lang)}</bdi>
                        </strong>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {phone && cart.length > 0 && !cartOpen && !detailProduct && (
          <>
            <div className="pos-cartbar-spacer" aria-hidden="true" />
            <button type="button" className="pos-cartbar" onClick={openCart}>
              <span className="pos-cartbar-count" dir="ltr">
                {formatTrimmedQty(cart.length, lang)}
              </span>
              <span className="pos-cartbar-label">{pt('currentCheckTitle')}</span>
              <strong className="pos-cartbar-total">
                <bdi dir={dir}>{formatAfn(subtotalAfn, lang)}</bdi>
              </strong>
              <ChevronUpIcon />
            </button>
          </>
        )}
      </div>

      {phone &&
        cartOpen &&
        createPortal(
          <div
            className="pos-cartpage"
            dir={dir}
            role="dialog"
            aria-modal="true"
            aria-label={pt('currentCheckTitle')}
          >
            <div className="pos-cartpage-head">
              <PageHeader
                title={pt('currentCheckTitle')}
                meta={formatTrimmedQty(cart.length, lang)}
                actions={
                  <>
                    <button type="button" className="pos-text-btn" onClick={handleClearVoidCart}>
                      {pt('clearCheckBtn')}
                    </button>
                    <button
                      type="button"
                      className="icon-button pos-dismiss"
                      onClick={closeCart}
                      aria-label={t('common.close')}
                    >
                      <CloseIcon />
                    </button>
                  </>
                }
              />
            </div>
            <div className="pos-cartpage-body">
              {statusMsg && statusMsg.tone === 'error' && (
                <div className="notice pos-status error">
                  <span>{statusMsg.text}</span>
                </div>
              )}
              <DataCardList label={pt('currentCheckTitle')}>{cart.map(renderLine)}</DataCardList>
              {renderTender()}
            </div>
            <div className="pos-cartpage-foot">
              <div className="pos-foot-total">
                <span>{pt('totalDue')}</span>
                <strong>
                  <bdi dir={dir}>{formatAfn(subtotalAfn, lang)}</bdi>
                </strong>
              </div>
              {chargeButton}
            </div>
          </div>,
          document.body
        )}

      {/* PRODUCT DETAIL MODAL (Storefront-style photo & description card) */}
      {(() => {
        if (!detailProduct) return null;
        const p = detailProduct;
        const dTitle = pickLocalized(p, 'name', lang) || p.name_ru || p.name_en;
        const dUnit = t(`pos.unit.${p.unit}`, p.unit);
        const dInCart = cartQtyByProduct.get(p.id) || 0;
        const dIsLow = Number(p.stock_qty || 0) <= Number(p.min_stock_qty ?? 5);
        const dIsPharma = p.category === 'pharmacy' || Boolean(p.afda_reg_no);
        const dIsHot = Number(p.thermobox_temp_c || 0) >= 60;
        const dDesc =
          pickLocalized(p, 'description', lang) ||
          (dIsPharma ? posTerm.descPharma : dIsHot ? posTerm.descHot : posTerm.descDefault);
        const dStorage = dIsHot
          ? posTerm.storageHot
          : dIsPharma
          ? posTerm.storagePharma
          : posTerm.storageStd;
        const dPrice = Number(p.price_afn || 0);

        return (
          <Modal
            open={Boolean(detailProduct)}
            onClose={() => setDetailProduct(null)}
            title={dTitle}
            dir={dir}
            className="pos-detail-modal"
            footer={
              dInCart > 0 ? (
                <div className="pos-detail-foot">
                  <div className="pos-detail-stepper">
                    <button
                      type="button"
                      className="pos-detail-step"
                      aria-label={posTerm.decQuickLabel}
                      onClick={() => handleDecrementProduct(p)}
                    >
                      −
                    </button>
                    <span className="pos-detail-qty">{formatTrimmedQty(dInCart, lang)}</span>
                    <button
                      type="button"
                      className="pos-detail-step"
                      aria-label={posTerm.incQuickLabel}
                      onClick={() => addProductToCart(p, { saleUnit: p.unit || 'unit', qty: 1 })}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary"
                    style={{ flex: 1, minHeight: 46 }}
                    data-testid="pos-detail-go-ticket-btn"
                    onClick={() => {
                      setDetailProduct(null);
                      if (phone) openCart();
                    }}
                  >
                    {posTerm.goToTicketBtn} · <bdi dir={dir}>{formatAfn(dPrice * dInCart, lang)}</bdi>
                  </button>
                </div>
              ) : (
                <div className="pos-detail-foot">
                  <div className="pos-detail-stepper">
                    <button
                      type="button"
                      className="pos-detail-step"
                      aria-label={posTerm.decQuickLabel}
                      onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <span className="pos-detail-qty">{formatTrimmedQty(detailQty, lang)}</span>
                    <button
                      type="button"
                      className="pos-detail-step"
                      aria-label={posTerm.incQuickLabel}
                      onClick={() => setDetailQty((q) => q + 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary"
                    style={{ flex: 1, minHeight: 46 }}
                    data-testid="pos-detail-add-btn"
                    onClick={() => {
                      addProductToCart(p, { saleUnit: p.unit || 'unit', qty: detailQty });
                      setDetailProduct(null);
                    }}
                  >
                    {posTerm.addToTicketBtn} · <bdi dir={dir}>{formatAfn(dPrice * detailQty, lang)}</bdi>
                  </button>
                </div>
              )
            }
          >
            <div className="pos-detail-body" data-testid="pos-product-detail-modal">
              <div className="pos-detail-media">
                <img src={p.image_url || '/media/tea.jpg'} alt={dTitle} />
              </div>

              <div className="pos-detail-price-bar">
                <div>
                  <strong className="pos-detail-price">
                    <bdi dir={dir}>{formatAfn(dPrice, lang)}</bdi>
                  </strong>{' '}
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>/ {dUnit}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {dIsPharma && <Badge tone="sky">AFDA</Badge>}
                  {p.halal_certified && !dIsPharma && (
                    <Badge tone="emerald">{posTerm.halalBadge}</Badge>
                  )}
                  <Badge tone={dIsLow ? 'rose' : 'emerald'}>
                    {dIsLow ? posTerm.lowTag : posTerm.inStockTag}
                  </Badge>
                </div>
              </div>

              <p className="pos-detail-desc">{dDesc}</p>

              <dl className="pos-detail-specs">
                <div className="pos-detail-spec">
                  <dt>{posTerm.detailStock}</dt>
                  <dd style={{ fontFamily: MONO_FONT, color: dIsLow ? 'var(--brand-accent)' : undefined }}>
                    {formatTrimmedQty(p.stock_qty, lang)} {dUnit}
                  </dd>
                </div>
                <div className="pos-detail-spec">
                  <dt>{posTerm.detailMinStock}</dt>
                  <dd style={{ fontFamily: MONO_FONT }}>
                    {formatTrimmedQty(p.min_stock_qty ?? 5, lang)} {dUnit}
                  </dd>
                </div>
                {p.sku && (
                  <div className="pos-detail-spec">
                    <dt>{posTerm.detailSku}</dt>
                    <dd dir="ltr" style={{ fontFamily: MONO_FONT }}>{p.sku}</dd>
                  </div>
                )}
                {p.barcode && (
                  <div className="pos-detail-spec">
                    <dt>{posTerm.detailBarcode}</dt>
                    <dd dir="ltr" style={{ fontFamily: MONO_FONT }}>{p.barcode}</dd>
                  </div>
                )}
                {p.inn_generic && (
                  <div className="pos-detail-spec">
                    <dt>{posTerm.detailInn}</dt>
                    <dd>{p.inn_generic}</dd>
                  </div>
                )}
                {(p.dosage || p.form) && (
                  <div className="pos-detail-spec">
                    <dt>{posTerm.detailDosage}</dt>
                    <dd>{[p.dosage, p.form].filter(Boolean).join(' · ')}</dd>
                  </div>
                )}
                {p.afda_reg_no && (
                  <div className="pos-detail-spec">
                    <dt>{posTerm.detailAfda}</dt>
                    <dd dir="ltr" style={{ fontFamily: MONO_FONT }}>{p.afda_reg_no}</dd>
                  </div>
                )}
                <div className="pos-detail-spec">
                  <dt>{posTerm.detailStorage}</dt>
                  <dd>{dStorage}</dd>
                </div>
              </dl>
            </div>
          </Modal>
        );
      })()}

      {/* AFDA EXPIRED MEDICINE HARD BLOCK MODAL */}
      <Modal
        open={Boolean(expiredModalData)}
        onClose={() => setExpiredModalData(null)}
        title={t('pos.scannerExpired')}
        subtitle={
          expiredModalData?.gtin ? (
            <span dir="ltr" style={{ fontFamily: MONO_FONT, fontSize: 12 }}>
              GTIN {expiredModalData.gtin}
            </span>
          ) : undefined
        }
        dir={dir}
        footer={
          <button
            type="button"
            className="button danger"
            onClick={() => setExpiredModalData(null)}
          >
            {t('common.confirm')}
          </button>
        }
      >
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="notice error" style={{ margin: 0 }}>
            {expiredModalData?.message || pt('expiredDefaultMsg')}
          </div>
          <div style={{ fontSize: 13, color: '#666C7A' }}>
            {pt('batchLabel')}:{' '}
            <strong dir="ltr" style={{ fontFamily: MONO_FONT, color: '#111318' }}>
              {expiredModalData?.batch_no}
            </strong>{' '}
            · {pt('expiryLabel')}:{' '}
            <strong dir="ltr" style={{ fontFamily: MONO_FONT, color: '#111318' }}>
              {expiredModalData?.expiry_date}
            </strong>
            . {pt('afdaAuditNote')}
          </div>
        </div>
      </Modal>

      {/* 3-SECOND QUICK-SKU CREATION MODAL */}
      <Modal
        open={Boolean(quickSkuModal)}
        onClose={() => setQuickSkuModal(null)}
        title={t('pos.quickSkuTitle')}
        subtitle={
          <span dir="ltr" style={{ fontFamily: MONO_FONT, fontSize: 12 }}>
            {quickSkuModal?.barcode || ''}
          </span>
        }
        dir={dir}
        footer={
          <>
            <button
              type="button"
              className="button secondary"
              onClick={() => setQuickSkuModal(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              form={quickSkuFormId}
              className="button primary"
              style={{
                background: 'var(--brand, #18181B)',
                borderColor: 'var(--brand, #18181B)',
                color: '#FFFFFF',
              }}
              disabled={quickSkuSaving}
            >
              {pt('saveAndAdd')}
            </button>
          </>
        }
      >
        <form id={quickSkuFormId} onSubmit={handleQuickSkuSubmit} style={{ display: 'grid', gap: 14 }}>
          {quickSkuModal?.master ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <Badge tone="saffron">{pt('kabulCatalogBadge')}</Badge>
                <Badge tone="neutral">{quickSkuModal.master.origin_country}</Badge>
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#111318' }}>
                {pickLocalized(quickSkuModal.master, 'name', lang)}
              </div>
              <div style={{ fontSize: 12.5, color: '#666C7A' }}>
                {quickSkuModal.master.name_fa} · {quickSkuModal.master.name_en}
              </div>
            </div>
          ) : (
            <label className="field">
              <span>{pt('newItemName')}</span>
              <input
                type="text"
                style={{ fontSize: 16 }}
                value={quickSkuName}
                onChange={(e) => setQuickSkuName(e.target.value)}
                placeholder={pt('newItemPh')}
                required
              />
            </label>
          )}

          <label className="field">
            <span>{t('pos.quickSkuPrice')}</span>
            <input
              ref={quickPriceInputRef}
              type="text"
              inputMode="decimal"
              dir="ltr"
              style={{ fontSize: 16 }}
              value={quickSkuPrice}
              onChange={(e) => setQuickSkuPrice(e.target.value)}
              placeholder={pt('quickPricePh')}
              required
            />
          </label>
        </form>
      </Modal>

      <ThermalReceiptModal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        receipt={lastReceipt}
        store={activeStore}
        lang={lang}
        dir={dir}
        t={t}
      />
    </div>
  );
}
