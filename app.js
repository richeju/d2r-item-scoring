'use strict';

const byId = id => document.getElementById(id);
const input = byId('ocrInput');
const preview = byId('preview');
const drop = byId('drop');
const format = value => value.toLocaleString('fr-FR');
let heading = '';
let original = '';
let verification = '';
let tieBreak = '';
let detectedLines = 0;
let currentJob;
let engine;

// Only map lines back to the editor when OCR produced one line per
// detected bonus. A legacy tooltip may also include the title and requirements.
function showLinesToCheck(effectCount) {
  const review = byId('review');
  const list = byId('reviewLines');
  review.hidden = true;
  list.replaceChildren();
  if (!detectedLines || effectCount >= detectedLines) return;
  const lines = [...input.value.matchAll(/[^\n]+/g)].filter(m => m[0].trim());
  if (lines.length !== detectedLines) return;
  for (const match of lines) {
    const [line] = match;
    const {index} = match;
    const item = readItem(line);
    if (item.effectCount || item.variable.length) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = line;
    button.onclick = () => {
      input.focus();
      input.setSelectionRange(index, index + line.length);
    };
    list.append(button);
  }
  if (list.childElementCount) {
    byId('reviewSummary').textContent = 'Lignes à vérifier (' + list.childElementCount + ')';
    review.hidden = false;
  }
}

let pinned;
let weaponInputs = {};
const weaponMode = () => byId('archetype').value === 'throw' ? 'throw' : 'hand';
const profileSelect = byId('archetype');
const slotSelect = byId('slot');
const characterForm = byId('characterForm');
const number = id => byId(id).value === '' ? undefined : byId(id).valueAsNumber;

for (const [key,label] of Object.entries(rating.profiles)) profileSelect.add(new Option(label,key));
for (const [key,label] of Object.entries(rating.slots)) slotSelect.add(new Option(label,key));
for (const [key,label] of Object.entries(rating.elements)) {
  const title = document.createElement('span');
  title.textContent = label;
  byId('resFields').append(title);
  for (const cap of [false,true]) {
    const field = document.createElement('input');
    field.type = 'number';
    field.id = (cap ? 'cap-' : 'res-')+key;
    field.min = cap ? 75 : -100;
    field.max = cap ? 95 : 999;
    field.placeholder = cap ? '75' : '0';
    field.setAttribute('aria-label', label+(cap ? ' · plafond en %' : ' · résistance actuelle en %'));
    byId('resFields').append(field);
  }
}

function characterContext() {
  const values = prefix => Object.fromEntries(Object.keys(rating.elements).map(el => [el,number(prefix+el)]));
  const speed = key => ({before:number(key+'Before'), target:number(key+'Target')});
  return {
    character:byId('character').value,
    resistances:values('res-'), caps:values('cap-'), fcr:speed('fcr'), ias:speed('ias')
  };
}

function itemContext() {
  return {slot:slotSelect.value, heading, weapon:weaponInputs[weaponMode()] || {}};
}

function showText(id, text) {
  const node = byId(id);
  node.hidden = !text;
  node.textContent = text;
}

function showCharacter(context) {
  const caster = profileSelect.value === 'caster';
  byId('attackFields').hidden = caster;
  byId('castFields').hidden = !caster;
  const before = context.fcr.before;
  const stops = rating.casting[context.character];
  const next = stops?.find(step => step > before);
  byId('fcrTarget').placeholder = next ? String(next) : 'Facultatif';
  byId('castHint').textContent = stops ?
    'Paliers en % · '+stops.join(' / ')+'. Indique ta vitesse actuelle pour utiliser le prochain palier, ou saisis un objectif.' :
    'Choisis ta classe et indique ta vitesse actuelle pour calculer le prochain palier. Tu peux aussi saisir un objectif.';
  const summary = [];
  if (context.character) summary.push(byId('character').selectedOptions[0].textContent);
  const target = caster ? context.fcr.target ?? next : context.ias.target;
  if (target) summary.push((caster ? 'FCR ' : 'IAS ')+target+' %');
  if (byId('resFields').querySelector('input:not(:placeholder-shown)')) summary.push('Résistances ajustées');
  byId('settingsHint').textContent = summary.join(' · ') || 'Classe, paliers et résistances';
}

