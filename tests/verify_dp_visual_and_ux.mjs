import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ASHNA_BASE_URL || 'http://127.0.0.1:8097';
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'human_ux_final');

function loadPlaywright() {
  const localReq = createRequire(import.meta.url);
  try {
    return localReq('playwright');
  } catch {
    const dpReq = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
    return dpReq('playwright');
  }
}

const { chromium } = loadPlaywright();

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const entry of fs.readdirSync(ARTIFACTS_DIR)) {
  if (entry.endsWith('.png')) {
    fs.unlinkSync(path.join(ARTIFACTS_DIR, entry));
  }
}

const VIEWPORTS = [
  { name: 'desktop_1440x900', width: 1440, height: 900 },
  { name: 'laptop_1280x800', width: 1280, height: 800 },
  { name: 'tablet_768x1024', width: 768, height: 1024 },
  { name: 'mobile_390x844', width: 390, height: 844 },
];

const LANGS = [
  { code: 'ru', dir: 'ltr', btnLabel: 'Рус', expectedBrand: 'ТезМаркет' },
  { code: 'fa', dir: 'rtl', btnLabel: 'دری', expectedBrand: 'تیزمارکیت' },
];

// Sidebar item order in App.jsx:
// 0: express (Витрина)
// 1: pos:register (Касса)
// 2: pos:express_pick (Сборка заказов)
// 3: pos:pharmacy (Аптека)
// 4: pos:nasiya (Долги (Насия))
// 5: pos:transfers (Склад)
// 6: courier (Курьер)
// 7: cloud (Аналитика)
const SIDEBAR_SECTIONS = [
  { idx: 0, key: 'express' },
  { idx: 1, key: 'pos:register' },
  { idx: 2, key: 'pos:express_pick' },
  { idx: 3, key: 'pos:pharmacy' },
  { idx: 4, key: 'pos:nasiya' },
  { idx: 5, key: 'pos:transfers' },
  { idx: 6, key: 'courier' },
  { idx: 7, key: 'cloud' },
];

const RETIRED_GREEN_HEXES = [
  '#1b5c47',
  '#153c30',
  '#134e35',
  '#21372f',
  '#233730',
  '#4b5c52',
  '#5a6b64',
  '#5f7366',
  '#f4f6f5',
  '#e2e9e5',
  '#eaf5ed',
  '#edf6ef',
  '#28654d',
  '#3d654b',
  '#78ad96',
  '#10261e',
  '#162620',
  '#2d5940',
  '#236348',
  '#347955',
  '#87ab95',
];

const RETIRED_GREEN_RGBS = new Set([
  'rgb(27, 92, 71)',   // #1b5c47
  'rgb(21, 60, 48)',   // #153c30
  'rgb(19, 78, 53)',   // #134e35
  'rgb(33, 55, 47)',   // #21372f
  'rgb(244, 246, 245)', // #f4f6f5
  'rgb(226, 233, 229)', // #e2e9e5
  'rgb(40, 101, 77)',  // #28654d
  'rgb(61, 101, 75)',  // #3d654b
  'rgb(35, 99, 72)',   // #236348
  'rgb(45, 89, 64)',   // #2d5940
]);

function walkSourceFiles(dir, exts = ['.js', '.jsx', '.css', '.svg', '.html']) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function assertStaticZeroGreenPurge() {
  const filesToScan = [
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'public_assets', 'tez-favicon.svg'),
    ...walkSourceFiles(path.join(ROOT, 'web')),
  ];
  const violations = [];
  for (const file of filesToScan) {
    if (!fs.existsSync(file)) continue;
    const lower = fs.readFileSync(file, 'utf8').toLowerCase();
    for (const hex of RETIRED_GREEN_HEXES) {
      if (lower.includes(hex)) {
        violations.push(`${path.relative(ROOT, file)} contains retired green ${hex}`);
      }
    }
    if (lower.includes('rgb(27, 92, 71)') || lower.includes('rgb(21, 60, 48)')) {
      violations.push(`${path.relative(ROOT, file)} contains retired green rgb(...)`);
    }
  }
  const stylesCss = fs.readFileSync(path.join(ROOT, 'web', 'styles.css'), 'utf8');
  for (const retiredPalette of ['[data-palette="cobalt-studio"]', '[data-palette="samokat-coral"]', '[data-palette="ashna-pomegranate"]']) {
    if (stylesCss.includes(retiredPalette)) {
      violations.push(`web/styles.css contains retired palette selector ${retiredPalette}`);
    }
  }
  for (const file of walkSourceFiles(path.join(ROOT, 'web'), ['.js', '.jsx'])) {
    const src = fs.readFileSync(file, 'utf8');
    if (/<bdi>/i.test(src)) {
      violations.push(`${path.relative(ROOT, file)} contains bare <bdi> without explicit dir={...} (causes AFN ؋ BiDi flip in LTR)`);
    }
  }
  assert.equal(
    violations.length,
    0,
    `Found retired pine-green, alternate palette, or bare <bdi> traces in source:\n  - ${violations.join('\n  - ')}`
  );
  return filesToScan.length;
}

async function assertScannerAlignsWithCatalog(page, contextLabel) {
  const geom = await page.evaluate(() => {
    const leftCol = document.querySelector('.pos-layout .pos-left-col');
    const scannerDock = document.querySelector('.pos-layout .pos-left-col .pos-scanner-dock');
    const scannerForm = document.querySelector('.pos-layout .pos-left-col .pos-scanner-form');
    const catalogPanel = document.querySelector('.pos-layout .pos-left-col > section.data-panel');
    const stickyCol = document.querySelector('.pos-layout .pos-sticky-col');
    if (!leftCol || !scannerDock || !scannerForm || !catalogPanel || !stickyCol) {
      return {
        missing: true,
        found: {
          leftCol: Boolean(leftCol),
          scannerDock: Boolean(scannerDock),
          scannerForm: Boolean(scannerForm),
          catalogPanel: Boolean(catalogPanel),
          stickyCol: Boolean(stickyCol),
        },
      };
    }
    const lr = leftCol.getBoundingClientRect();
    const sr = scannerForm.getBoundingClientRect();
    const cr = catalogPanel.getBoundingClientRect();
    const str = stickyCol.getBoundingClientRect();
    return {
      missing: false,
      leftDelta: Math.abs(sr.left - cr.left),
      rightDelta: Math.abs(sr.right - cr.right),
      topFlushDelta: Math.abs(lr.top - str.top),
      scannerRect: { left: sr.left, right: sr.right, width: sr.width },
      catalogRect: { left: cr.left, right: cr.right, width: cr.width },
      leftColTop: lr.top,
      stickyTop: str.top,
    };
  });
  assert.equal(geom.missing, false, `[${contextLabel}] Missing POS layout elements: ${JSON.stringify(geom.found)}`);
  assert.ok(
    geom.leftDelta <= 2,
    `[${contextLabel}] ScannerDock left edge mismatch vs catalog (${geom.leftDelta.toFixed(1)}px > 2px): scanner=${JSON.stringify(geom.scannerRect)} catalog=${JSON.stringify(geom.catalogRect)}`
  );
  assert.ok(
    geom.rightDelta <= 2,
    `[${contextLabel}] ScannerDock right edge mismatch vs catalog (${geom.rightDelta.toFixed(1)}px > 2px): scanner=${JSON.stringify(geom.scannerRect)} catalog=${JSON.stringify(geom.catalogRect)}`
  );
  assert.ok(
    geom.topFlushDelta <= 2,
    `[${contextLabel}] POS Check sticky column top (${geom.stickyTop.toFixed(1)}) not flush with left column top (${geom.leftColTop.toFixed(1)})`
  );
  return geom;
}

async function settle(page, ms = 180) {
  await page.waitForTimeout(ms);
}

async function navigateSection(page, navIdx) {
  const menuBtn = page.locator('.menu-button');
  if (await menuBtn.isVisible()) {
    const isOpen = await page.locator('.sidebar.sidebar-open').isVisible();
    if (!isOpen) {
      await menuBtn.click();
      await page.locator('.sidebar.sidebar-open').waitFor({ state: 'visible', timeout: 5000 });
    }
  }
  const navItems = page.locator('#sidebar-links button.nav-item');
  const count = await navItems.count();
  assert.equal(count, 8, `Expected 8 sidebar .nav-item buttons, found ${count}`);
  await navItems.nth(navIdx).click();
  await settle(page, 220);
}

async function setLanguage(page, langObj) {
  const langBtn = page.locator('.lang-switcher button.lang-btn').filter({ hasText: langObj.btnLabel }).first();
  await langBtn.click();
  await page.waitForFunction(
    ({ code, dir }) =>
      document.documentElement.lang === code && document.documentElement.dir === dir,
    { code: langObj.code, dir: langObj.dir },
    { timeout: 5000 }
  );
  await settle(page, 180);
}

async function selectTopbarStore(page, targetValue) {
  const trigger = page.locator('header.topbar .topbar-store-select .ui-select-trigger');
  await trigger.click();
  await settle(page, 140);
  const menu = page.locator('body > .ui-select-menu, .ui-select-menu').first();
  await menu.waitFor({ state: 'visible', timeout: 5000 });
  const hiddenSelect = page.locator('header.topbar .topbar-store-select select.sr-only');
  const idx = await hiddenSelect.evaluate((sel, val) => {
    return [...sel.options].findIndex((o) => String(o.value) === String(val));
  }, String(targetValue));
  assert.ok(idx >= 0, `Store value ${targetValue} not found in topbar store options`);
  await menu.locator('.ui-select-option').nth(idx).click();
  await settle(page, 300);
}

