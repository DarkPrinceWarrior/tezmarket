import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiFetch,
  formatAfn,
  formatDualDate,
  normalizeDigits,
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
  Segmented,
  StatStrip,
} from '../../components/SharedUI.jsx';
import { Feedback, Mono, PanelFilters, PanelHeader, useIsPhone } from './panelKit.jsx';
import { createPosT } from './posLocale.js';
import { ReorderView } from './ReorderView.jsx';
import { playScannerBeep } from './sound.js';

const WAREHOUSE_UI = {
  ru: {
    pageTitle: 'Склад',
    newInvoiceBtn: '+ Новая накладная',
    addProductBtn: '+ Новый товар',
    metricInvoices: 'Накладных',
    metricStock: 'Товаров',
    metricReorder: 'К заказу',
    metricInTransit: 'В пути',
    tabInvoices: 'Накладные',
    tabStock: 'Остатки',
    tabReorder: 'К заказу',
    filterAll: 'Все',
    filterPurchase: 'Приход',
    filterPhoto: 'Фото',
    filterTransfer: 'Перемещение',
    filterTransit: 'В пути',
    searchInvoicePh: 'Поиск накладной, поставщика или товара…',
    searchStockPh: 'Поиск товара на складе…',
    modeRegular: 'Обычная накладная',
    modePhoto: 'Фотоотчёт (покупка на месте)',
    subtypePurchase: 'Приход на склад',
    subtypeTransfer: 'Перемещение в точку',
    supplierLabel: 'Поставщик / откуда',
    defaultSupplier: 'Оптовый склад Мандави',
    destStoreLabel: 'Точка назначения',
    photoLabel: 'Фото чека',
    photoBtn: 'Сфотографировать / выбрать чек',
    photoReplace: 'Заменить фото',
    photoRemove: 'Удалить',
    photoHint: 'Сфотографируйте чек покупки на месте и при желании добавьте товары ниже — они сразу попадут в базу склада',
    totalAmountLabel: 'Сумма по чеку (AFN)',
    notesLabel: 'Комментарий',
    notesPh: 'Например: куплено с доставкой на месте',
    addItemsHeading: 'Товары в накладной',
    searchAddItemPh: 'Найти товар на складе (или создать новый)…',
    createNewInlineBtn: '+ Создать новый товар',
    newProdNameLabel: 'Название товара',
    newProdBarcodeLabel: 'Штрихкод (необязательно)',
    newProdSalePrice: 'Цена продажи (AFN)',
    newProdCostPrice: 'Закупочная цена (AFN)',
    newProdMinStock: 'Минимум на складе',
    newProdInitStock: 'Начальный остаток',
    newProdUnit: 'Единица',
    addToInvoiceBtn: 'Добавить в накладную',
    saveInvoiceBtn: 'Провести накладную',
    savePhotoBtn: 'Сохранить фотоотчёт',
    saveProductBtn: 'Сохранить товар',
    cancelBtn: 'Отмена',
    receiveBtn: 'Принять',
    detailsBtn: 'Открыть',
    editBtn: 'Изменить',
    resetFilterBtn: 'Сбросить фильтр',
    itemsShort: 'поз.',
    minShort: 'Мин.',
    stockShort: 'Остаток',
    qtyLabel: 'Кол-во',
    costLabel: 'Закуп (AFN)',
    inStockTag: 'В наличии',
    lowStockTag: 'Мало',
    typePurchaseTag: 'Приход',
    typePhotoTag: 'Фотоотчёт',
    typeTransferTag: 'Перемещение',
    statusInTransit: 'В пути',
    statusReceived: 'Принято',
    statusDiscrepancy: 'Расхождение',
    noFilteredSub: 'По выбранному фильтру записей нет',
    invoiceCreated: 'Накладная проведена, остатки обновлены',
    photoCreated: 'Фотоотчёт сохранён в базе склада',
    productCreated: 'Новый товар добавлен на склад',
    productUpdated: 'Параметры товара обновлены',
    detailTitle: 'Накладная',
    receiptPhotoTitle: 'Прикреплённое фото чека',
    editProductTitle: 'Редактировать товар на складе',
    units: { unit: 'шт', kg: 'кг', seer: 'сир', pack: 'уп.' },
  },
  en: {
    pageTitle: 'Warehouse',
    newInvoiceBtn: '+ New Invoice',
    addProductBtn: '+ New Product',
    metricInvoices: 'Invoices',
    metricStock: 'Products',
    metricReorder: 'To Order',
    metricInTransit: 'In Transit',
    tabInvoices: 'Invoices',
    tabStock: 'Inventory',
    tabReorder: 'To Order',
    filterAll: 'All',
    filterPurchase: 'Purchase',
    filterPhoto: 'Photo Receipt',
    filterTransfer: 'Transfer',
    filterTransit: 'In Transit',
    searchInvoicePh: 'Search invoice, supplier, or item…',
    searchStockPh: 'Search warehouse inventory…',
    modeRegular: 'Standard Invoice',
    modePhoto: 'Photo Report (On-Site Buy)',
    subtypePurchase: 'Stock Receipt',
    subtypeTransfer: 'Branch Transfer',
    supplierLabel: 'Supplier / Origin',
    defaultSupplier: 'Mandawi Wholesale Warehouse',
    destStoreLabel: 'Destination Store',
    photoLabel: 'Receipt Photo',
    photoBtn: 'Take Photo / Upload Receipt',
    photoReplace: 'Replace Photo',
    photoRemove: 'Remove',
    photoHint: 'Snap the receipt for an on-site purchase and optionally add purchased items below to record them straight into stock',
    totalAmountLabel: 'Receipt Total (AFN)',
    notesLabel: 'Notes',
    notesPh: 'e.g. bought directly on delivery',
    addItemsHeading: 'Invoice Line Items',
    searchAddItemPh: 'Search existing stock (or add new product)…',
    createNewInlineBtn: '+ Create New Product',
    newProdNameLabel: 'Product Name',
    newProdBarcodeLabel: 'Barcode (optional)',
    newProdSalePrice: 'Sale Price (AFN)',
    newProdCostPrice: 'Purchase Cost (AFN)',
    newProdMinStock: 'Min Stock Threshold',
    newProdInitStock: 'Opening Stock',
    newProdUnit: 'Unit',
    addToInvoiceBtn: 'Add to Invoice',
    saveInvoiceBtn: 'Post Invoice',
    savePhotoBtn: 'Save Photo Report',
    saveProductBtn: 'Save Product',
    cancelBtn: 'Cancel',
    receiveBtn: 'Receive',
    detailsBtn: 'Details',
    editBtn: 'Edit',
    resetFilterBtn: 'Reset filter',
    itemsShort: 'items',
    minShort: 'Min',
    stockShort: 'Stock',
    qtyLabel: 'Qty',
    costLabel: 'Cost (AFN)',
    inStockTag: 'In stock',
    lowStockTag: 'Low stock',
    typePurchaseTag: 'Purchase',
    typePhotoTag: 'Photo Report',
    typeTransferTag: 'Transfer',
    statusInTransit: 'In Transit',
    statusReceived: 'Received',
    statusDiscrepancy: 'Mismatch',
    noFilteredSub: 'No records match this filter',
    invoiceCreated: 'Invoice posted and inventory updated',
    photoCreated: 'Photo report saved to warehouse database',
    productCreated: 'New product added to stock',
    productUpdated: 'Product updated',
    detailTitle: 'Invoice',
    receiptPhotoTitle: 'Attached Receipt Photo',
    editProductTitle: 'Edit Warehouse Product',
    units: { unit: 'pcs', kg: 'kg', seer: 'seer', pack: 'pk' },
  },
  fa: {
    pageTitle: 'انبار',
    newInvoiceBtn: '+ سند جدید',
    addProductBtn: '+ کالای جدید',
    metricInvoices: 'اسناد',
    metricStock: 'کالاها',
    metricReorder: 'برای سفارش',
    metricInTransit: 'در راه',
    tabInvoices: 'اسناد',
    tabStock: 'موجودی',
    tabReorder: 'سفارش',
    filterAll: 'همه',
    filterPurchase: 'خرید',
    filterPhoto: 'گزارش عکس',
    filterTransfer: 'انتقال',
    filterTransit: 'در راه',
    searchInvoicePh: 'جستجوی سند، فروشنده یا کالا…',
    searchStockPh: 'جستجو در موجودی انبار…',
    modeRegular: 'سند عادی',
    modePhoto: 'گزارش عکس (خرید در محل)',
    subtypePurchase: 'ورود به انبار',
    subtypeTransfer: 'انتقال به شعبه',
    supplierLabel: 'تأمین‌کننده / مبدا',
    defaultSupplier: 'گدام عمده مندوی',
    destStoreLabel: 'شعبه مقصد',
    photoLabel: 'عکس رسید / فاکتور',
    photoBtn: 'عکس گرفتن / انتخاب رسید',
    photoReplace: 'تغییر عکس',
    photoRemove: 'حذف',
    photoHint: 'از رسید خرید عکس بگیرید و کالاهای خریداری‌شده را اضافه کنید تا مستقیم در موجودی انبار ثبت شوند',
    totalAmountLabel: 'مبلغ کل رسید (؋)',
    notesLabel: 'یادداشت',
    notesPh: 'مثلاً: خرید نقدی در محل',
    addItemsHeading: 'اقلام سند',
    searchAddItemPh: 'جستجوی کالای موجود در انبار (یا افزودن کالای جدید)…',
    createNewInlineBtn: '+ ایجاد کالای جدید',
    newProdNameLabel: 'نام کالا',
    newProdBarcodeLabel: 'بارکد (اختیاری)',
    newProdSalePrice: 'قیمت فروش (؋)',
    newProdCostPrice: 'قیمت خرید (؋)',
    newProdMinStock: 'حداقل موجودی انبار',
    newProdInitStock: 'موجودی اولیه',
    newProdUnit: 'واحد',
    addToInvoiceBtn: 'افزودن به سند',
    saveInvoiceBtn: 'ثبت سند',
    savePhotoBtn: 'ذخیره گزارش عکس',
    saveProductBtn: 'ذخیره کالا',
    cancelBtn: 'انصراف',
    receiveBtn: 'تحویل',
    detailsBtn: 'جزئیات',
    editBtn: 'ویرایش',
    resetFilterBtn: 'پاک کردن فلتر',
    itemsShort: 'قلم',
    minShort: 'حداقل',
    stockShort: 'موجودی',
    qtyLabel: 'تعداد',
    costLabel: 'قیمت خرید',
    inStockTag: 'موجود',
    lowStockTag: 'کمبود',
    typePurchaseTag: 'خرید',
    typePhotoTag: 'گزارش عکس',
    typeTransferTag: 'انتقال',
    statusInTransit: 'در راه',
    statusReceived: 'تحویل شد',
    statusDiscrepancy: 'مغایرت',
    noFilteredSub: 'سندی با این فلتر یافت نشد',
    invoiceCreated: 'سند ثبت شد و موجودی به‌روزرسانی گردید',
    photoCreated: 'گزارش عکس در پایگاه داده ذخیره شد',
    productCreated: 'کالای جدید به انبار اضافه شد',
    productUpdated: 'مشخصات کالا ذخیره شد',
    detailTitle: 'سند انبار',
    receiptPhotoTitle: 'عکس رسید پیوست‌شده',
    editProductTitle: 'ویرایش کالا در انبار',
    units: { unit: 'عدد', kg: 'کیلو', seer: 'سیر', pack: 'پاکت' },
  },
  ps: {
    pageTitle: 'ګودام',
    newInvoiceBtn: '+ نوی سند',
    addProductBtn: '+ نوی توکی',
    metricInvoices: 'اسناد',
    metricStock: 'توکي',
    metricReorder: 'د سپارښت وړ',
    metricInTransit: 'په لاره',
    tabInvoices: 'اسناد',
    tabStock: 'شتون',
    tabReorder: 'سپارښت',
    filterAll: 'ټول',
    filterPurchase: 'پیرود',
    filterPhoto: 'انځور راپور',
    filterTransfer: 'لېږد',
    filterTransit: 'په لاره',
    searchInvoicePh: 'د سند، پلورونکي یا توکي لټون…',
    searchStockPh: 'په ګودام کې لټون…',
    modeRegular: 'عادي سند',
    modePhoto: 'انځور راپور (په ځای کې پیرود)',
    subtypePurchase: 'ګودام ته داخلول',
    subtypeTransfer: 'څانګې ته لېږل',
    supplierLabel: 'عرضه‌کوونکی / مبدا',
    defaultSupplier: 'د مندوي عمده ګودام',
    destStoreLabel: 'د مقصد هټۍ',
    photoLabel: 'د رسید انځور',
    photoBtn: 'انځور اخیستل / غوره کول',
    photoReplace: 'انځور بدلول',
    photoRemove: 'لرې کول',
    photoHint: 'د رسید انځور واخلئ او اخیستل شوي توکي اضافه کړئ ترڅو مستقیم په ګودام کې ثبت شي',
    totalAmountLabel: 'د رسید مجموعه (؋)',
    notesLabel: 'یادښت',
    notesPh: 'لکه: په ځای کې نغدي پیرود',
    addItemsHeading: 'د سند توکي',
    searchAddItemPh: 'موجود توکی ومومئ (یا نوی جوړ کړئ)…',
    createNewInlineBtn: '+ نوی توکی جوړول',
    newProdNameLabel: 'د توکي نوم',
    newProdBarcodeLabel: 'بارکډ (اختیاري)',
    newProdSalePrice: 'د پلور بیه (؋)',
    newProdCostPrice: 'د پیر بیه (؋)',
    newProdMinStock: 'په ګودام کې لږترلږه شتون',
    newProdInitStock: 'لومړنی شتون',
    newProdUnit: 'واحد',
    addToInvoiceBtn: 'سند ته زیاتول',
    saveInvoiceBtn: 'سند ثبتول',
    savePhotoBtn: 'انځور راپور خوندي کول',
    saveProductBtn: 'توکی خوندي کول',
    cancelBtn: 'لغوه',
    receiveBtn: 'تسلیم',
    detailsBtn: 'جزئیات',
    editBtn: 'سمون',
    resetFilterBtn: 'فلټر پاکول',
    itemsShort: 'توکي',
    minShort: 'لږترلږه',
    stockShort: 'شتون',
    qtyLabel: 'شمېر',
    costLabel: 'بیه',
    inStockTag: 'موجود',
    lowStockTag: 'کم',
    typePurchaseTag: 'پیرود',
    typePhotoTag: 'انځور راپور',
    typeTransferTag: 'لېږد',
    statusInTransit: 'په لاره',
    statusReceived: 'رسېدلی',
    statusDiscrepancy: 'توپیر',
    noFilteredSub: 'په دې فلټر کې سند نشته',
    invoiceCreated: 'سند ثبت شو او شتون تازه شو',
    photoCreated: 'انځور راپور په ډېټابېس کې خوندي شو',
    productCreated: 'نوی توکی ګودام ته اضافه شو',
    productUpdated: 'توکی تازه شو',
    detailTitle: 'د ګودام سند',
    receiptPhotoTitle: 'ضمیمه شوی د رسید انځور',
    editProductTitle: 'د ګودام توکی سمول',
    units: { unit: 'دانه', kg: 'کیلو', seer: 'سیر', pack: 'پاکټ' },
  },
};

