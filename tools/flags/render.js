const { chromium } = require('playwright');   // npm i -g playwright
const fs = require('fs'), path = require('path');
const D = __dirname;
(async () => {
  const data = JSON.parse(fs.readFileSync(path.join(D, 'sources.json'), 'utf8'));
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('about:blank');
  // 96×72 oyunda kullanılan boy; diğeri yalnızca karşılaştırma için
  for (const [TW, TH, COLS] of [[96, 72, 20], [128, 96, 20]]) {
    const png = await p.evaluate(async ({ data, TW, TH, COLS }) => {
      const n = data.order.length, rows = Math.ceil(n / COLS);
      const cv = document.createElement('canvas');
      cv.width = COLS * TW; cv.height = rows * TH;
      const cx = cv.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      let failed = [];
      for (let i = 0; i < n; i++) {
        const code = data.order[i];
        const img = await new Promise(res => { const im = new Image();
          im.onload = () => res(im); im.onerror = () => res(null); im.src = data.src[code]; });
        if (!img) { failed.push(code); continue; }
        cx.drawImage(img, (i % COLS) * TW, Math.floor(i / COLS) * TH, TW, TH);
      }
      return { url: cv.toDataURL('image/png'), rows, w: cv.width, h: cv.height, failed };
    }, { data, TW, TH, COLS });
    const buf = Buffer.from(png.url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(D, `sheet-${TW}.png`), buf);
    console.log(`${TW}x${TH} grid ${COLS}x${png.rows} = ${png.w}x${png.h} | png ${(buf.length/1024)|0} KB | hata: ${png.failed.join(',')||'yok'}`);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