async function closeAnyModal(page) {
  const modalBackdrop = page.locator('.modal-backdrop');
  if ((await modalBackdrop.count()) > 0 && (await modalBackdrop.first().isVisible())) {
    await page.keyboard.press('Escape');
    await settle(page, 150);
    // Second Escape in case a nested DropdownSelect consumed the first Escape
    if ((await modalBackdrop.count()) > 0 && (await modalBackdrop.first().isVisible())) {
      await page.keyboard.press('Escape');
      await settle(page, 150);
    }
    if ((await modalBackdrop.count()) > 0 && (await modalBackdrop.first().isVisible())) {
      const closeBtn = page.locator('.modal-head button, .modal-header button').last();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
        await settle(page, 150);
      }
    }
  }
}

async function assertZeroAshnaLeak(page, contextLabel) {
  const leakInfo = await page.evaluate(() => {
    const text = document.body.innerText || '';
    const ashnaMatches = text.match(/ashna|ашна|آشنا/gi) || [];
    const oldLogoImgs = [...document.querySelectorAll('img')].filter((img) =>
      String(img.getAttribute('src') || '').includes('ashna-logo')
    ).length;
    const rawEmailInPersona = [...document.querySelectorAll('#topbar-persona-select option, .persona-role-list .ui-select-option')]
      .map((opt) => opt.textContent || '')
      .filter((t) => /@ashna\.af/i.test(t));
    return {
      ashnaMatches,
      oldLogoImgs,
      rawEmailInPersona,
    };
  });
  assert.equal(
    leakInfo.ashnaMatches.length,
    0,
    `[${contextLabel}] Found stale Ashna text leak(s): ${leakInfo.ashnaMatches.slice(0, 5).join(', ')}`
  );
  assert.equal(
    leakInfo.oldLogoImgs,
    0,
    `[${contextLabel}] Found ${leakInfo.oldLogoImgs} ashna-logo image(s)`
  );
  assert.equal(
    leakInfo.rawEmailInPersona.length,
    0,
    `[${contextLabel}] Found raw @ashna.af email in persona switcher: ${leakInfo.rawEmailInPersona.join(', ')}`
  );
}

async function assertZeroVisibleRawSelects(page, contextLabel) {
  const rawSelects = await page.evaluate(() => {
    const bad = [];
    for (const sel of document.querySelectorAll('select')) {
      const st = window.getComputedStyle(sel);
      const r = sel.getBoundingClientRect();
      const isSrOnly =
        sel.classList.contains('sr-only') &&
        r.width <= 2 &&
        r.height <= 2 &&
        (Number(st.opacity) === 0 || st.clip !== 'auto' || st.pointerEvents === 'none');
      const isHidden = st.display === 'none' || st.visibility === 'hidden' || isSrOnly;
      if (!isHidden) {
        bad.push({
          id: sel.id || '',
          cls: [...sel.classList].join('.'),
          aria: sel.getAttribute('aria-label') || '',
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    }
    return bad;
  });
  assert.equal(
    rawSelects.length,
    0,
    `[${contextLabel}] Found visible raw OS <select> element(s): ${JSON.stringify(rawSelects)}`
  );
}

async function assertLiveZeroGreenComputed(page, contextLabel) {
  const retiredList = [...RETIRED_GREEN_RGBS];
  const colorAudit = await page.evaluate((retired) => {
    const retiredSet = new Set(retired);
    const bad = [];
    const checkTargets = [
      ['body', document.body],
      ['.sidebar', document.querySelector('.sidebar')],
      ['.nav-item.selected', document.querySelector('.nav-item.selected')],
      ...([...document.querySelectorAll('.button.primary')].map((el, i) => [`.button.primary[${i}]`, el])),
      ...([...document.querySelectorAll('#workspace-content .ops-plot svg rect, #workspace-content .ops-plot svg path, #workspace-content .ops-plot svg stop')].map((el, i) => [`svg-chart-el[${i}]`, el])),
    ];
    for (const [label, el] of checkTargets) {
      if (!el) continue;
      const st = window.getComputedStyle(el);
      for (const prop of ['backgroundColor', 'color', 'borderTopColor', 'fill', 'stroke', 'stopColor']) {
        const val = String(st[prop] || '').trim().toLowerCase();
        if (retiredSet.has(val)) {
          bad.push(`${label} ${prop}=${val}`);
        }
      }
    }
    return bad;
  }, retiredList);
  assert.equal(
    colorAudit.length,
    0,
    `[${contextLabel}] Computed legacy pine-green style detected: ${colorAudit.join(', ')}`
  );
}

async function assertTopbarControlsAligned(page, contextLabel) {
  const alignInfo = await page.evaluate(() => {
    const storeBtn = document.querySelector('header.topbar .topbar-right .ui-select-trigger');
    const langGroup = document.querySelector('header.topbar .topbar-right .lang-switcher');
    const profileBtn = document.querySelector('header.topbar .topbar-right .profile-button');
    if (!storeBtn || !langGroup || !profileBtn) {
      return { missing: true };
    }
    const controls = [
      { name: 'storeDropdown', r: storeBtn.getBoundingClientRect() },
      { name: 'langSwitcher', r: langGroup.getBoundingClientRect() },
      { name: 'profileButton', r: profileBtn.getBoundingClientRect() },
    ];
    const centers = controls.map((c) => ({
      name: c.name,
      centerY: c.r.top + c.r.height / 2,
      top: c.r.top,
      height: c.r.height,
    }));
    // Check if controls are on the same horizontal row (tops within 18px)
    const tops = centers.map((c) => c.top);
    const sameRow = Math.max(...tops) - Math.min(...tops) < 18;
    const ys = centers.map((c) => c.centerY);
    const maxDeltaY = Math.max(...ys) - Math.min(...ys);
    return { missing: false, sameRow, maxDeltaY, centers };
  });

  assert.equal(alignInfo.missing, false, `[${contextLabel}] Missing .topbar-right control(s)`);
  assert.equal(
    alignInfo.sameRow,
    true,
    `[${contextLabel}] .topbar-right controls wrapped unexpectedly onto multiple rows: ${JSON.stringify(alignInfo.centers)}`
  );
  assert.ok(
    alignInfo.maxDeltaY <= 2,
    `[${contextLabel}] .topbar-right vertical center maxDeltaY=${alignInfo.maxDeltaY.toFixed(2)}px > 2px (${JSON.stringify(alignInfo.centers)})`
  );
  return alignInfo;
}

async function assertProductGridRowBaselines(page, contextLabel) {
  const rowAudit = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ax-prod-card')].filter((el) => {
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });
    const rows = [];
    for (const card of cards) {
      const r = card.getBoundingClientRect();
      const cta = card.querySelector('.stepper-pill, button');
      const ctaRect = cta ? cta.getBoundingClientRect() : r;
      let row = rows.find((existing) => Math.abs(existing.refTop - r.top) <= 14);
      if (!row) {
        row = { refTop: r.top, items: [] };
        rows.push(row);
      }
      row.items.push({
        cardTop: r.top,
        cardBottom: r.bottom,
        ctaBottom: ctaRect.bottom,
      });
    }
    const multiCardRows = rows.filter((r) => r.items.length >= 2);
    let worstCtaDelta = 0;
    let worstCardDelta = 0;
    for (const row of multiCardRows) {
      const ctaBottoms = row.items.map((i) => i.ctaBottom);
      const cardBottoms = row.items.map((i) => i.cardBottom);
      const ctaDelta = Math.max(...ctaBottoms) - Math.min(...ctaBottoms);
      const cardDelta = Math.max(...cardBottoms) - Math.min(...cardBottoms);
      if (ctaDelta > worstCtaDelta) worstCtaDelta = ctaDelta;
      if (cardDelta > worstCardDelta) worstCardDelta = cardDelta;
    }
    return {
      cardCount: cards.length,
      rowCount: multiCardRows.length,
      worstCtaDelta,
      worstCardDelta,
    };
  });

  assert.ok(rowAudit.cardCount >= 4, `[${contextLabel}] Expected >= 4 visible product cards, got ${rowAudit.cardCount}`);
  if (rowAudit.rowCount > 0) {
    assert.ok(
      rowAudit.worstCtaDelta <= 2,
      `[${contextLabel}] Product card CTA bottom maxDeltaY=${rowAudit.worstCtaDelta.toFixed(2)}px > 2px`
    );
    assert.ok(
      rowAudit.worstCardDelta <= 2,
      `[${contextLabel}] Product card bottom maxDeltaY=${rowAudit.worstCardDelta.toFixed(2)}px > 2px`
    );
  }
  return rowAudit;
}

