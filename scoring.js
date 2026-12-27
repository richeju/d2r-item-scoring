const weightsByArchetype = {
  melee: {
    hp: 3, vit: 8, str: 6, dex: 4, res: 10, ias: 12, leech: 10, cb: 15, ds: 10, ed: 8, dr: 12,
    lapk: 2, mapk: 1, fcr: 2, skills: 12, mf: 2, rep: 4, ar: 2, dmg: 6, frw: 4,
    mana: 1, defense: 2, stamina: 1,
    cold_dmg: 2, fire_dmg: 2, lightning_dmg: 2, poison_dmg: 2
  },
  caster: {
    hp: 4, vit: 10, str: 0, dex: 0, res: 12, ias: 2, leech: 0, cb: 0, ds: 0, ed: 0, dr: 6,
    lapk: 1, mapk: 6, fcr: 10, skills: 15, mf: 4, rep: 3, ar: 0, dmg: 1, frw: 2,
    mana: 5, defense: 1, stamina: 0.5,
    cold_dmg: 4, fire_dmg: 4, lightning_dmg: 4, poison_dmg: 4
  }
};

const evaluationThresholds = {
  melee: [
    { limit: 60, label: 'Faible', className: 'evaluation-poor', hint: "Les bonus sont trop faibles pour un personnage au corps à corps." },
    { limit: 120, label: 'Correct', className: 'evaluation-average', hint: "Peut dépanner en attendant mieux." },
    { limit: Infinity, label: 'Excellent', className: 'evaluation-strong', hint: "Très bon potentiel pour le corps à corps." }
  ],
  caster: [
    { limit: 50, label: 'Faible', className: 'evaluation-poor', hint: "Pas assez d'avantages pour un lanceur de sorts." },
    { limit: 100, label: 'Correct', className: 'evaluation-average', hint: "Peut rendre service en attendant mieux." },
    { limit: Infinity, label: 'Excellent', className: 'evaluation-strong', hint: "Bon potentiel pour un lanceur de sorts." }
  ]
};

function describeTopContributions(contributions) {
  if (!contributions.length) return '';
  const top = contributions
    .filter(entry => entry.subtotal > 0)
    .sort((a, b) => b.subtotal - a.subtotal)
    .slice(0, 3)
    .map(entry => `${entry.label} (+${entry.subtotal.toLocaleString('fr-FR')})`);
  return top.length ? 'Points forts : ' + top.join(', ') + '.' : '';
}

function summarizeScore(score, archetype, contributions) {
  const tiers = evaluationThresholds[archetype] || evaluationThresholds.melee;
  const tier = tiers.find(t => score < t.limit) || tiers[tiers.length - 1];
  return {
    message: `${tier.label}. ${tier.hint} ${describeTopContributions(contributions)}`.trim(),
    className: tier.className
  };
}

