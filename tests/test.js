const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizeText, scoreItem, labels} = require('../scoring');
const {profiles, slots, summarize} = require('../rating');

const belt = 'STONE BUCKLE BELT DEFENSE 7 DURABILITY 11 OF 16 REQUIRED STRENGTH 26 ' +
  'REQUIRED LEVEL 4 16% TO ATTACK RATING 24% ENHANCED DEFENSE ' +
  '2 TO STRENGTH +6 MAXIMUM STAMINA LIGHTNING RESIST +8';

test('Stone Buckle – original OCR and both profiles', () => {
  const melee = scoreItem(belt);
  assert.match(melee.normalized, /\+2 TO STRENGTH/);
  assert.match(melee.normalized, /\+6 MAXIMUM STAMINA/);
  assert.deepEqual(Object.fromEntries(melee.contributions.map(row => [row.key,row.value])),
    {ar:16, defense:24, str:2, stamina:6, res:8});
  assert.equal(melee.score, 7);
  const caster = scoreItem(belt, 'caster');
  assert.equal(caster.score, 3.6);
  assert.equal(caster.contributions.find(row => row.key === 'str').subtotal, 0.7);
  assert.equal(caster.contributions.find(row => row.key === 'ar').subtotal, 0);
  assert.equal(caster.summary.label, 'Faible');
});

test('common OCR spelling errors and missing plus signs', () => {
  assert.equal(normalizeText('DAMACE REDUCED BY 15%'), 'DAMAGE REDUCED BY 15%');
  assert.equal(normalizeText('+1 T ALL SKILLS'), '+1 TO ALL SKILLS');
  assert.equal(normalizeText('LIGHNING DAMAGE'), 'LIGHTNING DAMAGE');
  assert.equal(normalizeText('20 to strength 15 to all resistances'),
    '+20 TO STRENGTH +15 TO ALL RESISTANCES');
});

test('keep real 1% and integers ending in 6', () => {
  const item = scoreItem('+16 to Strength\n+26 to life\n+1% Enhanced Defense');
  assert.deepEqual([item.stats.str,item.stats.hp,item.stats.defense],[16,26,1]);
  assert.equal(item.score, 19.7);
  assert.equal(item.normalized, normalizeText(item.normalized));
  assert.equal(scoreItem('Fire Resist +36%').stats.res, 36);
});

test('do not score requirements, durability, base defense or penalties', () => {
  for (const raw of ['Required strength: 26\nRequired level: 36\nStrength',
    'Durability: 10 of 16 Strength', 'Niveau requis : 12 Force requise : 16',
    'Defense: 70\nLife Stolen', '-20% Faster Cast Rate\n−15 à la force\nFire Resist -20%']) {
    assert.equal(scoreItem(raw).score, 0, raw);
  }
});

test('resistances in either direction, without reusing adjacent numbers', () => {
  assert.equal(scoreItem('Cold Resist +5 Fire Resist +8 All Resistances +16').stats.res, 29);
  assert.equal(scoreItem('+15 to All Resistances\n+5% to Poison Resist').stats.res, 20);
  assert.equal(scoreItem('Toutes les résistances +10\nRésistance à la foudre : +6 %').stats.res, 16);
});

test('equivalent French and English tooltips', () => {
  const fr = '+16 à la force\n+12 en dextérité\n+6 à la vitalité\n+26 à la vie\n+10 au mana\n' +
    '+2 à toutes les compétences\n+20 % vitesse d’attaque augmentée\n+16 au score d’attaque';
  const en = '+16 to Strength\n+12 to Dexterity\n+6 to Vitality\n+26 to Life\n+10 to Mana\n' +
    '+2 to All Skills\n+20% Increased Attack Speed\n+16 to Attack Rating';
  assert.deepEqual(scoreItem(fr).stats, scoreItem(en).stats);
  assert.equal(scoreItem(fr).score, 77.6);
});

test('no double counting life or mana gained on kill', () => {
  const item = scoreItem('+3 Life after each Kill\n+4 to Mana after each Kill\n6% Life Stolen per Hit');
  assert.equal(item.stats.hp, 0);
  assert.equal(item.stats.mana, 0);
  assert.equal(item.score, 13.9);
});

test('separate physical and elemental damage', () => {
  assert.equal(scoreItem('Ajoute 5 à 12 dégâts de feu').score, 1.3);
  assert.equal(scoreItem('Adds 5 – 12 Lightning Damage\nAdds 6-10 Damage').score, 8.5);
});

test('empty or unrecognized input', () => {
  for (const raw of ['', '   ', 'objet inconnu']) {
    assert.deepEqual(scoreItem(raw).contributions, []);
    assert.equal(scoreItem(raw).score, 0);
  }
});

test('tier boundaries and fractional weights', () => {
  for (const [value,label] of [[0,'Faible'],[24.9,'Faible'],[25,'Correct'],[49.9,'Correct'],
    [50,'Bon'],[79.9,'Bon'],[80,'Excellent'],[100,'Excellent']]) {
    assert.equal(summarize(value).label, label);
  }
  assert.equal(scoreItem('+5 Maximum Stamina', 'caster').score, 0.1);
  assert.equal(scoreItem('1,1% Enhanced Damage').score, 0.1);
});