function showWeapon(item, context) {
  const {equipment, weapon} = item;
  const visible = item.slot === 'weapon' && !item.incompatible && profileSelect.value !== 'caster';
  byId('weaponFields').hidden = !visible;
  if (!visible) return;
  const range = equipment.damage[profileSelect.value === 'throw' ? 'throw' : 'hand'];
  byId('weaponMin').placeholder = range?.min ?? 'Min.';
  byId('weaponMax').placeholder = range?.max ?? 'Max.';
  const hint = byId('weaponHint');
  const incomplete = !weapon && (context.weapon.min != null || context.weapon.max != null);
  hint.classList.toggle('error', incomplete);
  if (incomplete) {
    hint.textContent = 'Vérifie les deux bornes. Le maximum doit être au moins égal au minimum.';
  } else if (!weapon) {
    hint.textContent = 'Saisis la plage physique affichée sur l’arme. Sans elle, la note estime seulement les bonus.';
  } else {
    const extra = weapon.extra ? ' (bonus fixe de '+format(weapon.extra)+' inclus)' : '';
    hint.textContent = format(weapon.average)+' par coup'+extra+
      (weapon.aps ? ' · '+format(weapon.dps)+' dégâts physiques/s avant les bonus du personnage.' :
        '. Renseigne la cadence finale pour comparer les dégâts par seconde.');
  }
}

function showComparison(item, character) {
  byId('pin').hidden = !item.contributions.length;
  byId('pin').textContent = pinned ? 'Remplacer la référence' : 'Garder pour comparer';
  byId('comparison').hidden = !pinned;
  if (!pinned) return;
  const ref = scoreItem(pinned.text,profileSelect.value,
    {...character, ...pinned.context, weapon:pinned.weapons[weaponMode()]});
  byId('reference').textContent = 'Référence · '+rating.slots[ref.slot]+' · '+format(ref.score)+' / 100';
  const difference = byId('difference');
  difference.className = '';
  if (!item.contributions.length) {
    difference.textContent = 'Ajoute un autre objet pour comparer les notes.';
  } else if (item.incompatible || ref.incompatible) {
    difference.textContent = 'Choisis deux armes compatibles avec le profil.';
  } else if (item.slot !== ref.slot) {
    difference.textContent = 'Choisis deux objets du même emplacement pour calculer l’écart.';
  } else if (profileSelect.value !== 'caster' &&
      (!!item.weapon !== !!ref.weapon || !!item.weapon?.aps !== !!ref.weapon?.aps)) {
    difference.textContent = 'Utilise les mêmes données pour les deux armes, par coup ou par seconde.';
  } else {
    const delta = Math.round((item.score-ref.score)*10)/10;
    const signed = n => (n>0 ? '+' : '')+format(n);
    const rate = item.weapon?.aps;
    let details = '';
    if (item.weapon && ref.weapon && profileSelect.value !== 'caster') {
      const damage = rate ? item.weapon.dps-ref.weapon.dps : item.weapon.average-ref.weapon.average;
      details = ' · '+signed(damage)+(rate ? ' dégâts/s' : ' dégâts par coup');
    }
    difference.textContent = (delta ? signed(delta)+' point'+(Math.abs(delta)>1 ? 's' : '') : 'Même note')+details;
    if (delta) difference.className = delta>0 ? 'evaluation-strong' : 'evaluation-poor';
  }
}

function showTable(contributions) {
  const table = byId('detailsTable');
  const body = table.tBodies[0];
  body.replaceChildren();
  byId('explain').hidden = table.hidden = contributions.length === 0;
  for (const {key, label, display, weight, subtotal, reason, reference, unit} of contributions) {
    const row = body.insertRow();
    row.dataset.key = key;
    const cell = row.insertCell();
    const title = document.createElement('span');
    title.textContent = label;
    cell.append(title);
    if (reason) {
      const note = document.createElement('div');
      note.className = 'reason';
      note.textContent = reason;
      cell.append(note);
    }
    if (weight) {
      const detail = document.createElement('div');
      detail.className = 'rule';
      detail.textContent = 'Repère de '+format(reference)+unit;
      cell.append(detail);
    }
    for (const field of [display, format(weight), format(subtotal)]) row.insertCell().textContent = field;
  }
}

