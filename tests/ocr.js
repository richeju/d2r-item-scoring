// End-to-end test. Uses the real image, browser canvas, Tesseract worker
// and language data. Run separately because it needs a network connection.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, webkit} = require('playwright');

async function check(browserType) {
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.setInputFiles('#screenshot', path.join(__dirname, 'fixtures/stone-buckle.png'));
    const waitForReading = () => page.waitForFunction(() => {
      const status = document.getElementById('status');
      return status.textContent.includes('terminée') || status.classList.contains('error');
    }, null, {timeout: 95000});
    await waitForReading();
    const editor = page.locator('#ocrInput');
    const text = await editor.inputValue();
    const score = () => page.innerText('#result');
    assert.equal(await score(), '178 pts', (await page.innerText('#status')) + '\n' + text);
    const rows = await page.locator('#detailsTable tbody tr').evaluateAll(rows =>
      Object.fromEntries(rows.map(row => [row.cells[0].textContent,
        Array.from(row.cells).slice(1).map(cell => Number(cell.textContent))])));
    assert.deepEqual(rows, {
      'Score d’attaque': [15,2,30],
      'Défense améliorée': [24,2,48],
      'Force': [2,6,12],
      'Endurance maximale': [8,1,8],
      'Résistance à la foudre': [8,10,80]
    });
    assert.equal(await page.innerText('#otherEffects'), 'Dégâts renvoyés (+1) · Rayon lumineux (+1)');
    await page.click('#magnifier summary');
    assert.ok(await page.locator('#ocrView canvas').isVisible());
    assert.match(await page.locator('#debugLog').textContent(), /Seconde lecture/);
    await page.selectOption('#archetype', 'caster');
    assert.equal(await score(), '124 pts');
    assert.equal(await editor.inputValue(), text);
    await page.selectOption('#archetype', 'melee');
    await editor.fill(text.replace(/\+8 maximum/i, '+6 maximum'));
    assert.equal(await score(), '176 pts');
    await editor.fill(text.replace(/\+15 /, '+16 '));
    assert.equal(await score(), '180 pts');
    // Keep the original pixel grid, with the tooltip occupying only a
    // small part of a larger frame, as on a full-screen capture.
    const embedded = await page.locator('#preview').evaluate(img => {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 850;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#1b191a';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,155,249);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.setInputFiles('#screenshot', {
      name:'frame.png', mimeType:'image/png', buffer:Buffer.from(embedded,'base64')
    });
    await waitForReading();
    assert.equal(await score(), '178 pts');
    assert.equal(await page.innerText('#otherEffects'), 'Dégâts renvoyés (+1) · Rayon lumineux (+1)');
    await editor.fill('+100 to Attack Rating against Demons');
    assert.match(await page.innerText('#scoreNotes'), /cible/);
    await page.click('#resetBtn');
    assert.equal(await page.isVisible('#scoreNotes'), false);
    assert.equal(await score(), '—');
    assert.equal(await page.locator('#ocrView canvas').count(), 0);
    assert.deepEqual(errors, []);
    console.log(browserType.name(), 'OK');
  } finally {
    await browser.close();
  }
}

(async () => {
  await check(chromium);
  await check(webkit);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