test('all supported bonuses have a label and valid weights for all profiles', () => {
  const examples = {
    hp:'to Life', vit:'to Vitality', str:'to Strength', dex:'to Dexterity', res:'to All Resistances',
    ias:'% Increased Attack Speed', leech:'% Life Stolen', cb:'% Chance of Crushing Blow',
    ds:'% Deadly Strike', ed:'% Enhanced Damage', dr:'Damage Reduced by 3',
    lapk:'Life after each Kill', mapk:'Mana after each Kill', fcr:'% Faster Cast Rate',
    skills:'to All Skills', mf:'% Better Chance of Getting Magic Items',
    rep:'Replenish Life +3', ar:'to Attack Rating', dmg:'to Maximum Damage', frw:'% Faster Run/Walk',
    mana:'to Mana', defense:'% Enhanced Defense', stamina:'Maximum Stamina',
    cold_dmg:'Adds 3-10 Cold Damage', fire_dmg:'Adds 3-10 Fire Damage',
    lightning_dmg:'Adds 3-10 Lightning Damage', poison_dmg:'Adds 3-10 Poison Damage'
  };
  assert.deepEqual(Object.keys(examples).sort(), Object.keys(labels).sort());
  for (const [key, example] of Object.entries(examples)) {
    const raw = example.includes('3') ? example : '+3 ' + example;
    for (const profile of ['melee','caster','throw','bow']) {
      const item = scoreItem(raw, profile);
      assert.equal(item.stats[key], 3, raw);
      assert.equal(item.contributions.length, 1, raw);
      assert.ok(Number.isFinite(item.score) && item.score >= 0 && item.score <= 100, raw);
      assert.ok(item.contributions[0].reference > 0 && item.contributions[0].weight >= 0, raw);
    }
  }
});

test('magic find does not absorb other percentages', () => {
  assert.equal(scoreItem('10% Chance of Crushing Blow 25% de chances de trouver des objets magiques').stats.mf, 25);
  assert.equal(scoreItem('25% Better Chance of Getting Magic Items').stats.mf, 25);
});

test('French stat names with a colon', () => {
  assert.equal(scoreItem('Force : +16\nDextérité : +10').score, 16.7);
});

test('the screenshot has +15 attack rating, +8 stamina, +2 strength and +8 lightning resistance', () => {
  const tooltip = [
    'STONE BUCKLE', 'BELT', 'Derense: 7', 'DURABILITY: 15 er 16',
    'REQUIRED STRENGTH: 25', 'REQUIRED LEVEL: 4', '+15 T® ATTACK RATING',
    '+24% ENHANCED DEFENSE', '+2 Te STRENGTH', '+8 Maximum STAMINA',
    'LIGHTNING RESIST +8%', 'ATTacreEr Takes Damace er |', '+1 Te LIGHT RADIUS'
  ].join('\n');
  const item = scoreItem(tooltip);
  assert.deepEqual(Object.fromEntries(item.contributions.map(row => [row.key,row.subtotal])),
    {ar:1.3, defense:0.5, str:1.5, stamina:0.1, res:3.6});
  assert.equal(item.slot, 'belt');
  assert.equal(item.score, 7);
  assert.equal(scoreItem(tooltip, 'caster').score, 5);
  assert.deepEqual(item.unweighted, ['Dégâts renvoyés (+1)', 'Rayon lumineux (+1)']);
  assert.equal(scoreItem(item.normalized).score, 7);
});

test('OCR punctuation is handled without changing genuine digits or guessing missing ones', () => {
  assert.equal(scoreItem('#2 Te STRENGTH\nLIGHTNING RESIST *B%').score, 3.7);
  assert.equal(scoreItem('“16 Te ATTACK RATING\n*24% ENHANCED DEFENSE').score, 1.9);
  assert.equal(scoreItem('+224% Enhanced Defense').stats.defense, 224);
  assert.equal(scoreItem('+6 Maximum Stamina').stats.stamina, 6);
  assert.equal(scoreItem('+16 T® STRENGTH').stats.str, 16);
  assert.equal(scoreItem('+ Te STRENGTH\nLightning Resist +').score, 0);
  assert.equal(scoreItem('Required Strength: 26\n+12 to Dexterity').stats.str, 0);
  assert.equal(scoreItem('Ring B%\n+1% Enhanced Defense').stats.defense, 1);
});

test('detect tiny plus signs by geometry, not by tooltip text or absolute position', () => {
  const {findBonusLines} = require('../tooltip');
  const width = 300, height = 140;
  const data = new Uint8ClampedArray(width * height * 4);
  const buffer = {data,width,height};
  function rect(x,y,w,h) {
    for(let i=y; i<y+h; i++) for(let j=x; j<x+w; j++) data[4*(i*width+j)+2] = 160;
  }
  assert.deepEqual(findBonusLines(buffer), []);
  rect(37,6,6,9); // an unrelated coloured digit
  for (const y of [41,57,73]) {
    rect(103,y+4,5,1);
    if (y!==73) rect(105,y+2,1,5);
    for(let i=0;i<8;i++) rect(111+i*8,y,5,10);
  }
  const lines = findBonusLines(buffer);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map(row => row.signs.length), [1,1,0]);
  assert.equal(lines[1].signs[0].x, 105.5);
});

test('recover a missing 1 only with matching pixel evidence', () => {
  const {readTooltip} = require('../tooltip');
  const data = {
    text:'+ Te LIGHT RADIUS\n+ TO STRENGTH\n+6 TO DEXTERITY',
    lines:[{bbox:{y0:5,y1:30}},{bbox:{y0:50,y1:80}},{bbox:{y0:100,y1:125}}]
  };
  const tooltip = {lines:[{y:18,stem:true},{y:64,stem:false},{y:110,stem:true}]};
  assert.equal(readTooltip(data, tooltip), '+1 Te LIGHT RADIUS\n+ TO STRENGTH\n+6 TO DEXTERITY');
  assert.equal(readTooltip(data, null), data.text);
  assert.equal(readTooltip({...data, lines:[]}, tooltip), data.text);
});