function render() {
  const character = characterContext();
  const context = itemContext();
  const item = scoreItem(input.value, profileSelect.value, {...character,...context});
  const {normalized, stats, variable, notes, contributions, unweighted, effectCount, score, summary} = item;
  const hasScore = contributions.length > 0;
  byId('example').hidden = Boolean(input.value || preview.hasAttribute('src'));
  slotSelect.options[0].textContent = item.equipment.slot === 'general' ? 'Automatique' :
    'Auto · '+rating.slots[item.equipment.slot];
  const slotHint = item.slot === 'general' && slotSelect.value === 'auto' ?
    'Barème général. Choisis l’emplacement pour affiner la note.' :
    item.equipment.slot !== 'general' && item.equipment.slot !== item.slot ?
      'Emplacement détecté « '+rating.slots[item.equipment.slot]+' ». Le calcul utilise « '+rating.slots[item.slot]+' ».' : '';
  showText('slotHint',hasScore ? slotHint : '');
  showCharacter(character);
  showWeapon(item,context);
  showComparison(item,character);
  showTable(contributions);
  showText('resistanceBreakdown',item.elementsUsed.map(r => {
    const change = (r.added >= 0 ? '+' : '')+format(r.added)+' %';
    const cap = r.increase ? 'plafond +'+format(r.increase)+' %' : '';
    const raw = [r.added ? change : '',cap].filter(Boolean).join(', ');
    return r.label+' ('+raw+') '+format(Math.min(r.before,r.cap))+' → '+format(r.after)+' %'+
      (r.after === r.afterCap ? ' au plafond' : '');
  }).join('\n'));
  showText('variable',variable.length ? 'Valeurs variables exclues du score (' +
    variable.join(', ') + '). Saisis les valeurs exactes de ton objet.' : '');
  if ([...document.querySelectorAll('input:invalid')].some(field => !field.closest('[hidden]'))) {
    notes.push('Vérifie les champs signalés dans les réglages. La note est provisoire.');
  }
  showText('scoreNotes',notes.join(' '));
  byId('unweighted').hidden = !unweighted.length;
  byId('otherEffects').replaceChildren(...unweighted.map(label => {
    const effect = document.createElement('li');
    effect.textContent = label;
    return effect;
  }));
  showLinesToCheck(effectCount);
  byId('result').textContent = hasScore ? format(score) : '—';
  if (hasScore) {
    const scale = document.createElement('span');
    scale.textContent = ' / 100';
    byId('result').append(scale);
  }
  byId('tier').className = summary.className;
  showText('tier',hasScore ? summary.label : '');
  byId('scale').hidden = !hasScore;
  byId('meter').style.width = score+'%';
  showText('evaluation',hasScore ? '' :
    unweighted.length ? 'Les effets reconnus sont hors barème.' :
    input.value.trim() ? 'Aucun bonus du barème reconnu. Vérifie le texte et les valeurs.' :
    'Ajoute une capture ou saisis les bonus de ton objet.');
  byId('debugLog').textContent = [
    'Lecture originale', original || '—',
    ...(heading ? ['En-tête de l’objet', heading] : []),
    ...(verification ? ['Seconde lecture', verification] : []),
    ...(tieBreak ? ['Lecture de contrôle', tieBreak] : []),
    'Texte normalisé', normalized || '—',
    'Bonus détectés', JSON.stringify(stats, null, 2)
  ].join('\n');
}

function statusMessage(message = '', error = false) {
  byId('status').textContent = message;
  byId('status').className = error ? 'error' : '';
}

function compareReadings(first, second, lineCount) {
  const checks = [];
  for (const [key, a] of Object.entries(first.stats)) {
    const b = second.stats[key];
    if (a === b) continue;
    const row = first.bonuses.find(row => row.key === key) ||
      second.bonuses.find(row => row.key === key);
    const values = a && b ? format(a) + ' ou ' + format(b) : 'une seule lecture';
    checks.push('« ' + (row?.label || labels[key]) + ' » (' + values + ')');
  }
  if (first.stats.res === second.stats.res &&
      (JSON.stringify(first.resistances) !== JSON.stringify(second.resistances) ||
       JSON.stringify(first.resistanceChanges) !== JSON.stringify(second.resistanceChanges))) {
    checks.push('la répartition des résistances');
  }
  for (const [key,range] of Object.entries(first.ranges)) {
    const other = second.ranges[key];
    if (other && range[0] === other[0] && range[1] !== other[1]) {
      checks.push('le maximum de « '+labels[key]+' » ('+range[1]+' ou '+other[1]+')');
    }
  }
  if (checks.length) return 'Vérifie ' + checks.join(', ') + ' sur la capture.';
  if (first.effectCount < lineCount) {
    return 'Certaines lignes ne figurent pas dans le résultat. Vérifie les bonus.';
  }
  return '';
}

