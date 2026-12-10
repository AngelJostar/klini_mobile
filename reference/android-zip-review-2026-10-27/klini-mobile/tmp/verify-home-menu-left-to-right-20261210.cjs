const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const output = 'test-results/menu-left-to-right-20261210';
const baselinePath = 'test-results/menu-edge-banner-20261208/baseline.json';

async function localRequestsOnly(context) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' && url.port === '8102' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    return route.abort('blockedbyclient');
  });
}

async function captureClosing(page) {
  const closeButton = page.getByTestId('header-panel').getByRole('button', { name: 'Cerrar panel', exact: true });
  await closeButton.evaluate(node => {
    node.addEventListener('click', () => {
      const start = performance.now();
      window.menuClosingMotion = { frames: [], done: false };
      function sample(now) {
        const panel = document.querySelector('[data-testid="header-panel"]');
        if (panel) {
          const rect = panel.getBoundingClientRect();
          window.menuClosingMotion.frames.push({ t: now - start, x: rect.x, y: rect.y, width: rect.width, height: rect.height });
          requestAnimationFrame(sample);
        } else {
          window.menuClosingMotion.elapsedMs = now - start;
          window.menuClosingMotion.done = true;
        }
      }
      requestAnimationFrame(sample);
    }, { once: true });
  });
  await closeButton.click();
  await expect.poll(() => page.evaluate(() => window.menuClosingMotion?.done)).toBe(true);
  return page.evaluate(() => window.menuClosingMotion);
}