test('French charms, crafted jewellery and gloves use the existing categories', () => {
  const ring = scoreItem([
    '+2 aux niv. de compétence du barbare', 'Vitesse de sort très rapide : +10 %',
    '+1 à la force', '+16 au mana', 'Rend 8% de mana',
    'Résistance au froid : +26%', 'Résistance à la foudre : +6%',
    'Résistance au feu : +6%', 'Résistance au poison : +6%'
  ].join('\n'));
  assert.equal(ring.score, 36.4);
  assert.deepEqual(ring.resistances.map(r => r.value), [26,6,6,6]);
  assert.equal(ring.stats.mana, 16);
  assert.equal(ring.stats.skills, 2);
  assert.equal(ring.stats.fcr, 10);
  assert.equal(scoreItem('+6 aux dégâts min.').stats.dmg, 6);
  assert.equal(scoreItem('+8 aux dégâts max.').stats.dmg, 8);
  assert.equal(scoreItem('+7 d’endurance maximale').stats.stamina, 7);
  assert.equal(scoreItem('Défense augmentée de +35 %').stats.defense, 35);
  assert.equal(scoreItem('Rend +3 PV').stats.rep, 3);
  assert.equal(scoreItem('10% de vie volée à chaque coup').stats.leech, 10);
  assert.equal(scoreItem('15% de chances suppl. d’obtenir des objets magiques').stats.mf, 15);
});

test('English class skills, elemental damage and ranges on actual items', () => {
  const spirit = scoreItem([
    '+2 to All Skills', '+30% Faster Cast Rate', '+55% Faster Hit Recovery',
    'Adds 1-50 Lightning Damage', 'Adds 3-14 Cold Damage',
    '+75 Poison Damage Over 5 Seconds', '7% Life Stolen per Hit',
    '+250 Defense vs. Missile', '+22 to Vitality', '+92 to Mana'
  ].join('\n'));
  assert.deepEqual(spirit.ranges, {lightning_dmg:[1,50],cold_dmg:[3,14]});
  assert.equal(spirit.score, 61.4);
  assert.equal(spirit.stats.dmg, 0);
  assert.equal(spirit.stats.defense, 0);
  assert.equal(scoreItem('Ajoute 3 à 6 pts de dégâts de froid').stats.cold_dmg, 3);
  assert.equal(scoreItem('+90 pts de dégâts de poison en 5 s').stats.poison_dmg, 90);
  assert.equal(scoreItem('+2 to Bow and Crossbow Skills (Amazon Only)').stats.skills, 2);
  assert.equal(scoreItem('+2 to Assassin Skill Levels').stats.skills, 2);
  assert.equal(scoreItem('+2 to Amazon Skill Levels\n+2 to All Skills').stats.skills, 2);
});

test('a range of possible rolls is not a fixed roll or a damage interval', () => {
  const list = scoreItem([
    '+150 - 200% Enhanced Damage', '5 – 9% Life Stolen per hit',
    'All Resistances +20-30', 'Adds 25-50 Damage', '+10 to Strength'
  ].join('\n'));
  assert.deepEqual(list.variable, ['+150-200%', '5-9%', '+20-30']);
  assert.equal(list.score, 24.4);
  assert.equal(list.stats.ed, 0);
  assert.equal(list.stats.res, 0);
  assert.equal(list.stats.leech, 0);
  assert.equal(list.stats.dmg, 25);
  assert.equal(scoreItem('Adds 3-14 Cold Damage').stats.cold_dmg, 3);
  assert.equal(scoreItem('Fire Resist +16%\n-20% Faster Cast Rate').stats.fcr, 0);
});

test('do not mistake magic damage reduction, mana steal or base stats for other bonuses', () => {
  for (const text of ['Magic Damage Reduced by 12', 'MaGcic DaAmAGE REDUCED BY [2',
      '5% de mana volé à chaque coup', '5% Mana Stolen per Hit',
      'Increase Maximum Life 5%', 'Defense: 120\nRequired Level: 78',
      '-25% To Enemy Fire Resist', 'Poison Length Reduced by 25%']) {
    assert.equal(scoreItem(text).score, 0, text);
  }
  assert.equal(scoreItem('Physical Damage Received Reduced by 8%').stats.dr, 8);
});

test('OCR handles slashed zeros in names and numbers, keeping genuine 19s and 100s', () => {
  const ocr = scoreItem('*IO To MANA\nCeLD RESIST *33%\nPæ@Is®N RESIST *6%\n+3@% FASTER RUN/W ALK');
  assert.equal(ocr.stats.mana, 10);
  assert.equal(ocr.stats.res, 39);
  assert.equal(ocr.stats.frw, 30);
  assert.equal(scoreItem('Vitesse de sort très rapide : +19%').stats.fcr, 19);
  assert.equal(scoreItem('+100% Enhanced Defense').stats.defense, 100);
  assert.equal(scoreItem('19% BETTER CHANCE ®F GETTING MAGIC ITEMS').stats.mf, 19);
  assert.equal(scoreItem('+1@ AUX P@INTS DE VIE').stats.hp, 10);
  assert.equal(scoreItem('+150% ENdANCED DAMAGE').stats.ed, 150);
});

test('ignore stray blue icons and keep adjacent left-aligned text together', () => {
  const {findTextBlocks} = require('../tooltip');
  const width = 460, height = 180, data = new Uint8ClampedArray(width*height*4);
  function paint(x,y,w,h) {
    for (let i=y; i<y+h; i++) {
      for (let j=x; j<x+w; j++) data[4*(i*width+j)+2] = 192;
    }
  }
  paint(15,9,12,10);
  paint(82,40,120,12);
  paint(82,62,90,12);
  paint(82,84,255,12);
  paint(418,62,11,7);
  const {lines} = findTextBlocks({width,height,data});
  assert.deepEqual(lines.map(row => [row.left,row.right]), [[82,202],[82,172],[82,337]]);
});

