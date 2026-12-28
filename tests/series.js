// Optional browser regression suite. The repository contains expected values
// and source links. Third-party screenshots stay outside version control.
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {parseArgs} = require('node:util');
const {createHash} = require('node:crypto');
const {chromium, webkit} = require('playwright');

const {values, positionals} = parseArgs({
  allowPositionals:true,
  options:{
    images:{type:'string', default:path.join(__dirname,'.cache')},
    download:{type:'boolean'}, webkit:{type:'boolean'}, special:{type:'boolean'}, extra:{type:'boolean'}
  }
});
if (values.extra && values.special) throw new Error('Choisir un seul lot de captures.');
const references = values.extra ? require('./extra.json') : values.special ? require('./special.json') : require('./series.json');
const cases = positionals.length
  ? references.filter(item => positionals.includes(item.file))
  : references;
const fingerprint = data => createHash('sha256').update(data).digest('hex');

async function locate(item) {
  if (path.basename(item.file) !== item.file || !/^https:\/\//.test(item.url)) {
    throw new Error('Référence invalide');
  }
  const file = path.resolve(values.images, item.file);
  let bytes;
  try {
    bytes = await fs.readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (!values.download) throw new Error('Image absente. Utilise --download ou indique --images.');
    const response = await fetch(item.url, {signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
    if (fingerprint(bytes) !== item.sha256) throw new Error('Image distante modifiée');
    await fs.mkdir(values.images, {recursive:true});
    await fs.writeFile(file, bytes, {flag:'wx'});
  }
  if (fingerprint(bytes) !== item.sha256) throw new Error('Image locale différente de la référence');
  return file;
}

async function check(page, item) {
  const file = await locate(item);
  await page.selectOption('#slot','auto');
  await page.selectOption('#archetype','melee');
  await page.setInputFiles('#screenshot',file);
  await page.waitForFunction(() => {
    const status = document.getElementById('status');
    return status.textContent.includes('terminée') || status.classList.contains('error');
  }, null, {timeout:95000});
  const status = await page.innerText('#status');
  if (!item.status && await page.locator('#status.error').count()) throw new Error(status);
  const errors = [];
  if (item.status && !status.includes(item.status)) errors.push('Message inattendu — ' + status);
  const {actual, ranges, equipment, metadata} = await page.evaluate(reference => {
    const raw = document.getElementById('ocrInput').value;
    const reading = readItem(raw,heading);
    const details = r => ({
      elements:r.resistances, caps:r.resistanceChanges, damage:r.ranges,
      flatDamage:r.damagePlus, singleBound:r.singleEnd, percentage:r.drPercent,
      ratings:r.ratings.map(ar => ar.label), skills:r.skillBonuses.map(skill => skill.type).sort(),
      ...(reference.header ? {
        bounds:r.damageBounds, duration:r.poisonSeconds,
        levels:r.skillBonuses.map(skill => [skill.type,skill.value]).sort()
      } : {})
    });
    const got = details(reading);
    const expected = details(readItem(reference.text));
    return {
      metadata:Object.keys(expected).filter(key => JSON.stringify(got[key]) !== JSON.stringify(expected[key])),
      actual:Object.fromEntries(Object.entries(reading.stats).filter(([,n]) => n > 0)),
      ranges:reading.variable.map(r => r.replace(/^\+/, '')),
      equipment:readEquipment(raw,heading)
    };
  },{text:item.text,header:item.header});
  if (metadata.length) errors.push('Détail des bonus incorrect ('+metadata.join(', ')+')');
  if (item.header && !item.ranges && (ranges.length || await page.isVisible('#variable'))) {
    errors.push('Plage variable inattendue');
  }
  if (item.ranges && (JSON.stringify(ranges) !== JSON.stringify(item.ranges) ||
      !await page.isVisible('#variable'))) errors.push('Plages variables incorrectes');
  for (const key of new Set([...Object.keys(item.expected),...Object.keys(actual)])) {
    if (actual[key] !== item.expected[key]) {
      errors.push(key + ' ' + (actual[key] ?? '—') + ' au lieu de ' + (item.expected[key] ?? '—'));
    }
  }
  // Never supply a missing slot or range. The scores must come from the
  // same untouched image as the stats, including for single-line charms.
  if (item.slot !== equipment.slot) {
    errors.push('Emplacement '+equipment.slot+' au lieu de '+item.slot);
  }
  if (item.weaponType && item.weaponType !== equipment.weaponType) {
    errors.push('Famille '+equipment.weaponType+' au lieu de '+item.weaponType);
  }
  for (const profile of ['melee','caster','throw','bow']) {
    await page.selectOption('#archetype',profile);
    const mode = profile === 'throw' ? 'throw' : 'hand';
    const range = mode === 'throw' ? item.throwing : item.weapon;
    if (range && (profile === 'melee' || profile === 'throw')) {
      const auto = equipment.damage[mode];
      if (!auto) {
        errors.push('Plage '+mode+' absente');
      } else if (auto.min !== range.min || auto.max !== range.max) {
        errors.push('Plage '+mode+' incorrecte ('+auto.min+'–'+auto.max+')');
      }
    }
    const display = await page.innerText('#result');
    const expected = Object.keys(item.expected).length
      ? item[profile].toLocaleString('fr-FR') + ' / 100' : '—';
    if (display !== expected) errors.push(profile + ' ' + display + ' au lieu de ' + expected);
    const validTable = await page.evaluate(profile => {
      const reading = scoreItem(document.getElementById('ocrInput').value, profile, {heading});
      const table = document.getElementById('detailsTable');
      const rows = [...table.tBodies[0].rows];
      return table.hidden === !reading.contributions.length && rows.length === reading.contributions.length &&
        reading.contributions.every(({label,display,weight,subtotal},i) =>
          rows[i].cells[0].firstElementChild.textContent === label &&
          [display,weight,subtotal].every((v,j) => rows[i].cells[j+1].textContent === v.toLocaleString('fr-FR')));
    },profile);
    if (!validTable) errors.push('Détail du tableau incorrect pour ' + profile);
  }
  return errors;
}

async function main() {
  const unknown = positionals.filter(name => !cases.some(item => item.file === name));
  if (unknown.length) throw new Error('Images inconnues — ' + unknown.join(', '));
  const engine = values.webkit ? webkit : chromium;
  const browser = await engine.launch();
  let passed = 0, failed = 0;
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    for (const item of cases) {
      try {
        const differences = await check(page,item);
        if (!differences.length) passed++;
        else failed++;
        console.log(item.file, item.name, differences.join(' · ') || 'OK');
      } catch (error) {
        console.error(item.file, error.message);
      }
    }
  } finally {
    await browser.close();
  }
  console.log(passed + '/' + cases.length, 'exacts sans compléter les données');
  console.log(engine.name(), passed + '/' + cases.length, 'exacts,', failed,
    'avec écarts,', cases.length-passed-failed, 'non vérifiés');
  if (passed !== cases.length) process.exitCode = 1;
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