// Prefer a complete reading only if it preserves the kinds of bonuses
// detected initially and accounts for more of the actual lines. Never
// splice readings together or use the score as a quality signal.
function preferAlternate(first, second, expectedLines) {
  const count = second.normalized.split('\n').filter(line => line.trim()).length;
  if (count !== expectedLines) return false;
  // An extra unweighted effect can explain a missing line without changing
  // the score. Only take it if the entire first reading is preserved.
  if (second.scoredLines === first.scoredLines) {
    return second.effectCount > first.effectCount && second.effectCount <= expectedLines &&
      preservesValues(first, second) && first.variable.every(range => second.variable.includes(range));
  }
  return second.scoredLines > first.scoredLines && second.scoredLines <= expectedLines &&
    first.bonuses.every(({key}) => second.bonuses.some(other => other.key === key));
}

// Contrast changes on the pixel font can also change the shape of
// small digits. Only replace that first pass if every known value stays.
function preservesValues(first, second) {
  return first.bonuses.every(({key,value}) => key === 'res' || second.stats[key] === value) &&
    first.resistances.every(({label,value}) =>
      second.resistances.some(other => other.label === label && other.value === value)) &&
    Object.entries(first.resistanceChanges).every(([element,r]) =>
      (!r.penalty || r.penalty === second.resistanceChanges[element].penalty) &&
      (!r.increase || r.increase === second.resistanceChanges[element].increase)) &&
    Object.entries(first.ranges).every(([key,range]) => second.ranges[key]?.[1] === range[1]) &&
    first.unweighted.every(effect => second.unweighted.includes(effect)) &&
    first.extraRatings.every(rating => second.extraRatings.includes(rating));
}

function sameBonusesDisagree(first, second) {
  const keys = Object.keys(first.stats);
  return keys.every(key => Boolean(first.stats[key]) === Boolean(second.stats[key])) &&
    keys.some(key => first.stats[key] !== second.stats[key]) &&
    first.unweighted.every(effect => second.unweighted.includes(effect)) &&
    first.extraRatings.every(rating => second.extraRatings.includes(rating)) &&
    second.resistances.length >= first.resistances.length;
}

// These numbers are reasons to verify an image, never caps on user input.
function uncertainDigits(item) {
  const {stats} = item;
  return stats.skills > 10 || stats.leech > 100 || stats.fcr > 100 || stats.ds > 100 ||
    stats.defense > 999 || item.resistances.some(r => r.value > 100);
}

// Two independent crops must agree on the complete structured reading.
// Never copy a digit or a single line from a different transcription.
async function checkRows(worker, tooltip, selected, signal) {
  const count = tooltip.lines.length;
  const signature = r => JSON.stringify([r.stats,r.ranges,r.ratings,r.resistances,
    r.resistanceChanges,r.skillBonuses.map(s => [s.type,s.value,s.label,rating.skillClass(s)]),r.damageBounds,
    r.poisonSeconds,r.drPercent,r.damagePlus,r.unweighted]);
  const previous = signature(selected);
  const candidates = new Map();
  for (const mode of ['colour','light','crisp']) {
    const canvas = tooltip.rows(mode);
    if (!canvas) break;
    const result = await worker.recognize(canvas).catch(() => null);
    if (signal.aborted) return null;
    if (result?.data.lines?.length !== count) continue;
    const checks = {};
    const text = cleanOcrText(readIsolatedText(result.data,canvas,checks));
    const reading = readItem(text);
    if (reading.variable.length || uncertainDigits(reading) ||
        reading.effectCount < selected.effectCount || reading.effectCount > count) continue;
    const key = signature(reading);
    if (key === previous) return null;
    if (!sameBonusesDisagree(selected,reading) &&
        !(preferAlternate(selected,reading,count) && preservesValues(selected,reading))) continue;
    const raw = result.data.text.trim();
    const other = candidates.get(key);
    if (other) return {text,canvas,checks,raw:other+'\nVérification des lignes isolées\n'+raw};
    candidates.set(key,raw);
  }
  return null;
}