test('slashed zero processing leaves open characters and narrow digits intact', () => {
  const {openSlashedZeros} = require('../tooltip');
  const width = 60, height = 26;
  const data = new Uint8ClampedArray(width*height*4).fill(255);
  const dark = (x,y) => { data[4*(y*width+x)] = 0; };
  for (let x=0; x<14; x++) {
    for (let y=0; y<14; y++) {
      const d = Math.hypot(x-6.5,y-6.5);
      if (d <= 7 && (d >= 5 || Math.abs(x+y-13) < 2)) {
        dark(3+x,6+y);
        if (x<10 || Math.abs(y-6.5)>3) dark(24+x,6+y);
      }
    }
    dark(48,6+x);
  }
  const original = data.slice();
  openSlashedZeros({width,height,data},[{cy:13}],0,24);
  assert.equal(original[4*(12*width+10)], 0);
  assert.equal(data[4*(12*width+10)], 255);
  for (let y=0; y<height; y++) {
    const from = (y*width+18)*4, to = (y+1)*width*4;
    assert.deepEqual(data.slice(from,to), original.slice(from,to));
  }
});

test('French mana on kill and lightning damage are separate from base mana and resistance', () => {
  const item = scoreItem([
    'Vitesse de sort très rapide : +10%', 'AJOUTE | À ll PTS DE DÉGÂTS DE FOUDRE',
    'Résistance à la foudre : +19%', 'Résistance au feu : +14%',
    '+1 de mana après chaque victime', "14% de chances suppl. d’obtenir des objets magiques"
  ].join('\n'));
  assert.equal(item.stats.mana, 0);
  assert.equal(item.stats.mapk, 1);
  assert.equal(item.stats.lightning_dmg, 1);
  assert.equal(item.stats.res, 33);
  assert.equal(item.score, 14.5);
  assert.equal(scoreItem('+3 de vie après chaque victime').stats.lapk, 3);
  assert.equal(scoreItem('RÉSISTANCE av FreID : +8%').stats.res, 8);
});

test('damage and attack rating labels seen on boots, shields and weapons', () => {
  assert.equal(scoreItem('20% BeNUS TO ATTACK RATING').stats.ar, 20);
  assert.equal(scoreItem('Apps 15-25 DAMAGE').stats.dmg, 15);
  assert.equal(scoreItem('Damage +344').stats.dmg, 344);
  assert.equal(scoreItem('+12 Damage').stats.dmg, 12);
  for (const text of ['Fire Damage +14','One-Hand Damage: 15 to 25',
    'Damage +340-400','+12 Damage Taken Goes To Mana']) {
    assert.equal(scoreItem(text).stats.dmg, 0, text);
  }
});

test('effects without a weight are listed separately, with no change to the score', () => {
  const item = scoreItem('+2 to All Skills\n+5 to All Attributes\nAll Resistances +30');
  assert.equal(item.score, 52);
  assert.deepEqual(item.unweighted, ['Tous les attributs (5)']);
  assert.equal(item.scoredLines, 2);
  assert.equal(item.effectCount, 3);
  const extra = scoreItem('+15 to Energy\n10% Faster Hit Recovery\n5% de mana volé à chaque coup');
  assert.equal(extra.score, 0);
  assert.equal(extra.unweighted.length, 3);
});

test('legacy glyph check requires both the flat top and the vertical stem', () => {
  const {flatToppedFive} = require('../tooltip');
  function glyph(diagonal) {
    const width = 20, height = 30;
    const data = new Uint8ClampedArray(width*height*4).fill(255);
    for (let y=0; y<height; y++) {
      for (let x=0; x<width; x++) {
        const cap = diagonal ? Math.abs(x-(15-y*0.9)) < 3 : y<6 || (x>=3 && x<=8);
        const loop = Math.abs(Math.hypot(x-10,y-20)-7) < 3;
        if ((y<15 && cap) || loop) data[4*(y*width+x)] = 0;
      }
    }
    return {width,height,data};
  }
  assert.equal(flatToppedFive(glyph(false)), true);
  assert.equal(flatToppedFive(glyph(true)), false);
  assert.equal(flatToppedFive({...glyph(false), width:48}), false);
  assert.equal(scoreItem('+16 to Attack Rating\n+26% Enhanced Defense').score, 1.9);
});

test('colored bonuses and extra brackets stay separate from the item requirements', () => {
  assert.equal(scoreItem('+2 en pièges (Assassin uniquement)').stats.skills, 2);
  assert.equal(scoreItem('+2 To [MANA AFTER EACH KILL').stats.mapk, 2);
  assert.equal(scoreItem('M..cic DAMAGE REDUCED BY 3').score, 0);
  assert.equal(scoreItem('15% CHANCE @F CRUSHING BLew').stats.cb, 15);
  assert.equal(scoreItem('6% Life Stolen per Hit').stats.leech, 6);
});

test('only remove a duplicated zero if OCR assigns both symbols to the same glyph', () => {
  const {readTooltip} = require('../tooltip');
  const data = (positions, text = '+]O0O') => ({
    text: text + ' TO ATTACK RATING AGAINST DEMONS',
    lines: [{words: [{text, symbols: [...text].map((c, i) => ({
      text:c, bbox:{x0:positions[i][0], x1:positions[i][1], y0:0, y1:26}
    }))}]}]
  });
  const image = {adaptive:true, lines:[{}]};
  const merged = data([[0,16],[32,39],[54,84],[97,109],[96,126]]);
  const separated = data([[0,16],[32,39],[54,84],[83,109],[114,140]], '+1000');
  assert.equal(scoreItem(readTooltip(merged,image)).stats.ar,100);
  assert.equal(image.checkedZero,true);
  assert.equal(scoreItem(readTooltip(separated,image)).stats.ar,1000);
  assert.equal(scoreItem('+1000 to Attack Rating').stats.ar,1000);
  assert.equal(readTooltip(merged,null),merged.text);
  assert.equal(readTooltip({...merged,lines:[{}]},image),merged.text);
  assert.equal(readTooltip({...merged,text:'OO in a word'},image),'OO in a word');
});

