import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
const { chromium } = require('playwright');

const ROOT = '/home/ruslan_safaev/ashna_express_pos';
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'playwright', 'roles_cloud');
const DB_PATH = '/tmp/pw_roles.sqlite3';
const PORT = 8103;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = '/usr/bin/google-chrome';
const UVICORN_BIN = path.join(ROOT, '.venv', 'bin', 'uvicorn');

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

async function waitForHealth(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) {
        const json = await res.json();
        if (json?.status === 'ok') return json;
      }
    } catch {
      // waiting for server startup
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}/api/health`);
}

function attachDiagnostics(page, label, collector) {
  page.on('pageerror', (err) => {
    collector.pageErrors.push(`[${label}] pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore expected 403/400 console messages when deliberately testing blocked RBAC or limits
      collector.consoleErrors.push(`[${label}] console.error: ${text}`);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      collector.serverErrors.push(`[${label}] HTTP ${res.status()} ${res.url()}`);
    }
  });
}

async function checkGeometry(page, label, options = {}) {
  const { allowScrollContainers = true } = options;
  const geom = await page.evaluate((allowScroll) => {
    const sw = document.documentElement.scrollWidth;
    const iw = window.innerWidth;
    const issues = [];
    if (sw > iw + 1) {
      issues.push(`Horizontal overflow: scrollWidth=${sw} > innerWidth=${iw}`);
    }

    // Check visible interactive elements within viewport bounds (except inside horizontal scroll strips)
    const interactive = Array.from(
      document.querySelectorAll('button, a, select, input, textarea')
    ).filter((el) => {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    const isInsideScrollStrip = (el) => {
      let cur = el.parentElement;
      while (cur && cur !== document.body) {
        const cls = cur.className || '';
        const st = getComputedStyle(cur);
        if (
          typeof cls === 'string' &&
          (cls.includes('pos-tabs') ||
            cls.includes('data-table-wrap') ||
            cls.includes('stories-row') ||
            cls.includes('workspace-tabs'))
        ) {
          return true;
        }
        if (st.overflowX === 'auto' || st.overflowX === 'scroll') return true;
        cur = cur.parentElement;
      }
      return false;
    };

    for (const el of interactive) {
      const r = el.getBoundingClientRect();
      if (allowScroll && isInsideScrollStrip(el)) continue;
      if (r.right > iw + 2 || r.left < -2) {
        issues.push(
          `Element out of viewport [${Math.round(r.left)}..${Math.round(r.right)}] vs [0..${iw}]: ${el.tagName} "${(el.innerText || el.getAttribute('aria-label') || '').slice(0, 40)}"`
        );
      }
    }

    // Check sibling button collisions inside non-wrapping/same-parent groups
    const parentGroups = new Map();
    for (const el of interactive) {
      if (el.tagName !== 'BUTTON' && el.tagName !== 'A') continue;
      const p = el.parentElement;
      if (!p) continue;
      if (!parentGroups.has(p)) parentGroups.set(p, []);
      parentGroups.get(p).push(el);
    }
    for (const [, els] of parentGroups) {
      if (els.length < 2) continue;
      for (let i = 0; i < els.length; i++) {
        for (let j = i + 1; j < els.length; j++) {
          const a = els[i].getBoundingClientRect();
          const b = els[j].getBoundingClientRect();
          const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ix > 2 && iy > 2) {
            issues.push(
              `Sibling overlap (${Math.round(ix)}x${Math.round(iy)}): "${els[i].innerText.slice(0, 25)}" vs "${els[j].innerText.slice(0, 25)}"`
            );
          }
        }
      }
    }

    // Check SVG chart bounding boxes & text overlap
    const svgReports = [];
    for (const svg of document.querySelectorAll('svg')) {
      const sr = svg.getBoundingClientRect();
      if (sr.width === 0 && sr.height === 0) continue;
      const texts = Array.from(svg.querySelectorAll('text')).map((t) => {
        const tr = t.getBoundingClientRect();
        return {
          text: (t.textContent || '').trim(),
          left: tr.left,
          right: tr.right,
          top: tr.top,
          bottom: tr.bottom,
          width: tr.width,
          height: tr.height,
        };
      });
      const textOverlaps = [];
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i];
          const b = texts[j];
          const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ix > 2 && iy > 2) {
            textOverlaps.push(`"${a.text}" overlaps "${b.text}" (${Math.round(ix)}x${Math.round(iy)})`);
          }
        }
      }
      svgReports.push({
        ariaLabel: svg.getAttribute('aria-label') || '',
        width: Math.round(sr.width),
        height: Math.round(sr.height),
        textCount: texts.length,
        textOverlaps,
      });
    }

    return { scrollWidth: sw, innerWidth: iw, issues, svgReports };
  }, allowScrollContainers);

  return { label, ...geom };
}

