'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readItem, readEquipment, scoreItem} = require('../scoring');
const {profiles,slots} = require('../rating');
const series = require('./series.json');

const score = (...args) => scoreItem(...args).score;
const row = (item,key) => item.contributions.find(entry => entry.key === key);

test('the full weight is reached at the reference roll, not at a large arbitrary OCR value', () => {
  const ring = {slot:'ring'};
  assert.equal(score('+20 to Life','melee',ring),12.5);
  assert.equal(score('+40 to Life','melee',ring),25);
  assert.equal(score('+99000 to Life','melee',ring),25);
  assert.equal(score('+10% Faster Cast Rate','caster',ring),31);
  assert.equal(score('+10% Faster Cast Rate','caster',{slot:'weapon'}),7.5);
  assert.equal(score('30% Faster Run/Walk','caster',{slot:'boots'}),32);
  assert.ok(score('+2 to All Skills','caster') > score('+100 to Mana','caster'));
  assert.ok(score('+2 to All Skills') > score('+500% Enhanced Defense'));
  assert.equal(score('+6 to Mana','caster'),0.5);
  assert.equal(score('80% Enhanced Defense'),1.6);
});

test('damage reduction in points and in percent has different value', () => {
  assert.equal(score('Damage Reduced By 15'),8);
  assert.equal(score('Damage Reduced By 15%'),18);
  assert.equal(score('Dégâts physiques réduits de 15 %'),18);
  assert.equal(score('Magic Damage Reduced by 15'),0);
});

test('all resistances apply to four elements and cap individually', () => {
  const text = '+10 to All Resistances\nFire Resist +20%';
  const context = {resistances:{fire:70,cold:75,lightning:80,poison:-35}};
  assert.equal(score('Fire Resist +10%'),3);
  assert.equal(score('Toutes les résistances +10'),12);
  const a = scoreItem(text,'melee',context);
  assert.equal(a.stats.res,30);
  assert.equal(row(a,'res').amount,15);
  assert.equal(a.score,4.5);
  assert.deepEqual(a.elementsUsed.map(r => [r.before,r.after,r.useful]),[
    [70,75,5],[75,75,0],[80,75,0],[-35,-25,10]
  ]);
  assert.equal(score(text,'melee',{...context,caps:{lightning:95,fire:85}}),10.5);
  assert.equal(score('Résistance au froid +30 %','melee',context),0);
});

test('cap increases, resistance penalties and enemy resistance are separate', () => {
  const text = '+5% to Maximum Lightning Resist';
  assert.equal(score(text),0);
  assert.equal(score(text,'melee',{resistances:{lightning:80}}),1.5);
  assert.equal(score(text,'melee',{resistances:{lightning:105},caps:{lightning:95}}),0);
  assert.equal(score('Fire Resist -30%\nPoison Resist +70%'),12);
  assert.equal(score('Fire Resist -30%\nPoison Resist +70%','melee',{resistances:{fire:105}}),21);
  assert.equal(score('-30% To Enemy Fire Resistance\nPoison Resist +70%'),21);
  assert.equal(score('Fire Resist -30%'),0);
});

test('FCR needs a real threshold with a character and an explicit starting value', () => {
  const fcr = '+10% Faster Cast Rate';
  const cast = (character, before) => score(fcr,'caster',{character,fcr:{before}});
  assert.equal(cast('sorceress',94),0);
  assert.equal(cast('sorceress',95),20.8);
  assert.equal(cast('lightning',95),0);
  assert.equal(cast('lightning',107),20.8);
  assert.equal(cast('paladin',65),20.8);
  assert.equal(cast('necromancer',115),20.8);
  assert.equal(cast('necromancer',125),0);
  assert.equal(cast('sorceress',0),20.8);
  assert.equal(cast('sorceress',undefined),13);
  assert.equal(score(fcr,'melee'),0);
  assert.equal(score(fcr,'caster',{character:'sorceress',fcr:{before:95,target:120}}),0);
});