// Short, compressed tooltips can lose their plus signs against the inventory
// grid. Accept a different value only if two isolated crops agree on the
// whole text, including ranges, durations and effects outside the score.
async function recoverSmallText(worker, tooltip, selected, signal) {
  const count = tooltip.lines.length;
  if (!tooltip.isolated || selected.effectCount >= count || selected.variable.length) return null;
  const read = async retry => {
    const canvas = tooltip.isolated(retry);
    const result = await worker.recognize(canvas).catch(() => null);
    if (signal.aborted || !result?.data.text) return null;
    const checks = {};
    const text = cleanOcrText(readIsolatedText(result.data,canvas,checks));
    return {text, canvas, checks, raw:result.data.text.trim()};
  };
  const candidate = await read(false);
  if (!candidate) return null;
  const reading = readItem(candidate.text);
  if (reading.effectCount !== count || reading.variable.length || !preferAlternate(selected,reading,count)) return null;
  // The number may have been misread (e.g. 6% instead of 5% mana stolen).
  // Keep the effect itself even when it carries no points.
  const names = reading.unweighted.map(effect => effect.split(' (')[0]);
  if (selected.unweighted.some(effect => !names.includes(effect.split(' (')[0]))) return null;
  const confirmation = await read(true);
  if (!confirmation || normalizeText(confirmation.text) !== reading.normalized) return null;
  return {...candidate, raw:candidate.raw+'\nVérification des lignes isolées\n'+confirmation.raw};
}

function cancelJob() {
  currentJob?.abort();
  currentJob = null;
  statusMessage();
}

function resetSelection() {
  cancelJob();
  if (preview.hasAttribute('src')) URL.revokeObjectURL(preview.src);
  preview.removeAttribute('src');
  preview.hidden = true;
  heading = original = verification = tieBreak = input.value = '';
  detectedLines = 0;
  weaponInputs = {};
  setWeaponInputs();
  byId('review').open = false;
  byId('magnifier').hidden = true;
  byId('magnifier').open = false;
  byId('ocrView').replaceChildren();
  input.rows = 7;
  render();
}

// Load only on demand so manual scoring is also available offline.
function loadEngine() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!engine) {
    engine = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        engine = null;
        reject(new Error('Moteur indisponible'));
      };
      document.head.append(script);
    });
  }
  return engine;
}