async function assertFloatingPanelOnTop(page, panelSelector, contextLabel) {
  const hitProof = await page.evaluate((sel) => {
    const panel = document.querySelector(sel);
    if (!panel) return { error: `Missing ${sel}` };
    const r = panel.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return { error: `Zero-size ${sel}` };

    const samplePoints = [
      { label: 'top-center', x: r.left + r.width * 0.5, y: r.top + Math.min(16, r.height * 0.25) },
      { label: 'mid-center', x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 },
      { label: 'lower-left', x: r.left + Math.min(24, r.width * 0.25), y: r.top + r.height * 0.78 },
      { label: 'bottom-edge', x: r.left + r.width * 0.5, y: r.bottom - Math.min(12, r.height * 0.2) },
    ];

    const hits = samplePoints.map((pt) => {
      const clampedX = Math.max(2, Math.min(window.innerWidth - 2, pt.x));
      const clampedY = Math.max(2, Math.min(window.innerHeight - 2, pt.y));
      const el = document.elementFromPoint(clampedX, clampedY);
      const inside = Boolean(el && panel.contains(el));
      const hitDesc = el ? `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}` : 'null';
      return { ...pt, clampedX, clampedY, inside, hitDesc };
    });

    const axHeader = document.querySelector('.ax-header');
    const axRect = axHeader ? axHeader.getBoundingClientRect() : null;
    let overlapHit = null;
    if (axRect && r.bottom > axRect.top && r.left < axRect.right && r.right > axRect.left) {
      const ox = Math.max(r.left + 10, Math.min(r.right - 10, (Math.max(r.left, axRect.left) + Math.min(r.right, axRect.right)) / 2));
      const oy = Math.max(r.top + 10, Math.min(r.bottom - 10, (Math.max(r.top, axRect.top) + Math.min(r.bottom, axRect.bottom)) / 2));
      const el = document.elementFromPoint(ox, oy);
      overlapHit = {
        ox,
        oy,
        inside: Boolean(el && panel.contains(el)),
        hitDesc: el ? `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}` : 'null',
      };
    }

    return {
      panelRect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
      hits,
      overlapHit,
    };
  }, panelSelector);

  assert.equal(hitProof.error, undefined, `[${contextLabel}] ${hitProof.error}`);
  for (const h of hitProof.hits) {
    assert.equal(
      h.inside,
      true,
      `[${contextLabel}] elementFromPoint(${h.clampedX.toFixed(0)}, ${h.clampedY.toFixed(0)}) at ${h.label} hit "${h.hitDesc}" outside ${panelSelector}!`
    );
  }
  if (hitProof.overlapHit) {
    assert.equal(
      hitProof.overlapHit.inside,
      true,
      `[${contextLabel}] Overlap point (${hitProof.overlapHit.ox.toFixed(0)}, ${hitProof.overlapHit.oy.toFixed(0)}) over .ax-header hit "${hitProof.overlapHit.hitDesc}" instead of ${panelSelector}!`
    );
  }
  return hitProof;
}

async function assertBreadcrumbsClean(page, contextLabel) {
  const crumbInfo = await page.evaluate(() => {
    const nav = document.querySelector('.breadcrumbs');
    const rawText = (nav?.innerText || '').trim();
    const parts = rawText
      .split('/')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const storeSelect = document.querySelector('header.topbar .topbar-store-select select.sr-only');
    const activeStoreName = storeSelect?.selectedOptions?.[0]?.textContent?.trim() || '';
    const brandText = document.querySelector('.sidebar .brand-copy strong')?.textContent?.trim() || '';
    return { rawText, parts, activeStoreName, brandText };
  });

  assert.ok(crumbInfo.parts.length >= 1, `[${contextLabel}] Breadcrumbs empty`);
  const unique = new Set(crumbInfo.parts.map((p) => p.toLowerCase()));
  assert.equal(
    unique.size,
    crumbInfo.parts.length,
    `[${contextLabel}] Breadcrumbs repeat segment(s): "${crumbInfo.rawText}"`
  );
  if (crumbInfo.activeStoreName) {
    assert.equal(
      crumbInfo.rawText.includes(crumbInfo.activeStoreName),
      false,
      `[${contextLabel}] Breadcrumbs must NOT contain store name "${crumbInfo.activeStoreName}": "${crumbInfo.rawText}"`
    );
  }
  return crumbInfo;
}