test('IAS uses the supplied next threshold, with an explicit proportional fallback', () => {
  const ias = '+10% Increased Attack Speed';
  assert.equal(score(ias,'melee',{ias:{before:34,target:45}}),0);
  assert.equal(score(ias,'melee',{ias:{before:35,target:45}}),17.6);
  assert.equal(score(ias,'melee',{ias:{before:45,target:45}}),0);
  assert.equal(score(ias,'melee',{ias:{before:45}}),11);
  assert.equal(score(ias,'caster'),0);
});

test('a skill must fit its class and use, regardless of the ordering of bonuses', () => {
  const mastery = '+2 to Throwing Mastery';
  assert.equal(score(mastery),0);
  assert.equal(score(mastery,'caster'),0);
  assert.equal(score(mastery,'throw'),25);
  const bow = '+2 to Bow and Crossbow Skills (Amazon Only)';
  assert.equal(score(bow),0);
  assert.equal(score(bow,'bow',{character:'amazon'}),25);
  assert.equal(score(bow,'bow',{character:'sorceress'}),0);
  assert.equal(score('+2 aux niveaux de compétence du druide','caster',{character:'paladin'}),0);
  assert.equal(score('+2 to Sorceress Skill Levels','caster',{character:'lightning'}),32);
  for (const text of [mastery+'\n+1 to All Skills','+1 to All Skills\n'+mastery]) {
    assert.equal(score(text,'caster'),16);
    assert.equal(score(text,'throw'),25);
  }
});

test('a general attack bonus supersedes an earlier conditional one, without dropping the evidence', () => {
  const target = '+50 to Attack Rating against Undead';
  const general = '+32 to Attack Rating';
  assert.equal(score(target),0);
  for (const raw of [target+'\n'+general,general+'\n'+target]) {
    const item = scoreItem(raw);
    assert.equal(item.score,score(general));
    assert.equal(item.effectCount,2);
    assert.equal(row(item,'ar').value,32);
    assert.match(item.notes.join(' '),/50 contre les morts-vivants/);
  }
});

test('read the two endpoints of damage, never the endpoints of a variable affix', () => {
  const english = 'Adds 3-14 Cold Damage\nAdds 1-8 Lightning Damage\nAdds 1-4 Fire Damage';
  const french = 'Ajoute 3 à 14 dégâts de froid\nAjoute 1 à 8 pts de dégâts de foudre\nAjoute 1 à 4 dégâts de feu';
  const item = scoreItem(english);
  assert.deepEqual(item.ranges,readItem(french).ranges);
  assert.equal(row(item,'cold_dmg').amount,8.5);
  assert.equal(row(item,'fire_dmg').amount,2.5);
  assert.equal(row(item,'lightning_dmg').amount,4.5);
  assert.ok(score('Adds 1-50 Lightning Damage') > score('Adds 1-3 Lightning Damage'));
  assert.equal(score(english,'caster'),0);
  assert.equal(score('+150-200% Enhanced Damage'),0);
  assert.equal(score('Adds 14-3 Cold Damage'),0);
  assert.equal(row(scoreItem('+3 to Maximum Damage'),'dmg').amount,1.5);
});

test('the header supplies the slot but can never inject extra bonuses', () => {
  assert.equal(readEquipment('BELT').slot,'belt');
  assert.equal(readEquipment('GREAT HELM').slot,'helm');
  assert.equal(readEquipment('Charme majeur de vie').slot,'grand');
  assert.equal(readEquipment('Gants de cuir').slot,'gloves');
  assert.equal(readEquipment('Ring').slot,'ring');
  assert.equal(readEquipment('+2 to Bow and Crossbow Skills (Amazon Only)').slot,'general');
  assert.equal(readEquipment('Smite Damage: 14 to 48').slot,'shield');
  assert.equal(readEquipment('Amulet\nRing').slot,'general');
  const a = scoreItem('+20 to Life','melee',{heading:'Ring\n+20 to Strength'});
  assert.equal(a.stats.str,0);
  assert.equal(a.score,12.5);
  assert.equal(scoreItem('Belt\n+20 to Life','melee',{slot:'ring'}).score,12.5);
  assert.throws(() => scoreItem('','constructor'),RangeError);
  assert.throws(() => scoreItem('','melee',{slot:'invalid'}),RangeError);
});

