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
2. **Classifies the text** as *factual claim / opinion / prediction / other* with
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

**v2 label tuning — pending online re-test （标签调优待线上复测）:** in a live
browser test, v1's bare category labels (“factual claim / opinion / prediction /
other”) misclassified the accurate Eiffel Tower sample as *other* (49.9%). The
candidate labels are now natural-language statements (“a factual statement
about the real world”, “a personal opinion”, “a prediction about the future”,
“something else”) passed with the hypothesis template “This text is {}.”, and
the winning statement is mapped back to the short display names (Factual claim /
Opinion / Prediction / Other). The labels, template and model name live in a
single `CLASSIFIER_CONFIG` constant in `app.js`, and the rule-based fallback
returns the same display names. This tuning was **not** re-verified with the
in-browser model in the build environment — it must be re-tested online after
deployment (open the page, run Sample 1, confirm it no longer lands on Other).
What was verified locally for v2: `node --check` passes, and 22 Node checks
(the v1 extraction cases plus the new label-config and display-mapping cases)
all pass.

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