test('overlapping zero-like symbols on different baselines are independent', () => {
  const {readTooltip} = require('../tooltip');
  const text = '+100';
  const symbols = [
    {text:'+'}, {text:'1'},
    {text:'0',bbox:{x0:27,x1:40,y0:20,y1:36}},
    {text:'0',bbox:{x0:28,x1:41,y0:10,y1:23}}
  ];
  const data = {text,lines:[{words:[{text,symbols}]}]};
  assert.equal(readTooltip(data,{adaptive:true}),text);
  assert.equal(scoreItem('+2@@% Enhanced Defense').stats.defense,200);
  assert.equal(scoreItem('+]OO TO ATTACK RATING').stats.ar,100);
});

test('aura skill levels, resistances and recovery stay in their respective categories', () => {
  const amulet = scoreItem([
    '+] Te OFFENSIVE AURAS (PALADIN ONLY)', '+9% FASTER CAST RATE',
    '+20 T® ENERGY', '+26 To MANA', 'REGENERATE [MANA 8%', 'LIGHTNING RESIST +36%'
  ].join('\n'));
  assert.equal(amulet.stats.skills,1);
  assert.equal(amulet.stats.mana,26);
  assert.equal(amulet.stats.fcr,9);
  assert.equal(amulet.unweighted.length,2);
  assert.equal(amulet.score,22.8);
  const boots = scoreItem([
    '+10% FASTER RUN/W ALK', '+*10% FASTER HIT RECOVERY', '+3 Te DEXTERITY',
    'Corp RESIST +22%', 'FIRE ResIST +21%', 'Pæeisæen ResisT #19%'
  ].join('\n'));
  assert.deepEqual(boots.resistances.map(r=>r.value),[22,21,19]);
  assert.equal(boots.stats.frw,10);
  assert.equal(boots.stats.fcr,0);
  assert.equal(boots.score,23.9);
  assert.equal(scoreItem('Fine Resist +12%').stats.res,12);
});

test('offline references preserve the transcribed stats and four scores, including automatic equipment', () => {
  const extra = require('./extra.json');
  const references = [...require('./series.json'),...require('./special.json'),...extra];
  const files = new Set(), hashes = new Set();
  for (const item of references) {
    const {file,sha256,source,url,expected,slot,text,weapon,throwing} = item;
    assert.match(file, /^[a-z0-9_-]+\.(png|jpe?g|webp)$/);
    assert.match(sha256, /^[0-9a-f]{64}$/);
    assert.equal(new URL(source).protocol,'https:');
    assert.equal(new URL(url).protocol,'https:');
    assert.ok(!files.has(file) && !hashes.has(sha256),file);
    files.add(file);
    hashes.add(sha256);
    for (const [key,value] of Object.entries(expected)) {
      assert.ok(Object.hasOwn(labels,key) && Number.isFinite(value) && value>0, file+' '+key);
    }
    assert.ok(Object.hasOwn(slots,slot),file);
    for (const profile of Object.keys(profiles)) {
      const context = item.header ? {heading:item.header} : {slot,weapon:profile === 'throw' ? throwing : weapon};
      const reading = scoreItem(text,profile,context);
      if (item.header) {
        assert.equal(reading.equipment.slot,slot,file);
        assert.equal(reading.equipment.weaponType,item.weaponType ?? null,file);
        assert.deepEqual(reading.equipment.damage.hand,weapon,file);
        assert.deepEqual(reading.equipment.damage.throw,throwing,file);
        assert.deepEqual(reading.variable.map(range => range.replace(/^\+/,'')),item.ranges || [],file);
      }
      const actual = Object.fromEntries(Object.entries(reading.stats).filter(([,n]) => n > 0));
      assert.deepEqual(actual,expected,file);
      assert.ok(reading.score >= 0 && reading.score <= 100, file);
      assert.equal(reading.score,item[profile],file+' '+profile);
    }
  }
  assert.equal(files.size,109+extra.length);
  assert.equal(extra.length,41);
});

test('a full-size plus can repair an OCR minus only on the corresponding line', () => {
  const {findTextBlocks,readTooltip} = require('../tooltip');
  const width = 230, height = 88, data = new Uint8ClampedArray(width*height*4);
  function paint(x,y,w,h) {
    for (let i=y; i<y+h; i++) {
      for (let j=x; j<x+w; j++) data[4*(i*width+j)+2] = 192;
    }
  }
  for (const y of [10,34,58]) {
    paint(18,y+7,12,2);
    if (y!==34) paint(23,y+2,2,12);
    for(let i=0;i<12;i++) paint(32+i*12,y,8,14);
  }
  const {lines} = findTextBlocks({width,height,data});
  assert.deepEqual(lines.map(l=>l.leadingCross),[true,false,true]);
  const dataOCR = {text:'-30% Faster Run/Walk\n-15 to Strength\n--15 to Dexterity',lines:[{},{},{}]};
  const raw = readTooltip(dataOCR,{adaptive:true,lines});
  assert.equal(raw,'+30% Faster Run/Walk\n-15 to Strength\n+15 to Dexterity');
  assert.equal(scoreItem(raw).score,19.8);
  assert.equal(readTooltip(dataOCR,{adaptive:true,lines:lines.slice(1)}),dataOCR.text);
  assert.equal(scoreItem(dataOCR.text).score,0);
});

test('one line cannot supply the number for the next bonus', () => {
  const item = scoreItem('Regenerate Mana 8%\nLightning Resist +36%');
  assert.equal(item.normalized,'REGENERATE MANA 8%\nLIGHTNING RESIST +36%');
  assert.deepEqual(item.unweighted,['Régénération de mana (8%)']);
  assert.equal(item.score,10.8);
  assert.equal(scoreItem('Regenerate Mana +8%').unweighted.length,1);
});

