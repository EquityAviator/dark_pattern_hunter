/**
 * Dark Pattern Dataset Collector — DPH-native
 * ============================================
 * Runs the new stack end-to-end on a headless Playwright browser:
 *
 *   @darkpatternhunter/inference    → VLM detection (provider factory, dataset
 *                                     prompt variant, sanitization, rate limiting,
 *                                     bbox validation + 0-1000 heuristics)
 *   @darkpatternhunter/domain       → the 18-category taxonomy (single source of truth)
 *   @darkpatternhunter/configuration→ env resolution with legacy fallback
 *
 * No Midscene agent, no bridge mode, no visualizer report.
 *
 * Produces:
 *   - JSON dataset entry  →  dataset-collector/data/verified/<id>.json
 *
 * Usage:
 *   node scripts/collect-dark-patterns.mjs [URL] [--show-browser]
 *
 * Examples:
 *   node scripts/collect-dark-patterns.mjs https://www.daraz.pk
 *   node scripts/collect-dark-patterns.mjs https://www.telemart.pk --show-browser
 */

// Load env vars from .env.bridge (legacy name kept for user convenience) or .env.
// fileURLToPath (not URL.pathname) so Windows paths resolve to `C:\...`.
// Node >= 20.12 has a built-in loader; older Node falls back to `dotenv`.
{
  const { fileURLToPath: toPath } = await import('node:url');
  const { existsSync } = await import('node:fs');
  for (const envFile of ['../.env.bridge', '../.env']) {
    const envPath = toPath(new URL(envFile, import.meta.url));
    if (!existsSync(envPath)) continue;
    try {
      if (typeof process.loadEnvFile === 'function') {
        process.loadEnvFile(envPath);
      } else {
        const { config } = await import('dotenv');
        config({ path: envPath });
      }
    } catch (err) {
      console.warn(`⚠ Could not load ${envPath}: ${err?.message ?? err}`);
    }
  }
}

const { chromium } = await import('playwright');
const {
  createInferenceService,
} = await import('@darkpatternhunter/inference');
const {
  getEnvValue,
  getEnvNumber,
  DPH_ENV_VARS,
} = await import('@darkpatternhunter/configuration');
const {
  DARK_PATTERN_TAXONOMY,
  TAXONOMY_ENTRIES,
} = await import('@darkpatternhunter/domain');
const { default: fs } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── AI Configuration (DPH env vars, legacy MIDSCENE_* fallback built-in) ────
function buildModelConfig() {
  const provider = getEnvValue(DPH_ENV_VARS.AI_PROVIDER) || 'openai';
  const modelName = getEnvValue(DPH_ENV_VARS.DETECTION_MODEL) || 'gpt-4o';
  const apiKey = getEnvValue(DPH_ENV_VARS.AI_API_KEY);
  const baseUrl = getEnvValue(DPH_ENV_VARS.AI_BASE_URL);
  const vlMode = getEnvValue(DPH_ENV_VARS.VL_MODE);

  if (!apiKey && !['lmstudio', 'ui-tars', 'vllm'].includes(provider)) {
    console.error(
      '\n❌ No API key found. Set DPH_AI_API_KEY (or OPENAI_API_KEY) in .env.bridge and retry.\n',
    );
    process.exit(1);
  }

  return {
    provider,
    modelName,
    ...(baseUrl ? { baseUrl } : {}),
    ...(apiKey ? { apiKey } : {}),
    ...(vlMode ? { vlMode } : {}),
    maxTokens: getEnvNumber(DPH_ENV_VARS.MAX_TOKENS, 2048),
    temperature: provider === 'ui-tars' ? 0 : 0.1,
    supportsImages: true,
  };
}

function isImageSupportError(error) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('failed to process image') ||
    msg.includes('does not support image') ||
    msg.includes('image_url') ||
    msg.includes('multimodal') ||
    msg.includes('vision')
  );
}

