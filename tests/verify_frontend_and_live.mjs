import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ASHNA_BASE_URL || 'http://127.0.0.1:8097';

console.log('1. Checking npm run build...');
execSync('npm run build', {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
  },
});

const distIndexPath = path.join(ROOT, 'dist', 'index.html');
assert.ok(fs.existsSync(distIndexPath), 'dist/index.html missing after build');
const distAssetsDir = path.join(ROOT, 'dist', 'assets');
assert.ok(fs.existsSync(distAssetsDir), 'dist/assets missing after build');
const assetFiles = fs.readdirSync(distAssetsDir);
assert.ok(assetFiles.some((f) => f.endsWith('.js')), 'No JS bundle in dist/assets');
assert.ok(assetFiles.some((f) => f.endsWith('.css')), 'No CSS bundle in dist/assets');
console.log(`   OK: dist/index.html + ${assetFiles.length} asset file(s)`);

console.log('2. Checking web/i18n.js & web/api.js...');
const i18nMod = await import(pathToFileURL(path.join(ROOT, 'web', 'i18n.js')).href);
const apiMod = await import(pathToFileURL(path.join(ROOT, 'web', 'api.js')).href);

const { LANGUAGES, TRANSLATIONS, createT } = i18nMod;
assert.ok(Array.isArray(LANGUAGES), 'LANGUAGES must be array');
const byCode = Object.fromEntries(LANGUAGES.map((l) => [l.code, l]));
assert.equal(byCode.ru?.dir, 'ltr');
assert.equal(byCode.fa?.dir, 'rtl');
assert.equal(byCode.ps?.dir, 'rtl');
assert.equal(byCode.en?.dir, 'ltr');

for (const code of ['ru', 'fa', 'ps', 'en']) {
  assert.ok(TRANSLATIONS[code], `Missing TRANSLATIONS.${code}`);
  const t = createT(code);
  const label = t('nav.express');
  assert.ok(label && label !== 'nav.express', `Missing nav.express for ${code}`);
}

assert.equal(apiMod.normalizeDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
assert.equal(apiMod.normalizeDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
assert.ok(apiMod.formatAfn(1325, 'fa').includes('؋'));
assert.ok(apiMod.formatDualDate('2026-11-18T12:00:00Z', 'ru').includes('1405'));
console.log('   OK: 4-language RTL/LTR, normalizeDigits, formatAfn, formatDualDate verified');

console.log('3. Checking Carbon & Coral ONLY tokens & RTL logical CSS in web/styles.css...');
const cssText = fs.readFileSync(path.join(ROOT, 'web', 'styles.css'), 'utf8');
for (const hex of ['#F7F8FA', '#18181B', '#FF335F', '#2563EB']) {
  assert.ok(cssText.toUpperCase().includes(hex), `Missing Carbon & Coral Studio token ${hex} in web/styles.css`);
}
for (const retiredHex of ['#153C30', '#1B5C47', '#F4F6F5', '#28654D']) {
  assert.ok(!cssText.toUpperCase().includes(retiredHex), `Retired legacy green hex ${retiredHex} still present in web/styles.css`);
}
for (const retiredPalette of ['[data-palette="cobalt-studio"]', '[data-palette="samokat-coral"]', '[data-palette="ashna-pomegranate"]']) {
  assert.ok(!cssText.includes(retiredPalette), `Retired palette selector ${retiredPalette} still present in web/styles.css`);
}
assert.ok(
  cssText.includes('margin-inline') || cssText.includes('padding-inline') || cssText.includes('inset-inline'),
  'Expected CSS logical properties for RTL support in web/styles.css'
);
console.log('   OK: Carbon & Coral ONLY tokens (#F7F8FA, #18181B, #FF335F, #2563EB), 0 Cobalt/alternate palettes, 0 legacy greens, and logical CSS verified');

console.log('4. Checking 4 workspace exports...');
const expressSrc = fs.readFileSync(path.join(ROOT, 'web', 'views', 'ExpressWorkspace.jsx'), 'utf8');
const posCloudSrc = fs.readFileSync(path.join(ROOT, 'web', 'views', 'PosCloudWorkspace.jsx'), 'utf8');
assert.match(expressSrc, /export\s+function\s+ExpressWorkspace\b/);
assert.match(posCloudSrc, /export\s+function\s+PosWorkspace\b/);
assert.match(posCloudSrc, /export\s+function\s+CourierWorkspace\b/);
assert.match(posCloudSrc, /export\s+function\s+CloudWorkspace\b/);
console.log('   OK: ExpressWorkspace, PosWorkspace, CourierWorkspace, CloudWorkspace exported cleanly');

console.log(`5. Checking live HTTP server at ${BASE_URL}...`);
async function checkEndpoint(url, opts = {}) {
  const res = await fetch(url, opts);
  assert.equal(res.status, 200, `Expected HTTP 200 on ${url}, got ${res.status}`);
  return res;
}

const homeRes = await checkEndpoint(`${BASE_URL}/`);
const homeHtml = await homeRes.text();
assert.ok(homeHtml.includes('<div id="root">'), 'SPA HTML missing #root');

const healthRes = await checkEndpoint(`${BASE_URL}/api/health`);
const healthJson = await healthRes.json();
assert.equal(healthJson.status, 'ok');
assert.equal(healthJson.timezone, 'Asia/Kabul');

const bootRes = await checkEndpoint(`${BASE_URL}/api/bootstrap`);
const bootJson = await bootRes.json();
assert.ok(bootJson.stores?.length >= 4, 'Expected >= 4 stores');
assert.ok(bootJson.nahias?.length >= 8, 'Expected >= 8 nahias');
assert.ok(bootJson.products?.length >= 24, 'Expected >= 24 products');

const liteRes = await checkEndpoint(`${BASE_URL}/api/bootstrap?lite=1`);
const liteBuf = Buffer.from(await liteRes.arrayBuffer());
assert.ok(liteBuf.byteLength < 14336, `2G Lite payload ${liteBuf.byteLength} >= 14336 bytes`);
const liteJson = JSON.parse(liteBuf.toString('utf8'));
assert.equal(liteJson.lite_mode, true);

for (const imgPath of ['/media/naan.jpg', '/media/xb_8505_scanner.jpg']) {
  const imgRes = await checkEndpoint(`${BASE_URL}${imgPath}`);
  const imgBuf = Buffer.from(await imgRes.arrayBuffer());
  assert.ok(imgBuf.byteLength > 1000, `Image ${imgPath} unexpectedly small (${imgBuf.byteLength} bytes)`);
}

const xlsxRes = await checkEndpoint(`${BASE_URL}/api/cloud/tax-report.xlsx?store_id=1&quarter=2026-Q4`);
const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
assert.equal(xlsxBuf.subarray(0, 4).toString('binary'), 'PK\x03\x04', 'XLSX response missing PK zip header');

console.log(`   OK: Live HTTP endpoints passed (2G Lite = ${liteBuf.byteLength} bytes, XLSX = ${xlsxBuf.byteLength} bytes)`);
console.log('ALL FRONTEND & LIVE VERIFICATION GATES PASSED!');