test('a failed header read keeps equipment present in the main transcription', () => {
  const plate = 'Archon Plate\nAll Resistances +30';
  const partial = {heading:'DURABILITY: 67 of 67\nREQUIRED LEVEL: 63'};
  assert.equal(scoreItem(plate,'melee',partial).slot,'armor');
  assert.equal(score(plate,'melee',partial),score(plate));
  assert.equal(scoreItem('Grand charme toxique\n+90 pts de dégâts de poison en 5 s','melee',partial).slot,'large');
  assert.equal(scoreItem('+2 to Bow and Crossbow Skills (Amazon Only)','bow',partial).slot,'general');
});

test('Hellplague keeps all six effects, including the duration and unweighted mana leech', () => {
  const text = [
    '+2 TÆ®& FINE SKILLS', '+75% Enhanced Damage', 'Adds 25-75 Fire Damage',
    'Adds 28-56 Poison Damage @ver 6 Seconds', '5% Mana Stolen Per Hit', '5% Life Stolen Per Hit'
  ].join('\n');
  const context = {heading:'Long Sword\nOne-Hand Damage: 7 to 35'};
  const item = scoreItem(text,'melee',context);
  assert.equal(item.effectCount,6);
  assert.equal(item.score,31.7);
  assert.equal(item.weapon.average,21);
  assert.equal(row(item,'skills').label,'Compétences de feu');
  assert.equal(row(item,'ed').value,75);
  assert.equal(row(item,'ed').subtotal,0);
  assert.equal(row(item,'leech').value,5);
  assert.equal(item.stats.mana,0);
  assert.deepEqual(item.unweighted,['Vol de mana (5%)']);
  assert.deepEqual(item.ranges,{fire_dmg:[25,75],poison_dmg:[28,56]});
  assert.equal(row(item,'poison_dmg').reason,'Moyenne de 42 sur 6 s');
  assert.equal(score(text,'caster',context),25.3);
  for (const profile of ['throw','bow']) assert.ok(scoreItem(text,profile,context).incompatible);
});

test('fire skills and poison durations follow the actual text in English and French', () => {
  const text = 'Hellplague\n+76% Enhanced Damage\nAdds 26-76 Fire Damage\n6% Life Stolen Per Hit';
  const item = scoreItem(text);
  assert.equal(item.stats.ed,76);
  assert.deepEqual(item.ranges.fire_dmg,[26,76]);
  assert.equal(item.stats.leech,6);
  assert.equal(item.stats.skills,0);
  assert.equal(item.poisonSeconds,0);
  const fr = scoreItem('+3 aux compétences de feu\nAjoute 18 à 46 dégâts de poison en 8 secondes');
  assert.equal(row(fr,'skills').label,'Compétences de feu');
  assert.equal(row(fr,'poison_dmg').reason,'Moyenne de 32 sur 8 s');
  assert.equal(row(scoreItem('+90 pts de dégâts de poison en 5 s'),'poison_dmg').reason,'Sur 5 s');
  assert.equal(scoreItem('Adds 14-29 Poison Damage\nRegenerate Mana over 3 Seconds').poisonSeconds,0);
  assert.equal(score('Adds 28-56 Poison Damage Over 6 Seconds'),score('Adds 28-56 Poison Damage'));
});

test('weapon damage uses the displayed range once, and only a known cadence yields a rate', () => {
  const raw = 'Great Axe\nTwo-Hand Damage: 14 to 48\nAxe Class - Very Fast Attack Speed';
  const affixes = '\n+61% Enhanced Damage\nAdds 2-8 Damage';
  const hit = scoreItem(raw+affixes);
  assert.equal(hit.weapon.average,31);
  assert.equal(hit.weapon.dps,null);
  assert.equal(hit.score,score(raw));
  assert.equal(row(hit,'ed').subtotal,0);
  assert.equal(row(hit,'dmg').subtotal,0);
  assert.equal(score('Dégâts à deux mains : 14 à 48'),hit.score);
  assert.equal(score('Twe-HAND DAMAGE: [4 Tæ 48'),hit.score);
  assert.equal(score('Two-Hand Damage: 48 to 14'),0);
  const rate = aps => scoreItem(raw+affixes+'\n+30% Increased Attack Speed','melee',{weapon:{aps}});
  assert.equal(rate(2.5).weapon.dps,77.5);
  assert.equal(row(rate(2.5),'ias').subtotal,0);
  assert.ok(rate(3).score > rate(2).score);
  assert.equal(score(raw,'caster'),0);
  assert.equal(scoreItem(raw,'melee',{weapon:{min:30,max:80,aps:2}}).weapon.dps,110);
  assert.equal(scoreItem(raw,'melee',{weapon:{min:50,max:10}}).weapon,null);
});