// ── Page helpers (plain Playwright — no AI-driven automation) ───────────────
async function dismissPopups(page) {
  const dismissed = [];
  const selectors = [
    'button:has-text("Accept")',
    'button:has-text("Accept All")',
    'button:has-text("Got it")',
    'button:has-text("Close")',
    'button:has-text("No thanks")',
    'button:has-text("Dismiss")',
    '[aria-label="Close"]',
    '.popup-close',
    '.modal-close',
  ];
  for (const sel of selectors) {
    try {
      const el = page.locator(sel).first();
      if (await el.isVisible({ timeout: 300 })) {
        await el.click({ timeout: 1000 });
        await page.waitForTimeout(400);
        dismissed.push(sel);
      }
    } catch {}
  }
  return dismissed;
}

async function grabDom(page, maxChars = 6000) {
  return page
    .evaluate(
      (n) => (document.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').slice(0, n),
      maxChars,
    )
    .catch(() => '');
}

// ── Main collector ────────────────────────────────────────────────────────────
async function collectDarkPatterns(url, { headless = true } = {}) {
  const entryId = `dp_${Date.now()}`;
  const agentSteps = [];
  const collected = [];

  const modelConfig = buildModelConfig();
  const service = createInferenceService(modelConfig);
  const maxViewports = getEnvNumber(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS, 6);

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  DPH DARK PATTERN COLLECTOR (new stack)`);
  console.log(`  URL    : ${url}`);
  console.log(`  Model  : ${modelConfig.provider}/${modelConfig.modelName}`);
  console.log(`  Browser: ${headless ? 'headless' : 'visible'}`);
  console.log(`${'═'.repeat(60)}\n`);

  const browser = await chromium.launch({ headless });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  let usedVision = true;

  const detectViewport = async (viewportIndex) => {
    const dom = await grabDom(page);
    const scrollY = await page.evaluate(() => window.scrollY).catch(() => 0);
    let screenshot = '';
    if (usedVision) {
      try {
        const buf = await page.screenshot({ type: 'jpeg', quality: 80 });
        screenshot = buf.toString('base64');
      } catch {
        screenshot = '';
      }
    }
    try {
      const response = await service.detect({
        screenshot,
        dom,
        url,
        viewportIndex,
        imageWidth: 1280,
        imageHeight: 900,
        language: 'english',
        promptVariant: screenshot ? 'dataset' : 'dom-only',
        // The dataset prompt asks for [x, y, width, height] in image pixels.
        bboxSpace: screenshot ? 'pixelXYWH' : 'auto',
        taxonomy: TAXONOMY_ENTRIES,
        scanSessionId: entryId,
        modelConfig,
      });
      return response.detections.map((vd) => ({
        category: vd.category,
        bbox: vd.hasBbox
          ? [vd.bbox.x, vd.bbox.y, vd.bbox.width, vd.bbox.height]
          : [0, 0, 0, 0],
        confidence: vd.confidence,
        evidence: vd.evidence,
        severity: vd.severity,
        location: vd.location,
        description: vd.description,
        viewportIndex,
        scrollY,
        foundVia: 'dph-inference',
      }));
    } catch (err) {
      if (usedVision && screenshot && isImageSupportError(err)) {
        console.log('   ⚠ Model rejected images — switching to DOM-only analysis');
        usedVision = false;
        return detectViewport(viewportIndex);
      }
      console.log(`   ⚠ detect failed (viewport ${viewportIndex}): ${err?.message}`);
      return [];
    }
  };

  try {
    // STEP 1 — Navigate
    console.log('→ Step 1: Navigate');
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForTimeout(2000);
    agentSteps.push('navigate');

    // STEP 2 — Dismiss popups (heuristic clicks)
    console.log('→ Step 2: Dismiss popups');
    const dismissed = await dismissPopups(page);
    agentSteps.push(`dismiss-popups: ${dismissed.length ? dismissed.join(', ') : 'none'}`);

    // STEP 3 — Viewport scan with scroll
    console.log('→ Step 3: Viewport scan (screenshot + DOM per viewport)');
    const pageHeight = await page.evaluate(() => document.body.scrollHeight);
    const viewportHeight = 900;
    const steps = Math.min(Math.ceil(pageHeight / (viewportHeight * 0.7)), maxViewports);

    for (let i = 0; i < steps; i++) {
      const found = await detectViewport(i);
      if (found.length) {
        collected.push(...found);
        console.log(`   Viewport ${i}: +${found.length} patterns`);
      }
      if (i < steps - 1) {
        await page.evaluate((y) => window.scrollBy(0, y), Math.floor(viewportHeight * 0.7));
        await page.waitForTimeout(800);
      }
    }
    agentSteps.push(`viewport-scan: ${steps} viewports`);

    // STEP 4 — Interactions: expand "see more"-style elements, re-scan
    console.log('→ Step 4: Interactions (expand / dropdown)');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    const expandSelectors = [
      'button:has-text("See More")',
      'button:has-text("Show More")',
      'button:has-text("View Details")',
      'a:has-text("See more")',
      'button:has-text("Options")',
    ];
    let interactions = 0;
    for (const sel of expandSelectors) {
      if (interactions >= 3) break;
      try {
        const el = page.locator(sel).first();
        if (await el.isVisible({ timeout: 300 })) {
          await el.click({ timeout: 1000 });
          await page.waitForTimeout(1000);
          const found = await detectViewport(steps + interactions);
          if (found.length) {
            collected.push(...found);
            console.log(`   ${sel}: +${found.length} patterns`);
          }
          interactions++;
          agentSteps.push(`interact: ${sel}`);
        }
      } catch {}
    }

    // STEP 5 — Dedupe + normalize
    console.log('→ Step 5: Dedupe');
    const seen = new Set();
    const deduped = collected.filter((p) => {
      const validCat = DARK_PATTERN_TAXONOMY.find(
        (t) => t.toLowerCase() === p.category?.toLowerCase(),
      );
      if (!validCat) return false;
      if ((p.confidence ?? 0) < 0.7) return false;
      const key = `${validCat}::${(p.evidence ?? '').substring(0, 60)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      p.category = validCat;
      return true;
    });
    console.log(`   Deduped: ${collected.length} → ${deduped.length} unique patterns`);
    agentSteps.push(`dedupe: ${deduped.length} patterns`);

    // STEP 6 — Save dataset entry
    const entry = {
      id: entryId,
      url,
      timestamp: new Date().toISOString(),
      model: `${modelConfig.provider}/${modelConfig.modelName}`,
      usedVision,
      patterns: deduped,
      agentSteps,
      reportFile: null,
    };

    const dataDir = path.resolve(__dirname, '../dataset-collector/data/verified');
    fs.mkdirSync(dataDir, { recursive: true });
    const outPath = path.join(dataDir, `${entryId}.json`);
    fs.writeFileSync(outPath, JSON.stringify(entry, null, 2));
    console.log(`\n✔  Dataset entry saved → ${outPath}`);

    return entry;
  } finally {
    await browser.close();
  }
}