async function captureOpening(page, duration = 950) {
  await page.evaluate(duration => {
    document.querySelector('[data-testid="header-menu"]').addEventListener('click', () => {
      const start = performance.now();
      window.menuMotion = { frames: [], done: false };
      function sample(now) {
        const panel = document.querySelector('[data-testid="header-panel"]');
        if (panel) {
          const rect = panel.getBoundingClientRect();
          window.menuMotion.frames.push({ t: now - start, x: rect.x, y: rect.y, width: rect.width, height: rect.height });
        }
        if (now - start < duration) requestAnimationFrame(sample);
        else window.menuMotion.done = true;
      }
      requestAnimationFrame(sample);
    }, { once: true });
  }, duration);
  await page.getByTestId('header-menu').click();
  await expect.poll(() => page.evaluate(() => window.menuMotion?.done)).toBe(true);
  return page.evaluate(() => window.menuMotion.frames);
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const results = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'no-preference', serviceWorkers: 'block' });
      await localRequestsOnly(context);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:8102', { timeout: 90000 });
      await expect(page.getByTestId('header-menu')).toBeVisible();
      const frames = await captureOpening(page);
      expect(frames.length).toBeGreaterThan(10);
      expect(frames[0].x).toBeLessThan(-width + 50);
      expect(frames.at(-1).x).toBeCloseTo(0, 0);
      expect(frames.at(-1).width).toBe(Math.min(326, width - 48) + 24);
      expect(Math.max(...frames.map(f => f.y)) - Math.min(...frames.map(f => f.y))).toBeLessThan(1);
      for (let index = 1; index < frames.length; index++) expect(frames[index].x).toBeGreaterThanOrEqual(frames[index - 1].x - .5);
      const settledAt = frames.find(f => Math.abs(f.x) < .5)?.t;
      expect(settledAt).toBeGreaterThan(450);
      expect(settledAt).toBeLessThan(900);
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8')).find(item => item.width === width).targets;
      const panelBox = await page.getByTestId('header-panel').boundingBox();
      expect(panelBox.x + panelBox.width).toBeCloseTo(baseline.panel.x + baseline.panel.width, 1);
      expect(panelBox.y).toBeCloseTo(baseline.panel.y, 1);
      expect(panelBox.height).toBeCloseTo(baseline.panel.height, 1);
      for (const [key, id] of [['wallet', 'nav-wallet'], ['interactions', 'menu-interactions'], ['pharmacy', 'nav-pharmacy']]) {
        const rect = await page.getByTestId(id).boundingBox();
        for (const dimension of ['x', 'y', 'width', 'height']) expect(rect[dimension]).toBeCloseTo(baseline[key][dimension], 1);
      }
      const radii = await page.getByTestId('header-panel').evaluate(node => {
        const style = getComputedStyle(node);
        return { topLeft: style.borderTopLeftRadius, bottomLeft: style.borderBottomLeftRadius, topRight: style.borderTopRightRadius, bottomRight: style.borderBottomRightRadius };
      });
      expect(radii).toEqual({ topLeft: '0px', bottomLeft: '0px', topRight: '23px', bottomRight: '23px' });
      await page.mouse.click(5, panelBox.y + 20);
      await expect(page.getByTestId('header-panel')).toBeVisible();
      await page.screenshot({ path: `${output}/menu-${width}.png` });
      await page.getByTestId('menu-interactions').click();
      await expect(page.getByTestId('nav-messages')).toBeVisible();
      await page.getByTestId('menu-interactions').click();
      await expect(page.getByTestId('nav-messages')).toHaveCount(0);
      const closing = await captureClosing(page);
      expect(closing.frames.length).toBeGreaterThan(5);
      expect(closing.frames.at(-1).x).toBeLessThan(-width + 50);
      for (let index = 1; index < closing.frames.length; index++) expect(closing.frames[index].x).toBeLessThanOrEqual(closing.frames[index - 1].x + .5);
      expect(closing.elapsedMs).toBeGreaterThan(250);
      expect(closing.elapsedMs).toBeLessThan(650);
      await expect(page.getByTestId('header-panel')).toHaveCount(0);
      await page.getByTestId('header-menu').click();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('header-panel')).toHaveCount(0);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('dismiss-header-panel').click({ position: { x: width - 4, y: 20 } });
      await expect(page.getByTestId('header-panel')).toHaveCount(0);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-popup')).toBeVisible();
      await expect(page.getByTestId('header-panel')).toHaveCount(0);
      await page.getByTestId('pharmacy-close').click();
      const questionField = page.getByTestId('home-search');
      const aiEnabled = (await questionField.getAttribute('aria-label')).includes('Pregunta');
      await questionField.fill('zzzzzzzzzz');
      await expect(questionField).toHaveValue('zzzzzzzzzz');
      if (aiEnabled) await expect(page.getByTestId('header-panel')).toHaveCount(0);
      else {
        await expect(page.getByText('No encontramos resultados', { exact: true })).toBeVisible();
        await expect(page.getByTestId('header-panel')).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('header-panel')).toHaveCount(0);
      expect(errors).toEqual([]);
      results.push({ width, reducedMotion: false, settledAt, frames, closing, radii, direction: 'left-to-right', exitsLeft: true, flushLeft: true, contentAndRightEdgeUnchanged: true, blankExtensionDoesNotDismiss: true, questionFieldPreserved: true, aiEnabled, closeAndReopen: true, errors });
      await context.close();

      const reducedContext = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await localRequestsOnly(reducedContext);
      const reducedPage = await reducedContext.newPage();
      await reducedPage.goto('http://127.0.0.1:8102', { timeout: 90000 });
      await expect(reducedPage.getByTestId('header-menu')).toBeVisible();
      const reducedFrames = await captureOpening(reducedPage, 120);
      expect(reducedFrames.length).toBeGreaterThan(0);
      expect(reducedFrames.every(frame => Math.abs(frame.x) < .5)).toBe(true);
      await reducedPage.keyboard.press('Escape');
      await expect(reducedPage.getByTestId('header-panel')).toHaveCount(0);
      results.push({ width, reducedMotion: true, immediate: true, frames: reducedFrames });
      await reducedContext.close();
    }
    fs.writeFileSync(`${output}/result.json`, JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results.map(({ frames, closing, ...rest }) => ({ ...rest, sampledFrames: frames.length, ...(closing ? { closingDurationMs: closing.elapsedMs, closingSampledFrames: closing.frames.length } : {}) }))));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
