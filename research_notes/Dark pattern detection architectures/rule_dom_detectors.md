# Rule-based, DOM/heuristic and crawler-based dark pattern detectors (2019 baseline, 2021 to Nov 2026)

Scope: detectors that do not use LLMs. They inspect page structure, text, CSS and behaviour over time. These notes add to `detection_tools_models.md` and `multipage_flows_agents.md`, which already cover Mathur 2019 (1907.07032), Nouwens 2020 (2001.02479), 2406.01608, 2411.18084, 2309.17145 and a few LLM papers. Items marked (unverified link) were not confirmed by search in this session. Check them before citing.

## Q1. Mathur et al. 2019 and work that reuses its pipeline

### Takeaway
Mathur's OpenWPM crawl, segmentation, text clustering and manual labelling pipeline is still the reference for web e-commerce. It only finds text-based patterns on product and cart pages. Later work reuses its taxonomy and dataset (about 1.8K instances) much more often than its crawler.

### Cited Findings
- The crawler was built on OpenWPM and simulated browsing on 11K shopping sites, segmenting pages into UI elements. Text clustering then surfaced recurring designs, which were inspected by hand. — [Mathur et al., arXiv:1907.07032](https://arxiv.org/abs/1907.07032)
- Results: about 53K product pages, 1,818 dark pattern instances, 15 types in 7 categories, and 183 sites with outright deceptive practices. Press coverage gives 1,841 instead, so the figures disagree slightly. — [arXiv:1907.07032](https://arxiv.org/abs/1907.07032); [HotHardware](https://hothardware.com/news/princeton-study-deceptive-practices-in-web-listings)
- Limits: text-only patterns, product and checkout pages only, and the crawler could not complete the purchase flow on some sites. Crawler and data are on GitHub. — [deceptive.design summary](https://www.deceptive.design/articles/dark-patterns-at-scale-findings-from-a-crawl-of-11k-shopping-websites)
- Countdown timers were called deceptive when they reset with the same offer or the offer outlived the timer. The paper found 393 timer instances. It also recorded "Hard to Cancel" on 31 sites. — [arXiv:1907.07032](https://arxiv.org/pdf/1907.07032)
- Yada et al. (2406.01608) use Mathur's data as a text-classification benchmark (see earlier notes). It also lists the UIGuard and AidUI metrics as baselines. — [arXiv:2406.01608](https://arxiv.org/abs/2406.01608)

### Inferences
- For DPH, Mathur's timer rule (reload the page and check whether the timer resets or the offer persists) is a cheap deterministic check you can run inside a Chrome extension. Revisit with a second tab or after a delay.

### Gaps
- I found no published re-crawl of Mathur's pipeline on South Asian or Pakistani shops, such as Daraz.

## Q2. Named tools: AidUI, UIGuard, Dapde, cookie-banner crawlers, cancellation crawlers, browser extensions

### Takeaway
Mobile/UI detectors (AidUI, UIGuard) combine CV object detection, OCR text rules and spatial/colour heuristics, and reach roughly 0.65 to 0.8 F1. Cookie-banner crawlers are the most mature deterministic category, with reported accuracy up to 99%. Web browser extensions such as Dapde Pattern Highlighter, Patrones Oscuros and assorted store extensions are mostly unevaluated proofs of concept.

### Cited Findings
**UI / mobile**
- AidUI (ICSE 2023) covers 10 patterns. It combines visual cues (icons, colour, size) and text cues with spatial analysis. On ContextDP (301 instances) it reports P 0.66 / R 0.67 / F1 0.65. — [arXiv:2303.06782](https://arxiv.org/abs/2303.06782); [ICSE page](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces)
- UIGuard (Chen et al.; the search result says UIST 2023, not FSE) covers 17 types. It uses a knowledge-driven pipeline: CV element detection and property extraction, then rules. Micro-averaged P 0.82 / R 0.77 / F1 0.79 on 4,999 benign plus 1,353 malicious UIs. — [arXiv:2308.05898](https://arxiv.org/abs/2308.05898)
- AppRay (2411.18084) builds on UIGuard with app exploration plus detection, which suits multi-screen flows. The earlier notes cover it. — [arXiv:2411.18084](https://arxiv.org/abs/2411.18084)

**Web extensions**
- Dapde Pattern Highlighter (FÖV Speyer + Heidelberg, 2020 to 2024) works like an ad blocker. Per-pattern detection functions live in a `patternConfig` object. It renders a **second copy of the page after a delay** to catch countdowns. — [GitHub Dapde/Pattern-Highlighter](https://github.com/Dapde/Pattern-Highlighter); [FÖV news](https://www.foev-speyer.de/en/news-details/dark-pattern-detection-project-dapde/)
- Patrones Oscuros (2026) is a hybrid NLP + DOM extension for 6 patterns on Spanish sites. It notes that most tools target English mobile apps. — [deceptive.design](https://deceptive.design/articles/patrones-oscuros-a-browser-extension-for-detecting-dark-patterns-in-spanish)
- Berkeley MIDS capstone (2026): extracts choice sets from the DOM and accessibility tree, uses a MiniLM embedding gatekeeper and per-pattern XGBoost, and claims robustness to paraphrase attacks that beat keyword rules. Not peer reviewed. — [Berkeley](https://www.ischool.berkeley.edu/projects/2026/deceptive-pattern-detector)
- RWTH theses: Deceptive Defender (modular visual countermeasures, proof of concept on 3 instances) and DPGuard (LLM, in situ). Both say existing extensions use simple algorithms. — [graf2024a](https://hci.rwth-aachen.de/publications/graf2024a.pdf); [vombruch2025a](https://hci.rwth-aachen.de/publications/vombruch2025a.pdf)
- Virginia Tech thesis (Wood): Chrome extension for hidden costs, disguised ads and one other pattern, studied with tasks on live sites. — [VTechWorks](https://vtechworks.lib.vt.edu/bitstreams/701e8eff-be96-4936-8208-28ee15de5fe7/download)
- I found no paper for "DarkSurfer", and no standalone "Insite" paper. Insite appears only as a figure example in the DPGuard thesis. — [vombruch2025a](https://hci.rwth-aachen.de/publications/vombruch2025a.pdf)

**Cookie banners / consent**
- Bouhoula et al., USENIX Security 2024: a DFS crawler explores the notice and extracts declared behaviour, then compares it with observed cookies. It detects 6 violation types plus 2 dark patterns and found that 72.2% of sites violate requirements. Code: bouhoula/alsacnc. — [slides](https://usenix.org/system/files/usenixsecurity24_slides-bouhoula.pdf); [project](https://ahmedbouhoula.github.io/post/automated)
- Soe, Santos, Slavkovik (2022): supervised ML on cookie banners is a **negative result**, titled "how to do it poorly and why it is hard to do it any other way". — [arXiv:2204.11836](https://arxiv.org/abs/2204.11836)
- Cookiescanner (2023): an automated tool for detecting and evaluating GDPR consent notices. — [arXiv:2309.06196](https://arxiv.org/abs/2309.06196)
- UMBRA, "When the Abyss Looks Back" (Mar 2026): CMP-agnostic, 99% accuracy on a hand-annotated set, 14K sites (EU/US/top), 9 new categories DP11 to DP19 such as withdrawal barriers and inadequate disclosure. v1 preprint only. — [arXiv:2603.21515](https://arxiv.org/abs/2603.21515)
- ConsentDiff at Scale (CHI EA '26): longitudinal policy-text vs banner-UI audits. It finds more alignment where reject is visible. — [arXiv:2512.04316](https://arxiv.org/abs/2512.04316)
- Nouwens et al. (CHI 2020) scraped the top 5 CMPs in the UK. See the earlier notes. — [arXiv:2001.02479](https://arxiv.org/abs/2001.02479)
- Cookie Compliance Score, cross-country VPN measurement (IJSSE, Apr 2026). — [IIETA](https://iieta.org/download/file/fid/194149)
- From prior knowledge, links not verified this session: Consent-O-Matic (Aarhus; rule-based CMP auto-responder, [GitHub cavi-au/Consent-O-Matic](https://github.com/cavi-au/Consent-O-Matic)); Kirkman, Vaniea and Woods, "DarkDialogs", EuroS&P 2023 (rule-based detection of 10 dark patterns on cookie dialogs); Bollinger et al., CookieBlock, USENIX Security 2022. (unverified links)

**Subscriptions / pricing**
- Sheil et al., "Staying at the Roach Motel" (CHI '24): news-site subscribe/cancel flows from 5 locations, including follow-up emails. — [arXiv:2309.17145](https://arxiv.org/abs/2309.17145)
- UK CMA/DBT drip pricing study (2023): 525 providers, manual purchase of one item each, 46% with at least one dripped fee (excluding delivery). The process was manual, not crawled. — [gov.uk](https://www.gov.uk/government/publications/estimating-the-prevalence-and-impact-of-drip-pricing)
- Lu, Markovits, Miller, Van Loo: in a marketplace experiment, drip pricing raised prices by about 10% (max 13%), and a shopping assistant cut overpayment incidence by 63%. — [Yale CCL](https://www.ccl.yale.edu/working-papers-archives/measuring-and-mitigating-drip-pricing-overcharge)
- Enforcement precedent: Italy's AGCM fined a retailer about €2M (2026) for a countdown that renewed the same discount. — [Baker McKenzie](https://www.bakermckenzie.com/en/insight/publications/2026/06/italy-agcm-eur-2m-fine-for-e-commerce-dark-patterns)
- Survey context: "A Comprehensive Study on Dark Patterns" (2024). — [arXiv:2412.09147](https://arxiv.org/abs/2412.09147)

### Inferences
- The cookie-banner literature shows that structure-plus-behaviour checks (click reject, observe cookies) beat pure classifiers. Soe et al. failed with ML alone, while Bouhoula and UMBRA succeed with crawling plus rules. The same lesson should carry over to checkout: compare the declared price with the observed final price.

### Gaps
- No peer-reviewed crawler for drip pricing or sneak-into-basket on the web after 2021 was found in this session. The UK study was manual.
- No source covered the precision of DarkSurfer, Insite or Chrome Web Store detectors.

## Q3. What is deterministically detectable and what needs semantics

### Takeaway
Behavioural and state checks are reliable without models: timer reset on reload, pre-checked boxes, items added to the cart without a click, and the total rising between steps. Confirmshaming, misdirection, fake social proof and false scarcity need semantics or external ground truth.

### Cited Findings
- Timer validity can be tested by reloading or revisiting (Mathur's definition; Dapde's delayed second render). — [arXiv:1907.07032](https://arxiv.org/abs/1907.07032); [Dapde GitHub](https://github.com/Dapde/Pattern-Highlighter)
- Declared vs observed comparison works for consent (Bouhoula) and is the template for drip pricing. — [Bouhoula slides](https://usenix.org/system/files/usenixsecurity24_slides-bouhoula.pdf)
- Keyword rules are evaded by paraphrase, which motivates embedding classifiers. — [Berkeley](https://www.ischool.berkeley.edu/projects/2026/deceptive-pattern-detector)
- Cookie-banner ML without behaviour is "hard to do". — [arXiv:2204.11836](https://arxiv.org/abs/2204.11836)

### Inferences (proposed DPH tiers)
- **Deterministic (DOM / state):** `input[type=checkbox]:checked` at load next to add-on or insurance text; a cart item count diff without a user add action; a total that increases between cart, shipping and payment (already partially in DPH payment-method fees); timer value after reload or in a second hidden tab; a reject button absent or unequal in size/contrast (CSS compute); a forced account wall before checkout. These are high precision but need flow state.
- **Heuristic + lexicon:** Urdu/Roman-Urdu/English urgency and scarcity phrases ("sirf aaj", "limited stock") are a cheap prefilter. Low recall under paraphrase.
- **Semantic (VLM/LLM):** confirmshaming tone, misdirection through visual hierarchy, and whether "X people bought" is fake. Scarcity truth needs a longitudinal re-check, for example stock counts that never fall across days via Price Watch.
- Hybrid pattern: rules gate and ground the VLM. Pass rule hits as evidence in the prompt, and let the VLM handle the rest. That cuts cost and hallucination.

### Gaps
- No paper reported per-pattern P/R for fake-scarcity validation through longitudinal stock tracking.

## Q4. Reported per-pattern metrics and failure modes

### Takeaway
Published numbers are mostly aggregate: AidUI F1 0.65, UIGuard micro F1 0.79, UMBRA accuracy 99% (consent only). Per-pattern web e-commerce metrics for non-LLM detectors are scarce. The failure modes are DOM diversity, flows the crawler cannot complete, text-only scope and paraphrase.

### Cited Findings
- AidUI and UIGuard aggregates, on different, non-comparable datasets. — [2303.06782](https://arxiv.org/abs/2303.06782); [2308.05898](https://arxiv.org/abs/2308.05898)
- The Mathur crawler failed to complete purchase flows on some sites and was text-only. — [deceptive.design](https://www.deceptive.design/articles/dark-patterns-at-scale-findings-from-a-crawl-of-11k-shopping-websites)
- Existing extensions rely on simple algorithms, and their evaluations are proofs of concept on 3 instances. — [graf2024a](https://hci.rwth-aachen.de/publications/graf2024a.pdf)
- UMBRA had to be CMP-agnostic because banner DOMs differ by CMP. — [arXiv:2603.21515](https://arxiv.org/abs/2603.21515)

### Inferences
- Shadow DOM, canvas or image-rendered prices, iframes for payment and obfuscated class names (Daraz-style React/Tailwind builds) will break selector rules. Use the accessibility tree and `innerText` plus computed styles, pierce open shadow roots, and fall back to VLM screenshots for canvas or image text.

### Gaps
- No source here quantified shadow DOM or canvas failure rates. AidUI/UIGuard per-pattern tables exist in the PDFs but were not extracted this session.
