const { chromium } = require('@playwright/test');
const fs = require('node:fs/promises');

(async () => {
  const svg = await fs.readFile('assets/public-insurance/imss-bienestar-official.svg', 'utf8');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const page = await browser.newPage();
    const derived = await page.evaluate(async svgText => {
      const parser = new DOMParser();
      const document = parser.parseFromString(svgText, 'image/svg+xml');
      const root = document.documentElement;
      const render = async viewBox => {
        root.setAttribute('viewBox', viewBox.join(' '));
        const encoded = new XMLSerializer().serializeToString(root);
        const image = new Image();
        image.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(encoded)));
        await image.decode();
        const canvas = window.document.createElement('canvas');
        canvas.width = viewBox[2] * 4; canvas.height = viewBox[3] * 4;
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png').split(',')[1];
      };
      return { symbol: await render([0, 0, 58, 52]), wordmark: await render([68, 12, 214, 28]) };
    }, svg);
    await fs.writeFile('assets/public-insurance/imss-bienestar-symbol.png', Buffer.from(derived.symbol, 'base64'));
    await fs.writeFile('assets/public-insurance/imss-bienestar-wordmark.png', Buffer.from(derived.wordmark, 'base64'));
    console.log('Official logo symbol/wordmark split without redrawing paths.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