async function selectPersona(page, email) {
  const personaSelect = page.locator('select.shell-select', {
    has: page.locator('option[value="operator@ashna.af"]'),
  });
  await personaSelect.waitFor({ state: 'visible' });
  if (email) {
    await personaSelect.locator(`option[value="${email}"]`).waitFor({ state: 'attached' });
    await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST'
      ),
      personaSelect.selectOption(email),
    ]);
  } else {
    await personaSelect.selectOption('');
  }
  await page.waitForTimeout(250);
}

async function switchLang(page, langCode) {
  const labelMap = { ru: 'Рус', fa: 'دری', ps: 'پښتو', en: 'EN' };
  await page.locator('.lang-switcher button', { hasText: labelMap[langCode] }).click();
  await page.waitForFunction(
    (expected) => document.documentElement.lang === expected,
    langCode
  );
  await page.waitForTimeout(200);
}

async function activeWorkspaceName(page) {
  const text = await page.locator('.workspace-tab--active').innerText();
  return text.trim();
}

const serverProc = spawn(
  UVICORN_BIN,
  ['app.main:app', '--host', '127.0.0.1', '--port', String(PORT)],
  {
    cwd: ROOT,
    env: {
      ...process.env,
      ASHNA_DB_PATH: DB_PATH,
      PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }
);

let serverLogs = '';
serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

const report = {
  port: PORT,
  personas: [],
  rbac: {},
  pharmacist: {},
  agent: {},
  courier: {},
  cloud: {},
  geometry: [],
  screenshots: [],
  findings: [],
  diagnostics: { pageErrors: [], consoleErrors: [], serverErrors: [] },
};

let browser;
try {
  await waitForHealth(BASE_URL);
  browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  // =========================================================================
  // 1. ALL 7 KABUL PERSONAS + GUEST MODE IN SEPARATE BROWSER CONTEXTS
  // =========================================================================
  console.log('1. Testing all 7 Kabul Personas + Guest Mode in separate browser contexts...');
  const personaSpecs = [
    { email: '', role: 'guest', expectedWs: 'Express', lang: 'ru' },
    { email: 'operator@ashna.af', role: 'operator', expectedWs: 'Cloud', lang: 'ru' },
    { email: 'owner@ashna.af', role: 'owner', expectedWs: 'Cloud', lang: 'ru' },
    { email: 'cashier@ashna.af', role: 'cashier', expectedWs: 'POS', lang: 'ru' },
    { email: 'pharmacist@ashna.af', role: 'pharmacist', expectedWs: 'POS', lang: 'ru' },
    { email: 'agent@ashna.af', role: 'agent', expectedWs: 'Cloud', lang: 'ru' },
    { email: 'courier@ashna.af', role: 'courier', expectedWs: 'Курьер', lang: 'ru' },
    { email: 'customer@ashna.af', role: 'customer', expectedWs: 'Express', lang: 'ru' },
  ];

  for (const spec of personaSpecs) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    attachDiagnostics(page, `persona-${spec.role}`, report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await page.waitForSelector('select.shell-select');
    if (spec.email) {
      await selectPersona(page, spec.email);
    } else {
      await selectPersona(page, '');
    }
    const activeTab = await activeWorkspaceName(page);
    assert.ok(
      activeTab.includes(spec.expectedWs),
      `Persona ${spec.role} expected workspace "${spec.expectedWs}", got "${activeTab}"`
    );

    const meRes = await page.evaluate(async () => {
      const tok = localStorage.getItem('ashna_auth_token_v1') || '';
      const r = await fetch('/api/auth/me', {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      return r.json();
    });
    assert.equal(meRes.user.role, spec.role);

    const geom = await checkGeometry(page, `persona-${spec.role}-1440`);
    report.geometry.push(geom);
    assert.equal(geom.issues.length, 0, `Geometry issues for ${spec.role}: ${geom.issues.join('; ')}`);

    report.personas.push({
      email: spec.email || '(guest)',
      role: spec.role,
      activeWorkspace: activeTab,
      storeId: meRes.user.store_id,
    });
    await ctx.close();
  }

  // Also test direct cashier -> pharmacist persona switch in a single context
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    attachDiagnostics(page, 'direct-switch-cashier-to-pharmacist', report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await selectPersona(page, 'cashier@ashna.af');
    await selectPersona(page, 'pharmacist@ashna.af');
    const pharmacyHeadingVisible = await page
      .locator('text=Партии AFDA по FEFO')
      .isVisible()
      .catch(() => false);
    assert.ok(
      pharmacyHeadingVisible,
      'Direct switch from cashier@ashna.af to pharmacist@ashna.af must open AFDA Pharmacy tab'
    );
    await ctx.close();
  }

  // =========================================================================
  // 2. CASHIER RBAC, PHARMACIST AFDA & FIELD AGENT 25,000 AFN LIMIT
  // =========================================================================
  console.log('2. Testing Cashier RBAC, Pharmacist AFDA, and Field Agent deposit limit...');

  // 2a. Cashier RBAC
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    attachDiagnostics(page, 'cashier-rbac', report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await selectPersona(page, 'cashier@ashna.af');
    await page.waitForSelector('.quick-tiles-grid');

    const bodyText = await page.locator('main').innerText();
    assert.ok(!bodyText.includes('Cost $'), 'Cashier POS UI must NOT display wholesale Cost $');
    assert.ok(
      bodyText.includes('Закупочная себестоимость и маржа скрыты для роли кассира'),
      'Cashier RBAC notice must be visible in POS'
    );

    const shotCashier = path.join(ARTIFACTS_DIR, '10_cashier_rbac_pos_desktop.png');
    await page.screenshot({ path: shotCashier, fullPage: true });
    report.screenshots.push(shotCashier);

    // Check Pharmacy tab hides wholesale USD column for cashier
    await page.locator('.pos-tabs button', { hasText: 'Аптека AFDA' }).click();
    await page.waitForTimeout(250);
    const pharmHeaders = await page.locator('table.data-table th').allInnerTexts();
    assert.ok(
      !pharmHeaders.some((h) => h.includes('Опт USD')),
      `Cashier must not see "Опт USD" column, saw: ${pharmHeaders.join(', ')}`
    );

    // Check Cloud tab shows blocked state for cashier
    await page.locator('.workspace-tabs button', { hasText: 'Ashna Cloud' }).click();
    await page.waitForTimeout(250);
    await page.waitForSelector('text=Доступ к Ashna Cloud ограничен');

    // Verify API-level protection for cashier token
    const apiChecks = await page.evaluate(async () => {
      const tok = localStorage.getItem('ashna_auth_token_v1') || '';
      const h = { Authorization: `Bearer ${tok}` };
      const [prods, ov, tx, assign, topup, delRec] = await Promise.all([
        fetch('/api/pos/products?store_id=2', { headers: h }).then((r) => r.json()),
        fetch('/api/cloud/overview', { headers: h }).then((r) => r.status),
        fetch('/api/cloud/tax-report?store_id=2', { headers: h }).then((r) => r.status),
        fetch('/api/cloud/scanners/assign', {
          method: 'POST',
          headers: { ...h, 'Content-Type': 'application/json' },
          body: JSON.stringify({ store_id: 2, deposit_mode: 'deposit_50' }),
        }).then((r) => r.status),
        fetch('/api/cloud/wallets/2/topup', {
          method: 'POST',
          headers: { ...h, 'Content-Type': 'application/json' },
          body: JSON.stringify({ method: 'hesabpay', amount_afn: 100 }),
        }).then((r) => r.status),
        fetch('/api/pos/receipts/1', { method: 'DELETE', headers: h }).then((r) => r.status),
      ]);
      const hasWholesale = (prods.products || []).some((p) => 'wholesale_usd' in p);
      return { hasWholesale, ov, tx, assign, topup, delRec };
    });
    assert.equal(apiChecks.hasWholesale, false, 'Cashier /api/pos/products must strip wholesale_usd');
    assert.equal(apiChecks.ov, 403);
    assert.equal(apiChecks.tx, 403);
    assert.equal(apiChecks.assign, 403);
    assert.equal(apiChecks.topup, 403);
    assert.equal(apiChecks.delRec, 403);
    report.rbac = { uiHiddenWholesale: true, cloudBlockedInUi: true, apiStatuses: apiChecks };
    await ctx.close();
  }

  // 2b. Pharmacist AFDA landing
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    attachDiagnostics(page, 'pharmacist-afda', report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await selectPersona(page, 'pharmacist@ashna.af');
    await page.waitForSelector('text=Партии AFDA по FEFO');
    await page.waitForSelector('text=EXP99');
    await page.waitForSelector('text=AMX15D');

    // Click INN chip Amoxicillin
    await page.locator('button', { hasText: 'Amoxicillin' }).first().click();
    await page.waitForTimeout(250);
    const subRows = await page.locator('table.data-table').nth(1).locator('tbody tr').count();
    assert.ok(subRows >= 2, `Expected >=2 Amoxicillin substitutes, got ${subRows}`);

    const shotPharm = path.join(ARTIFACTS_DIR, '11_pharmacist_afda_desktop.png');
    await page.screenshot({ path: shotPharm, fullPage: true });
    report.screenshots.push(shotPharm);
    report.pharmacist = { landedInPharmacyTab: true, storeId: 3, amoxicillinSubstitutes: subRows };
    await ctx.close();
  }

  // 2c. Kabul Field Agent (25,000 AFN limit)
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    attachDiagnostics(page, 'field-agent', report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await selectPersona(page, 'agent@ashna.af');
    await page.waitForSelector('text=Агент Мераджа');

    // Initial remaining: 25,000 - 4,500 = 20,500 AFN
    await page.waitForSelector('text=20 500 ؋');

    // Verify Russian store names render in Russian (not Dari name_fa)
    const walletTableText = await page.locator('table.data-table').first().innerText();
    assert.ok(
      walletTableText.includes('Дуккан Баракат'),
      `Expected Russian store name "Дуккан Баракат" in wallet table, got: ${walletTableText.slice(0, 200)}`
    );

    // Topup Barakat Dukkan (store 4 - 4th row) via field_agent within limit (5,000 AFN)
    const barakatRow = page.locator('table.data-table tbody tr').nth(3);
    await barakatRow.locator('button', { hasText: 'Пополнить кошелёк точки' }).click();
    await page.locator('.modal-card select.select-input').selectOption('field_agent');
    await page.locator('.modal-card input.input').fill('5000');
    await page.locator('.modal-card button[type="submit"]').click();
    await page.waitForSelector('text=пополнен на 5 000 ؋');
    await page.waitForSelector('text=15 500 ؋');

    // Attempt topup exceeding remaining limit (20,000 AFN > 15,500 AFN)
    await barakatRow.locator('button', { hasText: 'Пополнить кошелёк точки' }).click();
    await page.locator('.modal-card select.select-input').selectOption('field_agent');
    await page.locator('.modal-card input.input').fill('20000');
    await page.locator('.modal-card button[type="submit"]').click();
    await page.waitForSelector('text=Превышен лимит депозита полевого агента');

    const shotAgent = path.join(ARTIFACTS_DIR, '12_agent_limit_warning_desktop.png');
    await page.screenshot({ path: shotAgent, fullPage: true });
    report.screenshots.push(shotAgent);
    report.agent = { initialRemainingAfn: 20500, toppedUpAfn: 5000, remainingAfterAfn: 15500, overLimitBlocked: true };
    await ctx.close();
  }

  // =========================================================================
  // 3. COURIER WORKSPACE FULL SIMULATION (#882, 500 AFN / 75 AFN, RU & FA RTL)
  // =========================================================================
  console.log('3. Running CourierWorkspace full simulation (Mobile 390x844 & Desktop 1440x900, RU & FA RTL)...');

  // Create fresh Express Order #882 via Customer context -> Pick in POS Cashier context
  {
    const custCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const custPage = await custCtx.newPage();
    attachDiagnostics(custPage, 'customer-create-882', report.diagnostics);
    await custPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await selectPersona(custPage, 'customer@ashna.af');

    // Place order #882 (>= 350 AFN: Pulao 365 + 2x Naan 60 = 425 AFN, cash_afn 500 -> change 75 AFN, voice_note 11s)
    const createdOrder = await custPage.evaluate(async () => {
      const tok = localStorage.getItem('ashna_auth_token_v1') || '';
      const boot = await fetch('/api/bootstrap?store_id=1&lite=0').then((r) => r.json());
      const pulao = boot.products.find((p) => p.barcode === '4601000002018');
      const naan = boot.products.find((p) => p.barcode === '4601000001011');
      const res = await fetch('/api/express/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        },
        body: JSON.stringify({
          store_id: 1,
          customer_name: 'Мариам Ахмади',
          customer_phone: '+93799221100',
          nahia: 'Shahr-e-Naw',
          landmark_text: 'За углом от мечети Хаджи Якуб, зелёные ворота',
          voice_note_duration_sec: 11,
          leave_at_gate: true,
          call_on_arrival: true,
          pickup: false,
          payment_method: 'cash_afn',
          cash_tendered_afn: 500,
          items: [
            { product_id: pulao.id, qty: 1, sale_unit: 'unit' },
            { product_id: naan.id, qty: 2, sale_unit: 'unit' },
          ],
        }),
      });
      return res.json();
    });
    assert.equal(createdOrder.order.order_no, 'ORD-KBL-0882');
    assert.equal(createdOrder.order.halal_seal_code, '#882');
    assert.equal(createdOrder.order.courier_change_afn, 75);
    await custCtx.close();

    // Pick #882 via POS Cashier UI
    const posCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const posPage = await posCtx.newPage();
    attachDiagnostics(posPage, 'pos-pick-882', report.diagnostics);
    await posPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await selectPersona(posPage, 'operator@ashna.af');
    await posPage.locator('.workspace-tabs button', { hasText: 'Ashna POS' }).click();
    await posPage.locator('.pos-tabs button', { hasText: 'Сборка Ashna Express' }).click();
    await posPage.waitForSelector('text=ORD-KBL-0882');
    const card882 = posPage.locator('.card', { hasText: 'ORD-KBL-0882' }).first();
    const scanButtons = card882.locator('button', { hasText: 'Скан XB-8505' });
    const count = await scanButtons.count();
    for (let i = 0; i < count; i++) {
      await scanButtons.nth(i).click();
    }
    await card882.locator('button', { hasText: 'Пробить позиции через XB-8505' }).click();
    await posPage.waitForSelector('text=Заказ ORD-KBL-0882 собран');
    await posCtx.close();
  }

  // Courier Mobile 390x844 (RU + FA RTL) + Desktop 1440x900
  {
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    mobileCtx.setDefaultTimeout(12000);
    const mPage = await mobileCtx.newPage();
    attachDiagnostics(mPage, 'courier-mobile', report.diagnostics);
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await selectPersona(mPage, 'courier@ashna.af');
    await mPage.waitForSelector('text=ORD-KBL-0882');

    const card882 = mPage.locator('.card', { hasText: 'ORD-KBL-0882' }).first();
    const cardText = await card882.innerText();
    assert.ok(cardText.includes('Shahr-e-Naw'), 'Missing Nahia Shahr-e-Naw');
    assert.ok(cardText.includes('Хаджи Якуб'), 'Missing landmark text');
    assert.ok(cardText.includes('Передать строго у ворот двора (Махрам)'), 'Missing Mahram badge');
    assert.ok(cardText.includes('#882'), 'Missing Halal seal #882');
    assert.ok(cardText.includes('500 ؋'), 'Missing 500 AFN cash to collect');
    assert.ok(cardText.includes('75 ؋'), 'Missing 75 AFN exact change');

    // Click voice landmark playback button
    const voiceBtn = card882.locator('button', { hasText: 'Голосовой ориентир' });
    await voiceBtn.click();
    await mPage.waitForTimeout(150);
    const playingVisible = await card882.locator('button', { hasText: 'Воспроизведение' }).isVisible();
    assert.ok(playingVisible, 'Voice playback state did not activate');

    const geomMobRu = await checkGeometry(mPage, 'courier-mobile-390-ru');
    report.geometry.push(geomMobRu);
    assert.equal(geomMobRu.issues.length, 0, `Courier mobile RU geometry: ${geomMobRu.issues.join('; ')}`);

    const shotMobRu = path.join(ARTIFACTS_DIR, '07_courier_mobile_ru.png');
    await mPage.screenshot({ path: shotMobRu, fullPage: true });
    report.screenshots.push(shotMobRu);

    // Switch to Dari (fa) RTL on Mobile 390x844
    await switchLang(mPage, 'fa');
    const dirAttr = await mPage.evaluate(() => document.documentElement.dir);
    assert.equal(dirAttr, 'rtl');
    const cardTextFa = await card882.innerText();
    assert.ok(cardTextFa.includes('تحویل فقط در دروازه حیاط'), 'Missing Dari Mahram gate badge');
    assert.ok(cardTextFa.includes('۵۰۰ ؋') && cardTextFa.includes('۷۵ ؋'), 'Missing Persian numerals for 500 / 75 AFN');

    const geomMobFa = await checkGeometry(mPage, 'courier-mobile-390-fa');
    report.geometry.push(geomMobFa);
    assert.equal(geomMobFa.issues.length, 0, `Courier mobile FA geometry: ${geomMobFa.issues.join('; ')}`);

    const shotMobFa = path.join(ARTIFACTS_DIR, '08_courier_mobile_fa_rtl.png');
    await mPage.screenshot({ path: shotMobFa, fullPage: true });
    report.screenshots.push(shotMobFa);

    // Switch back to RU and verify Desktop 1440x900
    await switchLang(mPage, 'ru');
    await mobileCtx.close();

    const deskCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    deskCtx.setDefaultTimeout(12000);
    const dPage = await deskCtx.newPage();
    attachDiagnostics(dPage, 'courier-desktop', report.diagnostics);
    await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await selectPersona(dPage, 'courier@ashna.af');
    await dPage.waitForSelector('text=ORD-KBL-0882');

    const geomDesk = await checkGeometry(dPage, 'courier-desktop-1440-ru');
    report.geometry.push(geomDesk);
    assert.equal(geomDesk.issues.length, 0, `Courier desktop geometry: ${geomDesk.issues.join('; ')}`);

    const shotDesk = path.join(ARTIFACTS_DIR, '09_courier_desktop_ru.png');
    await dPage.screenshot({ path: shotDesk, fullPage: true });
    report.screenshots.push(shotDesk);

    // Click through all 4 courier steps on ORD-KBL-0882!
    const dCard = dPage.locator('.card', { hasText: 'ORD-KBL-0882' }).filter({ hasText: 'Shahr-e-Naw' });
    const steps = [
      { btnText: 'Выехал к клиенту', expectedStatus: 'en_route' },
      { btnText: 'Позвонил у ворот', expectedStatus: 'at_gate' },
      { btnText: 'Передал пакет и сдачу', expectedStatus: 'delivered' },
      { btnText: 'Сдал наличные в кассу точки', expectedStatus: 'completed' },
    ];
    const stepLog = [];
    for (const s of steps) {
      await dCard.locator('button', { hasText: s.btnText }).click();
      await dPage.waitForSelector(`text=ORD-KBL-0882: статус обновлён → ${s.expectedStatus}`);
      stepLog.push(s.expectedStatus);
    }
    // Once completed, order leaves active filter; toggle "Показать все" to confirm completed badge!
    await dPage.locator('button', { hasText: 'Показать все' }).click();
    await dCard.locator('text=Рейс завершён и наличные сданы в кассу').waitFor();
    report.courier = {
      orderNo: 'ORD-KBL-0882',
      seal: '#882',
      cashCollectAfn: 500,
      changeAfn: 75,
      voicePlaybackVerified: true,
      mahramGateVerified: true,
      stepsCompleted: stepLog,
    };
    await deskCtx.close();
  }

  // =========================================================================
  // 4. CLOUD WORKSPACE (OPERATOR MERAJ & RUSLAN) EVERY CONTROL & CHART
  // =========================================================================
  console.log('4. Testing CloudWorkspace (Charts, XB-8505 Deposit/Act/Return, Wallets, Hash Audit, ARD Tax + XLSX)...');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    attachDiagnostics(page, 'cloud-operator', report.diagnostics);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-tab');
    await selectPersona(page, 'operator@ashna.af');
    await page.waitForSelector('text=Чеков по сети Кабула');

    // 4a. Overview + SVG Charts + Wallet Topups (HesabPay, M-Paisa, Field Agent)
    const geomOv = await checkGeometry(page, 'cloud-overview-1440-ru');
    report.geometry.push(geomOv);
    assert.equal(geomOv.issues.length, 0, `Cloud overview geometry: ${geomOv.issues.join('; ')}`);
    assert.equal(geomOv.svgReports.length, 2, `Expected 2 SVG charts, got ${geomOv.svgReports.length}`);
    for (const svg of geomOv.svgReports) {
      assert.ok(svg.width > 300 && svg.height > 100, `SVG chart too small: ${svg.width}x${svg.height}`);
      assert.equal(svg.textOverlaps.length, 0, `SVG text overlap in ${svg.ariaLabel}: ${svg.textOverlaps.join('; ')}`);
    }

    const shotOvRu = path.join(ARTIFACTS_DIR, '01_cloud_overview_charts_ru_desktop.png');
    await page.screenshot({ path: shotOvRu, fullPage: true });
    report.screenshots.push(shotOvRu);

    // Top up stores via HesabPay, M-Paisa, and Field Agent (Store 2 - 2nd row)
    const store2Row = page.locator('table.data-table tbody tr').nth(1);
    await store2Row.locator('button', { hasText: 'Пополнить кошелёк точки' }).click();
    await page.locator('.modal-card select.select-input').selectOption('hesabpay');
    await page.locator('.modal-card input.input').fill('300');
    await page.locator('.modal-card button[type="submit"]').click();
    await page.waitForSelector('text=пополнен на 300 ؋');

    await store2Row.locator('button', { hasText: 'Пополнить кошелёк точки' }).click();
    await page.locator('.modal-card select.select-input').selectOption('mpaisa');
    await page.locator('.modal-card input.input').fill('200');
    await page.locator('.modal-card button[type="submit"]').click();
    await page.waitForSelector('text=пополнен на 200 ؋');

    await store2Row.locator('button', { hasText: 'Пополнить кошелёк точки' }).click();
    await page.locator('.modal-card select.select-input').selectOption('field_agent');
    await page.locator('.modal-card input.input').fill('150');
    await page.locator('.modal-card button[type="submit"]').click();
    await page.waitForSelector('text=пополнен на 150 ؋');

    // Dari RTL Overview screenshot
    await switchLang(page, 'fa');
    await page.evaluate(() => window.scrollTo(0, 0));
    const svgDirsFa = await page.evaluate(() =>
      Array.from(document.querySelectorAll('svg[role="img"]')).map((s) => getComputedStyle(s).direction)
    );
    assert.deepEqual(svgDirsFa, ['ltr', 'ltr'], 'Cloud SVG charts must force CSS direction:ltr in RTL mode');
    const geomOvFa = await checkGeometry(page, 'cloud-overview-1440-fa');
    report.geometry.push(geomOvFa);
    assert.equal(geomOvFa.issues.length, 0, `Cloud overview FA geometry: ${geomOvFa.issues.join('; ')}`);
    const shotOvFa = path.join(ARTIFACTS_DIR, '02_cloud_overview_fa_rtl_desktop.png');
    await page.screenshot({ path: shotOvFa, fullPage: true });
    report.screenshots.push(shotOvFa);
    await switchLang(page, 'ru');

    // 4b. XB-8505 Hardware & 50% Deposit Registry + Handover Act Modal + Returns
    await page.locator('.pos-tabs button', { hasText: 'Сканеры XB-8505' }).click();
    await page.waitForSelector('text=Реестр сканеров XB-8505');

    // Assign free scanner #1 with 50% $20 deposit
    const scannerSelect = page.locator('form select.select-input').nth(0);
    const storeSelect = page.locator('form select.select-input').nth(1);
    const modeSelect = page.locator('form select.select-input').nth(2);

    await scannerSelect.selectOption({ index: 1 }); // first free scanner (XB8505-KBL-005 or 006)
    await storeSelect.selectOption('1');
    await modeSelect.selectOption('deposit_50');
    await page.locator('form button[type="submit"]', { hasText: 'Выдать сканер XB-8505' }).click();
    await page.waitForSelector('text=$20 / 1 325 ؋');

    // Assign free scanner #2 with $0 anchor promo
    await scannerSelect.selectOption({ index: 1 });
    await storeSelect.selectOption('2');
    await modeSelect.selectOption('anchor_zero');
    await page.locator('form button[type="submit"]', { hasText: 'Выдать сканер XB-8505' }).click();
    await page.waitForSelector('text=$0 Промо');

    const shotScanners = path.join(ARTIFACTS_DIR, '03_cloud_scanners_ru_desktop.png');
    await page.screenshot({ path: shotScanners, fullPage: true });
    report.screenshots.push(shotScanners);

    // Open Bilingual Dari/RU Handover Act Modal for XB8505-KBL-002 (active deposit_50)
    const sc002Row = page.locator('table.data-table tbody tr', { hasText: 'XB8505-KBL-002' });
    await sc002Row.locator('button', { hasText: 'Акт приёма-передачи' }).click();
    await page.waitForSelector('text=АКТ ПРИЁМА-ПЕРЕДАЧИ ОБОРУДОВАНИЯ Ashna POS');
    await page.waitForSelector('text=سند تحویل اسکنر آشنا POS');
    const shotAct = path.join(ARTIFACTS_DIR, '04_cloud_handover_act_modal.png');
    await page.screenshot({ path: shotAct, fullPage: true });
    report.screenshots.push(shotAct);
    await page.locator('.modal-close').click();

    // Return XB8505-KBL-002 intact -> $20 refunded
    await sc002Row.locator('button', { hasText: 'Вернуть исправным' }).click();
    await page.waitForSelector('text=возвращён (intact) · Возврат залога: $20');

    // Return XB8505-KBL-003 damaged ($8 repair deducted -> $12 refunded)
    const sc003Row = page.locator('table.data-table tbody tr', { hasText: 'XB8505-KBL-003' });
    await sc003Row.locator('button', { hasText: 'Повреждён' }).click();
    await page.locator('.modal-card input.input').fill('8');
    await page.locator('.modal-card button', { hasText: 'Подтвердить' }).click();
    await page.waitForSelector('text=возвращён (damaged) · Возврат залога: $12');

    // 4c. Hash Chain Audit & Anti-Fraud
    await page.locator('.pos-tabs button', { hasText: 'Hash Chain и Anti-Fraud' }).click();
    await page.waitForSelector('text=Криптографическая проверка SHA-256 Hash Chain');
    await page.locator('button', { hasText: 'Проверить цепь' }).click();
    await page.waitForSelector('text=Цепочка SHA-256 целостна');
    const auditBanner = await page.locator('text=Цепочка SHA-256 целостна').innerText();
    const voidRows = await page.locator('table.data-table').nth(1).locator('tbody tr').count();
    assert.ok(voidRows >= 1, 'Expected at least 1 Anti-Fraud void scan entry');

    const shotAudit = path.join(ARTIFACTS_DIR, '05_cloud_audit_ru_desktop.png');
    await page.screenshot({ path: shotAudit, fullPage: true });
    report.screenshots.push(shotAudit);

    // 4d. July 2026 Afghanistan Tax Report (ARD - BRT + 10% CIT) & .xlsx download
    await page.locator('.pos-tabs button', { hasText: 'Налоги ARD Июль 2026' }).click();
    await page.waitForSelector('text=Налоговый отчёт ARD');

    // Store 4: Barakat Dukkan (small shop < 2M AFN/yr -> 0% BRT + 10% vs 20% CIT)
    const topStoreSelect = page.locator('header select.shell-select').first();
    await topStoreSelect.selectOption('4');
    await page.waitForSelector('text=0% BRT');
    const barakatTaxText = await page.locator('main').innerText();
    assert.ok(barakatTaxText.includes('0% BRT'), 'Barakat Dukkan should have 0% BRT');
    assert.ok(barakatTaxText.includes('Экономия CIT'), 'Missing CIT savings card');

    // Store 2: Nawi Khairkhwa Market (company -> 4% BRT + 10% vs 20% CIT)
    await topStoreSelect.selectOption('2');
    await page.waitForSelector('text=4% BRT');

    // Real Playwright file download for .xlsx
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button', { hasText: 'Скачать отчёт ARD (.xlsx)' }).click(),
    ]);
    const suggested = download.suggestedFilename();
    assert.match(suggested, /^ashna_ard_tax_2_2026-Q4\.xlsx$/);
    const xlsxPath = path.join(ARTIFACTS_DIR, suggested);
    await download.saveAs(xlsxPath);
    const xlsxBytes = fs.readFileSync(xlsxPath);
    assert.ok(xlsxBytes.length > 2000, `Downloaded xlsx too small: ${xlsxBytes.length} bytes`);
    assert.equal(xlsxBytes.slice(0, 2).toString('ascii'), 'PK', 'XLSX must be a valid ZIP/OOXML file');

    // Verify sheets using project python + openpyxl
    const sheetCheck = execFileSync(
      path.join(ROOT, '.venv', 'bin', 'python'),
      [
        '-c',
        `import openpyxl, sys; wb = openpyxl.load_workbook(sys.argv[1]); print(",".join(wb.sheetnames))`,
        xlsxPath,
      ],
      { encoding: 'utf8' }
    ).trim();
    assert.equal(sheetCheck, 'ARD Tax Summary,Receipts Register');

    const shotTax = path.join(ARTIFACTS_DIR, '06_cloud_tax_ard_ru_desktop.png');
    await page.screenshot({ path: shotTax, fullPage: true });
    report.screenshots.push(shotTax);

    // Also test mobile 390x844 Cloud geometry (RU & FA)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.pos-tabs button', { hasText: 'Юнит-экономика' }).click();
    await page.waitForTimeout(250);
    const geomCloudMobRu = await checkGeometry(page, 'cloud-overview-390-ru');
    report.geometry.push(geomCloudMobRu);
    assert.equal(geomCloudMobRu.issues.length, 0, `Cloud mobile RU geometry: ${geomCloudMobRu.issues.join('; ')}`);

    await switchLang(page, 'fa');
    const geomCloudMobFa = await checkGeometry(page, 'cloud-overview-390-fa');
    report.geometry.push(geomCloudMobFa);
    assert.equal(geomCloudMobFa.issues.length, 0, `Cloud mobile FA geometry: ${geomCloudMobFa.issues.join('; ')}`);

    report.cloud = {
      chartsCount: geomOv.svgReports.length,
      chartOverlaps: 0,
      walletTopupsVerified: ['hesabpay', 'mpaisa', 'field_agent'],
      scannersVerified: ['deposit_50', 'anchor_zero', 'handover_act_modal', 'return_intact_$20', 'return_damaged_$12'],
      hashAuditBanner: auditBanner,
      voidScanRows: voidRows,
      taxStoresVerified: { barakat: '0% BRT', nawiKhairkhwa: '4% BRT' },
      xlsxDownloaded: { filename: suggested, bytes: xlsxBytes.length, sheets: sheetCheck.split(',') },
    };

    await ctx.close();
  }

  // Verify zero uncaught pageErrors and zero HTTP 5xx
  assert.equal(
    report.diagnostics.pageErrors.length,
    0,
    `Uncaught pageerrors: ${report.diagnostics.pageErrors.join('\n')}`
  );
  assert.equal(
    report.diagnostics.serverErrors.length,
    0,
    `HTTP 5xx errors: ${report.diagnostics.serverErrors.join('\n')}`
  );

  fs.writeFileSync(
    path.join(ARTIFACTS_DIR, 'report.json'),
    JSON.stringify(report, null, 2),
    'utf8'
  );
  console.log('ALL CHECKS PASSED!');
  console.log(JSON.stringify({
    personasCount: report.personas.length,
    rbac: report.rbac,
    pharmacist: report.pharmacist,
    agent: report.agent,
    courier: report.courier,
    cloud: report.cloud,
    geometryChecks: report.geometry.length,
    screenshots: report.screenshots.length,
    findings: report.findings,
    pageErrors: report.diagnostics.pageErrors.length,
    serverErrors: report.diagnostics.serverErrors.length,
  }, null, 2));
} finally {
  if (browser) await browser.close().catch(() => {});
  serverProc.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 400));
  if (!serverProc.killed) serverProc.kill('SIGKILL');
}