test('French walking speed, masteries and physical damage reduction are recognized', () => {
  const necklace = scoreItem([
    '+2 AUX MAÎTRISES (BARBARE UNIQUEMENT)', 'VITESSE DE SORT TRÈS RAPIDE : +10%',
    'RÉSISTANCE AU FR@IID : +9%', 'RÉSISTANCE À LA FOUDRE : +27%', 'DÉGÂTS RÉDUITS DE |'
  ].join('\n'));
  assert.equal(necklace.stats.skills,2);
  assert.equal(necklace.stats.dr,1);
  assert.equal(necklace.stats.res,36);
  assert.equal(necklace.score,33.3);
  for (const word of ['Course','CœurSe','CBURSE','CEURSE']) {
    assert.equal(scoreItem('+20% à la marche/'+word).stats.frw,20);
  }
  assert.equal(scoreItem('30% de chances de lancer trait de foudre').stats.frw,0);
});

test('explain conditional attack rating and multiple lines of the same kind', () => {
  const conditional = scoreItem('+100 to Attack Rating against Demons');
  assert.equal(conditional.stats.ar,100);
  assert.match(conditional.notes[0],/cible/);
  const two = scoreItem('5% BoNuUs to Attack Rating\n+107 to Attack Rating');
  assert.equal(two.stats.ar,5);
  assert.equal(two.contributions[0].value,107);
  assert.match(two.notes[0],/107.*5 %/);
  const skills = scoreItem('+2 to Combat Skills (Paladin Only)\n+2 to Paladin Skill Levels');
  assert.equal(skills.stats.skills,2);
  assert.match(skills.notes[0],/compétences/);
  assert.deepEqual(scoreItem('+16 to Attack Rating').notes,[]);
});

test('a spell level is not life, mana or damage', () => {
  const excerpt = '15% Chance to Cast Level 5 Life Tap on Striking\nReplenish Life +7';
  assert.equal(scoreItem(excerpt).stats.hp,0);
  assert.equal(scoreItem(excerpt+'\n+18 to Life').stats.hp,18);
  assert.equal(scoreItem(excerpt).stats.rep,7);
  assert.equal(scoreItem('LEVEL 8 MANA SHIELD (20/20 CHARGES)').stats.mana,0);
  assert.equal(scoreItem('20% Chance to Cast Level 12 Poison Damage').stats.poison_dmg,0);
  assert.equal(scoreItem('+12 Poison Damage over 4 seconds').stats.poison_dmg,12);
  assert.equal(scoreItem('Niveau 8 vie').stats.hp,0);
  assert.equal(scoreItem('5 Life Tap').stats.hp,0);
});

test('several separate cards in a contact sheet cannot produce a single score', () => {
  const {hasItemGrid} = require('../tooltip');
  const group = (x,h=14) => [{cx:x,h,w:170},{cx:x+3,h,w:150}];
  assert.ok(hasItemGrid([group(250),group(600),group(960)]));
  assert.ok(!hasItemGrid([group(250),group(270),group(275)]));
  assert.ok(!hasItemGrid([group(250),group(700),group(850,7)]));
  assert.ok(!hasItemGrid([group(250),group(670)]));
  assert.ok(!hasItemGrid([]));
});

test('rows on the same baseline can belong to distinct cards with independent margins', () => {
  const {hasSeparateColumns} = require('../tooltip');
  const width = 900, height = 300;
  const data = new Uint8ClampedArray(width*height*4);
  const group = (center, sizes) => sizes.forEach((size,i) => {
    for (let y=80+i*24; y<93+i*24; y++) {
      for (let x=center-size/2; x<center+size/2; x++) data[(y*width+x)*4+2] = 192;
    }
  });
  group(450,[790,810,760,800]);
  assert.equal(hasSeparateColumns({width,height,data}),false);
  data.fill(0);
  group(150,[160,220,150,180]);
  assert.equal(hasSeparateColumns({width,height,data}),false);
  group(750,[200,126,180,160]);
  assert.equal(hasSeparateColumns({width,height,data}),true);
});

test('check narrow stems and round zeroes against the image, never against a target score', () => {
  const {findTextBlocks,readTooltip} = require('../tooltip');
  const width = 300, height = 145;
  const data = new Uint8ClampedArray(width*height*4);
  const ink = (x,y,w,h) => {
    for (let i=y; i<y+h; i++) {
      for (let j=x; j<x+w; j++) data[(i*width+j)*4+2] = 220;
    }
  };
  for (const [i,number] of ['11','100','1100','10'].entries()) {
    const y = 8+i*34;
    ink(20,y+8,10,2);
    ink(24,y+4,2,10);
    let x = 38;
    for (const digit of number) {
      const w = digit === '1' ? 4 : 18;
      ink(x,y,w,18);
      x += w+7;
    }
    for (let j=x+12; j<233; j+=12) ink(j,y+5,9,13);
  }
  const {lines} = findTextBlocks({width,height,data});
  assert.equal(lines.length,4);
  const tooltip = {adaptive:true,lines};
  const text = '+] to Dexterity\n+1000 Maximum Stamina\n+1100 to Attack Rating\n+19 to Life';
  const result = readTooltip({text,lines:[{},{},{},{}]},tooltip);
  assert.equal(result,'+11 to Dexterity\n+100 Maximum Stamina\n+1100 to Attack Rating\n+19 to Life');
  assert.ok(tooltip.checkedStrokes);
  assert.equal(readTooltip({text,lines:[{},{}]},tooltip),text);
});

