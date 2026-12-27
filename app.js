'use strict';

const byId = id => document.getElementById(id);
const input = byId('ocrInput');
const preview = byId('preview');
const drop = byId('drop');
const format = value => value.toLocaleString('fr-FR');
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
    const item = scoreItem(line);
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

function render() {
  const {normalized, stats, resistances, variable, notes, contributions, unweighted, effectCount, score, summary} = scoreItem(input.value, byId('archetype').value);
  byId('example').hidden = Boolean(input.value || preview.hasAttribute('src'));
  const table = byId('detailsTable');
  const body = table.tBodies[0];
  body.replaceChildren();
  table.hidden = contributions.length === 0;
  for (const {label, value, weight, subtotal} of contributions) {
    const row = body.insertRow();
    for (const field of [label, format(value), format(weight), format(subtotal)]) {
      row.insertCell().textContent = field;
    }
  }
  const breakdown = byId('resistanceBreakdown');
  breakdown.hidden = resistances.length < 2;
  breakdown.textContent = resistances.map(r => r.label + ' +' + format(r.value) + ' %').join(' · ');
  const ranges = byId('variable');
  ranges.hidden = !variable.length;
  ranges.textContent = variable.length ? 'Valeurs variables exclues du score (' +
    variable.join(', ') + '). Saisis les valeurs exactes de ton objet.' : '';
  byId('scoreNotes').hidden = !notes.length;
  byId('scoreNotes').textContent = notes.join(' ');
  byId('unweighted').hidden = !unweighted.length;
  byId('otherEffects').replaceChildren(...unweighted.map(label => {
    const effect = document.createElement('li');
    effect.textContent = label;
    return effect;
  }));
  showLinesToCheck(effectCount);
  byId('result').textContent = table.hidden ? '—' : format(score) + ' pts';
  const evaluation = byId('evaluation');
  evaluation.className = table.hidden ? '' : summary.className;
  evaluation.textContent = !table.hidden ? summary.message :
    unweighted.length ? 'Les effets reconnus sont hors barème pour les deux profils.' :
    input.value.trim() ? 'Aucun bonus du barème reconnu. Vérifie le texte et les valeurs.' :
    'Ajoute une capture ou saisis les bonus de ton objet.';
  byId('debugLog').textContent = [
    'Lecture originale', original || '—',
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
    const row = first.contributions.find(row => row.key === key) ||
      second.contributions.find(row => row.key === key);
    const values = a && b ? format(a) + ' ou ' + format(b) : 'une seule lecture';
    checks.push('« ' + (row?.label || labels[key]) + ' » (' + values + ')');
  }
  if (first.stats.res === second.stats.res &&
      JSON.stringify(first.resistances) !== JSON.stringify(second.resistances)) {
    checks.push('la répartition des résistances');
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
    first.contributions.every(({key}) => second.stats[key] > 0);
}

// Contrast changes on the pixel font can also change the shape of
// small digits. Only replace that first pass if every known value stays.
function preservesValues(first, second) {
  return first.contributions.every(({key,value}) => key === 'res' || second.stats[key] === value) &&
    first.resistances.every(({label,value}) =>
      second.resistances.some(other => other.label === label && other.value === value)) &&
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
  original = verification = tieBreak = input.value = '';
  detectedLines = 0;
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
    if (tooltip?.reverse && scoreItem(text).effectCount < 2) {
      const other = tooltip.reverse();
      if (other?.canvas) {
        const second = await worker.recognize(other.canvas).catch(() => null);
        if (signal.aborted) return;
        if (second?.data.text) {
          const alternative = cleanOcrText(readTooltip(second.data, other));
          if (scoreItem(alternative).effectCount > scoreItem(text).effectCount) {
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
        const first = scoreItem(text), second = scoreItem(alternate);
        warning = compareReadings(first, second, count);
        let useAlternate = preferAlternate(first, second, count) &&
          (tooltip.adaptive || preservesValues(first, second));
        // When the same bonuses disagree on digits, prefer the second
        // reading only if a third scale independently confirms its values.
        if (!useAlternate && tooltip.tieBreak && sameBonusesDisagree(first, second)) {
          const control = tooltip.tieBreak();
          const vote = await worker.recognize(control).catch(() => null);
          if (signal.aborted) return;
          if (vote?.data.text) {
            tieBreak = vote.data.text.trim();
            const controlText = cleanOcrText(readTooltip(vote.data, tooltip, control));
            const third = scoreItem(controlText);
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
      } else {
        warning = 'Seconde lecture indisponible. Vérifie les chiffres sur la capture.';
      }
      tooltip.canvas.setAttribute('aria-label', 'Zone agrandie avec contraste renforcé');
      byId('ocrView').replaceChildren(tooltip.canvas);
      byId('magnifier').hidden = false;
    }
    original = data.text.trim();
    detectedLines = tooltip?.lines.length || 0;
    const item = scoreItem(text);
    if (text && !item.contributions.length && !item.unweighted.length && !item.variable.length) {
      warning = 'Aucun bonus reconnu. Recadre l’infobulle ou saisis le texte.';
    } else if (item.stats.dmg && /\bAPPS +\d+-/i.test(original)) {
      warning = 'Vérifie la plage de dégâts sur la capture. ' + warning;
    }
    if (tooltip?.checkedZero) {
      warning = 'Un zéro a été lu deux fois au même endroit. ' +
        (warning || 'Vérifie les chiffres sur la capture.');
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
      if (item.extraRatings.length) overview += ', dont ' + item.scoredLines + ' dans le tableau';
      else if (item.unweighted.length) overview += ', dont ' + item.unweighted.length + ' hors barème';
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
byId('resetBtn').onclick = resetSelection;
byId('archetype').onchange = render;
input.oninput = () => {
  cancelJob();
  render();
};
byId('example').onclick = () => {
  resetSelection();
  input.value = ['Stone Buckle', '+15 to Attack Rating', '+24% Enhanced Defense',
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
