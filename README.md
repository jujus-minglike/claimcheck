# ClaimCheck

**Check the facts in your headline *before* you publish.**

ClaimCheck is a pre-publish checking assistant for creators who write headlines and
social posts with AI tools. It was born from a real mistake: an AI-generated news
poster that went out with two wrong factual details in it — a fine amount that was
never set, and an event date that had been rescheduled. ClaimCheck exists so the
next creator catches those errors *before* posting, not after.

**Topics:** Responsible AI · Education & media literacy · Creator tools

## What it does

Paste a headline or claim, and ClaimCheck:

1. **Extracts the checkable elements** — amounts (`$1.3 billion`), percentages
   (`25%`), quantities (`1,246 drones`), dates (`July 20, 1975`, `2026-11-28`,
   bare years), and named entities (`Eiffel Tower`, `Apollo 11`) — using
   transparent, rule-based JavaScript.
2. **Classifies the text** as *factual claim / opinion / prediction* with
   a small AI model (Transformers.js, `nli-deberta-v3-xsmall` zero-shot) that runs
   **entirely in the browser** — no server, no API key, nothing uploaded. If the
   model cannot be downloaded, the app degrades gracefully to a clearly labelled
   rule-based guess and everything else keeps working.
3. **Cross-checks each element against Wikipedia** (public API, CORS-enabled, no
   key): every entity is looked up and its summary shown; every number and date is
   checked for the same value appearing in a matched summary, with a clear
   *match / partial / not found* badge per element.
4. **Summarises** — “2 of 3 elements found a source match” — with an explicit
   disclaimer: a match is not proof of truth, and “not found” is not proof of
   error. ClaimCheck teaches verification habits; it does not replace them.

## Run it

It is a fully static site — no build step, no dependencies to install:

```bash
cd claimcheck
python3 -m http.server 8000
# open http://localhost:8000
```

(or just open `index.html` in a browser; an internet connection is needed for the
Wikipedia API and the one-time AI model download).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and copy |
| `style.css` | Styling (responsive, mobile-friendly) |
| `app.js` | Extraction rules, Wikipedia cross-check, Transformers.js classification, UI |
| `README.md` | This file |

## Testing

The extraction functions at the top of `app.js` are pure and environment-agnostic
(they are exported via `module.exports` when loaded under Node), so they can be
unit-tested headlessly:

```js
const { extractAmounts, extractDates, extractEntities } = require('./app.js');
extractAmounts('Officials claimed 1,246 drones were intercepted.');
// → [{ kind: 'quantity', raw: '1,246 drones', value: 1246, unit: 'drones' }]
```

Verified for v1: 20 Node checks covering the three built-in demo samples
(accurate / wrong number / wrong date), money & percentage parsing with scale
words, comma-grouped quantities, four date formats, and the date/number
cross-check helpers — all passing. The cross-check logic was additionally
exercised against the **live** Wikipedia summaries of the demo entities:
the accurate sample's years matched, the wrong number was correctly absent,
and the wrong year was correctly flagged as a partial (month/day) match.
Local HTTP serving of all four files was verified with
`python3 -m http.server` + `curl` (all 200).

**Model verification note:** the Transformers.js integration follows the standard
`@xenova/transformers` v2 browser pattern (dynamic CDN import, lazy pipeline
creation, progress callback, try/catch fallback). The full in-browser model
download and inference were **not** executed in the build environment for v1;
the code path and the graceful-degradation path (rule-based results with the AI
unavailable) are implemented and reviewed, and model inference is best verified
by opening the page in a browser and clicking “Analyze claim”.

**v2 label tuning (superseded by v3):** v1's bare category labels (“factual
claim / opinion / prediction / other”) misclassified the accurate Eiffel Tower
sample as *other* (49.9%) in a live browser test. v2 switched to
natural-language statement labels with the hypothesis template
“This text is {}.”, but a live re-test still landed on *Other* (51.1%).

**v3 label selection — measured with the real model （真实模型实测选型）:**
the label set was chosen by running the actual model locally under Node
(`@xenova/transformers` 2.17.2, `Xenova/nli-deberta-v3-xsmall` — the same
library version and model the page loads) over six probe sentences: the three
built-in samples plus an added clear opinion, a clear prediction and an extra
factual sentence. The local run first reproduced the live v2 failure
(Eiffel Tower sample: *other* 50.9% vs *factual* 30.4%, matching the 51.1%
seen online), which validates the local setup as a proxy for the browser.
Four label schemes were compared (top-1 scores):

| Scheme | S1 Eiffel (fact) | S2 Great Wall (fact) | S3 Titanic (fact) | Opinion probe | Prediction probe | Extra fact probe | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A — v2, 4 labels incl. “something else” | ✗ other 50.9% | ✓ 59.3% | ✓ 64.3% | ✓ 73.1% | ✓ 76.5% | ✓ 34.4% | 5/6 |
| B — v2 minus the catch-all (3 labels) | ✓ 61.9% | ✓ 76.7% | ✓ 78.4% | ✓ 74.1% | ✓ 90.7% | ✓ 50.6% | **6/6** |
| C — topic labels (“facts and information”, …) | ✓ 47.3% | ✓ 59.9% | ✓ 68.0% | ✓ 90.9% | ✓ 71.3% | ✓ 47.8% | 6/6 |
| D — “verifiable factual claim” wording (3 labels) | ✓ 53.1% | ✓ 49.5% | ✓ 61.8% | ✗ fact 77.2% | ✓ 98.0% | ✗ prediction 42.5% | 4/6 |

Scheme B was selected: it ties C at 6/6 with all three built-in samples
correct, but wins the tie-break on confidence margins — its weakest winning
margin is 10.7 points (extra fact probe) vs C's 6.7 points (on Sample 1
itself), and its mean top-1 confidence is 72.1% vs C's 64.2%. The root cause
of the v1/v2 failures was the vague catch-all label: “This text is something
else.” is nearly unfalsifiable, so the small NLI model parked factual
statements there. v3 therefore ships exactly three labels (factual / opinion /
prediction) in `CLASSIFIER_CONFIG`, and the rule-based fallback returns the
same three display names (its previous “Other” default now resolves to
Factual claim). Verified locally for v3: `node --check` passes, and 27 Node
regression checks (extraction, date/number cross-check helpers, and the
label-config / display-mapping consistency) all pass. Still outstanding: a
final in-browser confirmation after deployment — the Node measurement used
the identical model and library, but browser inference itself has not been
re-run since the v3 change.

## Limitations & roadmap

- Cross-checks compare against Wikipedia *summaries* only — a value can be true
  yet absent from a summary, and present yet coincidental. Primary-source
  checking is the planned next step.
- Entity extraction is heuristic (capitalisation-based) and English-first.
- v2 ideas: more sources (Wikidata structured values for exact dates/amounts),
  per-element source links, a “second source” requirement for high-risk claims,
  and shareable check reports for classrooms.

## Privacy

Text you paste is processed locally in your browser. The only network calls are
the Wikipedia lookups for extracted entities and the one-time model download
from the jsDelivr CDN.

## License

MIT