test('the flat Damage + modifier and separate throwing range are preserved', () => {
  const grief = 'One-Hand Damage: 31 to 35\nDamage +396';
  assert.equal(scoreItem(grief).weapon.average,429);
  assert.equal(row(scoreItem(grief),'dmg').subtotal,0);
  const javelin = 'Throw Damage: 181 to 347\nOne-Hand Damage: 160 to 293';
  assert.equal(scoreItem(javelin,'melee').weapon.average,226.5);
  assert.equal(scoreItem(javelin,'throw').weapon.average,264);
  assert.equal(scoreItem('Two-Hand Damage: 30 to 90\nOne-Hand Damage: 12 to 54').weapon,null);
});

test('when no context is supplied, all items cannot be excellent and unlike builds keep different priorities', () => {
  const item = file => series.find(r => r.file===file);
  for (const profile of ['melee','caster']) {
    assert.ok(series.some(r => r[profile] < 25));
    assert.ok(series.some(r => r[profile] >= 80));
    assert.ok(series.filter(r => r[profile] >= 80).length < series.length/2);
    assert.ok(item('viper4.jpg')[profile] > item('viper2.jpg')[profile]);
    assert.ok(item('wt3.png')[profile] > item('wt4.png')[profile]);
  }
  assert.ok(item('grf1.png').melee > item('grf1.png').caster);
  assert.ok(item('mon0.jpg').caster > item('mon0.jpg').melee);
  assert.ok(item('tit2.png').melee > item('tit4.jpg').melee);
  assert.ok(item('gl0.jpg').bow > item('gl0.jpg').melee);
});

test('score is bounded and reconciles with the rows for all slots, roles and extreme values', () => {
  const raw = ['+999 to All Skills','+999 to Vitality','+999 to Dexterity','+999 to Life',
    '+999% Faster Cast Rate','+999% Increased Attack Speed','+999% Enhanced Defense',
    'All Resistances +999','+999 to Mana','+999% Better Chance of Getting Magic Items'].join('\n');
  for (const slot of Object.keys(slots)) {
    for (const profile of Object.keys(profiles)) {
      const item = scoreItem(raw,profile,{slot});
      assert.equal(item.score,100);
      assert.equal(item.total,Math.round(item.contributions.reduce((sum,c) => sum+c.subtotal,0)*10)/10);
      assert.ok(item.contributions.every(c => c.subtotal >= 0 && c.subtotal <= c.weight));
      assert.match(item.notes.join(' '),/plafonné/);
    }
  }
});

test('recognized weapon families cannot earn attack points for the wrong profile', () => {
  const axe = 'Great Axe\nTwo-Hand Damage: 14 to 48\n+61% Enhanced Damage';
  const javelin = 'Javelin\nThrow Damage: 60 to 120\nOne-Hand Damage: 35 to 65';
  const bow = 'Bow\nTwo-Hand Damage: 28 to 98\n20% Increased Attack Speed';
  assert.ok(score(axe,'melee') > 0);
  assert.equal(score(axe,'throw'),0);
  assert.equal(score(axe,'bow'),0);
  assert.equal(score(javelin,'bow'),0);
  assert.ok(score(javelin,'melee') > 0 && score(javelin,'throw') > 0);
  assert.equal(score(bow,'melee'),0);
  assert.ok(score(bow,'bow') > 0);
  assert.equal(score('One-Hand Damage: 92 - 130 to 180 - 210'),0);
  assert.equal(scoreItem('25% BETTER CHANCE OF GETTING [Magic [TEMS').stats.mf,25);
});