async function main() {
  console.log('0. Scanning web/**, index.html & tez-favicon.svg for 100% legacy pine-green purge...');
  const scannedCount = assertStaticZeroGreenPurge();
  console.log(`   OK: Scanned ${scannedCount} source files — 0 retired pine-green hexes or rgb() values!`);

  console.log(`Launching headless Chromium against ${BASE_URL}...`);
  const chromeExecutable =
    process.env.CHROME_PATH ||
    (['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(
      (p) => fs.existsSync(p)
    ) ??
      undefined);
  const browser = await chromium.launch({
    headless: true,
    ...(chromeExecutable ? { executablePath: chromeExecutable } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  let allowExpected409 = false;
  const savedScreenshots = [];

  async function saveShot(page, filename, fullPage = false) {
    const outPath = path.join(ARTIFACTS_DIR, filename);
    await page.screenshot({ path: outPath, fullPage });
    savedScreenshots.push(outPath);
    return outPath;
  }

  async function assertCleanAndNoOverflow(page, contextLabel) {
    assert.equal(
      pageErrors.length,
      0,
      `[${contextLabel}] Uncaught pageerror(s): ${pageErrors.join(' | ')}`
    );
    assert.equal(
      consoleErrors.length,
      0,
      `[${contextLabel}] Console error(s): ${consoleErrors.join(' | ')}`
    );

    await assertZeroAshnaLeak(page, contextLabel);
    await assertZeroVisibleRawSelects(page, contextLabel);
    await assertLiveZeroGreenComputed(page, contextLabel);
    await assertBreadcrumbsClean(page, contextLabel);
    await assertTopbarControlsAligned(page, contextLabel);

    const metrics = await page.evaluate(() => {
      const docEl = document.documentElement;
      const bodyStyle = window.getComputedStyle(document.body);
      let worstRight = 0;
      let worstLeft = 0;
      let worstSelector = '';
      for (const el of document.querySelectorAll('body *')) {
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
        if (el.classList.contains('sr-only') || el.classList.contains('skip-link') || el.classList.contains('nav-text')) continue;
        if (el.closest('.sidebar:not(.sidebar-open)') && window.innerWidth <= 960) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > worstRight) {
          worstRight = r.right;
          worstSelector = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
        }
        if (r.left < worstLeft) {
          worstLeft = r.left;
        }
      }
      return {
        scrollWidth: docEl.scrollWidth,
        innerWidth: window.innerWidth,
        dir: docEl.dir,
        lang: docEl.lang,
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
        worstRight,
        worstLeft,
        worstSelector,
      };
    });

    assert.ok(
      metrics.scrollWidth <= metrics.innerWidth + 1,
      `[${contextLabel}] Horizontal overflow! scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth} + 1 (worst=${metrics.worstSelector} right=${metrics.worstRight.toFixed(1)} left=${metrics.worstLeft.toFixed(1)})`
    );
    return metrics;
  }

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (allowExpected409 && (txt.includes('409') || txt.includes('400'))) {
          return;
        }
        consoleErrors.push(txt);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err?.stack || err?.message || String(err));
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.locator('[data-testid="express-search-input"]').waitFor({ state: 'visible', timeout: 10000 });
    await settle(page, 300);

    // =========================================================================
    // PART 1: 2026 Studio Tokens, Sidebar 244<->72, Custom Store Dropdown & Profile/Themes
    // =========================================================================
    console.log('1. Verifying 2026 Studio tokens, 244px <-> 72px sidebar, custom Store DropdownSelect & Profile/Theme switcher...');
    const brandCheck = await page.evaluate(() => {
      const body = window.getComputedStyle(document.body);
      const sidebar = document.querySelector('.sidebar');
      const sidebarSt = window.getComputedStyle(sidebar);
      const selectedNav = document.querySelector('.nav-item.selected');
      const selectedSt = window.getComputedStyle(selectedNav);
      const mainAreaSt = window.getComputedStyle(document.querySelector('.main-area'));
      const brandTitle = document.querySelector('.sidebar .brand-copy strong')?.textContent?.trim() || '';
      const brandSvg = document.querySelector('.sidebar .brand-mark svg');
      const faviconHref = document.querySelector('link[rel*="icon"]')?.getAttribute('href') || '';
      const guestBtnText = document.querySelector('.topbar .profile-button .profile-copy')?.innerText?.trim() || '';
      const paletteAttr = document.querySelector('.app-shell')?.getAttribute('data-palette') || '';
      return {
        bodyBg: body.backgroundColor,
        bodyColor: body.color,
        sidebarBg: sidebarSt.backgroundColor,
        sidebarWidth: sidebar.getBoundingClientRect().width,
        selectedBg: selectedSt.backgroundColor,
        selectedColor: selectedSt.color,
        mainMarginStart: mainAreaSt.marginInlineStart,
        brandTitle,
        hasBrandSvg: Boolean(brandSvg),
        faviconHref,
        guestBtnText,
        paletteAttr,
      };
    });

    assert.equal(brandCheck.bodyBg, 'rgb(247, 248, 250)', `Expected #F7F8FA studio canvas, got ${brandCheck.bodyBg}`);
    assert.equal(brandCheck.bodyColor, 'rgb(17, 19, 24)', `Expected #111318 carbon ink, got ${brandCheck.bodyColor}`);
    assert.equal(brandCheck.sidebarBg, 'rgb(241, 243, 247)', `Expected #F1F3F7 architectural stone sidebar, got ${brandCheck.sidebarBg}`);
    assert.equal(brandCheck.selectedBg, 'rgb(255, 255, 255)', `Expected elevated #FFFFFF pill on .nav-item.selected, got ${brandCheck.selectedBg}`);
    assert.equal(brandCheck.selectedColor, 'rgb(17, 19, 24)', `Expected #111318 ink on .nav-item.selected, got ${brandCheck.selectedColor}`);
    assert.ok(Math.abs(brandCheck.sidebarWidth - 244) <= 1, `Expected expanded sidebar 244px, got ${brandCheck.sidebarWidth}`);
    assert.equal(brandCheck.mainMarginStart, '244px');
    assert.equal(brandCheck.brandTitle, 'ТезМаркет', `Expected ТезМаркет brand, got ${brandCheck.brandTitle}`);
    assert.equal(brandCheck.hasBrandSvg, true, 'Expected inline geometric SVG in .brand-mark');
    assert.ok(brandCheck.faviconHref.includes('tez-favicon.svg'), `Expected tez-favicon.svg link, got ${brandCheck.faviconHref}`);
    assert.equal(brandCheck.guestBtnText, 'Гость', `Expected clean 1-line "Гость" button, got "${brandCheck.guestBtnText}"`);
    assert.equal(brandCheck.paletteAttr, 'carbon-coral', `Expected default carbon-coral palette, got "${brandCheck.paletteAttr}"`);
    assert.equal(await page.locator('.menu-button').isVisible(), false, '.menu-button must be hidden on >960px desktop');
    assert.equal(await page.locator('.mobile-close').isVisible(), false, '.mobile-close must be hidden on >960px desktop');

    // Click TezMarket brand logo to collapse -> 72px & back -> 244px
    await page.locator('.brand-toggle').click();
    await settle(page, 180);
    const collapsedBox = await page.locator('.sidebar').boundingBox();
    assert.ok(Math.abs(collapsedBox.width - 72) <= 1, `Expected collapsed sidebar 72px, got ${collapsedBox.width}`);
    assert.equal(
      await page.evaluate(() => window.getComputedStyle(document.querySelector('.main-area')).marginInlineStart),
      '72px'
    );
    await assertCleanAndNoOverflow(page, '1440x900 sidebar collapsed');

    await page.locator('.brand-toggle').click();
    await settle(page, 180);
    const expandedBox = await page.locator('.sidebar').boundingBox();
    assert.ok(Math.abs(expandedBox.width - 244) <= 1, `Expected re-expanded sidebar 244px, got ${expandedBox.width}`);
    await assertCleanAndNoOverflow(page, '1440x900 sidebar re-expanded');

    // Custom Store DropdownSelect in .topbar: open, elementFromPoint z-index check, checkmark SVG, switch store, close!
    const storeTrigger = page.locator('header.topbar .topbar-store-select .ui-select-trigger');
    const initialStoreText = (await storeTrigger.innerText()).trim();
    await storeTrigger.click();
    await settle(page, 160);
    assert.equal(await storeTrigger.getAttribute('aria-expanded'), 'true', 'Topbar Store DropdownSelect did not expand');
    await assertFloatingPanelOnTop(page, '.ui-select-menu', 'Topbar Store DropdownSelect Menu');
    const hasSelectedCheckSvg = await page.evaluate(() => {
      const selOpt = document.querySelector('.ui-select-menu .ui-select-option.is-selected');
      return Boolean(selOpt && selOpt.querySelector('svg'));
    });
    assert.equal(hasSelectedCheckSvg, true, 'Selected .ui-select-option must render checkmark SVG');
    await saveShot(page, '01b_topbar_store_dropdown_open.png');

    // Click second option to switch store -> menu closes & label updates -> switch back to store #1
    await page.locator('.ui-select-menu .ui-select-option').nth(1).click();
    await settle(page, 250);
    assert.equal(await storeTrigger.getAttribute('aria-expanded'), 'false', 'Store DropdownSelect must close after clicking option');
    const secondStoreText = (await storeTrigger.innerText()).trim();
    assert.notEqual(secondStoreText, initialStoreText, 'Clicking 2nd store option did not change selected store');
    await selectTopbarStore(page, 1);
    assert.equal((await storeTrigger.innerText()).trim(), initialStoreText, 'Restoring store #1 via DropdownSelect failed');

    // Profile popover Z-Index proof, Carbon & Coral ONLY lock, 0 truncated role names & role switching!
    const profilePopover = page.locator('details.topbar-popover');
    const profileSummary = profilePopover.locator('> summary.profile-button');
    await profileSummary.click();
    await settle(page, 180);
    assert.equal(await profilePopover.evaluate((el) => el.open), true, 'Profile popover did not open');
    await assertFloatingPanelOnTop(page, '.topbar-popover-panel', 'Express 1440x900 Profile Popover');

    // Carbon & Coral ONLY + 0 truncated persona names + 0 duplicate Orders button in Profile popover
    const profileAudit = await page.evaluate(() => {
      const panel = document.querySelector('.topbar-popover-panel');
      const panelText = panel?.innerText || '';
      const hasThemeButtons = Boolean(
        document.querySelector('[data-testid="palette-cobalt-studio"], [data-testid="palette-carbon-coral"]')
      );
      const hasThemeCopy = /cobalt studio|тема оформления/i.test(panelText);
      const hasDupOrdersBtn = Boolean(document.querySelector('[data-testid="topbar-express-profile-btn"]'));
      const truncatedRoles = [];
      for (const opt of document.querySelectorAll('.persona-role-list .ui-select-option')) {
        for (const el of opt.querySelectorAll('span, strong')) {
          const st = window.getComputedStyle(el);
          if (st.display === 'none' || el.clientWidth === 0) continue;
          if (el.scrollWidth > el.clientWidth + 1) {
            truncatedRoles.push({ text: el.textContent?.trim(), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
          }
        }
      }
      const docPalette = document.documentElement.dataset.palette || '';
      const shellPalette = document.querySelector('.app-shell')?.getAttribute('data-palette') || '';
      return { hasThemeButtons, hasThemeCopy, hasDupOrdersBtn, truncatedRoles, docPalette, shellPalette };
    });
    assert.equal(profileAudit.docPalette, 'carbon-coral', `Expected html[data-palette="carbon-coral"], got "${profileAudit.docPalette}"`);
    assert.equal(profileAudit.shellPalette, 'carbon-coral', `Expected .app-shell[data-palette="carbon-coral"], got "${profileAudit.shellPalette}"`);
    assert.equal(profileAudit.hasThemeButtons, false, 'Theme/palette toggle buttons must be REMOVED from Profile menu');
    assert.equal(profileAudit.hasThemeCopy, false, 'Theme/palette copy ("Cobalt Studio" / "Тема оформления") must be REMOVED from Profile menu');
    assert.equal(profileAudit.hasDupOrdersBtn, false, 'Duplicate Orders/Profile button must be REMOVED from Profile popover');
    assert.equal(
      profileAudit.truncatedRoles.length,
      0,
      `Profile Role list has truncated name(s): ${JSON.stringify(profileAudit.truncatedRoles)}`
    );
    await saveShot(page, '02_express_profile_popover_open.png');

    // Verify Express 'Дополнительно' disclosure has no theme switcher
    const advDetails = profilePopover.locator('details.topbar-advanced');
    if ((await advDetails.count()) > 0) {
      await advDetails.locator('summary').click();
      await settle(page, 140);
      const advHasPalette = await page.evaluate(() =>
        Boolean(document.querySelector('[data-testid="palette-cobalt-studio"], [data-testid="palette-carbon-coral"]'))
      );
      assert.equal(advHasPalette, false, 'Expanded Дополнительно must NOT contain any theme/palette switcher');
    }

    // Switch role via custom clickable role list -> closes popover & updates persona -> switch back to Guest
    await page.locator('[data-testid="persona-option-cashier"]').click();
    await settle(page, 300);
    assert.equal(await profilePopover.evaluate((el) => el.open), false, 'Profile popover must auto-close after role selection');
    const cashierProfileText = (await profileSummary.innerText()).trim();
    assert.ok(cashierProfileText.includes('Ахмад Карими'), `Expected localized cashier persona name, got "${cashierProfileText}"`);

    await profileSummary.click();
    await settle(page, 160);
    const cashierSelectedCheck = await page.evaluate(() => {
      const opt = document.querySelector('[data-testid="persona-option-cashier"]');
      const hasAdvOnPos = Boolean(document.querySelector('details.topbar-advanced'));
      return {
        selected: Boolean(opt && opt.classList.contains('is-selected') && opt.querySelector('svg')),
        hasAdvOnPos,
      };
    });
    assert.equal(cashierSelectedCheck.selected, true, 'Active persona option must show .is-selected + checkmark SVG');
    assert.equal(cashierSelectedCheck.hasAdvOnPos, false, 'POS workspace must NOT render empty Дополнительно disclosure in Profile menu');
    await page.locator('[data-testid="persona-option-guest"]').click();
    await settle(page, 250);
    assert.equal(await profilePopover.evaluate((el) => el.open), false, 'Profile popover must close on Guest selection');
    await navigateSection(page, 0); // back to Express
    await selectTopbarStore(page, 1); // restore Store #1 (Shahr-e-Naw Dark Store)

    // Verify Escape closes Profile popover
    await profileSummary.click();
    await settle(page, 150);
    await page.keyboard.press('Escape');
    await settle(page, 150);
    assert.equal(await profilePopover.evaluate((el) => el.open), false, 'Profile popover should close on Escape');
    console.log('   OK: Carbon & Coral ONLY lock, 244<->72 sidebar, custom Store DropdownSelect & unclipped Profile role list verified');

    // =========================================================================
    // PART 2: 2026 Express Storefront, Card CTA Baselines, Filters & Modals
    // =========================================================================
    console.log('2. Verifying 2026 Express storefront, empty favorites, cohesive toolbar, CTA baselines, filters & modals...');
    await assertCleanAndNoOverflow(page, 'Express Desktop Initial');
    await assertProductGridRowBaselines(page, 'Express Desktop 1440x900 LTR');
    await saveShot(page, '01_express_desktop_1440x900_ltr.png');

    const expressDeclutter = await page.evaluate(() => {
      const midFreeBars = document.querySelectorAll('.ax-scroll-content .ax-free-bar');
      const storyBanners = document.querySelectorAll('.ax-stories-row');
      const bentoBoxes = document.querySelectorAll('.ax-bento-grid');
      const emptyCartBars = document.querySelectorAll('.ax-cart-rail .ax-free-bar');
      const cards = [...document.querySelectorAll('.ax-prod-card')];
      const maxBadgesOnCard = Math.max(0, ...cards.map((c) => c.querySelectorAll('.ax-prod-badge, .status-badge').length));
      const activeFavs = [...document.querySelectorAll('.ax-fav-btn')].filter(
        (btn) => btn.classList.contains('active') || btn.getAttribute('aria-pressed') === 'true'
      ).length;
      const searchBoxRect = document.querySelector('.ax-search-box')?.getBoundingClientRect();
      const addrText = document.querySelector('[data-testid="express-address-trigger"]')?.innerText?.trim() || '';
      const ordersBtnText = document.querySelector('[data-testid="express-profile-btn"]')?.innerText?.trim() || '';
      return {
        midFreeBarCount: midFreeBars.length,
        storyBannerCount: storyBanners.length,
        bentoBoxCount: bentoBoxes.length,
        emptyCartBarCount: emptyCartBars.length,
        cardCount: cards.length,
        maxBadgesOnCard,
        activeFavs,
        searchBoxWidth: searchBoxRect ? Math.round(searchBoxRect.width) : 0,
        addrText,
        ordersBtnText,
      };
    });
    assert.equal(expressDeclutter.midFreeBarCount, 0, 'Mid-feed .ax-free-bar must be removed');
    assert.equal(expressDeclutter.storyBannerCount, 0, 'Story photo banners must be removed');
    assert.equal(expressDeclutter.bentoBoxCount, 0, 'Category photo boxes must be removed');
    assert.equal(expressDeclutter.emptyCartBarCount, 0, 'Empty cart rail must hide 0% delivery progress bar');
    assert.equal(expressDeclutter.activeFavs, 0, `Express favorites must start empty (0 pre-filled red hearts), got ${expressDeclutter.activeFavs}`);
    assert.ok(expressDeclutter.searchBoxWidth > 380, `Express search box should span toolbar cleanly (>380px on 1440px desktop), got ${expressDeclutter.searchBoxWidth}px`);
    assert.ok(expressDeclutter.addrText.includes('Доставка'), `Express address trigger must disambiguate delivery destination ("Доставка:"), got "${expressDeclutter.addrText}"`);
    assert.ok(expressDeclutter.ordersBtnText.length > 0, 'Express Orders button must have visible label');
    assert.ok(expressDeclutter.cardCount >= 20, `Expected >=20 product cards, got ${expressDeclutter.cardCount}`);
    assert.ok(expressDeclutter.maxBadgesOnCard <= 1, `Expected <=1 badge per card, got ${expressDeclutter.maxBadgesOnCard}`);

    // Express Breadcrumb sync & click reset (Витрина / Выпечка -> click Витрина -> Все)
    const rootCrumb = await assertBreadcrumbsClean(page, 'Express Root Breadcrumb');
    assert.deepEqual(rootCrumb.parts, ['Витрина']);

    const bakeryTile = page.locator('[data-testid="express-cat-bakery"]');
    await bakeryTile.click();
    await settle(page, 200);
    assert.equal(await bakeryTile.getAttribute('aria-pressed'), 'true');
    const bakeryCount = await page.locator('.ax-prod-card').count();
    assert.ok(bakeryCount > 0 && bakeryCount < expressDeclutter.cardCount, `Category filter did not narrow cards (${bakeryCount})`);
    const catCrumb = await assertBreadcrumbsClean(page, 'Express Bakery Breadcrumb');
    assert.deepEqual(catCrumb.parts, ['Витрина', 'Выпечка'], `Expected Витрина / Выпечка, got ${catCrumb.rawText}`);

    await page.locator('.breadcrumbs button.workspace-crumb').click();
    await settle(page, 180);
    assert.equal(await page.locator('[data-testid="express-cat-all"]').getAttribute('aria-pressed'), 'true');
    const resetCrumb = await assertBreadcrumbsClean(page, 'Express Reset Breadcrumb');
    assert.deepEqual(resetCrumb.parts, ['Витрина']);

    // Collapsible Filters popover (open -> z-index check -> screenshot -> filter -> auto-close -> clear pill -> Escape)
    const filterDetails = page.locator('details.ax-quick-filter-menu');
    await filterDetails.locator('summary').click();
    await settle(page, 160);
    assert.equal(await filterDetails.evaluate((el) => el.open), true, 'Filters popover did not open');
    await assertFloatingPanelOnTop(page, 'details.ax-quick-filter-menu .ax-quick-filter-panel', 'Express Filters Popover');
    await assertCleanAndNoOverflow(page, 'Express Filters Popover Open');
    await saveShot(page, '02c_express_filters_popover_open.png');
    await page.locator('[data-testid="express-filter-hot"]').click();
    await settle(page, 180);
    assert.equal(await filterDetails.evaluate((el) => el.open), false, 'Filters popover should auto-close after chip click');
    await page.locator('.ax-active-filter-pill').click();
    await settle(page, 150);
    await filterDetails.locator('summary').click();
    await settle(page, 120);
    await page.keyboard.press('Escape');
    await settle(page, 120);
    assert.equal(await filterDetails.evaluate((el) => el.open), false, 'Filters popover did not close on Escape');

    // Search input
    const searchInput = page.locator('[data-testid="express-search-input"]');
    await searchInput.fill('Наан');
    await settle(page, 200);
    const searchCardCount = await page.locator('.ax-prod-card').count();
    assert.ok(searchCardCount >= 1 && searchCardCount < expressDeclutter.cardCount, `Search 'Наан' returned ${searchCardCount} cards`);
    await searchInput.fill('');
    await settle(page, 180);

    // Product modal (ProductSheet)
    await page.locator('.ax-prod-card .ax-prod-well').first().click();
    await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 200);
    await assertCleanAndNoOverflow(page, 'Express ProductSheet Modal');
    await closeAnyModal(page);

    // Add to cart -> Cart & Checkout modal (Coral CTA, explicit delivery math, clean qty stepper, 3 payment tabs)
    await page.locator('.ax-prod-card .stepper-pill').first().click();
    await settle(page, 200);
    const checkoutTrigger = page.locator('[data-testid="express-floating-cart-pill"]');
    await checkoutTrigger.waitFor({ state: 'visible', timeout: 5000 });
    await checkoutTrigger.click();
    await page.locator('[data-testid="express-to-checkout-btn"]').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'Express Cart Modal');
    await page.locator('[data-testid="express-to-checkout-btn"]').click();
    await settle(page, 200);

    const checkoutAudit = await page.evaluate(() => {
      const modal = document.querySelector('.modal-backdrop .modal');
      const txt = modal?.innerText || '';
      const steppers = [...(modal?.querySelectorAll('.stepper-pill') || [])].map((s) => s.innerText.replace(/\s+/g, ' ').trim());
      return {
        hasItemsRow: /товары/i.test(txt),
        hasDeliveryRow: /доставка/i.test(txt),
        hasBackBtn: Boolean(modal?.querySelector('[data-testid="express-checkout-back-btn"]')),
        hasBidiScramble: steppers.some((s) => /؋/.test(s) && /\(\d+\)/.test(s)),
        steppers,
      };
    });
    assert.equal(checkoutAudit.hasItemsRow, true, 'Checkout modal must show explicit Товары row');
    assert.equal(checkoutAudit.hasDeliveryRow, true, 'Checkout modal must show explicit Доставка row');
    assert.equal(checkoutAudit.hasBackBtn, true, 'Checkout modal must provide Back to Cart button');
    assert.equal(checkoutAudit.hasBidiScramble, false, `Checkout stepper must be qty-only without BiDi currency scramble: ${JSON.stringify(checkoutAudit.steppers)}`);

    for (const payTestId of ['express-pay-cash-afn', 'express-pay-hesabpay', 'express-pay-cash-usd']) {
      await page.locator(`[data-testid="${payTestId}"]`).click();
      await settle(page, 150);
      await assertCleanAndNoOverflow(page, `Express Checkout Payment Tab ${payTestId}`);
    }
    await page.locator('[data-testid="express-pay-hesabpay"]').click();
    await settle(page, 150);
    await saveShot(page, '03_express_checkout_modal.png');
    await closeAnyModal(page);

    // Kabul Address Map modal (2026 Apple/Uber cartography)
    await page.locator('[data-testid="express-address-trigger"]').click();
    await page.locator('.modal-backdrop .modal svg').first().waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 200);
    await assertCleanAndNoOverflow(page, 'Express Kabul Address Map Modal');
    await saveShot(page, '04_express_kabul_address_modal.png');
    await closeAnyModal(page);

    // Orders & Tracker modal (zero duplicate 2G Lite/lang controls, no staff cross-jumps for Guest)
    await page.locator('[data-testid="express-profile-btn"]').click();
    await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 220);
    const ordersModalAudit = await page.evaluate(() => {
      const modal = document.querySelector('.modal-backdrop .modal');
      return {
        hasStaffPosBtn: Boolean(modal?.querySelector('[data-testid="express-open-in-pos-btn"]')),
        hasStaffCourierBtn: Boolean(modal?.querySelector('[data-testid="express-open-in-courier-btn"]')),
      };
    });
    assert.equal(ordersModalAudit.hasStaffPosBtn, false, 'Guest Orders modal must hide internal POS staff button');
    assert.equal(ordersModalAudit.hasStaffCourierBtn, false, 'Guest Orders modal must hide internal Courier staff button');
    await assertCleanAndNoOverflow(page, 'Express Orders & Tracker Modal');
    await saveShot(page, '04c_express_orders_modal.png');
    await closeAnyModal(page);

    // *580# USSD modal (Carbon Obsidian terminal, localized default screen)
    await filterDetails.locator('summary').click();
    await settle(page, 120);
    await page.locator('[data-testid="express-ussd-btn"]').click();
    await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'Express *580# USSD Modal');
    await saveShot(page, '04b_express_ussd_modal.png');
    const ussdKey1 = page.locator('.modal button').filter({ hasText: /^1$/ }).first();
    if (await ussdKey1.isVisible()) {
      await ussdKey1.click();
      await settle(page, 250);
      await assertCleanAndNoOverflow(page, 'Express *580# USSD Step 1');
    }
    await closeAnyModal(page);
    console.log('   OK: 2026 Express storefront, empty favorites, CTA row baselines, filters & modals verified');

    // =========================================================================
    // PART 3: 2026 POS (All 5 Sections, Online Pill, Aligned ScannerDock, Clean Pharmacy)
    // =========================================================================
    console.log('3. Verifying 2026 POS (Register, Online/Offline Pill, Aligned ScannerDock, Pick, Pharmacy AFDA, Nasiya, Transfers)...');

    // 3.1 POS Register
    await navigateSection(page, 1); // pos:register
    await page.locator('.pos-catalog-tile').first().waitFor({ state: 'visible', timeout: 8000 });
    await settle(page, 250);
    assert.equal(
      await page.locator('.pos-mobile-subtabs').isVisible(),
      false,
      'Duplicate POS top tab strip (.pos-mobile-subtabs) must be hidden on >960px desktop'
    );

    // Verify POS default status pill displays "Онлайн" (NOT "Офлайн") & toggles cleanly
    const offlinePill = page.locator('.pos-offline-pill');
    const defaultPillText = (await offlinePill.innerText()).trim();
    assert.ok(defaultPillText.includes('Онлайн'), `Expected POS default status pill "Онлайн", got "${defaultPillText}"`);
    assert.equal(defaultPillText.includes('Офлайн'), false, `POS default status pill must NOT say "Офлайн", got "${defaultPillText}"`);
    assert.equal(await offlinePill.getAttribute('aria-pressed'), 'false');
    await offlinePill.click();
    await settle(page, 140);
    const toggledPillText = (await offlinePill.innerText()).trim();
    assert.ok(toggledPillText.includes('Офлайн'), `Expected toggled offline status pill "Офлайн", got "${toggledPillText}"`);
    assert.equal(await offlinePill.getAttribute('aria-pressed'), 'true');
    await offlinePill.click();
    await settle(page, 140);
    assert.ok((await offlinePill.innerText()).trim().includes('Онлайн'), 'Restoring online pill failed');

    // Verify ScannerDock left & right edges align cleanly with POS catalog column & Check card is flush at top!
    await assertScannerAlignsWithCatalog(page, 'POS Register Desktop 1440x900 LTR');

    const posRegClean = await page.evaluate(() => {
      const tileTexts = [...document.querySelectorAll('.pos-catalog-tile')].map((el) => el.innerText);
      const hasTrailingDotZero = tileTexts.some((t) => /\b\d+\.0+\s*(шт|кг|уп|л)\b/i.test(t));
      const stickyText = document.querySelector('.pos-sticky-col')?.innerText || '';
      const hasFeeClutter = /комиссия сервиса/i.test(stickyText);
      const primaryBtn = document.querySelector('.pos-sticky-col button.button.primary, button.button.primary');
      const primaryBg = primaryBtn ? window.getComputedStyle(primaryBtn).backgroundColor : '';
      const presetsSummaryText = document.querySelector('details.pos-scanner-presets > summary')?.innerText?.trim() || '';
      return { hasTrailingDotZero, hasFeeClutter, primaryBg, presetsSummaryText };
    });
    assert.equal(posRegClean.hasTrailingDotZero, false, 'POS catalog stock must trim .0 decimals');
    assert.equal(posRegClean.hasFeeClutter, false, 'POS check panel must not show service fee clutter');
    assert.equal(posRegClean.primaryBg, 'rgb(24, 24, 27)', `Expected #18181B Carbon primary button in POS, got ${posRegClean.primaryBg}`);
    assert.equal(/тестовые/i.test(posRegClean.presetsSummaryText), false, `Scanner presets summary must not use dev copy "Тестовые": "${posRegClean.presetsSummaryText}"`);
    await assertCleanAndNoOverflow(page, 'POS Register Initial');

    // ScannerDock collapsible demo-scans command menu (must NOT overlap right Check card!)
    const scannerDetails = page.locator('details.pos-scanner-presets');
    await scannerDetails.locator('summary').click();
    await settle(page, 150);
    assert.equal(await scannerDetails.evaluate((el) => el.open), true, 'ScannerDock demo presets menu did not open');
    await assertFloatingPanelOnTop(page, 'details.pos-scanner-presets .task-quick-panel', 'POS ScannerDock Presets Menu');
    const presetsNoOverlap = await page.evaluate(() => {
      const panel = document.querySelector('details.pos-scanner-presets .task-quick-panel')?.getBoundingClientRect();
      const sticky = document.querySelector('.pos-sticky-col')?.getBoundingClientRect();
      if (!panel || !sticky) return { ok: true };
      const overlaps = !(panel.right <= sticky.left + 2 || panel.left >= sticky.right - 2 || panel.bottom <= sticky.top + 2);
      return { ok: !overlaps, panelRight: panel.right, stickyLeft: sticky.left };
    });
    assert.equal(
      presetsNoOverlap.ok,
      true,
      `Scanner presets dropdown overlapped POS Check column (panelRight=${presetsNoOverlap.panelRight} > stickyLeft=${presetsNoOverlap.stickyLeft})`
    );
    await assertCleanAndNoOverflow(page, 'POS ScannerDock Presets Open');
    await saveShot(page, '05b_pos_scanner_presets_open.png');

    // Click first valid demo scan -> auto-closes menu & adds item to check
    await scannerDetails.locator('.task-quick-panel button').first().click();
    await settle(page, 300);
    assert.equal(await scannerDetails.evaluate((el) => el.open), false, 'ScannerDock presets did not auto-close after scan');

    // Open ScannerDock demo presets again -> click danger preset (Expired AFDA scan block)
    await scannerDetails.locator('summary').click();
    await settle(page, 150);
    await scannerDetails.locator('.task-quick-panel button.danger').click();
    await page.locator('.modal-backdrop .modal .notice.error').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'POS Scanner Expired Block Modal');
    await closeAnyModal(page);

    await saveShot(page, '05_pos_register_desktop.png');

    // POS payment tabs (verify Nasiya & Split tabs use custom DropdownSelect, 0 raw <select>!)
    const posPayTabs = page.locator('.pos-pay-tabs > button');
    assert.equal(await posPayTabs.count(), 4, 'Expected 4 POS payment tabs');
    for (let ti = 0; ti < 4; ti += 1) {
      await posPayTabs.nth(ti).click();
      await settle(page, 130);
      await assertZeroVisibleRawSelects(page, `POS Payment Tab ${ti}`);
    }
    await posPayTabs.nth(0).click();
    await settle(page, 120);

    const posCheckoutBtn = page.locator('.pos-sticky-col button.button.primary.wide');
    assert.equal(await posCheckoutBtn.isDisabled(), false, 'POS Checkout button should be enabled with scanned item');
    await posCheckoutBtn.click();
    await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 8000 });
    await settle(page, 250);
    const receiptModalText = await page.locator('.modal-backdrop .modal').innerText();
    assert.ok(
      receiptModalText.includes('SHA-256') || receiptModalText.includes('80'),
      'Expected 80mm receipt modal with SHA-256 details'
    );
    await assertCleanAndNoOverflow(page, 'POS 80mm Thermal Receipt Modal');
    await saveShot(page, '06_pos_80mm_receipt_modal.png');
    await closeAnyModal(page);

    // 3.2 Express Pick
    await navigateSection(page, 2); // pos:express_pick
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'POS Express Pick');
    await saveShot(page, '06b_pos_express_pick_desktop.png');

    // 3.3 Pharmacy AFDA (NO developer "Тест 409" button in header; expired check tucked inside modal!)
    await navigateSection(page, 3); // pos:pharmacy
    const pharmCrumb = await assertBreadcrumbsClean(page, 'POS Pharmacy Breadcrumb');
    assert.deepEqual(
      pharmCrumb.parts,
      ['Касса и склад', 'Аптека'],
      `Expected Касса и склад / Аптека, got ${pharmCrumb.rawText}`
    );

    await selectTopbarStore(page, 3);
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.locator('.notice.error').count(), 0, 'Pharmacy AFDA must NOT show red error banner before scan');

    const pharmHeaderAudit = await page.evaluate(() => {
      const intro = document.querySelector('#workspace-content .page-intro');
      const btns = [...(intro?.querySelectorAll('button') || [])].map((b) => b.innerText.trim());
      const hasDev409 = btns.some((t) => /409|тест/i.test(t));
      return { btns, hasDev409 };
    });
    assert.equal(
      pharmHeaderAudit.hasDev409,
      false,
      `Pharmacy header must NOT contain developer "Тест 409" button: ${JSON.stringify(pharmHeaderAudit.btns)}`
    );

    const pharmTableCheck = await page.evaluate(() => {
      const cells = [...document.querySelectorAll('#workspace-content table tbody td')].map((td) => td.innerText);
      const rawGs1 = cells.filter((c) => /\b\d{20,}\b/.test(c));
      const dotZeroZero = cells.filter((c) => /\d+\.00\b/.test(c));
      return { rawGs1, dotZeroZero };
    });
    assert.equal(pharmTableCheck.rawGs1.length, 0, `Pharmacy table leaked raw GS1 barcode: ${pharmTableCheck.rawGs1.join(', ')}`);
    assert.equal(pharmTableCheck.dotZeroZero.length, 0, `Pharmacy table leaked .00 decimals: ${pharmTableCheck.dotZeroZero.join(', ')}`);

    await assertCleanAndNoOverflow(page, 'POS Pharmacy AFDA FEFO');
    await saveShot(page, '07_pos_pharmacy_afda_desktop.png');

    // Switch FEFO <-> INN workspace-tabs inside PharmacyAfdaPanel
    const pharmMainTabs = page.locator('.data-panel .workspace-tabs').first().locator('button');
    if ((await pharmMainTabs.count()) >= 2) {
      await pharmMainTabs.nth(1).click();
      await settle(page, 250);
      await assertCleanAndNoOverflow(page, 'POS Pharmacy AFDA INN Substitutes Tab');
      await pharmMainTabs.nth(0).click();
      await settle(page, 200);
    }

    // Open "Проверить штрихкод" modal -> trigger expired EXP99 check inside modal!
    await page.locator('#workspace-content .page-intro button.button.primary').first().click();
    await page.locator('.modal-backdrop .modal form').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 180);
    const expPresetBtn = page.locator('.modal-backdrop .modal button').filter({ hasText: /EXP99/i }).first();
    assert.ok((await expPresetBtn.count()) >= 1, 'Expected EXP99 demo check button inside Pharmacy barcode modal');
    await expPresetBtn.click();
    await page.locator('.modal-backdrop .modal .notice.error').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'POS Pharmacy Modal EXP99 AFDA Block');
    await saveShot(page, '07b_pos_pharmacy_scan_modal.png');
    await closeAnyModal(page);

    // Dismiss error notice if shown on background page
    const dismissPharmErr = page.locator('#workspace-content .notice.error button').first();
    if (await dismissPharmErr.isVisible()) {
      await dismissPharmErr.click();
      await settle(page, 120);
    }

    // Verify backend AFDA HTTP 409 hard block on expired batch checkout contract
    allowExpected409 = true;
    const afda409Check = await page.evaluate(async () => {
      const fefoRes = await fetch('/api/pos/pharmacy/fefo?store_id=3');
      const fefoJson = await fefoRes.json();
      const exp = fefoJson.expired_batches?.[0];
      if (!exp) return { missingExpired: true };
      const res = await fetch('/api/pos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_id: 3,
          sale_channel: 'pos',
          items: [{ product_id: exp.product_id, qty: 1, sale_unit: 'pack', batch_no: exp.batch_no, gs1_code: exp.gs1_code }],
          payments: {},
        }),
      });
      const body = await res.json();
      return { status: res.status, detail: String(body?.detail || '') };
    });
    allowExpected409 = false;
    assert.ok(
      [400, 409].includes(afda409Check.status),
      `Expected HTTP 400/409 AFDA hard block on expired batch checkout, got ${JSON.stringify(afda409Check)}`
    );
    assert.ok(afda409Check.detail.includes('AFDA BLOCK'), `Expected AFDA BLOCK detail, got ${afda409Check.detail}`);

    // Test 1-click "1 блистер" / "Отпустить" confirmation notice with drug name & remaining stock
    const dispenseBtn = page.locator('#workspace-content table tbody button.button.primary').first();
    if (await dispenseBtn.isVisible()) {
      await dispenseBtn.click();
      await page.locator('#workspace-content .notice.success').waitFor({ state: 'visible', timeout: 6000 });
      const dispenseNoticeText = (await page.locator('#workspace-content .notice.success').innerText()).trim();
      assert.ok(dispenseNoticeText.includes('Отпущено'), `Expected clear dispense confirmation notice, got "${dispenseNoticeText}"`);
      const dismissSuccess = page.locator('#workspace-content .notice.success button').first();
      if (await dismissSuccess.isVisible()) {
        await dismissSuccess.click();
      }
    }
    await selectTopbarStore(page, 1);

    // Click 'Касса и склад' in breadcrumbs -> navigates back to Касса!
    await page.locator('.breadcrumbs button.workspace-crumb').click();
    await settle(page, 220);
    const backToPosCrumb = await assertBreadcrumbsClean(page, 'POS Breadcrumb Reset to Register');
    assert.deepEqual(backToPosCrumb.parts, ['Касса и склад', 'Касса']);
    await page.locator('.pos-catalog-tile').first().waitFor({ state: 'visible', timeout: 5000 });

    // 3.4 Nasiya Ledger + '+ Новый клиент' Modal (with custom DropdownSelect!)
    await navigateSection(page, 4); // pos:nasiya
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'POS Nasiya Ledger');
    await saveShot(page, '08_pos_nasiya_ledger_desktop.png');

    await page.locator('.page-intro button.button.primary').click();
    await page.locator('.modal-backdrop .modal form').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'POS Nasiya + Новый клиент Modal');
    // Open custom Nahia DropdownSelect inside modal (portaled above modal overflow)!
    const nasiyaModalDropdown = page.locator('.modal-backdrop .modal .ui-select-trigger').first();
    await nasiyaModalDropdown.click();
    await settle(page, 140);
    assert.equal(await nasiyaModalDropdown.getAttribute('aria-expanded'), 'true');
    await assertFloatingPanelOnTop(page, '.ui-select-menu', 'POS Nasiya Modal Portaled DropdownSelect');
    await saveShot(page, '08b_pos_nasiya_modal_dropdown.png');
    await page.keyboard.press('Escape');
    await settle(page, 120);
    await closeAnyModal(page);

    // 3.5 Stock Transfers + '+ Новая накладная' Modal (with custom DropdownSelects!)
    await navigateSection(page, 5); // pos:transfers
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'POS Stock Transfers');
    await saveShot(page, '09_pos_transfers_desktop.png');

    await page.locator('.page-intro button.button.primary').click();
    await page.locator('.modal-backdrop .modal form').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'POS Transfers + Новая накладная Modal');
    await closeAnyModal(page);
    console.log('   OK: 2026 POS sections, custom modal DropdownSelects, presets menu & HTTP 409 verified');

    // =========================================================================
    // PART 4: Courier Gate & Analytics (2026 Cobalt Charts, Custom Dropdowns, XLSX)
    // =========================================================================
    console.log('4. Verifying Courier Gate & Analytics (Cobalt SVG charts, custom DropdownSelects, XLSX)...');

    // 4.1 Courier Gate
    await navigateSection(page, 6); // courier
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 5000 });
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'Courier Gate Desktop');
    await saveShot(page, '10_courier_gate_desktop.png');

    // 4.2 Analytics (all 5 tabs + SINGLE Store DropdownSelect + no duplicate Excel + Cobalt charts)
    await navigateSection(page, 7); // cloud
    await page.locator('.metric-ledger').waitFor({ state: 'visible', timeout: 8000 });
    await settle(page, 350);

    const cloudOverviewCrumb = await assertBreadcrumbsClean(page, 'Analytics Overview Breadcrumb');
    assert.deepEqual(cloudOverviewCrumb.parts, ['Аналитика', 'Обзор']);

    // Assert Store DropdownSelect appears ONLY ONCE on Analytics (in .topbar, NOT duplicated in .page-intro)
    const cloudStoreDupCheck = await page.evaluate(() => {
      const topbarStoreSelects = document.querySelectorAll('header.topbar .topbar-store-select .ui-select-trigger').length;
      const introDropdowns = document.querySelectorAll('#workspace-content .page-intro .ui-select, #workspace-content .page-intro .ui-select-trigger').length;
      return { topbarStoreSelects, introDropdowns };
    });
    assert.equal(cloudStoreDupCheck.topbarStoreSelects, 1, `Expected 1 Store DropdownSelect in .topbar, got ${cloudStoreDupCheck.topbarStoreSelects}`);
    assert.equal(cloudStoreDupCheck.introDropdowns, 0, `Duplicate Store DropdownSelect found in Analytics .page-intro (${cloudStoreDupCheck.introDropdowns})`);

    const cloudTabButtons = page.locator('#workspace-content .workspace-tabs').first().locator('button');
    assert.equal(await cloudTabButtons.count(), 5, `Expected 5 Analytics tabs, found ${await cloudTabButtons.count()}`);
    const svgChartCount = await page.locator('#workspace-content .ops-plot svg').count();
    assert.equal(svgChartCount, 2, `Expected 2 analytical SVG charts on Analytics Overview, found ${svgChartCount}`);

    // Verify Analytics SVG charts use 2026 Cobalt (#2563EB / #3B82F6) & zero pine-green!
    const chartPaletteCheck = await page.evaluate(() => {
      const svgMarkup = [...document.querySelectorAll('#workspace-content .ops-plot svg')]
        .map((s) => s.outerHTML.toUpperCase())
        .join('\n');
      return {
        hasCobalt: svgMarkup.includes('#2563EB') || svgMarkup.includes('#3B82F6'),
        hasLegacyGreen: svgMarkup.includes('#28654D') || svgMarkup.includes('#1B5C47') || svgMarkup.includes('#153C30'),
      };
    });
    assert.equal(chartPaletteCheck.hasCobalt, true, 'Analytics SVG charts must use 2026 Electric Cobalt (#2563EB/#3B82F6)');
    assert.equal(chartPaletteCheck.hasLegacyGreen, false, 'Analytics SVG charts must have ZERO legacy green');

    await assertCleanAndNoOverflow(page, 'Analytics Tab 1 Overview Charts');
    await saveShot(page, '11_cloud_overview_charts_desktop.png');

    // Tab 2: Сканеры + Назначить сканер modal (custom DropdownSelects)
    await cloudTabButtons.nth(1).click();
    await settle(page, 250);
    const scannerRows = await page.locator('#workspace-content table tbody tr').count();
    assert.ok(scannerRows >= 8, `Expected >=8 XB-8505 rows, found ${scannerRows}`);
    const scannersCrumb = await assertBreadcrumbsClean(page, 'Analytics Scanners Breadcrumb');
    assert.deepEqual(scannersCrumb.parts, ['Аналитика', 'Сканеры']);
    await assertCleanAndNoOverflow(page, 'Analytics Tab 2 Scanners XB-8505');
    await saveShot(page, '12_cloud_scanners_xb8505.png');

    const assignScannerBtn = page.locator('#workspace-content .data-toolbar button.button.primary').first();
    if (await assignScannerBtn.isVisible()) {
      await assignScannerBtn.click();
      await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 5000 });
      await assertCleanAndNoOverflow(page, 'Analytics Assign Scanner Modal');
      await closeAnyModal(page);
    }

    await page.locator('.breadcrumbs button.workspace-crumb').click();
    await settle(page, 200);
    const backToOverviewCrumb = await assertBreadcrumbsClean(page, 'Analytics Breadcrumb Reset to Overview');
    assert.deepEqual(backToOverviewCrumb.parts, ['Аналитика', 'Обзор']);
    assert.equal(await page.locator('#workspace-content .ops-plot svg').count(), 2, 'Clicking Аналитика breadcrumb must restore Обзор charts');

    // Tab 3: Кошельки + Modal (custom DropdownSelects)
    await cloudTabButtons.nth(2).click();
    await settle(page, 250);
    await assertCleanAndNoOverflow(page, 'Analytics Tab 3 Agent Wallets');
    const walletModalTrigger = page.locator('#workspace-content .finance-board button.button.primary, #workspace-content .data-toolbar button.button.primary').first();
    await walletModalTrigger.click();
    await page.locator('.modal-backdrop .modal').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'Analytics Wallets Top-up Modal');
    await closeAnyModal(page);

    // Tab 4: Аудит чеков + SHA-256 Verify
    await cloudTabButtons.nth(3).click();
    await settle(page, 250);
    const shaVerifyBtn = page.locator('#workspace-content .data-toolbar button.button').first();
    await shaVerifyBtn.click();
    await page.locator('#workspace-content .notice.success').waitFor({ state: 'visible', timeout: 5000 });
    await assertCleanAndNoOverflow(page, 'Analytics Tab 4 SHA-256 Verified');

    // Tab 5: Налоги (4% BRT) + custom Quarter DropdownSelect + NO duplicate Excel button + Excel HTTP 200
    await cloudTabButtons.nth(4).click();
    await settle(page, 250);
    const taxExcelBtnCount = await page.evaluate(() => {
      const introExcel = [...document.querySelectorAll('#workspace-content .page-intro button')].filter((b) =>
        /xlsx|excel|ard/i.test(b.innerText)
      ).length;
      const bodyExcel = [...document.querySelectorAll('#workspace-content .data-panel button, #workspace-content .finance-board button')].filter((b) =>
        /xlsx|excel|ard/i.test(b.innerText)
      ).length;
      return { introExcel, bodyExcel };
    });
    assert.equal(taxExcelBtnCount.introExcel, 0, 'Analytics Tax tab must hide duplicate Excel button in .page-intro');
    assert.ok(taxExcelBtnCount.bodyExcel >= 1, 'Analytics Tax tab must display primary ARD Excel download button');
    await assertCleanAndNoOverflow(page, 'Analytics Tab 5 4% BRT Tax');
    await saveShot(page, '13_cloud_brt_tax_desktop.png');

    const xlsxCheck = await page.evaluate(async () => {
      const res = await fetch('/api/cloud/tax-report.xlsx?store_id=1&quarter=2026-Q4');
      const buf = new Uint8Array(await res.arrayBuffer());
      return {
        status: res.status,
        contentType: res.headers.get('content-type') || '',
        byteLength: buf.byteLength,
        pkHeader: buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
      };
    });
    assert.equal(xlsxCheck.status, 200, `Expected HTTP 200 on tax-report.xlsx, got ${xlsxCheck.status}`);
    assert.equal(xlsxCheck.pkHeader, true, 'tax-report.xlsx missing PK zip header');
    assert.ok(xlsxCheck.byteLength > 3000, `Unexpectedly small XLSX (${xlsxCheck.byteLength} bytes)`);
    console.log('   OK: Courier Gate, all 5 Analytics tabs, Cobalt SVG charts, custom DropdownSelects & XLSX verified');

    // =========================================================================
    // PART 5: Full 4-Viewport × LTR (ru) & RTL (fa) Sweep + Geometry Proofs
    // =========================================================================
    console.log('5. Running 4-Viewport (1440×900, 1280×800, 768×1024, 390×844) × LTR (ru) & RTL (fa) matrix...');
    let matrixChecks = 0;

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await settle(page, 200);

      for (const langObj of LANGS) {
        await setLanguage(page, langObj);

        const brandText = await page.locator('.sidebar .brand-copy strong').textContent();
        assert.equal(
          brandText?.trim(),
          langObj.expectedBrand,
          `[${vp.name} ${langObj.code}] Expected brand ${langObj.expectedBrand}, got ${brandText}`
        );

        // Desktop/Laptop (>960px): verify sidebar 244px <-> 72px collapse & expand in both LTR and RTL
        if (vp.width > 960) {
          const beforeW = (await page.locator('.sidebar').boundingBox()).width;
          assert.ok(Math.abs(beforeW - 244) <= 1, `[${vp.name} ${langObj.code}] Expected 244px sidebar, got ${beforeW}`);
          await page.locator('.brand-toggle').click();
          await settle(page, 140);
          const colW = (await page.locator('.sidebar').boundingBox()).width;
          assert.ok(Math.abs(colW - 72) <= 1, `[${vp.name} ${langObj.code}] Expected 72px collapsed sidebar, got ${colW}`);
          await assertCleanAndNoOverflow(page, `${vp.name} ${langObj.code} sidebar-collapsed`);
          await page.locator('.brand-toggle').click();
          await settle(page, 140);
        }

        // Mobile 390x844: verify mobile drawer open & close
        if (vp.width === 390) {
          await page.locator('.menu-button').click();
          await page.locator('.sidebar.sidebar-open').waitFor({ state: 'visible', timeout: 5000 });
          await settle(page, 150);
          await assertCleanAndNoOverflow(page, `${vp.name} ${langObj.code} mobile-drawer-open`);
          if (langObj.code === 'ru') {
            await saveShot(page, '14_mobile_390x844_drawer_open_ltr.png');
          } else {
            await saveShot(page, '15_mobile_390x844_drawer_open_rtl_fa.png');
          }
          await page.locator('.mobile-close').click();
          await page.locator('.sidebar.sidebar-open').waitFor({ state: 'hidden', timeout: 5000 });
          await settle(page, 140);
        }

        for (const sec of SIDEBAR_SECTIONS) {
          await navigateSection(page, sec.idx);
          await assertCleanAndNoOverflow(page, `${vp.name} [${langObj.code}/${langObj.dir}] -> ${sec.key}`);
          matrixChecks += 1;

          // Verify Express product card CTA row bottom alignment (<= 2px) across ALL viewports & LTR/RTL!
          if (sec.key === 'express') {
            await assertProductGridRowBaselines(page, `${vp.name} [${langObj.code}/${langObj.dir}] Express Grid`);
          }

          // Mobile 390x844 Profile Popover Z-Index & zero-truncation proof on Express
          if (vp.width === 390 && langObj.code === 'ru' && sec.key === 'express') {
            await page.locator('details.topbar-popover > summary.profile-button').click();
            await settle(page, 160);
            await assertFloatingPanelOnTop(page, '.topbar-popover-panel', 'Express 390x844 Mobile Profile Popover');
            const mobileTruncated = await page.evaluate(() => {
              const bad = [];
              for (const opt of document.querySelectorAll('.persona-role-list .ui-select-option')) {
                for (const el of opt.querySelectorAll('span, strong')) {
                  if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
                    bad.push(el.textContent?.trim());
                  }
                }
              }
              return bad;
            });
            assert.equal(mobileTruncated.length, 0, `Mobile 390x844 Profile Role list truncated: ${JSON.stringify(mobileTruncated)}`);
            await saveShot(page, '18_express_mobile_390x844_profile_open.png');
            await page.keyboard.press('Escape');
            await settle(page, 140);
          }

          if (vp.width === 1440 && langObj.code === 'fa' && sec.key === 'express') {
            await saveShot(page, '16_express_desktop_1440x900_rtl_fa.png');
          }
          if (vp.width === 768 && langObj.code === 'ru' && sec.key === 'express') {
            await saveShot(page, '22_express_tablet_768x1024_ltr.png');
          }
          if (vp.width === 390 && langObj.code === 'ru' && sec.key === 'express') {
            await saveShot(page, '17_express_mobile_390x844_ltr.png');
          }
          if (vp.width === 390 && langObj.code === 'fa' && sec.key === 'express') {
            await saveShot(page, '19_express_mobile_390x844_rtl_fa.png');
          }
          if (vp.width === 1440 && langObj.code === 'fa' && sec.key === 'pos:register') {
            await assertScannerAlignsWithCatalog(page, 'POS Register Desktop 1440x900 RTL fa');
            await saveShot(page, '20_pos_register_1440x900_rtl_fa.png');
          }

          if (sec.key === 'cloud') {
            const cTabs = page.locator('#workspace-content .workspace-tabs').first().locator('button');
            const cCount = await cTabs.count();
            for (let ti = 0; ti < cCount; ti += 1) {
              await cTabs.nth(ti).click();
              await settle(page, 140);
              await assertCleanAndNoOverflow(page, `${vp.name} [${langObj.code}/${langObj.dir}] -> cloud:tab-${ti}`);
              matrixChecks += 1;
              if (vp.width === 1440 && langObj.code === 'fa' && ti === 0) {
                await saveShot(page, '21_cloud_overview_1440x900_rtl_fa.png');
              }
            }
          }
        }
      }
    }

    assert.ok(
      savedScreenshots.length >= 20,
      `Expected >= 20 PNG screenshots in ${ARTIFACTS_DIR}, saved ${savedScreenshots.length}`
    );

    // Restore RU default before closing
    await setLanguage(page, LANGS[0]);
    await context.close();

    console.log(`   OK: ${matrixChecks} viewport × language × section assertions passed with 0 overflow, 0 green leaks, 0 raw <select>s, <=2px alignment deltas, 0 console/page errors!`);
    console.log(`   OK: Saved ${savedScreenshots.length} PNG screenshots to ${ARTIFACTS_DIR}`);
    console.log('ALL 2026 STUDIO PLAYWRIGHT MULTI-VIEWPORT VISUAL, DROPDOWN & GEOMETRY CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('PLAYWRIGHT VERIFICATION FAILED:', err);
  process.exit(1);
});
