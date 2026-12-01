'use strict';

/* ============================================================================
   ClaimCheck — pre-publish fact-element checker for creators.
   The extraction functions in the first half of this file are pure and
   environment-agnostic: they are unit-tested with Node (see README) and are
   also used by the browser UI in the second half of this file.
   ========================================================================== */

/* ----------------------------- Amounts ---------------------------------- */

const SCALE_WORDS = {
  trillion: 1e12, billion: 1e9, million: 1e6, thousand: 1e3,
  bn: 1e9, mn: 1e6, k: 1e3,
};

function parseNumberToken(tok) {
  return parseFloat(String(tok).replace(/,/g, ''));
}

function scaledValue(numTok, scaleTok) {
  let v = parseNumberToken(numTok);
  if (scaleTok) {
    const s = SCALE_WORDS[String(scaleTok).toLowerCase()];
    if (s) v *= s;
  }
  return v;
}

/**
 * Extract checkable amounts from text:
 *  - money:    "$1.3 billion", "€500 million", "USD 2,000"
 *  - percent:  "25%", "25 percent"
 *  - quantity: a number followed by a unit word, "1,246 drones", "330 metres"
 * Returns [{ kind: 'money'|'percent'|'quantity', raw, value, unit }]
 * `value` is the numeric value with scale words applied (1.3 billion -> 1.3e9).
 */