test('French skill abbreviations, individual spells and class-specific attack trees', () => {
  const druid = '+2 aux niv. de comp. du druide';
  assert.equal(score(druid,'caster',{character:'druid'}),32);
  assert.equal(score(druid,'caster',{character:'amazon'}),0);
  const spells = readItem('+2 à Armure de gel (Sorcière uniquement)\n+3 à Épieu de glace (Sorcière uniquement)');
  assert.deepEqual(spells.skillBonuses.map(s => s.value),[2,3]);
  assert.equal(readItem('+2 en comp. de poison et d’os (Nécromancien uniquement)').stats.skills,2);
  const bow = '+2 à l’arc et à l’arbalète (Amazone uniquement)';
  const javelin = '+2 au javelot et à la lance (Amazone uniquement)';
  assert.equal(readItem(bow).skillBonuses[0].type,'bow');
  assert.equal(readItem(javelin).skillBonuses[0].type,'javelin');
  assert.equal(readEquipment(bow+'\n'+javelin).slot,'general');
  assert.equal(score(bow,'melee'),0);
  assert.equal(score(javelin,'bow'),0);
  assert.equal(score(javelin,'throw'),25);
  assert.equal(readItem('5% de chances de lancer Blizzard - niv. 16 quand touché').stats.skills,0);
  for (const text of ['+5 à la force (Barbare uniquement)','+5 to Strength (Barbarian Only)']) {
    assert.equal(readItem(text).stats.str,5);
    assert.equal(readItem(text).stats.skills,0);
  }
});

test('French enemy resistance, maximum resistance and the wearer’s own modifiers stay distinct', () => {
  for (const sign of ['-','+','']) {
    const raw = sign+'19% à la résistance à la foudre de l’ennemi\nRésistance au feu +21%';
    const item = scoreItem(raw);
    assert.equal(item.stats.res,21);
    assert.equal(item.resistanceChanges.lightning.penalty,0);
    assert.equal(item.score,score('Fire Resist +21%'));
  }
  const cap = scoreItem('+15% au max. de résistance au froid','melee',{resistances:{cold:92}});
  assert.equal(cap.stats.res,0);
  assert.equal(cap.resistanceChanges.cold.increase,15);
  assert.equal(cap.elementsUsed[0].useful,15);
  assert.equal(readItem('-12% à la résistance au froid').resistanceChanges.cold.penalty,12);
});

test('read flat elemental damage, enhanced damage, deadly strike and percentage attack rating', () => {
  const raw = '+120 Fire Damage\n+232% de dégâts supplémentaires\n35% de chances de coup mortel\n5% de bonus au score d’attaque';
  const item = scoreItem(raw);
  assert.equal(item.stats.fire_dmg,120);
  assert.equal(item.stats.ed,232);
  assert.equal(item.stats.ds,35);
  assert.equal(item.stats.ar,5);
  assert.equal(item.ratings[0].percent,true);
  assert.equal(readItem('+12 pts de dégâts de foudre').stats.lightning_dmg,12);
  assert.deepEqual(readItem('Ajoute 1 à 50 points de dégâts de foudre').ranges.lightning_dmg,[1,50]);
  for (const text of ['+15% to Fire Skill Damage','+10% aux dégâts de feu','+40% de dégâts supplémentaires contre les démons',
    'Level 5 Fire Damage','-12 Cold Damage','+10% to Enemy Fire Resistance']) {
    assert.deepEqual(readItem(text).bonuses,[],text);
  }
});

test('typed and split weapon ranges keep hand and throw damage separate', () => {
  const both = 'Throw Damage: 106 to 293\nOne-Hand Damage: 106 to 206';
  const weapon = readEquipment(both,'Ceremonial Javelin');
  assert.deepEqual(weapon.damage,{hand:{min:106,max:206},throw:{min:106,max:293}});
  assert.equal(weapon.weaponType,'throw');
  const raw = '+2 to Minimum Damage\n+2 to Maximum Damage\n+46 to Maximum Damage (Based on Character Level)';
  const item = scoreItem(raw,'melee',{heading:'Cryptic Sword\nOne-Hand Damage: 29 to 503'});
  assert.equal(item.effectCount,3);
  assert.deepEqual(item.damageBounds.map(d => d.value),[2,2,46]);
  assert.equal(row(item,'dmg').subtotal,0);
  assert.equal(item.score,score('Cryptic Sword\nOne-Hand Damage: 29 to 503'));
  assert.equal(row(scoreItem(raw),'dmg').amount,25);
});

