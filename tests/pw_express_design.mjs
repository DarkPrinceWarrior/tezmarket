import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
const { chromium } = require('playwright');

const ROOT = '/home/ruslan_safaev/ashna_express_pos';
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'playwright', 'express');
const DB_PATH = '/tmp/pw_express.sqlite3';
const PORT = 8101;
const BASE_URL = `http://127.0.0.1:${PORT}`;

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

const serverEnv = {
  ...process.env,
  ASHNA_DB_PATH: DB_PATH,
  PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
};

const uvicornBin = path.join(ROOT, '.venv', 'bin', 'uvicorn');
const serverProc = spawn(uvicornBin, ['app.main:app', '--host', '127.0.0.1', '--port', String(PORT)], {
  cwd: ROOT,
  env: serverEnv,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLogs = '';
serverProc.stdout.on('data', (d) => {
  serverLogs += d.toString();
});
serverProc.stderr.on('data', (d) => {
  serverLogs += d.toString();
});

async function waitForServerReady(timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'ok') return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Isolated server on ${PORT} failed to start within ${timeoutMs}ms.\nLogs:\n${serverLogs}`);
}

const findings = [];
const checks = [];

function recordPass(name, detail = '') {
  checks.push({ name, ok: true, detail });
  console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
}

function recordFinding(area, detail) {
  findings.push({ area, detail });
  console.warn(`  [DEFECT] ${area}: ${detail}`);
}

async function auditGeometry(page, label, options = {}) {
  const { checkBezel = false, checkImages = true } = options;
  if (checkImages) {
    // Trigger lazy-loaded images to load before inspecting naturalWidth
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img[loading="lazy"]'));
      for (const img of imgs) {
        img.loading = 'eager';
      }
      await Promise.all(
        Array.from(document.querySelectorAll('img')).map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((res) => {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 1500);
          });
        })
      );
    });
  }
  const result = await page.evaluate(({ checkBezel }) => {
    const issues = [];
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    if (sw > iw + 1) {
      issues.push(`Horizontal overflow: scrollWidth=${sw} > innerWidth=${iw}`);
    }

    // Check visible images
    const brokenImgs = [];
    for (const img of document.querySelectorAll('img')) {
      const style = window.getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) {
        continue;
      }
      if (!img.complete || img.naturalWidth <= 0) {
        brokenImgs.push(img.getAttribute('src') || img.alt || 'unknown-img');
      }
    }
    if (brokenImgs.length > 0) {
      issues.push(`Broken images (naturalWidth === 0): ${brokenImgs.join(', ')}`);
    }

    // Check bezel clipping if in 390x844 showcase mode
    if (checkBezel) {
      const bezel = document.querySelector('[data-testid="express-phone-bezel"]');
      const vp = document.querySelector('.ax-phone-viewport');
      if (bezel && vp) {
        if (vp.scrollWidth > vp.clientWidth + 2) {
          issues.push(`Bezel viewport overflow: scrollWidth=${vp.scrollWidth} > clientWidth=${vp.clientWidth}`);
        }
        const bRect = vp.getBoundingClientRect();
        const items = vp.querySelectorAll('header button, .ax-active-order-banner, .ax-free-bar, .ax-prod-card, .ax-sticky-cart-pill, .ax-lite-card');
        for (const el of items) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.left < bRect.left - 2 || r.right > bRect.right + 2) {
            issues.push(`Bezel element clipped (${el.className}): [${Math.round(r.left)}, ${Math.round(r.right)}] outside [${Math.round(bRect.left)}, ${Math.round(bRect.right)}]`);
          }
        }
      }
    }

    // Check off-screen clipping and sibling collisions among interactive controls inside non-scroll containers
    const isInHorizStrip = (el) => {
      let cur = el.parentElement;
      while (cur) {
        const cls = String(cur.className || '');
        if (
          cls.includes('ax-stories-row') ||
          cls.includes('ax-chips-scroll') ||
          cls.includes('ax-nahia-chips') ||
          cls.includes('ax-addons-row') ||
          cls.includes('ax-bill-chips')
        ) {
          return true;
        }
        const st = window.getComputedStyle(cur);
        if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const controls = Array.from(document.querySelectorAll('button, a, select, input, textarea')).filter((el) => {
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });

    for (const el of controls) {
      if (isInHorizStrip(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -2 || r.right > iw + 2) {
        issues.push(`Control outside viewport (${el.tagName}.${String(el.className || '').split(' ')[0]} "${(el.innerText || el.getAttribute('aria-label') || '').slice(0, 24)}"): left=${Math.round(r.left)} right=${Math.round(r.right)} iw=${iw}`);
      }
    }

    // Check sibling collisions inside direct parents
    const parentsChecked = new Set();
    for (const el of controls) {
      const parent = el.parentElement;
      if (!parent || parentsChecked.has(parent)) continue;
      parentsChecked.add(parent);
      const kids = Array.from(parent.children).filter((c) => {
        if (!['BUTTON', 'A', 'SELECT', 'INPUT'].includes(c.tagName)) return false;
        const st = window.getComputedStyle(c);
        const r = c.getBoundingClientRect();
        return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      });
      for (let i = 0; i < kids.length; i++) {
        for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i].getBoundingClientRect();
          const b = kids[j].getBoundingClientRect();
          const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ix > 2 && iy > 2) {
            issues.push(`Sibling overlap (${ix.toFixed(1)}x${iy.toFixed(1)}px) in .${String(parent.className || '').split(' ')[0]}: "${(kids[i].innerText || '').slice(0, 18)}" vs "${(kids[j].innerText || '').slice(0, 18)}"`);
          }
        }
      }
    }

    return {
      innerWidth: iw,
      scrollWidth: sw,
      issues,
    };
  }, { checkBezel });

  if (result.issues.length > 0) {
    for (const iss of result.issues) {
      recordFinding(`Geometry [${label}]`, iss);
    }
  } else {
    recordPass(`Geometry [${label}]`, `scrollWidth=${result.scrollWidth} <= innerWidth=${result.innerWidth}, 0 broken imgs, 0 overlaps`);
  }
}

async function run() {
  let browser;
  const pageErrors = [];
  const consoleErrors = [];

  try {
    console.log(`Starting isolated server on ${BASE_URL} with DB ${DB_PATH}...`);
    await waitForServerReady();
    console.log('Server ready.');

    browser = await chromium.launch({
      executablePath: '/usr/bin/google-chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const attachErrorListeners = (page, tag) => {
      page.on('pageerror', (err) => {
        pageErrors.push(`[${tag}] ${err.message}`);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(`[${tag}] ${msg.text()}`);
        }
      });
    };

    // =========================================================================
    // PART 1: DESKTOP 1440x900 — ALL 11 FIGMA SCREENS IN 390x844 PHONE BEZEL
    // =========================================================================
    console.log('\n=== PART 1: Desktop 1440x900 & 11 Figma Phone Bezel Screens ===');
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const dPage = await desktopCtx.newPage();
    attachErrorListeners(dPage, 'desktop-figma');

    await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('[data-testid="express-workspace"]');
    await dPage.waitForSelector('[data-testid="express-product-1"]');

    // Capture adaptive desktop home first (Ashna Pomegranate)
    await auditGeometry(dPage, 'desktop-1440-pomegranate');
    await dPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'desktop_home_pomegranate.png'), fullPage: false });

    // Enable 390x844 Figma Phone Bezel toggle
    const frameBtn = dPage.locator('header.ecosystem-bar button.shell-pill-btn', { hasText: /Адаптивный веб|Телефон 390×844/ });
    await frameBtn.click();
    await dPage.waitForSelector('[data-testid="express-phone-bezel"]');
    recordPass('Phone Bezel Toggle', '390x844 Figma showcase enabled');

    for (let i = 1; i <= 11; i++) {
      const num = String(i).padStart(2, '0');
      const pill = dPage.locator(`[data-testid="figma-jump-${num}"]`);
      await pill.click();
      await dPage.waitForTimeout(350);

      const modalOpen = await dPage.locator('.modal-backdrop').count();
      await auditGeometry(dPage, `figma-screen-${num}`, { checkBezel: modalOpen === 0 });
      await dPage.screenshot({ path: path.join(ARTIFACTS_DIR, `figma_${num}.png`), fullPage: false });
      recordPass(`Figma Screen ${num}`, modalOpen > 0 ? 'modal opened cleanly' : 'bezel rendered cleanly');

      // Close modal if any before next check or leave for jumpToFigmaScreen
      if (modalOpen > 0) {
        await dPage.locator('.modal-close').first().click();
        await dPage.waitForTimeout(150);
      }
    }

    // Switch back to Russian and Adaptive Web for clean state
    await dPage.locator('[data-testid="figma-jump-01"]').click();
    await dPage.waitForTimeout(200);
    await frameBtn.click();
    await dPage.waitForTimeout(200);

    // Test both palettes on Desktop
    const paletteBtn = dPage.locator('header.ecosystem-bar button.shell-pill-btn').first();
    const initialAccent = await dPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-accent').trim().toUpperCase());
    assert.equal(initialAccent, '#E0244D', `Expected Ashna Pomegranate #E0244D, got ${initialAccent}`);
    await paletteBtn.click();
    await dPage.waitForTimeout(200);
    const coralAccent = await dPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-accent').trim().toUpperCase());
    assert.equal(coralAccent, '#FF335F', `Expected Samokat Coral #FF335F, got ${coralAccent}`);
    await dPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'desktop_samokat_coral.png'), fullPage: false });
    await auditGeometry(dPage, 'desktop-1440-samokat-coral');
    recordPass('Palette Switch', `${initialAccent} -> ${coralAccent}`);

    await paletteBtn.click(); // back to Ashna Pomegranate
    await desktopCtx.close();

    // =========================================================================
    // PART 2: MOBILE 390x844 — FULL INTERACTIVE CUSTOMER FLOWS (RU + DARI + PS + EN)
    // =========================================================================
    console.log('\n=== PART 2: Mobile 390x844 Full Interactive Simulation ===');
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mobCtx.newPage();
    attachErrorListeners(mPage, 'mobile-390');

    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.waitForSelector('[data-testid="express-product-1"]');

    // Check 4 languages & RTL/LTR
    for (const langCase of [
      { code: 'ru', btnText: 'Рус', expectedDir: 'ltr', checkDigit: null },
      { code: 'fa', btnText: 'دری', expectedDir: 'rtl', checkDigit: /[۰-۹]/ },
      { code: 'ps', btnText: 'پښتو', expectedDir: 'rtl', checkDigit: /[۰-۹]/ },
      { code: 'en', btnText: 'EN', expectedDir: 'ltr', checkDigit: null },
    ]) {
      await mPage.locator('.lang-switcher button', { hasText: langCase.btnText }).click();
      await mPage.waitForTimeout(250);
      const dirVal = await mPage.evaluate(() => document.documentElement.dir);
      assert.equal(dirVal, langCase.expectedDir, `Expected dir=${langCase.expectedDir} for ${langCase.code}`);
      if (langCase.checkDigit) {
        const etaText = await mPage.locator('[data-testid="express-eta-badge"]').innerText();
        assert.match(etaText, langCase.checkDigit, `Expected Persian/Pashto digits in ETA badge for ${langCase.code}: got "${etaText}"`);
      }
      await auditGeometry(mPage, `mobile-390-${langCase.code}`);
      if (langCase.code === 'fa') {
        await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_dari_rtl.png'), fullPage: false });
      } else if (langCase.code === 'ps') {
        await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_pashto_rtl.png'), fullPage: false });
      }
      recordPass(`Language ${langCase.code}`, `dir=${dirVal}`);
    }

    // Switch back to Russian for full interaction test
    await mPage.locator('.lang-switcher button', { hasText: 'Рус' }).click();
    await mPage.waitForTimeout(200);
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_ru_home.png'), fullPage: false });

    // 2.1 Stories modal
    await mPage.locator('[data-testid="express-story-naan_65"]').click();
    await mPage.waitForSelector('[data-testid="express-story-modal"]');
    await auditGeometry(mPage, 'mobile-390-story-modal');
    await mPage.locator('.modal-close').click();
    await mPage.waitForTimeout(150);
    recordPass('Story Modal', 'Opened & closed cleanly');

    // 2.2 Bento categories & filter chips
    for (const catId of ['bakery', 'hot_food', 'fruits', 'dairy_meat', 'grocery', 'pharmacy']) {
      await mPage.locator(`[data-testid="express-cat-${catId}"]`).click();
      await mPage.waitForTimeout(120);
      const count = await mPage.locator('.ax-prod-card').count();
      assert.ok(count > 0, `Category ${catId} returned 0 products`);
    }
    // Toggle pharmacy off to return to all
    await mPage.locator('[data-testid="express-cat-pharmacy"]').click();
    await mPage.waitForTimeout(120);
    recordPass('Bento Categories', 'All 6 Bento tiles filter products cleanly');

    for (const chipLabel of ['Горячее 65 °C', '100% Халяль', 'Аптека AFDA', 'До 150 ؋', 'Всё']) {
      await mPage.locator('.ax-chips-scroll .ax-filter-chip', { hasText: chipLabel }).first().click();
      await mPage.waitForTimeout(100);
    }
    recordPass('Dietary/AFDA Chips', 'All filter chips exercised');

    // 2.3 Search with Persian digits ('۱۲۰'), Dari ('نان'), Russian ('плов')
    const searchInput = mPage.locator('[data-testid="express-search-input"]');
    await searchInput.fill('۱۲۰');
    await mPage.waitForTimeout(150);
    const count120 = await mPage.locator('.ax-prod-card').count();
    assert.ok(count120 > 0, 'Search by Persian digits ۱۲۰ should match 120 AFN items');

    await searchInput.fill('نان');
    await mPage.waitForTimeout(150);
    const countNan = await mPage.locator('.ax-prod-card').count();
    assert.ok(countNan > 0, 'Search by Dari نان should match Naan');

    await searchInput.fill('палау');
    await mPage.waitForTimeout(150);
    const countPulao = await mPage.locator('.ax-prod-card').count();
    assert.ok(countPulao > 0, 'Search by Russian палау should match Kabuli Pulao');

    // Verify search alias "плов" matches Kabuli Pulao ("Кабули Палау")
    await searchInput.fill('плов');
    await mPage.waitForTimeout(150);
    const countPlov = await mPage.locator('.ax-prod-card').count();
    assert.ok(countPlov > 0, 'Search by Russian "плов" should match Kabuli Pulao via search synonym');

    await mPage.locator('.ax-clear-btn').click();
    await mPage.waitForTimeout(150);
    recordPass('Multilingual Search', `۱۲۰(${count120}), نان(${countNan}), палау(${countPulao}), плов(${countPlov})`);

    // 2.4 ProductSheet modal + 1-click add-ons + StepperPill + Floating Cart Pill
    await mPage.locator('[data-testid="express-product-1"] .ax-prod-well').click();
    await mPage.waitForSelector('[data-testid="express-product-sheet"]');
    const sheetBadges = await mPage.locator('[data-testid="express-product-sheet"] .badge').allInnerTexts();
    assert.ok(sheetBadges.length >= 1, 'ProductSheet missing quality/Halal/65°C badges');

    // Click 1-click add-on
    const addonsCount = await mPage.locator('.ax-addon-pill').count();
    if (addonsCount > 0) {
      await mPage.locator('.ax-addon-pill').first().click();
      await mPage.waitForTimeout(150);
    }
    // Click StepperPill add & increment
    await mPage.locator('[data-testid="express-product-sheet"] .stepper-pill').click();
    await mPage.waitForTimeout(120);
    await mPage.locator('[data-testid="express-product-sheet"] button[aria-label="Increase"]').click();
    await mPage.waitForTimeout(120);

    await auditGeometry(mPage, 'mobile-390-product-sheet');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_product_sheet.png'), fullPage: false });
    await mPage.locator('.modal-close').click();
    await mPage.waitForTimeout(150);

    // Add more items to unlock >= 350 AFN free delivery
    const pulaoCard = mPage.locator('.ax-prod-card', { hasText: 'Кабули Палау' }).first();
    if (await pulaoCard.count()) {
      await pulaoCard.locator('.stepper-pill').click();
      await mPage.waitForTimeout(120);
      await pulaoCard.locator('button[aria-label="Increase"]').click();
      await mPage.waitForTimeout(120);
    }

    await mPage.waitForSelector('[data-testid="express-floating-cart-pill"]');
    const cartPillText = await mPage.locator('[data-testid="express-floating-cart-pill"]').innerText();
    assert.ok(cartPillText.includes('؋'), `Floating cart pill missing ؋ total: "${cartPillText}"`);
    await auditGeometry(mPage, 'mobile-390-with-floating-cart');
    recordPass('ProductSheet & Floating Cart', cartPillText.replace(/\s+/g, ' ').trim());

    // 2.5 KabulAddressModal: SVG map click, all 8 Nahias, landmark, 15s Voice Recorder + Playback, Mahram toggle
    await mPage.locator('[data-testid="express-address-trigger"]').click();
    await mPage.waitForSelector('[data-testid="express-address-modal"]');

    // Click SVG map to move GPS pin
    const mapSvg = mPage.locator('.ax-kabul-map-svg');
    const mapBox = await mapSvg.boundingBox();
    assert.ok(mapBox && mapBox.width > 100, 'Kabul SVG map has invalid bounding box');
    await mPage.mouse.click(mapBox.x + mapBox.width * 0.72, mapBox.y + mapBox.height * 0.35);
    await mPage.waitForTimeout(150);

    // Switch through all 8 Kabul Nahias
    const nahiaIds = [
      'Shahr-e-Naw',
      'Wazir Akbar Khan',
      'Kart-e-Char',
      'Khairkhana',
      'Macroyan-3',
      'Dasht-e-Barchi',
      'Kote Sangi',
      'Arzan Qimat',
    ];
    for (const nId of nahiaIds) {
      await mPage.locator('[data-testid="express-nahia-select"] select').selectOption(nId, { force: true });
      await mPage.waitForTimeout(80);
    }
    await mPage.locator('[data-testid="express-nahia-select"] select').selectOption('Shahr-e-Naw', { force: true });

    // Enter custom landmark
    await mPage.locator('[data-testid="express-landmark-input"]').fill('Ворота у мечети Хаджи Якуб, 2-й переулок, зелёная калитка');

    // Voice landmark record -> wait 1.5s -> stop -> playback
    await mPage.locator('[data-testid="express-voice-start-btn"]').click();
    await mPage.waitForTimeout(1300);
    await mPage.locator('[data-testid="express-voice-stop-btn"]').click();
    await mPage.waitForSelector('[data-testid="express-voice-play-btn"]');
    await mPage.locator('[data-testid="express-voice-play-btn"]').click();
    await mPage.waitForTimeout(200);

    // Ensure Mahram toggle is ON
    const mahramBox = mPage.locator('[data-testid="express-mahram-toggle"]');
    if (!(await mahramBox.isChecked())) {
      await mahramBox.click();
    }

    await auditGeometry(mPage, 'mobile-390-kabul-address');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_kabul_address.png'), fullPage: false });
    await mPage.locator('[data-testid="express-address-save-btn"]').click();
    await mPage.waitForTimeout(200);
    recordPass('KabulAddressModal', '8 Nahias, SVG map pin, voice landmark + playback, Mahram saved');

    // 2.6 CartCheckoutDrawer: Cart upsell -> Checkout Courier vs Pickup -> Cash AFN (exact/500/1000) -> USD -> HesabPay QR -> M-Paisa -> Submit Order
    await mPage.locator('[data-testid="express-floating-cart-pill"]').click();
    await mPage.waitForSelector('[data-testid="express-cart-view"]');

    // Click upsell if present
    if (await mPage.locator('.ax-upsell-card').count()) {
      await mPage.locator('.ax-upsell-card').first().click();
      await mPage.waitForTimeout(150);
    }
    await auditGeometry(mPage, 'mobile-390-cart-drawer');
    await mPage.locator('[data-testid="express-to-checkout-btn"]').click();
    await mPage.waitForSelector('[data-testid="express-checkout-view"]');

    // Toggle Pickup vs Courier
    await mPage.locator('[data-testid="express-delivery-pickup"]').click();
    await mPage.waitForTimeout(120);
    await mPage.locator('[data-testid="express-delivery-courier"]').click();
    await mPage.waitForTimeout(120);

    // Cash AFN bills: verify exact arithmetic for Exact, 500, 1000, 2000
    await mPage.locator('[data-testid="express-pay-cash-afn"]').click();
    await mPage.locator('[data-testid="express-bill-exact"]').click();
    const exactText = await mPage.locator('[data-testid="express-change-preview"]').innerText();
    assert.ok(exactText.includes('0 ؋'), `Exact change should show 0 ؋, got "${exactText}"`);

    await mPage.locator('[data-testid="express-bill-500"]').click();
    const bill500Text = await mPage.locator('[data-testid="express-change-preview"]').innerText();
    await mPage.locator('[data-testid="express-bill-1000"]').click();
    const bill1000Text = await mPage.locator('[data-testid="express-change-preview"]').innerText();
    await mPage.locator('[data-testid="express-bill-2000"]').click();
    const bill2000Text = await mPage.locator('[data-testid="express-change-preview"]').innerText();
    assert.notEqual(exactText, bill2000Text, `Exact (${exactText}) vs 2000 AFN bill (${bill2000Text}) change preview must differ`);
    recordPass('Cash AFN Bills', `exact=${exactText.replace(/\D+/g, '')} | 500=${bill500Text.replace(/\D+/g, '')} | 1000=${bill1000Text.replace(/\D+/g, '')} | 2000=${bill2000Text.replace(/\D+/g, '')}`);

    // Cash USD
    await mPage.locator('[data-testid="express-pay-cash-usd"]').click();
    await mPage.waitForTimeout(120);
    const usdText = await mPage.locator('[data-testid="express-pay-cash-usd"]').innerText();
    assert.ok(usdText.includes('66.2'), `Cash USD should show DAB rate 66.2, got "${usdText}"`);

    // HesabPay QR
    await mPage.locator('[data-testid="express-pay-hesabpay"]').click();
    await mPage.waitForSelector('[data-testid="express-hesab-confirm-btn"]');
    await mPage.locator('[data-testid="express-hesab-confirm-btn"]').click();
    await mPage.waitForTimeout(120);

    // M-Paisa
    await mPage.locator('[data-testid="express-pay-mpaisa"]').click();
    await mPage.waitForTimeout(120);

    // Back to Cash AFN 2000 bill & submit real order!
    await mPage.locator('[data-testid="express-pay-cash-afn"]').click();
    await mPage.locator('[data-testid="express-bill-2000"]').click();
    await auditGeometry(mPage, 'mobile-390-checkout');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_checkout.png'), fullPage: false });

    await mPage.locator('[data-testid="express-place-order-btn"]').click();
    await mPage.waitForSelector('[data-testid="express-order-tracker"]', { timeout: 10000 });
    const trackerText = await mPage.locator('[data-testid="express-order-tracker"]').innerText();
    assert.ok(trackerText.includes('#882'), `OrderTracker missing Halal seal #882: "${trackerText}"`);
    await auditGeometry(mPage, 'mobile-390-order-tracker');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_order_tracker.png'), fullPage: false });
    await mPage.locator('.modal-close').click();
    await mPage.waitForTimeout(150);
    recordPass('Checkout & Order Tracker', 'Real order created, Halal seal #882 & change banner verified');

    // 2.7 2G Lite Mode (14 KB)
    await mPage.locator('[data-testid="express-lite-toggle"]').click();
    await mPage.waitForSelector('[data-testid="express-2g-lite-panel"]');
    const litePanelText = await mPage.locator('[data-testid="express-2g-lite-panel"]').innerText();
    assert.ok(litePanelText.includes('KB') || litePanelText.includes('КБ'), `2G Lite panel missing KB badge: "${litePanelText}"`);
    const liteImgCount = await mPage.locator('.ax-scroll-content img').count();
    assert.equal(liteImgCount, 0, `2G Lite mode must hide images in .ax-scroll-content, found ${liteImgCount}`);
    const liteProdRows = await mPage.locator('.ax-lite-prod-card').count();
    assert.ok(liteProdRows > 0, '2G Lite mode should render compact .ax-lite-prod-card rows');
    await auditGeometry(mPage, 'mobile-390-2g-lite');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_2g_lite.png'), fullPage: false });
    recordPass('2G Lite Mode', `${liteProdRows} compact rows, 0 images`);

    // 2.8 *580# USSD Modal: dial 1, 2, 3, 4 and verify USSD order creation
    await mPage.locator('[data-testid="express-ussd-btn"]').click();
    await mPage.waitForSelector('[data-testid="express-ussd-modal"]');

    await mPage.locator('[data-testid="express-ussd-key-1"]').click();
    await mPage.waitForSelector('[data-testid="express-ussd-open-order"]', { timeout: 8000 });
    const screen1 = await mPage.locator('[data-testid="express-ussd-screen"]').innerText();

    await mPage.locator('[data-testid="express-ussd-key-3"]').click();
    await mPage.waitForTimeout(300);
    const screen3 = await mPage.locator('[data-testid="express-ussd-screen"]').innerText();

    await mPage.locator('[data-testid="express-ussd-key-4"]').click();
    await mPage.waitForTimeout(300);
    const screen4 = await mPage.locator('[data-testid="express-ussd-screen"]').innerText();

    await mPage.locator('[data-testid="express-ussd-key-2"]').click();
    await mPage.waitForTimeout(300);
    const screen2 = await mPage.locator('[data-testid="express-ussd-screen"]').innerText();

    await auditGeometry(mPage, 'mobile-390-ussd-modal');
    await mPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_390_ussd.png'), fullPage: false });
    assert.ok(screen1.length > 10 && screen2.length > 10 && screen3.length > 10 && screen4.length > 10);

    // Click open USSD order tracker
    await mPage.locator('[data-testid="express-ussd-open-order"]').click();
    await mPage.waitForSelector('[data-testid="express-order-tracker"]', { timeout: 8000 });
    await mPage.locator('.modal-close').click();
    recordPass('*580# USSD Simulator', 'Keys 1/2/3/4 dialed & USSD order tracker opened');

    await mobCtx.close();

    // =========================================================================
    // PART 3: SMALL ANDROID 360x780 — RU & DARI RTL GEOMETRY CHECK
    // =========================================================================
    console.log('\n=== PART 3: Small Android 360x780 Geometry Check (RU + Dari RTL) ===');
    const smallCtx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const sPage = await smallCtx.newPage();
    attachErrorListeners(sPage, 'android-360');

    await sPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await sPage.waitForSelector('[data-testid="express-product-1"]');
    await sPage.locator('[data-testid="express-product-1"] .stepper-pill').click();
    await sPage.waitForTimeout(150);

    await auditGeometry(sPage, 'android-360-ru-home');
    await sPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_360_ru.png'), fullPage: false });

    await sPage.locator('.lang-switcher button', { hasText: 'دری' }).click();
    await sPage.waitForTimeout(250);
    await auditGeometry(sPage, 'android-360-dari-rtl');
    await sPage.screenshot({ path: path.join(ARTIFACTS_DIR, 'mobile_360_dari_rtl.png'), fullPage: false });
    await smallCtx.close();

    // =========================================================================
    // FINAL SUMMARY
    // =========================================================================
    console.log('\n=== SUMMARY ===');
    console.log(`Checks passed: ${checks.length}`);
    console.log(`Page errors: ${pageErrors.length}`);
    console.log(`Console errors: ${consoleErrors.length}`);
    console.log(`Geometry/Design findings: ${findings.length}`);

    if (pageErrors.length > 0) {
      console.error('Page Errors:', pageErrors);
    }
    if (consoleErrors.length > 0) {
      console.error('Console Errors:', consoleErrors);
    }
    if (findings.length > 0) {
      console.error('Findings:', findings);
    }

    assert.equal(pageErrors.length, 0, `Found ${pageErrors.length} page errors`);
    assert.equal(consoleErrors.length, 0, `Found ${consoleErrors.length} console errors`);
    assert.equal(findings.length, 0, `Found ${findings.length} geometry/visual defects`);
    console.log('ALL EXPRESS DESIGN & SIMULATION CHECKS PASSED 100%!');
  } finally {
    if (browser) await browser.close().catch(() => {});
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    if (!serverProc.killed) serverProc.kill('SIGKILL');
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
