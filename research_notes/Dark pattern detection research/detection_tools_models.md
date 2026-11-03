# Automated Dark-Pattern Detection Systems, Tools and Models (2019–2026)

Verification legend: **[V]** = verified this session against a primary page (arXiv abstract/HTML, GitHub, store listing). **[S]** = seen only in search-result snippets, not opened. **[U]** = from background knowledge, NOT re-verified this session; treat as unverified until checked. Metrics come from each paper's own dataset and protocol, so they are not directly comparable across rows.

---

## Q1. Web crawlers, text classifiers and browser extensions (Mathur 2019, Yada 2022, Kaggle/transformer classifiers, extensions such as Insite / Dark Pattern Detector / Dapde / Fair Patterns, ContextDP, DPGuard, "AutoBot"/"Tricky UI")

### Takeaway
Web detection began as text-only (Mathur et al.'s 2019 crawler plus clustering, then Yada et al.'s 2022 RoBERTa classifier at 0.975 accuracy on Mathur-derived text). Most "Dark Pattern Detector" browser extensions are hackathon or student projects that run text classifiers (TinyBERT, scikit-learn, XGBoost) or send page text to a general LLM. None reports a peer-reviewed benchmark. Of the names in the brief: ContextDP is a real dataset (from AidUI) and DPGuard is a real WWW 2025 system. I found no evidence of a tool called "AutoBot" or "Tricky UI detection"; the closest real item is "TrickyArena" (Ersoy et al., IEEE S&P 2026), which is an agent test-bed, not a detector.

### Cited Findings
**Mathur et al. 2019, "Dark Patterns at Scale" (CSCW 2019)**
- Crawl scope: 11,286 English shopping sites, taken from the 361,102 most-visited websites by Alexa rank. The crawl produced 1,818 dark-pattern text instances, the seed for later text datasets [V, via Yada]. — [Yada et al. arXiv 2211.06543](https://arxiv.org/pdf/2211.06543)
- Method [U]: Selenium/OpenWPM crawler that simulated product-page → add-to-cart → checkout. Pages were split into meaningful text segments, segments were embedded (bag-of-words + PCA), and they were clustered with HDBSCAN, followed by manual labelling of clusters. The study reports 15 types in 7 categories found on 183 sites (about 11%) and 22 third-party providers selling "dark pattern" scripts. Code and data were released at github.com/aruneshmathur/dark-patterns. Limitations: text-only, English only, misses visual/interface-interference patterns, needs manual cluster labelling. — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032) [U, URL not opened this session]

