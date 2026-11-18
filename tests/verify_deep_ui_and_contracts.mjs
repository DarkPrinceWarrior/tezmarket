import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ASHNA_BASE_URL || 'http://127.0.0.1:8097';

function walkFiles(dir, exts = ['.js', '.jsx']) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

// =========================================================================
// 1. 100% t('...') Key Coverage Audit across web/**
// =========================================================================
console.log('1. Auditing 100% t("...") key coverage across web/**...');
const i18nMod = await import(pathToFileURL(path.join(ROOT, 'web', 'i18n.js')).href);
const { TRANSLATIONS, createT } = i18nMod;
const langs = ['ru', 'fa', 'ps', 'en'];

const webFiles = walkFiles(path.join(ROOT, 'web'));
const keyUsages = [];
const callRe = /\bt\(\s*(['"`])([a-zA-Z0-9_.-]+)\1(?:\s*,\s*([^)]+))?\)/g;

for (const file of webFiles) {
  const rel = path.relative(ROOT, file);
  const src = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = callRe.exec(src)) !== null) {
    const key = m[2];
    const hasFallback = Boolean(m[3] && m[3].trim().length > 0);
    if (key.includes('.')) {
      keyUsages.push({ file: rel, key, hasFallback, rawFallback: m[3]?.trim() || '' });
    }
  }
}

assert.ok(keyUsages.length > 50, `Expected >50 t() calls, found ${keyUsages.length}`);

const missingTranslations = [];
const rawKeyLeaks = [];

for (const usage of keyUsages) {
  for (const lang of langs) {
    const dictVal = TRANSLATIONS[lang]?.[usage.key];
    if (!dictVal || typeof dictVal !== 'string' || dictVal.trim() === '') {
      missingTranslations.push({ lang, ...usage });
    }
    const tFn = createT(lang);
    const resolved = usage.hasFallback
      ? tFn(usage.key, usage.rawFallback.replace(/^['"`]|['"`]$/g, ''))
      : tFn(usage.key);
    if (!resolved || resolved === usage.key || /^[a-z0-9_]+\.[a-z0-9_.]+$/i.test(resolved)) {
      rawKeyLeaks.push({ lang, ...usage, resolved });
    }
  }
}

if (missingTranslations.length > 0) {
  console.error('Missing TRANSLATIONS entries found:', missingTranslations.slice(0, 30));
}
if (rawKeyLeaks.length > 0) {
  console.error('Raw key leaks found:', rawKeyLeaks.slice(0, 30));
}
assert.equal(rawKeyLeaks.length, 0, `Found ${rawKeyLeaks.length} raw dotted key leaks`);
assert.equal(
  missingTranslations.length,
  0,
  `Found ${missingTranslations.length} missing TRANSLATIONS entries across ru/fa/ps/en`
);
console.log(`   OK: Audited ${keyUsages.length} t() usages across ${webFiles.length} files — 0 missing keys, 0 raw key leaks across ru/fa/ps/en`);

// =========================================================================
// 2. Frontend <-> Backend Payload & Guest-Mode UX Audit
// =========================================================================
console.log('2. Auditing Guest-Mode UX & Frontend <-> Backend Contracts...');

async function fetchJson(urlPath) {
  const res = await fetch(`${BASE_URL}${urlPath}`);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response on ${urlPath} (${res.status}): ${text.slice(0, 200)}`);
  }
  assert.equal(res.status, 200, `Guest GET ${urlPath} returned HTTP ${res.status}: ${text}`);
  return json;
}

const bootData = await fetchJson('/api/bootstrap?store_id=1&lite=0');
assert.ok(Array.isArray(bootData.stores) && bootData.stores.length >= 4);
assert.ok(Array.isArray(bootData.nahias) && bootData.nahias.length >= 8);
assert.ok(Array.isArray(bootData.products) && bootData.products.length >= 24);
assert.ok(Array.isArray(bootData.categories) && bootData.categories.length >= 6);
assert.ok(Array.isArray(bootData.stories) && bootData.stories.length >= 4);

const demoUsersData = await fetchJson('/api/auth/demo-users');
assert.ok(Array.isArray(demoUsersData.users) && demoUsersData.users.length === 7);

const meData = await fetchJson('/api/auth/me');
assert.ok(meData.user && meData.user.role === 'guest');

const expressCatalog = await fetchJson('/api/express/catalog?store_id=1&nahia=Shahr-e-Naw&lite=0');
assert.ok(Array.isArray(expressCatalog.products) && expressCatalog.products.length >= 20);
assert.ok(expressCatalog.nearest_store?.id === 1);

const expressOrders = await fetchJson('/api/express/orders');
assert.ok(Array.isArray(expressOrders.orders) && expressOrders.orders.length >= 2);

const posProducts = await fetchJson('/api/pos/products?store_id=1');
assert.ok(Array.isArray(posProducts.products) && posProducts.products.length >= 20);

const posReceipts = await fetchJson('/api/pos/receipts?store_id=1&limit=8');
assert.ok(Array.isArray(posReceipts.receipts));

const fefoData = await fetchJson('/api/pos/pharmacy/fefo?store_id=3');
assert.ok(Array.isArray(fefoData.batches) && fefoData.batches.length >= 4);
assert.ok(Array.isArray(fefoData.expired_batches) && fefoData.expired_batches.length >= 1);

const subsData = await fetchJson('/api/pos/pharmacy/substitutes?store_id=3&inn=Amoxicillin');
assert.ok(Array.isArray(subsData.substitutes) && subsData.substitutes.length >= 2);

const nasiyaData = await fetchJson('/api/pos/nasiya?store_id=1');
assert.ok(Array.isArray(nasiyaData.customers) && nasiyaData.customers.length >= 1);

const transfersData = await fetchJson('/api/pos/transfers?store_id=1');
assert.ok(Array.isArray(transfersData.transfers) && transfersData.transfers.length >= 1);

const cloudOverview = await fetchJson('/api/cloud/overview');
assert.ok(Array.isArray(cloudOverview.stores) && cloudOverview.stores.length === 4);
assert.ok(cloudOverview.unit_economics?.payback_30d_series?.length > 0);
assert.ok(cloudOverview.scanner_summary?.total >= 8);

const cloudScanners = await fetchJson('/api/cloud/scanners');
assert.ok(Array.isArray(cloudScanners.scanners) && cloudScanners.scanners.length >= 8);

const hashAudit = await fetchJson('/api/cloud/hash-audit?store_id=1');
assert.equal(hashAudit.valid, true);

const taxReport = await fetchJson('/api/cloud/tax-report?store_id=1&quarter=2026-Q4');
assert.equal(taxReport.brt_rate_pct, 4.0);
assert.ok(taxReport.cit_savings_afn >= 0);

// Verify all frontend apiFetch paths exist in app/main.py
const mainPy = fs.readFileSync(path.join(ROOT, 'app', 'main.py'), 'utf8');
const backendRoutes = new Set();
const routeRe = /@app\.(get|post|put|delete|patch)\(\s*["']([^"']+)["']/g;
let rm;
while ((rm = routeRe.exec(mainPy)) !== null) {
  backendRoutes.add(rm[2]);
}

const frontendPaths = new Set();
const apiFetchRe = /apiFetch\(\s*(['"`])(\/api\/[^'"`?]+)(?:\?[^'"`]*)?\1/g;
for (const file of webFiles) {
  const src = fs.readFileSync(file, 'utf8');
  let am;
  while ((am = apiFetchRe.exec(src)) !== null) {
    // Normalize template interpolations like ${order.id} -> {param}
    const normalized = am[2].replace(/\$\{[^}]+\}/g, '{param}');
    frontendPaths.add(normalized);
  }
}

for (const fPath of frontendPaths) {
  const matched = [...backendRoutes].some((bRoute) => {
    const bNorm = bRoute.replace(/\{[^}]+\}/g, '{param}');
    return bNorm === fPath;
  });
  assert.ok(matched, `Frontend calls ${fPath} which does not match any backend route`);
}

// Check specific Express & POS contract fields in source
const ussdModalSrc = fs.readFileSync(path.join(ROOT, 'web', 'views', 'express', 'UssdModal.jsx'), 'utf8');
assert.ok(ussdModalSrc.includes('res.menu_text') || ussdModalSrc.includes('menu_text'), 'UssdModal must read res.menu_text');
const cartDrawerSrc = fs.readFileSync(path.join(ROOT, 'web', 'views', 'express', 'CartCheckoutDrawer.jsx'), 'utf8');
assert.match(cartDrawerSrc, /res\??\.order/, 'CartCheckoutDrawer must unwrap res?.order');
const cloudViewSrc = fs.readFileSync(path.join(ROOT, 'web', 'views', 'pos', 'CloudOperatorView.jsx'), 'utf8');
assert.ok(cloudViewSrc.includes('ovRes?.stores') || cloudViewSrc.includes('overview'), 'CloudOperatorView must read /api/cloud/overview');

console.log(`   OK: Guest-mode GETs (15 endpoints) all 200 OK & ${frontendPaths.size} frontend API paths match backend routes`);

// =========================================================================
// 3. Real React SSR Render Smoke Check (react-dom/server renderToString)
// =========================================================================
console.log('3. Running React SSR renderToString smoke check across all workspaces & 4 languages...');
const esbuild = require('esbuild');
const React = require('react');
const ReactDOMServer = require('react-dom/server');

// Minimal browser globals for SSR
globalThis.window = {
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  print: () => {},
};
globalThis.document = {
  documentElement: { dir: 'ltr', lang: 'ru', dataset: {} },
  title: '',
};
globalThis.localStorage = globalThis.window.localStorage;

const ssrBundle = await esbuild.build({
  stdin: {
    contents: `
      import App from './web/App.jsx';
      import { ExpressWorkspace } from './web/views/ExpressWorkspace.jsx';
      import { PosWorkspace, CourierWorkspace, CloudWorkspace } from './web/views/PosCloudWorkspace.jsx';
      import { ExpressPickPanel } from './web/views/pos/ExpressPickPanel.jsx';
      import { PharmacyAfdaPanel } from './web/views/pos/PharmacyAfdaPanel.jsx';
      import { NasiyaLedgerPanel } from './web/views/pos/NasiyaLedgerPanel.jsx';
      import { TransfersPanel } from './web/views/pos/TransfersPanel.jsx';
      import { ProductSheet } from './web/views/express/ProductSheet.jsx';
      import { KabulAddressModal } from './web/views/express/KabulAddressModal.jsx';
      import { CartCheckoutDrawer } from './web/views/express/CartCheckoutDrawer.jsx';
      import { OrderTrackerView } from './web/views/express/OrderTrackerView.jsx';
      import { UssdModal } from './web/views/express/UssdModal.jsx';
      import { ec } from './web/views/express/expressLocale.js';
      import { createT, LANGUAGES } from './web/i18n.js';
      export {
        App, ExpressWorkspace, PosWorkspace, CourierWorkspace, CloudWorkspace,
        ExpressPickPanel, PharmacyAfdaPanel, NasiyaLedgerPanel, TransfersPanel,
        ProductSheet, KabulAddressModal, CartCheckoutDrawer, OrderTrackerView, UssdModal,
        ec, createT, LANGUAGES,
      };
    `,
    resolveDir: ROOT,
    loader: 'jsx',
  },
  jsx: 'automatic',
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  external: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
});

const modObj = { exports: {} };
const fn = new Function('require', 'module', 'exports', ssrBundle.outputFiles[0].text);
fn(require, modObj, modObj.exports);
const {
  App, ExpressWorkspace, PosWorkspace, CourierWorkspace, CloudWorkspace,
  ExpressPickPanel, PharmacyAfdaPanel, NasiyaLedgerPanel, TransfersPanel,
  ProductSheet, KabulAddressModal, CartCheckoutDrawer, OrderTrackerView, UssdModal,
  ec: ssrEc, createT: ssrCreateT, LANGUAGES,
} = modObj.exports;

// Check App shell render
const appHtml = ReactDOMServer.renderToString(React.createElement(App));
assert.ok(appHtml.includes('ТезМаркет'), 'App SSR did not render ТезМаркет brand');
assert.ok(!appHtml.includes('Ashna') && !appHtml.includes('Ашна'), 'App SSR leaked stale Ashna brand');

const leakedKeyPattern = /\b(?:app|nav|express|pos|courier|cloud|common|auth|palette|frame)\.[a-z][a-zA-Z0-9_.]+\b/g;

for (const langObj of LANGUAGES) {
  const t = ssrCreateT(langObj.code);
  const baseProps = {
    lang: langObj.code,
    setLang: () => {},
    dir: langObj.dir,
    t,
    palette: 'carbon-coral',
    setPalette: () => {},
    mobileFrame: false,
    setMobileFrame: () => {},
    currentUser: demoUsersData.users[0],
    setCurrentUser: () => {},
    demoUsers: demoUsersData.users,
    activeStoreId: 1,
    setActiveStoreId: () => {},
    stores: bootData.stores,
    onRefreshBootstrap: async () => bootData,
    bootstrapData: bootData,
    onSwitchWorkspace: () => {},
  };

  // ExpressWorkspace (web & phone frame)
  for (const mobileFrame of [false, true]) {
    const html = ReactDOMServer.renderToString(
      React.createElement(ExpressWorkspace, { ...baseProps, mobileFrame })
    );
    assert.ok(html.length > 500, `ExpressWorkspace (${langObj.code}, mobileFrame=${mobileFrame}) rendered empty`);
    const leaks = html.match(leakedKeyPattern) || [];
    assert.equal(leaks.length, 0, `ExpressWorkspace (${langObj.code}) leaked raw keys: ${leaks.join(', ')}`);
  }

  // PosWorkspace
  const posHtml = ReactDOMServer.renderToString(React.createElement(PosWorkspace, baseProps));
  assert.ok(posHtml.length > 500, `PosWorkspace (${langObj.code}) rendered empty`);
  const posLeaks = posHtml.match(leakedKeyPattern) || [];
  assert.equal(posLeaks.length, 0, `PosWorkspace (${langObj.code}) leaked raw keys: ${posLeaks.join(', ')}`);

  // CourierWorkspace
  const courierHtml = ReactDOMServer.renderToString(React.createElement(CourierWorkspace, baseProps));
  assert.ok(courierHtml.length > 200, `CourierWorkspace (${langObj.code}) rendered empty`);
  const courierLeaks = courierHtml.match(leakedKeyPattern) || [];
  assert.equal(courierLeaks.length, 0, `CourierWorkspace (${langObj.code}) leaked raw keys: ${courierLeaks.join(', ')}`);

  // CloudWorkspace
  const cloudHtml = ReactDOMServer.renderToString(React.createElement(CloudWorkspace, baseProps));
  assert.ok(cloudHtml.length > 500, `CloudWorkspace (${langObj.code}) rendered empty`);
  const cloudLeaks = cloudHtml.match(leakedKeyPattern) || [];
  assert.equal(cloudLeaks.length, 0, `CloudWorkspace (${langObj.code}) leaked raw keys: ${cloudLeaks.join(', ')}`);

  // POS Sub-panels
  for (const [subName, el] of [
    ['ExpressPickPanel', React.createElement(ExpressPickPanel, { ...baseProps, activeStoreId: 1 })],
    ['PharmacyAfdaPanel', React.createElement(PharmacyAfdaPanel, { ...baseProps, activeStoreId: 3, products: posProducts.products })],
    ['NasiyaLedgerPanel', React.createElement(NasiyaLedgerPanel, { ...baseProps, activeStoreId: 1, nasiyaCustomers: nasiyaData.customers })],
    ['TransfersPanel', React.createElement(TransfersPanel, { ...baseProps, activeStoreId: 1 })],
  ]) {
    const subHtml = ReactDOMServer.renderToString(el);
    assert.ok(subHtml.length > 50, `${subName} (${langObj.code}) rendered empty`);
    const subLeaks = subHtml.match(leakedKeyPattern) || [];
    assert.equal(subLeaks.length, 0, `${subName} (${langObj.code}) leaked raw keys: ${subLeaks.join(', ')}`);
  }

  // Express Modals/Sheets
  const sampleProd = expressCatalog.products[0];
  const sampleOrd = expressOrders.orders[0];
  const sampleAddr = { nahia: 'Shahr-e-Naw', gps_lat: 34.5338, gps_lng: 69.1726, landmark: 'Gate', leave_at_gate: true, call_on_arrival: true, customer_phone: '+93700112233' };
  for (const [modName, el] of [
    ['ProductSheet', React.createElement(ProductSheet, { open: true, product: sampleProd, cartMap: { [sampleProd.id]: 1 }, lang: langObj.code, dir: langObj.dir, allProducts: expressCatalog.products, onClose: () => {}, onAddToCart: () => {}, onIncCart: () => {}, onDecCart: () => {} })],
    ['KabulAddressModal', React.createElement(KabulAddressModal, { open: true, address: sampleAddr, lang: langObj.code, dir: langObj.dir, onClose: () => {}, onSaveAddress: () => {} })],
    ['CartCheckoutDrawer', React.createElement(CartCheckoutDrawer, { open: true, mode: 'checkout', cartItems: [{ product: sampleProd, qty: 2 }], allProducts: expressCatalog.products, address: sampleAddr, activeStoreId: 1, etaMinutes: 15, freeThreshold: 350, usdRate: 66.2, lang: langObj.code, dir: langObj.dir, onClose: () => {}, onSwitchMode: () => {}, onAddToCart: () => {}, onIncCart: () => {}, onDecCart: () => {}, onClearCart: () => {}, onOpenAddress: () => {}, onOrderPlaced: () => {} })],
    ['OrderTrackerView', React.createElement(OrderTrackerView, { open: true, mode: 'tracker', order: sampleOrd, ordersHistory: expressOrders.orders, liteMode: false, lang: langObj.code, setLang: () => {}, dir: langObj.dir, onClose: () => {}, onOrderUpdated: () => {}, onSelectOrder: () => {}, onOpenAddress: () => {}, onToggleLite: () => {}, onSwitchWorkspace: () => {} })],
    ['UssdModal', React.createElement(UssdModal, { open: true, address: sampleAddr, lang: langObj.code, dir: langObj.dir, onClose: () => {}, onOrderCreated: () => {} })],
  ]) {
    const modHtml = ReactDOMServer.renderToString(el);
    assert.ok(modHtml.length > 50, `${modName} (${langObj.code}) rendered empty`);
    const modLeaks = modHtml.match(leakedKeyPattern) || [];
    assert.equal(modLeaks.length, 0, `${modName} (${langObj.code}) leaked raw keys: ${modLeaks.join(', ')}`);
  }
}
console.log('   OK: React SSR renderToString passed for App + all 4 workspaces + 9 subpanels/modals across ru/fa/ps/en (0 errors, 0 leaked keys)');

// =========================================================================
// 4. Live Process Persistence & Fresh Bundle Check
// =========================================================================
console.log('4. Verifying live server serves the latest dist/index.html bundle...');
const diskHtml = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');
const liveHtmlRes = await fetch(`${BASE_URL}/`);
assert.equal(liveHtmlRes.status, 200);
const liveHtml = await liveHtmlRes.text();
assert.equal(liveHtml, diskHtml, 'Live server HTML does not match latest dist/index.html');
console.log('   OK: Live server on 127.0.0.1:8097 serves exact latest dist/index.html');
console.log('ALL PHASE 2 DEEP UI, SSR & CONTRACT CHECKS PASSED!');