function extractAmounts(text) {
  const found = [];
  const masked = String(text).split('');

  function maskRange(start, len) {
    for (let i = start; i < start + len && i < masked.length; i++) masked[i] = ' ';
  }

  // Money: symbol or code, number, optional scale word.
  const moneyRe = /(?:[$€£¥]|USD|EUR|GBP|CNY|JPY)\s?(\d[\d,]*(?:\.\d+)?)\s?(trillion|billion|million|thousand|bn|mn|k)?\b/gi;
  let m;
  while ((m = moneyRe.exec(text)) !== null) {
    found.push({ kind: 'money', raw: m[0].trim(), value: scaledValue(m[1], m[2]), unit: 'currency' });
    maskRange(m.index, m[0].length);
  }

  // Percent.
  const pctRe = /(\d[\d,]*(?:\.\d+)?)\s?(?:%|percent\b)/gi;
  while ((m = pctRe.exec(text)) !== null) {
    found.push({ kind: 'percent', raw: m[0].trim(), value: parseNumberToken(m[1]), unit: '%' });
    maskRange(m.index, m[0].length);
  }

  // Quantities: number + unit word (on the masked text so money/percent
  // matches are not double-counted).
  const rest = masked.join('');
  const qtyRe = /(\d[\d,]*(?:\.\d+)?)\s?([a-zA-Z][a-zA-Z-]{1,})\b/g;
  const skipUnits = new Set(['the', 'and', 'was', 'were', 'are', 'has', 'had', 'that', 'than', 'from', 'with', 'into', 'when', 'while', 'after', 'before', 'to', 'of', 'in', 'on', 'at', 'by', 'an', 'as', 'it', 'is', 'its', 'for', 'per']);
  while ((m = qtyRe.exec(rest)) !== null) {
    const unit = m[2].toLowerCase();
    if (skipUnits.has(unit)) continue;
    found.push({ kind: 'quantity', raw: m[0].trim(), value: parseNumberToken(m[1]), unit: m[2] });
  }

  // De-duplicate by raw text, keep first-seen order.
  const seen = new Set();
  return found.filter((a) => {
    const key = a.raw.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/* ------------------------------ Dates ----------------------------------- */

const MONTH_NAMES = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
};
const MONTH_RE = '(January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.?|Feb\\.?|Mar\\.?|Apr\\.?|Jun\\.?|Jul\\.?|Aug\\.?|Sep\\.?|Sept\\.?|Oct\\.?|Nov\\.?|Dec\\.?)';

function monthNumber(name) {
  return MONTH_NAMES[String(name).toLowerCase().replace(/\./g, '')] || null;
}

function dateLabel(d) {
  const names = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  if (d.month && d.day && d.year) return `${names[d.month]} ${d.day}, ${d.year}`;
  if (d.month && d.day) return `${names[d.month]} ${d.day}`;
  if (d.year) return String(d.year);
  return d.raw;
}

/**
 * Extract dates in common formats:
 *  "July 20, 1975", "20 July 1975", "1975-07-20", "07/20/1975" (MM/DD/YYYY),
 *  and bare years ("1889") as year-only dates.
 * Returns [{ raw, year, month, day, label }] with missing parts = null.
 */
function extractDates(text) {
  const found = [];
  const masked = String(text).split('');
  function maskRange(start, len) {
    for (let i = start; i < start + len && i < masked.length; i++) masked[i] = ' ';
  }
  let m;

  const monthFirst = new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
  while ((m = monthFirst.exec(text)) !== null) {
    found.push({ raw: m[0].trim(), month: monthNumber(m[1]), day: parseInt(m[2], 10), year: m[3] ? parseInt(m[3], 10) : null });
    maskRange(m.index, m[0].length);
  }

  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}(?:,?\\s+(\\d{4}))?\\b`, 'gi');
  while ((m = dayFirst.exec(text)) !== null) {
    found.push({ raw: m[0].trim(), month: monthNumber(m[2]), day: parseInt(m[1], 10), year: m[3] ? parseInt(m[3], 10) : null });
    maskRange(m.index, m[0].length);
  }

  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  while ((m = iso.exec(text)) !== null) {
    found.push({ raw: m[0], year: parseInt(m[1], 10), month: parseInt(m[2], 10), day: parseInt(m[3], 10) });
    maskRange(m.index, m[0].length);
  }

  const slash = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
  while ((m = slash.exec(text)) !== null) {
    found.push({ raw: m[0], month: parseInt(m[1], 10), day: parseInt(m[2], 10), year: parseInt(m[3], 10) });
    maskRange(m.index, m[0].length);
  }

  // Bare years left over after full dates are masked out.
  const rest = masked.join('');
  const yearRe = /\b(1[0-9]{3}|20[0-9]{2})\b/g;
  while ((m = yearRe.exec(rest)) !== null) {
    found.push({ raw: m[0], year: parseInt(m[1], 10), month: null, day: null });
  }

  const seen = new Set();
  return found
    .filter((d) => {
      const key = `${d.year}|${d.month}|${d.day}|${d.raw.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((d) => ({ ...d, label: dateLabel(d) }));
}

/* ----------------------------- Entities --------------------------------- */

const ENTITY_STOP_START = new Set([
  'the', 'a', 'an', 'in', 'on', 'at', 'it', 'this', 'that', 'when', 'after',
  'before', 'but', 'and', 'however', 'meanwhile', 'today', 'yesterday',
]);

/**
 * Extract likely named entities: capitalised word sequences
 * ("Eiffel Tower", "Great Wall of China", "Apollo 11") and single
 * capitalised words that do not start a sentence ("Paris").
 * Dates and amounts are masked first so "July" or "USD" are not picked up.
 */
function extractEntities(text) {
  let work = String(text);
  // Mask dates and money/percent amounts.
  for (const d of extractDates(work)) work = work.split(d.raw).join(' '.repeat(d.raw.length));
  for (const a of extractAmounts(work)) {
    if (a.kind !== 'quantity') work = work.split(a.raw).join(' '.repeat(a.raw.length));
  }

  const entities = [];
  const push = (raw) => {
    let e = raw.trim().replace(/\s+/g, ' ');
    e = e.replace(/^(The|A|An)\s+/, '');
    e = e.replace(/[.,;:!?]+$/, '');
    if (e.length < 2) return;
    if (ENTITY_STOP_START.has(e.toLowerCase())) return;
    if (!entities.includes(e)) entities.push(e);
  };

  // Multi-word capitalised sequences, allowing small connectors inside.
  const multi = /\b[A-Z][\w'’.-]*(?:\s+(?:of|the|de|and|for)\s+[A-Z][\w'’.-]*|\s+[A-Z][\w'’.-]*)+(?:\s+\d+)?/g;
  let m;
  const multiSpans = [];
  while ((m = multi.exec(work)) !== null) {
    push(m[0]);
    multiSpans.push([m.index, m.index + m[0].length]);
  }

  // Capitalised word + trailing number ("Apollo 11").
  const withNum = /\b[A-Z][\w'’.-]*\s+\d+\b/g;
  while ((m = withNum.exec(work)) !== null) push(m[0]);

  // Single capitalised words not at a sentence start and not already covered.
  const single = /\b[A-Z][a-z][\w'’.-]*\b/g;
  while ((m = single.exec(work)) !== null) {
    const idx = m.index;
    if (multiSpans.some(([s, e]) => idx >= s && idx < e)) continue;
    const before = work.slice(0, idx).replace(/\s+$/, '');
    const atSentenceStart = before === '' || /[.!?]["'”’)]?$/.test(before);
    if (atSentenceStart) continue;
    if (Object.prototype.hasOwnProperty.call(MONTH_NAMES, m[0].toLowerCase())) continue;
    push(m[0]);
  }

  return entities;
}

/* --------------------- Cross-check helpers (pure) ------------------------ */

/** All numeric values mentioned in a text (amounts + plain numbers). */
function numbersMentioned(text) {
  const values = new Set();
  for (const a of extractAmounts(text)) values.add(a.value);
  const plain = String(text).match(/\d[\d,]*(?:\.\d+)?/g) || [];
  for (const p of plain) values.add(parseNumberToken(p));
  return values;
}

/**
 * Compare a claimed date against dates found in a source text.
 * Returns 'match' | 'partial' | 'none'.
 * 'partial' = same month/day but a different (or missing) year.
 */
function dateMatchInText(claim, sourceText) {
  const sourceDates = extractDates(sourceText);
  let partial = false;
  for (const d of sourceDates) {
    if (claim.year && !claim.month) {
      if (d.year === claim.year) return 'match';
      continue;
    }
    if (d.month === claim.month && d.day === claim.day) {
      if (!claim.year || d.year === claim.year) return 'match';
      partial = true;
    }
  }
  if (claim.year && !claim.month) {
    // Year-only claim: also accept the year appearing as a plain number.
    if (numbersMentioned(sourceText).has(claim.year)) return 'match';
  }
  return partial ? 'partial' : 'none';
}

/* --------------------- AI classification config -------------------------- */

/**
 * Zero-shot classification tuning (v3, chosen by measurement — see README).
 * The NLI model scores natural-language hypotheses better than bare category
 * words, so the candidate labels are full statements, the pipeline is called
 * with a hypothesis template, and the winning statement is mapped back to a
 * short display name for the UI. To re-tune the classifier, edit this
 * constant only — the call site and the rule-based fallback both read it.
 *
 * There is deliberately NO catch-all "something else" label: measured with
 * the real model (Node, @xenova/transformers 2.17.2), the v2 four-label set
 * let the vague catch-all absorb factual statements — the Eiffel Tower
 * sample scored other=50.9% vs factual=30.4%. With the three labels below,
 * all six probe sentences (the three built-in samples plus an opinion, a
 * prediction and an extra factual sentence) classify correctly, and the
 * built-in samples score factual at 61.9% / 76.7% / 78.4%.
 */
const CLASSIFIER_CONFIG = {
  model: 'Xenova/nli-deberta-v3-xsmall',
  hypothesisTemplate: 'This text is {}.',
  labels: [
    { id: 'factual', text: 'a factual statement about the real world', display: 'Factual claim' },
    { id: 'opinion', text: 'a personal opinion', display: 'Opinion' },
    { id: 'prediction', text: 'a prediction about the future', display: 'Prediction' },
  ],
};

/** Map a classifier label (config id or full statement) to its display name. */
function classifierDisplayLabel(label) {
  const hit = CLASSIFIER_CONFIG.labels.find((l) => l.id === label || l.text === label);
  return hit ? hit.display : label;
}

/* --------------------------- Node export -------------------------------- */

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extractAmounts, extractDates, extractEntities,
    numbersMentioned, dateMatchInText, dateLabel,
    CLASSIFIER_CONFIG, classifierDisplayLabel,
  };
}

/* ============================================================================
   Browser UI (skipped under Node)
   ========================================================================== */

if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);

  const SAMPLES = [
    {
      tag: 'Sample 1 · accurate',
      text: 'The Eiffel Tower in Paris, built from 1887 to 1889, is named after engineer Gustave Eiffel.',
    },
    {
      tag: 'Sample 2 · wrong number',
      text: 'The Great Wall of China stretches 500 kilometres across northern China, officials said.',
    },
    {
      tag: 'Sample 3 · wrong date',
      text: 'The Titanic sank on April 15, 1913, carrying 2,208 passengers and crew on its maiden voyage.',
    },
  ];

  let classifierPromise = null;

  function setProgress(show, text, pct) {
    const box = $('model-progress');
    box.hidden = !show;
    if (text) $('model-progress-text').textContent = text;
    if (typeof pct === 'number') $('model-progress-bar').style.width = `${Math.round(pct)}%`;
  }

  /** Rule-based fallback used when the AI model cannot be loaded. */
  function heuristicType(text) {
    const t = text.toLowerCase();
    if (/\b(i think|i believe|in my opinion|should|must|best|worst|greatest)\b/.test(t)) {
      return { label: classifierDisplayLabel('opinion'), score: null, ai: false };
    }
    if (/\bwill\b|\bby 20\d\d\b|\bnext year\b|\bplans? to\b|\bexpected to\b/.test(t)) {
      return { label: classifierDisplayLabel('prediction'), score: null, ai: false };
    }
    if (/\d/.test(t) || /\b(said|announced|reported|according to)\b/.test(t)) {
      return { label: classifierDisplayLabel('factual'), score: null, ai: false };
    }
    // No catch-all class since v3 (see CLASSIFIER_CONFIG): unmarked text in
    // this app's domain is most likely a plain factual statement.
    return { label: classifierDisplayLabel('factual'), score: null, ai: false };
  }

  async function classifyWithAI(text) {
    if (!classifierPromise) {
      classifierPromise = (async () => {
        const mod = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/+esm');
        mod.env.allowLocalModels = false;
        setProgress(true, 'Loading in-browser AI model (one-time download)…', 0);
        const clf = await mod.pipeline('zero-shot-classification', CLASSIFIER_CONFIG.model, {
          progress_callback: (p) => {
            if (p && p.status === 'progress' && p.file) {
              setProgress(true, `Downloading model file ${p.file} — ${Math.round(p.progress || 0)}%`, p.progress);
            } else if (p && p.status === 'ready') {
              setProgress(true, 'Model ready.', 100);
            }
          },
        });
        return clf;
      })();
    }
    const clf = await classifierPromise;
    const candidateLabels = CLASSIFIER_CONFIG.labels.map((l) => l.text);
    const out = await clf(text, candidateLabels, {
      hypothesis_template: CLASSIFIER_CONFIG.hypothesisTemplate,
    });
    return { label: classifierDisplayLabel(out.labels[0]), score: out.scores[0], ai: true };
  }

  async function wikiSummary(entity) {
    const searchUrl = 'https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&origin=*&search='
      + encodeURIComponent(entity);
    const sRes = await fetch(searchUrl);
    const sData = await sRes.json();
    const title = sData && sData[1] && sData[1][0];
    if (!title) return null;
    const sumUrl = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_'));
    const rRes = await fetch(sumUrl);
    if (!rRes.ok) return null;
    const data = await rRes.json();
    return { title: data.title || title, extract: data.extract || '', url: (data.content_urls && data.content_urls.desktop && data.content_urls.desktop.page) || '' };
  }

  function badge(status) {
    const map = {
      match: ['✓ match found', 'ok'],
      found: ['✓ entry found', 'ok'],
      partial: ['~ partial match', 'warn'],
      none: ['✗ not found in source', 'bad'],
      unchecked: ['– no source to check', 'muted'],
      error: ['! lookup failed', 'warn'],
    };
    const [label, cls] = map[status] || map.unchecked;
    return `<span class="badge ${cls}">${label}</span>`;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function analyze() {
    const text = $('claim-input').value.trim();
    const results = $('results');
    if (!text) {
      results.innerHTML = '<p class="hint">Paste a headline or claim first.</p>';
      return;
    }
    $('analyze-btn').disabled = true;
    results.innerHTML = '<p class="hint">Working… extracting elements, loading the AI model, and checking Wikipedia.</p>';

    const amounts = extractAmounts(text);
    const dates = extractDates(text);
    const entities = extractEntities(text);

    // 1) AI classification (graceful fallback to rules).
    let typeInfo;
    try {
      typeInfo = await classifyWithAI(text);
    } catch (err) {
      classifierPromise = null;
      typeInfo = heuristicType(text);
      typeInfo.aiError = true;
    } finally {
      setProgress(false);
    }

    // 2) Wikipedia cross-checks per entity.
    const wiki = [];
    for (const e of entities) {
      try {
        const s = await wikiSummary(e);
        wiki.push({ entity: e, summary: s });
      } catch (err) {
        wiki.push({ entity: e, summary: null, error: true });
      }
    }
    const sourceText = wiki.filter((w) => w.summary).map((w) => w.summary.extract).join('\n');
    const sourceNumbers = sourceText ? numbersMentioned(sourceText) : new Set();

    // 3) Status per element.
    let matched = 0;
    let total = 0;
    const rows = [];

    for (const w of wiki) {
      total++;
      const status = w.error ? 'error' : (w.summary ? 'found' : 'none');
      if (status === 'found') matched++;
      rows.push({
        kind: 'Entity', raw: w.entity, status,
        note: w.summary
          ? `${w.summary.extract.slice(0, 200)}${w.summary.extract.length > 200 ? '…' : ''}`
          : (w.error ? 'Wikipedia lookup failed (network?).' : 'No Wikipedia entry found for this entity.'),
      });
    }
    for (const a of amounts) {
      total++;
      const status = !sourceText ? 'unchecked' : (sourceNumbers.has(a.value) ? 'match' : 'none');
      if (status === 'match') matched++;
      rows.push({
        kind: a.kind === 'money' ? 'Amount' : (a.kind === 'percent' ? 'Percentage' : 'Quantity'),
        raw: a.raw, status,
        note: status === 'match'
          ? 'The same value appears in a matched Wikipedia summary.'
          : (status === 'none' ? 'This value does not appear in the matched summaries — double-check it.' : 'No entity summary available to compare against.'),
      });
    }
    for (const d of dates) {
      total++;
      const status = !sourceText ? 'unchecked' : dateMatchInText(d, sourceText);
      if (status === 'match') matched++;
      rows.push({
        kind: 'Date', raw: d.label, status,
        note: status === 'match'
          ? 'The same date appears in a matched Wikipedia summary.'
          : (status === 'partial' ? 'Same month/day found, but the year differs or is unstated — check the year.' : (status === 'none' ? 'This date does not appear in the matched summaries — double-check it.' : 'No entity summary available to compare against.')),
      });
    }

    // 4) Render.
    const typeLine = typeInfo.ai
      ? `<strong>${esc(typeInfo.label)}</strong> — AI confidence ${(typeInfo.score * 100).toFixed(1)}% (in-browser model: nli-deberta-v3-xsmall)`
      : `<strong>${esc(typeInfo.label)}</strong> — rule-based guess${typeInfo.aiError ? ' (AI model could not be loaded; extraction & source checks are unaffected)' : ''}`;

    results.innerHTML = `
      <section class="card">
        <h2>Claim type</h2>
        <p>${typeLine}</p>
      </section>
      <section class="card">
        <h2>Elements & source cross-check</h2>
        ${rows.length === 0 ? '<p class="hint">No checkable numbers, dates or entities found in this text.</p>' : `
        <ul class="elements">
          ${rows.map((r) => `<li>
              <span class="kind">${esc(r.kind)}</span>
              <span class="raw">${esc(r.raw)}</span>
              ${badge(r.status)}
              <p class="note">${esc(r.note)}</p>
            </li>`).join('')}
        </ul>`}
      </section>
      <section class="card verdict">
        <h2>Overall</h2>
        <p>${total === 0 ? 'Nothing to cross-check.' : `${matched} of ${total} elements found a source match.`}</p>
        <p class="disclaimer">ClaimCheck is a pre-publish aid for creators. A “match” only means the same
        value appears in a Wikipedia summary — it is not proof of truth, and a “not found” is not proof of
        error. Always verify important claims against primary sources before publishing.</p>
      </section>`;
    $('analyze-btn').disabled = false;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const chips = $('samples');
    SAMPLES.forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = s.tag;
      b.title = s.text;
      b.addEventListener('click', () => { $('claim-input').value = s.text; });
      chips.appendChild(b);
    });
    $('analyze-btn').addEventListener('click', analyze);
  });
}
