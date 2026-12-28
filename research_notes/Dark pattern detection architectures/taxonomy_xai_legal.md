# Dark Pattern Taxonomies with Operational Definitions, Detector Explainability, and Legal Mapping (2021 to Nov 2026)

Scope note: this file adds to `Dark pattern detection research/taxonomies_regulation.md` and `south_asia_context.md` and does not repeat their category lists. It covers how definitions become annotation rules, the agreement figures papers report, explainability, and the provision-level legal crosswalk. Items marked [not re-fetched] are cited from known primary URLs without a fresh fetch in this session.

## Q1. Operational, citable definitions (ontologies and regulatory texts)

### Takeaway
Gray et al. CHI 2024 is the best spine for citable definitions. It has three levels and **64** synthesized types (not 65; the "65" in the brief does not match the publication record). Low-level types are the UI-detectable ones. Meso- and high-level types are the strategies that law targets. Mathur et al. 2021 supplies the attribute vocabulary (asymmetric, covert, deceptive, information-hiding, restrictive, disparate treatment), which makes a good basis for "why is this dark" decision rules.

### Cited Findings
- Gray, Santos, Bielova & Mildner (CHI '24, DOI 10.1145/3613904.3642436) harmonise ten regulatory and academic taxonomies into a three-level ontology. It gives standardised definitions for 64 types across high, meso and low levels — [arXiv 2309.09640](https://arxiv.org/abs/2309.09640); [CHI 2024 program](https://programs.sigchi.org/chi/2024/program/content/147221); [NSF PAR full text](https://par.nsf.gov/servlets/purl/10506967)
- The 2023 CHI EA preliminary ontology says low-level patterns "may lead to opportunities for detection", while meso- and high-level patterns are strategies policy can target — [NSF PAR (2023 preliminary)](https://par.nsf.gov/servlets/purl/10407966)
- The ontology's high-level strategies are Obstruction, Sneaking, Interface Interference, Forced Action and Social Engineering. It also adds Social Engineering items such as Urgency and Scarcity at meso level [not re-fetched; check in the PAR PDF] — [deceptive.design summary](https://deceptive.design/articles/an-ontology-of-dark-patterns-knowledge-foundations-definitions-and-a-pathway-for-shared-knowledge-building)
- Mathur, Mayer & Kshirsagar (CHI 2021) set out these attributes: modifying the decision space (asymmetric, restrictive, disparate treatment, covert) and manipulating the information flow (deceptive, information hiding). They also give normative lenses: individual welfare, collective welfare, regulatory objectives and autonomy [not re-fetched] — [arXiv 2101.04843](https://arxiv.org/abs/2101.04843)
- Mathur et al. (CSCW 2019) is background: 15 types in 7 categories from a crawl of 11K shopping sites, each labelled with the attributes above — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032)
- OECD (2022), *Dark Commercial Patterns*, DSTI/CP(2021)12/FINAL, gives a working definition and categories (forced action, interface interference, nagging, obstruction, sneaking, social proof, urgency) [not re-fetched] — [OECD](https://www.oecd.org/en/publications/dark-commercial-patterns_44f5e846-en.html)
- EDPB Guidelines 03/2022, v2.0 (adopted Feb 2023), define six categories: Overloading, Skipping, Stirring, Obstructing, Fickle, Left in the dark. Each has sub-types tied to GDPR Art. 5, 7, 12 and 25 [not re-fetched] — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en)
- DSA Art. 25(1) bars online-platform providers from designing interfaces that "deceive or manipulate" users or "materially distort or impair" free and informed decisions. Art. 25(3) lists examples: giving more prominence to certain choices, repeated requests (nagging), and making cancellation harder than sign-up. Art. 25(2) excludes practices already covered by the UCPD and GDPR [not re-fetched] — [EUR-Lex Reg. 2022/2065](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)
- The UCPD Guidance (2021/C 526/01) §4.2.7 treats dark patterns under Art. 5 to 9 (misleading or aggressive practices) and the Annex I blacklist. Annex I includes No. 7 (false "only available for a very limited time") and No. 20 ("free") [not re-fetched] — [EUR-Lex 2021/C 526/01](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52021XC1229(05))
- FTC staff report (Sept 2022), *Bringing Dark Patterns to Light*, groups patterns into four themes: induce false beliefs, hide material information, unauthorised charges, and obscure or subvert privacy choices. An appendix maps them to FTC Act s.5 and ROSCA cases [not re-fetched] — [FTC](https://www.ftc.gov/reports/bringing-dark-patterns-light)
- CPRA, Cal. Civ. Code §1798.140(l), defines a dark pattern as "a user interface designed or manipulated with the substantial effect of subverting or impairing user autonomy, decision-making, or choice". Under §1798.140(h), consent obtained through dark patterns is not consent. CCPA Regs §7004 sets the symmetry-in-choice rules [not re-fetched] — [CA Leginfo §1798.140](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1798.140); [CPPA regulations](https://cppa.ca.gov/regulations/)
- India's CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (30 Nov 2023) list 13 patterns in Annexure 1, each with a definition and worked illustrations. The 13 are false urgency, basket sneaking, confirm shaming, forced action, subscription trap, interface interference, bait and switch, drip pricing, disguised advertisement, nagging, trick question, SaaS billing and rogue malware. The worked illustrations are the closest thing to official annotation examples [see earlier notes] — [Gazette PDF via DoCA](https://consumeraffairs.nic.in/sites/default/files/file-uploads/latestnews/Draft%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns%202023.pdf)
- Pakistan has no dark-pattern-specific instrument. Earlier notes cover provincial consumer protection Acts (for example the Punjab Consumer Protection Act 2005 on false or misleading representations), the Competition Act 2010 s.10 (deceptive marketing) and the unenacted Personal Data Protection Bill — [see south_asia_context.md §2](../Dark%20pattern%20detection%20research/south_asia_context.md)

### Inferences
- A detection project can anchor each label to a Gray 2024 low-level type ID (to cite the definition) and a Mathur 2021 attribute (to say why it is dark). It can then add a pointer to a provision in India CCPA Annexure 1, DSA Art. 25 or UCPD, or to the FTC theme.
- For a South Asian deployment, India CCPA Annexure 1 is the most directly usable legal anchor. Its illustrations can be turned into positive and negative examples for annotators.

### Gaps
- The exact per-level counts in Gray 2024 (how many sit at the low level) were not verified from the full text.
- In this pass I found no Pakistani regulator guidance that names dark patterns.

## Q2. Operationalising definitions for annotation: decision rules, agreement, confusable pairs

### Takeaway
Reported agreement ranges widely. Kappa reaches about 0.8 to 0.9 when categories are visually concrete and disagreements are adjudicated. It drops to about 0.1 to 0.4 when categories are subjective or imbalanced. Graded labels (none, possible, confirmed) plus adjudication is the common practice. Few papers publish explicit tie-break rules for confusable pairs, so a project has to write its own.

### Cited Findings
- Bollinger et al. graded cookie-banner labels as none, possible or confirmed because two reviewers disagreed on presence. Nagging and sneaking had almost no confirmed cases. The title states the paper's thesis: automated detection is hard to do well — [arXiv 2204.11836](https://arxiv.org/pdf/2204.11836)
- A 2026 web-agent deceptive-interface dataset used three annotators, majority vote and expert adjudication. It reports Cohen's kappa of 0.89 for pattern type and 0.84 for category, and mean bounding-box IoU of 0.91 — [arXiv 2605.09497](https://arxiv.org/pdf/2605.09497)
- An LLM co-creativity dark-pattern study had three annotators label 24 outputs. Mean Fleiss' kappa was 0.387. Sycophancy scored 0.111 despite frequent flags, which the authors attribute to label imbalance inflating chance agreement — [arXiv 2604.04735](https://arxiv.org/pdf/2604.04735)
- DarkBench reports overall human agreement of kappa 0.75, with low kappa on some categories — [arXiv 2503.10728](https://arxiv.org/pdf/2503.10728)
- An AI conversation watchdog study reports kappa of 0.78 for presence and 0.77 for category — [arXiv 2608.21841](https://arxiv.org/pdf/2608.21841)
- Background: Mathur 2019 found candidate segments by clustering, and the authors then labelled them manually by consensus, with no kappa reported [not re-fetched] — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032)
- The EDPB guidelines show that one interface element can carry several categories (for example Overloading together with Stirring). Multi-label annotation is therefore normal in the regulatory framing [not re-fetched] — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en)

### Inferences (proposed decision rules for confusable pairs; derived, not sourced)
- **Scarcity vs urgency:** use scarcity when the claim is about limited quantity or stock ("only 3 left"). Use urgency when it is about limited time (a countdown, "ends tonight"). Text with both gets both labels. The Gray 2024 meso level keeps them separate.
- **Forced continuity vs subscription trap:** use forced continuity when a free trial converts to paid without salient notice. Use subscription trap (India CCPA) or roach motel / hard-to-cancel (DSA Art. 25(3)(c)) when cancelling is harder than signing up. The trigger to check is conversion versus exit.
- **False hierarchy vs visual interference:** use false hierarchy when the options differ in visual prominence (button size, colour, contrast). Use interface interference / visual interference as the broader parent that also covers hidden text and disguised elements. Label the child label when it applies.
- Report per-class kappa and prevalence alongside kappa, or use Gwet's AC1, because of the imbalance effect seen in arXiv 2604.04735.

### Gaps
- I found no peer-reviewed study that reports agreement for e-commerce dark-pattern categories specifically on the Gray 2024 ontology.

## Q3. Explainability in dark-pattern detectors

### Takeaway
Most explanation work is post-hoc token attribution (LIME, SHAP) on text classifiers, or localisation boxes plus rule evidence in UI detectors. No source located here shows that these explanations are faithful or useful to end users for dark patterns specifically.

### Cited Findings
- Yada, Matsumoto, Kido & Yamana ("Why is the User Interface a Dark Pattern?", IEEE BigData 2022) trained BERT on a text dataset of e-commerce dark patterns. They applied LIME and SHAP and extracted the terms that drive predictions. The abstract gives no quantitative faithfulness evaluation — [arXiv 2401.04119](https://arxiv.org/abs/2401.04119)
- UIGuard (Chen et al., UIST 2023) is knowledge-driven: computer vision plus NLP pattern matching over screenshots, covering 17 mobile types. It reports P/R/F1 of 0.82/0.77/0.79. In a 58-participant user study it increased users' knowledge of dark patterns, so its explanation-by-rule has some user-study evidence — [arXiv 2308.05898](https://arxiv.org/abs/2308.05898)
- AidUI (Mansur et al., ICSE 2023) classifies and localises 10 patterns on the ContextDP dataset (301 instances). It reports overall P/R/F1 of 0.66/0.67/0.65, and F1 above 0.82 on a reliable subset. Its bounding-box localisation acts as a visual explanation — [ICSE listing](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces); [arXiv 2303.06782](https://ar5iv.labs.arxiv.org/html/2303.06782)
- E-commerce detection with an explanation component — [arXiv 2406.01608](https://arxiv.org/pdf/2406.01608)

### Inferences
- **Pitfall 1:** LIME and SHAP on text highlight lexical cues such as "only", "left" and "hurry". This can hide the real issue, for example whether a scarcity claim is false. Truthfulness needs evidence across time, such as price or stock watch, and an attribution map cannot supply it.
- **Pitfall 2:** rule-based or LLM rationales can be plausible but not faithful. Test them by deleting or perturbing the cited evidence and checking whether the prediction flips.
- **A practical explanation format:** the matched low-level type with its Gray 2024 definition, the evidence (DOM node, screenshot box or text span), the Mathur attribute, and the legal provision.

### Gaps
- I located no Grad-CAM study specific to dark patterns. I also found no human evaluation of explanation quality for dark-pattern detectors beyond the UIGuard knowledge study.

## Q4. Legal mapping per pattern and automated compliance

### Takeaway
Cookie banners under GDPR and ePrivacy are the most mature automated-compliance setting. Tools in this space check symmetric reject options, colour diversion, pre-consent cookies and revocation. E-commerce patterns map most directly to India CCPA Annexure 1, DSA Art. 25 and UCPD Annex I.

### Cited Findings
- Cookiescanner (2023) detects consent notices and checks for a decline option and for colour diversion, on a sample of the Tranco top 10K. It finds detecting a decline option hard on dynamic sites. It released code and 1,000 annotated sites — [arXiv 2309.06196](https://ar5iv.labs.arxiv.org/html/2309.06196)
- Bouhoula et al. (USENIX Security 2024) present an ML-driven, CMP-agnostic crawler that interacts with cookie notices on about 97K sites. They describe it as the first large-scale general analysis of cookie-notice compliance — [USENIX](https://usenix.org/system/files/usenixsecurity24-bouhoula.pdf)
- UMBRA (2026 preprint) detects nine newly evolved banner patterns (DP11 to DP19) covering disclosure, revocation and legal ambiguity. It reports 99% accuracy on its annotated ground truth. Across 14K sites it finds obstructed revocation and cookies set before or despite rejection — [arXiv 2603.21515](https://arxiv.org/pdf/2603.21515)
- Provision anchors: DSA Art. 25 — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2022/2065/oj); UCPD Guidance — [EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52021XC1229(05)); CPRA §1798.140(l) — [Leginfo](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1798.140); FTC report — [FTC](https://www.ftc.gov/reports/bringing-dark-patterns-light)

### Inferences (indicative crosswalk; provision references from the texts above, not re-verified clause by clause)
| Pattern | India CCPA 2023 | EU | US |
|---|---|---|---|
| False urgency / countdown | False urgency | UCPD Annex I No. 7 | FTC "false beliefs" |
| Fake scarcity / low stock | False urgency (illustrations) | UCPD Art. 6 | FTC s.5 |
| Basket sneaking / pre-ticked add-on | Basket sneaking | Consumer Rights Directive Art. 22 | ROSCA, FTC |
| Drip pricing / hidden fees | Drip pricing | UCPD Art. 6/7 | FTC junk-fees rule (live-event and lodging scope) |
| Confirmshaming | Confirm shaming | DSA Art. 25 | CPRA §7004 |
| Hard to cancel | Subscription trap | DSA Art. 25(3)(c) | ROSCA; the FTC Click-to-Cancel rule was vacated in 2025 (earlier notes) |
| False hierarchy / interference | Interface interference | DSA Art. 25(3)(a); EDPB "Stirring" | CPRA §7004 |
| Disguised ads | Disguised advertisement | UCPD Annex I No. 11 | FTC endorsement guides |
| Nagging | Nagging | DSA Art. 25(3)(b) | — |

### Gaps
- No source here does automated legal compliance mapping for e-commerce, beyond cookie banners and regulator sweeps.
- The Pakistan mapping remains general (deceptive marketing and misrepresentation provisions only).
