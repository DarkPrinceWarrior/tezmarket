import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'playwright', 'live_handoff');
const PORT = 8105;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = '/tmp/pw_handoff.sqlite3';

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

async function waitForHealth(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server at ${url} did not become healthy within ${timeoutMs}ms`);
}

let allowIntentional400 = false;

function attachErrorGuards(page, label, errors) {
  page.on('pageerror', (err) => errors.push(`[${label} pageerror] ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (allowIntentional400 && txt.includes('status of 400')) return;
      errors.push(`[${label} console.error] ${txt}`);
    }
  });
}

async function checkNoOverflow(page, label) {
  const geo = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    geo.scrollWidth <= geo.innerWidth + 1,
    `[${label}] Horizontal overflow: scrollWidth=${geo.scrollWidth} > innerWidth=${geo.innerWidth}`
  );
}

const serverProc = spawn(
  path.join(ROOT, '.venv', 'bin', 'uvicorn'),
  ['app.main:app', '--host', '127.0.0.1', '--port', String(PORT)],
  {
    cwd: ROOT,
    env: {
      ...process.env,
      ASHNA_DB_PATH: DB_PATH,
      PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
    },
    stdio: 'pipe',
  }
);

let serverStderr = '';
serverProc.stderr?.on('data', (chunk) => {
  serverStderr += chunk.toString();
});

let browser;
const runtimeErrors = [];

