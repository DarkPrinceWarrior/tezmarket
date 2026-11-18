import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/home/ruslan_safaev/digital_platform/frontend/package.json');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts', 'playwright', 'rtl_responsive');
const PORT = 8104;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = '/tmp/pw_rtl.sqlite3';

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
for (const oldFile of fs.readdirSync(ARTIFACTS_DIR)) {
  if (oldFile.endsWith('.png') || oldFile.endsWith('.json')) {
    fs.rmSync(path.join(ARTIFACTS_DIR, oldFile), { force: true });
  }
}

const VIEWPORTS = [
  { name: '360x780', label: 'Small Android', width: 360, height: 780 },
  { name: '390x844', label: 'iPhone / Figma Reference', width: 390, height: 844 },
  { name: '768x1024', label: 'Tablet Portrait', width: 768, height: 1024 },
  { name: '1024x768', label: 'Tablet Landscape / POS Counter', width: 1024, height: 768 },
  { name: '1440x900', label: 'Desktop Wide', width: 1440, height: 900 },
];

const LANGUAGES = [
  { code: 'ru', dir: 'ltr', label: 'Russian' },
  { code: 'fa', dir: 'rtl', label: 'Dari' },
  { code: 'ps', dir: 'rtl', label: 'Pashto' },
  { code: 'en', dir: 'ltr', label: 'English' },
];

const PALETTES = ['ashna-pomegranate', 'samokat-coral'];

