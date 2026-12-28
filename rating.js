'use strict';

// Reference rolls and maximum points are estimates of usefulness for this
// tool. They are deliberately separate from the mechanical breakpoints.
const itemRating = (() => {
  const profiles = {melee:'Corps à corps', caster:'Lanceur de sorts', throw:'Lancer d’armes', bow:'Arc et arbalète'};
  const slots = {
    general:'Général', weapon:'Arme', shield:'Bouclier', helm:'Casque', armor:'Armure',
    gloves:'Gants', belt:'Ceinture', boots:'Bottes', amulet:'Amulette', ring:'Anneau',
    small:'Charme · 1 case', large:'Charme · 2 cases', grand:'Charme · 3 cases'
  };
  const elements = {fire:'Feu', cold:'Froid', lightning:'Foudre', poison:'Poison'};
  const fmt = n => n.toLocaleString('fr-FR', {maximumFractionDigits:2});
  const round = n => Math.round((n + Number.EPSILON) * 10) / 10;
  const valid = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const rule = (reference, melee, caster, ranged = melee) => ({reference, melee, caster, throw:ranged, bow:ranged});

  // rule(reference roll, melee points, caster points, optional ranged points).
  // Slots override only the statistics that change the comparison materially.
  const base = {
    hp:rule(60,22,22), vit:rule(25,18,18), str:rule(25,16,9,14), dex:rule(20,13,5,17),
    res:rule(100,30,30), ias:rule(20,22,0), fcr:rule(20,0,26), skills:rule(2,22,32,25),
    leech:rule(8,14,0), cb:rule(35,23,0,12), ds:rule(30,18,0), ed:rule(300,25,0),
    dr:rule(15,8,7), drPercent:rule(15,18,16), lapk:rule(12,4,1), mapk:rule(5,3,7),
    mf:rule(50,11,11), rep:rule(15,5,5), ar:rule(150,13,0), arPercent:rule(60,10,0),
    dmg:rule(20,18,0), frw:rule(30,10,10), mana:rule(100,4,9), defense:rule(200,4,3),
    stamina:rule(60,1,1), cold_dmg:rule(40,6,0), fire_dmg:rule(40,6,0),
    lightning_dmg:rule(40,6,0), poison_dmg:rule(150,5,0)
  };
  const charm = {
    skills:rule(1,40,48), mf:rule(7,28,28), frw:rule(3,22,22),
    str:rule(2,15,8), dex:rule(2,15,8,18), mana:rule(17,5,14)
  };
  const bySlot = {
    general:{},
    weapon:{
      // Use physical damage per hit OR per second, never both.
      hit:rule(450,60,0), dps:rule(1350,74,0), skills:rule(3,24,38,27),
      fcr:rule(40,0,30), ias:rule(40,22,0), res:rule(140,24,25),
      ed:rule(350,25,0), dmg:rule(100,18,0), damagePlus:rule(450,60,0),
      str:rule(25,11,7), dex:rule(25,11,4,14), leech:rule(10,11,0), frw:rule(30,7,7)
    },
    shield:{
      skills:rule(2,23,28), fcr:rule(35,0,26), res:rule(160,35,35), drPercent:rule(35,31,31),
      vit:rule(25,16,16), mana:rule(110,4,7)
    },
    helm:{skills:rule(2,25,33), hp:rule(90,22,22), ias:rule(20,20,0), leech:rule(10,16,0)},
    armor:{
      skills:rule(2,26,32), ed:rule(300,36,0), fcr:rule(30,0,28), res:rule(140,34,34),
      frw:rule(45,15,15), str:rule(50,23,15), mf:rule(80,13,13)
    },
    gloves:{
      ias:rule(20,32,0), fcr:rule(20,0,38), skills:rule(2,27,32,31),
      dex:rule(15,16,6,20), str:rule(15,16,9), res:rule(70,30,30), cb:rule(10,18,0,10)
    },
    belt:{
      skills:rule(1,22,37), fcr:rule(20,0,36), res:rule(75,34,34), str:rule(30,23,13),
      hp:rule(60,28,28), drPercent:rule(15,26,24)
    },
    boots:{
      frw:rule(30,32,32), res:rule(105,42,42), dex:rule(10,12,6,16), mf:rule(50,16,16),
      vit:rule(15,15,15), dmg:rule(20,23,0), cb:rule(15,18,0,10), ds:rule(15,15,0)
    },
    amulet:{skills:rule(2,27,36), fcr:rule(20,0,28), res:rule(100,32,32), mf:rule(35,12,12)},
    ring:{
      skills:rule(1,24,32), fcr:rule(10,0,31), hp:rule(40,25,25), res:rule(60,32,32),
      leech:rule(8,22,0), dmg:rule(6,17,0), ar:rule(120,21,0), str:rule(20,19,12),
      dex:rule(15,16,7,20), mana:rule(90,5,12), mf:rule(25,14,14)
    },
    small:{...charm, hp:rule(20,42,42), res:rule(20,40,40), dmg:rule(1.5,33,0), ar:rule(20,25,0)},
    large:{
      ...charm, hp:rule(35,40,40), res:rule(32,40,40), dmg:rule(3,33,0), ar:rule(40,25,0),
      str:rule(5,15,8), dex:rule(5,15,8,18), mana:rule(34,5,14), frw:rule(5,22,22)
    },
    grand:{
      ...charm, hp:rule(45,40,40), res:rule(60,40,40), dmg:rule(5,33,0), ar:rule(75,25,0),
      str:rule(6,15,8), dex:rule(6,15,8,18), mana:rule(59,5,14), frw:rule(7,22,22)
    }
  };

  // Human forms, with the separate Lightning / Chain Lightning animation.
  // Sources and scope of these presets are documented in the README.
  const casting = {
    amazon:[7,14,22,32,48,68,99,152], assassin:[8,16,27,42,65,102,174],
    barbarian:[9,20,37,63,105,200], druid:[4,10,19,30,46,68,99,163],
    necromancer:[9,18,30,48,75,125], paladin:[9,18,30,48,75,125],
    sorceress:[9,20,37,63,105,200], lightning:[7,15,23,35,52,78,117,194],
    warlock:[9,18,30,48,75,125]
  };
  const classPattern = {
    amazon:/\bAMA+Z[OE]+N/, assassin:/\bASSAS[SI]IN/, barbarian:/\bBARBAR/,
    druid:/\bDRUID/, necromancer:/\bNECR[OB]E?MAN/, paladin:/\bPALADIN/,
    sorceress:/\bSORC(?:ERE?SS|IERE)/, warlock:/\b(?:WARLOCK|DEMONISTE)/
  };

  function skillClass(skill) {
    return Object.keys(classPattern).find(key => classPattern[key].test(skill.text));
  }

  function skillFits(skill, profile, character) {
    if (skill.type === 'all') return true;
    if (skill.type === 'throw' && profile !== 'throw') return false;
    if (skill.type === 'bow' && profile !== 'bow') return false;
    if (skill.type === 'javelin' && (profile === 'caster' || profile === 'bow')) return false;
    const restricted = skillClass(skill);
    return !character || !restricted || restricted === (character === 'lightning' ? 'sorceress' : character);
  }

  function resistanceTotals(reading, context) {
    const values = Object.fromEntries(reading.resistances.map(r => [r.element,r.value]));
    return Object.entries(elements).map(([element,label]) => {
      const current = context.resistances?.[element];
      const maximum = context.caps?.[element];
      const before = valid(current,-100,999) ? current : 0;
      const cap = valid(maximum,75,95) ? maximum : 75;
      const {penalty, increase} = reading.resistanceChanges[element];
      const added = (values.all || 0) + (values[element] || 0) - penalty;
      const afterCap = Math.min(95,cap+increase);
      const after = Math.max(-100, Math.min(afterCap, before+added));
      const useful = after - Math.min(before,cap);
      return {element, label, before, cap, added, useful, after, afterCap, penalty, increase};
    }).filter(row => row.added || row.increase || row.penalty);
  }

  function speedBonus(key, amount, reference, context) {
    const speed = context[key] || {};
    const before = valid(speed.before,0,999) ? speed.before : 0;
    const steps = key === 'fcr' && Object.hasOwn(casting, context.character) && Number.isFinite(speed.before)
      ? casting[context.character] : null;
    const target = valid(speed.target,1,999) ? speed.target : steps?.find(t => t > before);
    if (!target && !steps) return {fraction:Math.min(1,amount/reference), reason:'Estimation sans palier'};
    const after = before+amount;
    const change = fmt(before)+' → '+fmt(after)+' %';
    if (!target || before >= target) return {fraction:0, reason:change+' · palier déjà atteint'};
    if (after < target) return {fraction:0, reason:change+' · il manque '+fmt(target-after)+' %'};
    return {fraction:0.6 + 0.4*Math.min(1,amount/reference),
      reason:change+' · palier de '+fmt(target)+' % atteint'};
  }

  function weaponDamage(reading, equipment, profile, weapon = {}) {
    const range = equipment.damage[profile === 'throw' ? 'throw' : 'hand'];
    const min = weapon.min ?? range?.min;
    const max = weapon.max ?? range?.max;
    if (!valid(min,1,9999) || !valid(max,min,9999)) return null;
    const extra = reading.damagePlus ? reading.stats.dmg : 0;
    const average = (min+max)/2 + extra;
    const aps = valid(weapon.aps,0.01,25) ? weapon.aps : null;
    return {min, max, extra, average, aps, dps:aps ? average*aps : null};
  }

  function summarize(score) {
    const [label, level] = score >= 80 ? ['Excellent','strong'] :
      score >= 50 ? ['Bon','strong'] : score >= 25 ? ['Correct','average'] : ['Faible','poor'];
    return {label, className:'evaluation-'+level};
  }

  const percents = new Set(['res','ias','leech','cb','ds','ed','fcr','mf','frw','defense','drPercent','arPercent']);

  function evaluate(reading, profile, context, equipment) {
    if (!Object.hasOwn(profiles,profile)) throw new RangeError('Profil inconnu');
    const slot = !context.slot || context.slot === 'auto' ? equipment.slot : context.slot;
    if (!Object.hasOwn(slots,slot)) throw new RangeError('Emplacement inconnu');
    const rules = {...base, ...bySlot[slot]};
    const notes = [];
    const elementsUsed = resistanceTotals(reading,context);
    // A javelin can also be used in melee. Leave the choice to the player
    // when the image does not identify a weapon family.
    const type = equipment.weaponType;
    const incompatible = slot === 'weapon' && Boolean(type) && profile !== 'caster' &&
      type !== profile && !(type === 'throw' && profile === 'melee');
    const weapon = slot === 'weapon' && profile !== 'caster' && !incompatible
      ? weaponDamage(reading,equipment,profile,context.weapon) : null;
    const contributions = [];
    if (incompatible) notes.push("Cette arme ne correspond pas au type d’attaque choisi. Change de profil pour l’évaluer.");

    function add(row, ruleKey, amount, reason = '', disabled = false) {
      const {reference, [profile]:maximum} = rules[ruleKey];
      const weight = disabled || incompatible ? 0 : maximum;
      let fraction = Math.min(1, amount/reference);
      if (weight && (ruleKey === 'ias' || ruleKey === 'fcr')) {
        ({fraction, reason} = speedBonus(ruleKey,amount,reference,context));
      }
      const unit = percents.has(ruleKey) ? ' %' : '';
      const subtotal = round(weight*fraction);
      if (incompatible) reason = 'Arme hors profil';
      else if (!maximum && !disabled) reason = ['Hors profil',reason].filter(Boolean).join(' · ');
      contributions.push({...row, amount, reference, weight, subtotal,
        display:row.display || fmt(row.value)+unit, reason, unit});
    }

    if (weapon) {
      const value = weapon.dps ?? weapon.average;
      const label = weapon.aps ? 'Dégâts physiques/s' : 'Dégâts physiques par coup';
      const range = fmt(weapon.min)+'–'+fmt(weapon.max)+(weapon.extra ? ' + '+fmt(weapon.extra) : '');
      add({key:'weapon',value,label},weapon.aps ? 'dps' : 'hit',value,
        range+(weapon.aps ? ' · '+fmt(weapon.aps)+' attaques/s' : ' · cadence inconnue'));
    }

    for (const bonus of reading.bonuses) {
      const {key, value} = bonus;
      if (key === 'res') {
        const useful = elementsUsed.reduce((n,r) => n+r.useful,0);
        const total = elementsUsed.reduce((n,r) => n+r.added,0);
        const combined = reading.resistances.length > 1 || elementsUsed.some(e => e.penalty || e.increase);
        const display = combined ? fmt(total)+' %' : undefined;
        const label = combined ? 'Résistances' : bonus.label;
        const reason = useful < 0 ? 'Perte nette de '+fmt(-useful)+' %' :
          elementsUsed.length > 1 || useful !== total ? fmt(useful)+' % utiles au total' : '';
        add({...bonus,label,display},key,Math.max(0,useful),reason);
      } else if (key === 'skills') {
        const skills = reading.skillBonuses;
        const eligible = skills.filter(skill => skillFits(skill,profile,context.character))
          .sort((a,b) => b.value-a.value || Number(b.type==='all')-Number(a.type==='all'));
        const best = eligible[0] || skills[0];
        const reason = !eligible.length ? 'Hors profil ou classe' :
          best.type === 'all' ? 'Toutes les compétences' : 'Compétence spécialisée';
        add({...bonus, label:best.label,value:best.value},key,best.value,reason,!eligible.length);
        if (skills.length > 1) notes.push('Plusieurs lignes de compétences. Seul le plus haut bonus compatible compte.');
        if (best.type === 'throw' && profile !== 'throw') notes.push('La maîtrise du lancer est réservée au profil Lancer d’armes.');
      } else if (key === 'ar') {
        const general = reading.ratings.filter(r => !r.target);
        const selected = general.find(r => !r.percent) || general[0] || reading.ratings[0];
        const excluded = reading.ratings.filter(r => r !== selected).map(r => r.label);
        const reason = selected.target ? 'Dépend de la cible' : '';
        add({...bonus, value:selected.value},selected.percent ? 'arPercent' : key,selected.value,reason,!!selected.target);
        if (selected.target) notes.push('Le score d’attaque dépend de la cible. Bonus exclus du calcul ('+
          reading.ratings.map(r => r.label).join(', ')+').');
        else if (excluded.length) notes.push('Le score d’attaque général ('+selected.label+') est retenu. Autres bonus exclus ('+excluded.join(', ')+').');
      } else if (key === 'dmg' && reading.damageBounds?.length > 1 && !reading.ranges.dmg && !reading.damagePlus) {
        const display = reading.damageBounds.map(b => '+'+fmt(b.value)+' '+b.end+'.').join(', ');
        const amount = reading.damageBounds.reduce((sum,b) => sum+b.value,0)/2;
        add({...bonus,display},key,amount,weapon ? 'Déjà inclus dans les dégâts' : 'Moyenne +'+fmt(amount),!!weapon);
      } else if (weapon && (key === 'ed' || key === 'dmg' || (key === 'ias' && weapon.aps))) {
        const display = reading.ranges[key]?.map(fmt).join('–');
        add({...bonus,display},key,value,key === 'ias' ? 'Déjà incluse dans la cadence' : 'Déjà inclus dans les dégâts',true);
      } else if (reading.ranges[key]) {
        const [low,high] = reading.ranges[key];
        const mean = (low+high)/2;
        const duration = key === 'poison_dmg' && reading.poisonSeconds ? ' sur '+fmt(reading.poisonSeconds)+' s' : '';
        if (high < low) notes.push('Plage inversée pour « '+bonus.label+' ». Vérifie les deux bornes.');
        add({...bonus,display:fmt(low)+'–'+fmt(high)},key,mean,'Moyenne de '+fmt(mean)+duration,high<low);
      } else if (key === 'poison_dmg' && reading.poisonSeconds) {
        add(bonus,key,value,'Sur '+fmt(reading.poisonSeconds)+' s');
      } else if (key === 'dmg' && reading.singleEnd) {
        add(bonus,key,value/2,'Une seule borne · moyenne +'+fmt(value/2));
      } else if (key === 'dmg' && reading.damagePlus && slot === 'weapon') {
        add(bonus,'damagePlus',value);
      } else if (key === 'dr' && reading.drPercent) {
        add(bonus,'drPercent',value);
      } else {
        add(bonus,key,value);
      }
    }

    const total = round(contributions.reduce((sum,row) => sum+row.subtotal,0));
    const score = Math.min(100,total);
    if (total > 100) notes.push('Le total de '+fmt(total)+' points est plafonné à 100.');
    const summary = incompatible ? {label:'Hors profil',className:'evaluation-poor'} : summarize(score);
    return {score, total, slot, equipment, weapon, incompatible, contributions, elementsUsed, notes, summary};
  }
  return {evaluate, profiles, slots, elements, casting, summarize, skillClass};
})();

if (typeof module !== 'undefined') module.exports = itemRating;