test('Howltusk accounts for seven effects even with repeated letters from OCR', () => {
  const raw = [
    '+2 TO THROWING MASTERY', 'HIT Causes MONsTER TO FLEE +25%', 'KNOcKBACK',
    '+80% ENHANCED DEFENSE', '+5 TO DEXTERITY', 'Magic DAmaAace REDUCED BY 2',
    '+35% DAMAGE TAKEN Goes TO MANA'
  ].join('\n');
  const item = scoreItem(raw);
  assert.deepEqual(item.contributions.map(({label,value,subtotal}) => [label,value,subtotal]), [
    ['Dextérité',5,3.3], ['Maîtrise du lancer',2,0], ['Défense améliorée',80,1.6]
  ]);
  assert.equal(item.score,4.9);
  assert.equal(scoreItem(raw,'caster').score,2.5);
  assert.deepEqual(item.unweighted,[
    'Fuite du monstre touché (25 %)', 'Recul de la cible',
    'Réduction des dégâts magiques (2)', 'Mana récupéré selon les dégâts subis (35 %)'
  ]);
  assert.equal(item.scoredLines,3);
  assert.equal(item.effectCount,7);
  assert.equal(item.stats.mana,0);
  assert.equal(item.stats.dr,0);
  assert.equal(item.stats.dmg,0);
  assert.equal(scoreItem(item.normalized).score,4.9);
  assert.equal(item.notes.length,1);
});

test('the printed values take priority over the item name and the OCR font', () => {
  const item = scoreItem([
    '+1 Te THReWING [MASTERY', 'HIT Causes MeNsTER Te FLEe +12%', 'KN@®CKBACK',
    '+64% ENHANCED DEFENSE', '+3 Teo DEXTERITY', 'Magic DamaGce REDUCED sy 5',
    '+17% Damace TAKEN Gees Te [MANA'
  ].join('\n'));
  assert.equal(item.effectCount,7);
  assert.equal(item.stats.skills,1);
  assert.equal(item.score,3.3);
  assert.deepEqual(item.unweighted,[
    'Fuite du monstre touché (12 %)', 'Recul de la cible',
    'Réduction des dégâts magiques (5)', 'Mana récupéré selon les dégâts subis (17 %)'
  ]);
  assert.equal(scoreItem('HOWLTUSK\nGREAT HELM\nDEFENSE: 64\nREQUIRED STRENGTH: 63').effectCount,0);
});

test('French masteries, fear, knockback and mana returned after damage', () => {
  const text = [
    '+2 à la maîtrise du lancer', 'Le monstre touché s’enfuit 25 %', 'Recul',
    'Défense augmentée de +80 %', '+5 à la dextérité', 'Dégâts magiques réduits de 2',
    '35 % des dégâts vont au mana'
  ].join('\n');
  const item = scoreItem(text);
  assert.equal(item.score,4.9);
  assert.equal(scoreItem(text,'caster').score,2.5);
  assert.equal(item.effectCount,7);
  assert.equal(item.stats.skills,2);
  assert.equal(item.unweighted.length,4);
  assert.equal(item.stats.mana,0);
  assert.equal(item.stats.dr,0);
});

test('keep damage and mana from other lines separate from conditional effects', () => {
  const item = scoreItem([
    'Magic Damage Reduced by 12', 'Damage Reduced by 7', '+15% Damage Taken Goes To Mana',
    '+40 to Mana', 'Hit Causes Monster to Flee +17%', 'Knockback'
  ].join('\n'));
  assert.equal(item.stats.dr,7);
  assert.equal(item.stats.mana,40);
  assert.equal(item.score,5.3);
  assert.equal(item.effectCount,6);
  assert.equal(scoreItem('Magic Damage Reduced by 2\nKnockback').score,0);
  assert.equal(scoreItem('35% Damage Taken Goes To Mana').score,0);
  assert.equal(scoreItem('15% Damage Taken Goes To Mana\n+22 to Mana','caster').score,2);
  assert.equal(scoreItem('Hit Causes Monster to Flee').effectCount,0);
  assert.equal(scoreItem('Knockback Resistance').effectCount,0);
});

test('only a genuine skill level can provide Throwing Mastery points', () => {
  for (const text of ['Howltusk', 'Throwing Mastery', 'Level 2 Throwing Mastery (12/12 Charges)',
    '+2% to Throwing Mastery', '-2 to Throwing Mastery', '20% Chance to Cast Level 3 Throwing Mastery',
    '+2 to Throwing Mastery (10/20 Charges)', 'Required Level: 2\nThrowing Mastery']) {
    assert.equal(scoreItem(text).stats.skills,0,text);
  }
  assert.equal(scoreItem('+3 to Throwing Mastery (Barbarian Only)').stats.skills,3);
  const a = scoreItem('+1 to All Skills\n+2 to Throwing Mastery');
  assert.equal(a.stats.skills,1);
  assert.equal(a.contributions[0].label,'Compétences');
  const b = scoreItem('+2 to Throwing Mastery\n+1 to All Skills');
  assert.equal(b.stats.skills,2);
  assert.equal(b.score,11);
  assert.equal(b.score,a.score);
  assert.equal(b.contributions[0].label,'Compétences');
  assert.equal(scoreItem(b.normalized,'throw').contributions[0].label,'Maîtrise du lancer');
  assert.ok(b.notes.some(line=>line.includes('compatible')));
});