// ── Summary printer ───────────────────────────────────────────────────────────
function printSummary(entry) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log('  FINAL RESULTS');
  console.log(`${'═'.repeat(60)}`);
  console.log(`  URL        : ${entry.url}`);
  console.log(`  Patterns   : ${entry.patterns.length}`);
  console.log(`  Agent steps: ${entry.agentSteps.join(' → ')}`);

  if (entry.patterns.length > 0) {
    console.log('\n  Detections:');
    for (const p of entry.patterns) {
      const box = p.bbox.every((v) => v === 0) ? '(no bbox)' : `[${p.bbox.join(',')}]`;
      console.log(
        `    [${String(p.severity).toUpperCase().padEnd(8)}] ${p.category.padEnd(30)} conf=${p.confidence.toFixed(2)}  ${box}`,
      );
      console.log(`               "${(p.evidence ?? '').substring(0, 80)}"`);
    }
  } else {
    console.log('\n  No dark patterns detected above 0.70 confidence.');
  }
  console.log(`${'═'.repeat(60)}\n`);
}

// ── CLI ───────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const targetUrl = args.find((a) => !a.startsWith('--')) ?? 'https://www.daraz.pk';
const showBrowser = args.includes('--show-browser');

collectDarkPatterns(targetUrl, { headless: !showBrowser })
  .then((entry) => {
    printSummary(entry);
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Fatal:', err.message);
    process.exit(1);
  });