async function processImageBlob(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    statusMessage('Choisis un fichier image.', true);
    return;
  }
  resetSelection();
  const job = currentJob = new AbortController();
  const {signal} = job;
  const timer = setTimeout(() => {
    if (job !== currentJob) return;
    cancelJob();
    statusMessage('Lecture trop longue. Vérifie ta connexion ou saisis le texte.', true);
  }, 90000);
  let worker;
  let verifying = false;
  const terminate = () => {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  };
  signal.addEventListener('abort', terminate, {once:true});
  try {
    statusMessage('Ouverture de la capture…');
    preview.src = URL.createObjectURL(file);
    byId('example').hidden = true;
    await preview.decode();
    if (signal.aborted) return;
    preview.hidden = false;
    let tooltip = prepareTooltip(preview);
    if (tooltip?.multiple) {
      statusMessage('Plusieurs blocs de bonus détectés. Recadre la capture sur un seul objet.', true);
      return;
    }
    statusMessage('Chargement du moteur français et anglais…');
    const ocr = await loadEngine();
    if (signal.aborted) return;
    worker = await ocr.createWorker('eng+fra', 1, {
      corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5',
      logger: message => {
        if (!signal.aborted && message.status === 'recognizing text') {
          const label = verifying ? 'Vérification des bonus… ' : 'Lecture de l’objet… ';
          statusMessage(label + Math.round(message.progress * 100) + ' %');
        }
      },
      errorHandler: () => {
        if (job !== currentJob || verifying) return;
        cancelJob();
        statusMessage('Lecture impossible. Vérifie ta connexion ou saisis le texte.', true);
      }
    });
    if (signal.aborted) return;
    let {data} = await worker.recognize(tooltip?.canvas ?? file);
    if (signal.aborted) return;
    let text = cleanOcrText(readTooltip(data, tooltip));
    if (tooltip?.reverse && readItem(text).effectCount < 2) {
      const other = tooltip.reverse();
      if (other?.canvas) {
        const second = await worker.recognize(other.canvas).catch(() => null);
        if (signal.aborted) return;
        if (second?.data.text) {
          const alternative = cleanOcrText(readTooltip(second.data, other));
          if (readItem(alternative).effectCount > readItem(text).effectCount) {
            data = second.data;
            text = alternative;
            tooltip = other;
          }
        }
      }
    }
    let warning = '';
    if (tooltip) {
      // Compare both readings independently of the selected scoring profile.
      verifying = true;
      const check = await worker.recognize(tooltip.comparison).catch(() => null);
      if (signal.aborted) return;
      if (check?.data.text) {
        verification = check.data.text.trim();
        const alternate = cleanOcrText(readTooltip(check.data, tooltip, tooltip.comparison));
        const count = tooltip.lines.length;
        const first = readItem(text), second = readItem(alternate);
        warning = compareReadings(first, second, count);
        // A touching "TO" can become "70" after the skill level. Only
        // trust a different level if it was actually read with the word.
        const joinedWord = first.skillBonuses.length === 1 && second.skillBonuses.length === 1 &&
          first.skillBonuses[0].type === second.skillBonuses[0].type &&
          String(first.stats.skills) === String(second.stats.skills)+'70' &&
          !/\bTO\b/.test(first.skillBonuses[0].text) && /\bTO\b/.test(second.skillBonuses[0].text) &&
          second.scoredLines >= first.scoredLines && first.bonuses.every(({key,value}) =>
            key === 'skills' || second.stats[key] === value);
        let useAlternate = joinedWord || (preferAlternate(first, second, count) &&
          (tooltip.adaptive || preservesValues(first, second)));
        // Prefer the second reading only if a third scale independently
        // confirms the values that differ.
        if (!useAlternate && tooltip.tieBreak && sameBonusesDisagree(first, second)) {
          const control = tooltip.tieBreak();
          const vote = await worker.recognize(control).catch(() => null);
          if (signal.aborted) return;
          if (vote?.data.text) {
            tieBreak = vote.data.text.trim();
            const controlText = cleanOcrText(readTooltip(vote.data, tooltip, control));
            const third = readItem(controlText);
            if (preferAlternate(first, third, count) && preferAlternate(second, third, count)) {
              text = controlText;
              tooltip.canvas = control;
              warning = 'Lecture de contrôle retenue. ' + compareReadings(third, first, count);
            } else {
              useAlternate = Object.keys(second.stats).every(key => second.stats[key] === third.stats[key]);
            }
          }
        }
        if (useAlternate) {
          text = alternate;
          tooltip.canvas = tooltip.comparison;
          const remaining = compareReadings(second, first, count);
          warning = remaining ? 'Seconde lecture retenue. ' + remaining : '';
        }
        // Preserve a complete tie-break reading, including corrected zeros.
        // If it still misses lines, verify the isolated crops against it.
        const selected = readItem(text);
        const review = tooltip.rows && !selected.variable.length && selected.scoredLines &&
          (uncertainDigits(selected) || (tooltip.adaptive && selected.effectCount < count) ||
           (first.stats.ds && first.stats.ds !== second.stats.ds));
        if (tooltip.isolated || review) {
          let recovered = await recoverSmallText(worker,tooltip,selected,signal);
          if (signal.aborted) return;
          if (!recovered && review) recovered = await checkRows(worker,tooltip,selected,signal);
          if (signal.aborted) return;
          if (recovered) {
            text = recovered.text;
            tieBreak = [tieBreak,recovered.raw].filter(Boolean).join('\n');
            Object.assign(tooltip,recovered.checks,{canvas:recovered.canvas});
            warning = 'Deux lectures des lignes isolées concordent. Vérifie les chiffres sur la capture.';
          }
        }
      } else {
        warning = 'Seconde lecture indisponible. Vérifie les chiffres sur la capture.';
      }
      tooltip.canvas.setAttribute('aria-label', 'Zone agrandie avec contraste renforcé');
      byId('ocrView').replaceChildren(tooltip.canvas);
      byId('magnifier').hidden = false;
    }
    // Read the equipment type independently. Header noise must never change
    // bonus selection, the line count, or the user's editable transcription.
    const headerImage = tooltip?.heading(false);
    if (headerImage) {
      verifying = true;
      const result = await worker.recognize(headerImage).catch(() => null);
      if (signal.aborted) return;
      heading = result?.data.text?.trim() || '';
      const meta = readEquipment(heading);
      if (meta.slot === 'general' || (meta.slot === 'weapon' && (!meta.damage.hand || !meta.weaponType ||
          (meta.weaponType === 'throw' && !meta.damage.throw))) ||
          (/THR.W.*DAM/i.test(heading) && !meta.damage.throw)) {
        const retry = tooltip.heading(true);
        const second = retry && await worker.recognize(retry).catch(() => null);
        if (signal.aborted) return;
        const alternate = tooltip.isolated && meta.slot === 'weapon' && second?.data.text ?
          readIsolatedText(second.data,retry,tooltip) : second?.data.text?.trim() || '';
        const other = readEquipment(alternate);
        if (meta.slot === 'general' && other.slot !== 'general') heading = alternate;
        else if (meta.slot === 'weapon' && other.slot === 'weapon') heading += '\n'+alternate;
        const current = readEquipment(text,heading);
        const thrown = current.weaponType === 'throw';
        const incomplete = current.slot === 'weapon' && (!current.damage.hand || !current.weaponType ||
          (thrown && !current.damage.throw));
        if (incomplete || current.slot === 'general') {
          // On left-aligned catalogue cards two variable endpoints can
          // extend beyond the normal crop. Read the entire line once.
          const catalogue = /\d+ *- *\d+ *(?:T[OE]|[AÀ]) *\d+/i.test(heading);
          const mode = catalogue ? 'catalogue' : !thrown ? 'wide' : !current.damage.throw ? 'thin' : 'hand';
          const extra = tooltip.heading(mode);
          const next = extra && await worker.recognize(extra).catch(() => null);
          if (signal.aborted) return;
          const raw = next?.data.text?.trim() || '';
          const candidate = readEquipment(raw);
          if (catalogue && candidate.slot === 'weapon' && readItem('',raw).variable.length >= 2) {
            heading = raw;
          } else if (current.slot === 'general' && candidate.slot !== 'general') heading = raw;
          else if (incomplete && candidate.slot === 'weapon') {
            // Two conflicting reads may each have lost a different digit.
            // Keep the third one intact only if each endpoint is confirmed.
            const confirmed = ['hand','throw'].every(key => {
              const range = candidate.damage[key];
              const earlier = [meta.damage[key],other.damage[key]].filter(Boolean);
              return range && (!earlier.length || ['min','max'].every(end =>
                earlier.some(previous => range[end] === previous[end])));
            });
            heading = confirmed && thrown ? raw : heading+'\n'+raw;
          }
        }
      }
    }
    original = data.text.trim();
    detectedLines = tooltip?.lines.length || 0;
    const item = readItem(text,heading);
    if (text && !item.bonuses.length && !item.unweighted.length && !item.variable.length &&
        !Object.keys(readEquipment(text,heading).damage).length) {
      warning = 'Aucun bonus reconnu. Recadre l’infobulle ou saisis le texte.';
    } else if (item.stats.dmg && /\bAPPS +\d+-/i.test(original)) {
      warning = 'Vérifie la plage de dégâts sur la capture. ' + warning;
    }
    if (tooltip?.checkedZero) {
      warning = 'Un zéro a été lu deux fois au même endroit. ' +
        (warning || 'Vérifie les chiffres sur la capture.');
    }
    if (tooltip?.checkedStrokes) {
      warning = 'Le nombre de chiffres a été contrôlé sur l’image. ' +
        (warning || 'Vérifie les 1 et les 0 sur la capture.');
    }
    const equipment = readEquipment(text,heading);
    if (!item.variable.length && equipment.slot === 'weapon' && (!equipment.damage.hand ||
        (equipment.weaponType === 'throw' && !equipment.damage.throw))) {
      warning = 'Plage de dégâts incomplète. Vérifie les valeurs de l’arme. ' + warning;
    }
    if (uncertainDigits(item)) {
      warning = 'Un chiffre semble mal lu. Vérifie les valeurs avant de comparer. ' + warning;
    } else if (tooltip?.adaptive && tooltip.lines.some(row => row.h <= 5) && item.effectCount) {
      warning = 'Texte très petit. Vérifie les chiffres ou utilise une capture plus grande. ' + warning;
    }
    const similarDigits = [];
    if (tooltip?.checkedThree) similarDigits.push('3 et 8');
    if (tooltip?.checkedFive) similarDigits.push('5 et 6');
    if (similarDigits.length) {
      warning = ('Chiffres proches dans cette police (' + similarDigits.join(', ') +
        '). ' + (warning || 'Vérifie les valeurs sur la capture.'));
    }
    input.value = text;
    input.rows = Math.min(16, Math.max(7, input.value.split('\n').length));
    const complete = item.effectCount > 1 && item.effectCount === detectedLines;
    let overview = '';
    if (complete) {
      overview = item.effectCount + ' effets reconnus';
      if (item.unweighted.length) overview += ', dont ' + item.unweighted.length + ' hors barème';
      overview += '.';
    }
    const summary = [overview,warning].filter(Boolean).join(' ');
    statusMessage(text ? 'Lecture terminée. ' + (summary || 'Vérifie les valeurs dans le tableau.') :
      'Aucun texte détecté. Recadre la capture ou saisis les bonus.', !text);
    if (text && warning) byId('status').className = 'warning';
    render();
  } catch {
    if (!signal.aborted) statusMessage(preview.hidden ? 'Image illisible. Essaie une autre capture.' :
      'Lecture impossible. Vérifie ta connexion ou saisis le texte.', true);
  } finally {
    signal.removeEventListener('abort', terminate);
    if (currentJob === job) currentJob = null;
    terminate();
  }
}