try {
  try {
    await waitForHealth(BASE_URL, 30000);
  } catch (err) {
    throw new Error(`${err.message}\nServer stderr:\n${serverStderr}`);
  }
  console.log(`1. Isolated server healthy on ${BASE_URL} (DB=${DB_PATH})`);

  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  // Create 4 simultaneous contexts
  const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const posCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const courierCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const operatorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });

  const customerPage = await customerCtx.newPage();
  const posPage = await posCtx.newPage();
  const courierPage = await courierCtx.newPage();
  const operatorPage = await operatorCtx.newPage();

  attachErrorGuards(customerPage, 'customer', runtimeErrors);
  attachErrorGuards(posPage, 'pos', runtimeErrors);
  attachErrorGuards(courierPage, 'courier', runtimeErrors);
  attachErrorGuards(operatorPage, 'operator', runtimeErrors);

  await Promise.all([
    customerPage.goto(BASE_URL, { waitUntil: 'networkidle' }),
    posPage.goto(BASE_URL, { waitUntil: 'networkidle' }),
    courierPage.goto(BASE_URL, { waitUntil: 'networkidle' }),
    operatorPage.goto(BASE_URL, { waitUntil: 'networkidle' }),
  ]);

  // -------------------------------------------------------------------------
  // Context 1: Customer (390x844, Dari RTL) places 425 AFN order with 500 AFN cash
  // -------------------------------------------------------------------------
  console.log('2. Context 1 (Customer 390x844 Dari RTL): placing 425 AFN gate order...');
  await customerPage.locator('.lang-switcher button', { hasText: 'دری' }).click();
  await customerPage.waitForFunction(() => document.documentElement.dir === 'rtl');
  await checkNoOverflow(customerPage, 'customer-home-rtl');

  // Add Kabuli Pulao (365 AFN) + 2x Hot Tandoor Naan (30 AFN each) = 425 AFN
  const boot = await (await fetch(`${BASE_URL}/api/bootstrap?store_id=1`)).json();
  const pulao = boot.products.find((p) => p.barcode === '4601000002018');
  const naan = boot.products.find((p) => p.barcode === '4601000001011');
  assert.ok(pulao && naan, 'Missing seeded pulao or naan');

  await customerPage.locator(`[data-testid="express-product-${pulao.id}"] .ax-prod-action button`).first().click();
  const naanCard = customerPage.locator(`[data-testid="express-product-${naan.id}"]`);
  await naanCard.locator('.ax-prod-action button').first().click();
  // Increment Naan from 1 to 2 using '+' stepper
  await naanCard.locator('.ax-prod-action button', { hasText: '+' }).last().click();

  // Configure Kabul gate address & Mahram toggle
  await customerPage.locator('[data-testid="express-address-trigger"]').click();
  await customerPage.locator('[data-testid="express-nahia-select"] select').selectOption('Shahr-e-Naw', { force: true });
  await customerPage.locator('[data-testid="express-landmark-input"]').fill('دروازه مسجد حاجی یعقوب، دروازه سبز');
  const mahramCheckbox = customerPage.locator('[data-testid="express-mahram-toggle"]');
  if (!(await mahramCheckbox.isChecked())) {
    await mahramCheckbox.check();
  }
  await customerPage.locator('[data-testid="express-address-save-btn"]').click();

  // Open Cart -> Checkout -> Cash AFN 500 -> Place Order
  await customerPage.locator('[data-testid="express-floating-cart-pill"]').click();
  await customerPage.locator('[data-testid="express-to-checkout-btn"]').click();
  await customerPage.locator('[data-testid="express-pay-cash-afn"]').click();
  await customerPage.locator('[data-testid="express-bill-500"]').click();
  const changePreview = await customerPage.locator('[data-testid="express-change-preview"]').textContent();
  assert.ok(changePreview && (changePreview.includes('۷۵') || changePreview.includes('75')), `Expected 75 AFN change, got: ${changePreview}`);
  const [orderResp] = await Promise.all([
    customerPage.waitForResponse((r) => r.url().includes('/api/express/orders') && r.request().method() === 'POST'),
    customerPage.locator('[data-testid="express-place-order-btn"]').click(),
  ]);
  const orderRespText = await orderResp.text();
  assert.equal(orderResp.status(), 200, `POST /api/express/orders failed (${orderResp.status()}): ${orderRespText}`);

  const tracker = customerPage.locator('[data-testid="express-order-tracker"]');
  await tracker.waitFor({ state: 'visible', timeout: 10000 });
  const trackerText1 = await tracker.textContent();
  assert.ok(trackerText1.includes('#882') || trackerText1.includes('#۸۸۲'), `Expected Halal seal #882 in tracker: ${trackerText1}`);
  await customerPage.screenshot({ path: path.join(ARTIFACTS_DIR, '01_customer_dari_order_placed.png'), fullPage: false });
  await checkNoOverflow(customerPage, 'customer-tracker-rtl');

  // -------------------------------------------------------------------------
  // Context 2: POS Cashier picks order #882 + Pharmacist AFDA safety & blister 1/3
  // -------------------------------------------------------------------------
  console.log('3. Context 2 (POS 1024x768): picking ORD-KBL-0882 & testing AFDA pharmacy...');
  await posPage.locator('.workspace-tabs button', { hasText: 'Ashna POS' }).click();
  const [pickListResp] = await Promise.all([
    posPage.waitForResponse((r) => r.url().includes('/api/express/orders') && r.request().method() === 'GET'),
    posPage.locator('.pos-tabs button', { hasText: 'Сборка Ashna Express' }).click(),
  ]);
  const pickListJson = await pickListResp.json();
  assert.ok(
    (pickListJson.orders || []).some((o) => o.order_no === 'ORD-KBL-0882'),
    `ORD-KBL-0882 missing from /api/express/orders: ${JSON.stringify(pickListJson.orders?.map((o) => o.order_no))}`
  );
  await posPage.getByText('ORD-KBL-0882').first().waitFor({ state: 'visible', timeout: 10000 });

  // Scan items & confirm pick with Halal seal #882
  const ordCard = posPage.locator('.card', { hasText: 'ORD-KBL-0882' }).first();
  const scanBtns = ordCard.locator('button', { hasText: 'Скан XB-8505' });
  const scanCount = await scanBtns.count();
  for (let i = 0; i < scanCount; i++) {
    await scanBtns.nth(i).click();
  }
  const [pickResp] = await Promise.all([
    posPage.waitForResponse((r) => r.url().includes('/pick') && r.request().method() === 'POST'),
    ordCard.locator('button', { hasText: 'Пробить позиции через XB-8505' }).click(),
  ]);
  const pickRespText = await pickResp.text();
  assert.equal(pickResp.status(), 200, `POST /pick failed (${pickResp.status()}): ${pickRespText}`);
  await posPage.getByText(/собран.*#882/i).waitFor({ state: 'visible', timeout: 10000 });
  await posPage.screenshot({ path: path.join(ARTIFACTS_DIR, '02_pos_order_picked.png'), fullPage: false });
  await checkNoOverflow(posPage, 'pos-pick');

  // Verify Customer tracker (Context 1) updates live to ready_for_courier (step 2 is-done)!
  await customerPage.locator('[data-testid="express-order-tracker"] button').first().click().catch(() => {});
  await customerPage.waitForFunction(
    () => document.querySelectorAll('[data-testid="express-order-tracker"] .ax-step-col.is-done').length >= 2,
    null,
    { timeout: 10000 }
  );

  // Switch Context 2 to AFDA Pharmacy (Store 3) -> test expired block & 1/3 blister sale
  await posPage.locator('select[aria-label="Точка в Кабуле"]').selectOption('3');
  await posPage.locator('.pos-tabs button', { hasText: 'Аптека AFDA' }).click();
  await posPage.getByText('EXP99', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  allowIntentional400 = true;
  await posPage.locator('button', { hasText: 'Тест блока (пачка)' }).first().click();
  await posPage.getByText(/AFDA BLOCK/i).waitFor({ state: 'visible', timeout: 10000 });
  allowIntentional400 = false;

  const amoxRow = posPage.locator('tr', { hasText: 'AMX15D' });
  const qtyBeforeText = await amoxRow.locator('td').nth(4).textContent();
  const qtyBefore = parseFloat(qtyBeforeText || '0');
  await amoxRow.locator('button', { hasText: '1 блистер' }).click();
  await posPage.getByText(/Отпущено по AFDA FEFO \(blister\)/i).waitFor({ state: 'visible', timeout: 10000 });
  await posPage.waitForFunction(
    (before) => {
      const row = [...document.querySelectorAll('tr')].find((r) => r.textContent?.includes('AMX15D'));
      if (!row) return false;
      const val = parseFloat(row.querySelectorAll('td')[4]?.textContent || '0');
      return val < before - 0.2;
    },
    qtyBefore,
    { timeout: 10000 }
  );
  const qtyAfterText = await amoxRow.locator('td').nth(4).textContent();
  const qtyAfter = parseFloat(qtyAfterText || '0');
  assert.ok(Math.abs(qtyBefore - qtyAfter - 0.33) < 0.02, `Expected ~0.33 pack deduction, got ${qtyBefore} -> ${qtyAfter}`);
  await posPage.screenshot({ path: path.join(ARTIFACTS_DIR, '03_pos_pharmacy_afda.png'), fullPage: false });

  // -------------------------------------------------------------------------
  // Context 3: Courier (390x844) advances 4 gate delivery steps
  // -------------------------------------------------------------------------
  console.log('4. Context 3 (Courier 390x844): advancing ORD-KBL-0882 through 4 gate steps...');
  await courierPage.locator('select[aria-label="Роль / Пользователь"]').selectOption('courier@ashna.af');
  await courierPage.getByText('ORD-KBL-0882').first().waitFor({ state: 'visible', timeout: 10000 });
  await checkNoOverflow(courierPage, 'courier-mobile');

  for (const [btnLabel, expectedStatus] of [
    ['Выехал к клиенту', 'en_route'],
    ['Позвонил у ворот', 'at_gate'],
    ['Передал пакет и сдачу', 'delivered'],
    ['Сдал наличные в кассу точки', 'completed'],
  ]) {
    const courierCard = courierPage
      .locator('.card', { hasText: 'ORD-KBL-0882' })
      .filter({ has: courierPage.locator('button', { hasText: btnLabel }) })
      .first();
    const btn = courierCard.locator('button', { hasText: btnLabel });
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    const [stepResp] = await Promise.all([
      courierPage.waitForResponse((r) => r.url().includes('/courier-status') && r.request().method() === 'POST'),
      btn.click(),
    ]);
    const stepText = await stepResp.text();
    assert.equal(stepResp.status(), 200, `Courier step '${btnLabel}' failed (${stepResp.status()}): ${stepText}`);
    const stepJson = JSON.parse(stepText);
    assert.equal(stepJson.order?.status, expectedStatus, `Expected ${expectedStatus}, got ${stepJson.order?.status}`);
  }
  await courierPage.getByText(/статус обновлён → completed/i).waitFor({ state: 'visible', timeout: 10000 });
  await courierPage.screenshot({ path: path.join(ARTIFACTS_DIR, '04_courier_gate_delivery.png'), fullPage: false });

  // Verify Context 1 (Customer) sees completed status (all 5 progress steps done)!
  await customerPage.locator('[data-testid="express-order-tracker"] button').first().click();
  await customerPage.waitForFunction(
    () => document.querySelectorAll('[data-testid="express-order-tracker"] .ax-step-col.is-done').length === 5,
    null,
    { timeout: 10000 }
  );
  await customerPage.screenshot({ path: path.join(ARTIFACTS_DIR, '05_customer_tracker_completed.png'), fullPage: false });

  // -------------------------------------------------------------------------
  // Context 4: Operator (1440x900) checks Cloud billing, XB-8505 deposit, Hash Audit & ARD XLSX
  // -------------------------------------------------------------------------
  console.log('5. Context 4 (Operator 1440x900): verifying Cloud billing, XB-8505, Hash Audit & XLSX...');
  await operatorPage.locator('select[aria-label="Роль / Пользователь"]').selectOption('operator@ashna.af');
  await operatorPage.getByText('Сканеры XB-8505').first().waitFor({ state: 'visible', timeout: 10000 });
  await checkNoOverflow(operatorPage, 'cloud-overview');

  // Verify store 1 wallet deducted 1.5 AFN for ORD-KBL-0882 (450 -> 448.5)
  const store1Row = operatorPage.locator('tbody tr', { hasText: 'Ashna Express · Шахр-е-Нау' }).first();
  const store1Text = await store1Row.textContent();
  assert.ok(store1Text.includes('448.5') || store1Text.includes('448,5'), `Expected 448.5 AFN wallet on Store 1: ${store1Text}`);

  // Tab 2: Scanners XB-8505 -> assign XB8505-KBL-006 ($20 deposit) -> return intact ($20 refund)
  await operatorPage.locator('.pos-tabs button', { hasText: 'Сканеры XB-8505' }).click();
  await operatorPage.locator('tbody').getByText('XB8505-KBL-006').waitFor({ state: 'visible', timeout: 10000 });
  const assignSelect = operatorPage.locator('form select').first();
  const optVal = await assignSelect.locator('option', { hasText: 'XB8505-KBL-006' }).getAttribute('value');
  await assignSelect.selectOption(optVal);
  await operatorPage.locator('button', { hasText: 'Выдать сканер XB-8505' }).click();
  await operatorPage.getByText(/XB8505-KBL-006 выдан/i).waitFor({ state: 'visible', timeout: 10000 });
  await operatorPage.waitForTimeout(150);
  await operatorPage.screenshot({ path: path.join(ARTIFACTS_DIR, '06_cloud_scanners_deposit.png'), fullPage: false });

  const s6Row = operatorPage.locator('tr', { hasText: 'XB8505-KBL-006' });
  await s6Row.locator('button', { hasText: 'Вернуть исправным' }).click();
  await operatorPage.getByText(/XB8505-KBL-006 возвращён \(intact\)/i).waitFor({ state: 'visible', timeout: 10000 });

  // Tab 3: SHA-256 Hash Chain Audit
  await operatorPage.locator('.pos-tabs button', { hasText: 'Hash Chain и Anti-Fraud' }).click();
  await operatorPage.getByText(/Цепочка SHA-256 целостна/i).waitFor({ state: 'visible', timeout: 10000 });
  await operatorPage.waitForTimeout(150);
  await operatorPage.screenshot({ path: path.join(ARTIFACTS_DIR, '07_cloud_hash_audit.png'), fullPage: false });

  // Tab 4: ARD July 2026 Tax Report & XLSX Download
  await operatorPage.locator('.pos-tabs button', { hasText: 'Налоги ARD' }).click();
  await operatorPage.getByText(/Налоговый отчёт ARD/i).waitFor({ state: 'visible', timeout: 10000 });
  await operatorPage.waitForTimeout(150);
  await operatorPage.screenshot({ path: path.join(ARTIFACTS_DIR, '08_cloud_ard_tax.png'), fullPage: false });

  const [download] = await Promise.all([
    operatorPage.waitForEvent('download'),
    operatorPage.locator('button', { hasText: 'Скачать отчёт ARD' }).click(),
  ]);
  const dlPath = await download.path();
  const dlBytes = fs.readFileSync(dlPath);
  assert.equal(dlBytes.subarray(0, 4).toString('binary'), 'PK\x03\x04', 'Downloaded ARD XLSX missing PK header');
  console.log(`   OK: Downloaded ${download.suggestedFilename()} (${dlBytes.byteLength} bytes, valid PK\\x03\\x04 XLSX)`);

  assert.equal(runtimeErrors.length, 0, `Browser runtime errors:\n${runtimeErrors.join('\n')}`);
  console.log('ALL 4-CONTEXT PARALLEL PLAYWRIGHT HANDOFF CHECKS PASSED (0 errors, 0 overflows)!');

  // -------------------------------------------------------------------------
  // Bonus: Read-only Playwright smoke check against the user's live 8097 server
  // -------------------------------------------------------------------------
  console.log('6. Verifying live user server http://127.0.0.1:8097 in Playwright...');
  const liveCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const livePage = await liveCtx.newPage();
  const liveErrors = [];
  attachErrorGuards(livePage, 'live-8097', liveErrors);
  await livePage.goto('http://127.0.0.1:8097', { waitUntil: 'networkidle' });
  for (const tabLabel of ['Ashna Express', 'Ashna POS', 'Курьер', 'Ashna Cloud']) {
    await livePage.locator('.workspace-tabs button', { hasText: tabLabel }).click();
    await livePage.waitForTimeout(200);
    await checkNoOverflow(livePage, `live-8097-${tabLabel}`);
  }
  assert.equal(liveErrors.length, 0, `Live 8097 runtime errors:\n${liveErrors.join('\n')}`);
  await liveCtx.close();
  console.log('   OK: Live server http://127.0.0.1:8097 verified in Chrome (0 errors, 0 overflows)');
} finally {
  if (browser) await browser.close();
  serverProc.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 300));
  if (!serverProc.killed) serverProc.kill('SIGKILL');
}