**Yada et al. 2022, "Dark patterns in e-commerce: a dataset and its baseline evaluations" (IEEE BigData 2022 workshop)**
- Correction to the brief: the dataset is **English, not Japanese**. It takes Mathur's 1,818 dark-pattern texts and adds negative (non-DP) texts from the same sites. — [arXiv 2211.06543](https://arxiv.org/pdf/2211.06543) [V-snippet]
- Baselines: BERT, RoBERTa, ALBERT and XLNet, tested with 5-fold CV. Best accuracy was **0.975 (RoBERTa-large)**; BERT-large reached 0.965 and RoBERTa-base 0.966. — [GitHub yamanalab/ec-darkpattern](https://github.com/yamanalab/ec-darkpattern) [S]
- Code and TSV dataset are public. — [yamanalab/ec-darkpattern](https://github.com/yamanalab/ec-darkpattern) [S]
- Follow-up from the same group: "Why is the User Interface a Dark Pattern? Explainable Auto-Detection and its Analysis" applies BERT with LIME/SHAP to show which tokens drive predictions. — [arXiv 2401.04119](https://arxiv.org/pdf/2401.04119) [S]; [yamanalab/why-darkpattern](https://github.com/yamanalab/why-darkpattern) [S]
- Limitation (inference from dataset construction): the negatives come from the same pages, and the positives are short, formulaic strings ("Only 2 left!"). High accuracy therefore reflects lexical cues and may not transfer to legitimate urgency or discount text.

**Other text and LLM web classifiers**
- Ramteke et al. 2024, "Detecting Deceptive Dark Patterns in E-commerce Platforms" (arXiv preprint, cs.IR): web scraping plus fine-tuned BERT plus "generative capabilities". The abstract gives no dataset or metrics and no code link. — [arXiv 2406.01608](https://arxiv.org/abs/2406.01608) [V]
- Kaggle "dark-patterns" notebooks: I did not locate a specific, citable Kaggle notebook in this session (see Gaps). The GitHub topic pages list many similar classifiers. — [GitHub topic dark-patterns](https://github.com/topics/dark-patterns), [dark-pattern-detection](https://github.com/topics/dark-pattern-detection) [S]

**Browser extensions (existence verified via listings or repos, none peer-reviewed)**
- **Insite** (YernintiRevathi): Chrome extension with a two-stage scikit-learn classifier (is it a dark pattern? which type?) and a real-time "Transparency Score". Won 1st place at the Sankalp Hackathon. — [GitHub](https://github.com/YernintiRevathi/insite-dark-ux-detector) [S]
- **Dark Pattern Detector (Chrome Web Store)**: sends page text to an external server running a fine-tuned TinyBERT model. — [Chrome Web Store](https://chromewebstore.google.com/detail/dark-pattern-detector/hflbnjnhcpbgljocmpfgpfgjgmjpjdhj?hl=en) [S]
- **Dark Pattern Detector (Firefox, by "sreenath")**: RAG plus LLM reasoning. — [AMO listing](https://addons.mozilla.org/en-US/firefox/addon/dark-pattern-detector/) [S]
- **Dark-Patterns-Detector (rudrkadam)**: Chromium extension that sends page content to Gemini to highlight dark patterns; a PICT capstone project. — [GitHub](https://github.com/rudrkadam/Dark-Patterns-Detector) [S]
- **ecommerce-dark-pattern (ManasMadan)**: Chrome extension flagging hidden checkout costs, fake urgency and fabricated reviews. — [GitHub](https://github.com/ManasMadan/ecommerce-dark-pattern) [S]
- **Deceptive Pattern Detector (UC Berkeley iSchool, 2026 project)**: MiniLM embeddings run in the browser as a first-stage filter, then per-pattern XGBoost classifiers on a server; 8 classes. Raw page content does not leave the browser. — [Berkeley iSchool](https://www.ischool.berkeley.edu/projects/2026/deceptive-pattern-detector) [S]
- A USPTO patent titled "Dark pattern detection and mitigation" (No. 12542796) exists. I did not read its claims. — [USPTO PDF](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12542796) [S]
- **Dapde** (Dark Pattern Detection Project, Germany) and **Fair Patterns / Amurabi**: not found in this session's searches. Background knowledge [U]: Dapde is an interdisciplinary legal/HCI project, and Amurabi markets "Fairpatterns" with an AI detection offering. Neither has a verified technical paper or metrics here.
- **"Hadi / DarkPatternDetector"**: no specific item found; unverified.

**ContextDP and DPGuard (both exist, details in Q2/Q3)**
- **ContextDP** is the dataset released with AidUI (ICSE 2023). Counts differ by version: 175 mobile + 83 web screenshots with 301 DP instances, or 501 screenshots with 301 DP and 243 non-DP instances in another version. — [AidUI arXiv 2303.06782](https://www.arxiv.org/pdf/2303.06782) [S]; [ar5iv](https://ar5iv.labs.arxiv.org/html/2303.06782) [S]
- **DPGuard** (Shi et al., WWW 2025): MLLM-based detection for both web and mobile. — [arXiv 2501.13351](https://arxiv.org/abs/2501.13351) [V]
- **"AutoBot" / "Tricky UI detection"**: no such papers found. "TrickyArena" is the dark-pattern test environment in Ersoy et al. (Q4). — [arXiv 2510.18113](https://arxiv.org/abs/2510.18113) [V]

### Inferences
- Text-only web detectors work well on "text-carrying" patterns (fake scarcity, urgency, confirmshaming, social proof). They cannot see interface interference (visual prominence, preselected checkboxes, disguised ads, tiny close buttons), which is where screenshot plus DOM methods add value.
- No extension in the ecosystem publishes an evaluation on a shared benchmark. An FYP that reports precision/recall/F1 on ContextDP, DPGuard's dataset or Yada's text set would stand out.

### Gaps
- Mathur 2019 internal details (15 types / 7 categories / 183 sites / clustering pipeline) are from background knowledge and the arXiv page was not opened.
- No specific Kaggle notebook on "detecting dark patterns using generative/transformer models" was verified.
- Dapde and Fair Patterns/Amurabi have no verified technical detail or metrics.
- I found no evidence of a Japanese-language Yada dataset; the brief's "Japanese" label appears to be a mix-up.

---

## Q2. Mobile/UI detectors (AidUI, UIGuard, AppRay, Di Geronimo CHI 2020, video-based)

### Takeaway
Pre-LLM mobile detection was rule/knowledge-driven computer vision plus NLP. AidUI (ICSE 2023) reaches about 0.65 F1 with localization; UIGuard (UIST 2023, not FSE) reaches 0.79 micro-F1 across 17 types. AppRay (TOSEM 2026) extends detection to app-level, multi-screen ("inter-page") patterns using LLM-guided exploration, reaching 0.85–0.89 F1. Di Geronimo et al. CHI 2020 is a manual study, not an automated detector.

### Cited Findings
**AidUI: Mansur, Salma, Awofisayo, Chen, Moran (ICSE 2023)**
- Input: mobile **and web** screenshots. Method: computer vision (UI element detection, color/size analysis) plus NLP (text pattern matching) to recognize visual and textual cues. It **detects and localizes** 10 DP categories. — [arXiv 2303.06782](https://www.arxiv.org/pdf/2303.06782) [S]; [ICSE 2023 page](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces) [S]
- Metrics: overall **precision 0.66, recall 0.67, F1 0.65**. A subset of patterns is detected reliably at F1 above 0.82. — [deepai summary of arXiv](https://deepai.org/publication/aidui-toward-automated-recognition-of-dark-patterns-in-user-interfaces) [S]
- Dataset: ContextDP (see Q1). — [ar5iv 2303.06782](https://ar5iv.labs.arxiv.org/html/2303.06782) [S]
- Localization IoU value: not confirmed (snippet cut off).

**UIGuard: Jieshan Chen, Jiamou Sun, Sidong Feng, Zhenchang Xing, Qinghua Lu, Xiwei Xu, Chunyang Chen. "Unveiling the Tricks: Automated Detection of Dark Patterns in Mobile Applications" (UIST 2023)**
- Correction to the brief: the venue is **UIST 2023, not FSE**. — [ResearchGate](https://www.researchgate.net/publication/375063043_Unveiling_the_Tricks_Automated_Detection_of_Dark_Patterns_in_Mobile_Applications) [S]; [arXiv 2308.05898](https://arxiv.org/pdf/2308.05898) [S]
- Method: knowledge-driven pipeline. Computer vision extracts UI element properties, NLP pattern-matches text, and rules map these to a taxonomy of **17 DP types**. — [deceptive.design summary](https://deceptive.design/articles/unveiling-the-tricks-automated-detection-of-dark-patterns-in-mobile-applications/) [S]
- Dataset: **4,999 benign + 1,353 malicious UIs**. Metrics: **micro precision 0.82, recall 0.77, F1 0.79**. — [arXiv 2308.05898](https://arxiv.org/pdf/2308.05898) [S]
- Benign UIs wrongly flagged as malicious: UIGuard 6%, AidUI 14%, AppRay 12% (reported in the AppRay-related comparison). — [AppRay arXiv 2411.18084](https://arxiv.org/html/2411.18084) [S]

**AppRay: Jieshan Chen, Zhen Wang, Jiamou Sun, Zhenchang Xing, Qinghua Lu, Qing Huang, Xiwei Xu, Liming Zhu. "From Exploration to Revelation: App-Level Context-Aware Deceptive Pattern Detection" (TOSEM 2026)**
- Two stages. (1) LLM-guided, task-oriented exploration plus random exploration to reach diverse UI states. (2) A contrastive-learning multi-label classifier plus a rule-based refiner that detects **intra-page and inter-page** (multi-screen) patterns. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- Datasets: AppRay-Tainted-UIs and AppRay-Benign-UIs. 2,185 DP instances (149 intra-page) across 16 types; 876 deceptive and 871 benign UIs. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- Metrics: **macro/micro P 0.92/0.85, R 0.86/0.88, F1 0.89/0.85**. The authors claim 27.14%–1200% improvement over prior methods. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- Stated motivation: prior automated methods are limited to intra-page patterns and rely on manual app exploration. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]

**Di Geronimo, Braz, Fregnan, Palomba, Bacchelli. "UI Dark Patterns and Where to Find Them" (CHI 2020)** [U]
- Manual analysis of 240 popular Android apps: 95% contained at least one DP, about 7.4 on average. An online experiment found most users fail to recognize them. **Not an automated tool**; its taxonomy is reused by AidUI and UIGuard. — [ACM DL DOI 10.1145/3313831.3376600](https://doi.org/10.1145/3313831.3376600) [U, not opened this session]

### Inferences
- Rule-based CV+NLP (UIGuard) beats general MLLMs on geometric patterns such as Small Close Button: DPGuard's GPT-4o-based pipeline scored 0.49 F1 against UIGuard's 0.94 on that category (see Q3). Hand-coded geometric checks remain valuable alongside VLMs.
- AppRay's inter-page focus confirms that multi-step navigation (exploration plus cross-screen reasoning) is needed for patterns such as hidden costs at checkout, roach-motel cancellation and nagging.

### Gaps
- No specific "video-based dark pattern detection" paper was found in this session. Temporal patterns (auto-play, countdown timers, nagging) are noted as failure modes for static-screenshot VLMs (Q3), but I could not verify a dedicated video-based detector.
- AidUI's localization IoU and code licence were not confirmed. UIGuard code availability was not confirmed.

---

## Q3. LLM/VLM-era detection (2023–2026): zero-shot vs prompt-optimised, localization, cost, benchmarks; DarkBench distinction

### Takeaway
The leading peer-reviewed MLLM detector is **DPGuard** (WWW 2025): a ResNet101 binary filter feeds GPT-4o with an evolutionary-optimised prompt. It beats AidUI and UIGuard on micro-F1 (mobile 0.73, web 0.50), but **macro-F1 stays low (0.34–0.44)**, and it classifies at image level with **no bounding boxes**. Other VLM work (DeceptiLens, MAS-DPD) uses GPT-4o with chain-of-thought/RAG or multi-agent setups. These still fail on preselection/checkbox state and temporal patterns. DarkBench is a different concept: manipulative behaviour in chatbot outputs, not UI detection.

### Cited Findings
**DPGuard: Zewei Shi, Ruoxi Sun, Jieshan Chen, Jiamou Sun, Minhui Xue, Yansong Gao, Feng Liu, Xingliang Yuan. "50 Shades of Deceptive Patterns: A Unified Taxonomy, Multimodal Detection, and Security Implications" (The Web Conference / WWW 2025, DOI 10.1145/3696410.3714593)**
- Dataset: 6,725 UI images (3,348 deceptive, 3,377 benign) with 10,421 DP instances (7,184 mobile, 3,237 web). Sources: UIGuard, AidUI and LLE datasets, WebUI, and new crawls (2017–2024). Covers 21 categories / 33 use cases; Sneak into Basket and Tricked Questions were dropped from DPGuard evaluation. — [arXiv HTML 2501.13351v3](https://arxiv.org/html/2501.13351v3) [V]
- Pipeline: a fine-tuned **ResNet101 binary filter** (DP class P 0.864 / R 0.884 / F1 0.877) sends only flagged images to a commercial MLLM (**GPT-4o** in the experiments), which names the categories. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Prompting: images cannot be fine-tuned into commercial MLLMs, so the authors adapt **PromptBreeder** (evolutionary prompt mutation). The MLLM paraphrases, adds or deletes checks. A sentence-transformer similarity filter (0.2) keeps mutations close; a queue of 15 prompts is scored by BCE on 100 balanced samples; 25 rounds with early stopping. The final prompt asks the model to inspect colours, text, information visibility and CTA design. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Gain from prompt mutation vs a fixed prompt (3,490 DP images): micro-F1 0.525 vs 0.501, **macro-F1 0.413 vs 0.352**. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Head-to-head F1 (Table 6). Mobile micro: UIGuard 0.667, AidUI 0.589, **DPGuard 0.732**. Mobile macro: 0.285 / 0.088 / **0.439**. Web micro: AidUI 0.323, **DPGuard 0.499**. Web macro: 0.072 / **0.345**. UIGuard has no web result. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- **Internal inconsistency**: the text reports overall micro P/R/F1 of 0.633/0.693/0.661, which does not match Table 6. Treat the figures as approximate. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Weak categories (F1). Mobile: Watch-Ads-to-Unlock 0.00, Price-Comparison-Prevention 0.00, **Small Close Button 0.49 (UIGuard 0.94)**, Privacy Zuckering 0.41 (UIGuard 0.74), **Hidden Costs 0.27**, Hidden Information 0.42. Web: Pay-to-Avoid-Ads 0.14, Price-Comparison-Prevention 0.24, Hidden Costs 0.25. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- No chain-of-thought, OCR, element detection or **bounding boxes**. Cost is acknowledged as high (multimodal queries cost more than text, mitigated by the binary filter), but no $/latency figures are reported. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- In-the-wild scan of 2,000 apps/sites: 23.61% of mobile screenshots and 47.27% of website screenshots contain at least one DP (DPGuard's own detections, only partly hand-checked). — [arXiv 2501.13351](https://arxiv.org/abs/2501.13351) [V]
- Code: [github.com/GalaxyHBXY/DPGuard](https://github.com/GalaxyHBXY/DPGuard) (licence not checked). Paper licence CC BY 4.0. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]

**DeceptiLens: Emre Kocyigit et al. (ACM FAccT 2025, published 23 June 2025)**
- **GPT-4o + chain-of-thought + RAG** over a deceptive-pattern knowledge base. Detections are evaluated against expert judgements, and the model's reasoning is assessed for clarity and verifiability. Two datasets released: expert-labelled UIs and AI-generated explanations. — [ORBilu record](https://orbilu.uni.lu/handle/10993/65940) [S]; [PDF](https://orbilu.uni.lu/bitstream/10993/65940/1/ACM%20FAcCT%202025%20-%20Emre%20Kocyigit.pdf) [S; fetch failed with a TLS error]
- F1/classification-rate values exist in the paper (section around p.36) but were **not retrieved**.

**MAS-DPD: "Multi-Agent System for Dark Pattern Detection Using Large Vision-Language Models" (ACM, 2025/26)** [S]
- Multi-agent LVLM system for **zero-shot** detection from UI screenshots, evaluated on **ContextDP web subset (162 screenshots, 7 types)**. Reported failures: **Bad Defaults/Preselection F1 0.12 (8% recall)** and **Auto-Play F1 0**, attributed to LVLMs struggling with checkbox states and temporal cues in static images. — [ACM DL 10.1145/3807246.3807265](https://dl.acm.org/doi/10.1145/3807246.3807265) [S, snippet only; authors/venue not confirmed]

**DPDGPT** [S]: a Zenodo record (v2, 17 Mar 2025) lists a "ContextRico-DP" set of 1,609 UI screenshots (85 web). Method, metrics and paper are unconfirmed. — [Zenodo 15036779](https://zenodo.org/records/15036779)

**"Don't Detect, Just Correct: Can LLMs Defuse Deceptive Patterns Directly?" (RWTH Aachen HCI, 2025)** [S]: an alternative paradigm where an LLM rewrites/neutralises the UI instead of classifying it. Details not retrieved. — [RWTH project page](https://hci.rwth-aachen.de/dont-detect); [deceptive.design](https://deceptive.design/articles/don-t-detect-just-correct-can-llms-defuse-deceptive-patterns-directly-)

**Surveys**: "A Comprehensive Study on Dark Patterns" (arXiv 2412.09147) notes that CV-integrated deep learning and LLM-context methods are emerging. — [arXiv 2412.09147](https://arxiv.org/pdf/2412.09147) [S]

**DarkBench (different concept)**: Kran et al., ICLR 2025. 660 prompts across 6 categories (brand bias, user retention, sycophancy, anthropomorphism, harmful generation, sneaking) that measure manipulative behaviour **in LLM chat outputs**. It is not a UI/web detection benchmark. — [arXiv 2503.10728](https://arxiv.org/abs/2503.10728) [S]

### Inferences
- Zero-shot GPT-4o-class models do well on high-frequency, text-heavy categories (micro-F1 rises), but long-tail categories collapse (low macro-F1). Prompt optimisation helps macro-F1 by about 6 points. Category-specific few-shot examples or per-category checklists are the cheapest lever.
- No peer-reviewed study verified here reports **VLM bounding-box accuracy** for dark patterns. DPGuard is image-level, and AidUI does localization with classic CV. Localization in a VLM pipeline is best anchored to DOM elements (element IDs → `getBoundingClientRect`) rather than trusting model-generated pixel coordinates.
- A binary pre-filter (cheap CNN or text classifier) before the expensive VLM call is an established cost-control pattern (DPGuard).

### Gaps
- No verified head-to-head benchmark of GPT-4o vs Gemini vs Claude vs Qwen-VL for dark-pattern screenshots.
- No verified $/page or latency numbers for VLM dark-pattern detection.
- DeceptiLens F1 values and MAS-DPD authors/metrics beyond the snippet were not retrieved. arXiv 2411.03108 surfaced in a search but its content is unknown.

---

## Q4. Agents and dark patterns (susceptibility studies and agent-based multi-step auditing)

### Takeaway
A 2025–2026 cluster of papers shows LLM web/GUI agents are **highly susceptible** to dark patterns: 41% average with a single pattern (Ersoy, S&P 2026); over 70% vs 31% for humans (DECEPTICON). Susceptibility *rises* with model size and reasoning, and prompt or guardrail defences do not reliably help. Agent-based *detection* is emerging: AppRay uses LLM-guided app exploration, and DUDE (ACL 2026) trains agents to resist.

### Cited Findings
- **Ersoy, Lee, Shreekumar, Arunasalam, Ibrahim, Bianchi, Celik**, "Investigating the Impact of Dark Patterns on LLM-Based Web Agents" (**IEEE S&P 2026**; arXiv Oct 2025). Builds **LiteAgent** (runs agents, logs actions, records screens) and **TrickyArena** (e-commerce, streaming and news web apps with toggleable dark patterns). Tests 6 generalist web agents on 3 LLMs. With a single DP, agents were susceptible **41% of the time on average**; visual or HTML attribute changes and stacking multiple DPs change susceptibility. — [arXiv 2510.18113](https://arxiv.org/abs/2510.18113) [V]. Snippets suggest obstruction and social-engineering patterns were most effective [S, unverified].
- **Tang, Chen, Li, … Toby Jia-Jun Li**, "Dark Patterns Meet GUI Agents: LLM Agent Susceptibility to Manipulative Interfaces and the Role of Human Oversight" (arXiv Sep 2025, cs.HC). 16 DP types. Agents often fail to recognize DPs, and even when they do, they **prioritize task completion over protective action**. Humans fail through habit and cognitive shortcuts; agents through "procedural blind spots". Human oversight improves avoidance but adds attentional tunnelling and cognitive load. Recommends transparency, adjustable autonomy and oversight. — [arXiv 2509.10723](https://arxiv.org/abs/2509.10723) [V]
- **Guo, Yuan, Zhong, Wolfe, … Hiniker**, "SusBench" (**IUI 2026**). Online benchmark that injects DPs into **55 live websites** via code injection, with 9 DP types and 313 tasks. Most of 29 human participants did not notice the injections. Five computer-use agents tested. Humans and agents were both most susceptible to **Preselection, Trick Wording and Hidden Information**, and resilient to overt patterns. — [arXiv 2510.11035](https://arxiv.org/abs/2510.11035) [V]
- **Cuvin, Zhu, Yang**, "DECEPTICON: How Dark Patterns Manipulate Web Agents" (arXiv Dec 2025 / Feb 2026). 700 tasks (600 generated + 100 real-world). DPs steered agents to malicious outcomes in **over 70%** of tasks vs a **31% human average**. Effectiveness **increases with model size and test-time reasoning**. In-context prompting and guardrail models did **not consistently** reduce attack success. — [arXiv 2512.22894](https://arxiv.org/abs/2512.22894) [V]
- **Zhang, Hua, Wei, Wang, Chen**, "Don't Click That: Teaching Web Agents to Resist Deceptive Interfaces" (**ACL 2026 Main**). **DUDE** (Deceptive UI Detector & Evaluator) uses hybrid-reward learning with asymmetric penalties plus experience summarization, and introduces the **RUC (Real UI Clickboxes)** benchmark of 1,407 scenarios across 4 domains. Reduces deception susceptibility by **53.8%** while maintaining task performance. — [arXiv 2605.09497](https://arxiv.org/abs/2605.09497) [V]
- **Agent-driven auditing**: AppRay's LLM-guided task-oriented exploration discovers inter-page DPs in mobile apps (Q2). — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]. Mathur 2019's crawler scripted the product → cart → checkout path (Q1) [U].

### Inferences
- An agent that navigates multi-page flows **on behalf of the detector** is itself a target. If DPH's Page Agent is told to "complete checkout" it may accept preselected add-ons or click "Accept all". The agent should be framed as an **auditor** ("explore and report, never commit irreversible actions") with hard guards: no purchase/submit, no unticking/ticking without logging.
- SusBench's finding that Preselection, Trick Wording and Hidden Information fool both humans and agents marks these as the highest-value categories for a DOM-aware detector. DOM state (`checked`, `aria-checked`, hidden elements, CSS opacity/size) exposes exactly what screenshots hide.

### Gaps
- No verified published system does end-to-end **subscription-cancellation (roach motel) auditing** with an agent. Regulator sweeps exist (e.g., FTC/ICPEN) but were not researched here.
- Model names tested in Ersoy, SusBench and DECEPTICON were not visible on the abstract pages.

---

## Q5. Consent-banner tooling (Consent-O-Matic, CookieBlock, Priv-Accept, banner crawlers)

### Takeaway
Consent tooling is the most mature automated "dark pattern" niche. Tools detect banners with keyword/CMP rules (BannerClick above 99% accuracy), auto-answer them (Consent-O-Matic, Priv-Accept), classify cookie purposes with ML and enforce choices (CookieBlock), and measure violations at scale. Pure dark-pattern classifiers on banners (Soe et al.) remain weak.

### Cited Findings
- **BannerClick** (Rasaii et al., IMC 2023): finds banners, including inside iframes, by scanning elements for a curated word corpus. Over 99% banner-detection accuracy with very low FP/FN; can click accept/reject; a modified version measured cookiewall prevalence. — [BannerClick paper PDF](https://bannerclick.github.io/rasaii2023cookiewall.pdf) [S]
- **CookieBlock** (Bollinger, Kubicek, Cotrini, Basin; USENIX Security 2022): extension that uses ML to predict each cookie's purpose and enforces the user's consent client-side. Its OpenWPM-based crawler scanned 6M Tranco domains and found about 37.5k with a confirmed CMP. Potential violations of 8 types were detected on about 95% of sites. — [CNIL LINC slides (Kubicek)](https://linc.cnil.fr/sites/linc/files/2023-07/panel_3_pres._3_kubicek.pdf) [S]; [Cookieverse arXiv 2302.05353](https://arxiv.org/pdf/2302.05353) [S]
- **Priv-Accept** (Jha et al., 2021/22): automatically accepts cookie banners so crawlers see the post-consent state. — [Cookieverse arXiv 2302.05353](https://arxiv.org/pdf/2302.05353) [S]
- **Soe, Santos, Slavkovik 2022**: classifier trained on cookie banners from 300 news sites to detect DPs. The authors call accuracy "promising" with "a lot of room for improvement" and discuss why automated detection is hard. — [deceptive.design summary](https://deceptive.design/articles/automated-detection-of-dark-patterns-in-cookie-banners-how-to-do-it-poorly-and-why-it-is-hard-to-do-it-any-other-way) [S]
- **Consent-O-Matic** (Aarhus University; Nouwens et al., "Dark Patterns after the GDPR", CHI 2020) [U]: rule-based extension with per-CMP selectors that auto-fills consent according to user preferences. The CHI 2020 scrape of the top-5 CMPs on 10k UK sites reported only about 11.8% meeting minimal GDPR requirements. — [GitHub cavi-au/Consent-O-Matic](https://github.com/cavi-au/Consent-O-Matic) [U]; [arXiv 2001.02479](https://arxiv.org/abs/2001.02479) [U]
- CookieEnforcer (related) assumes honest consent implementation and works only on English sites. — [Google Slides deck](https://docs.google.com/presentation/d/1BMfN6rdAVIxt_EUs5lqikqY84tpFD8FOf__HW2tjwnw/htmlpresent) [S]

### Inferences
- CMP-specific selectors (Consent-O-Matic rule lists, BannerClick word corpora) can serve DPH as a cheap deterministic pre-detector for consent-related categories (preselection, asymmetric accept/reject, hidden reject), with the VLM reserved for ambiguous cases.

### Gaps
- Matte et al. "Do Cookie Banners Respect My Choice?" (S&P 2020, Cookinspector) and Bouhoula et al. (USENIX Security 2024, BERT-based cookie-notice compliance) were not verified this session.
- Consent-O-Matic details are unverified here.

---

## Q6. Best-performing approaches and known failure modes

### Takeaway
On shared mobile/web screenshot data, the best verified numbers are AppRay (F1 about 0.85–0.89, mobile, app-level with exploration) and DPGuard (micro-F1 0.73 mobile / 0.50 web; macro 0.44 / 0.35). On text, RoBERTa reaches 0.975 accuracy on Yada's set. Recurring failure modes: long-tail categories, checkbox/preselection state, temporal patterns, geometric cues (small close buttons), hidden costs that need multi-page context, and lexical false positives.

### Cited Findings
- AppRay: macro/micro F1 0.89/0.85 on 16 types including inter-page patterns. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- DPGuard: macro-F1 0.44 mobile / 0.35 web, with multiple categories at F1 0.00–0.27. — [arXiv HTML 2501.13351v3](https://arxiv.org/html/2501.13351v3) [V]
- UIGuard has the lowest benign false-positive rate (6%), against AidUI 14% and AppRay 12%. — [arXiv 2411.18084](https://arxiv.org/html/2411.18084) [S]
- MLLMs miss checkbox state and temporal cues (Preselection F1 0.12, Auto-Play F1 0 in MAS-DPD). — [ACM DL 10.1145/3807246.3807265](https://dl.acm.org/doi/10.1145/3807246.3807265) [S]
- GPT-4o-based detection is weak on geometric patterns (Small Close Button 0.49 vs rule-based 0.94). — [arXiv HTML 2501.13351v3](https://arxiv.org/html/2501.13351v3) [V]
- Hidden Costs is poorly detected from single screenshots (DPGuard F1 0.25–0.27). AppRay's inter-page method targets this class. — [arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]; [arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- Agents (and by extension agent-as-detector setups) are fooled by subtle patterns: Preselection, Trick Wording, Hidden Information. — [SusBench arXiv 2510.11035](https://arxiv.org/abs/2510.11035) [V]

### Inferences
- **False positives on normal discounts and urgency**: text classifiers trained on Mathur/Yada strings learn surface cues ("only X left", "% off"). A genuine sale or a real stock count is indistinguishable without context such as timer resets on reload or stock counters that never change. This is an inference from the dataset construction; no verified paper quantified it here.
- **VLM bbox inaccuracy**: no verified paper measures VLM-produced dark-pattern boxes. General VLM grounding is known to be imprecise without set-of-marks or element IDs (background knowledge, unverified for this domain).
- Hybrid designs win: cheap filter + VLM (DPGuard), rules + learned classifier (AppRay's rule refiner), CV geometry + NLP (UIGuard).

### Gaps
- No verified study quantifies false-positive rates on legitimate discounts specifically.
- No verified study measures dynamic-verification checks for fake timers (reload or time-travel tests) in an automated detector.

---

## Q7. Implications for "Dark Pattern Hunter" (MV3 extension: viewport screenshots + DOM → GPT-4o / Qwen-VL / Gemini / LM Studio, 18 categories with bboxes, plus Alibaba Page Agent for multi-page flows)

### Takeaway
DPH's design (screenshot **plus DOM**, multiple VLM back-ends, an agent for multi-page flows) combines the strengths found separately in DPGuard (MLLM classification), UIGuard (structural/geometric signals) and AppRay (exploration plus inter-page detection). No verified prior work does all three in a browser extension with element-level localization. The main risks the literature points to are long-tail categories, preselection/temporal patterns, unreliable VLM pixel coordinates, and the navigating agent itself being manipulated.

### Cited Findings (evidence underpinning each recommendation)
- MLLM-only screenshot detection has low macro-F1 (0.35 web) and no localization. — [DPGuard arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Prompt optimisation lifted macro-F1 from 0.352 to 0.413. — [DPGuard arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- A binary pre-filter cut MLLM cost in DPGuard. — [DPGuard arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Rule-based geometry beats GPT-4o on Small Close Button (0.94 vs 0.49) and Privacy Zuckering (0.74 vs 0.41). — [DPGuard arXiv HTML](https://arxiv.org/html/2501.13351v3) [V]
- Preselection and Auto-Play fail in static-screenshot LVLMs. — [MAS-DPD ACM DL](https://dl.acm.org/doi/10.1145/3807246.3807265) [S]
- Inter-page patterns need exploration; LLM-guided exploration plus a classifier reaches 0.85–0.89 F1. — [AppRay arXiv 2411.18084](https://arxiv.org/abs/2411.18084) [V]
- Web agents are susceptible 41% (single DP) to over 70% of the time; bigger and reasoning models are more susceptible; prompting and guardrails do not reliably help. — [Ersoy arXiv 2510.18113](https://arxiv.org/abs/2510.18113) [V]; [DECEPTICON arXiv 2512.22894](https://arxiv.org/abs/2512.22894) [V]
- Agents "prioritize task completion over protective action". — [Tang et al. arXiv 2509.10723](https://arxiv.org/abs/2509.10723) [V]
- Public evaluation sets exist: ContextDP (AidUI), DPGuard dataset/code, Yada text TSV, SusBench / TrickyArena / RUC for agents. — [AidUI](https://www.arxiv.org/pdf/2303.06782); [DPGuard GitHub](https://github.com/GalaxyHBXY/DPGuard); [Yada GitHub](https://github.com/yamanalab/ec-darkpattern); [SusBench](https://arxiv.org/abs/2510.11035); [RUC/DUDE](https://arxiv.org/abs/2605.09497)

### Inferences (design recommendations for DPH)
1. **Localize through the DOM, not VLM pixels.** Number candidate elements (set-of-marks style IDs), have the VLM return element IDs plus category, and derive boxes from `getBoundingClientRect()` scaled by `devicePixelRatio` and adjusted for scroll offset. Use VLM pixel boxes only as a fallback for canvas/image-only content. No verified paper shows VLM pixel boxes are reliable for this task.
2. **Deterministic DOM checks for the categories VLMs fail on.** Preselection (`input:checked` / `aria-checked` on opt-in/add-on/newsletter/insurance), small or low-contrast close buttons (size and contrast computed from styles), hidden information (elements with tiny font, low contrast, `display:none` toggles), asymmetric consent buttons (compare accept/reject size and colour). Feed these as evidence into the VLM prompt.
3. **Temporal checks for fake urgency and scarcity.** Re-sample countdown text after N seconds and on reload; if the timer resets or the stock count never changes, upgrade confidence. This addresses false positives on genuine discounts and the "auto-play/temporal" blind spot.
4. **Per-category checklists / few-shot prompts** (DPGuard-style prompt optimisation) to lift macro-F1 across the 18 categories. Report **macro and micro F1** in the FYP evaluation, since micro hides long-tail failure.
5. **Cost control:** run a cheap text/DOM pre-filter (e.g., Yada-style RoBERTa or keyword heuristics) and only send flagged viewports to GPT-4o/Gemini. Local LM Studio models serve privacy mode, cloud models serve accuracy mode.
6. **Page Agent as auditor, not shopper.** Give it a system prompt and hard tool-level guards: never click purchase/subscribe/submit/confirm; log every checkbox state before and after; stop before payment; snapshot and analyse each step (cart → shipping → payment summary) to detect inter-page patterns such as hidden costs, sneak-into-basket and roach-motel cancellation flows. Literature shows agents optimise for task completion and are *more* manipulable when more capable (DECEPTICON), so the DOM-rule guards matter more than prompt-level warnings (which did not reliably help).
7. **Cross-page diffing:** compare price and line items across steps (product → cart → checkout) to flag Hidden Costs and Sneak into Basket, the categories where single-screenshot MLLMs scored about 0.25 F1.
8. **Benchmark plan:** evaluate on the ContextDP web subset (162 screenshots, 7 types, as used by MAS-DPD) and DPGuard's web subset for comparability. Optionally test the agent's robustness on TrickyArena/SusBench-style injected pages.

### Gaps
- No verified evidence on Qwen-VL or local LM Studio models' dark-pattern accuracy; DPH would produce novel data here.
- No verified evaluation of DOM+screenshot fusion vs screenshot-only for dark patterns; also a novel contribution opportunity.
- Alibaba Page Agent has not been evaluated in any dark-pattern susceptibility study found here.
