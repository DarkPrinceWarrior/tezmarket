import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, normalizeDigits } from '../api.js';
import { CartCheckoutDrawer } from './express/CartCheckoutDrawer.jsx';
import { HomeStorefront } from './express/HomeStorefront.jsx';
import { KabulAddressModal } from './express/KabulAddressModal.jsx';
import { OrderTrackerView } from './express/OrderTrackerView.jsx';
import { ProductSheet } from './express/ProductSheet.jsx';
import { UssdModal } from './express/UssdModal.jsx';
import {
  BENTO_CATEGORIES,
  FIGMA_SCREEN_LABELS,
  KABUL_NAHIAS,
  ec,
  toLangDigits,
} from './express/expressLocale.js';
import { EXPRESS_SCOPED_CSS } from './express/expressStyles.js';

export function ExpressWorkspace(props) {
  const {
    lang = 'ru',
    setLang,
    dir = 'ltr',
    mobileFrame = false,
    currentUser,
    activeStoreId = 1,
    setActiveStoreId,
    stores: propStores,
    bootstrapData,
    onSwitchWorkspace,
    setSubCrumb,
    liteMode: propLiteMode,
    setLiteMode: propSetLiteMode,
    onToggleLite: propOnToggleLite,
    expressProfileSignal = 0,
    expressUssdSignal = 0,
  } = props;

  const [localLiteMode, setLocalLiteMode] = useState(false);
  const liteMode = typeof propLiteMode === 'boolean' ? propLiteMode : localLiteMode;
  const setLiteMode = useCallback(
    (nextVal) => {
      if (typeof propSetLiteMode === 'function') {
        propSetLiteMode(nextVal);
      } else {
        setLocalLiteMode(nextVal);
      }
    },
    [propSetLiteMode]
  );
  const toggleLiteMode = useCallback(() => {
    if (typeof propOnToggleLite === 'function') {
      propOnToggleLite();
    } else {
      setLiteMode((v) => !v);
    }
  }, [propOnToggleLite, setLiteMode]);

  const [payloadBytes, setPayloadBytes] = useState(null);
  const [catalogData, setCatalogData] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [cartMap, setCartMap] = useState({});

  const [address, setAddress] = useState(() => ({
    nahia: 'Shahr-e-Naw',
    gps_lat: 34.5338,
    gps_lng: 69.1726,
    mapX: 205,
    mapY: 118,
    eta: 15,
    landmark: KABUL_NAHIAS[0]?.landmark?.[lang] || KABUL_NAHIAS[0]?.landmark?.ru || '',
    landmarkTouched: false,
    voice_note_duration_sec: 0,
    leave_at_gate: true,
    call_on_arrival: true,
    customer_phone: '+93 70 842 19 04',
  }));

  const [ordersHistory, setOrdersHistory] = useState([]);
  const [activeOrder, setActiveOrder] = useState(null);

  const [sheetProduct, setSheetProduct] = useState(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [returnToCheckout, setReturnToCheckout] = useState(false);
  const [cartModalMode, setCartModalMode] = useState(null);
  const [trackerModalMode, setTrackerModalMode] = useState(null);
  const [ussdOpen, setUssdOpen] = useState(false);
  const [activeFigmaNum, setActiveFigmaNum] = useState('01');

  useEffect(() => {
    if (expressProfileSignal > 0) {
      setTrackerModalMode('profile');
    }
  }, [expressProfileSignal]);

  useEffect(() => {
    if (expressUssdSignal > 0) {
      setUssdOpen(true);
    }
  }, [expressUssdSignal]);

  useEffect(() => {
    if (typeof setSubCrumb !== 'function') return;
    if (selectedCategory !== 'all') {
      const cat = BENTO_CATEGORIES.find((c) => c.id === selectedCategory);
      const label = cat ? cat.label[lang] || cat.label.ru : selectedCategory;
      setSubCrumb({
        label,
        onReset: () => setSelectedCategory('all'),
      });
    } else {
      setSubCrumb(null);
    }
  }, [selectedCategory, lang, setSubCrumb]);

  useEffect(() => {
    return () => {
      if (typeof setSubCrumb === 'function') {
        setSubCrumb(null);
      }
    };
  }, [setSubCrumb]);

  useEffect(() => {
    setAddress((prev) => {
      if (prev.landmarkTouched) return prev;
      const found = KABUL_NAHIAS.find((n) => n.id === prev.nahia);
      if (!found) return prev;
      return {
        ...prev,
        landmark: found.landmark[lang] || found.landmark.ru,
      };
    });
  }, [lang]);

  const loadCatalog = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        store_id: String(activeStoreId || 1),
        nahia: address.nahia || 'Shahr-e-Naw',
        lite: liteMode ? '1' : '0',
      });
      const res = await apiFetch(`/api/express/catalog?${qs.toString()}`);
      setCatalogData(res);
      if (liteMode) {
        try {
          const boot = await apiFetch(`/api/bootstrap?store_id=${activeStoreId || 1}&lite=1`);
          setPayloadBytes(boot?.payload_bytes || 12480);
        } catch {
          setPayloadBytes(12480);
        }
      } else {
        setPayloadBytes(null);
      }
    } catch {
      // Fall back to bootstrapData if endpoint is temporarily unavailable
    }
  }, [activeStoreId, address.nahia, liteMode]);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiFetch('/api/express/orders');
      const list = Array.isArray(res) ? res : res?.orders || [];
      setOrdersHistory(list);
      if (list.length > 0) {
        const live = list.find((o) => o.status !== 'completed') || list[0];
        setActiveOrder((prev) => prev || live);
      }
    } catch {
      // ignore if empty
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const stores = useMemo(() => {
    if (Array.isArray(propStores) && propStores.length > 0) return propStores;
    if (Array.isArray(bootstrapData?.stores) && bootstrapData.stores.length > 0) return bootstrapData.stores;
    return [
      { id: 1, name: 'ТезМаркет · Шахр-е-Нау', eta_minutes: 15 },
      { id: 2, name: 'Nawi Khairkhwa Market · Kart-e-Char', eta_minutes: 18 },
      { id: 3, name: 'Shifa AFDA Pharmacy · Wazir Akbar Khan', eta_minutes: 16 },
      { id: 4, name: 'Barakat Dukkan · Khairkhana', eta_minutes: 19 },
    ];
  }, [propStores, bootstrapData]);

  const allProducts = useMemo(() => {
    if (Array.isArray(catalogData?.products) && catalogData.products.length > 0) {
      return catalogData.products;
    }
    if (Array.isArray(bootstrapData?.products) && bootstrapData.products.length > 0) {
      return bootstrapData.products;
    }
    return [];
  }, [catalogData, bootstrapData]);

  const filteredProducts = useMemo(() => {
    const q = normalizeDigits(searchQuery).trim().toLowerCase();
    return allProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (activeFilter === 'hot' && Number(p.thermobox_temp_c || 0) < 60 && p.category !== 'bakery') {
        return false;
      }
      if (activeFilter === 'halal' && !p.halal_certified) return false;
      if (activeFilter === 'afda' && !p.afda_reg_no && p.category !== 'pharmacy') return false;
      if (activeFilter === 'under150' && Number(p.price_afn || 0) > 150) return false;
      if (activeFilter === 'fav' && !favorites.includes(p.id)) return false;

      if (q) {
        const hay = normalizeDigits(
          `${p.name_ru || ''} ${p.name_fa || ''} ${p.name_ps || ''} ${p.name_en || ''} ${p.inn_generic || ''} ${p.afda_reg_no || ''} ${p.barcode || ''} ${p.price_afn || ''} ${p.image_url || ''}`
        ).toLowerCase();
        const qTerms = [q];
        if (q === 'плов' || q.includes('плов')) qTerms.push('палау', 'pulao', 'palaw', 'پلو');
        if (q === 'наан' || q === 'нан') qTerms.push('naan', 'نان', 'наан');
        if (q === 'чай') qTerms.push('tea', 'چای');
        if (q === 'дуг' || q === 'дог') qTerms.push('دوغ', 'dough', 'айран');
        if (!qTerms.some((term) => hay.includes(term))) return false;
      }
      return true;
    });
  }, [allProducts, selectedCategory, activeFilter, favorites, searchQuery]);

  const cartItems = useMemo(() => {
    return Object.entries(cartMap)
      .map(([id, qty]) => {
        const product = allProducts.find((p) => Number(p.id) === Number(id));
        return product && qty > 0 ? { product, qty } : null;
      })
      .filter(Boolean);
  }, [cartMap, allProducts]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.qty, 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, entry) => sum + Number(entry.product.price_afn || 0) * entry.qty, 0),
    [cartItems]
  );

  const addToCart = (product) => {
    setCartMap((prev) => ({
      ...prev,
      [product.id]: (prev[product.id] || 0) + 1,
    }));
  };

  const incCart = (productId) => {
    setCartMap((prev) => ({
      ...prev,
      [productId]: (prev[productId] || 0) + 1,
    }));
  };

  const decCart = (productId) => {
    setCartMap((prev) => {
      const nextQty = (prev[productId] || 0) - 1;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  };

  const clearCart = () => setCartMap({});

  const toggleFavorite = (productId) => {
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const repeatLastOrder = () => {
    const picks = allProducts.slice(0, 3);
    if (picks.length === 0) return;
    setCartMap((prev) => {
      const next = { ...prev };
      picks.forEach((p, i) => {
        next[p.id] = (next[p.id] || 0) + (i === 0 ? 2 : 1);
      });
      return next;
    });
  };

  const repeatOrder = (ord) => {
    const items = Array.isArray(ord?.items) ? ord.items : [];
    const nextEntries = {};
    items.forEach((it) => {
      const matched =
        allProducts.find((p) => it.product_id && Number(p.id) === Number(it.product_id)) ||
        allProducts.find((p) => it.barcode && p.barcode === it.barcode) ||
        allProducts.find((p) => it.name_ru && p.name_ru === it.name_ru);
      if (matched) {
        const qty = Math.max(1, Math.round(Number(it.qty || 1)));
        nextEntries[matched.id] = (nextEntries[matched.id] || 0) + qty;
      }
    });
    if (Object.keys(nextEntries).length > 0) {
      setCartMap((prev) => {
        const next = { ...prev };
        Object.entries(nextEntries).forEach(([id, qty]) => {
          next[id] = (next[id] || 0) + qty;
        });
        return next;
      });
    } else {
      repeatLastOrder();
    }
    setTrackerModalMode(null);
    setCartModalMode('cart');
  };

  const ensureSampleCart = () => {
    if (cartCount > 0 || allProducts.length === 0) return;
    const next = {};
    allProducts.slice(0, 2).forEach((p, idx) => {
      next[p.id] = idx === 0 ? 2 : 1;
    });
    setCartMap(next);
  };

  const handleOrderPlaced = (newOrder) => {
    setActiveOrder(newOrder);
    setOrdersHistory((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    setCartModalMode(null);
    setTrackerModalMode('tracker');
  };

  const handleUssdOrderCreated = async (orderId) => {
    try {
      const res = await apiFetch(`/api/express/orders/${orderId}`);
      const fetched = res?.order || res;
      if (fetched?.id) {
        setActiveOrder(fetched);
        setOrdersHistory((prev) => [fetched, ...prev.filter((o) => o.id !== fetched.id)]);
        setTrackerModalMode('tracker');
      }
    } catch {
      loadOrders();
    }
  };

  const jumpToFigmaScreen = (num) => {
    setActiveFigmaNum(num);
    setAddressOpen(false);
    setReturnToCheckout(false);
    setSheetProduct(null);
    setCartModalMode(null);
    setTrackerModalMode(null);
    setUssdOpen(false);

    if (num === '01') {
      if (lang === 'fa' || lang === 'ps') setLang('ru');
      setLiteMode(false);
      setSelectedCategory('all');
      setActiveFilter('all');
    } else if (num === '02') {
      setLiteMode(false);
      setSelectedCategory('bakery');
      setActiveFilter('all');
    } else if (num === '03') {
      setLiteMode(false);
      if (allProducts.length > 0) setSheetProduct(allProducts[0]);
    } else if (num === '04') {
      setAddressOpen(true);
    } else if (num === '05') {
      ensureSampleCart();
      setCartModalMode('cart');
    } else if (num === '06') {
      if (lang === 'fa' || lang === 'ps') setLang('ru');
      ensureSampleCart();
      setCartModalMode('checkout');
    } else if (num === '07') {
      if (activeOrder) {
        setTrackerModalMode('tracker');
      } else {
        setActiveOrder({
          id: 4821,
          order_number: 'TM-4821',
          status: 'en_route',
          nahia: address.nahia,
          landmark_text: address.landmark,
          eta_minutes: 11,
          total_afn: 425,
          courier_change_afn: 75,
          payment_method: 'cash_afn',
          halal_seal_code: '#882',
          courier_name:
            lang === 'fa' || lang === 'ps'
              ? 'احمد شاه'
              : lang === 'en'
                ? 'Ahmad Shah'
                : 'Ахмад Шах',
          created_at: new Date().toISOString(),
        });
        setTrackerModalMode('tracker');
      }
    } else if (num === '08') {
      setTrackerModalMode('profile');
    } else if (num === '09') {
      setLang('fa');
      setLiteMode(false);
      setSelectedCategory('all');
    } else if (num === '10') {
      setLang('fa');
      ensureSampleCart();
      setCartModalMode('checkout');
    } else if (num === '11') {
      setLiteMode(true);
    }
  };

  const etaMinutes = catalogData?.eta_minutes || address.eta || 18;
  const freeThreshold = catalogData?.free_delivery_threshold_afn || 350;

  const isLiveOrderStatus = (status) =>
    Boolean(status) && status !== 'completed' && status !== 'delivered';

  const liveOrder = useMemo(() => {
    if (activeOrder && isLiveOrderStatus(activeOrder.status)) return activeOrder;
    return ordersHistory.find((o) => isLiveOrderStatus(o.status)) || null;
  }, [activeOrder, ordersHistory]);

  const activeOrdersCount = useMemo(() => {
    const ids = new Set();
    ordersHistory.forEach((o) => {
      if (isLiveOrderStatus(o.status)) ids.add(o.id);
    });
    if (activeOrder && isLiveOrderStatus(activeOrder.status)) ids.add(activeOrder.id);
    return ids.size;
  }, [ordersHistory, activeOrder]);

  const handleOpenOrdersShortcut = () => {
    if (liveOrder) {
      setActiveOrder(liveOrder);
      setTrackerModalMode('tracker');
    } else {
      setTrackerModalMode('profile');
    }
  };

  const storefrontElement = (
    <HomeStorefront
      lang={lang}
      setLang={setLang}
      dir={dir}
      liteMode={liteMode}
      onToggleLite={toggleLiteMode}
      payloadBytes={payloadBytes}
      address={address}
      onOpenAddress={() => {
        setReturnToCheckout(false);
        setAddressOpen(true);
      }}
      stores={stores}
      activeStoreId={activeStoreId}
      onSelectStore={setActiveStoreId}
      etaMinutes={etaMinutes}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      selectedCategory={selectedCategory}
      onSelectCategory={setSelectedCategory}
      activeFilter={activeFilter}
      onSelectFilter={setActiveFilter}
      favorites={favorites}
      onToggleFavorite={toggleFavorite}
      products={filteredProducts}
      cartItems={cartItems}
      cartMap={cartMap}
      cartCount={cartCount}
      cartSubtotal={cartSubtotal}
      freeThreshold={freeThreshold}
      onAddToCart={addToCart}
      onIncCart={incCart}
      onDecCart={decCart}
      onOpenProduct={(item) => setSheetProduct(item)}
      onOpenCart={() => setCartModalMode('cart')}
      onOpenProfile={handleOpenOrdersShortcut}
      onOpenUssd={() => setUssdOpen(true)}
      onRepeatLastOrder={repeatLastOrder}
      hasOrders={ordersHistory.length > 0 || Boolean(activeOrder)}
      ordersCount={ordersHistory.length}
      activeOrdersCount={activeOrdersCount}
      activeOrder={liveOrder || activeOrder}
      liveOrder={liveOrder}
      onOpenActiveOrder={() => setTrackerModalMode('tracker')}
      mobileFrame={mobileFrame}
    />
  );

  return (
    <div className="ax-root" dir={dir} data-testid="express-workspace">
      <style>{EXPRESS_SCOPED_CSS}</style>

      {mobileFrame ? (
        <div className="ax-showcase-layout">
          <aside className="ax-figma-jumper" aria-label={ec(lang, 'showcaseTitle')}>
            <div className="ax-jumper-title">{ec(lang, 'showcaseTitle')}</div>
            <div className="ax-jumper-grid">
              {FIGMA_SCREEN_LABELS.map((scr) => (
                <button
                  key={scr.num}
                  type="button"
                  className={`ax-jumper-btn ${activeFigmaNum === scr.num ? 'is-active' : ''}`}
                  onClick={() => jumpToFigmaScreen(scr.num)}
                  data-testid={`figma-jump-${scr.num}`}
                >
                  <span className="ax-jumper-num">{toLangDigits(scr.num, lang)}</span>
                  <span>{scr.label[lang] || scr.label.ru}</span>
                </button>
              ))}
            </div>
          </aside>

          <div className="ax-phone-bezel" data-testid="express-phone-bezel">
            <div className="ax-ios-statusbar" dir="ltr">
              <span>9:41</span>
              <span className="ax-ios-signals">
                <span>{liteMode ? '2G EDGE · Kabul' : '4G · Kabul'}</span>
                <span className="ax-ios-battery" aria-hidden="true" />
              </span>
            </div>

            <div className="ax-phone-viewport">{storefrontElement}</div>

            <div className="ax-ios-home-indicator">
              <span />
            </div>
          </div>
        </div>
      ) : (
        <div className="ax-web-shell">{storefrontElement}</div>
      )}

      <ProductSheet
        open={Boolean(sheetProduct)}
        onClose={() => setSheetProduct(null)}
        product={sheetProduct}
        allProducts={allProducts}
        cartMap={cartMap}
        onAddToCart={addToCart}
        onIncCart={incCart}
        onDecCart={decCart}
        onOpenCart={() => {
          setSheetProduct(null);
          setCartModalMode('cart');
        }}
        liteMode={liteMode}
        lang={lang}
        dir={dir}
      />

      <KabulAddressModal
        open={addressOpen}
        onClose={() => {
          setAddressOpen(false);
          if (returnToCheckout) {
            setReturnToCheckout(false);
            setCartModalMode('checkout');
          }
        }}
        address={address}
        onSaveAddress={(nextAddr) => {
          setAddress(nextAddr);
          setAddressOpen(false);
          if (returnToCheckout) {
            setReturnToCheckout(false);
            setCartModalMode('checkout');
          }
        }}
        lang={lang}
        dir={dir}
      />

      <CartCheckoutDrawer
        open={Boolean(cartModalMode)}
        mode={cartModalMode || 'cart'}
        onSwitchMode={setCartModalMode}
        onClose={() => setCartModalMode(null)}
        cartItems={cartItems}
        allProducts={allProducts}
        onAddToCart={addToCart}
        onIncCart={incCart}
        onDecCart={decCart}
        onClearCart={clearCart}
        address={address}
        onOpenAddress={() => {
          setReturnToCheckout(true);
          setCartModalMode(null);
          setAddressOpen(true);
        }}
        activeStoreId={activeStoreId}
        etaMinutes={etaMinutes}
        freeThreshold={freeThreshold}
        usdRate={bootstrapData?.usd_rate_afn || 66.2}
        currentUser={currentUser}
        liteMode={liteMode}
        onOrderPlaced={handleOrderPlaced}
        lang={lang}
        dir={dir}
      />

      <OrderTrackerView
        open={Boolean(trackerModalMode)}
        mode={trackerModalMode || 'tracker'}
        onSwitchMode={setTrackerModalMode}
        onClose={() => setTrackerModalMode(null)}
        order={activeOrder}
        address={address}
        onOrderUpdated={(fresh) => {
          setActiveOrder(fresh);
          setOrdersHistory((prev) => prev.map((o) => (o.id === fresh.id ? fresh : o)));
        }}
        ordersHistory={ordersHistory}
        onSelectOrder={(ord) => {
          setActiveOrder(ord);
          setTrackerModalMode('tracker');
        }}
        onRepeatOrder={repeatOrder}
        onOpenAddress={() => {
          setReturnToCheckout(false);
          setAddressOpen(true);
        }}
        onToggleLite={toggleLiteMode}
        liteMode={liteMode}
        lang={lang}
        setLang={setLang}
        dir={dir}
        currentUser={currentUser}
        onSwitchWorkspace={onSwitchWorkspace}
      />

      <UssdModal
        open={ussdOpen}
        onClose={() => setUssdOpen(false)}
        address={address}
        onOrderCreated={handleUssdOrderCreated}
        lang={lang}
        dir={dir}
      />
    </div>
  );
}
