/**
 * Zero-dependency real PDF 1.4 generator for TezMarket Purchase / Reorder Lists.
 * Renders crisp high-DPI A4 pages via Canvas 2D so Cyrillic, Dari/Pashto (RTL),
 * and Latin fonts render natively on Android, iOS, and Desktop browsers.
 */

function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const res = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    res.set(c, off);
    off += c.length;
  }
  return res;
}

function buildPdfFromJpegs(pages) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let cursor = 0;

  const pushStr = (s) => {
    const b = enc.encode(s);
    parts.push(b);
    cursor += b.length;
  };
  const pushBytes = (b) => {
    parts.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object layout:
  // 1: Catalog, 2: Pages
  // Per page i (0..N-1): imageObj = 3 + i*3, contentObj = 4 + i*3, pageObj = 5 + i*3
  const pageObjIds = pages.map((_, i) => 5 + i * 3);

  const startObj = (id) => {
    offsets[id] = cursor;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr('\nendobj\n');

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Count ${pages.length} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>`);
  endObj();

  const ptW = 595.28;
  const ptH = 841.89;

  pages.forEach((pg, i) => {
    const imgId = 3 + i * 3;
    const cntId = 4 + i * 3;
    const pageId = 5 + i * 3;

    startObj(imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`
    );
    pushBytes(pg.bytes);
    pushStr('\nendstream');
    endObj();

    const content = `q ${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm /Im0 Do Q`;
    startObj(cntId);
    pushStr(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    endObj();

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>`
    );
    endObj();
  });

  const xrefPos = cursor;
  const totalObjs = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id += 1) {
    pushStr(`${String(offsets[id] || 0).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  return new Blob([concatBytes(parts)], { type: 'application/pdf' });
}

const PDF_LABELS = {
  ru: {
    title: 'Список заказа на склад',
    date: 'Дата',
    store: 'Точка',
    colNum: '№',
    colItem: 'Наименование / SKU',
    colStock: 'Остаток / Мин.',
    colOrder: 'Заказать',
    colCost: 'Закуп (AFN)',
    colSum: 'Сумма (AFN)',
    total: 'Итого к заказу',
    items: 'поз.',
    page: 'Стр.',
  },
  en: {
    title: 'Warehouse Purchase Order',
    date: 'Date',
    store: 'Store',
    colNum: '#',
    colItem: 'Product / SKU',
    colStock: 'Stock / Min',
    colOrder: 'Order Qty',
    colCost: 'Unit Cost',
    colSum: 'Line Total',
    total: 'Grand Total',
    items: 'items',
    page: 'Page',
  },
  fa: {
    title: 'لیست سفارش انبار',
    date: 'تاریخ',
    store: 'شعبه',
    colNum: '#',
    colItem: 'نام جنس / کد',
    colStock: 'موجودی / حداقل',
    colOrder: 'تعداد سفارش',
    colCost: 'قیمت خرید',
    colSum: 'جمع (؋)',
    total: 'مجموع سفارش',
    items: 'قلم',
    page: 'صفحه',
  },
  ps: {
    title: 'د ګودام د سپارښت لیست',
    date: 'نېټه',
    store: 'هټۍ',
    colNum: '#',
    colItem: 'توکی / کوډ',
    colStock: 'شتون / لږترلږه',
    colOrder: 'سپارښت',
    colCost: 'بیه',
    colSum: 'ټول (؋)',
    total: 'ټولیزه مجموعه',
    items: 'توکي',
    page: 'پاڼه',
  },
};

function clipText(ctx, text, maxW) {
  const s = String(text || '');
  if (ctx.measureText(s).width <= maxW) return s;
  let cut = s;
  while (cut.length > 2 && ctx.measureText(`${cut}…`).width > maxW) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

export function downloadReorderPdf({ store, items, lang = 'ru' }) {
  const activeItems = (items || []).filter((it) => Number(it.order_qty) > 0);
  if (activeItems.length === 0) return false;

  const L = PDF_LABELS[lang] || PDF_LABELS.ru;
  const W = 1240;
  const H = 1754;
  const PAD = 68;
  const ROWS_PER_PAGE = 22;
  const pageCount = Math.max(1, Math.ceil(activeItems.length / ROWS_PER_PAGE));
  const dateStr = new Date().toISOString().slice(0, 10);
  const storeName = store?.name || 'TezMarket';
  const fontFamily =
    lang === 'fa' || lang === 'ps'
      ? "'Vazirmatn', 'IBM Plex Sans', sans-serif"
      : "'IBM Plex Sans', 'Inter', sans-serif";
  const monoFont = "'IBM Plex Mono', monospace";

  let grandTotal = 0;
  let grandQty = 0;
  activeItems.forEach((it) => {
    const q = Number(it.order_qty || 0);
    const c = Number(it.unit_cost_afn || 0);
    grandQty += q;
    grandTotal += q * c;
  });

  const renderedPages = [];

  for (let p = 0; p < pageCount; p += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Architectural warm white background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Top dark header strip
    ctx.fillStyle = '#0E0F12';
    ctx.fillRect(0, 0, W, 152);
    ctx.fillStyle = '#B23E25';
    ctx.fillRect(0, 146, W, 6);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 34px ${fontFamily}`;
    ctx.fillText(L.title, PAD, 66);

    ctx.fillStyle = '#A7ACB6';
    ctx.font = `500 20px ${fontFamily}`;
    ctx.fillText(`${L.store}: ${storeName}`, PAD, 106);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4F3F1';
    ctx.font = `600 22px ${monoFont}`;
    ctx.fillText(`${L.date}: ${dateStr}`, W - PAD, 66);
    ctx.fillStyle = '#A7ACB6';
    ctx.font = `500 18px ${monoFont}`;
    ctx.fillText(`${L.page} ${p + 1}/${pageCount}`, W - PAD, 106);
    ctx.textAlign = 'left';

    // Table header
    const tableTop = 196;
    const cols = [
      { x: PAD, w: 54, label: L.colNum, align: 'left' },
      { x: PAD + 58, w: 460, label: L.colItem, align: 'left' },
      { x: PAD + 526, w: 155, label: L.colStock, align: 'right' },
      { x: PAD + 688, w: 130, label: L.colOrder, align: 'right' },
      { x: PAD + 826, w: 135, label: L.colCost, align: 'right' },
      { x: PAD + 968, w: 136, label: L.colSum, align: 'right' },
    ];

    ctx.fillStyle = '#F0EFEA';
    ctx.fillRect(PAD, tableTop, W - PAD * 2, 48);
    ctx.strokeStyle = '#DCDAD4';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD, tableTop, W - PAD * 2, 48);

    ctx.fillStyle = '#0E0F12';
    ctx.font = `600 18px ${fontFamily}`;
    cols.forEach((c) => {
      ctx.textAlign = c.align;
      const tx = c.align === 'right' ? c.x + c.w - 10 : c.x + 10;
      ctx.fillText(c.label, tx, tableTop + 31);
    });
    ctx.textAlign = 'left';

    const slice = activeItems.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
    let y = tableTop + 48;
    const rowH = 60;

    slice.forEach((it, idx) => {
      const globalIdx = p * ROWS_PER_PAGE + idx + 1;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#FAF9F7';
        ctx.fillRect(PAD, y, W - PAD * 2, rowH);
      }
      ctx.strokeStyle = '#E7E5DF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD, y + rowH);
      ctx.lineTo(W - PAD, y + rowH);
      ctx.stroke();

      const orderQty = Number(it.order_qty || 0);
      const unitCost = Number(it.unit_cost_afn || 0);
      const lineTotal = Math.round(orderQty * unitCost * 100) / 100;

      ctx.fillStyle = '#50545D';
      ctx.font = `500 18px ${monoFont}`;
      ctx.fillText(String(globalIdx), cols[0].x + 10, y + 36);

      ctx.fillStyle = '#0E0F12';
      ctx.font = `600 19px ${fontFamily}`;
      ctx.fillText(clipText(ctx, it.name || '', cols[1].w - 16), cols[1].x + 10, y + 28);
      ctx.fillStyle = '#5A5E66';
      ctx.font = `400 14px ${monoFont}`;
      const subCode = [it.sku, it.barcode].filter(Boolean).join(' · ');
      ctx.fillText(clipText(ctx, subCode, cols[1].w - 16), cols[1].x + 10, y + 48);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#B23E25';
      ctx.font = `500 18px ${monoFont}`;
      ctx.fillText(`${Math.round(Number(it.stock_qty || 0) * 100) / 100} / ${Math.round(Number(it.min_stock_qty || 0) * 100) / 100}`, cols[2].x + cols[2].w - 10, y + 36);

      ctx.fillStyle = '#0E0F12';
      ctx.font = `700 20px ${monoFont}`;
      ctx.fillText(`${orderQty} ${it.unit || ''}`.trim(), cols[3].x + cols[3].w - 10, y + 36);

      ctx.fillStyle = '#50545D';
      ctx.font = `500 18px ${monoFont}`;
      ctx.fillText(unitCost.toFixed(0), cols[4].x + cols[4].w - 10, y + 36);

      ctx.fillStyle = '#0E0F12';
      ctx.font = `600 19px ${monoFont}`;
      ctx.fillText(lineTotal.toFixed(0), cols[5].x + cols[5].w - 10, y + 36);
      ctx.textAlign = 'left';

      y += rowH;
    });

    // Summary block on last page
    if (p === pageCount - 1) {
      y += 20;
      ctx.fillStyle = '#0E0F12';
      ctx.fillRect(PAD, y, W - PAD * 2, 68);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillText(`${L.total} (${activeItems.length} ${L.items})`, PAD + 22, y + 42);

      ctx.textAlign = 'right';
      ctx.font = `700 26px ${monoFont}`;
      ctx.fillText(`${Math.round(grandTotal).toLocaleString('en-US')} AFN`, W - PAD - 22, y + 43);
      ctx.textAlign = 'left';
    }

    const bytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));
    renderedPages.push({ width: W, height: H, bytes });
  }

  const blob = buildPdfFromJpegs(renderedPages);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tezmarket_order_store${store?.id || 1}_${dateStr}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}