// Restrict numeric substitutions to the position of a bonus. A label, an
// item name or a valid number must never supply a missing digit.
function cleanOcrText(text) {
  return text
    // Slashed zero and the cross inside O cause different errors in
    // numbers and words. Only treat a lookalike as a digit in a number.
    .replace(/^[\t ]*[#*“”«»©@"]+ *(?=\d)/gm, '+')
    .replace(/\bT(?:®|&|E|0|6|@|©|EO)(?= +[A-Z])/gi, 'TO')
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
    .replace(/\bFINE(?= +RESIST\b)/gi, 'FIRE')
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
    .replace(/\bRUN *\/ *W *A[IL][KR]\b/gi, 'RUN/WALK')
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
// cannot supply a skill level. Keep the first skill bonus in reading order.
function readSkills(text) {
  const general = text.match(/\+?(\d+) +(?:(?:TO )?(?:[A-Z]+ ){0,4}(?:SKILLS|SKILL LEVELS)|(?:A )?TOUTES LES COMPETENCES|AUX (?:NIV[.,]? DE )?COMPETENCES?|(?:EN|AUX?) [A-Z ]{2,36}(?= [\[(][A-Z]+ UNIQUEMENT)|TO [A-Z ]{2,36}(?= [\[(][A-Z]+ ONLY\b))\b/);
  const mastery = text.match(/^ *\+?(\d+) (?:TO THROWING MASTERY|(?:(?:A(?: LA)?|EN) )?MAITRISE (?:DU LANCER|DES ARMES DE JET)) *(?:[\[(][A-Z]+ (?:ONLY|UNIQUEMENT)[\])])? *$/m);
  if (mastery && (!general || mastery.index <= general.index)) {
    return {value:Number(mastery[1]), label:'Maîtrise du lancer'};
  }
  return {value:Number(general?.[1] || 0), label:labels.skills};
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
    ratings.push({value, target, label:'+' + value + (match[2] ? ' %' : '') + target});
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
  const resistances = [
    ['Résistance au froid', 'COLD RESIST(?:ANCE)?|RESISTANCE AU FROID'],
    ['Résistance à la foudre', 'LIGHTNING RESIST(?:ANCE)?|RESISTANCE A LA FOUDRE'],
    ['Résistance au feu', 'FIRE RESIST(?:ANCE)?|RESISTANCE AU FEU'],
    ['Résistance au poison', 'POISON RESIST(?:ANCE)?|RESISTANCE AU POISON'],
    ['Toutes les résistances', 'ALL RESIST(?:ANCE)?S?|TOUTES LES RESISTANCES|RESISTANCES A TOUT']
  ].map(([label, name]) => {
    // Match the suffix first in sequences like "Cold Resist +5 Fire Resist +8".
    const suffix = new RegExp('(?:' + name + ') *:? *\\+?(\\d+)');
    const prefix = new RegExp('\\+?(\\d+)%? +(?:TO |A |AUX |A LA )?(?:' + name + ')\\b');
    return {label, value: read(suffix) || read(prefix)};
  }).filter(entry => entry.value);

  const skill = readSkills(text);
  const ratings = readAttackRatings(text);
  const stats = {
    res: resistances.reduce((sum, item) => sum + item.value, 0),
    str: bonus('STRENGTH|STR|FORCE'),
    dex: bonus('DEXTERITY|DEXTERITE|DEX'),
    vit: bonus('VITALITY|VITALITE|VIT'),
    hp: bonus('(?:LIFE|HP|(?:POINTS? DE )?VIE)(?! (?:STOLEN|AFTER|APRES|VOLEE|TAP))'),
    mana: bonus('MANA(?! (?:AFTER|APRES|STOLEN|VOLE))'),
    skills: skill.value,
    leech: read(/(\d+)%? *(?:LIFE STOLEN|VOL DE VIE|DE VIE VOLEE)/),
    dr: read(/(?:DAMAGE REDUCED BY|DEGATS (?:PHYSIQUES )?REDUITS DE) *\+?(\d+)/),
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
  for (const [en, fr] of Object.entries({cold:'FROID', fire:'FEU', lightning:'FOUDRE', poison:'POISON'})) {
    stats[en + '_dmg'] = read(new RegExp(
      'ADDS *(\\d+)-\\d+ *' + en.toUpperCase() + ' *DAMAGE|AJOUTE *(\\d+)-\\d+ *DEGATS DE ' + fr
    ));
  }
  if (!stats.poison_dmg) {
    stats.poison_dmg = read(/(?:^|[\n +])(\d+) (?:POISON DAMAGE|DEGATS DE POISON)\b/);
  }
  return {stats, resistances, variable, skillLabel:skill.label, ratings};
}

function scoreItem(raw, archetype = 'melee') {
  const normalized = normalizeText(raw);
  const {stats, resistances, variable, skillLabel, ratings} = parseStats(normalized);
  if (!Object.hasOwn(weightsByArchetype, archetype)) throw new RangeError('Profil inconnu');
  const weights = weightsByArchetype[archetype];
  const contributions = Object.entries(stats)
    .filter(([, value]) => value > 0 && Number.isFinite(value))
    .map(([key, value]) => ({
      key, value, weight: weights[key], subtotal: Number((value * weights[key]).toFixed(4)),
      label: key === 'res' && resistances.length === 1 ? resistances[0].label :
        key === 'skills' ? skillLabel : labels[key]
    }));
  const score = Number(contributions.reduce((sum, row) => sum + row.subtotal, 0).toFixed(4));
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
  // coefficient in either profile. Do not silently convert them to points.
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
  const notes = [];
  if (stats.skills && skillLabel !== labels.skills) {
    notes.push('Le calcul applique le poids des compétences à la maîtrise du lancer. Seules les attaques de lancer en profitent.');
  }
  const extraRatings = ratings.slice(1).map(rating => rating.label);
  if (extraRatings.length) {
    notes.push('Seule la première valeur du score d’attaque compte (' + ratings[0].label +
      '). Le calcul ne cumule pas ce bonus avec ' + extraRatings.join(', ') + '.');
  } else if (ratings[0]?.target) {
    notes.push('Ce bonus d’attaque dépend de la cible. Le calcul retient ' + ratings[0].label + '.');
  }
  if (stats.skills && normalized.split('\n').filter(line =>
      /\b(?:SKILLS|SKILL LEVELS|COMPETENCES?|ONLY|UNIQUEMENT|THROWING MASTERY|MAITRISE DU LANCER)\b/.test(line)).length > 1) {
    notes.push('Plusieurs lignes de compétences. Seule la première valeur reconnue compte.');
  }
  const scoredLines = contributions.length + Math.max(0, resistances.length - 1);
  const effectCount = scoredLines + unweighted.length + extraRatings.length;
  return { normalized, stats, resistances, variable, notes, contributions, unweighted, extraRatings, scoredLines, effectCount, score, summary: summarizeScore(score, archetype, contributions) };
}

if (typeof module !== 'undefined') module.exports = { cleanOcrText, normalizeText, fixCommonOcrMistakes, scoreItem, labels, weightsByArchetype };