test('Bone Rend counts seven bonuses and explains all thirteen lines', () => {
  const raw = [
    '+50 Te ATTACK RATING AGAINST UNDEAD', '175% DAMAGE Te UNDEAD',
    '3% LIFE ST@LEM PER HIT', '3% Manas STOLEN PER HIT', 'Damace REDUCED sy 7',
    'Macc Damace Rebpucep sy 2', '+61% ENHANCED Dama GE', 'ADDS 3-14 CæLD DAMAGE',
    'Apos 1-8 LIGHTNING DAMAGE', 'Abbs 1-4 FIRE DAMAGE', '+32 Te ATTACK RATING',
    'EN@CK5ACK', 'SecreTeb (3)'
  ].join('\n');
  const a = scoreItem(raw);
  assert.deepEqual(Object.fromEntries(a.contributions.map(row => [row.key,row.value])),
    {leech:3, dr:7, ed:61, ar:32, cold_dmg:3, fire_dmg:1, lightning_dmg:1});
  assert.equal(a.stats.ar,50);
  assert.equal(a.score,19.3);
  assert.equal(scoreItem(raw,'caster').score,3.3);
  assert.equal(a.scoredLines,7);
  assert.equal(a.effectCount,13);
  assert.deepEqual(a.extraRatings,['+32']);
  assert.match(a.notes[0],/\+32.*\+50 contre les morts-vivants/);
  assert.deepEqual(a.unweighted, [
    'Recul de la cible', 'Vol de mana (3%)', 'Réduction des dégâts magiques (2)',
    'Dégâts contre les morts-vivants (175 %)', 'Châsses (3)'
  ]);
  assert.equal(scoreItem(a.normalized).score,19.3);
});

test('attack ratings retain their order, target and unit, excluding penalties and variable rolls', () => {
  const general = scoreItem('+32 to Attack Rating\n+50 to Attack Rating against Undead');
  assert.equal(general.stats.ar,32);
  assert.deepEqual(general.extraRatings,['+50 contre les morts-vivants']);
  assert.equal(general.effectCount,2);
  assert.equal(general.score,2.8);
  assert.match(general.notes[0],/\+32.*\+50 contre les morts-vivants/);
  const multiple = scoreItem('+25 au score d’attaque contre les démons\n' +
    '-6 to Attack Rating\n+10-20 to Attack Rating\n5% Bonus to Attack Rating');
  assert.equal(multiple.stats.ar,25);
  assert.deepEqual(multiple.extraRatings,['+5 %']);
  assert.deepEqual(multiple.variable,['+10-20']);
  assert.equal(multiple.effectCount,2);
  assert.equal(scoreItem('+20 to Attack Rating\nAttack Rating').effectCount,1);
});

test('conditional damage and socket counts remain outside physical and enhanced damage', () => {
  const a = scoreItem([
    '150 % de dégâts contre les morts-vivants', '+65% de dégâts contre les démons',
    'Sertie (2)', '+88% Enhanced Damage', '8% Mana Stolen per Hit'
  ].join('\n'));
  assert.equal(a.score,7.3);
  assert.equal(a.stats.dmg,0);
  assert.equal(a.stats.mana,0);
  assert.equal(a.effectCount,5);
  assert.deepEqual(a.unweighted, [
    'Vol de mana (8%)', 'Dégâts contre les morts-vivants (150 %)',
    'Dégâts contre les démons (65 %)', 'Châsses (2)'
  ]);
  assert.equal(scoreItem('Socketed (4)\n+80% Damage to Demons').score,0);
  assert.equal(scoreItem('Socketed\n-80% Damage to Demons\n25-80% Damage to Undead').effectCount,0);
});

test('contextual OCR repairs preserve new values, including genuine 6 and 8', () => {
  const text = '+60 to Attack Rating\n176% Damage to Undead\n8% Life Stolen per Hit\n' +
    '8% MANA STRLEN PER HIT\n+86% ENHANCED Dafa GE\nADDS 8-16 CèLD DAMAGE\n' +
    'ADOS 6-8 LIGHTNING DAMAGE\nENOCKBACK\nSecrereo (4)';
  const a = scoreItem(text);
  assert.equal(a.stats.ar,60);
  assert.equal(a.stats.ed,86);
  assert.equal(a.stats.leech,8);
  assert.equal(a.stats.cold_dmg,8);
  assert.equal(a.stats.lightning_dmg,6);
  assert.equal(a.stats.dmg,0);
  assert.deepEqual(a.unweighted,['Recul de la cible','Vol de mana (8%)',
    'Dégâts contre les morts-vivants (176 %)','Châsses (4)']);
  assert.equal(scoreItem('Bone Rend\nGreat Axe\nTwo-Hand Damage: 14 to 48').effectCount,0);
});

test('only an isolated glyph with the upper left gap of a 3 can replace an OCR 8', () => {
  const {openThree,readTooltip} = require('../tooltip');
  function glyph(closed) {
    const width=21, height=31;
    const data=new Uint8ClampedArray(width*height*4).fill(255);
    for (let y=0;y<height;y++) {
      for (let x=0;x<width;x++) {
        const cap = y < 7 && x >= 2 && x < 17;
        const right = x >= 11 && x <= 16 && y <= 16;
        const bowl = Math.abs(Math.hypot(x-10,y-21)-7) < 3;
        const stem = closed && x >= 2 && x <= 6 && y < 15;
        if (cap || right || bowl || stem) data[4*(y*width+x)] = 0;
      }
    }
    return {width,height,data};
  }
  const patch=glyph(false);
  assert.equal(openThree(patch),true);
  assert.equal(openThree(glyph(true)),false);
  assert.equal(openThree({...patch,width:40}),false);
  const canvas={getContext:()=>({getImageData:()=>patch})};
  const tooltip={canvas,lines:[]};
  const word={text:'8%',symbols:[
    {text:'8',bbox:{x0:0,y0:0,x1:21,y1:31}},
    {text:'%',bbox:{x0:23,y0:0,x1:40,y1:31}}
  ]};
  const input={text:'8% Life Stolen per Hit',lines:[{words:[word]}]};
  assert.equal(readTooltip(input,tooltip),'3% Life Stolen per Hit');
  assert.equal(tooltip.checkedThree,true);
  assert.equal(tooltip.checkedFive,undefined);
  word.symbols[1].bbox.x0=12;
  assert.equal(readTooltip(input,tooltip),input.text);
  assert.equal(readTooltip(input,null),input.text);
});