test('identify the base and ignore unrelated words in an item name or skill', () => {
  for (const [slot,examples] of Object.entries({
    belt:['Mithril Coil','Belt Size: +12 Slots'], armor:['Wire Fleece','Dusk Shroud','Linceul crépusculaire'],
    helm:['Grand Crown','Tiare','Bandeau','Chapeau de guerre','Corona'],
    shield:['Targe d’Akaran','Grimoire blasphématoire','Chances de bloquer : 37%'],
    gloves:['Imp Claw\nVampirebone Gloves']
  })) for (const text of examples) assert.equal(readEquipment(text).slot,slot,text);
  for (const base of ['Feral Claws','Claw Class - Slow Attack Speed','Quarterstaff','Thresher','Sceptre de puissance','Dague à rouelles']) {
    assert.equal(readEquipment(base).weaponType,'melee',base);
    assert.equal(scoreItem('+20% Increased Attack Speed','bow',{heading:base}).score,0);
  }
  assert.equal(readEquipment('Winged Knife').weaponType,'throw');
  assert.equal(readEquipment('+3 à Armure de glace (Sorcière uniquement)').slot,'general');
  assert.equal(readEquipment('Ring\n+20% Increased Chance of Blocking').slot,'ring');
  assert.equal(readEquipment('Anneau\n+20% de chances de bloquer').slot,'ring');
  assert.equal(readEquipment('Anneau\nChance de bloquer +5%').slot,'ring');
});

test('catalogue rolls in parentheses, with tildes and in a header are never fixed damage', () => {
  const item = scoreItem('+(180 - 220)% Enhanced Defense\n+10~19% to Fire Skill Damage\n20-30 to Energy\nAdds 1-50 Lightning Damage');
  assert.deepEqual(item.variable,['+180-220%','+10-19%','20-30']);
  assert.equal(item.stats.defense,0);
  assert.deepEqual(item.ranges.lightning_dmg,[1,50]);
  const weapon = scoreItem('+12 to Dexterity','bow',{heading:'Bow\nTwo-Hand Damage: 35 to 241-547\n+99 to Life'});
  assert.deepEqual(weapon.variable,['241-547']);
  assert.equal(weapon.weapon,null);
  assert.equal(weapon.stats.hp,0);
  assert.deepEqual(scoreItem('One-Hand Damage: 35 - 105').variable,[]);
  const variable = 'One-Hand Damage: 92 - 130 to 81 - 206\nThrow Damage: 92 - 202 to 81 - 293';
  const itemWithRanges = scoreItem('Adds 25-50 Damage','throw',{heading:variable});
  assert.deepEqual(itemWithRanges.variable,['92-130','81-206','92-202','81-293']);
  assert.deepEqual(itemWithRanges.ranges.dmg,[25,50]);
  assert.equal(itemWithRanges.weapon,null);
  assert.deepEqual(readItem('', 'Dégâts de lancer : 11-14 à 42-50').variable,['11-14','42-50']);
  assert.deepEqual(readItem('', 'One-Hand Damage: 92 - 130to 81 - 2').variable,['92-130']);
});

test('a fragment of a number in the body cannot duplicate a complete variable header', () => {
  const body = 'One-Hand Damage: [74-179 Te 514-528\n+385-399% Enhanced Damage\n12-15% Life Stolen per Hit';
  const heading = 'Berserker Axe\nOne-Hand Damage: 174-179 to 514-528';
  const item = scoreItem(body,'melee',{heading});
  assert.deepEqual(item.variable,['+385-399%','12-15%','174-179','514-528']);
  assert.equal(item.weapon,null);
  assert.equal(item.score,0);
  assert.deepEqual(readItem(heading,heading).variable,['174-179','514-528']);
  assert.deepEqual(readItem('One-Hand Damage: ?74-179 to 514-528').variable,[]);
});
