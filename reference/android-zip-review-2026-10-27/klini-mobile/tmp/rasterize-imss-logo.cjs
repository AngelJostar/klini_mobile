const { chromium } = require('@playwright/test');
const fs = require('node:fs/promises');
(async () => {
  const svg = await fs.readFile('assets/public-insurance/imss-bienestar-official.svg', 'utf8');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const page = await browser.newPage();
    const png = await page.evaluate(async svgText => {
      const image = new Image(); image.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText)));
      await image.decode(); const canvas = document.createElement('canvas'); canvas.width = 1128; canvas.height = 288;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0, 1128, 288); return canvas.toDataURL('image/png').split(',')[1];
    }, svg);
    await fs.writeFile('assets/public-insurance/imss-bienestar-official.png', Buffer.from(png, 'base64'));
    const preview = await page.evaluate(async svgText => {
      const image = new Image(); image.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText)));
      await image.decode(); const canvas = document.createElement('canvas'); canvas.width = 564; canvas.height = 144;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image,0,0,564,144); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#005C56'; ctx.fillRect(0,0,564,144); return canvas.toDataURL('image/png').split(',')[1];
    }, svg);
    await fs.writeFile('tmp/imss-bienestar-logo-preview.png', Buffer.from(preview,'base64'));
    console.log('Official SVG rasterized locally to transparent PNG1128×288.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error.message);process.exitCode=1;});
