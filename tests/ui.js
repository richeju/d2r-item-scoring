// Exercise the local app without a network or an OCR worker.
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('playwright');

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({offline:true});
    const errors = [];
    page.on('pageerror',err => errors.push(err.message));
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    const select = (id,value) => page.selectOption('#'+id,value);
    const fill = (id,value) => page.fill('#'+id,String(value));
    const input = text => fill('ocrInput',text);
    const score = () => page.innerText('#result');
    const points = key => page.innerText('[data-key='+key+'] td:last-child');
    const text = id => page.innerText('#'+id);
    const resize = async width => {
      await page.setViewportSize({width,height:820});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
    };

    assert.equal(await score(),'—');
    await page.click('#example');
    assert.equal(await score(),'7 / 100');
    assert.match(await text('tier'),/Faible/);
    await page.check('#showRules');
    assert.equal(await page.isVisible('.rule'),true);
    await page.click('#resetBtn');
    await select('archetype','caster');
    await input('Amulet\n+2 to Sorceress Skill Levels\n+10% Faster Cast Rate\nAll Resistances +10');
    assert.equal(await score(),'62,8 / 100');
    assert.equal(await page.isVisible('#slotHint'),false);
    await page.click('#settings summary');
    await select('character','sorceress');
    await fill('fcrBefore',94);
    assert.equal(await points('fcr'),'0');
    await fill('fcrBefore',95);
    assert.equal(await points('fcr'),'22,4');
    assert.match(await text('detailsTable'),/105 % atteint/);
    await fill('res-fire',75);
    await fill('res-cold',70);
    assert.equal(await points('res'),'8');
    assert.match(await text('resistanceBreakdown'),/Froid.*70 → 75/);
    await fill('cap-fire',85);
    assert.equal(await points('res'),'11,2');
    await select('character','paladin');
    assert.equal(await points('skills'),'0');
    assert.equal(await points('fcr'),'0');
    await fill('fcrTarget',105);
    assert.equal(await points('fcr'),'22,4');
    for (const width of [930,741,740,390,340,320]) await resize(width);
    await page.click('#resetCharacter');
    assert.equal(await score(),'62,8 / 100');
    await page.click('#settings summary');

    // The pinned item shares character settings but retains its own item data.
    await input('Ring\n+20 to Life\nFire Resist +20%');
    await page.click('#pin');
    await input('Ring\n+40 to Life');
    assert.match(await text('difference'),/\+1,8 point/);
    await page.click('#settings summary');
    await fill('res-fire',75);
    assert.match(await text('reference'),/12,5 \/ 100/);
    assert.match(await text('difference'),/\+12,5 points/);
    await select('slot','boots');
    assert.match(await text('difference'),/même emplacement/);
    await page.click('#resetBtn');
    assert.match(await text('difference'),/Ajoute un autre/);
    await page.click('#unpin');
    await page.click('#resetCharacter');
    await select('archetype','melee');
    await input('+10% Increased Attack Speed');
    assert.equal(await page.isVisible('#slotHint'),true);
    await fill('iasBefore',34);
    await fill('iasTarget',45);
    assert.equal(await points('ias'),'0');
    await fill('iasBefore',35);
    assert.equal(await points('ias'),'17,6');
    await page.click('#settings summary');

    await input('Great Axe\nTwo-Hand Damage: 14 to 48\n+61% Enhanced Damage\n+10% Increased Attack Speed');
    assert.equal(await points('ed'),'0');
    assert.equal(await points('ias'),'15,4');
    await fill('weaponAps',2);
    assert.equal(await points('ias'),'0');
    assert.match(await text('weaponHint'),/62 dégâts physiques\/s/);
    await page.click('#pin');
    await fill('weaponAps',3);
    assert.match(await text('difference'),/\+31 dégâts\/s/);
    await fill('weaponAps','');
    assert.match(await text('difference'),/par coup ou par seconde/);
    await fill('weaponMin',99);
    assert.match(await text('weaponHint'),/Vérifie/);
    await fill('weaponMax',101);
    await fill('weaponAps',3);
    assert.match(await text('difference'),/\+238 dégâts\/s/);
    await page.click('#unpin');
    await page.click('#resetBtn');
    assert.equal(await score(),'—');
    assert.equal(await page.inputValue('#weaponMin'),'');
    assert.equal(await page.inputValue('#weaponAps'),'');

    await input('Throw Damage: 181 to 347\nOne-Hand Damage: 160 to 293\n+2 to Throwing Mastery');
    assert.match(await text('weaponHint'),/226,5 par coup/);
    await fill('weaponMax',300);
    await fill('weaponAps',2);
    await select('archetype','throw');
    assert.match(await text('weaponHint'),/264 par coup/);
    assert.equal(await page.inputValue('#weaponAps'),'');
    await fill('weaponAps',3);
    await select('archetype','melee');
    assert.match(await text('weaponHint'),/460 dégâts physiques\/s/);
    await select('archetype','throw');
    assert.match(await text('weaponHint'),/792 dégâts physiques\/s/);
    await select('archetype','caster');
    assert.equal(await page.isVisible('#weaponFields'),false);
    await page.click('#resetBtn');
    await select('archetype','melee');
    await input('<img src=x onerror=alert(1)>\n+30 to Life');
    assert.equal(await page.locator('#scoreCard img').count(),0);
    // Exercise the fallback without a worker download. A single disagreement
    // about a digit, a duration or an unweighted effect must block replacement.
    const recovery = await page.evaluate(async () => {
      const partial = readItem('+176% Enhanced Damage\n6% Mana Stolen Per Hit');
      const full = '+75% Enhanced Damage\nAdds 28-56 Poison Damage Over 6 Seconds\n5% Mana Stolen Per Hit';
      const tooltip = {lines:[{},{},{}], isolated:retry => retry};
      const attempt = async (second, first = full, selected = partial) => {
        const worker = {recognize:async retry => ({data:{text:retry ? second : first}})};
        const result = await recoverSmallText(worker,tooltip,selected,new AbortController().signal);
        return Boolean(result);
      };
      const different = full.replace('Mana Stolen Per Hit','Faster Hit Recovery');
      return [
        await attempt(full.replace('Over','@ver')),
        await attempt(full.replace('56','66')),
        await attempt(full.replace('6 Seconds','5 Seconds')),
        await attempt(full.replace('5% Mana','6% Mana')),
        await attempt(different,different),
        await attempt(full,full,readItem(full)),
        await attempt(full,full,readItem('+70-80% Enhanced Damage'))
      ];
    });
    assert.deepEqual(recovery,[true,false,false,false,false,false,false]);
    // Two crops have to confirm the same values and class. A matching
    // total alone can hide a different range, skill or poison duration.
    const isolated = await page.evaluate(async () => {
      const current = readItem('609% Deadly Strike\n+2 to Paladin Skill Levels\nAdds 6-9 Poison Damage Over 3 Seconds');
      const full = '50% Deadly Strike\n+2 to Paladin Skill Levels\nAdds 6-9 Poison Damage Over 3 Seconds';
      const attempt = async (second, aborted = false) => {
        const signal = new AbortController();
        const tooltip = {lines:[{},{},{}], rows:mode => mode};
        const worker = {recognize:async mode => {
          if (aborted) signal.abort();
          const text = mode === 'colour' ? full : mode === 'light' ? second : '';
          return {data:{text,lines:text.split('\n').map(text => ({text}))}};
        }};
        return (await checkRows(worker,tooltip,current,signal.signal))?.text === cleanOcrText(full);
      };
      return [
        await attempt(full), await attempt(full,true), await attempt(full.replace('Paladin','Druid')),
        await attempt(full.replace('6-9','6-8')), await attempt(full.replace('3 Seconds','4 Seconds')),
        await attempt(full.replace('50%','60%'))
      ];
    });
    assert.deepEqual(isolated,[true,false,false,false,false,false]);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'OK');
  } finally {
    await browser.close();
  }
}

(async () => {
  await check(chromium);
  await check(webkit);
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
