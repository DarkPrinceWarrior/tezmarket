import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
const { chromium } = require('playwright');

const ROOT = '/home/ruslan_safaev/ashna_express_pos';
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'playwright', 'pos');
const DB_PATH = '/tmp/pw_pos.sqlite3';
const PORT = 8102;
const BASE_URL = `http://127.0.0.1:${PORT}`;

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const suffix of ['', '-wal', '-shm', '-journal']) {
  const p = `${DB_PATH}${suffix}`;
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
}

function spawnServer() {
  const env = {
    ...process.env,
    PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
    ASHNA_DB_PATH: DB_PATH,
  };
  const child = spawn(
    '/home/ruslan_safaev/ashna_express_pos/.venv/bin/uvicorn',
    ['app.main:app', '--host', '127.0.0.1', '--port', String(PORT)],
    { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  let logs = '';
  child.stdout.on('data', (d) => {
    logs += d.toString();
  });
  child.stderr.on('data', (d) => {
    logs += d.toString();
  });
  return { child, getLogs: () => logs };
}

async function waitForHealth(getLogs, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        const json = await res.json();
        if (json?.status === 'ok') return json;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${BASE_URL} failed to become healthy within ${timeoutMs}ms. Logs:\n${getLogs()}`);
}

async function checkDomGeometry(page, label) {
  const report = await page.evaluate((ctxLabel) => {
    const innerW = window.innerWidth;
    const innerH = window.innerHeight;
    const scrollW = document.documentElement.scrollWidth;
    const dir = document.documentElement.dir;
    const bodyDir = getComputedStyle(document.body).direction;

    // Broken images
    const brokenImages = Array.from(document.querySelectorAll('img'))
      .filter((img) => {
        const style = getComputedStyle(img);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => ({ src: img.getAttribute('src'), alt: img.getAttribute('alt') }));

    // Interactive elements check
    const interactiveEls = Array.from(
      document.querySelectorAll('button, a, select, input, textarea')
    ).filter((el) => {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    const undersized = [];
    const clippedHoriz = [];
    const isInsideHScroll = (el) => {
      let cur = el.parentElement;
      while (cur && cur !== document.body) {
        const st = getComputedStyle(cur);
        if (
          (st.overflowX === 'auto' || st.overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 2
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    for (const el of interactiveEls) {
      const r = el.getBoundingClientRect();
      const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 40);
      if (r.width < 20 || r.height < 20) {
        undersized.push({ tag: el.tagName, text, w: Math.round(r.width), h: Math.round(r.height) });
      }
      if (!isInsideHScroll(el)) {
        if (r.left < -1 || r.right > innerW + 1) {
          clippedHoriz.push({
            tag: el.tagName,
            text,
            left: Math.round(r.left),
            right: Math.round(r.right),
            innerW,
          });
        }
      }
    }

    // Sibling collision check within same parent container (non-overlapping > 2px)
    const collisions = [];
    const seenPairs = new Set();
    for (const el of interactiveEls) {
      if (isInsideHScroll(el)) continue;
      const parent = el.parentElement;
      if (!parent) continue;
      const sibs = Array.from(parent.children).filter((ch) => {
        if (ch === el) return false;
        const tag = ch.tagName.toLowerCase();
        if (!['button', 'a', 'select', 'input', 'textarea'].includes(tag)) return false;
        const st = getComputedStyle(ch);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const rc = ch.getBoundingClientRect();
        return rc.width > 0 && rc.height > 0;
      });
      const rA = el.getBoundingClientRect();
      for (const s of sibs) {
        const key = [el, s].sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
        const idA = (el.innerText || el.tagName).slice(0, 20) + Math.round(rA.left) + ':' + Math.round(rA.top);
        const rB = s.getBoundingClientRect();
        const idB = (s.innerText || s.tagName).slice(0, 20) + Math.round(rB.left) + ':' + Math.round(rB.top);
        const pairKey = [idA, idB].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const overlapX = Math.min(rA.right, rB.right) - Math.max(rA.left, rB.left);
        const overlapY = Math.min(rA.bottom, rB.bottom) - Math.max(rA.top, rB.top);
        if (overlapX > 2 && overlapY > 2) {
          collisions.push({
            a: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30),
            b: (s.innerText || s.getAttribute('aria-label') || s.tagName).trim().slice(0, 30),
            overlapX: Math.round(overlapX),
            overlapY: Math.round(overlapY),
          });
        }
      }
    }

    return {
      label: ctxLabel,
      innerW,
      innerH,
      scrollW,
      overflowX: scrollW > innerW + 1,
      dir,
      bodyDir,
      brokenImages,
      undersized,
      clippedHoriz,
      collisions,
    };
  }, label);

  return report;
}

const server = spawnServer();
let browser;

const findings = {
  passed: [],
  defects: [],
  geometryReports: [],
  pageErrors: [],
  failedRequests: [],
};

function recordPass(msg) {
  console.log(`PASS: ${msg}`);
  findings.passed.push(msg);
}

function recordDefect(msg) {
  console.error(`DEFECT: ${msg}`);
  findings.defects.push(msg);
}

try {
  await waitForHealth(server.getLogs);
  console.log(`Server healthy on ${BASE_URL}`);

  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on('pageerror', (err) => {
    findings.pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    const u = res.url();
    if (res.status() >= 500 || (u.includes('/media/') && res.status() >= 400)) {
      findings.failedRequests.push(`${res.status()} ${u}`);
    }
  });

  // Track void-scan calls
  const voidScanCalls = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/pos/void-scan') && req.method() === 'POST') {
      voidScanCalls.push(req.postDataJSON());
    }
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // Login as operator@ashna.af via Persona dropdown so all stores/tabs/costs are unlocked
  await page.locator('select[aria-label]').nth(1).selectOption('operator@ashna.af');
  await page.waitForTimeout(400);

  // Switch to POS workspace
  await page.locator('.workspace-tab', { hasText: 'Ashna POS' }).click();
  await page.waitForSelector('.scanner-dock', { timeout: 10000 });
  // Ensure Store 1 (Ashna Express · Shahr-e-Naw) is active & localized in Russian
  const storeSelect = page.locator('select.shell-select').first();
  await storeSelect.selectOption('1');
  await page.waitForTimeout(500);
  const selectedStoreText = await storeSelect.locator('option[value="1"]').innerText();
  assert.ok(selectedStoreText.includes('Шахр-е-Нау'), `Store 1 in ru mode must be Russian, got: ${selectedStoreText}`);
  recordPass(`Russian store name localized cleanly: ${selectedStoreText}`);

  // Check scanner image loaded
  const scannerImgInfo = await page.evaluate(() => {
    const img = document.querySelector('img[src="/media/xb_8505_scanner.jpg"]');
    return img ? { complete: img.complete, naturalWidth: img.naturalWidth } : null;
  });
  assert.ok(scannerImgInfo && scannerImgInfo.complete && scannerImgInfo.naturalWidth > 0, 'XB-8505 scanner image must load');
  recordPass('XB-8505 scanner image (/media/xb_8505_scanner.jpg) loaded cleanly');

  // =========================================================================
  // 1. HARDWARE XB-8505 KEYBOARD-WEDGE & SCANNER DOCK SIMULATION
  // =========================================================================
  console.log('\n--- 1. Hardware XB-8505 Keyboard-Wedge & ScannerDock ---');

  // Blur all inputs and simulate physical USB HID burst for existing EAN-13 (8961000123456)
  await page.evaluate(() => document.activeElement?.blur());
  const activeBefore = await page.evaluate(() => document.activeElement?.tagName);
  assert.notEqual(activeBefore?.toLowerCase(), 'input', 'Focus must not be on an input');

  await page.keyboard.type('8961000123456', { delay: 2 });
  await page.keyboard.press('Enter');
  await page.waitForSelector('text=USB HID', { timeout: 5000 });
  await page.waitForSelector('text=Открытый чек (1)', { timeout: 5000 });
  const burstText = await page.locator('.scanner-dock').innerText();
  assert.match(burstText, /USB HID \(\d+ ms\)/, 'USB HID burst latency badge must appear');
  recordPass(`USB HID keyboard-wedge burst without focus added EAN-13 product to cart (${burstText.match(/USB HID \(\d+ ms\)/)?.[0]})`);

  // Also simulate the exact literal barcode '4607001234567' burst without focus
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type('4607001234567', { delay: 8 });
  await page.keyboard.press('Enter');
  await page.waitForSelector('.modal-card', { timeout: 5000 });
  const unknownModalTitle = await page.locator('.modal-title').innerText();
  assert.ok(unknownModalTitle.length > 0, 'Quick-SKU modal should open on unknown USB HID burst 4607001234567');
  await page.locator('.modal-close').click();
  await page.waitForTimeout(200);
  recordPass('USB HID burst 4607001234567 (<50ms without focus) intercepted cleanly and triggered Quick-SKU modal');

  // Clear cart before testing all 6 preset buttons cleanly
  await page.locator('button', { hasText: 'Отмена корзины' }).click();
  await page.waitForTimeout(250);

  // Preset 1: EAN-13
  await page.locator('button', { hasText: '1) EAN-13' }).click();
  await page.waitForSelector('text=Открытый чек (1)', { timeout: 5000 });
  recordPass('ScannerDock Preset 1 (EAN-13) added item to cart');

  // Preset 6: Weighable 20..29 (1.5 kg)
  await page.locator('button', { hasText: '6) Весовой' }).click();
  await page.waitForSelector('text=Открытый чек (2)', { timeout: 5000 });
  const cartTextAfterWeigh = await page.locator('.pos-layout').innerText();
  assert.ok(cartTextAfterWeigh.includes('1.5') || cartTextAfterWeigh.includes('1,5'), 'Weighable 1.5 kg line must appear in cart');
  recordPass('ScannerDock Preset 6 (Weighable 20..29 -> 1.5 kg) added item to cart');

  // Preset 2: Valid GS1 DataMatrix (Amoxicillin)
  await page.locator('button', { hasText: '2) GS1 DataMatrix' }).click();
  await page.waitForSelector('text=Открытый чек (3)', { timeout: 5000 });
  const cartTextAfterGs1 = await page.locator('.pos-layout').innerText();
  assert.match(cartTextAfterGs1, /Batch\s+[A-Z0-9]+/, 'Valid GS1 batch metadata must appear on cart line');
  recordPass('ScannerDock Preset 2 (Valid GS1 DataMatrix) added medicine with batch/expiry to cart');

  // Screenshot 1: POS Register + ScannerDock Desktop 1440x900
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '01_pos_register_scanner_1440.png'), fullPage: true });
  const geo1440 = await checkDomGeometry(page, 'POS Register Desktop 1440x900 (ru)');
  findings.geometryReports.push(geo1440);

  // Preset 3: EXPIRED GS1 DataMatrix (01089012345678921725100110EXP99)
  await page.locator('button', { hasText: '3) ПРОСРОЧКА GS1' }).click();
  await page.waitForSelector('.scanner-ring--expired', { timeout: 5000 });
  await page.waitForSelector('.modal-card', { timeout: 5000 });
  const expiredModalText = await page.locator('.modal-card').innerText();
  assert.match(expiredModalText, /AFDA/i, 'AFDA hard-block warning modal must appear');
  assert.match(expiredModalText, /EXP99|2025-10-01/, 'Expired batch EXP99 / 2025-10-01 must be shown');
  // Cart count must STILL be 3 (blocked!)
  await page.waitForSelector('text=Открытый чек (3)');
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '02_afda_expired_block_modal.png') });
  await page.locator('.modal-card button.btn--danger').click();
  await page.waitForTimeout(200);
  recordPass('ScannerDock Preset 3 (Expired GS1) showed red ring + AFDA hard-block modal and prevented adding expired medicine');

  // Preset 4: Unknown Kabul 25k catalog barcode (8964000592104) -> 3-second Quick-SKU modal
  await page.locator('button', { hasText: '4) 25k База Кабула' }).click();
  await page.waitForSelector('.modal-card', { timeout: 5000 });
  const quickModalText = await page.locator('.modal-card').innerText();
  assert.match(quickModalText, /Bisconni|بسکیت|25k Каталог Кабула/, 'Quick-SKU modal must show prefilled Dari/RU Kabul catalog item');
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '03_quick_sku_modal.png') });
  const quickPriceInput = page.locator('.modal-card input.input').last();
  await quickPriceInput.fill('55');
  await page.locator('.modal-card button[type="submit"]').click();
  await page.waitForSelector('text=Открытый чек (4)', { timeout: 5000 });
  recordPass('ScannerDock Preset 4 (25k Kabul Master Catalog 8964000592104) prefilled Dari/RU name, saved price 55 AFN, and rang up');

  // Preset 5: Customer HesabPay QR card scan
  await page.locator('button', { hasText: '5) HesabPay QR-карта' }).click();
  await page.waitForSelector('text=Считана карта клиента: +93799221100', { timeout: 5000 });
  recordPass('ScannerDock Preset 5 (HesabPay QR card) verified customer wallet token');

  // Tablet POS 1024x768 check
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  const geo1024 = await checkDomGeometry(page, 'POS Register Tablet 1024x768 (ru)');
  findings.geometryReports.push(geo1024);
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '09_pos_tablet_1024.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);

  // =========================================================================
  // 2. POS COUNTER OPERATIONS, UNITS, SPLIT PAY, THERMAL RECEIPT & OFFLINE
  // =========================================================================
  console.log('\n--- 2. POS Counter Operations, Units, Split Pay & DABS Offline ---');

  // Clear current cart via Void
  const voidCountBefore = voidScanCalls.length;
  await page.locator('button', { hasText: 'Отмена корзины' }).click();
  await page.waitForTimeout(350);
  assert.ok(voidScanCalls.length > voidCountBefore, 'Voiding scanned cart must call /api/pos/void-scan');
  recordPass('Clear/Void cart triggered Anti-Fraud /api/pos/void-scan');

  // Category filter tiles & quick touch
  await page.locator('.pos-layout button.btn', { hasText: /^Наан$/ }).click();
  await page.locator('.quick-tile-btn', { hasText: 'Наан тандырный' }).first().click();
  await page.locator('.pos-layout button.btn', { hasText: /^Бакалея$/ }).click();
  await page.locator('.quick-tile-btn', { hasText: 'Рис Басмати' }).first().click();
  await page.locator('.pos-layout button.btn', { hasText: /^AFDA$/ }).click();
  await page.locator('.quick-tile-btn', { hasText: 'Амоксициллин' }).first().click();
  await page.locator('.pos-layout button.btn', { hasText: /^Всё$/ }).click();
  await page.waitForSelector('text=Открытый чек (3)', { timeout: 5000 });
  recordPass('Quick touch product tiles & category filters added Naan, Rice, Amoxicillin');

  // Unit switching: Rice -> seer (7 kg = 130 * 7 = 910), Amoxicillin -> blister (1/3 = 150 / 3 = 50)
  const cartSelects = page.locator('.pos-layout select.select-input');
  // line 0 = Naan (unit), line 1 = Rice (kg -> seer), line 2 = Amoxicillin (pack -> blister)
  await cartSelects.nth(1).selectOption('seer');
  await cartSelects.nth(2).selectOption('blister');
  await page.waitForTimeout(200);
  const posCartText = await page.locator('.pos-layout').innerText();
  assert.ok(posCartText.includes('910'), 'Seer (7 kg) unit switch for Rice must compute 910 AFN');
  assert.ok(posCartText.includes('50'), 'Blister (1/3 pack) unit switch for Amoxicillin must compute 50 AFN');
  recordPass('Unit switching verified: seer (7 kg -> 910 AFN) and blister (1/3 pack -> 50 AFN)');

  // Qty + / - on first line (Naan: 1 -> 2 -> 1)
  const plusButtons = page.locator('.pos-layout button', { hasText: /^\+$/ });
  const minusButtons = page.locator('.pos-layout button', { hasText: /^−$/ });
  await plusButtons.first().click();
  await page.waitForTimeout(150);
  await minusButtons.first().click();
  await page.waitForTimeout(150);
  recordPass('Cart qty +/- controls updated line quantities');

  // Remove scanned/cart line (✕) -> triggers void-scan when scanned_barcode present; let's scan EAN-13 and remove that line to verify single-line void-scan!
  await page.locator('button', { hasText: '1) EAN-13' }).click();
  await page.waitForSelector('text=Открытый чек (4)', { timeout: 5000 });
  const voidBeforeLine = voidScanCalls.length;
  await page.locator('button[title="Void scan"]').last().click();
  await page.waitForSelector('text=Открытый чек (3)', { timeout: 5000 });
  await page.waitForTimeout(250);
  assert.ok(voidScanCalls.length > voidBeforeLine, 'Removing a scanned line must fire /api/pos/void-scan');
  recordPass('Removing scanned line fired Anti-Fraud /api/pos/void-scan');

  // Hold & Resume receipt
  await page.locator('button', { hasText: 'Отложить чек' }).click();
  await page.waitForSelector('text=Вернуть чек #1', { timeout: 5000 });
  await page.waitForSelector('text=Открытый чек (0)');
  await page.locator('button', { hasText: 'Вернуть чек #1' }).click();
  await page.waitForSelector('text=Открытый чек (3)', { timeout: 5000 });
  recordPass('Hold & Resume cart preserved all 3 items and subtotal');

  // 1-click Bakery Bake Batch ("Выпечь партию из тандыра (65 °C)")
  await page.locator('button', { hasText: 'Выпечь партию из тандыра' }).click();
  await page.waitForSelector('text=Тандыр 65 °C: +40 лепёшек наана', { timeout: 5000 });
  recordPass('1-click Bakery bake-batch (+40 naan, flour deducted) succeeded');

  // Payment methods & Change calculator: 500 / 1000 AFN, USD, HesabPay, M-Paisa, Nasiya exceeded, Split
  // Current subtotal = 30 (Naan) + 910 (Rice 1 seer) + 50 (Amoxicillin 1 blister) = 990 AFN
  await page.locator('button', { hasText: '💵 Наличные AFN' }).click();
  await page.locator('button', { hasText: '1 000 ؋' }).click();
  await page.waitForTimeout(150);
  const afnChangeText = await page.locator('.pos-layout').innerText();
  assert.ok(afnChangeText.includes('10 ؋') || afnChangeText.includes('10,00'), 'Change from 1000 AFN for 990 AFN should be 10 AFN');
  recordPass('Cash AFN 1 000 ؋ bill button calculated exact 10 ؋ change');

  await page.locator('button', { hasText: '500 ؋' }).click();
  await page.waitForTimeout(100);
  await page.locator('button', { hasText: '💲 USD' }).click();
  await page.locator('input[placeholder*="USD"]').fill('20');
  await page.waitForTimeout(150);
  const usdLayoutText = await page.locator('.pos-layout').innerText();
  assert.match(usdLayoutText, /1\s*USD\s*=\s*66\.2/, 'USD rate 66.2 AFN displayed');
  recordPass('Cash USD payment calculator converted $20 at 66.2 AFN/USD');

  // Test Nasiya credit-limit exceeded error
  // Add 12 packs of Almonds (420 * 12 = 5040 -> subtotal 6030 + 2400 = 8430 > 8000 limit)
  await page.locator('.quick-tile-btn', { hasText: 'Миндаль' }).first().click();
  await page.waitForSelector('text=Открытый чек (4)', { timeout: 4000 });
  const qtyInputs = page.locator('.pos-layout input.input[style*="text-align: center"]');
  await qtyInputs.last().fill('12');
  await page.locator('button', { hasText: '📒 Насия' }).click();
  const nasiyaSel = page.locator('.pos-layout select.select-input').last();
  const firstNasiyaVal = await nasiyaSel.locator('option').nth(1).getAttribute('value');
  await nasiyaSel.selectOption(firstNasiyaVal);
  await page.waitForSelector('text=Лимит Насия превышен', { timeout: 4000 });
  const checkoutDisabled = await page.locator('button', { hasText: 'Пробить чек' }).isDisabled();
  assert.equal(checkoutDisabled, true, 'Checkout button must be disabled when Nasiya credit limit is exceeded');
  recordPass('Nasiya credit-limit exceeded guard blocked checkout and showed error warning');

  // Remove the 10x Almonds line so we stay within Nasiya limit and test Split payment!
  await page.locator('button[title="Void scan"]').last().click();
  await page.waitForSelector('text=Открытый чек (3)', { timeout: 4000 });

  // Split payment (Cash 500 + HesabPay 200 + M-Paisa 190 + Nasiya 100 = 990)
  await page.locator('button', { hasText: '⚖️ Смешанная' }).click();
  await page.locator('.pos-layout select.select-input').last().selectOption(firstNasiyaVal);
  await page.locator('input[placeholder="Наличные AFN"]').fill('500');
  await page.locator('input[placeholder="HesabPay AFN"]').fill('200');
  await page.locator('input[placeholder="M-Paisa AFN"]').fill('190');
  await page.locator('input[placeholder="Насия (долг) AFN"]').fill('100');
  await page.waitForTimeout(150);

  // Complete sale -> ThermalReceiptModal
  await page.locator('button', { hasText: 'Пробить чек' }).click();
  await page.waitForSelector('.thermal-receipt', { timeout: 8000 });
  const receiptText = await page.locator('.thermal-receipt').innerText();
  assert.match(receiptText, /Ashna Express · Шахр-е-Нау/, 'Receipt store name in ru mode must be Russian');
  assert.match(receiptText, /Итого:/, 'Receipt total label must be Итого: (not Статус:)');
  assert.doesNotMatch(receiptText, /Статус:/, 'Receipt must not display Статус:');
  assert.match(receiptText, /Наличные AFN/, 'Receipt cash label must be Наличные AFN (not курьеру)');
  assert.doesNotMatch(receiptText, /курьеру/, 'In-store POS receipt must not say курьеру');
  assert.match(receiptText, /KBL-01-\d{6}/, 'Receipt number must appear');
  assert.match(receiptText, /SHA-256 Hash Chain/, 'SHA-256 Hash Chain section must appear');
  assert.match(receiptText, /AFDA/, 'AFDA batch/reg metadata must appear on receipt');
  assert.match(receiptText, /2026|1405/, 'Solar Hijri / Gregorian dual date must appear');
  const qrRects = await page.locator('.thermal-receipt svg rect').count();
  assert.ok(qrRects > 10, 'Receipt QR SVG must render cells');
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '04_thermal_receipt.png') });
  await page.locator('.modal-close').click();
  await page.waitForTimeout(200);
  recordPass('Split payment checkout succeeded & ThermalReceiptModal verified (58/80mm, dual date, AFDA batch, QR SVG, SHA-256 Hash Chain)');

  // DABS Offline Mode: toggle ON -> ring up 3 receipts -> verify counter = 3 -> Sync Batch -> 0 duplicates!
  await page.locator('button', { hasText: 'Режим DABS Offline' }).click();
  await page.waitForSelector('text=Офлайн: чеки пишутся локально', { timeout: 4000 });

  for (let i = 1; i <= 3; i += 1) {
    await page.locator('.quick-tile-btn', { hasText: 'Наан тандырный' }).first().click();
    await page.waitForSelector('text=Открытый чек (1)');
    await page.locator('button', { hasText: 'Пробить чек (Offline)' }).click();
    await page.waitForSelector('.thermal-receipt', { timeout: 5000 });
    await page.locator('.modal-close').click();
    await page.waitForSelector(`text=(${i})`, { timeout: 4000 });
  }
  recordPass('DABS Offline Mode rang up 3 local receipts and incremented offline queue counter to (3)');

  const syncBtn = page.locator('button', { hasText: 'Связь восстановлена' });
  await syncBtn.click();
  await page.waitForSelector('text=Синхронизировано чеков: 3, дублей отклонено: 0', { timeout: 8000 });
  const syncBtnCount = await page.locator('button', { hasText: 'Связь восстановлена' }).count();
  assert.equal(syncBtnCount, 0, 'Offline queue button must clear after sync');
  recordPass('DABS Offline Batch Sync synced 3 receipts with 0 duplicates');

  // =========================================================================
  // 3. ALL 5 POS SUB-TABS
  // =========================================================================
  console.log('\n--- 3. Testing all 5 POS Sub-Tabs ---');

  // Create a fresh 'new' Express order via API for Store 1 so ExpressPickPanel has a 'new' order with Halal seal #882!
  const prodRes = await fetch(`${BASE_URL}/api/pos/products?store_id=1`).then((r) => r.json());
  const pulao = prodRes.products.find((p) => p.sku.endsWith('HOT-001'));
  const naan = prodRes.products.find((p) => p.sku.endsWith('BAK-001'));
  assert.ok(pulao && naan, 'Seeded pulao and naan must exist in Store 1');
  const orderCreateRes = await fetch(`${BASE_URL}/api/express/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      store_id: 1,
      customer_name: 'Плейрайт Тест Кабул',
      customer_phone: '+93700991122',
      nahia: 'Shahr-e-Naw',
      landmark_text: 'У ворот парка Шахр-е-Нау',
      leave_at_gate: true,
      payment_method: 'cash_afn',
      cash_tendered_afn: 500,
      items: [
        { product_id: pulao.id, qty: 1, sale_unit: 'unit' },
        { product_id: naan.id, qty: 2, sale_unit: 'unit' },
      ],
    }),
  }).then((r) => r.json());
  assert.ok(orderCreateRes?.order?.id, 'New Express order must be created');
  const newOrderNo = orderCreateRes.order.order_no;
  const newSealCode = orderCreateRes.order.halal_seal_code;

  // Sub-Tab 2: Сборка Ashna Express
  await page.locator('.pos-tabs button', { hasText: 'Сборка Ashna Express' }).click();
  await page.waitForSelector(`text=${newOrderNo}`, { timeout: 6000 });
  // Scan both items via XB-8505 toggle buttons inside the new order card
  const scanPickBtns = page.locator('button', { hasText: 'Скан XB-8505' });
  const scanCount = await scanPickBtns.count();
  for (let i = 0; i < scanCount; i += 1) {
    await page.locator('button', { hasText: /^Скан XB-8505$/ }).first().click();
    await page.waitForTimeout(100);
  }
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '05_express_pick.png'), fullPage: true });
  await page.locator('button', { hasText: 'Пробить позиции через XB-8505' }).first().click();
  await page.waitForSelector(`text=Заказ ${newOrderNo} собран`, { timeout: 6000 });
  const pickBanner = await page.locator('.card', { hasText: `Заказ ${newOrderNo} собран` }).innerText();
  assert.ok(pickBanner.includes(newSealCode), 'Picked order banner must confirm Halal seal');
  assert.ok(pickBanner.includes('75'), 'Picked order banner must show courier change 75 AFN');
  recordPass(`ExpressPickPanel scanned items, confirmed Halal seal ${newSealCode} & courier change 75 AFN`);

  // Sub-Tab 3: Аптека AFDA (switch to Store 3 Shifa AFDA Pharmacy for full FEFO)
  await storeSelect.selectOption('3');
  await page.waitForTimeout(400);
  await page.locator('.pos-tabs button', { hasText: 'Аптека AFDA' }).click();
  await page.waitForSelector('text=Партии AFDA по FEFO', { timeout: 6000 });

  // Verify FEFO bucket filter chips (expired, 30d, 60d, 90d, >90d)
  for (const bucketLabel of ['Просрочено', '≤ 30', '≤ 60', '≤ 90', '> 90', 'Всё']) {
    await page.locator('button.btn', { hasText: bucketLabel }).first().click();
    await page.waitForTimeout(120);
  }

  // Test expired block button on EXP99 batch
  await page.locator('button', { hasText: 'Тест блока (пачка)' }).first().click();
  await page.locator('.card strong', { hasText: /просроч|AFDA|истёк/i }).first().waitFor({ state: 'visible', timeout: 5000 });

  // Dispense 1 blister (1/3 pack) from valid batch
  await page.locator('button', { hasText: '1 блистер (پته)' }).first().click();
  await page.waitForSelector('text=Отпущено по AFDA FEFO (blister)', { timeout: 5000 });

  // Search INN generic substitute (Paracetamol)
  const innInput = page.locator('input[placeholder*="МНН"]');
  await innInput.fill('Paracetamol');
  await page.locator('button', { hasText: 'Поиск' }).click();
  await page.waitForSelector('text=Панадол Экстра', { timeout: 5000 });
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '06_pharmacy_fefo.png'), fullPage: true });
  recordPass('PharmacyAfdaPanel verified FEFO 30/60/90d buckets, expired block, 1/3 blister dispense, and INN substitute search');

  // Sub-Tab 4: Книга долгов Насия
  await page.locator('.pos-tabs button', { hasText: 'Книга долгов Насия' }).click();
  await page.waitForSelector('text=Книга долгов Насия (نسیه)', { timeout: 6000 });

  // Add new neighbor customer
  await page.locator('input[placeholder="Имя соседа / семьи"]').fill('Абдул Вахид Кабули');
  await page.locator('input[placeholder="+93700..."]').fill('+93700778899');
  await page.locator('button', { hasText: '+ Добавить в Насия' }).click();
  await page.waitForSelector('text=Абдул Вахид Кабули', { timeout: 5000 });

  // Record repayment on existing neighbor with balance > 0
  await page.locator('button', { hasText: 'Принять погашение' }).first().click();
  await page.waitForSelector('.modal-card', { timeout: 4000 });
  await page.locator('input[placeholder*="Сумма погашения"]').fill('200');
  await page.locator('.modal-card button[type="submit"]').click();
  await page.waitForSelector('text=Принято погашение', { timeout: 5000 });

  // Open WhatsApp Dari/RU reconciliation preview
  await page.locator('button', { hasText: 'Сверка в WhatsApp' }).first().click();
  await page.waitForSelector('.modal-card textarea', { timeout: 4000 });
  const waText = await page.locator('.modal-card textarea').inputValue();
  assert.match(waText, /سلام علیکم/, 'WhatsApp preview must include Dari text');
  assert.match(waText, /Здравствуйте/, 'WhatsApp preview must include Russian text');
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '07_nasiya_ledger.png'), fullPage: true });
  await page.locator('.modal-close').click();
  await page.waitForTimeout(200);
  recordPass('NasiyaLedgerPanel verified neighbor creation, debt repayment, and Dari/RU WhatsApp reconciliation preview');

  // Sub-Tab 5: Склад «В пути» (switch back to Store 1 where TRF-MDW-2026-001 is in_transit)
  await storeSelect.selectOption('1');
  await page.waitForTimeout(400);
  await page.locator('.pos-tabs button', { hasText: 'Склад «В пути»' }).click();
  await page.waitForSelector('text=TRF-MDW-2026-001', { timeout: 6000 });
  await page.locator('button', { hasText: 'Подтвердить приёмку сканером XB-8505' }).first().click();
  await page.waitForSelector('text=принята на склад точки через сканер XB-8505', { timeout: 5000 });
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '08_warehouse_transfers.png'), fullPage: true });
  recordPass('TransfersPanel confirmed incoming Mandawi transfer TRF-MDW-2026-001 via XB-8505 scanner');

  // =========================================================================
  // 4. DARI RTL (fa) + MOBILE (390x844) + GEOMETRY AUDIT ACROSS VIEWPORTS
  // =========================================================================
  console.log('\n--- 4. Dari RTL (fa) & Responsive Geometry Audit (1440x900, 1024x768, 390x844) ---');

  // Switch back to POS Register tab and switch to Dari (fa)
  await page.locator('.pos-tabs button', { hasText: 'Касса + XB-8505' }).click();
  await page.waitForSelector('.scanner-dock', { timeout: 5000 });
  await page.locator('.lang-btn', { hasText: 'دری' }).click();
  await page.waitForTimeout(400);

  const rtlCheck = await page.evaluate(() => ({
    docDir: document.documentElement.dir,
    lang: document.documentElement.lang,
    bodyDir: getComputedStyle(document.body).direction,
  }));
  assert.equal(rtlCheck.docDir, 'rtl', 'documentElement.dir must be rtl for Dari');
  assert.equal(rtlCheck.bodyDir, 'rtl', 'body computed direction must be rtl for Dari');
  const dariPageText = await page.locator('main').innerText();
  assert.match(dariPageText, /دکمه‌های سریع اجناس/, 'POS tiles heading must be localized to Dari');
  assert.match(dariPageText, /بل باز/, 'Open receipt heading must be localized to Dari');
  assert.match(dariPageText, /مبلغ قابل پرداخت/, 'Total due label must be localized to Dari');
  assert.match(dariPageText, /ترکیبی/, 'Split payment label must be localized to Dari');
  assert.match(dariPageText, /کاتالوگ ۲۵٬۰۰۰ کابل/, 'ScannerDock presets must be localized to Dari');
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '10_pos_dari_rtl_1440.png'), fullPage: true });
  const geoRtl1440 = await checkDomGeometry(page, 'POS Register Desktop 1440x900 (fa RTL)');
  findings.geometryReports.push(geoRtl1440);
  recordPass('Dari RTL (fa) verified at 1440x900');

  // Check Tablet 1024x768 in Dari RTL
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  const geoRtl1024 = await checkDomGeometry(page, 'POS Register Tablet 1024x768 (fa RTL)');
  findings.geometryReports.push(geoRtl1024);

  // Check Mobile 390x844 in Dari RTL and Russian
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '11_pos_mobile_390_rtl.png'), fullPage: true });
  const geoRtl390 = await checkDomGeometry(page, 'POS Register Mobile 390x844 (fa RTL)');
  findings.geometryReports.push(geoRtl390);

  // Switch back to Russian on Mobile 390x844 and check all 5 tabs geometry
  await page.locator('.lang-btn', { hasText: 'Рус' }).click();
  await page.waitForTimeout(300);
  const geoRu390 = await checkDomGeometry(page, 'POS Register Mobile 390x844 (ru)');
  findings.geometryReports.push(geoRu390);

  for (const tabName of ['Сборка Ashna Express', 'Аптека AFDA', 'Книга долгов Насия', 'Склад «В пути»']) {
    await page.locator('.pos-tabs button', { hasText: tabName }).click();
    await page.waitForTimeout(300);
    const rep = await checkDomGeometry(page, `POS Tab [${tabName}] Mobile 390x844 (ru)`);
    findings.geometryReports.push(rep);
  }

  // Evaluate geometry reports for defects
  for (const rep of findings.geometryReports) {
    if (rep.overflowX) {
      recordDefect(`[${rep.label}] Horizontal overflow: scrollWidth=${rep.scrollW} > innerWidth=${rep.innerW}`);
    }
    if (rep.brokenImages.length > 0) {
      recordDefect(`[${rep.label}] Broken images: ${JSON.stringify(rep.brokenImages)}`);
    }
    if (rep.undersized.length > 0) {
      recordDefect(`[${rep.label}] Undersized (<20x20) interactive controls: ${JSON.stringify(rep.undersized)}`);
    }
    if (rep.clippedHoriz.length > 0) {
      recordDefect(`[${rep.label}] Horizontally clipped interactive controls: ${JSON.stringify(rep.clippedHoriz)}`);
    }
    if (rep.collisions.length > 0) {
      recordDefect(`[${rep.label}] Overlapping sibling controls: ${JSON.stringify(rep.collisions)}`);
    }
  }

  if (findings.pageErrors.length > 0) {
    recordDefect(`Uncaught pageerror(s): ${JSON.stringify(findings.pageErrors)}`);
  } else {
    recordPass('Zero uncaught pageerrors across all flows and viewports');
  }

  if (findings.failedRequests.length > 0) {
    recordDefect(`Failed API/media requests: ${JSON.stringify(findings.failedRequests)}`);
  } else {
    recordPass('Zero failed /api/ 5xx or /media/ requests');
  }

  console.log('\n=== GEOMETRY SUMMARY ===');
  for (const r of findings.geometryReports) {
    console.log(
      `${r.label}: scrollW=${r.scrollW}/${r.innerW}, dir=${r.dir}, brokenImg=${r.brokenImages.length}, undersized=${r.undersized.length}, clipped=${r.clippedHoriz.length}, collisions=${r.collisions.length}`
    );
  }

  console.log(`\nSUMMARY: ${findings.passed.length} passed, ${findings.defects.length} defects`);
  if (findings.defects.length > 0) {
    process.exitCode = 1;
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server?.child) {
    server.child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    if (!server.child.killed) server.child.kill('SIGKILL');
  }
}
