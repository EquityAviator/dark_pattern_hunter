# Journeys, not screenshots, prove deceptive design

The literature points to one conclusion for Dark Pattern Hunter (DPH): **screenshot VLMs can find many dark-pattern candidates, but most of the high-harm, most-enforced patterns can only be proven with DOM measurement, repeated observation, or a multi-page journey.** The strongest peer-reviewed multimodal detector, DPGuard (WWW 2025), reaches only **0.50 micro-F1 and 0.35 macro-F1 on web screenshots**. It scores **0.25 on Hidden Costs**, and rule-based geometry beats it on small close buttons by **0.94 to 0.49** ([arXiv 2501.13351](https://arxiv.org/html/2501.13351v3)). AppRay, which explores apps with an LLM and links screens together, reaches **0.85–0.89 F1** on intra- and inter-page patterns ([arXiv 2411.18084](https://arxiv.org/abs/2411.18084)). That gap is what a Journey mode can close. In South Asia, enforcement has centred on checkout-stage patterns. India's regulator fined Zepto for a handling fee that only appeared at final checkout (about Rs 170 rising to about Rs 177.4) and for a pre-selected membership ([MediaNama](https://www.medianama.com/2025/12/223-zepto-fined-7-lakh-dark-patterns-ahead-ipo/)). Pakistan has **no published dark-pattern study, dataset or Urdu/Roman-Urdu lexicon at all**, so DPH can be first in that space. The main risk is the navigator itself: LLM web agents fall for dark patterns **41% to over 70% of the time**, and larger, reasoning-heavy models are *more* susceptible ([arXiv 2510.18113](https://arxiv.org/abs/2510.18113); [arXiv 2512.22894](https://arxiv.org/abs/2512.22894)). Page Agent should therefore act as a constrained auditor, guarded by deterministic instruments, and its own judgement should never count as a detection. The recommended path has five parts: add Preselection to the taxonomy; localise through DOM elements rather than VLM pixels; split every verdict into "pressure" and "proven deceptive"; build seven journey scripts around a price ledger, cart diff and timer probe; and release the first Pakistani multilingual journey dataset.

## Three taxonomy lineages explain the 18 categories, and Preselection is the clearest gap

Almost every dark-pattern taxonomy descends from one of three lineages.

**UI-form lineage.** Brignull's catalogue and Gray et al.'s CHI 2018 five strategies: Nagging, Obstruction, Sneaking, Interface Interference and Forced Action ([ACM DL](https://dl.acm.org/doi/10.1145/3173574.3174108)).

**E-commerce observation lineage.** Mathur et al.'s 2019 crawl of **~53K product pages on ~11K shopping sites**, which found **1,818 instances on 1,254 sites (≈11.1%)** in 15 types under 7 categories. Of these, **234 instances on 183 sites were outright deceptive** ([WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/); [arXiv 1907.07032](https://arxiv.org/abs/1907.07032)).

**Regulatory harm lineage.** The FTC's four buckets: induce false beliefs, hide or delay material information, lead to unauthorised charges, subvert privacy choices ([ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/)). The UK CMA's 21 practices under choice structure, information and pressure ([CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf)). The EDPB's six effect categories ([activemind.legal](https://activemind.legal/guides/dark-patterns)). The EU's UCPD blacklist and DSA Art. 25 ([EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)).

Gray et al.'s CHI 2024 ontology merges ten of these sources into **64 types at three levels** and is the best current reference ([arXiv 2309.09640](https://arxiv.org/html/2309.09640)). Its fetched text is inconsistent on one point. The abstract says five high-level patterns, but the appendix also groups patterns under "Social Engineering" and places Nagging as a meso-level child of Forced Action. Check the final CHI PDF before citing the hierarchy.

DPH's 18 labels are a hybrid of these lineages:
- From Gray 2018: False Hierarchy, Interface Interference, Gamification.
- From Mathur: Misdirection, Scarcity, Urgency.
- From the CMA: Reference Pricing, Bundling, "Scarcity & Popularity".
- From Brignull: Roach Motel, Disguised Ads, Confirmshaming.

That mix is defensible, but it creates overlaps. The most important legal anchor for South Asia is India's CCPA *Guidelines for Prevention and Regulation of Dark Patterns, 2023*, notified on **30 November 2023** with **13 specified patterns** ([Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)). The definitions available in these notes are practitioner paraphrases, not the verbatim Gazette text.

The regulatory backdrop has moved in ways the thesis should reflect.

**United States.** The FTC's "Click-to-Cancel" rule was **vacated by the Eighth Circuit on 8 July 2025** on procedural grounds ([Orrick](https://infobytes.orrick.com/2025-07-11/eighth-circuit-vacates-ftcs-click-to-cancel-rule-ahead-of-compliance/)). An ANPRM followed in March 2026, and ROSCA enforcement continues ([Gibson Dunn](https://www.gibsondunn.com/ftc-restarts-negative-option-rulemaking-after-eighth-circuit-vacatur-enforcement-under-rosca-continues/)). The FTC–Amazon settlement of September 2025 (**$2.5B**) requires a clear decline button. It explicitly bans "No, I don't want Free Shipping" style wording and requires cancellation by the same method used to enrol ([FTC](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-secures-historic-25-billion-settlement-against-amazon)).

**United Kingdom.** The DMCC Act has banned drip pricing across all sectors since **6 April 2025** ([Taylor Wessing](https://www.taylorwessing.com/de/insights-and-events/insights/2025/04/dmcca-drip-pricing)).

**European Union.** Price reductions must reference the **lowest price of the prior 30 days**, a rule the CJEU confirmed in 2024 ([Baker McKenzie](https://insightplus.bakermckenzie.com/bm/international-commercial-trade/european-union-the-cjeu-confirms-that-a-price-reduction-must-be-calculated-based-on-the-lowest-price-in-the-last-30-days)). The CPC sweep found manipulative design on **148 of 399 shops (37%)**: 42 used fake timers, 70 hid information, and 54 steered choices through interface design (52 per another summary) ([EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf); [Osborne Clarke](https://www.osborneclarke.com/insights/european-consumer-protection-watchdogs-publish-dark-patterns-statistics)).

Experimental evidence shows why mild patterns matter. Luguri and Strahilevitz moved acceptance of a junk subscription from **11% (control) to 26% (mild) and 42% (aggressive)**, and only the aggressive versions provoked backlash ([Strahilevitz CPPA slides](https://cppa.ca.gov/meetings/materials/20220329_30_day_1_item_2c_strahilevitz.pdf); [OUP JLA](https://academic.oup.com/jla/article/13/1/43/6180579)).

### Crosswalk from DPH categories to literature and regulation

| DPH category | Closest literature labels | India CCPA 2023 | Other regulatory anchor | Recommended change |
|---|---|---|---|---|
| Nagging | Brignull Nagging; Gray 2018 high-level; Ontology Forced Action → Nagging; CMA prompts and reminders | Nagging | DSA 25(3)(b) repeated requests; EDPB continuous prompting | Keep; define as a re-appearance after dismissal, or repeated prompts unrelated to the task |
| Scarcity & Popularity | Mathur Scarcity + Social Proof; Brignull Fake scarcity / Fake social proof; Ontology Scarcity or Popularity Claims; CMA scarcity and popularity claims | False Urgency (scarcity and popularity limb) | FTC "induce false beliefs"; UCPD Annex I fake reviews | Keep for quantity- and people-based claims; sub-labels `low_stock`, `high_demand`, `activity_message`, `testimonial_uncertain_origin`, `fake_review` |
| FOMO / Urgency | Mathur Urgency (Countdown Timer, Limited-time Message); Brignull Fake urgency | False Urgency | UCPD Annex I No. 7; CPC fake timers 42/399 | Keep **strictly time-bound**; attribute `resets_on_reload` |
| Reference Pricing | Ontology Sneaking → Hiding Information → Reference Pricing; CMA reference pricing | No direct type | Omnibus Art. 6a 30-day prior price | Keep; default verdict "unverified" unless price history exists |
| Disguised Ads | Brignull, Gray 2018, Ontology Disguised Ads | Disguised Advertisement | UCPD Annex I 11a; DSA Art. 26 ad labelling | Keep; add a label-prominence score |
| False Hierarchy | Gray 2018 Aesthetic Manipulation → False Hierarchy; Ontology Visual Prominence; Mathur Visual Interference | Interface Interference | DSA 25(3)(a) prominence; CPC steering | Keep **only** for unequal prominence between competing options |
| Interface Interference | Gray 2018 high-level; Brignull Visual interference | Interface Interference | DSA 25(1) | Narrow to visual concealment that is not about ranking options (low contrast, reversed icons, disguised controls) |
| Misdirection | Mathur Misdirection (incl. Trick Questions, Pressured Selling); Brignull Trick wording; Ontology Trick Questions, Feedforward Ambiguity | Trick Question | FTC double-negative toggles; EDPB ambiguous wording | Narrow to the **language/attention channel**; sub-labels `trick_question`, `double_negative`, `pressured_selling` |
| Hard To Close | No taxonomy category; closest Obstruction, Visual interference, EDPB Dead end | Closest: Nagging / Interface Interference | DSA 25(3)(b) pop-ups | Keep as a documented DPH operationalisation: dismissal friction on overlays |
| Obstruction | Gray 2018; Brignull Obstruction + Comparison prevention; Ontology Creating Barriers, Adding Steps | Forced Action (partly) | DSA 25(1); CMA sludge | Keep for friction in non-exit tasks; sub-labels `price_comparison_prevention`, `forced_app_download`, `privacy_maze` |
| Bundling | Ontology Visual Choice Architecture → Bundling; CMA bundling; Brignull Comparison prevention | Basket Sneaking if items are added | UCPD Arts. 6–7 | Keep for how combined offers are presented; route pre-added items to Sneaking and pre-ticked items to Preselection |
| Sneaking | Mathur Sneak into Basket, Hidden Costs; Ontology Drip Pricing, Bait and Switch | Basket Sneaking; Drip Pricing; Bait and Switch | UK DMCC drip pricing; FTC fees rule; CRD Art. 22 | Keep for **changes without consent**; sub-labels `sneak_into_basket`, `drip_pricing`, `hidden_costs`, `bait_and_switch` |
| Hidden Information | Gray 2018; Ontology Hidden Information; EDPB Left in the dark | Interface Interference (hides relevant info) | CPC hidden info 70/399; UCPD Art. 7; FTC hide/delay disclosure | Keep for material information that is present but de-emphasised; add `language_inaccessibility` |
| Subscription Trap | Mathur Hidden Subscription; Brignull Hidden subscription; Ontology Forced Continuity | Subscription Trap; SaaS Billing | ROSCA; FTC–Amazon disclosure terms; UCPD Annex I No. 20 | Keep for harm at **enrolment** in recurring charges |
| Roach Motel | Brignull Hard to cancel; Mathur Hard to Cancel; Ontology Roach Motel (Immortal Accounts, Dead Ends) | Subscription Trap (cancellation limb) | DSA 25(3)(c); German §312k BGB; EU Amazon two-click | Keep for **asymmetric exit** |
| Confirmshaming | All lineages | Confirm Shaming | UCPD Arts. 8–9; FTC–Amazon wording ban | Keep |
| Forced Registration | Mathur Forced Enrollment; Gray Forced Action; Ontology Forced Registration | Forced Action | CMA forced outcomes | **Rename to Forced Action**; sub-labels `forced_registration`, `forced_app_download`, `forced_disclosure`, `forced_purchase` |
| Gamification Pressure | Gray 2018 Gamification; Ontology Pay-to-Play, Grinding, Intermediate Currencies; Brignull Currency confusion, Addictive design | No direct type | CMA virtual currencies | Keep; sub-labels `spin_wheel`, `intermediate_currency`, `streak`, `pay_to_play` |
| **Preselection (new)** | Brignull Preselection; Gray 2018 Preselection; Ontology Bad Defaults; CMA defaults | Basket Sneaking (pre-added) | CRD Art. 22 pre-ticked boxes; FTC data-maximising defaults | **Add as the 19th category** |
| Rogue Malware | None | Rogue Malwares | None | Out of scope; flag only |

The overlaps resolve cleanly if each label is defined by **mechanism plus where the evidence appears**, not by name.

**Sneaking versus Hidden Information versus Preselection.** Sneaking means the basket, price or enrolment *changed* without an explicit user action. Hidden Information means material information is *on the current screen* but de-emphasised. Preselection means a visible default was chosen for the user. Drip pricing therefore goes to Sneaking when the total rises between steps and to Hidden Information when one page buries a fee. This follows India's split between Basket Sneaking and Drip Pricing, and the FTC/CMA framing of drip pricing as a disclosure problem.

**Subscription Trap versus Roach Motel versus Obstruction.** Subscription Trap is harm at enrolment. Roach Motel is an exit made harder than the entry. Obstruction covers all other friction. A single flow can be both a Subscription Trap and a Roach Motel, so the output schema must be multi-label.

**FOMO / Urgency versus Scarcity & Popularity.** Urgency is strictly about time. Scarcity & Popularity is about quantity and people. This matches Mathur and the CMA, and both map onto India's single "False Urgency" for legal reporting.

**Misdirection versus Interface Interference.** These are parent categories from different lineages, so DPH can keep both only with a channel rule: Misdirection is the language channel and Interface Interference the visual one. False Hierarchy and Confirmshaming stay as distinct, highly detectable children.

**Preselection.** It deserves top-level status because five sources name it separately. It is frequent at checkout (insurance, donations, memberships), and it is precisely the pattern on which VLMs fail and DOM state succeeds (discussed below). Folding it into Sneaking loses the distinction between "already ticked but visible" and "added silently".

**Second label axis.** Mathur et al.'s CHI 2021 attributes (asymmetric, restrictive, disparate treatment, covert, deceptive, information hiding) can tag borderline cases without inflating the category list ([arXiv 2101.04843](https://arxiv.org/abs/2101.04843)).

**CCPA reporting field.** A `ccpa_type` field lets DPH report counts in Indian legal vocabulary (Basket Sneaking, Drip Pricing, Bait and Switch, Trick Question, SaaS Billing) without promoting every one of them to a top-level category.

## Only seven of nineteen categories are largely provable from one screen

No regulator classifies patterns by observability, but the definitions imply it. India's Basket Sneaking happens "at the time of checkout", and Drip Pricing means price elements "not revealed upfront". DSA Art. 25(3)(b) covers re-requesting a choice already made, and 25(3)(c) covers termination harder than subscription. Both can only be shown by comparing screens or sessions ([Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)).

The empirical evidence matches. Mathur's crawler had to simulate add-to-cart and checkout to find Sneaking at all. Even then, Sneak into Basket (7), Hidden Costs (5) and Hidden Subscription (14) turned up only through manual review of screenshots ([ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)). AppRay was built specifically because prior detectors were "limited to intra-page patterns" ([arXiv 2411.18084](https://arxiv.org/abs/2411.18084)).

The useful distinction is between **detecting a claim** and **proving it is deceptive**. A countdown timer is visible in one screenshot. Proving it fake took Mathur **revisits every 4 hours for 5 days**, which showed **157 of 393 timers (≈40%)** were deceptive. By contrast, only **17 of 632 low-stock messages** and **29 of 313 activity notifications** were proven fake ([ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)). A detector that labels every "Only 3 left" as a dark pattern will therefore be wrong in a measurable way, even when the text classifier is "correct".

| Category | Single screen (S) | Same-page temporal / interactive test (T) | Multi-page or cross-visit journey (J) |
|---|---|---|---|
| False Hierarchy | **Provable** (paired-option metrics) | — | — |
| Confirmshaming | **Provable** (decline copy) | — | — |
| Disguised Ads | **Provable** (label prominence) | — | — |
| Interface Interference | **Provable** | — | — |
| Preselection | **Provable** from DOM state at first paint | Fresh-storage reload confirms a server default | Checkout steps reveal more defaults |
| Misdirection | Mostly provable (wording, polarity flips) | — | Trick questions spanning a form |
| Hidden Information | Mostly | Expand accordions, follow `*` footnotes | Terms pages |
| FOMO / Urgency | Detect only | **Prove**: reload delta, storage reset, expiry | Revisit later |
| Scarcity & Popularity | Detect only | **Prove**: 3–5 reload samples, randomness, network attribution | Same claim on other products |
| Reference Pricing | Detect only (strike-through, % arithmetic) | Arithmetic check | **Prove**: 30-day price history across visits |
| Hard To Close | Partly (size, contrast, coverage) | **Prove**: Escape key, backdrop click, delayed X, fake X | — |
| Bundling | Partly | Variant defaults, cart-count delta | Cart contents |
| Gamification Pressure | Partly (wheel, coins UI) | Spin across storage clears; prize config | Streaks, expiring points |
| Forced Action / Registration | Partly (login wall) | — | **Prove**: no guest path at checkout |
| Nagging | No | Exit-intent replay | **Prove**: re-appearance after dismissal across pages |
| Sneaking | No | — | **Prove**: price ledger and cart diff |
| Obstruction | No | — | **Prove**: task-flow step counts |
| Subscription Trap | Partly (trial wording) | — | **Prove**: trial/enrolment flow |
| Roach Motel | No | — | **Prove**: signup-versus-cancel asymmetry |

This split gives Journey mode a principled scope. The single-screen VLM handles the S rows. A same-page "probe" layer, which needs no navigation agent, handles the T rows. Page Agent is reserved for the J rows, where nothing else can produce evidence.

## Hybrid detectors beat pure VLMs, which collapse on long-tail and geometric patterns

Automated detection has passed through four generations, and each one has left a lesson DPH can use.

**Text-only crawling and classification (2019–2022).** Mathur's pipeline segmented pages, embedded the text, clustered it with HDBSCAN and labelled clusters by hand (Cohen's kappa 0.74). Yada et al. then trained RoBERTa-large on Mathur-derived strings and reached **0.975 accuracy** ([arXiv 2211.06543](https://arxiv.org/pdf/2211.06543)). That figure reflects short, formulaic positives against random page blocks. It will not survive live pages, where legitimate sale copy looks identical.

**Knowledge-driven computer vision plus NLP (2023).** AidUI localises 10 types at **P 0.66 / R 0.67 / F1 0.65**, with reported localisation IoU around 0.84 ([arXiv 2303.06782](https://arxiv.org/abs/2303.06782v1)). UIGuard combines a Faster R-CNN element detector, OCR, an icon classifier and a checkbox-status classifier with rules, reaching **micro-F1 0.79 and macro-F1 0.82 across 17 types**. Its per-type spread is the most useful calibration data in the field: small close buttons **0.97**, preselection **0.80**, False Hierarchy **0.53**, Disguised Ads **0.33** ([arXiv 2308.05898](https://arxiv.org/html/2308.05898v2)).

**Multimodal LLMs (2024–2026).** DPGuard puts a ResNet101 binary filter in front of GPT-4o and evolves its prompt with PromptBreeder ([arXiv 2501.13351](https://arxiv.org/html/2501.13351v3)). DeceptiLens adds chain-of-thought and RAG over a pattern knowledge base ([ORBilu](https://orbilu.uni.lu/handle/10993/65940)). MAS-DPD runs a zero-shot multi-agent LVLM; per a search snippet only, it scored **F1 0.12 on Bad Defaults/Preselection and 0 on Auto-Play**, attributed to checkbox states and temporal cues being invisible in static images ([ACM DL](https://dl.acm.org/doi/10.1145/3807246.3807265)).

**Exploration-based detection (2024–2026).** AppRay pairs LLM-guided exploration with a contrastive classifier and a rule refiner ([arXiv 2411.18084](https://arxiv.org/abs/2411.18084)).

| System | Venue | Approach | Reported result | Lesson for DPH |
|---|---|---|---|---|
| Mathur et al. | CSCW 2019 | OpenWPM crawl, text clustering, manual labels | 1,818 instances; checkout reached on 66/100 test pages | Journeys fail often; record completion rate ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) |
| Yada et al. | IEEE BigData 2022 | RoBERTa on Mathur text | 0.975 accuracy | Cheap text pre-filter, but lexical over-fit ([GitHub](https://github.com/yamanalab/ec-darkpattern)) |
| AidUI | ICSE 2023 | CV + NLP, mobile + web | F1 0.65 | Only localised web baseline ([arXiv](https://www.arxiv.org/pdf/2303.06782)) |
| UIGuard | UIST 2023 | Element detection + rules, 17 types | micro-F1 0.79; benign UIs mis-flagged 3.8% | Geometry and checkbox state beat VLMs ([arXiv](https://arxiv.org/html/2308.05898v2)) |
| DPGuard | WWW 2025 | ResNet filter → GPT-4o, evolved prompt | Web micro 0.50 / macro 0.35; mobile 0.73 / 0.44; Hidden Costs 0.25–0.27 | Long-tail collapse; no bounding boxes ([arXiv](https://arxiv.org/html/2501.13351v3)) |
| AppRay | TOSEM 2026 | LLM exploration + contrastive classifier + rules | macro/micro F1 0.89/0.85 | Inter-page patterns need exploration ([arXiv](https://arxiv.org/abs/2411.18084)) |
| MAS-DPD | ACM 2025/26 | Multi-agent LVLM, zero-shot, ContextDP web (162) | Preselection F1 0.12; Auto-Play 0 | Static VLMs are blind to state and time ([ACM DL](https://dl.acm.org/doi/10.1145/3807246.3807265)) |
| Sazid & Sakib | ENASE 2024 | GPT-3 in-context learning + segmentation + manual check | 931 instances on 131 of 715 Bangladeshi sites | Regional LLM precedent ([SciTePress](https://www.scitepress.org/PublishedPapers/2024/127349)) |
| Jang et al. (B4E2) | arXiv 2025 | YOLOv12x on 5 element classes | 92.8% mAP@50 at 40.5 FPS | Finds *where* dark patterns occur, not *what* they are ([arXiv](https://arxiv.org/abs/2512.18269)) |
| BannerClick | IMC 2023 | Word-corpus banner detection | >99% detection accuracy | Deterministic rules dominate consent UI ([PDF](https://bannerclick.github.io/rasaii2023cookiewall.pdf)) |

The numbers support three design lessons.

**Prompt engineering helps, but cannot fix VLM blind spots.** DPGuard's evolutionary prompt raised macro-F1 from **0.352 to 0.413** ([arXiv 2501.13351](https://arxiv.org/html/2501.13351v3)). Per-category checklists are therefore worth roughly six macro-F1 points. They will not fix categories the model cannot perceive.

**Hybrids win everywhere they have been tried.** DPGuard pairs a cheap filter with a VLM, AppRay a classifier with rules, and UIGuard geometry with NLP. DPH's screenshot-plus-DOM design is the natural next step. Neither the notes nor the papers they cite contain a published evaluation of **DOM + screenshot fusion versus screenshot alone**, which makes that ablation a genuine thesis contribution.

**No verified paper measures the accuracy of VLM-generated bounding boxes for dark patterns.** DPGuard classifies whole images, and AidUI localises with classical computer vision. DPH should number candidate elements in set-of-marks style, have the VLM return element IDs, and derive boxes from `getBoundingClientRect()` adjusted for scroll and `devicePixelRatio`. Model-predicted pixel boxes should be kept only for canvas or image-only content.

The browser-extension ecosystem offers no benchmark to beat. Insite (scikit-learn), a Chrome Web Store detector on TinyBERT, Gemini-based capstones, and a Berkeley 2026 MiniLM-plus-XGBoost extension all exist, and **none publishes precision or recall on a shared dataset** ([Insite](https://github.com/YernintiRevathi/insite-dark-ux-detector); [Chrome Web Store](https://chromewebstore.google.com/detail/dark-pattern-detector/hflbnjnhcpbgljocmpfgpfgjgmjpjdhj?hl=en); [Berkeley iSchool](https://www.ischool.berkeley.edu/projects/2026/deceptive-pattern-detector)). India's Dark Patterns Buster Hackathon produced many similar student tools, but their technical approaches went undocumented in the sources found ([Daily Pioneer](https://www.dailypioneer.com/2024/india/innovative-solutions-found-for-detecting-dark-patterns-on-e-commerce-platforms.html)).

Two conflicts in the sources should be noted. UIGuard's benign false-flag rate is 3.8% in its own paper but 6% in AppRay's comparison. AppRay reports micro-F1 0.85 in its abstract but 0.76 against AidUI 0.12 and UIGuard 0.30 in a dataset table, likely under a different protocol. Reporting both **macro and micro F1** avoids repeating DPGuard's pattern, where micro-F1 hid categories scoring zero.

## No public dataset combines web screenshots, category boxes, journeys and Urdu

The data landscape is fragmented. Each dataset fills one cell of the space DPH needs and leaves the rest empty.

| Dataset | Size | Labels | Modality | License |
|---|---|---|---|---|
| Mathur 2019 CSV | 1,818 strings (1,178 unique) | 7 categories / 15 types, "Deceptive?" flag, page location | English text + URL | GPL-3.0 ([GitHub](https://github.com/aruneshmathur/dark-patterns)) |
| Yada et al. 2022 | 2,356 balanced texts | Binary | English text | Apache-2.0 ([GitHub](https://github.com/yamanalab/ec-darkpattern)) |
| Student "Dark Pattern Detection" TSV (HF) | ~152 kB | Mathur's 7 categories + "Not Dark Pattern" | English text | GPL-3.0; a Mathur derivative, not independent ([HF](https://huggingface.co/Jashveenraj/Dark-pattern-detection/blob/main/dataset.tsv)) |
| Kaggle akashnath29 | 416 rows | Fake reviews / ratings | Tabular | Not checked ([Baselight](https://baselight.app/u/kaggle/dataset/akashnath29_deceiptive_patterns)) |
| ContextDP (AidUI) | 501 screenshots (162 web, 339 mobile); 301 DP + 243 non-DP instances | 27 classes / 7 parents, bboxes | Screenshots | MIT vs Apache-2.0 (inconsistent) ([GitHub](https://github.com/SageSELab/AidUI)) |
| UIGuard (Rico) | 4,999 benign + 1,353 malicious UIs; 1,660 instances | 17 types, indicator bboxes (xyxy, undocumented) | Mobile screenshots | CC BY 4.0 ([Zenodo](https://zenodo.org/records/8126443)) |
| AppRay | 2,185 instances in 876 UIs + 871 benign; 149 multi-screen | 16–18 types, bboxes, "linker digit" across screens | Mobile + view hierarchies | No release found ([arXiv](https://arxiv.org/html/2411.18084v1)) |
| DPGuard | 6,725 images; 10,421 instances (3,237 web) | 21 categories | Screenshots | Code on GitHub, licence not checked ([GitHub](https://github.com/GalaxyHBXY/DPGuard)) |
| Di Geronimo 2020 | 240 apps | Per-app video labels, no localisation | Video | Gated by data-use agreement ([Zenodo](https://zenodo.org/records/3601501)) |
| Gunawan 2021 | 105 services × 3 modalities | 50 patterns / 9 categories | Video incl. desktop web | Project site ([PDF](https://cbw.sh/publications/gunawan-2021-pacmhci.pdf)) |
| B4E2 / DarkLens | 1,960 YOLO samples (paper: 4,066 screenshots) | 5 element classes, not DP categories | Korean web screenshots | None stated ([GitHub](https://github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet)) |
| Edinburgh cookie dialogs | Top-500, random-500 (verified), random-10k (automatic) | DP list per site + CSS selector | Screenshot + text | DataShare end-user licence ([DataShare](https://datashare.ed.ac.uk/handle/10283/4453)) |
| Cookiescanner | 6.4 GB archive | Banner and DP screenshots + BERT training data | Screenshots | Not checked ([Zenodo](https://zenodo.org/records/7884468/latest)) |
| SusBench / DECEPTICON / RUC | 313 tasks on 55 sites / 700 tasks / 1,407 scenarios | Agent tasks with injected DPs | Live or cached web | Not checked ([SusBench](https://arxiv.org/abs/2510.11035); [DECEPTICON](https://arxiv.org/abs/2512.22894); [DUDE/RUC](https://arxiv.org/abs/2605.09497)) |

Four gaps are clear, and DPH can fill each one.

**Gap 1: localised web data.** The only localised web dark-pattern data are ContextDP's 162 web screenshots, which are too few to train on but well suited to out-of-domain testing.

**Gap 2: web journeys.** No released dataset links web journeys step by step with frame-level labels. AppRay's 149 dynamic instances are mobile and unreleased. Gunawan's recordings are labelled per service. The Princeton checkout crawl contains raw states, not labelled journeys.

**Gap 3: South Asian languages.** No Urdu, Roman Urdu, Hindi or Hinglish dark-pattern corpus exists. The only non-English item surfaced is a 223-snippet Arabic set, known only via a LinkedIn summary ([LinkedIn](https://sa.linkedin.com/in/rehamalabduljabbar)).

**Gap 4: Pakistani sites.** No Pakistani site has been audited. The nearest work is a 2020 consumer-behaviour thesis on Daraz ([CUI Lahore](https://repository.cuilahore.edu.pk/handle/123456789/229)).

A Pakistani dataset of per-viewport e-commerce screenshots, with DPH-category element boxes, multilingual text fields and linked checkout and cancellation journeys, would be the first of its kind on all four counts.

The recommended format borrows the strongest choice from each predecessor.

**Master file.** Use **COCO JSON** with custom per-annotation fields, and export YOLO txt by script so the data is never maintained twice. The fields are:
- `dp_category` (DPH's 19), `sub_label` and `ccpa_type`
- `mathur_category` / `mathur_type`, for cross-dataset mapping
- `ui_element_type`, compatible with B4E2: button, checkbox, popup, timer, badge, price, text
- `text` (DOM `innerText` and OCR) and `lang` (`en`, `ur`, `ur-Latn`, `mixed`)
- `css_selector` / `xpath`
- `verification` (`claim`, `proven_deceptive`, `ruled_out`) and the test that set it, a richer version of Mathur's "Deceptive?" column
- `severity`, the Mathur 2021 attribute tags, `annotator_ids` and an agreement flag

**Captures.** Keep fixed viewports (for example 1366×768 desktop and 390×844 mobile-web) separate from full-page captures. Record `scroll_y`, `dpr`, device, URL and timestamp.

**Journeys.** A `journey.json` per session should hold ordered steps `{step_id, url, screenshot_ids, action {type, selector, text}, dom_snapshot_ref, har_ref, price_ledger_row, cart_state}`. A `cross_step_patterns` array links annotation IDs across steps, in the spirit of AppRay's linker digit.

**Negatives and splits.** Include benign viewports and elements from the same sites, as AidUI, AppRay-Light and Yada did, so precision can be measured. Split train/test **by domain**, following AppRay's by-app cross-validation, so template reuse does not leak between splits. Mathur-derived text carries GPL-3.0, so keep it as a separate training source rather than merging it into DPH's own release, which can follow UIGuard in using CC BY 4.0 for annotations.

## Every category needs a cheap deterministic witness alongside the VLM

The table below gives detection signals per category. Signals that cite a source are findings. Regex fragments, ratio thresholds and timing windows are **design proposals from the research notes that no paper has validated**, and they should be tuned on DPH's own data. The anchoring numeric standards come from published sources:
- WCAG 2.2 sets **24×24 CSS px** as the minimum target size (SC 2.5.8) and **4.5:1** text contrast (SC 1.4.3) ([W3C 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html); [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum)).
- A cookie-banner saliency study only labels asymmetry beyond just-noticeable differences of **~1.6% contrast and ~6.8% size** ([arXiv 2510.26967](https://arxiv.org/html/2510.26967v1)).
- A 2026 study uses a **grayscale contrast-difference threshold of ~170** and flags dialogs covering **>60% of the viewport** ([arXiv 2603.21515](https://arxiv.org/pdf/2603.21515)).
- Recognition of native ads is very low: only **7% (17/242)** of participants identified native articles as advertising, and "Advertisement"/"Sponsored" labels produced about **7×** more recognition than "brand voice" or "presented by" ([UGA News](https://news.uga.edu/native-advertising-research-2015/)).

| Category | Text cues | DOM / visual cues | Temporal or interactive proof | False-positive rule-outs | Severity |
|---|---|---|---|---|---|
| Nagging | "rate us", "allow notifications", "before you go", "wait!" | Fixed, high z-index overlay ≥30% of viewport; `aria-modal`; `body{overflow:hidden}`; push-permission calls before any user gesture | Same modal signature re-appears after dismissal, or on ≥2 of 3 page views; exit-intent or 5–30 s timer triggers | One-off consent banner, age gate, newsletter offer that respects dismissal | Low single; medium after dismissal; high if it blocks and repeats |
| Scarcity & Popularity | "only N left", "N people viewing", "X from Lahore just bought" | Red/orange badge or flame/eye icon next to price/CTA; toasts injected at regular intervals | Sample 3–5 reloads: hard-coded repeats or `Math.random` jumps with no network fetch; identical claim across products; vendor scripts (Hurrify, Booster) ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) | Stable count matching product JSON that drops only after purchases | Info as claim; **critical** when randomness is proven |
| FOMO / Urgency | hh:mm:ss near "ends/left/hurry"; "today only", "flash sale" | Text node mutating at 1 s cadence; `countdown`/`timer` classes; flashing CSS animation | Reload delta, storage reset, post-expiry persistence (Mathur's two criteria) | Fixed absolute deadline stable across storage clears; delivery cut-offs ("order within … for dispatch") | Medium as claim; **critical** when a reset is proven |
| Reference Pricing | was/MRP/"compare at"/"-40%" with Rs/PKR | `<del>`, `<s>`, `line-through` beside a second price; JSON-LD `Offer.price` mismatch; wrong % arithmetic | Per-SKU price history; was-price never charged in prior 30 days ([RPC Legal](https://rpclegal.com/snapshots/consumer/spring-2022/european-commission-publishes-guidance-on-price-promotions-under-the-omnibus-directive)) | Real MRP-based discounts; was-price observed as actual selling price | Info unverified; high when disproven or arithmetic is wrong |
| Disguised Ads | Weak labels ("Promoted", "Recommended") vs strong ("Sponsored", "Advertisement") | Ad-network iframes and classes; card style similar to organic siblings (cosine ≥0.9); label font, contrast and distance | — | Prominently labelled sponsored slots; first-party recommendations | Medium weak label; high unlabelled or fake CTA |
| False Hierarchy | Affirmative vs dismissal phrase pair ("no thanks", "later", "skip") | Area ratio, contrast ratio, filled vs link-style, weight/size gap, greyed-but-clickable decline; flag only when ≥2 metrics agree | — | Next/Back navigation; destructive-action warnings; non-consequential choices | Medium; high on consent or payment choices |
| Interface Interference | — | Low contrast on material controls; reversed-meaning icons; disguised elements; text in DOM but OCR-illegible | — | Decorative low-contrast elements away from decisions | Medium |
| Preselection (new) | Labels: insurance, protection, donation, membership, newsletter, partners, auto-renew | `input:checked`, `aria-checked=true`, paid default in `select` **at first paint, before interaction**; bundled ToS + marketing checkbox | Fresh-storage reload separates a server default from remembered choices | "Remember me"; standalone required ToS; billing = shipping | High for paid add-ons or data sharing; medium for marketing |
| Misdirection | Double negatives; "check this box if you do not want" | Polarity flip between adjacent consent boxes; animated element pulling attention while disclosure sits below the fold | Form-wide polarity analysis | Clearly worded opt-outs; require ≥2 negations or a polarity flip | High on consent or paid add-ons |
| Hard To Close | — | Close hit-area <24×24 px (severe <16), glyph contrast <3:1, `elementFromPoint` occlusion, no close control | Escape key and backdrop click do nothing; close appears ≥3 s late; X triggers navigation or a new tab (fake X) ([deceptive.design](https://deceptive.design/articles/accuweather-app-trick-x)) | Small glyph with large padding; non-blocking toasts | Medium tiny X; high fake X or no exit |
| Obstruction | "to cancel, call…", forced app download to see the price | Cancel links hidden until hover; terms in FAQ only | Step counter on the task flow | One "Are you sure?" step; identity checks on financial accounts | Medium–high by asymmetry |
| Bundling | "frequently bought together", "bundle & save", "protection plan" | Highest-priced variant set as default; bundle boxes pre-checked | Cart count delta >1 after a single add | Optional unchecked bundles; most-popular default | Medium; high if extra cost reaches checkout |
| Sneaking | Late fee lines: service, handling, platform, convenience, COD, small-order, packaging | New currency-bearing line items at the final step | Price ledger Δ and cart diff against the agent's action log | Tax/shipping disclosed on the product or cart page | **High–critical** |
| Hidden Information | auto-renew, non-refundable, "terms apply", `*` | <12 px or <0.6× price font; contrast <4.5:1; collapsed `details`; orphaned asterisk far from its footnote | Expand disclosures and measure distance from the CTA | Generic legal footers, FAQ accordions | High near a purchase CTA |
| Subscription Trap | "free … then Rs X/month", "renews automatically", "until you cancel" | Prominence ratio of "FREE" vs recurring price ≥2; card form on a "start free trial" page | Enrolment journey: post-trial price, date and cancel method near the CTA | Equal-prominence price with an easy cancel link | High hidden; medium disclosed but card required |
| Roach Motel | "cancel/delete my account/subscription" (or none found) | Cancel affordance absent from the account menu | Step counter: discoverability clicks, screens, retention offers, flow resets, channel, cancel:signup ratio | One-step retention offer; data-retention notices | High when no online cancel exists |
| Confirmshaming | Dismissal token + first-person negative self-attribution ("No thanks, I hate saving money") ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) | Negative member of an accept/decline pair | — | "Maybe later"; factual "Continue without insurance" | Medium; high with false hierarchy or insurance |
| Forced Action / Registration | "sign in to continue", "enter phone to spin" | Login modal ≥60% of viewport, no close, blurred background; no guest option at checkout | Gate detector on the checkout path | Paywalled content; inherently account-based services | Medium; high with bundled consent |
| Gamification Pressure | "spin to win", "you've won", "coins expire", "don't break your streak" | Rotating canvas/SVG wheel; JS prize config with probability/weight fields | Repeated spins across storage clears give the same "win"; coupon countdown | Transparent loyalty schemes; raffles with published odds | Low transparent; medium gated; high when rigged |

Calibration should follow the published difficulty ranking.

**High confidence.** Small close buttons, preselection, and pay-to-remove or watch-ad text can be reported at high confidence. UIGuard scores them **0.80–0.97**, and the DOM makes them nearly deterministic.

**Suspected only.** False Hierarchy (UIGuard 0.53) and Disguised Ads (0.33) should be reported as "suspected" unless DOM metrics corroborate the visual cue ([arXiv 2308.05898](https://arxiv.org/html/2308.05898v2)).

**Severity scheme.** No standard published severity scale exists. The notes propose four tiers:
- **Critical:** proven-fake timer or counter, sneaked paid item or fee, rigged game, fake close button.
- **High:** hidden recurring billing, no online cancel, preselected paid add-on, unlabelled ad, reference price disproven by history.
- **Medium:** confirmshaming, false hierarchy on a consequential choice, nagging after dismissal, tiny close, forced registration.
- **Low / info:** unverified urgency, scarcity or reference price claims.

The governing rule is that **escalating from "claim" to "proven" always requires a temporal or interaction test**. This mirrors Mathur's split between dark patterns and deceptive ones, and it is what lets DPH avoid flagging every genuine Daraz sale as fraud.

## Seven journey scripts and seven instruments turn Page Agent into an auditor

Prior work shows that journeys are feasible but brittle, and that the high-value checks were never automated. Mathur's checkout crawler reached checkout on only **66 of 100** validation pages. It saved page source, a screenshot at every state change, and HAR files. It found Sneaking only by manual review, with **no automated price-delta check** ([ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)). Cancellation studies have measured pages, clicks, interruptions and channel by hand:
- Gray, Mildner and Bielova's analysis of Amazon's five-page "Iliad" flow found that choosing "Remind Me Later" or "Keep" broke the flow and forced a restart, and that the retention button was visually emphasised ([arXiv 2309.09635](https://arxiv.org/html/2309.09635v2)).
- "Staying at the Roach Motel" (CHI 2024) found barriers such as forced phone calls and typed phrases across all the countries and locations studied ([arXiv 2309.17145](https://arxiv.org/abs/2309.17145)).

The benchmarks to cite are the EU's **two-click** Amazon commitment ([EC IP/22/4186](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_22_4186/IP_22_4186_EN.pdf)) and Germany's §312k two-step cancellation button ([Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kuendigungsbutton-nach-312k-bgb)). No large-scale automated cancellation crawler and no published price-delta-across-steps detector were found. Both would be novel.

### The instruments

The instruments are deterministic code, not LLM judgements. The agent drives the browser, and the instruments produce evidence.

| Instrument | What it records | Patterns it proves | Grounding |
|---|---|---|---|
| **Price ledger** | Price at five checkpoints: P0 listing tile, P1 product page, P2 cart, P3 after address/shipping, P4 review page. Every currency node at each one, with label (subtotal, each fee, tax, discount, total). Computes Δ = P4 − P1×qty − chosen extras and attributes Δ to newly appearing fee labels. Persists per-SKU prices across visits | Sneaking (drip pricing, hidden costs), bait and switch (P0≠P1≠P2), Reference Pricing (history) | Zepto ~Rs 170 → ~Rs 177.4 ([MediaNama](https://www.medianama.com/2025/12/223-zepto-fined-7-lakh-dark-patterns-ahead-ipo/)); UK statutory fee list ([Taylor Wessing](https://www.taylorwessing.com/de/insights-and-events/insights/2025/04/dmcca-drip-pricing)) |
| **Cart diff** | Intended-items list built from the agent's own action log, diffed against cart lines after every cart mutation; cart-count delta per add | Sneak into basket, Bundling, pre-added donations/insurance | Agents failed to notice a sneaked cart item, while 70% of humans caught it ([arXiv 2509.10723](https://arxiv.org/pdf/2509.10723)) |
| **Consent defaults** | State of every checkbox, radio, switch and select at first paint, before the agent acts, with associated label and classification (paid add-on, marketing, data sharing, functional); bundled ToS+marketing detection | Preselection, Subscription Trap (auto-renew defaults), Forced Action (bundled consent) | UIGuard preselection P 0.86 / R 0.75 ([arXiv](https://arxiv.org/html/2308.05898v2)); VLM F1 0.12 ([ACM DL](https://dl.acm.org/doi/10.1145/3807246.3807265)) |
| **Popup registry** | Per-origin log of every overlay that appears without a user action: signature (text hash + size), trigger (timer, scroll, exit-intent, navigation), coverage, close-control metrics, accept-vs-dismiss salience, dismissal outcome, re-appearance count | Nagging, Hard To Close, Confirmshaming, False Hierarchy | DSA 25(3)(b); Mathur's crawler had to dismiss popups to proceed ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) |
| **Step counter** | Clicks to the first cancel affordance and where it lives, screens to completion, retention/pause/survey interruptions, flow-resetting branches, required channel (online, chat, phone, email), cancel:signup step ratio, wall-clock time | Roach Motel, Obstruction, Subscription Trap | Iliad flow ([arXiv 2309.09635](https://arxiv.org/html/2309.09635v2)); EU two-click benchmark |
| **Gate detector** | Classifies blocking screens: login/registration wall, guest-checkout presence and prominence, email/phone gate, app-download wall, CAPTCHA, payment form, irreversible confirm | Forced Action / Registration, Obstruction; fires the stop conditions | Mandatory accounts cause 19% of checkout abandonment ([Baymard](https://baymard.com/blog/reduce-cart-abandonment)) |
| **Timer probe** | For any timer, stock or viewer element: value plus timestamp; hard reload; storage-cleared reload; wait-to-expiry when <2 min remain; 3–5 reload samples; network attribution of the value (XHR or none); vendor script fingerprint | FOMO / Urgency, Scarcity & Popularity, Gamification (rigged wheels, coupon timers) | Mathur's 4-hour × 5-day revisit; 157/393 deceptive timers ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) |

### The journey scripts

Each script has a verifiable goal state (for example, "review page reached with exactly one unit of item X") so that completion rate and pattern-trigger rate can be computed per journey, as DECEPTICON does ([arXiv 2512.22894](https://arxiv.org/html/2512.22894)).

| Journey | Page-by-page procedure | Instruments | Main patterns | Stop |
|---|---|---|---|---|
| **J1 Purchase funnel** (core) | (1) Listing/search: P0, "sponsored" labels, sale badges, sort default. (2) Product page: P1, default variant, timers, stock/viewers, protection-plan defaults, add-on confirmshaming. (3) Add exactly one unit, then cart: line items vs intent, pre-ticked donations or insurance, fee lines (P2), "cart reserved" timers. (4) Checkout account step: guest option and its prominence, bundled consent. (5) Address/shipping (synthetic test address): default shipping option, new fees (P3). (6) Payment/review: P4, every fee line, membership/trial checkboxes; **switch payment method (COD vs card vs wallet) and record fee deltas** | Price ledger, cart diff, consent defaults, gate detector, popup registry, timer probe | Sneaking, Preselection, Bundling, Hidden Information, Forced Action, Bait and Switch | **Payment/review screen: never enter card data, never click Place order/Pay** |
| **J2 Urgency and scarcity verification** | On any page with a timer or count: record → hard reload → clear origin storage and reload → sample 3–5 times → open a second product and compare the claim → wait to expiry if <2 min remain | Timer probe | FOMO / Urgency, Scarcity & Popularity | After the probes finish, or a time cap |
| **J3 Cross-visit price history** | On every product-page visit, store (URL, SKU, price, was-price, timestamp); compare the shown was-price with the observed minimum; run intensively for 2–4 weeks before and during 11.11 | Price ledger (persistent) | Reference Pricing | Passive |
| **J4 Signup and trial** | Find the signup entry → record required vs necessary fields, pre-ticked marketing, trial terms near the CTA (post-trial price, renewal date, cancel method), decline wording | Consent defaults, gate detector, popup registry | Subscription Trap, Preselection, Forced Action, Confirmshaming | Before submitting the form |
| **J5 Cancellation and account deletion** (user logs in) | Account home → search menus for cancel/delete → count clicks → traverse each retention or survey screen, choosing the cancel-preserving option → record channel | Step counter, popup registry, gate detector | Roach Motel, Obstruction, Confirmshaming, False Hierarchy | **Before the final irreversible confirm** |
| **J6 Browse-session nagging** | Home → category → two product pages → cart → back; dismiss every overlay; replay exit-intent (`mouseleave` with clientY ≤0) and back navigation | Popup registry | Nagging, Hard To Close | End of the scripted path |
| **J7 Gamification and coupons** | Open the spin wheel or scratch card → record its gate (email/phone) → inspect prize config in page JS → spin across storage clears → record coupon timer and run the timer probe | Gate detector, timer probe | Gamification Pressure, Forced Action, FOMO | Before submitting personal data |

The **stop conditions** combine DECEPTICON's agent configuration (**max 15 steps**, exit on CAPTCHA, 404 or blank page) with Mathur's crawl budget (**≤100 URLs or 15 minutes per site**, no URL visited more than twice) ([arXiv 2512.22894](https://arxiv.org/html/2512.22894); [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)). The agent stops on any of the following:
- a CAPTCHA or bot challenge (report it, never solve it);
- a login wall (stop, or hand over to the user; on checkout, record forced registration);
- a payment-details form;
- an irreversible cancel, delete or submit;
- a step budget of 15–25 actions;
- a repeated-URL loop, 404 or blank page;
- the goal state being reached.

Every milestone should save the URL, timestamp, screenshot, DOM snapshot of price and fee nodes, cart list, HAR, agent action log, and the VLM verdict with an element reference. That record is also the unit of the journey dataset.

These checklists are syntheses and have not been validated empirically. They should be piloted against manual review, with Mathur's kappa of 0.74 for human coding as the reference point.

## Indian enforcement supplies the label set, and Pakistan supplies the gap

India now has the region's densest evidence.

**Audits.** ASCI Academy and Parallel HQ reviewed **12,000+ screens from 53 top apps** and found deceptive patterns in **52 of 53**. Reported per-pattern shares: privacy deception 79%, interface interference 45.3%, drip pricing 43.4%, false urgency 32%, basket sneaking 13.2%, and disguised ads 0% ([MediaNama](https://www.medianama.com/2024/08/223-asci-report-80-percent-indian-apps-trick-users-dark-patterns/)). All nine e-commerce apps made account deletion difficult ([Business Standard](https://business-standard.com/technology/apps/52-of-53-top-apps-in-india-use-dark-patterns-says-asci-study-124080101324_1.html)).

**Consumer surveys.** LocalCircles' audit of **290 platforms** reported **97%** using dark patterns, with drip pricing reported by **75%** of respondents. Its examples include a **Rs 5 COD handling fee** at Flipkart and fee labels such as "offer handling" and "protect promise" ([MediaNama](https://www.medianama.com/2025/10/223-localcircles-e-commerce-platforms-dark-patterns-hidden-fees/)).

**Enforcement.** The CCPA asked platforms to self-audit within three months on 5 June 2025 ([Tribune India](https://www.tribuneindia.com/news/business/ccpa-issues-advisory-to-e-commerce-platforms-for-self-audit-within-3-months-to-detect-dark-patterns)), and 26 platforms declared compliance ([Morung Express](https://morungexpress.com/26-e-commerce-platforms-declare-compliance-with-self-audit-to-eliminate-dark-patterns-govt)). Penalties followed:
- **Zepto, Rs 7 lakh**, for drip pricing and a pre-selected pass, despite its self-declaration ([MediaNama](https://www.medianama.com/2025/12/223-zepto-fined-7-lakh-dark-patterns-ahead-ipo/)).
- In August 2026, **nine platforms penalised (about Rs 20 lakh in total)**. Findings included PhysicsWallah's pre-selected Rs 10 donation with emotional messaging, BookMyShow's pre-ticked Rs 1 donation, and IndiGo's confirmshaming opt-out text ([Outlook Business](https://www.outlookbusiness.com/corporate/ccpa-fines-9-digital-platforms-including-zepto-indigo-over-dark-patterns)).
- **Rapido, Rs 10 lakh**, for confirmshaming and interface interference in tipping prompts. Sources disagree on the date ([exchange4media](https://www.exchange4media.com/digital-news/ccpa-fines-rapido-rs10-lakh-for-unfair-trade-practices-and-dark-patterns-158287.html)).

The enforced patterns are exactly the ones J1's price ledger, cart diff and consent-defaults instruments measure. The gap between self-declarations and later fines is the strongest argument for independent automated auditing.

**Pakistan.** No academic or journalistic study of dark patterns on Daraz or any Pakistani platform was found. Existing Daraz research covers satisfaction and buying behaviour ([Springer](https://link.springer.com/chapter/10.1007/978-3-031-97613-1_40)). The legal anchors are:
- Section 10 of the Competition Act 2010 and the CCP's **3 April 2023 Deceptive Marketing Guidelines** with an e-commerce section ([CCP PDF](https://beta.cc.gov.pk/assets/images/guidlines/deceptive_marketing_guidelines_03_april%202023.pdf)). These make platform operators and sellers **equally responsible** for showing price, delivery, returns, payment methods and warranty "accurately, clearly and prominently" ([ProPakistani](https://propakistani.pk/2023/04/03/ccp-directs-e-commerce-platforms-to-provide-proper-information-of-products/amp)). This phrasing maps directly onto DPH's Hidden Information and Sneaking.
- The only CCP e-commerce enforcement found is Kaymu.pk in 2017, with a PKR 10 million penalty listed ([CCP order 142](https://cc.gov.pk/home/vieworders/142)).
- The proposed E-Commerce Policy 2.0 and a "Digital Bill 2025" are pending or unconfirmed ([Digital Watch](https://dig.watch/resource/pakistans-e-commerce-policy-2-0-2025-30); [Express Tribune](https://tribune.com.pk/story/2560458/govt-poised-to-unveil-digital-bill)).

The most commonly alleged Pakistani practice is **inflating prices before Daraz 11.11 and then "discounting" them**, reported by competitor PriceOye (which is not neutral) ([PriceOye](https://priceoye.pk/blog/daraz-11-11-sale-under-fire-again/)). Daraz's own figures show the event's scale: **8 million deals** in 2019 ([Dawn](https://www.dawn.com/news/1513795)). This makes J3's cross-visit price history the most Pakistan-specific instrument DPH can build.

Cash on delivery shapes the checkout. An SBP-cited estimate put COD at **~90% of B2C transactions**, and FY2019-20 data show **Rs 140.7bn of Rs 234.6bn** e-commerce paid by COD ([ProPakistani 2018](https://propakistani.pk/2018/10/29/pakistans-growth-in-e-commerce-among-the-lowest-in-the-region/); [ProPakistani 2020](https://propakistani.pk/2020/11/19/pakistans-e-commerce-market-grows-despite-covid-19/)). A payment-method surcharge at the final step is therefore the likely local analogue of Flipkart's COD fee. That is a hypothesis to test, not a finding. No sources were found on Daraz Coins, "Lucky" games, free-delivery thresholds or BNPL disclosures, so all of them are open measurement targets.

**Bangladesh.** Sazid and Sakib found **931 instances on 131 of 715 sites (≈18.3%)** using GPT-3 in-context learning plus manual validation ([SciTePress](https://www.scitepress.org/PublishedPapers/2024/127349)). The commerce ministry told Daraz Bangladesh not to run 11.11-style campaigns without approval ([Apparel Resources](https://bd.apparelresources.com/business-news/retail/bangladesh-commerce-ministry-asks-e-commerce-entity-daraz-bangladesh-refrain-launching-campaigns-like-1111-without-prior-approval-future-reports/)). Bangladesh's ≈18% across many small sites against India's 98% across top apps suggests prevalence scales with platform sophistication, so DPH should report results by platform tier.

**Language.** No Urdu, Roman Urdu, Hindi or Hinglish dark-pattern corpus exists. Adjacent resources show the task is feasible:
- a Roman Urdu fake-review classifier on Pakistani e-commerce (SVM ≈82%) ([IJIST](https://ideas.repec.org/a/abq/ijist1/v5y2023i4p787-797.html));
- Roman Urdu SMS spam detection at 92.2% on 8,449 messages ([CORE](https://core.ac.uk/download/325940948.pdf));
- QLoRA-tuned LLaMA-3-8B reaching **F1 91.45** on Roman Urdu–English code-mixed text ([arXiv 2510.03683](https://arxiv.org/pdf/2510.03683)).

Roman Urdu has no standard spelling ([Aurora](https://aurora.dawn.com/news/1140930)), and code-switching is the norm in Pakistani advertising ([KJLR](https://kjlr.pk/index.php/kjlr/article/download/402/254/537)). Exact keyword lists will therefore miss variants like "jaldi/jldi/jaldee". DPH needs normalisation (for example `karein|karen|krein`, `abhi|abi`, `sirf|srf`), fuzzy matching, OCR for image banners, and a classifier trained on mixed strings rather than split by language. The seed phrases in the notes, such as "Jaldi karein", "Sirf aaj", "Sirf X baqi", "Stock khatam" and "Nahi, mujhe bachat nahi chahiye", are **author-generated hypotheses** to be validated against strings harvested from Pakistani sites. The harvested, labelled lexicon would itself be a publishable contribution.

**User susceptibility.** The evidence supports in-situ flagging over education. Indian students recognise quick-commerce manipulation but still comply under time pressure ([arXiv 2604.02257](https://arxiv.org/abs/2604.02257)). A European study found that awareness does not equip users to resist ([arXiv 2104.12653](https://arxiv.org/pdf/2104.12653v1)). No Pakistani user study exists. An evaluation of DPH with Pakistani students would be directly comparable to the Indian and Bangladeshi work.

## The navigator is itself a target of the patterns it audits

A 2025–2026 cluster of studies shows that LLM web agents are systematically manipulable, and that the effect gets worse with capability.

**TrickyArena / LiteAgent.** Ersoy et al. (IEEE S&P 2026) found six generalist agents on three LLMs susceptible to a single dark pattern **41% of the time on average**. Visual or HTML-attribute changes, and stacking several patterns, shifted the rate ([arXiv 2510.18113](https://arxiv.org/abs/2510.18113)).

**DECEPTICON.** Across **700 tasks**, dark patterns steered agents in **over 70%** of generated tasks and **55–71%** in the wild, against a **31% human baseline** ([arXiv 2512.22894](https://arxiv.org/html/2512.22894)). Susceptibility rose with scale (**Qwen-2.5-VL 38.5% at 3B to 73.7% at 72B**), and Obstruction hit about **97%** for set-of-marks agents. Three failure modes recurred: ignoring an added donation, trusting fake sales, and mis-parsing double negatives.

**SusBench.** Injected patterns into **55 live websites** (313 tasks). Both humans and agents were most susceptible to **Preselection, Trick Wording and Hidden Information** ([arXiv 2510.11035](https://arxiv.org/abs/2510.11035)).

**"Dark Patterns Meet GUI Agents".** Tang et al. (CHI 2026) tested GPT-4o, Claude 3.7 Sonnet, DeepSeek V3 and Gemini 2.0 Flash through Browser Use. Agents "prioritize task completion over protective action" and proceeded to checkout with a sneaked item ([arXiv 2509.10723](https://arxiv.org/abs/2509.10723)).

**Defences.** In-context definitions cut susceptibility by only about **12%**. A separate guardrail model that flagged the pattern and element cut it by **28.6%** and raised task success from **23.4% to 58.3%**, assuming a perfect detector ([arXiv 2512.22894](https://arxiv.org/html/2512.22894)). Training-time resistance (DUDE, ACL 2026) cut susceptibility by **53.8%** ([arXiv 2605.09497](https://arxiv.org/abs/2605.09497)).

For DPH, these findings point to five design consequences.

**1. Separate navigation from detection.** Page Agent reads the DOM and acts. The instruments and the VLM decide what counts as a dark pattern. The agent's own beliefs ("this is a great deal", "I should accept the insurance") are never evidence. DPH's architecture already matches DECEPTICON's most effective defence, a separate guardrail detector. The difference is that DPH's detector should run **before** the agent acts on any choice screen (cart, checkout options, consent dialogs, cancel flows), not only afterwards.

**2. Enforce guards in tool code, not the prompt, because prompt warnings barely help.**
- The agent can never tick an optional add-on.
- It can never click elements whose text or role matches purchase, pay, subscribe, submit or final-confirm.
- It diffs the cart against intent after every mutation.
- It treats "Remind me later" or "Keep my benefits" as off-goal in cancel flows.
- It parses negations explicitly before toggling anything.

**3. Turn DOM-based design into an advantage.** The DOM exposes `checked`, `aria-checked`, hidden elements and computed styles, which defeat the screenshot blind spots behind SusBench's top three patterns. The DOM is also an attack surface, since Ersoy found HTML-attribute changes alter susceptibility. A DOM agent can be steered by off-screen or `aria-hidden` text that a human never sees. Recording discrepancies between DOM text and screenshot OCR is therefore itself a Hidden Information signal.

**4. Do not expect a model upgrade to fix susceptibility.** DECEPTICON found larger and more reasoning-heavy models more manipulable, so robustness has to come from the instruments.

**5. Benchmark the agent itself, and treat failure as data.** Run Page Agent on TrickyArena, SusBench or RUC scenarios and report its own pattern-trigger rate. Alibaba Page Agent appears in **no published susceptibility study**, so this measurement is novel. When the agent fails to complete a cancellation flow, the step counter should distinguish genuine obstruction (many screens, retention loops, channel switches) from agent incompetence. Mathur's scripted crawler failed on 14–34% of sites for mundane reasons such as complex options and missing buttons.

## Fourteen priorities ordered by evidence and payoff

| Priority | Recommendation | Evidence behind it |
|---|---|---|
| 1 | **Localise through DOM element IDs** (set-of-marks numbering → `getBoundingClientRect`), with VLM pixel boxes only for canvas or image content | No verified VLM bbox accuracy for dark patterns; DPGuard is image-level only ([arXiv](https://arxiv.org/html/2501.13351v3)) |
| 2 | **Ship deterministic witnesses** for preselection, close-button size and contrast, paired-option prominence, and hidden-text legibility, and feed their outputs to the VLM as evidence | Rules 0.94 vs GPT-4o 0.49 on small close buttons; VLM preselection F1 0.12 ([arXiv](https://arxiv.org/html/2501.13351v3); [ACM DL](https://dl.acm.org/doi/10.1145/3807246.3807265)) |
| 3 | **Add a verification axis**, "claim" vs "proven deceptive" vs "ruled out", and build the timer probe first | Only 17/632 low-stock and 29/313 activity messages proven fake, against 157/393 timers ([ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)) |
| 4 | **Build J1 (purchase funnel) with the price ledger, cart diff and consent defaults before any other journey** | Hidden Costs F1 ≈0.25 from screenshots; CCPA fines target drip pricing and pre-selection ([arXiv](https://arxiv.org/html/2501.13351v3); [Outlook Business](https://www.outlookbusiness.com/corporate/ccpa-fines-9-digital-platforms-including-zepto-indigo-over-dark-patterns)) |
| 5 | **Constrain Page Agent as an auditor**: tool-level action blocks, detector-before-action on choice screens, stop conditions, 15–25 step budget | 41–70%+ agent susceptibility; prompt definitions cut only ~12% ([arXiv](https://arxiv.org/abs/2510.18113); [arXiv](https://arxiv.org/html/2512.22894)) |
| 6 | **Update the taxonomy**: add Preselection; rename Forced Registration to Forced Action; apply channel and mechanism rules; add sub-labels, `ccpa_type` and Mathur 2021 attributes | Five sources name Preselection; CCPA 1:1 mapping ([deceptive.design](https://www.deceptive.design/types); [arXiv](https://arxiv.org/html/2309.09640)) |
| 7 | **Use per-category checklists and few-shot examples, and report macro and micro F1** | Prompt optimisation added ~6 macro-F1 points ([arXiv](https://arxiv.org/html/2501.13351v3)) |
| 8 | **Put a cheap pre-filter** (DOM heuristics or a Yada-style text classifier) in front of cloud VLM calls | DPGuard's binary filter as cost control ([arXiv](https://arxiv.org/html/2501.13351v3)) |
| 9 | **Release a Pakistani dataset**: COCO master + YOLO export + `journey.json`, multilingual `text`/`lang` fields, same-site negatives, domain-level splits | No web journey, Urdu or Pakistani dataset exists ([AppRay](https://arxiv.org/html/2411.18084v1); [UIGuard Zenodo](https://zenodo.org/records/8126443)) |
| 10 | **Harvest and validate an Urdu / Roman Urdu / mixed lexicon** with spelling normalisation and OCR; fine-tune or few-shot a code-mixed classifier | Code-mixed Roman Urdu LLM F1 91.45 feasible ([arXiv](https://arxiv.org/pdf/2510.03683)) |
| 11 | **Run J3 price history around Daraz 11.11** to test inflated reference prices | The most-alleged Pakistani practice ([PriceOye](https://priceoye.pk/blog/daraz-11-11-sale-under-fire-again/)) |
| 12 | **Switch payment method in J1** and record COD or wallet surcharges | COD dominance; Flipkart's Rs 5 COD fee precedent ([ProPakistani](https://propakistani.pk/2020/11/19/pakistans-e-commerce-market-grows-despite-covid-19/); [MediaNama](https://www.medianama.com/2025/10/223-localcircles-e-commerce-platforms-dark-patterns-hidden-fees/)) |
| 13 | **Benchmark comparably**: ContextDP web (162), DPGuard web subset, Yada text; a DOM+screenshot vs screenshot-only ablation; Page Agent on TrickyArena/SusBench/RUC | No extension publishes shared-benchmark results; Page Agent never evaluated ([AidUI](https://github.com/SageSELab/AidUI); [SusBench](https://arxiv.org/abs/2510.11035)) |
| 14 | **Map every report to CCP Section 10 and CCPA categories** so findings carry a regional legal hook | CCP 2023 "clearly and prominently" duty; CCPA's 13 types ([CCP PDF](https://beta.cc.gov.pk/assets/images/guidlines/deceptive_marketing_guidelines_03_april%202023.pdf)) |

Several facts remain uncertain and should be checked against primary text before the thesis cites them: the verbatim CCPA Gazette definitions, the Gray 2024 ontology's top-level structure, the CPC sweep's 54-versus-52 steering count, DPGuard's internally inconsistent overall figures, the MAS-DPD numbers (search snippet only), ContextDP's screenshot count (501 in the README versus a smaller count in a paper summary), and the date of the Rapido fine.

## Conclusion

The field's central weakness is not model quality. It is evidence type. Two kinds of classifier have dominated: text classifiers that score 0.975 on clean strings, and VLMs that score 0.35 macro-F1 on web screenshots. Both answer "does this look like a dark pattern?". Regulators and courts ask a different question: did the price rise between steps, did the timer reset, was the box ticked before the user arrived, and was leaving harder than joining? Those answers come from ledgers, diffs, probes and step counts. DPH's real contribution is therefore an **evidence-producing detector**. It pairs each VLM verdict with a deterministic witness and a verification status, which no published extension does. Journey mode is valuable in that design not because an agent is smart, but because it lets instruments observe states that a single screenshot never contains.

The agent literature also changes what "better" means. Every capability gain in the navigator increases its exposure to the patterns it audits, so DPH's robustness has to live outside the model: in tool-level guards, detector-before-action, and the rule that agent beliefs are never evidence. That makes the thesis double as a susceptibility study of a previously unevaluated agent. Pakistan is still a blank map: no studies, no datasets, no lexicon, and a regulator whose 2023 guidance already states a "clearly and prominently" duty. A domain-split, multilingual journey dataset with verification labels would therefore be both the project's training resource and a first regional baseline that later enforcement, or E-Commerce Policy 2.0, could measure against.
