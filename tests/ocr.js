// End-to-end test. Uses the real image, browser canvas, Tesseract worker
// and language data. Run separately because it needs a network connection.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, webkit} = require('playwright');

// Exercise the complete image path without publishing a browser screenshot.
async function bonusImage(page, lines, header = []) {
  const data = await page.evaluate(({lines,header}) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = (lines.length+header.length)*52+56;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font = '32px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    header.forEach((s,i) => ctx.fillText(s,450,54+i*52));
    ctx.fillStyle = '#8c8cff';
    lines.forEach((s,i) => ctx.fillText(s,450,54+(i+header.length)*52));
    return canvas.toDataURL('image/png').split(',')[1];
  }, {lines,header});
  return {name:'bonuses.png', mimeType:'image/png', buffer:Buffer.from(data,'base64')};
}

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
    assert.equal(await score(), '7 / 100', (await page.innerText('#status')) + '\n' + text);
    const rows = await page.locator('#detailsTable tbody tr').evaluateAll(rows =>
      Object.fromEntries(rows.map(row => [row.cells[0].firstElementChild.textContent,
        Array.from(row.cells).slice(1).map(cell => cell.textContent)])));
    assert.deepEqual(rows, {
      'Score d’attaque': ['15','13','1,3'],
      'Défense améliorée': ['24 %','4','0,5'],
      'Force': ['2','23','1,5'],
      'Endurance maximale': ['8','1','0,1'],
      'Résistance à la foudre': ['8 %','34','3,6']
    });
    const beltEffects = ['Dégâts renvoyés (+1)', 'Rayon lumineux (+1)'];
    assert.deepEqual(await page.locator('#otherEffects li').allTextContents(), beltEffects);
    await page.click('#magnifier summary');
    assert.ok(await page.locator('#ocrView canvas').isVisible());
    assert.match(await page.locator('#debugLog').textContent(), /Seconde lecture/);
    await page.selectOption('#archetype', 'caster');
    assert.equal(await score(), '5 / 100');
    assert.equal(await editor.inputValue(), text);
    await page.selectOption('#archetype', 'melee');
    await editor.fill(text.replace(/\+8 maximum/i, '+6 maximum'));
    assert.equal(await score(), '7 / 100');
    assert.equal(await page.innerText('[data-key=stamina] td:nth-child(2)'), '6');
    await editor.fill(text.replace(/\+15 /, '+16 '));
    assert.equal(await score(), '7,1 / 100');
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
    assert.equal(await score(), '7 / 100');
    assert.deepEqual(await page.locator('#otherEffects li').allTextContents(), beltEffects);
    await editor.fill('+100 to Attack Rating against Demons');
    assert.match(await page.innerText('#scoreNotes'), /cible/);
    await page.click('#resetBtn');
    assert.equal(await page.isVisible('#scoreNotes'), false);
    assert.equal(await score(), '—');
    assert.equal(await page.locator('#ocrView canvas').count(), 0);

    await page.setInputFiles('#screenshot', await bonusImage(page, [
      '+2 TO THROWING MASTERY', 'HIT CAUSES MONSTER TO FLEE +25%', 'KNOCKBACK',
      '+80% ENHANCED DEFENSE', '+5 TO DEXTERITY', 'MAGIC DAMAGE REDUCED BY 2',
      '+35% DAMAGE TAKEN GOES TO MANA'
    ]));
    await waitForReading();
    assert.equal(await score(), '4,9 / 100');
    assert.match(await page.innerText('#status'), /7 effets reconnus, dont 4 hors barème/);
    assert.equal(await page.locator('#detailsTable tbody tr').count(), 3);
    assert.match(await page.innerText('#detailsTable'), /Maîtrise du lancer/);
    assert.equal(await page.locator('#otherEffects li').count(), 4);
    assert.equal(await page.isVisible('#review'), false);
    await page.selectOption('#archetype','caster');
    assert.equal(await score(), '2,5 / 100');
    await page.selectOption('#archetype','throw');
    assert.equal(await score(),'30,9 / 100');
    await page.selectOption('#archetype','caster');
    const helm = await editor.inputValue();
    // A second pass may recover a missing effect, but it must not change
    // the numbers or silently replace a different effect.
    const comparisons = await page.evaluate(() => {
      const first = readItem('+5 to Dexterity\nKnoxback\nMagic Damage Reduced by 2');
      const full = '+5 to Dexterity\nKnockback\nMagic Damage Reduced by 2';
      const second = readItem(full);
      return [
        preferAlternate(first, second, 3),
        compareReadings(second, first, 3),
        preferAlternate(first, readItem(full.replace('+5', '+6')), 3),
        preferAlternate(first, readItem(full.replace('by 2', 'by 3')), 3),
        preferAlternate(first, second, 2)
      ];
    });
    assert.deepEqual(comparisons, [true,'',false,false,false]);
    await editor.fill(helm.replace(/knockback/i,'KNOXBACK'));
    await page.click('#reviewSummary');
    const button = page.locator('#reviewLines button');
    assert.equal(await button.count(),1);
    assert.equal(await button.innerText(),'KNOXBACK');
    await button.click();
    assert.equal(await editor.evaluate(el => el.value.slice(el.selectionStart,el.selectionEnd)), 'KNOXBACK');
    await page.keyboard.insertText('Knockback');
    assert.equal(await page.isVisible('#review'), false);
    assert.equal(await page.locator('#otherEffects li').count(),4);
    assert.equal(await score(), '2,5 / 100');
    await page.setViewportSize({width:340,height:780});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),340);
    await page.click('#resetBtn');
    assert.equal(await page.isVisible('#unweighted'),false);
    assert.equal(await page.locator('#reviewLines button').count(),0);

    // The local capture exercises the legacy pixel font. The generated
    // image keeps the regression test runnable without the original PNG.
    const axe = [
      '+50 TO ATTACK RATING AGAINST UNDEAD', '175% DAMAGE TO UNDEAD',
      '3% LIFE STOLEN PER HIT', '3% MANA STOLEN PER HIT', 'DAMAGE REDUCED BY 7',
      'MAGIC DAMAGE REDUCED BY 2', '+61% ENHANCED DAMAGE', 'ADDS 3-14 COLD DAMAGE',
      'ADDS 1-8 LIGHTNING DAMAGE', 'ADDS 1-4 FIRE DAMAGE', '+32 TO ATTACK RATING',
      'KNOCKBACK', 'SOCKETED (3)'
    ];
    await page.selectOption('#archetype','melee');
    await page.setInputFiles('#screenshot', process.env.D2R_BONE_REND || await bonusImage(page,axe));
    await waitForReading();
    const reading = await editor.inputValue();
    const full = Boolean(process.env.D2R_BONE_REND);
    assert.equal(await score(), full ? '16,3 / 100' : '19,3 / 100', reading);
    assert.equal(await page.locator('#detailsTable tbody tr').count(),full ? 8 : 7);
    if (full) {
      assert.equal(await page.getAttribute('#weaponMin','placeholder'),'14');
      assert.equal(await page.getAttribute('#weaponMax','placeholder'),'48');
      assert.equal(await page.innerText('[data-key=weapon] td:nth-child(2)'),'31');
    }
    assert.equal(await page.locator('#otherEffects li').count(),5);
    assert.match(await page.innerText('#status'),/13 effets reconnus/);
    assert.match(await page.innerText('#scoreNotes'),/\+32.*\+50 contre les morts-vivants/);
    assert.equal(await page.isVisible('#review'),false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),340);
    if (process.env.D2R_BONE_REND) assert.deepEqual(reading.toUpperCase().split('\n'), axe);
    await page.selectOption('#archetype','caster');
    assert.equal(await score(),'3,3 / 100');
    assert.equal(await editor.inputValue(),reading);
    await editor.fill(reading.replace('+61%', '+81%'));
    await page.selectOption('#archetype','melee');
    // The full tooltip already includes ED in its displayed physical damage.
    assert.equal(await score(),full ? '16,3 / 100' : '21 / 100');
    assert.equal(await page.innerText('[data-key=ed] td:nth-child(2)'),'81 %');
    await page.click('#resetBtn');
    assert.equal(await score(),'—');
    assert.equal(await page.innerText('#status'),'');
    assert.equal(await page.isVisible('#scoreNotes'),false);

    const sword = [
      '+2 TO FIRE SKILLS', '+75% ENHANCED DAMAGE', 'ADDS 25-75 FIRE DAMAGE',
      'ADDS 28-56 POISON DAMAGE OVER 6 SECONDS', '5% MANA STOLEN PER HIT', '5% LIFE STOLEN PER HIT'
    ];
    await page.setInputFiles('#screenshot', process.env.D2R_HELLPLAGUE ||
      await bonusImage(page,sword,['LONG SWORD','ONE-HAND DAMAGE: 7 TO 35']));
    await waitForReading();
    const swordText = await editor.inputValue();
    assert.equal(await score(),'31,7 / 100',swordText);
    assert.match(await page.innerText('#status'),/6 effets reconnus, dont 1 hors barème/);
    assert.equal(await page.getAttribute('#weaponMin','placeholder'),'7');
    assert.equal(await page.getAttribute('#weaponMax','placeholder'),'35');
    assert.match(await page.innerText('[data-key=skills]'),/Compétences de feu/);
    assert.equal(await page.innerText('[data-key=ed] td:last-child'),'0');
    assert.equal(await page.innerText('[data-key=fire_dmg] td:nth-child(2)'),'25–75');
    assert.match(await page.innerText('[data-key=poison_dmg]'),/Moyenne de 42 sur 6 s/);
    assert.equal(await page.innerText('#otherEffects'),'Vol de mana (5%)');
    assert.equal(await page.isVisible('#review'),false);
    if (process.env.D2R_HELLPLAGUE) {
      assert.deepEqual(swordText.toUpperCase().split('\n'),sword);
      assert.match(await page.textContent('#debugLog'),/Vérification des lignes isolées/);
    }
    await page.selectOption('#archetype','caster');
    assert.equal(await score(),'25,3 / 100');
    assert.equal(await editor.inputValue(),swordText);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),340);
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