byId('screenshot').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  processImageBlob(file);
};
byId('resetBtn').onclick = () => {
  slotSelect.value = 'auto';
  resetSelection();
};
function setWeaponInputs() {
  const values = weaponInputs[weaponMode()] || {};
  byId('weaponMin').value = values.min ?? '';
  byId('weaponMax').value = values.max ?? '';
  byId('weaponAps').value = values.aps ?? '';
}

profileSelect.onchange = () => {
  setWeaponInputs();
  render();
};
slotSelect.onchange = characterForm.oninput = render;
byId('weaponFields').oninput = () => {
  weaponInputs[weaponMode()] = {min:number('weaponMin'), max:number('weaponMax'), aps:number('weaponAps')};
  render();
};
characterForm.onsubmit = event => event.preventDefault();
byId('resetCharacter').onclick = () => {
  characterForm.reset();
  render();
};
byId('showRules').onchange = event => {
  byId('detailsTable').classList.toggle('showRules',event.target.checked);
};
byId('pin').onclick = () => {
  pinned = {text:input.value,context:itemContext(),weapons:{...weaponInputs}};
  render();
};
byId('unpin').onclick = () => {
  pinned = null;
  render();
};
input.oninput = event => {
  cancelJob();
  // Pasting a replacement tooltip starts a new item. Editing just one line
  // must retain the header, selected range and magnifier.
  if (!input.value.trim() || (event.inputType === 'insertFromPaste' &&
      event.data?.trim() === input.value.trim())) {
    heading = '';
    weaponInputs = {};
    setWeaponInputs();
  }
  render();
};
byId('example').onclick = () => {
  slotSelect.value = 'auto';
  resetSelection();
  input.value = ['Stone Buckle', 'Belt', '+15 to Attack Rating', '+24% Enhanced Defense',
    '+2 to Strength', '+8 Maximum Stamina', 'Lightning Resist +8%',
    'Attacker Takes Damage of 1', '+1 to Light Radius'].join('\n');
  render();
};
document.addEventListener('paste', event => {
  const image = Array.from(event.clipboardData?.files || []).find(file => file.type.startsWith('image/'));
  if (!image) return;
  event.preventDefault();
  processImageBlob(image);
});
drop.ondragover = event => {
  event.preventDefault();
  drop.classList.add('active');
};
drop.ondragleave = () => drop.classList.remove('active');
drop.ondrop = event => {
  event.preventDefault();
  drop.classList.remove('active');
  processImageBlob(event.dataTransfer.files[0]);
};
render();