function startUvicorn() {
  for (const p of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }
  const child = spawn(
    path.join(ROOT, '.venv', 'bin', 'uvicorn'),
    ['app.main:app', '--host', '127.0.0.1', '--port', String(PORT)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PATH: `/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:${process.env.PATH || ''}`,
        ASHNA_DB_PATH: DB_PATH,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  return child;
}

async function waitForHealth(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Uvicorn on ${BASE_URL} did not become healthy within ${timeoutMs}ms`);
}

async function stopServer(child) {
  if (!child || child.killed) return;
  child.kill('SIGTERM');
  await new Promise((resolve) => {
    const t = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(t);
      resolve();
    });
  });
}

/**
 * Run comprehensive geometry, hit-target, sibling-collision, and RTL invariants inside the page.
 */
async function auditGeometry(page, ctxLabel, opts = {}) {
  const {
    lang,
    dir,
    palette,
    checkHeaderRtl = true,
    checkDigits = false,
    isModal = false,
  } = opts;

  return page.evaluate(
    ({ ctxLabel, lang, dir, palette, checkHeaderRtl, checkDigits, isModal }) => {
      const defects = [];
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const addDefect = (kind, detail) => {
        defects.push({ context: ctxLabel, kind, ...detail });
      };

      // 1. Document direction & palette
      if (document.documentElement.dir !== dir) {
        addDefect('dir-mismatch', {
          expected: dir,
          actual: document.documentElement.dir,
        });
      }
      const bodyDir = getComputedStyle(document.body).direction;
      if (bodyDir !== dir) {
        addDefect('body-direction-mismatch', {
          expected: dir,
          actual: bodyDir,
        });
      }
      if (document.documentElement.dataset.palette !== palette) {
        addDefect('palette-mismatch', {
          expected: palette,
          actual: document.documentElement.dataset.palette,
        });
      }

      // 2. Horizontal Overflow
      const docScrollW = document.documentElement.scrollWidth;
      const bodyScrollW = document.body.scrollWidth;
      if (docScrollW > vw + 1) {
        addDefect('horizontal-overflow', {
          scrollWidth: docScrollW,
          innerWidth: vw,
          overflowPx: docScrollW - vw,
        });
      }
      if (bodyScrollW > vw + 1) {
        addDefect('body-horizontal-overflow', {
          scrollWidth: bodyScrollW,
          innerWidth: vw,
          overflowPx: bodyScrollW - vw,
        });
      }

      // 3. RTL Header Mirroring & Persian Digits
      if (dir === 'rtl' && checkHeaderRtl) {
        const lockup = document.querySelector('.brand-lockup');
        const controls = document.querySelector('.shell-controls');
        if (lockup && controls) {
          const lRect = lockup.getBoundingClientRect();
          const cRect = controls.getBoundingClientRect();
          // If on the same row (vertical overlap), lockup must be to the RIGHT of controls in RTL
          const sameRow = Math.min(lRect.bottom, cRect.bottom) - Math.max(lRect.top, cRect.top) > 4;
          if (sameRow && lRect.left < cRect.right - 2) {
            addDefect('rtl-header-not-mirrored', {
              brandRect: { left: lRect.left, right: lRect.right, top: lRect.top },
              controlsRect: { left: cRect.left, right: cRect.right, top: cRect.top },
            });
          } else if (!sameRow && lRect.right < vw / 2) {
            addDefect('rtl-brand-not-right-aligned', {
              brandRect: { left: lRect.left, right: lRect.right },
              innerWidth: vw,
            });
          }
        }
      }

      if ((lang === 'fa' || lang === 'ps') && checkDigits) {
        const priceEls = Array.from(
          document.querySelectorAll('.stepper-price, .stepper-total, .ax-cart-pill-right, .kpi-value, .ax-free-bar-top')
        ).filter((el) => el.offsetParent !== null && el.textContent.trim().length > 0);
        if (priceEls.length > 0) {
          const hasPersian = priceEls.some((el) => /[۰-۹]/.test(el.textContent));
          if (!hasPersian) {
            addDefect('missing-persian-digits', {
              sampleTexts: priceEls.slice(0, 4).map((e) => e.textContent.trim()),
            });
          }
        }
      }

      // 4. LTR / Code / Currency string container overflow check
      const codeSelectors = [
        '.ax-prod-meta',
        '.ax-eta-pill',
        '.badge',
        '.ax-cart-pill-right',
        '.stepper-total',
        '.stepper-price',
        '.kpi-value',
        '.ax-addr-line',
        '.ax-addr-sub',
      ];
      for (const el of document.querySelectorAll(codeSelectors.join(','))) {
        if (el.offsetParent === null) continue;
        const cs = getComputedStyle(el);
        // Only flag if overflow is visible/clipped unintentionally without ellipsis
        if (cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 0) {
          addDefect('text-container-overflow', {
            selector: el.className,
            text: el.textContent.trim().slice(0, 60),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          });
        }
      }

      // Helper: describe an element succinctly
      const describeEl = (el) => {
        const tag = el.tagName.toLowerCase();
        const tid = el.getAttribute('data-testid');
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
        const txt = (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 32);
        return `${tag}${tid ? `[data-testid=${tid}]` : cls ? `.${cls}` : ''}${txt ? `("${txt}")` : ''}`;
      };

      const isInsideScrollStrip = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== document.body) {
          const cls = typeof cur.className === 'string' ? cur.className : '';
          if (
            cls.includes('stories-row') ||
            cls.includes('ax-stories-row') ||
            cls.includes('ax-chips-scroll') ||
            cls.includes('pos-tabs') ||
            cls.includes('data-table-wrap')
          ) {
            return true;
          }
          const cs = getComputedStyle(cur);
          if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const isVisibleInteractive = (el) => {
        if (!el.isConnected) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        if (el.closest('.ax-sr-only')) return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        // Check if ancestor has display:none or is clipped to 0
        if (el.offsetParent === null && cs.position !== 'fixed' && cs.position !== 'sticky') return false;
        return true;
      };

      // 5. Modal bounds check when open
      const modalCard = document.querySelector('.modal-card');
      if (isModal) {
        if (!modalCard) {
          addDefect('modal-missing', { detail: 'Expected .modal-card to be open' });
          return defects;
        }
        const mr = modalCard.getBoundingClientRect();
        if (mr.left < -1 || mr.right > vw + 1) {
          addDefect('modal-horizontal-cutoff', {
            left: mr.left,
            right: mr.right,
            innerWidth: vw,
          });
        }
        if (mr.top < -1 || mr.bottom > vh + 1) {
          addDefect('modal-vertical-cutoff', {
            top: mr.top,
            bottom: mr.bottom,
            innerHeight: vh,
          });
        }
        if (modalCard.scrollWidth > modalCard.clientWidth + 2) {
          addDefect('modal-internal-overflow', {
            scrollWidth: modalCard.scrollWidth,
            clientWidth: modalCard.clientWidth,
          });
        }
      }

      // 6. Interactive Hit-Targets & Viewport Protrusion & Sibling Collisions
      const scanRoot = isModal && modalCard ? modalCard : document;
      const interactiveEls = Array.from(scanRoot.querySelectorAll('button, a, select, input')).filter(
        isVisibleInteractive
      );

      const rects = new Map();
      for (const el of interactiveEls) {
        const r = el.getBoundingClientRect();
        rects.set(el, r);

        // Hit-target minimum 20x20
        if (r.width < 19.5 || r.height < 19.5) {
          addDefect('hit-target-too-small', {
            element: describeEl(el),
            width: Math.round(r.width * 10) / 10,
            height: Math.round(r.height * 10) / 10,
          });
        }

        // Protrusion outside [0, vw] unless inside intentional horizontal scroll strip
        if (!isInsideScrollStrip(el)) {
          if (r.left < -1 || r.right > vw + 1) {
            addDefect('interactive-protrudes-viewport', {
              element: describeEl(el),
              left: Math.round(r.left * 10) / 10,
              right: Math.round(r.right * 10) / 10,
              innerWidth: vw,
            });
          }
        }
      }

      // Sibling collisions in same non-scrolling container
      const byParent = new Map();
      for (const el of interactiveEls) {
        const p = el.parentElement;
        if (!p) continue;
        if (!byParent.has(p)) byParent.set(p, []);
        byParent.get(p).push(el);
      }

      for (const [parent, children] of byParent.entries()) {
        if (children.length < 2) continue;
        const pcs = getComputedStyle(parent);
        if (pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') continue;
        for (let i = 0; i < children.length; i += 1) {
          for (let j = i + 1; j < children.length; j += 1) {
            const a = children[i];
            const b = children[j];
            const ra = rects.get(a);
            const rb = rects.get(b);
            const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (ox > 2 && oy > 2) {
              addDefect('sibling-collision', {
                parent: describeEl(parent),
                elA: describeEl(a),
                elB: describeEl(b),
                overlapX: Math.round(ox * 10) / 10,
                overlapY: Math.round(oy * 10) / 10,
              });
            }
          }
        }
      }

      return defects;
    },
    { ctxLabel, lang, dir, palette, checkHeaderRtl, checkDigits, isModal }
  );
}

async function checkFloatingCartClearance(page, ctxLabel) {
  // Ensure at least one item is in cart
  const cartPill = page.locator('[data-testid="express-floating-cart-pill"]');
  if ((await cartPill.count()) === 0) {
    const addBtn = page.locator('.ax-prod-card .stepper-pill').first();
    await addBtn.click();
    await cartPill.waitFor({ state: 'visible', timeout: 5000 });
  }

  // Scroll to bottom so last product card is scrolled as far up as possible above sticky cart dock
  await page.evaluate(() => {
    const phoneVp = document.querySelector('.ax-phone-viewport');
    if (phoneVp) {
      phoneVp.scrollTop = phoneVp.scrollHeight;
    } else {
      window.scrollTo(0, document.documentElement.scrollHeight);
    }
  });
  await page.waitForTimeout(150);

  return page.evaluate(({ ctxLabel }) => {
    const defects = [];
    const vw = window.innerWidth;
    const pill = document.querySelector('[data-testid="express-floating-cart-pill"]');
    const dock = document.querySelector('.ax-sticky-cart-dock');
    if (!pill || !dock) {
      defects.push({ context: ctxLabel, kind: 'floating-cart-missing' });
      return defects;
    }
    const pr = pill.getBoundingClientRect();
    if (pr.left < 7.5 || pr.right > vw - 7.5) {
      defects.push({
        context: ctxLabel,
        kind: 'floating-cart-horizontal-bounds',
        left: Math.round(pr.left * 10) / 10,
        right: Math.round(pr.right * 10) / 10,
        innerWidth: vw,
      });
    }

    const prods = Array.from(document.querySelectorAll('[data-testid^="express-product-"]'));
    if (prods.length > 0) {
      const lastProd = prods[prods.length - 1];
      const lr = lastProd.getBoundingClientRect();
      const dr = dock.getBoundingClientRect();
      // Last product card bottom must sit at or above the floating cart dock top (allow 2px tolerance)
      if (lr.bottom > dr.top + 2) {
        defects.push({
          context: ctxLabel,
          kind: 'floating-cart-covers-last-product',
          lastProdBottom: Math.round(lr.bottom * 10) / 10,
          dockTop: Math.round(dr.top * 10) / 10,
          coveredPx: Math.round((lr.bottom - dr.top) * 10) / 10,
        });
      }
    }
    return defects;
  }, { ctxLabel });
}

async function applyPreferences(page, { lang, palette, workspace, mobileFrame = false }) {
  await page.evaluate(
    ({ lang, palette, workspace, mobileFrame }) => {
      window.localStorage.setItem('ashna_pref_lang', lang);
      window.localStorage.setItem('ashna_pref_palette', palette);
      window.localStorage.setItem('ashna_pref_workspace', workspace);
      window.localStorage.setItem('ashna_pref_mobile_frame', mobileFrame ? 'true' : 'false');
    },
    { lang, palette, workspace, mobileFrame }
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.ecosystem-bar', { timeout: 10000 });
}

async function switchWorkspaceTab(page, wsIndex) {
  const tab = page.locator('nav.workspace-tabs button.workspace-tab').nth(wsIndex);
  await tab.click();
  await page.waitForTimeout(180);
}

async function main() {
  const server = startUvicorn();
  const allDefects = [];
  const consoleErrors = [];
  const pageErrors = [];
  const stats = {
    viewportsTested: 0,
    matrixCells: 0,
    workspaceSweeps: 0,
    modalSweeps: 0,
    screenshotsSaved: 0,
  };

  let browser;
  try {
    await waitForHealth();
    browser = await chromium.launch({
      executablePath: '/usr/bin/google-chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    // Initial load + switch to Operator so Cloud/POS/Courier/Express are all accessible
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('select[aria-label]', { timeout: 10000 });

    // Select operator@ashna.af via persona selector
    const personaSelect = page.locator('.shell-controls select.shell-select').last();
    await personaSelect.selectOption('operator@ashna.af');
    await page.waitForTimeout(300);

    // =========================================================================
    // PART A: Full 5 Viewports x 4 Languages x 2 Palettes Sweep across Workspaces & POS Tabs
    // =========================================================================
    for (const vp of VIEWPORTS) {
      stats.viewportsTested += 1;
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const palette of PALETTES) {
        for (const langObj of LANGUAGES) {
          stats.matrixCells += 1;
          const cellTag = `${vp.name} | ${langObj.code}(${langObj.dir}) | ${palette}`;

          // Apply lang + palette + express workspace
          await applyPreferences(page, {
            lang: langObj.code,
            palette,
            workspace: 'express',
            mobileFrame: false,
          });
          await page.waitForSelector('[data-testid="express-workspace"]', { timeout: 8000 });
          await page.waitForSelector('[data-testid^="express-product-"]', { timeout: 8000 });

          // 1. Express Workspace
          stats.workspaceSweeps += 1;
          allDefects.push(
            ...(await auditGeometry(page, `${cellTag} | Express`, {
              lang: langObj.code,
              dir: langObj.dir,
              palette,
              checkDigits: true,
            }))
          );

          // Floating cart clearance on 360x780 & 390x844
          if (vp.width <= 390) {
            allDefects.push(
              ...(await checkFloatingCartClearance(page, `${cellTag} | Express FloatingCart`))
            );
            // Screenshot for 390x844 fa cart clearance
            if (vp.name === '390x844' && langObj.code === 'fa' && palette === 'ashna-pomegranate') {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '05_390x844_fa_rtl_cart_clearance.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            }
            // Scroll back to top after clearance check
            await page.evaluate(() => window.scrollTo(0, 0));
          }

          // Save key Express screenshots
          if (palette === 'ashna-pomegranate') {
            if (vp.name === '360x780' && langObj.code === 'fa') {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '01_360x780_fa_rtl_express.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            } else if (vp.name === '360x780' && langObj.code === 'ru') {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '02_360x780_ru_ltr_express.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            } else if (vp.name === '390x844' && langObj.code === 'ps') {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '03_390x844_ps_rtl_express.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            } else if (vp.name === '390x844' && langObj.code === 'ru') {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '04_390x844_ru_ltr_express.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            }
          }

          // 2. POS Workspace (all 5 tabs)
          await switchWorkspaceTab(page, 1);
          await page.waitForSelector('nav.pos-tabs', { timeout: 6000 });
          const posTabNames = ['register', 'express_pick', 'pharmacy', 'nasiya', 'transfers'];
          for (let ti = 0; ti < posTabNames.length; ti += 1) {
            const tabBtn = page.locator('nav.pos-tabs button').nth(ti);
            await tabBtn.click();
            await page.waitForTimeout(180);
            stats.workspaceSweeps += 1;
            allDefects.push(
              ...(await auditGeometry(page, `${cellTag} | POS:${posTabNames[ti]}`, {
                lang: langObj.code,
                dir: langObj.dir,
                palette,
                checkDigits: ti === 0,
              }))
            );

            if (
              ti === 0 &&
              vp.name === '1024x768' &&
              langObj.code === 'fa' &&
              palette === 'ashna-pomegranate'
            ) {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '06_1024x768_fa_rtl_pos_register.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            }
            if (
              ti === 2 &&
              vp.name === '768x1024' &&
              langObj.code === 'en' &&
              palette === 'samokat-coral'
            ) {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '11_768x1024_en_samokat_coral_pos_pharmacy.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            }
          }

          // 3. Courier Workspace
          await switchWorkspaceTab(page, 2);
          await page.waitForTimeout(200);
          stats.workspaceSweeps += 1;
          allDefects.push(
            ...(await auditGeometry(page, `${cellTag} | Courier`, {
              lang: langObj.code,
              dir: langObj.dir,
              palette,
            }))
          );

          // 4. Cloud Workspace (all 4 tabs on desktop/tablet + overview on all)
          await switchWorkspaceTab(page, 3);
          await page.waitForTimeout(250);
          const cloudTabs = ['overview', 'scanners', 'audit', 'tax'];
          for (let ci = 0; ci < cloudTabs.length; ci += 1) {
            const cBtn = page.locator('.main-stage .pos-tabs button').nth(ci);
            if ((await cBtn.count()) > 0) {
              await cBtn.click();
              await page.waitForTimeout(160);
            }
            stats.workspaceSweeps += 1;
            allDefects.push(
              ...(await auditGeometry(page, `${cellTag} | Cloud:${cloudTabs[ci]}`, {
                lang: langObj.code,
                dir: langObj.dir,
                palette,
                checkDigits: ci === 0,
              }))
            );
            if (
              ci === 0 &&
              vp.name === '1440x900' &&
              langObj.code === 'fa' &&
              palette === 'ashna-pomegranate'
            ) {
              await page.screenshot({
                path: path.join(ARTIFACTS_DIR, '08_1440x900_fa_rtl_cloud.png'),
                fullPage: false,
              });
              stats.screenshotsSaved += 1;
            }
          }
        }
      }
    }

    // =========================================================================
    // PART B: Desktop 1440x900 Express Figma Phone Bezel Showcase (RU + FA)
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const langObj of [LANGUAGES[0], LANGUAGES[1]]) {
      await applyPreferences(page, {
        lang: langObj.code,
        palette: 'ashna-pomegranate',
        workspace: 'express',
        mobileFrame: true,
      });
      await page.waitForSelector('[data-testid="express-phone-bezel"]', { timeout: 8000 });
      stats.workspaceSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `1440x900 | ${langObj.code} | Express-Figma-Bezel`, {
          lang: langObj.code,
          dir: langObj.dir,
          palette: 'ashna-pomegranate',
          checkDigits: true,
        }))
      );
      if (langObj.code === 'ru') {
        await page.screenshot({
          path: path.join(ARTIFACTS_DIR, '07_1440x900_ru_express_figma_bezel.png'),
          fullPage: false,
        });
        stats.screenshotsSaved += 1;
      }
    }

    // =========================================================================
    // PART C: All 6 Modals across Key Viewports & Languages (LTR + RTL)
    // =========================================================================
    const modalCases = [
      { vp: VIEWPORTS[0], lang: LANGUAGES[1], palette: 'ashna-pomegranate' }, // 360x780 fa RTL
      { vp: VIEWPORTS[0], lang: LANGUAGES[0], palette: 'samokat-coral' },     // 360x780 ru LTR
      { vp: VIEWPORTS[1], lang: LANGUAGES[2], palette: 'ashna-pomegranate' }, // 390x844 ps RTL
      { vp: VIEWPORTS[3], lang: LANGUAGES[1], palette: 'ashna-pomegranate' }, // 1024x768 fa RTL
      { vp: VIEWPORTS[4], lang: LANGUAGES[3], palette: 'samokat-coral' },     // 1440x900 en LTR
    ];

    for (const mc of modalCases) {
      await page.setViewportSize({ width: mc.vp.width, height: mc.vp.height });
      const tag = `${mc.vp.name} | ${mc.lang.code}(${mc.lang.dir}) | ${mc.palette}`;

      await applyPreferences(page, {
        lang: mc.lang.code,
        palette: mc.palette,
        workspace: 'express',
        mobileFrame: false,
      });
      await page.waitForSelector('[data-testid^="express-product-"]', { timeout: 8000 });

      // 1. ProductSheet
      await page.locator('[data-testid^="express-product-"] .ax-prod-body').first().click();
      await page.waitForSelector('[data-testid="express-product-sheet"]', { timeout: 5000 });
      stats.modalSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `${tag} | Modal:ProductSheet`, {
          lang: mc.lang.code,
          dir: mc.lang.dir,
          palette: mc.palette,
          checkHeaderRtl: false,
          isModal: true,
        }))
      );
      await page.locator('.modal-close').click();
      await page.waitForTimeout(120);

      // 2. KabulAddressModal
      await page.locator('[data-testid="express-address-trigger"]').click();
      await page.waitForSelector('[data-testid="express-address-modal"]', { timeout: 5000 });
      stats.modalSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `${tag} | Modal:KabulAddressModal`, {
          lang: mc.lang.code,
          dir: mc.lang.dir,
          palette: mc.palette,
          checkHeaderRtl: false,
          isModal: true,
        }))
      );
      await page.locator('.modal-close').click();
      await page.waitForTimeout(120);

      // 3. CartCheckoutDrawer (Cart + Checkout modes)
      if ((await page.locator('[data-testid="express-floating-cart-pill"]').count()) === 0) {
        await page.locator('.ax-prod-card .stepper-pill').first().click();
      }
      await page.locator('[data-testid="express-floating-cart-pill"]').click();
      await page.waitForSelector('[data-testid="express-cart-view"]', { timeout: 5000 });
      stats.modalSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `${tag} | Modal:CartDrawer`, {
          lang: mc.lang.code,
          dir: mc.lang.dir,
          palette: mc.palette,
          checkHeaderRtl: false,
          isModal: true,
        }))
      );
      await page.locator('[data-testid="express-to-checkout-btn"]').click();
      await page.waitForSelector('[data-testid="express-checkout-view"]', { timeout: 5000 });
      stats.modalSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `${tag} | Modal:CheckoutDrawer`, {
          lang: mc.lang.code,
          dir: mc.lang.dir,
          palette: mc.palette,
          checkHeaderRtl: false,
          isModal: true,
        }))
      );
      if (mc.vp.name === '360x780' && mc.lang.code === 'fa') {
        await page.screenshot({
          path: path.join(ARTIFACTS_DIR, '09_360x780_fa_rtl_checkout_modal.png'),
          fullPage: false,
        });
        stats.screenshotsSaved += 1;
      }
      await page.locator('.modal-close').click();
      await page.waitForTimeout(120);

      // 4. OrderTrackerView (if active order banner exists)
      const orderBanner = page.locator('[data-testid="express-active-order-banner"]');
      if ((await orderBanner.count()) > 0) {
        await orderBanner.click();
        await page.waitForSelector('[data-testid="express-order-tracker"]', { timeout: 5000 });
        stats.modalSweeps += 1;
        allDefects.push(
          ...(await auditGeometry(page, `${tag} | Modal:OrderTrackerView`, {
            lang: mc.lang.code,
            dir: mc.lang.dir,
            palette: mc.palette,
            checkHeaderRtl: false,
            isModal: true,
          }))
        );
        await page.locator('.modal-close').click();
        await page.waitForTimeout(120);
      }

      // 5. UssdModal
      await page.locator('[data-testid="express-ussd-btn"]').click();
      await page.waitForSelector('[data-testid="express-ussd-modal"]', { timeout: 5000 });
      stats.modalSweeps += 1;
      allDefects.push(
        ...(await auditGeometry(page, `${tag} | Modal:UssdModal`, {
          lang: mc.lang.code,
          dir: mc.lang.dir,
          palette: mc.palette,
          checkHeaderRtl: false,
          isModal: true,
        }))
      );
      await page.locator('.modal-close').click();
      await page.waitForTimeout(120);

      // 6. ThermalReceiptModal (POS -> Register -> click recent receipt button)
      await switchWorkspaceTab(page, 1);
      await page.waitForSelector('nav.pos-tabs', { timeout: 5000 });
      await page.locator('nav.pos-tabs button').nth(0).click();
      await page.waitForTimeout(200);
      const receiptBtn = page.locator('main.main-stage .card button:has-text("🧾")').first();
      if ((await receiptBtn.count()) > 0) {
        await receiptBtn.click();
        await page.waitForSelector('.thermal-receipt', { timeout: 5000 });
        stats.modalSweeps += 1;
        allDefects.push(
          ...(await auditGeometry(page, `${tag} | Modal:ThermalReceiptModal`, {
            lang: mc.lang.code,
            dir: mc.lang.dir,
            palette: mc.palette,
            checkHeaderRtl: false,
            isModal: true,
          }))
        );
        if (mc.vp.name === '390x844' && mc.lang.code === 'ps') {
          await page.screenshot({
            path: path.join(ARTIFACTS_DIR, '10_390x844_ps_rtl_thermal_receipt.png'),
            fullPage: false,
          });
          stats.screenshotsSaved += 1;
        }
        await page.locator('.modal-close').click();
        await page.waitForTimeout(120);
      }
    }

    const report = {
      stats,
      consoleErrors,
      pageErrors,
      totalDefects: allDefects.length,
      defects: allDefects,
    };
    fs.writeFileSync(
      path.join(ARTIFACTS_DIR, 'geometry_audit_report.json'),
      JSON.stringify(report, null, 2),
      'utf8'
    );

    console.log('=== RTL & Responsive Audit Stats ===');
    console.log(JSON.stringify(stats, null, 2));
    console.log(`Console errors: ${consoleErrors.length}, Page errors: ${pageErrors.length}`);
    console.log(`Total geometry/layout defects: ${allDefects.length}`);

    if (allDefects.length > 0) {
      // Group summary by kind
      const byKind = {};
      for (const d of allDefects) {
        byKind[d.kind] = (byKind[d.kind] || 0) + 1;
      }
      console.log('Defects by kind:', byKind);
      console.log('Sample defects (first 25):');
      for (const d of allDefects.slice(0, 25)) {
        console.log(' -', JSON.stringify(d));
      }
    }

    assert.equal(consoleErrors.length, 0, `Console errors found: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors found: ${pageErrors.join('; ')}`);
    assert.equal(allDefects.length, 0, `Found ${allDefects.length} geometry/layout/RTL defects (see artifacts/playwright/rtl_responsive/geometry_audit_report.json)`);
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
