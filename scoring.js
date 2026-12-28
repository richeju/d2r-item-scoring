'use strict';

const rating = typeof module === 'undefined' ? itemRating : require('./rating');

// Restrict numeric substitutions to the position of a bonus. A label, an
// item name or a valid number must never supply a missing digit.
function cleanOcrText(text) {
  return text
    // Slashed zero and the cross inside O cause different errors in
    // numbers and words. Only treat a lookalike as a digit in a number.
    .replace(/^[\t ]*[#*“”«»©@"]+ *(?=\d)/gm, '+')
    .replace(/\bT(?:[®&@©Æ]{1,3}|E|0|6|EO)(?= +[A-Z])/gi, 'TO')
    .replace(/(?:[®©@Ø]F+|\bOF{2})\b/gi, 'OF')
    .replace(/([a-zÀ-ÿ])[®©@Ø]+(?=[a-zÀ-ÿ])/gi, '$1O')
    .replace(/([+*#]|(?:ADDS |BY ))([I|\]\[]+)(?=[0-9OQ@% -]|$)/gim,
      (_, prefix, marks) => prefix + '1'.repeat(marks.length))
    .replace(/(\d)([I|\]]+)(?= *(?:%|TO\b|T[E®]\b|AU[X]?\b))/gi,
      (_, first, marks) => first + '1'.repeat(marks.length))
    .replace(/(\d)(?:@@|OO)(?=[%0-9 \n]|$)/gi, (_, first) => first + '00')
    .replace(/(\d)(?:Q@|[OQ@®Ø©])(?=[%0-9 \n]|$)/gi, (_, first) => first + '0')
    .replace(/[*#«»©+]+ *(?=\d)/g, '+')
    .replace(/\bD[EÉ]RENSE\b/gi, 'DEFENSE')
    .replace(/\b(?:REESIS[TY]|RESISY|RESISR|RESISTT|R£SIST|REFIST)\b/gi, 'RESIST')
    .replace(/\b(RESIST(?:ANCE)? *)[*#©@«»] */gi, '$1+')
    .replace(/\b(RESIST(?:ANCE)? *)- *\+/gi, '$1+')
    .replace(/\b(RESIST(?:ANCE)? *\+)B(?= *%)/gi, (_, prefix) => prefix + '8')
    .replace(/\bC[EOÆ@®]{1,3}U?[LRU][DP](?= +RESIST)/gi, 'COLD')
    .replace(/\bP[EÉOÆ@®]{1,3}[I1T]{1,2}S[EOÆ@®]{1,2}N{1,2}\b/gi, 'POISON')
    .replace(/\bFINE(?= +(?:RESIST|SKILLS)\b)/gi, 'FIRE')
    .replace(/(POISON DAMAGE )[@®©]{1,2}VER(?= +\d+ +SECONDS?\b)/gi, '$1OVER')
    .replace(/\bFRR?[EO@®©]{1,2}[I1]{1,2}[DN](?= *: *[+*#]?\d)/gi, 'FROID')
    .replace(/\bF[EO]U+[DB]R+E+(?= *: *[+*#]?\d)/gi, 'FOUDRE')
    .replace(/\bF£U(?= *: *[+*#]?\d)/gi, 'FEU')
    .replace(/\bFERCE\b/gi, 'FORCE')
    .replace(/\bPARSON(?= *: *[+*]?\d)/gi, 'POISON')
    .replace(/\bA[UV] +[\[I]?MANA\b/gi, 'AU MANA')
    .replace(/\bTC +(?=STRENGTH|DEXTERITY|LIFE|MANA)/gi, 'TO ')
    .replace(/\bDURASILITY\b/gi, 'DURABILITY')
    .replace(/\b(DURABILITY: *\d+) ER (?=\d)/gi, '$1 OF ')
    .replace(/\bATTAC[KHRE]{1,2}ERR? TA[KXR]ES DAMA[CG]E (?:OF|ER|EF|®F|&F) +([\d|]+)/gi,
      (_, number) => 'ATTACKER TAKES DAMAGE OF ' + number.replace(/\|/g, '1'))
    .replace(/\bDA+M+A+ *[CG]{1,2}E\b/gi, 'DAMAGE')
    // Restrict repairs of broken words to the surrounding affix. The legacy
    // font often splits DAMAGE and confuses the crossed O with E or R.
    .replace(/\bENHANCED DA[FMDS][A-Z]{0,2}A *[CG]E\b/gi, 'ENHANCED DAMAGE')
    .replace(/\bC[EÈÉOÆR]?LD(?= +DAMAGE\b)/gi, 'COLD')
    .replace(/\b(LIFE|MANAS?) ST[OER]LE[NM](?= PER HIT\b)/gi,
      (_, name) => (name.toUpperCase() === 'LIFE' ? 'LIFE' : 'MANA') + ' STOLEN')
    .replace(/\bMANS(?= STOLEN PER HIT\b)/gi, 'MANA')
    .replace(/^ *[EK]N[OE]C[KR][B5SH]ACK *$/gim, 'KNOCKBACK')
    .replace(/\bS[EO]C[KRX]ER?[TR][ES][DBO](?= *\(\d+\))/gi, 'SOCKETED')
    .replace(/\bTHR[OE]WING +\[?MASTERY\b/gi, 'THROWING MASTERY')
    .replace(/\bHIT CAUSES M[OE]NSTER TO FLEE\b/gi, 'HIT CAUSES MONSTER TO FLEE')
    .replace(/\bDAMAGE TAKEN G[OE]ES T[EO®] [I\[]?MANA\b/gi, 'DAMAGE TAKEN GOES TO MANA')
    .replace(/\bRE[BPD]{1,2}U{1,2}CE[DP] [BS][YV](?= *\+?\d)/gi, 'REDUCED BY')
    .replace(/\bMA(?:CC|CK|CIC)(?= DAMAGE REDUCED BY\b)/gi, 'MAGIC')
    .replace(/\bB[EO]{1,3}N{1,2}U{1,2}S(?= +TO +ATTACK RATING)/gi, 'BONUS')
    .replace(/\bA[DPBO]{2}S(?= +\d+-\d+ +(?:[A-Z]+ +)?[DP]AMA[CG]E)/gi, 'ADDS')
    .replace(/\bAJ[ŒE]UTE\b/gi, 'AJOUTE')
    .replace(/\bAJOUTE +([\dIL|]+) +[AÀ] +([\dIL|]+)(?= +(?:PTS? DE )?D[EÉ]G[AÂ]TS)/gi,
      (_, low, high) => 'AJOUTE ' + low.replace(/[IL|]/gi,'1') + '-' + high.replace(/[IL|]/gi,'1'))
    .replace(/\bTO +\[MANA\b/gi, 'TO MANA')
    .replace(/\bTO LIRE\b/gi, 'TO LIFE')
    .replace(/\bREDUCED SY (?=\d)/gi, 'REDUCED BY ')
    .replace(/\b(MARCHE *\/ *)C[EOŒB]{1,2}U?RSE\b/gi, 'MARCHE/COURSE')
    .replace(/\b(D[EÉ]G[AÂ]TS R[EÉ]DUITS DE) +[|I](?= *%? *$)/gim, '$1 1')
    .replace(/\bCRUSHING BLEW\b/gi, 'CRUSHING BLOW')
    .replace(/\bFASTER CAST RAT?\b(?=[^a-z\d\n]*$)/gim, 'FASTER CAST RATE')
    .replace(/\bATTACK RATIN\b(?=[^a-z\d\n]*$)/gim, 'ATTACK RATING')
    .replace(/\bENDANCED(?= (?:DAMAGE|DEFENSE))/gi, 'ENHANCED')
    .replace(/\bHIT RECEVERY\b/gi, 'HIT RECOVERY')
    .replace(/\bSKKILLS\b/gi, 'SKILLS')
    .replace(/\bT[O®] [|IL]AVELIN AND SPEAR/gi, 'TO JAVELIN AND SPEAR')
    .replace(/\bAM+AZ[OE]N (?:BRILL|SKILL) LEVE[RL]S\b/gi, 'AMAZON SKILL LEVELS')
    .replace(/\bRUN *\/ *W *A[IL][KR]\b/gi, 'RUN/WALK')
    .replace(/\b(GETTING [^\n%]{0,18})\[TEMS\b/gi, '$1ITEMS')
    .replace(/\bBETTER CHANCE [^\n]{1,4} GETTIN[GO]\b/gi, 'BETTER CHANCE OF GETTING')
    .replace(/\bREN[OP] \+?(\d+) PV\b/gi, 'REND +$1 PV');
}

function normalizeText(text) {
  const cleaned = fixCommonOcrMistakes(
    cleanOcrText(text)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[’']/g, ' ')
      .replace(/[–—−]/g, '-')
      .replace(/(\d)[ \t]*%/g, '$1%')
      .replace(/(\d)[ \t]*-[ \t]*(?=\d)/g, '$1-')
      .replace(/(\d) +A +(?=\d+ +(?:PTS? DE )?DEGATS)/g, '$1-')
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/\bDEFENSE AU+[CG]M+E+NT+E+S? [DO][E€F](?= )/g, 'DEFENSE AUGMENTEE DE')
      .replace(/[®©@O]+B[|J]ETS\b/g, 'OBJETS')
      .replace(/\bP[BR]INTS DE VIE\b/g, 'POINTS DE VIE')
      .replace(/\bCEMPETENCE(S?)\b/g, 'COMPETENCE$1')
      .replace(/\bDEXTEAITE\b/g, 'DEXTERITE')
      .replace(/\bRESIISTANCE\b/g, 'RESISTANCE')
      .replace(/ST®LEN/g, 'STOLEN')
      .replace(/TIAGE/g, 'DAMAGE')
      .replace(/[*©@]/g, '+')
      .replace(/\bTEO\b/g, 'TO')
      .replace(/(\d)%([A-Z])/g, '$1% $2')
      .replace(/([A-Z])0([A-Z])/g, '$1O$2')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/\+ +(?=\d)/g, '+')
      .trim()
  );
  return restoreMissingPlusSigns(cleaned);
}

function restoreMissingPlusSigns(text) {
  const keywords = [
    'STRENGTH', 'FORCE', 'DEXTERITY', 'DEXTERITE', 'VITALITY', 'VITALITE',
    'ENERGY', 'ENERGIE', 'LIFE', 'VIE', 'MANA', 'SKILLS', 'COMPETENCES',
    'ALL SKILLS', 'LIGHTNING RESIST', 'LIGHTNING RESISTANCE', 'FIRE RESIST', 'FIRE RESISTANCE',
    'COLD RESIST', 'COLD RESISTANCE', 'POISON RESIST', 'POISON RESISTANCE',
    'RESISTANCE AU FROID', 'RESISTANCE AU FEU', 'RESISTANCE AU POISON', 'RESISTANCE A LA FOUDRE',
    'ALL RESIST', 'ALL RESISTANCES', 'ATTACK RATING', 'TAUX D ATTAQUE',
    'MAXIMUM DAMAGE', 'MAXIMUM DEGATS', 'MINIMUM DAMAGE', 'MINIMUM DEGATS',
    'MAXIMUM STAMINA', 'ENDURANCE MAXIMALE'
  ];
  const keywordsPattern = keywords
    .map(keyword => keyword.replace(/\s+/g, ' +'))
    .join('|');
  const statRegex = new RegExp(
    `(^|\\s)([0-9]+)(?= *(?:% *)?(?:TO +)?(?:${keywordsPattern})\\b)`,
    'g'
  );
  return text.replace(statRegex, (match, prefix, value) => `${prefix}+${value}`);
}

function fixCommonOcrMistakes(text) {
  const replacements = {
    'PEISEN': 'POISON',
    'LIGLIGHTNING': 'LIGHTNING',
    'LIGHNING': 'LIGHTNING',
    'LIGHTNINGDAMAGE': 'LIGHTNING DAMAGE',
    'RERTL': 'RIGHT',
    'CRLICK': 'CLICK',
    'DRAE': 'DROP',
    'DAMACE': 'DAMAGE',
    'SECKETED': 'SOCKETED',
    'RE0UIRED': 'REQUIRED',
    'REOUIRED': 'REQUIRED',
    ' T ALL SKILLS': ' TO ALL SKILLS',
    'TWE-HAND': 'TWO-HAND',
    'NERMAL': 'NORMAL',
    'DURASILITY': 'DURABILITY',
    '5KILLS': 'SKILLS',
    '1TEM': 'ITEM'
  };
  for (let key in replacements) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(escapedKey, 'g'), replacements[key]);
  }
  text = text.replace(/\bN\s*CHARACTER\s*LEVEL\b/g, 'ON CHARACTER LEVEL');
  text = text.replace(/\bTE\b/g, 'TO');
  text = text.replace(/PAMACE/g, 'DAMAGE');
  text = text.replace(/AMAZEN/g, 'AMAZON');
  text = text.replace(/\bEF\b/g, 'OF');
  text = text.replace(/\b0F\b/g, 'OF');
  return text;
}

function extractValue(text, pattern) {
  const match = text.match(pattern);
  if (!match) return 0;
  for (let i = 1; i < match.length; i++) {
    if (match[i]) {
      const numeric = parseFloat(match[i]);
      return Number.isNaN(numeric) ? 0 : numeric;
    }
  }
  return 0;
}

const labels = {
  hp: 'Vie', vit: 'Vitalité', str: 'Force', dex: 'Dextérité', res: 'Résistances',
  ias: 'Vitesse d’attaque', leech: 'Vol de vie', cb: 'Coup écrasant', ds: 'Coup mortel',
  ed: 'Dégâts augmentés', dr: 'Réduction des dégâts', lapk: 'Vie par élimination',
  mapk: 'Mana par élimination', fcr: 'Vitesse de lancement', skills: 'Compétences',
  mf: 'Objets magiques', rep: 'Régénération de vie', ar: 'Score d’attaque',
  dmg: 'Dégâts physiques', frw: 'Course et marche', mana: 'Mana', defense: 'Défense améliorée',
  stamina: 'Endurance maximale', cold_dmg: 'Dégâts de froid', fire_dmg: 'Dégâts de feu',
  lightning_dmg: 'Dégâts de foudre', poison_dmg: 'Dégâts de poison'
};

// Some items grant a specific mastery without the usual class-only suffix.
// Match the complete bonus so that charges, spell levels and item names
// cannot supply a skill level. Read each line before applying the profile.
function readSkills(text) {
  const general = text.match(/\+?(\d+) +(?:(?:TO )?(?:[A-Z]+ ){0,4}(?:SKILLS|SKILL LEVELS)|(?:A )?TOUTES LES COMPETENCES|AUX (?:(?:NIV[.,]?|NIVEAUX?) DE )?COMPETENCES?|(?:EN|AUX?) [A-Z ]{2,36}(?= [\[(][A-Z]+ UNIQUEMENT)|TO [A-Z ]{2,36}(?= [\[(][A-Z]+ ONLY\b))\b/);
  const mastery = text.match(/^ *\+?(\d+) (?:TO THROWING MASTERY|(?:(?:A(?: LA)?|EN) )?MAITRISE (?:DU LANCER|DES ARMES DE JET)) *(?:[\[(][A-Z]+ (?:ONLY|UNIQUEMENT)[\])])? *$/m);
  if (mastery && (!general || mastery.index <= general.index)) {
    return {value:Number(mastery[1]), label:'Maîtrise du lancer', type:'throw', text};
  }
  if (!general) return null;
  const type = /ALL SKILLS|TOUTES LES COMPETENCES/.test(general[0]) ? 'all' :
    /BOW AND CR[OE]SSB[OE]W|ARCS? ET ARBALETES?/.test(text) ? 'bow' :
    /[JI|L]AVELIN AND SPEAR|JAVELOTS? ET LANCES?/.test(text) ? 'javelin' : 'specific';
  const fire = type === 'specific' && /\b(?:FIRE SKILLS|COMPETENCES DE FEU)\b/.test(text);
  const label = fire ? 'Compétences de feu' : labels.skills;
  return {value:Number(general[1]), label, type, text};
}

// Other attack ratings can have a different target or unit. Preserve the
// order and describe every line without adding unlike bonuses together.
function readAttackRatings(text) {
  const ratings = [];
  for (const line of text.split('\n')) {
    const match = line.match(/(\d+)(%)? *(?:BONUS )?(?:TO |AU )?(?:ATTACK RATING|(?:TAUX|SCORE) D ?ATTAQUE)\b/);
    if (!match || !Number(match[1])) continue;
    const value = Number(match[1]);
    let target = '';
    if (/\b(?:AGAINST|CONTRE|VERSUS|VS)\b/.test(line)) {
      if (/\b(?:UNDEAD|MORTS?[- ]VIVANTS?)\b/.test(line)) target = ' contre les morts-vivants';
      else if (/\bDEMONS?\b/.test(line)) target = ' contre les démons';
      else target = ' selon la cible';
    }
    ratings.push({value, percent:Boolean(match[2]), target, label:'+' + value + (match[2] ? ' %' : '') + target});
  }
  return ratings;
}

function parseStats(normalized) {
  // Keep line boundaries so requirements cannot supply values to the next affix.
  const variable = [];
  const text = normalized
    // Item lists show possible rolls. Do not select either endpoint as
    // the actual bonus. Added damage ranges are a separate game mechanic.
    .replace(/\+?\b\d+-\d+%|\+\d+-\d+\b/g, (range, offset, source) => {
      if (/(?:ADDS|AJOUTE) $/.test(source.slice(0,offset))) return range;
      variable.push(range);
      return '?';
    })
    // A spell's level (e.g. Level 5 Life Tap) is not a stat bonus.
    .replace(/\b(?:LEVEL|NIVEAU|NIV\.?) +\+?\d+(?= [A-Z])/g, '')
    .replace(/\bPTS? DE DEGATS\b/g, 'DEGATS')
    .replace(/\bI?M[A-Z.]{1,5}I[CG](?:AL)? +DAMAGE REDUCED BY/g, 'MAGIC REDUCTION')
    .replace(/\bDAMAGE RECEIVED REDUCED BY/g, 'DAMAGE REDUCED BY')
    .replace(/\bRESISTANCE AV /g, 'RESISTANCE AU ')
    .replace(/\bRESISTANCE A LA FOUDRE *=/g, 'RESISTANCE A LA FOUDRE :')
    .replace(/\b\d{7,}\b/g, '')
    .replace(/\b(FORCE|DEXTERITE|VITALITE) *: *\+?(\d+)/g, '+$2 $1')
    // Do not turn penalties into positive bonuses. Keep ranges like 5-12.
    .replace(/(^|[ :\n])-+ *\d+(?:\.\d+)?%?/g, '$1')
    .replace(/\b(?:DEFENSE|DEFENCE) *: *\+?\d+/g, '')
    .replace(/\bREQUIRED\s+(?:LEVEL|STRENGTH|DEXTERITY)\s*:?\s*\+?\d+/g, '')
    .replace(/\b(?:NIVEAU|FORCE|DEXTERITE)\s+(?:REQUISE?|NECESSAIRE)\s*:?\s*\+?\d+/g, '')
    .replace(/\b(?:DURABILITY|DURABILITE)\s*:?\s*\d+\s*(?:OF|SUR|\/)\s*\+?\d+/g, '');
  const read = pattern => extractValue(text, pattern);
  const bonus = name => read(new RegExp(
    '(?:^|[ +\\n])(\\d+) +(?:(?:TO|A|AU|A LA|AUX|EN|D) +)?(?:' + name + ')\\b'
  ));
  const resistanceChanges = {};
  const resistances = [
    ['cold', 'Résistance au froid', 'COLD RESIST(?:ANCE)?|RESISTANCE AU FROID'],
    ['lightning', 'Résistance à la foudre', 'LIGHTNING RESIST(?:ANCE)?|RESISTANCE A LA FOUDRE'],
    ['fire', 'Résistance au feu', 'FIRE RESIST(?:ANCE)?|RESISTANCE AU FEU'],
    ['poison', 'Résistance au poison', 'POISON RESIST(?:ANCE)?|RESISTANCE AU POISON'],
    ['all', 'Toutes les résistances', 'ALL RESIST(?:ANCE)?S?|TOUTES LES RESISTANCES|RESISTANCES A TOUT']
  ].map(([element, label, name]) => {
    if (element !== 'all') {
      // Only a resistance of the wearer can be lost. In particular,
      // "-X% to enemy fire resistance" is not a penalty to the wearer.
      const penalty = extractValue(normalized, new RegExp(
        '(?:^|\\n) *(?:'+name+') *:? *- *(\\d+)%? *(?=\\n|$)|(?:^|\\n) *- *(\\d+)%? (?:TO |A LA )?(?:'+name+')\\b'));
      const increase = extractValue(text, new RegExp(
        '(\\d+)% (?:TO )?MAXIMUM (?:'+name+')\\b|(?:'+name+') MAXIMALE *:? *\\+?(\\d+)%'));
      resistanceChanges[element] = {penalty,increase};
    }
    // Match the suffix first in sequences like "Cold Resist +5 Fire Resist +8".
    const suffix = new RegExp('(?:' + name + ') *:? *\\+?(\\d+)');
    const prefix = new RegExp('\\+?(\\d+)%? +(?:TO |A |AUX |A LA )?(?:' + name + ')\\b');
    return {element, label, value: read(suffix) || read(prefix)};
  }).filter(entry => entry.value);

  const skillBonuses = text.split('\n').map(readSkills).filter(skill => skill?.value);
  const reduction = text.match(/(?:DAMAGE REDUCED BY|DEGATS (?:PHYSIQUES )?REDUITS DE) *\+?(\d+)(%)?/);
  const ratings = readAttackRatings(text);
  const stats = {
    res: resistances.reduce((sum, item) => sum + item.value, 0),
    str: bonus('STRENGTH|STR|FORCE'),
    dex: bonus('DEXTERITY|DEXTERITE|DEX'),
    vit: bonus('VITALITY|VITALITE|VIT'),
    hp: bonus('(?:LIFE|HP|(?:POINTS? DE )?VIE)(?! (?:STOLEN|AFTER|APRES|VOLEE|TAP))'),
    mana: bonus('MANA(?! (?:AFTER|APRES|STOLEN|VOLE))'),
    skills: skillBonuses[0]?.value || 0,
    leech: read(/(\d+)%? *(?:LIFE STOLEN|VOL DE VIE|DE VIE VOLEE)/),
    dr: Number(reduction?.[1] || 0),
    fcr: read(/(\d+)% *(?:FASTER CAST RATE|VITESSE DE LANCEMENT|A LA VITESSE DE LANCEMENT)|(?:VITESSE DE SORT (?:TRES )?RAPIDE|VITESSE DE LANCEMENT(?: DE SORTS?)?) *:? *\+?(\d+)%/),
    ias: read(/(\d+)% *(?:INCREASED ATTACK SPEED|(?:A LA )?VITESSE D ?ATTAQUE)/),
    cb: read(/(\d+)% *(?:CHANCE OF CRUSHING BLOW|(?:DE )?CHANCES? DE COUP ECRASANT)/),
    ds: read(/(\d+)% *(?:DEADLY STRIKE|(?:DE )?COUP MORTEL)/),
    ed: read(/(\d+(?:\.\d+)?)% *(?:ENHANCED DAMAGE|DEGATS AUGMENTES)/),
    mf: read(/(\d+)% *(?:BETTER CHANCE (?:OF GETTING [^%\n]{0,20}ITEMS|TO FIND|OF FINDING)|(?:DE )?CHANCES? [^%\n]*?OBJETS)/),
    rep: read(/(?:REPLENISH LIFE|REGENERE LA VIE) *\+?(\d+)|REND *\+?(\d+) PV/),
    ar: ratings[0]?.value || 0,
    defense: read(/(\d+)% *(?:ENHANCED DEFENSE|DEFENSE ENHANCED|DEFENSE AMELIOREE|DEFENSE AUGMENTEE)|DEFENSE (?:AUGMENTEE|AMELIOREE) (?:DE |OF )?\+?(\d+)%/),
    stamina: bonus('MAXIMUM STAMINA|ENDURANCE MAXIMALE'),
    dmg: read(/(?:^|\n) *(?:DAMAGE|DEGATS) *\+(\d+)\b|(?:^|\n) *\+(\d+) (?:TO )?(?:DAMAGE|DEGATS) *(?=\n|$)|ADDS *(\d+)-\d+ *DAMAGE|AJOUTE *(\d+)-\d+ *DEGATS(?! DE )|\+(\d+) (?:(?:TO )?(?:MAXIMUM|MINIMUM) DAMAGE|AUX DEGATS (?:MAX|MIN)\b)/),
    frw: read(/(\d+)% *(?:FASTER RUN\/WALK|(?:A LA )?MARCHE *\/ *COURSE\b|MARCHE.*COURSE.*RAPIDE)/),
    lapk: read(/(\d+) (?:(?:TO )?LIFE AFTER (?:EACH|EVERY) KILL|(?:DE )?VIE APRES CHAQUE (?:TUE?|VICTIME))/),
    mapk: read(/(\d+) (?:(?:TO )?MANA AFTER (?:EACH|EVERY) KILL|(?:DE )?MANA APRES CHAQUE (?:TUE?|VICTIME))/)
  };
  // The raw values stay comparable to the original OCR. Retain the upper
  // endpoints as well so that scoring can use the average damage per hit.
  const ranges = {};
  const physical = text.match(/ADDS *(\d+)-(\d+) *DAMAGE|AJOUTE *(\d+)-(\d+) *DEGATS(?! DE )/);
  if (physical) ranges.dmg = [Number(physical[1] || physical[3]), Number(physical[2] || physical[4])];
  const singleEnd = /\+\d+ (?:(?:TO )?(?:MAXIMUM|MINIMUM) DAMAGE|AUX DEGATS (?:MAX|MIN)\b)/.test(text);
  const damagePlus = /(?:^|\n) *(?:DAMAGE|DEGATS) *\+\d+\b/.test(text);
  for (const [en, fr] of Object.entries({cold:'FROID', fire:'FEU', lightning:'FOUDRE', poison:'POISON'})) {
    const match = text.match(new RegExp(
      'ADDS *(\\d+)-(\\d+) *' + en.toUpperCase() + ' *DAMAGE|AJOUTE *(\\d+)-(\\d+) *DEGATS DE ' + fr
    ));
    const key = en + '_dmg';
    stats[key] = Number(match?.[1] || match?.[3] || 0);
    if (match) ranges[key] = [stats[key], Number(match[2] || match[4])];
  }
  if (!stats.poison_dmg) {
    stats.poison_dmg = read(/(?:^|[\n +])(\d+) (?:POISON DAMAGE|DEGATS DE POISON)\b/);
  }
  const poisonSeconds = stats.poison_dmg ?
    read(/(?:POISON DAMAGE OVER|DEGATS DE POISON (?:EN|SUR|PENDANT)) (\d+) *S(?:EC(?:ONDE?S?)?)?\b/) : 0;
  return {stats, resistances, resistanceChanges, variable, ratings, skillBonuses, ranges, poisonSeconds, singleEnd, damagePlus,
    drPercent:Boolean(reduction?.[2])};
}

// Recognition and verification must never depend on points or on the
// selected character. Preserve the raw reading, even for zero-point rows.
function readItem(raw) {
  const normalized = normalizeText(raw);
  const parsed = parseStats(normalized);
  const {stats, resistances, ratings, skillBonuses} = parsed;
  const bonuses = Object.entries(stats)
    .filter(([, value]) => value > 0 && Number.isFinite(value))
    .map(([key, value]) => ({
      key, value, label: key === 'res' && resistances.length === 1 ? resistances[0].label :
        key === 'skills' ? skillBonuses[0].label : labels[key]
    }));
  const unweighted = [];
  const returned = normalized.match(/\bATTACKER TAKES DAMAGE OF +(\d+)/);
  if (returned) unweighted.push('Dégâts renvoyés (+' + returned[1] + ')');
  const radius = normalized.match(/(?:^|\n) *\+?(\d*) *(?:TO )?LIGHT RADIUS\b/);
  if (radius) unweighted.push('Rayon lumineux' + (radius[1] ? ' (+' + radius[1] + ')' : ' (valeur à vérifier)'));
  const flee = extractValue(normalized, /(?:HIT CAUSES MONSTER TO FLEE|(?:LE )?MONSTRE TOUCHE S ENFUIT|FAIT FUIR (?:LE )?MONSTRE) *:? *\+?(\d+)%|(\d+)% (?:DE CHANCES? DE )?FAIRE FUIR (?:LE )?MONSTRE/);
  if (flee) unweighted.push('Fuite du monstre touché (' + flee + ' %)');
  if (/^ *(?:KNOCK ?BACK|RECUL|RIPOSTER|REPOUSSE (?:LA CIBLE|LES ENNEMIS)) *$/m.test(normalized)) {
    unweighted.push('Recul de la cible');
  }
  // These lines are useful to check against the screenshot, but have no
  // coefficient in the rating model. Do not silently convert them to points.
  const otherBonuses = [
    ['Tous les attributs', /\+(\d+) (?:TO ALL ATTRIBUTES|A TOUS LES ATTRIBUTS)\b/],
    ['Énergie', /\+(\d+) (?:TO ENERGY|A L ENERGIE)\b/],
    ['Vol de mana', /(\d+)% (?:[I\[]?MANA STOLEN|DE MANA V[OB]LE)/, '%'],
    ['Récupération rapide', /(\d+)% FASTER HIT RECOVERY/, '%'],
    ['Régénération de mana', /(?:REGENERATE [I\[]?MANA \+?(\d+)%|REND \+?(\d+)% DE MANA)/, '%'],
    ['Réduction des dégâts magiques', /\b(?:I?M[A-Z.]{1,5}I[CG](?:AL)? DAMAGE REDUCED BY|DEGATS MAGIQUES REDUITS DE) \+?(\d+)/],
    ['Dégâts contre les morts-vivants', /^ *\+?(\d+)% (?:DAMAGE (?:TO|AGAINST) UNDEAD|(?:DE )?DEGATS (?:CONTRE|AUX) (?:LES )?MORTS?[- ]VIVANTS?) *$/m, ' %'],
    ['Dégâts contre les démons', /^ *\+?(\d+)% (?:DAMAGE (?:TO|AGAINST) DEMONS?|(?:DE )?DEGATS (?:CONTRE|AUX) (?:LES )?DEMONS?) *$/m, ' %'],
    ['Châsses', /^ *(?:SOCKETED|SERTIE?S?|CHASSES?) *\((\d+)\) *$/m],
    ['Mana récupéré selon les dégâts subis', /(\d+)% (?:DAMAGE TAKEN GOES TO MANA|(?:DES )?DEGATS(?: SUBIS| RECUS)? (?:VONT AU|(?:SONT )?(?:CONVERTIS|TRANSFORMES) EN) MANA)\b/, ' %'],
    ['Drain d’endurance ralenti', /(\d+)% SLOWER STAMINA DRAIN/, '%']
  ];
  for (const [label,pattern,unit=''] of otherBonuses) {
    const value = extractValue(normalized,pattern);
    if (value) unweighted.push(label + ' (' + value + unit + ')');
  }
  const changes = Object.values(parsed.resistanceChanges);
  const modifiers = changes.filter(c => c.penalty).length + changes.filter(c => c.increase).length;
  if (modifiers && !stats.res) bonuses.push({key:'res', label:labels.res, value:0});
  const extraRatings = ratings.slice(1).map(rating => rating.label);
  const scoredLines = bonuses.length + Math.max(0, resistances.length + modifiers - 1);
  const effectCount = scoredLines + unweighted.length + extraRatings.length + Math.max(0, skillBonuses.length - 1);
  return {...parsed, normalized, bonuses, unweighted, extraRatings, scoredLines, effectCount};
}

// Look for a base type or a labelled damage line, never a unique item's name.
// The image reader may supply a separate header. It must not add affixes.
const slotPatterns = [
  ['small', /\b(?:SMALL CHARM|PETIT CHARME|CHARME MINEUR)\b/],
  ['grand', /\b(?:GRAND CHARM|CHARME MAJEUR)\b/],
  ['large', /\b(?:LARGE CHARM|[GSIJ]RAND CHARME)\b/],
  ['belt', /\b(?:BELT|SASH|CEINTURE|CEINTURON)\b/],
  ['boots', /\b(?:B[OEÆ]{2,4}TSS?|GREAVES|BOTTES|BOTTINES|GRE[VU]ES|BRODEQUINS|KICK DAMAGE)\b/],
  ['gloves', /\b(?:GL[OE]VES|MITTS|[GC]AUNTLETS|GANTS|GANTELETS|MANCHONS)\b/],
  ['shield', /\b(?:SHIELD|MONARCH|BOUCLIER|ECU|CHANCE TO BL[OE]CK|SMITE DAMAGE)\b/],
  ['helm', /\b(?:HELM|GREAT HEM|HELMET|CIRCLET|CORONET|TIARA|DIA[DP]EM|SHAKO|DEM[OE]{1,3}NHEAD|CASQUE|HEAUME|DIADEME|COURONNE)\b/],
  ['armor', /\b(?:ARMOR|ARMOUR|PLATE|MAIL|ARMURE|CUIRASSE|COTTE)\b/],
  ['ring', /^(?:[A-Z]{1,3} )?(?:RING|ANNEA[UL])(?: [0-9A-Z]{1,2})?$/],
  ['amulet', /\bAMULET(?:TE)?\b/],
  ['weapon', /CLASS .{0,14}ATTACK SPEED/]
];

const weaponTypes = [
  ['throw', /\b(?:THROW(?:ING)? (?:DAMAGE|AXE|KNIFE)|JAVELIN|JAVELOT|DEGATS (?:DE LANCER|DE JET))\b/],
  ['bow', /\b(?:BOW|CROSSBOW|ARC|ARBALETE)\b/],
  ['melee', /\b(?:AXE|SWORD|BLADE|DAGGER|SPEAR|STAFF|FLAIL|MACE|WAND|SCEPTER|POLEARMS?|HACHE|EPEE|FLEAU|LANCE|BATON)\b/]
];

function readEquipment(raw, heading = '') {
  // The main OCR crop can already include the type (highlighted lines or
  // legacy tooltips). An unreadable second crop must not hide that information.
  if (heading) {
    const detected = readEquipment(heading);
    if (detected.slot !== 'general') return detected;
  }
  const text = raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()
    .replace(/£/g,'E').replace(/DAMACE/g,'DAMAGE').replace(/[®©@ØŒ]/g,'O').replace(/[–—−]/g,'-');
  const damage = {};
  const ambiguous = new Set();
  const matches = new Set();
  const types = new Set();
  for (const line of text.split('\n')) {
    const range = line.match(/(?:\bO+NE[ -]HAND DAMAGE|TW[OE][ -]HAND DAMAGE|THR[OE]W(?:ING)? DAMAGE|DEGATS (?:A (?:UNE|DEUX|1|2) MAINS?|DE LANCER|DE JET)) *:?\s*([0-9I|O\[]{1,4}) *(?:T[OE&Æ]|VO|A|-) *([0-9I|O\[]{1,4})\b/);
    // A catalogue can have two variable endpoints on the same line.
    if (range && !/\d/.test(line.slice(range.index + range[0].length))) {
      const mode = /THR|LANCER|JET/.test(range[0]) ? 'throw' : 'hand';
      const [min,max] = range.slice(1).map(n => Number(n.replace(/[I|\[]/g,'1').replace(/O/g,'0')));
      if (min > 0 && max >= min) {
        if (damage[mode] && (min !== damage[mode].min || max !== damage[mode].max)) ambiguous.add(mode);
        damage[mode] = {min,max};
        matches.add('weapon');
      }
    }
    // A skill, a chance to block on an affix or a numeric condition cannot
    // identify a piece of equipment. Ignore named procs and charges too.
    if (/[+%] *\d|\d *%|\b\d+ (?:TO|A|AU|AUX)\b|\b(?:SKILLS?|COMPETENCES?|ONLY|UNIQUEMENT|CHARGES|MASTERY)\b/.test(line) &&
        !/(?:CHANCE T[OE] BL[OE]CK|SMITE DAMAGE|KICK DAMAGE|THR[OE]W(?:ING)? DAMAGE)/.test(line)) continue;
    const label = line.replace(/^[^A-Z]+|[^A-Z0-9]+$/g,'').replace(/ +/g,' ');
    const match = slotPatterns.find(([,pattern]) => pattern.test(label));
    if (match) matches.add(match[0]);
    const type = weaponTypes.find(([,pattern]) => pattern.test(label));
    if (type) {
      types.add(type[0]);
      matches.add('weapon');
    }
  }
  for (const mode of ambiguous) delete damage[mode];
  const slot = Object.keys(damage).length ? 'weapon' : matches.size === 1 ? [...matches][0] : 'general';
  const weaponType = damage.throw || types.has('throw') ? 'throw' : types.size === 1 ? [...types][0] : null;
  return {slot, damage, weaponType};
}

function scoreItem(raw, archetype = 'melee', context = {}) {
  const reading = readItem(raw);
  const equipment = readEquipment(raw,context.heading);
  return {...reading, ...rating.evaluate(reading, archetype, context, equipment)};
}

if (typeof module !== 'undefined') {
  module.exports = {cleanOcrText, normalizeText, fixCommonOcrMistakes, readEquipment, readItem, scoreItem, labels};
}