function fmtNum(val, lang) {
  const n = Math.round(Number(val ?? 0) * 100) / 100;
  const s = String(Number.isFinite(n) ? n : 0);
  return lang === 'fa' || lang === 'ps' ? toPersianDigits(s) : s;
}

export function TransfersPanel({
  lang,
  dir,
  t,
  activeStoreId,
  activeStore,
  stores = [],
  onReloadStoreData,
}) {
  const resolvedDir = dir || (lang === 'fa' || lang === 'ps' ? 'rtl' : 'ltr');
  const pt = createPosT(lang);
  const ui = WAREHOUSE_UI[lang] || WAREHOUSE_UI.ru;
  const isPhone = useIsPhone();
  const photoInputRef = useRef(null);

  const [mainTab, setMainTab] = useState('invoices'); // 'invoices' | 'stock' | 'reorder'
  const [transfers, setTransfers] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [fetchedStores, setFetchedStores] = useState([]);

  const [invoiceFilter, setInvoiceFilter] = useState('all');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [stockSearch, setStockSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [detailInvoice, setDetailInvoice] = useState(null);

  // New Invoice Modal (2 modes: regular | photo_report, multi-item builder)
  const [createOpen, setCreateOpen] = useState(false);
  const [invoiceMode, setInvoiceMode] = useState('regular'); // 'regular' | 'photo_report'
  const [regularSubtype, setRegularSubtype] = useState('purchase'); // 'purchase' | 'transfer'
  const [supplierName, setSupplierName] = useState(() => ui.defaultSupplier);
  const [destStoreId, setDestStoreId] = useState(() => String(activeStoreId || 1));
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [invoiceTotalInput, setInvoiceTotalInput] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [invoiceLines, setInvoiceLines] = useState([]);
  const [itemSearch, setItemSearch] = useState('');
  const [inlineNewOpen, setInlineNewOpen] = useState(false);
  const [inlineNewName, setInlineNewName] = useState('');
  const [inlineNewBarcode, setInlineNewBarcode] = useState('');
  const [inlineNewSalePrice, setInlineNewSalePrice] = useState('');
  const [inlineNewCostPrice, setInlineNewCostPrice] = useState('');
  const [inlineNewMinStock, setInlineNewMinStock] = useState('5');
  const [inlineNewQty, setInlineNewQty] = useState('10');
  const [inlineNewUnit, setInlineNewUnit] = useState('unit');
  const [creating, setCreating] = useState(false);

  // Standalone New / Edit Warehouse Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [prodName, setProdName] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodSalePrice, setProdSalePrice] = useState('');
  const [prodStockQty, setProdStockQty] = useState('10');
  const [prodMinStock, setProdMinStock] = useState('5');
  const [prodUnit, setProdUnit] = useState('unit');
  const [savingProduct, setSavingProduct] = useState(false);

  const availableStores = stores.length > 0 ? stores : fetchedStores;

  const storeById = useMemo(() => {
    const m = {};
    for (const s of availableStores) m[Number(s.id)] = s;
    return m;
  }, [availableStores]);

  const loadWarehouse = useCallback(async () => {
    setLoading(true);
    try {
      const sid = Number(activeStoreId || 1);
      const reqs = [
        apiFetch(`/api/pos/transfers?store_id=${sid}`),
        apiFetch(`/api/pos/reorder?store_id=${sid}`),
      ];
      if (stores.length === 0) reqs.push(apiFetch(`/api/bootstrap?store_id=${sid}`));
      const [trfRes, reorderRes, bootRes] = await Promise.all(reqs);
      setTransfers(trfRes?.transfers || []);
      setStoreProducts(reorderRes?.all_products || []);
      setLowStockCount(Number(reorderRes?.low_stock_count || 0));
      if (bootRes?.stores) setFetchedStores(bootRes.stores);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, stores.length]);

  useEffect(() => {
    setDestStoreId(String(activeStoreId || 1));
    loadWarehouse();
  }, [activeStoreId, loadWarehouse]);

  const inTransitCount = useMemo(
    () => transfers.filter((x) => x.status === 'in_transit').length,
    [transfers]
  );

  const visibleInvoices = useMemo(() => {
    const q = normalizeDigits(invoiceSearch).trim().toLowerCase();
    return transfers.filter((trf) => {
      const itype = trf.invoice_type || 'transfer';
      if (invoiceFilter === 'purchase' && itype !== 'purchase') return false;
      if (invoiceFilter === 'photo_report' && itype !== 'photo_report') return false;
      if (invoiceFilter === 'transfer' && itype !== 'transfer') return false;
      if (invoiceFilter === 'in_transit' && trf.status !== 'in_transit') return false;
      if (q) {
        const itemsText = (trf.items || []).map((i) => i.name || i.barcode || '').join(' ');
        const hay = [trf.transfer_no, trf.from_location, trf.supplier_name, trf.notes, itemsText]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transfers, invoiceFilter, invoiceSearch]);

  const visibleStock = useMemo(() => {
    const q = normalizeDigits(stockSearch).trim().toLowerCase();
    return storeProducts.filter((p) => {
      if (!q) return true;
      const hay = [p.name_ru, p.name_fa, p.name_ps, p.name_en, p.sku, p.barcode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [storeProducts, stockSearch]);

  // Search existing warehouse products for multi-item invoice
  const searchMatches = useMemo(() => {
    const q = normalizeDigits(itemSearch).trim().toLowerCase();
    const list = storeProducts.filter((p) => {
      if (!q) return true;
      const hay = [p.name_ru, p.name_fa, p.name_ps, p.name_en, p.sku, p.barcode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    return list.slice(0, 6);
  }, [storeProducts, itemSearch]);

  const addExistingToInvoice = (prod) => {
    setInvoiceLines((prev) => {
      const existing = prev.find((l) => l.product_id && Number(l.product_id) === Number(prod.id));
      if (existing) {
        return prev.map((l) =>
          l.product_id && Number(l.product_id) === Number(prod.id)
            ? { ...l, qty: Number(l.qty || 0) + 1 }
            : l
        );
      }
      return [
        ...prev,
        {
          _key: `p-${prod.id}`,
          product_id: prod.id,
          barcode: prod.barcode || '',
          name: pickLocalized(prod, 'name', lang),
          unit: prod.unit || 'unit',
          qty: 10,
          unit_cost_afn: Number(prod.unit_cost_afn || Math.round(Number(prod.price_afn || 0) * 0.78)),
          is_new: false,
        },
      ];
    });
    setItemSearch('');
  };

  const addInlineNewToInvoice = () => {
    const name = inlineNewName.trim();
    const salePrice = Number(normalizeDigits(inlineNewSalePrice)) || 0;
    const costPrice = Number(normalizeDigits(inlineNewCostPrice)) || Math.round(salePrice * 0.78);
    const qty = Math.max(1, Number(normalizeDigits(inlineNewQty)) || 1);
    const minStock = Math.max(0, Number(normalizeDigits(inlineNewMinStock)) || 5);
    if (!name || salePrice <= 0) return;

    setInvoiceLines((prev) => [
      ...prev,
      {
        _key: `new-${Date.now()}`,
        is_new: true,
        name,
        barcode: normalizeDigits(inlineNewBarcode).trim(),
        unit: inlineNewUnit,
        qty,
        sale_price_afn: salePrice,
        unit_cost_afn: costPrice,
        min_stock_qty: minStock,
      },
    ]);
    setInlineNewName('');
    setInlineNewBarcode('');
    setInlineNewSalePrice('');
    setInlineNewCostPrice('');
    setInlineNewMinStock('5');
    setInlineNewQty('10');
    setInlineNewOpen(false);
    setItemSearch('');
  };

  const updateLine = (key, patch) => {
    setInvoiceLines((prev) => prev.map((l) => (l._key === key ? { ...l, ...patch } : l)));
  };

  const removeLine = (key) => {
    setInvoiceLines((prev) => prev.filter((l) => l._key !== key));
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const invoiceComputedSum = useMemo(
    () =>
      invoiceLines.reduce(
        (acc, l) => acc + Number(l.qty || 0) * Number(l.unit_cost_afn || 0),
        0
      ),
    [invoiceLines]
  );

  const openCreateInvoiceModal = (mode = 'regular') => {
    setInvoiceMode(mode);
    setRegularSubtype('purchase');
    setSupplierName(ui.defaultSupplier);
    setDestStoreId(String(activeStoreId || 1));
    setPhotoDataUrl('');
    setInvoiceTotalInput('');
    setInvoiceNotes('');
    setInvoiceLines([]);
    setItemSearch('');
    setInlineNewOpen(false);
    setCreateOpen(true);
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    const invType = invoiceMode === 'photo_report' ? 'photo_report' : regularSubtype;
    if (invType === 'photo_report' && !photoDataUrl && invoiceLines.length === 0) {
      setFeedback({ tone: 'error', text: ui.photoHint });
      return;
    }
    if (invType !== 'photo_report' && invoiceLines.length === 0) {
      setFeedback({ tone: 'error', text: ui.searchAddItemPh });
      return;
    }
    setCreating(true);
    try {
      const explicitTotal = Number(normalizeDigits(invoiceTotalInput)) || 0;
      await apiFetch('/api/pos/transfers', {
        method: 'POST',
        body: {
          invoice_type: invType,
          from_location: supplierName.trim() || ui.defaultSupplier,
          supplier_name: supplierName.trim(),
          to_store_id: Number(destStoreId || activeStoreId || 1),
          items: invoiceLines.map(({ _key, ...rest }) => rest),
          total_afn: explicitTotal > 0 ? explicitTotal : invoiceComputedSum,
          notes: invoiceNotes.trim(),
          receipt_photo_data: invType === 'photo_report' ? photoDataUrl : '',
        },
      });
      playScannerBeep('ok');
      setCreateOpen(false);
      setFeedback({
        tone: 'success',
        text: invType === 'photo_report' ? ui.photoCreated : ui.invoiceCreated,
      });
      await Promise.all([loadWarehouse(), onReloadStoreData?.()]);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmReceive = async (trf) => {
    setConfirmingId(trf.id);
    try {
      await apiFetch(`/api/pos/transfers/${trf.id}/confirm-scan`, {
        method: 'POST',
        body: {
          scanned_items: (trf.items || []).map((i) => ({
            barcode: i.barcode,
            qty_received: i.qty,
          })),
        },
      });
      playScannerBeep('cash');
      await Promise.all([loadWarehouse(), onReloadStoreData?.()]);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setConfirmingId(null);
    }
  };

  const openNewProductModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdBarcode('');
    setProdSalePrice('');
    setProdStockQty('10');
    setProdMinStock('5');
    setProdUnit('unit');
    setProductModalOpen(true);
  };

  const openEditProductModal = (p) => {
    setEditingProduct(p);
    setProdName(pickLocalized(p, 'name', lang));
    setProdBarcode(p.barcode || '');
    setProdSalePrice(String(p.price_afn ?? ''));
    setProdStockQty(String(p.stock_qty ?? '0'));
    setProdMinStock(String(p.min_stock_qty ?? '5'));
    setProdUnit(p.unit || 'unit');
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    const sale = Number(normalizeDigits(prodSalePrice)) || 0;
    const stock = Math.max(0, Number(normalizeDigits(prodStockQty)) || 0);
    const minQ = Math.max(0, Number(normalizeDigits(prodMinStock)) || 0);
    if (!prodName.trim() || sale <= 0) return;
    setSavingProduct(true);
    try {
      if (editingProduct) {
        await apiFetch(`/api/pos/products/${editingProduct.id}`, {
          method: 'PATCH',
          body: {
            name_ru: prodName.trim(),
            price_afn: sale,
            stock_qty: stock,
            min_stock_qty: minQ,
            unit: prodUnit,
          },
        });
        setFeedback({ tone: 'success', text: ui.productUpdated });
      } else {
        await apiFetch('/api/pos/products', {
          method: 'POST',
          body: {
            store_id: Number(activeStoreId || 1),
            name_ru: prodName.trim(),
            barcode: normalizeDigits(prodBarcode).trim(),
            category: activeStore?.store_type === 'pharmacy' ? 'pharmacy' : 'general',
            price_afn: sale,
            stock_qty: stock,
            min_stock_qty: minQ,
            unit: prodUnit,
          },
        });
        setFeedback({ tone: 'success', text: ui.productCreated });
      }
      setProductModalOpen(false);
      await Promise.all([loadWarehouse(), onReloadStoreData?.()]);
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message });
    } finally {
      setSavingProduct(false);
    }
  };

  const invoiceTypeBadge = (trf) => {
    const itype = trf.invoice_type || 'transfer';
    if (itype === 'photo_report') return { label: ui.typePhotoTag, tone: 'info' };
    if (itype === 'purchase') return { label: ui.typePurchaseTag, tone: 'success' };
    return {
      label: trf.status === 'in_transit' ? ui.statusInTransit : trf.status === 'discrepancy' ? ui.statusDiscrepancy : ui.statusReceived,
      tone: trf.status === 'in_transit' ? 'warning' : trf.status === 'discrepancy' ? 'danger' : 'success',
    };
  };

  const unitOptions = Object.keys(ui.units).map((k) => ({ value: k, label: ui.units[k] }));
  const storeOptions = availableStores.map((s) => ({
    value: String(s.id),
    label: pickLocalized(s, 'name', lang) || s.name,
  }));

  return (
    <div className="overview-page pos-panel" data-testid="warehouse-panel">
      <PanelHeader
        title={ui.pageTitle}
        hideTitleOnPhone
        onRefresh={loadWarehouse}
        refreshing={loading}
        refreshLabel={t('common.refresh')}
        primary={
          mainTab === 'stock'
            ? { label: ui.addProductBtn, onClick: openNewProductModal }
            : { label: ui.newInvoiceBtn, onClick: () => openCreateInvoiceModal('regular') }
        }
      />

      <Feedback feedback={feedback} onClose={() => setFeedback(null)} closeLabel={t('common.close')} />

      <StatStrip
        className="stat-strip--grid2"
        label={ui.pageTitle}
        items={[
          {
            key: 'invoices',
            label: ui.metricInvoices,
            value: fmtNum(transfers.length, lang),
            tone: 'default',
            active: mainTab === 'invoices' && invoiceFilter === 'all',
            onClick: () => {
              setMainTab('invoices');
              setInvoiceFilter('all');
            },
          },
          {
            key: 'stock',
            label: ui.metricStock,
            value: fmtNum(storeProducts.length, lang),
            tone: 'success',
            active: mainTab === 'stock',
            onClick: () => setMainTab('stock'),
          },
          {
            key: 'reorder',
            label: ui.metricReorder,
            value: fmtNum(lowStockCount, lang),
            tone: lowStockCount > 0 ? 'accent' : 'default',
            progress: storeProducts.length ? lowStockCount / storeProducts.length : 0,
            active: mainTab === 'reorder',
            onClick: () => setMainTab('reorder'),
          },
          {
            key: 'transit',
            label: ui.metricInTransit,
            value: fmtNum(inTransitCount, lang),
            tone: inTransitCount > 0 ? 'warning' : 'default',
            active: mainTab === 'invoices' && invoiceFilter === 'in_transit',
            onClick: () => {
              setMainTab('invoices');
              setInvoiceFilter('in_transit');
            },
          },
        ]}
      />

      <Segmented
        ariaLabel={ui.pageTitle}
        value={mainTab}
        onChange={setMainTab}
        options={[
          { value: 'invoices', label: ui.tabInvoices, testId: 'wh-tab-invoices' },
          { value: 'stock', label: ui.tabStock, testId: 'wh-tab-stock' },
          { value: 'reorder', label: `${ui.tabReorder} (${fmtNum(lowStockCount, lang)})`, testId: 'wh-tab-reorder' },
        ]}
      />

      {mainTab === 'reorder' ? (
        <ReorderView
          lang={lang}
          dir={resolvedDir}
          t={t}
          activeStoreId={activeStoreId}
          onCountChange={setLowStockCount}
          onReloadStoreData={onReloadStoreData}
        />
      ) : mainTab === 'stock' ? (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="search"
              value={stockSearch}
              onChange={(e) => setStockSearch(e.target.value)}
              placeholder={ui.searchStockPh}
              style={{ flex: 1, minHeight: 44, paddingInline: 12, borderRadius: 8, border: '1px solid var(--line)', fontSize: 16 }}
            />
            <button
              type="button"
              className="btn btn--primary"
              style={{ minHeight: 44, flexShrink: 0 }}
              onClick={openNewProductModal}
              data-testid="wh-add-product-btn"
            >
              {ui.addProductBtn}
            </button>
          </div>

          {isPhone ? (
            <DataCardList label={ui.tabStock}>
              {visibleStock.map((p) => {
                const uTxt = ui.units[p.unit] || p.unit;
                return (
                  <DataCard
                    key={p.id}
                    title={pickLocalized(p, 'name', lang)}
                    subtitle={p.sku || p.barcode}
                    status={{
                      label: p.is_low_stock ? ui.lowStockTag : ui.inStockTag,
                      tone: p.is_low_stock ? 'danger' : 'success',
                    }}
                    amount={<bdi dir={resolvedDir}>{formatAfn(p.price_afn, lang)}</bdi>}
                    facts={[
                      { label: ui.stockShort, value: `${fmtNum(p.stock_qty, lang)} ${uTxt}` },
                      { label: ui.minShort, value: `${fmtNum(p.min_stock_qty, lang)} ${uTxt}` },
                    ]}
                    actions={
                      <button
                        type="button"
                        className="btn btn--secondary"
                        style={{ minHeight: 44 }}
                        onClick={() => openEditProductModal(p)}
                      >
                        {ui.editBtn}
                      </button>
                    }
                  />
                );
              })}
            </DataCardList>
          ) : (
            <div className="table-shell">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{ui.newProdNameLabel}</th>
                      <th>{ui.stockShort}</th>
                      <th>{ui.minShort}</th>
                      <th>{ui.newProdSalePrice}</th>
                      <th style={{ textAlign: 'end' }}>{ui.editBtn}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStock.map((p) => {
                      const uTxt = ui.units[p.unit] || p.unit;
                      return (
                        <tr key={p.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{pickLocalized(p, 'name', lang)}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              <Mono>{p.sku || p.barcode}</Mono>
                            </div>
                          </td>
                          <td>
                            <Badge tone={p.is_low_stock ? 'danger' : 'success'}>
                              {fmtNum(p.stock_qty, lang)} {uTxt}
                            </Badge>
                          </td>
                          <td className="tabular">
                            <Mono>{fmtNum(p.min_stock_qty, lang)}</Mono> {uTxt}
                          </td>
                          <td className="tabular" style={{ fontWeight: 600 }}>
                            <bdi dir={resolvedDir}>{formatAfn(p.price_afn, lang)}</bdi>
                          </td>
                          <td style={{ textAlign: 'end' }}>
                            <button
                              type="button"
                              className="btn btn--secondary"
                              style={{ minHeight: 36, paddingInline: 12 }}
                              onClick={() => openEditProductModal(p)}
                            >
                              {ui.editBtn}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <PanelFilters
            search={invoiceSearch}
            onSearch={setInvoiceSearch}
            placeholder={ui.searchInvoicePh}
            ariaLabel={ui.tabInvoices}
            value={invoiceFilter}
            onChange={setInvoiceFilter}
            options={[
              { value: 'all', label: ui.filterAll },
              { value: 'purchase', label: ui.filterPurchase },
              { value: 'photo_report', label: ui.filterPhoto },
              { value: 'in_transit', label: ui.filterTransit },
            ]}
          />

          {visibleInvoices.length === 0 ? (
            <EmptyState
              title={t('common.empty')}
              subtitle={ui.noFilteredSub}
              action={
                invoiceFilter !== 'all' ? (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ minHeight: 44 }}
                    onClick={() => {
                      setInvoiceFilter('all');
                      setInvoiceSearch('');
                    }}
                  >
                    {ui.resetFilterBtn}
                  </button>
                ) : null
              }
            />
          ) : isPhone ? (
            <DataCardList label={ui.tabInvoices}>
              {visibleInvoices.map((trf) => {
                const badge = invoiceTypeBadge(trf);
                const itemsCount = (trf.items || []).length;
                const dest = storeById[Number(trf.to_store_id)];
                return (
                  <DataCard
                    key={trf.id}
                    title={trf.transfer_no}
                    subtitle={trf.supplier_name || trf.from_location}
                    status={badge}
                    amount={Number(trf.total_afn) > 0 ? <bdi dir={resolvedDir}>{formatAfn(trf.total_afn, lang)}</bdi> : undefined}
                    amountSub={itemsCount > 0 ? `${fmtNum(itemsCount, lang)} ${ui.itemsShort}` : undefined}
                    facts={[
                      ...(dest ? [{ label: ui.destStoreLabel, value: pickLocalized(dest, 'name', lang) || dest.name }] : []),
                      { label: t('common.date', 'Дата'), value: formatDualDate(trf.created_at, lang) },
                    ]}
                    actions={
                      <>
                        <button
                          type="button"
                          className="btn btn--secondary"
                          style={{ minHeight: 44 }}
                          onClick={() => setDetailInvoice(trf)}
                        >
                          {ui.detailsBtn}
                        </button>
                        {trf.status === 'in_transit' && (
                          <button
                            type="button"
                            className="btn btn--primary"
                            style={{ minHeight: 44 }}
                            disabled={confirmingId === trf.id}
                            onClick={() => handleConfirmReceive(trf)}
                          >
                            {confirmingId === trf.id ? '…' : ui.receiveBtn}
                          </button>
                        )}
                      </>
                    }
                  />
                );
              })}
            </DataCardList>
          ) : (
            <div className="table-shell">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{ui.detailTitle}</th>
                      <th>{ui.supplierLabel}</th>
                      <th>{ui.addItemsHeading}</th>
                      <th>{t('common.status', 'Статус')}</th>
                      <th style={{ textAlign: 'end' }}>{t('common.actions', 'Действия')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleInvoices.map((trf) => {
                      const badge = invoiceTypeBadge(trf);
                      return (
                        <tr key={trf.id}>
                          <td>
                            <Mono>{trf.transfer_no}</Mono>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              {formatDualDate(trf.created_at, lang)}
                            </div>
                          </td>
                          <td>{trf.supplier_name || trf.from_location}</td>
                          <td>
                            {fmtNum((trf.items || []).length, lang)} {ui.itemsShort}
                            {Number(trf.total_afn) > 0 && (
                              <span style={{ marginInlineStart: 8, fontWeight: 600 }}>
                                · <bdi dir={resolvedDir}>{formatAfn(trf.total_afn, lang)}</bdi>
                              </span>
                            )}
                          </td>
                          <td>
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </td>
                          <td style={{ textAlign: 'end' }}>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              <button
                                type="button"
                                className="btn btn--secondary"
                                style={{ minHeight: 36, paddingInline: 12 }}
                                onClick={() => setDetailInvoice(trf)}
                              >
                                {ui.detailsBtn}
                              </button>
                              {trf.status === 'in_transit' && (
                                <button
                                  type="button"
                                  className="btn btn--primary"
                                  style={{ minHeight: 36, paddingInline: 12 }}
                                  disabled={confirmingId === trf.id}
                                  onClick={() => handleConfirmReceive(trf)}
                                >
                                  {confirmingId === trf.id ? '…' : ui.receiveBtn}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Multi-Item + 2-Mode New Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={ui.newInvoiceBtn.replace(/^\+\s*/, '')}
        dir={resolvedDir}
        size="lg"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button
              type="button"
              className="btn btn--secondary"
              style={{ flex: 1, minHeight: 46 }}
              onClick={() => setCreateOpen(false)}
            >
              {ui.cancelBtn}
            </button>
            <button
              type="submit"
              form="wh-new-invoice-form"
              className="btn btn--primary"
              style={{ flex: 2, minHeight: 46 }}
              disabled={creating}
              data-testid="wh-submit-invoice-btn"
            >
              {creating ? '…' : invoiceMode === 'photo_report' ? ui.savePhotoBtn : ui.saveInvoiceBtn}
            </button>
          </div>
        }
      >
        <form id="wh-new-invoice-form" onSubmit={handleCreateInvoice} style={{ display: 'grid', gap: 14 }}>
          {/* 2-Mode Switch: Regular Invoice vs On-Site Photo Report */}
          <Segmented
            ariaLabel={ui.newInvoiceBtn}
            value={invoiceMode}
            onChange={setInvoiceMode}
            options={[
              { value: 'regular', label: ui.modeRegular, testId: 'inv-mode-regular' },
              { value: 'photo_report', label: ui.modePhoto, testId: 'inv-mode-photo' },
            ]}
          />

          {invoiceMode === 'regular' ? (
            <Segmented
              ariaLabel={ui.modeRegular}
              value={regularSubtype}
              onChange={setRegularSubtype}
              options={[
                { value: 'purchase', label: ui.subtypePurchase, testId: 'inv-sub-purchase' },
                { value: 'transfer', label: ui.subtypeTransfer, testId: 'inv-sub-transfer' },
              ]}
            />
          ) : (
            <div
              style={{
                display: 'grid',
                gap: 10,
                padding: 12,
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--line)',
              }}
            >
              <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{ui.photoHint}</span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                style={{ display: 'none' }}
                data-testid="inv-photo-file-input"
              />
              {photoDataUrl ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <img
                    src={photoDataUrl}
                    alt={ui.photoLabel}
                    style={{
                      width: '100%',
                      maxHeight: 220,
                      objectFit: 'contain',
                      borderRadius: 8,
                      background: '#0E0F12',
                    }}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ flex: 1, minHeight: 42 }}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {ui.photoReplace}
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ minHeight: 42, color: 'var(--danger)' }}
                      onClick={() => setPhotoDataUrl('')}
                    >
                      {ui.photoRemove}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ width: '100%', minHeight: 48 }}
                  onClick={() => photoInputRef.current?.click()}
                  data-testid="inv-take-photo-btn"
                >
                  {ui.photoBtn}
                </button>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div className="field">
              <label htmlFor="inv-supplier">{ui.supplierLabel}</label>
              <input
                id="inv-supplier"
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                required
              />
            </div>
            {storeOptions.length > 1 && (
              <div className="field">
                <label htmlFor="inv-dest-store">{ui.destStoreLabel}</label>
                <DropdownSelect
                  id="inv-dest-store"
                  ariaLabel={ui.destStoreLabel}
                  value={destStoreId}
                  onValueChange={setDestStoreId}
                  options={storeOptions}
                />
              </div>
            )}
          </div>

          {invoiceMode === 'photo_report' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
              <div className="field">
                <label htmlFor="inv-total-afn">{ui.totalAmountLabel}</label>
                <input
                  id="inv-total-afn"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={invoiceTotalInput}
                  onChange={(e) => setInvoiceTotalInput(e.target.value)}
                  placeholder={invoiceComputedSum > 0 ? String(Math.round(invoiceComputedSum)) : '0'}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-notes">{ui.notesLabel}</label>
                <input
                  id="inv-notes"
                  type="text"
                  value={invoiceNotes}
                  onChange={(e) => setInvoiceNotes(e.target.value)}
                  placeholder={ui.notesPh}
                />
              </div>
            </div>
          )}

          {/* Multi-Item Product Search & Add (existing products first, or create new) */}
          <div style={{ display: 'grid', gap: 10, paddingTop: 6, borderTop: '1px solid var(--line-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ fontSize: 14 }}>
                {ui.addItemsHeading} ({fmtNum(invoiceLines.length, lang)})
              </strong>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ minHeight: 38, paddingInline: 12, fontSize: 13 }}
                onClick={() => setInlineNewOpen((v) => !v)}
                data-testid="inv-inline-new-toggle"
              >
                {ui.createNewInlineBtn}
              </button>
            </div>

            <input
              type="search"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder={ui.searchAddItemPh}
              style={{ width: '100%', minHeight: 44, paddingInline: 12, borderRadius: 8, border: '1px solid var(--line)', fontSize: 16 }}
              data-testid="inv-item-search"
            />

            {/* Existing warehouse products suggestion list */}
            {(itemSearch.trim().length > 0 || invoiceLines.length === 0) && !inlineNewOpen && (
              <div style={{ display: 'grid', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                {searchMatches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addExistingToInvoice(p)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      width: '100%',
                      minHeight: 44,
                      padding: '8px 12px',
                      textAlign: 'start',
                      borderRadius: 8,
                      border: '1px solid var(--line-subtle)',
                      background: 'var(--surface)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: 13.5, color: 'var(--ink)' }}>
                        {pickLocalized(p, 'name', lang)}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {ui.stockShort}: {fmtNum(p.stock_qty, lang)} · {formatAfn(p.price_afn, lang)}
                      </span>
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--brand-accent)', fontSize: 18 }}>+</span>
                  </button>
                ))}
              </div>
            )}

            {/* Inline Create New Product inside Invoice (includes Min Stock Threshold!) */}
            {inlineNewOpen && (
              <div
                style={{
                  display: 'grid',
                  gap: 10,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--line)',
                }}
              >
                <div className="field">
                  <label htmlFor="inline-new-name">{ui.newProdNameLabel}</label>
                  <input
                    id="inline-new-name"
                    type="text"
                    value={inlineNewName}
                    onChange={(e) => setInlineNewName(e.target.value)}
                    data-testid="inv-new-prod-name"
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                  <div className="field">
                    <label htmlFor="inline-new-sale">{ui.newProdSalePrice}</label>
                    <input
                      id="inline-new-sale"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={inlineNewSalePrice}
                      onChange={(e) => setInlineNewSalePrice(e.target.value)}
                      data-testid="inv-new-prod-price"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inline-new-cost">{ui.newProdCostPrice}</label>
                    <input
                      id="inline-new-cost"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={inlineNewCostPrice}
                      onChange={(e) => setInlineNewCostPrice(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inline-new-qty">{ui.qtyLabel}</label>
                    <input
                      id="inline-new-qty"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={inlineNewQty}
                      onChange={(e) => setInlineNewQty(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inline-new-min">{ui.newProdMinStock}</label>
                    <input
                      id="inline-new-min"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={inlineNewMinStock}
                      onChange={(e) => setInlineNewMinStock(e.target.value)}
                      data-testid="inv-new-prod-min"
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="field">
                    <label htmlFor="inline-new-bc">{ui.newProdBarcodeLabel}</label>
                    <input
                      id="inline-new-bc"
                      type="text"
                      dir="ltr"
                      value={inlineNewBarcode}
                      onChange={(e) => setInlineNewBarcode(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inline-new-unit">{ui.newProdUnit}</label>
                    <DropdownSelect
                      id="inline-new-unit"
                      ariaLabel={ui.newProdUnit}
                      value={inlineNewUnit}
                      onValueChange={setInlineNewUnit}
                      options={unitOptions}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ minHeight: 44 }}
                  onClick={addInlineNewToInvoice}
                  data-testid="inv-new-prod-add-btn"
                >
                  {ui.addToInvoiceBtn}
                </button>
              </div>
            )}

            {/* Added Multi-Item Lines */}
            {invoiceLines.length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                {invoiceLines.map((line) => (
                  <div
                    key={line._key}
                    style={{
                      display: 'grid',
                      gap: 8,
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--line)',
                      background: 'var(--surface)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>
                        {line.name}
                        {line.is_new && (
                          <span style={{ marginInlineStart: 6, fontSize: 11, color: 'var(--brand-accent)' }}>NEW</span>
                        )}
                      </strong>
                      <button
                        type="button"
                        className="icon-button"
                        style={{ minWidth: 36, minHeight: 36, color: 'var(--danger)' }}
                        aria-label={ui.photoRemove}
                        onClick={() => removeLine(line._key)}
                      >
                        ×
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div className="field">
                        <label>{ui.qtyLabel} ({ui.units[line.unit] || line.unit})</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          value={String(line.qty)}
                          onChange={(e) =>
                            updateLine(line._key, { qty: Math.max(0, Number(normalizeDigits(e.target.value)) || 0) })
                          }
                        />
                      </div>
                      <div className="field">
                        <label>{ui.costLabel}</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          value={String(line.unit_cost_afn)}
                          onChange={(e) =>
                            updateLine(line._key, {
                              unit_cost_afn: Math.max(0, Number(normalizeDigits(e.target.value)) || 0),
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
                {invoiceComputedSum > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, padding: '4px 2px' }}>
                    <span>{ui.totalAmountLabel}</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>
                      <bdi dir={resolvedDir}>{formatAfn(invoiceComputedSum, lang)}</bdi>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Invoice Detail Modal (items + receipt photo) */}
      <Modal
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoice(null)}
        title={detailInvoice ? `${ui.detailTitle} ${detailInvoice.transfer_no}` : ui.detailTitle}
        subtitle={detailInvoice ? `${detailInvoice.supplier_name || detailInvoice.from_location} · ${formatDualDate(detailInvoice.created_at, lang)}` : ''}
        dir={resolvedDir}
        size="md"
      >
        {detailInvoice && (
          <div style={{ display: 'grid', gap: 14 }}>
            {detailInvoice.receipt_photo_url && (
              <div style={{ display: 'grid', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{ui.receiptPhotoTitle}</strong>
                <img
                  src={detailInvoice.receipt_photo_url}
                  alt={ui.receiptPhotoTitle}
                  style={{ width: '100%', maxHeight: 340, objectFit: 'contain', borderRadius: 10, border: '1px solid var(--line)' }}
                />
              </div>
            )}
            {detailInvoice.notes && (
              <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>{detailInvoice.notes}</div>
            )}
            {(detailInvoice.items || []).length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                {(detailInvoice.items || []).map((it, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--line-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{it.name || it.barcode}</div>
                      {it.barcode && (
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          <Mono>{it.barcode}</Mono>
                        </div>
                      )}
                    </div>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>
                      {fmtNum(it.qty, lang)} {ui.units[it.unit] || it.unit || ''}
                    </strong>
                  </div>
                ))}
              </div>
            )}
            {Number(detailInvoice.total_afn) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 16 }}>
                <span>{ui.totalAmountLabel}</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>
                  <bdi dir={resolvedDir}>{formatAfn(detailInvoice.total_afn, lang)}</bdi>
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* New / Edit Product Modal (with Minimum Stock Threshold!) */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? ui.editProductTitle : ui.addProductBtn.replace(/^\+\s*/, '')}
        dir={resolvedDir}
        size="md"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button
              type="button"
              className="btn btn--secondary"
              style={{ flex: 1, minHeight: 44 }}
              onClick={() => setProductModalOpen(false)}
            >
              {ui.cancelBtn}
            </button>
            <button
              type="submit"
              form="wh-product-form"
              className="btn btn--primary"
              style={{ flex: 2, minHeight: 44 }}
              disabled={savingProduct}
              data-testid="wh-save-product-btn"
            >
              {savingProduct ? '…' : ui.saveProductBtn}
            </button>
          </div>
        }
      >
        <form id="wh-product-form" onSubmit={handleSaveProduct} style={{ display: 'grid', gap: 12 }}>
          <div className="field">
            <label htmlFor="wh-prod-name">{ui.newProdNameLabel}</label>
            <input
              id="wh-prod-name"
              type="text"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              required
              data-testid="wh-prod-name-input"
            />
          </div>
          {!editingProduct && (
            <div className="field">
              <label htmlFor="wh-prod-bc">{ui.newProdBarcodeLabel}</label>
              <input
                id="wh-prod-bc"
                type="text"
                dir="ltr"
                value={prodBarcode}
                onChange={(e) => setProdBarcode(e.target.value)}
              />
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label htmlFor="wh-prod-sale">{ui.newProdSalePrice}</label>
              <input
                id="wh-prod-sale"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={prodSalePrice}
                onChange={(e) => setProdSalePrice(e.target.value)}
                required
                data-testid="wh-prod-price-input"
              />
            </div>
            <div className="field">
              <label htmlFor="wh-prod-unit">{ui.newProdUnit}</label>
              <DropdownSelect
                id="wh-prod-unit"
                ariaLabel={ui.newProdUnit}
                value={prodUnit}
                onValueChange={setProdUnit}
                options={unitOptions}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label htmlFor="wh-prod-stock">{ui.newProdInitStock}</label>
              <input
                id="wh-prod-stock"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={prodStockQty}
                onChange={(e) => setProdStockQty(e.target.value)}
                required
                data-testid="wh-prod-stock-input"
              />
            </div>
            <div className="field">
              <label htmlFor="wh-prod-min">{ui.newProdMinStock}</label>
              <input
                id="wh-prod-min"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={prodMinStock}
                onChange={(e) => setProdMinStock(e.target.value)}
                required
                data-testid="wh-prod-min-input"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
