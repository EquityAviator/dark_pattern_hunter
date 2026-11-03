# Publicly Available Dark-Pattern Datasets (text, screenshots, bboxes, video, flows)

Scope: datasets that "Dark Pattern Hunter" (web, e-commerce, 18 categories, VLM + possibly YOLO-style detector, planned Pakistani dataset) can use to train or evaluate. Researched 2026-11-03. Sizes marked (UNVERIFIED) were not confirmed against the primary file.

## Q1. Mathur et al. 2019 "Dark Patterns at Scale": released data, contents, format

### Takeaway
The 1,818 figure is confirmed. These are text strings from 1,254 shopping sites, covering 15 types in 7 categories, in one CSV with category and type labels plus the page URL. There are no screenshots and no bounding boxes. The repo is GPL-3.0. Almost every text-based dark-pattern classifier traces back to this CSV.

### Cited Findings
- Abstract figures: ~53K product pages crawled from ~11K shopping websites; "1,818 dark pattern instances" in "15 types" and "7 broader categories"; 183 websites engaged in deceptive practices; 22 third-party entities sell dark patterns as turnkey solutions — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032)
- The instances came from 1,254 shopping sites — [Yada et al. 2022, arXiv 2211.06543](https://arxiv.org/html/2211.06543v2). Note that Yada et al. call them "7 types", which conflicts with Mathur's own "15 types / 7 categories". Mathur's abstract is the authority here.
- Repo `aruneshmathur/dark-patterns`: `data/` holds the shopping-site list, the product pages, the clustering output and "the final list of dark patterns". `src/` holds the site-list generator, the product-page classifier and the OpenWPM-based checkout crawler. License GPL-3.0. The checkout crawl data is a separate download at https://darkpatterns.cs.princeton.edu/data/ — [GitHub](https://github.com/aruneshmathur/dark-patterns)
- File `data/final-dark-patterns/dark-patterns.csv` has these columns: `Pattern String, Comment, Pattern Category, Pattern Type, Where in website?, Deceptive?, Website Page`. Example row: "9 people are viewing this." | Product detail | Social Proof | Activity Notification | Product Page | No | <URL>. Another: "No thanks, I don't like discounts" | Popup | Misdirection | Confirmshaming — [raw CSV](https://raw.githubusercontent.com/aruneshmathur/dark-patterns/master/data/final-dark-patterns/dark-patterns.csv)
- The CSV has null and duplicate `Pattern String` values. Yada et al. dropped them, which left 1,178 unique texts out of 1,818 — [arXiv 2211.06543](https://arxiv.org/html/2211.06543v2)

### Inferences
- Modality: English text plus a page URL and a coarse location ("Where in website?"). There is no DOM path, no bbox and no image, so it cannot train a detector directly. It works as a text classifier seed, or as a list of URLs to re-crawl, though many 2019 URLs are probably dead now.
- The "Deceptive?" column gives a second label axis (deceptive vs. merely manipulative). Few downstream datasets keep it.
- Quality issues: roughly 35% of rows are duplicate or null strings, the data is from 2019, it is English/US-centric, and it covers only product and checkout pages of Shopify-style stores.
- GPL-3.0 is a copyleft code license applied to data. Derivatives should probably keep GPL or ask the authors. This is a licensing ambiguity, not legal advice.

### Gaps
- I could not read the whole CSV, so the exact row count and the full Pattern Type list (15 values) were not verified from the file. The visible portion showed Social Proof, Misdirection and Urgency, with Activity Notification, Confirmshaming and Countdown Timer as types.
- Contents and format of the Princeton checkout-crawl download were not checked.

## Q2. Text datasets: Yada et al. 2022, the Japanese dataset question, Kaggle/HF "Dark Pattern Detection" TSVs, Hugging Face

### Takeaway
The canonical cleaned text benchmark is Yada et al. 2022 (`yamanalab/ec-darkpattern`, Apache-2.0). It has 2,356 balanced, binary-labelled English texts built from Mathur plus scraped negatives. I found no Japanese-language dark-pattern text dataset: the Yada/Waseda work uses English text. The widely copied student `dataset.tsv` (`page_id, text, label, Pattern Category` with "Not Dark Pattern") is a Mathur derivative with 7 categories plus "Not Dark Pattern". Hugging Face hosts only small re-uploads and LLM-behaviour benchmarks, and no UI-screenshot datasets.

### Cited Findings
- **Yada et al. 2022** (Yuki Yada, Jiaying Feng, Tsuneo Matsumoto, Nao Fukushima, Fuyuko Kido, Hayato Yamana; IEEE BigData 2022 BigCyber workshop): `dataset/dataset.tsv` is a text dataset for automatic dark-pattern detection. Scraping code is TypeScript/Puppeteer. Repo license Apache-2.0, with no separate data license stated — [GitHub yamanalab/ec-darkpattern](https://github.com/yamanalab/ec-darkpattern)
- Statistics: 1,178 positive texts (from Mathur's 1,818 after removing nulls and duplicates) plus 1,178 negatives sampled at random from 14,208 texts. Total 2,356, balanced 1:1, binary labels with no per-category label reported. Negatives came from the same sites, fetched with headless Chrome. A modified Mathur segmentation took block elements with text and no block children. Texts matching Mathur strings were filtered out, and the remainder was manually confirmed as non-dark. RoBERTa-large reached 0.975 accuracy under 5-fold CV — [arXiv 2211.06543v2](https://arxiv.org/html/2211.06543v2)
- Limitations the authors state: text only (no images or UX features), e-commerce only, and segmentation mismatches on numbers and punctuation (e.g., "9 people" vs. "24 People") — [arXiv 2211.06543v2](https://arxiv.org/html/2211.06543v2)
- Follow-up: Yada et al. 2024, "Why is the User Interface a Dark Pattern? Explainable Auto-Detection and its Analysis", applies BERT with LIME/SHAP to the same text dataset. Authors are from Waseda University and the National Consumer Affairs Center of Japan — [arXiv 2401.04119](https://arxiv.org/pdf/2401.04119)
- **Student "Dark Pattern Detection" TSV**: one copy is on HF at `Jashveenraj/Dark-pattern-detection/dataset.tsv` (~152 kB). Columns are `page_id, text, label, Pattern Category`. `label` is 0/1. Categories seen: Not Dark Pattern, Urgency, Scarcity, Social Proof, Misdirection, Obstruction, Sneaking, Forced Action. Example rows: "newsletter signup (privacy policy) 0 Not Dark Pattern"; "Only 7 left in stock. 1 Scarcity". The repo card says GPL-3.0 — [HF file](https://huggingface.co/Jashveenraj/Dark-pattern-detection/blob/main/dataset.tsv); [search snippet](https://huggingface.co/Jashveenraj/Dark-pattern-detection/blob/main/dataset.tsv)
- Other HF text sets: `Venkatesh4342/Dark-pattern_dataset` (CSV, English, 1K–10K rows, train/dev splits), plus an instruction-tuning set at `itsbaivab/mistral_dark_pattern_dataset` — [HF Venkatesh4342](https://huggingface.co/datasets/Venkatesh4342/Dark-pattern_dataset/tree/a1e7189a1a91e6f12f894ca9823a2efde8dd034c); [HF itsbaivab](https://huggingface.co/datasets/itsbaivab/mistral_dark_pattern_dataset)
- `apart/darkbench` benchmarks dark patterns in LLM conversational behaviour. It is not about UI — [HF](https://huggingface.co/datasets/apart/darkbench)
- Kaggle `akashnath29` "deceptive patterns": a `patterns` table with 416 rows and 8 columns, including `pattern_category` and `pattern_type`, focused on fake reviews and star ratings — [Baselight mirror of Kaggle](https://baselight.app/u/kaggle/dataset/akashnath29_deceiptive_patterns)
- No HF dataset pairing dark-pattern labels with UI screenshots turned up. There is only a demo Space for screenshot detection — [HF Space sai-Rohan](https://huggingface.co/spaces/sai-Rohan/Dark_Pattern_Detection_API)

### Inferences
- The 7 student-TSV categories are exactly Mathur's 7 categories, and the `page_id` plus "Not Dark Pattern" structure suggests Mathur positives with scraped negatives. It is therefore highly redundant with Yada and inherits Mathur's GPL and duplication issues. Do not count it as an independent dataset, and avoid train/test leakage between it and Yada (identical strings).
- Reported ~97% accuracies are inflated by short, formulaic positives ("Only N left") against random-block negatives. Expect much lower precision on live pages.
- For DPH's 18 categories, these text sets cover roughly Mathur's 7 categories / 15 types. Categories such as hidden costs at checkout, pre-checked boxes, roach motel/cancellation and nagging are under-represented or appear only as strings.

### Gaps
- No Japanese-language dark-pattern text corpus was found. The premise "Yada 2022 Japanese dataset" appears to be a misattribution: the authors are Japanese, but the data is English.
- The exact Kaggle "Dark Pattern Detection" dataset page, its uploader and its row count were not located. The canonical GitHub origin of `page_id/text/label/Pattern Category` TSV (often attributed to the "Insite / dark-patterns-recognition" project) was not verified.
- Per-category counts in the student TSV were not verified.

## Q3. Mobile datasets: AidUI/ContextDP, UIGuard, AppRay, Di Geronimo 2020, Gunawan 2021, RICO-based annotations

### Takeaway
The mobile field has the only localised (bbox) dark-pattern datasets released so far. UIGuard publishes Rico-based JSON bboxes under CC BY 4.0. AidUI's ContextDP mixes mobile and web screenshots with bboxes. AppRay adds multi-screen "dynamic" patterns with view hierarchies, but I found no release URL. Di Geronimo and Gunawan provide videos labelled per app, without localisation, and access is gated.

### Cited Findings
- **AidUI / ContextDP** (Mansur, Salma, Awofisayo, Moran; ICSE 2023): AidUI detects, classifies and localises 10 DP types from screenshots using CV and NLP. Reported P 0.66 / R 0.67 / F1 0.65 — [arXiv 2303.06782](https://www.arxiv.org/pdf/2303.06782); [ICSE listing](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces)
- The README gives 162 web plus 339 mobile screenshots (501 total), with 301 DP instances and 243 non-DP instances. The taxonomy has 27 classes under 7 parent categories, with examples in `docs_images/DP_patterns_examples.xlsx`. Data sits in `AidUI/evaluation/evaluation_dataset/`, and an archive is at https://github.com/SageSELab/AidUI/releases/download/v-ICSE'23-data/AidUI-Evaluation-Dataset.tar.gz. The license is inconsistent: the repo says MIT but the badge links to Apache-2.0 — [GitHub SageSELab/AidUI](https://github.com/SageSELab/AidUI)
- Conflict: a search summary of the paper says "175 mobile and 83 web UI screenshots containing 301 instances" — [search summary of arXiv 2303.06782](https://ar5iv.labs.arxiv.org/html/2303.06782). This may count apps and sites rather than screenshots. Treat the README's 501 screenshots as the release figure (UNVERIFIED in the paper).
- The AidUI authors explicitly say earlier datasets (e.g., Mathur) lack localized annotations, and that ContextDP adds bounding boxes — [arXiv 2303.06782](https://www.arxiv.org/pdf/2303.06782)
- **UIGuard** (Jieshan Chen et al.; UIST 2023, "Unveiling the Tricks"): screenshot-only input, combining CV and NLP pattern matching. Dataset of 4,999 benign UIs and 1,353 malicious UIs containing 1,660 instances across 1,023 mobile apps. Micro P/R/F1 0.82/0.77/0.79 — [arXiv 2308.05898](https://arxiv.org/html/2308.05898v2). UIGuard covers 17 DP types — [AppRay arXiv 2411.18084](https://arxiv.org/html/2411.18084v1)
- UIGuard's Zenodo record 8126443 is CC BY 4.0. Files: `rico_test_annotations6352_final.json` (403 kB; keys match Rico filenames), `Dark Pattern Detection Rules- Final.xlsx`, `UserStudy.pdf`. Each JSON entry has `image_size`, `instances` (keyed by type codes such as "II-PRE-Nocheckbox", "FA-Privacy"), and indicators with `label` (e.g., "PRE-PP") and `bbox` (e.g., [63,294,462,355] on 540×960, apparently xyxy, UNDOCUMENTED). Code is at github.com/chenjshnn/UIST23-UIGuard (Apache-2.0), and a pretrained Faster R-CNN is in Zenodo 8098605 — [Zenodo](https://zenodo.org/records/8126443); [GitHub](https://github.com/chenjshnn/UIST23-UIGuard)
- **AppRay** (Jieshan Chen, Zhen Wang, et al.; CSIRO Data61; arXiv Nov 2024): AppRay-Dark has 2,185 unique instances of 18 types in 876 UIs. 149 instances are "dynamic" (span multiple UIs, from 48 apps) and the rest are static. AppRay-Light has 871 benign UIs. The source pool is 19,722 UIs from 100 apps (97 vs. 100, inconsistent in the paper). Annotation used LabelImg bboxes plus the action on the UI, and dynamic patterns carry a "linker digit" connecting pages. UIs are linked by captured actions, screenshots and view hierarchies. Two annotators, with a third to break ties. 5-fold CV split by app. Micro-F1: AppRay 0.76 vs. AidUI 0.12 vs. UIGuard 0.30. No dataset URL and no data license given (paper is CC BY-NC-ND 4.0) — [arXiv 2411.18084](https://arxiv.org/html/2411.18084v1)
- **Di Geronimo et al. CHI 2020** ("UI Dark Patterns and Where to Find Them"): 240 Android apps (30 from each of 8 Google Play categories), a user study with 589 participants, and 95% of apps containing at least one DP. Screen recordings are labelled per app. Only a sample of videos is posted, and the full set is available on request because of its size — [paper PDF](https://fpalomba.github.io/pdf/Conferencs/C45.pdf); [deceptive.design](https://www.deceptive.design/articles/ui-dark-patterns-and-where-to-find-them-a-study-on-mobile-applications-and-user-perception)
- Access requires accepting a data-use agreement. There is a Zenodo record 3601501 (Jan 2020) and a private Figshare share (~3.95 GB) — [project page](https://lindig11.github.io/ldg/dp.html); [Zenodo](https://zenodo.org/records/3601501); [Figshare](https://figshare.com/s/048c984854a59429d0f0)
- AppRay notes that Di Geronimo's data has no localisation within UIs — [arXiv 2411.18084](https://arxiv.org/html/2411.18084v1)
- **Gunawan et al. CSCW 2021** ("A Comparative Study of Dark Patterns Across Mobile and Web Modalities"): 105 services, each recorded in three modalities (app, mobile browser, desktop web). Video recordings were manually labelled with a codebook of 50 patterns in 9 categories. Mobile showed the most DPs for 85% of services. Code and data are at https://darkpatterns.ccs.neu.edu — [PDF](https://cbw.sh/publications/gunawan-2021-pacmhci.pdf); [FTC PrivacyCon copy](https://www.ftc.gov/system/files/ftc_gov/pdf/PrivacyCon-2022-Gunawan-Pradeep-Choffnes-Hartzog-Wilson-A-Comparative-Study-of-Dark-Patterns-Across-Mobile-and-Web-Modalities.pdf)

### Inferences
- For a YOLO/VLM web detector, ContextDP's 162 web screenshots are the only directly relevant localised web data in this group, and they are too small to train on. Use them as an out-of-domain test set.
- UIGuard's Rico JSON is the cleanest openly licensed bbox source (CC BY 4.0). It is mobile-only, 540×960, 2012-era Android UIs (Rico), and its bboxes mark "indicators" (e.g., a checkbox plus its policy text) rather than whole patterns. Labels would need mapping to DPH's 18 categories.
- Gunawan's 3-modality recordings are the closest existing "flow/journey" resource that includes desktop web, but the labels are per service and pattern, not per frame or bbox.

### Gaps
- I did not verify that the full ContextDP annotation format (JSON/CSV schema, bbox convention) is in the archive.
- Exact instance counts in UIGuard's Rico JSON (filename suggests 6,352 UIs, UNVERIFIED) were not checked.
- AppRay dataset availability is not established, and no public link was found.
- Whether Gunawan's download includes the raw videos or only the labels was not confirmed.
- I found no other independent "RICO-based dark pattern annotations" beyond UIGuard's.

## Q4. Consent / cookie-banner datasets

### Takeaway
Several cookie-banner corpora with screenshots exist. They are mostly EU/GDPR-focused, with labels for banner presence, consent options and some dark patterns. They are useful for DPH's consent-related categories (pre-selection, misdirection, forced action) but not for e-commerce product-page patterns.

### Cited Findings
- **Cookiescanner** (Univ. of Bamberg, ARES 2023): a 6.4 GB Zenodo archive containing a BERT classifier, 1,000 sampled scans with raw results and screenshots, banner-detection screenshots, a folder of banners showing dark patterns, the classifier's training data and ground-truth consent-notice screenshots — [arXiv 2309.06196](https://arxiv.org/pdf/2309.06196); [Zenodo 7884468](https://zenodo.org/records/7884468/latest)
- **"Collected cookie dialogs and dark patterns"** (Daniel Kirkman and Kami Vaniea, University of Edinburgh, 2022): screenshots of identified dialogs, automatically extracted text, the CSS selector of each dialog, cookies, and lists of dark patterns per site. Three Tranco-based sets: `tranco_top_500.zip` (22.8 MB), `tranco_random_500.zip` (8.82 MB), `tranco_random_10k.zip` (197.3 MB). The two small sets are human-verified and the 10k set is automatic only. Licensed under an Edinburgh DataShare end-user licence (terms not read) — [DataShare 10283/4453](https://datashare.ed.ac.uk/handle/10283/4453)
- **ConsentDiff** (arXiv 2512.04316): a monthly longitudinal crawl keeping raw HTML, the consent-DOM subtree, full-page banner screenshots and network logs. Release status unconfirmed — [arXiv 2512.04316](https://arxiv.org/html/2512.04316v2)
- **Soe et al. 2020**: 300 manually labelled cookie banners from news sites. The repository link was removed for review, and a public release is unconfirmed — [SOTAVerified](https://sotaverified.org/papers/automated-detection-of-dark-patterns-in); [deceptive.design](https://deceptive.design/articles/automated-detection-of-dark-patterns-in-cookie-banners-how-to-do-it-poorly-and-why-it-is-hard-to-do-it-any-other-way)

### Inferences
- The Edinburgh set's structure (screenshot plus extracted text plus CSS selector) is a good template for DPH. DPH already has DOM access, so storing selector, text and screenshot per detection lets one record serve text, VLM and bbox training.
- Cookie banners are rare on Pakistani sites (no GDPR), so these sets mainly help generalisation and EU-site evaluation.

### Gaps
- Exact licenses for the Cookiescanner Zenodo record and the Edinburgh end-user licence were not read.
- Other known consent corpora (e.g., CookieBlock, BannerClick/"cookieverse", Kampanos & Shahandashti) were not researched within the tool budget.

## Q5. Web screenshot + bbox datasets and multi-step / flow datasets

### Takeaway
The only public web screenshot dataset with bbox annotations aimed at dark patterns is the Korean B4E2/DarkLens set: 1,960 YOLO-labelled images in the release (4,066 screenshots per the paper), with 5 UI-element classes rather than dark-pattern categories, and no license. Flow-level resources are agent benchmarks (SusBench, DECEPTICON) and AppRay's dynamic patterns, not released journey datasets with frame-level labels.

### Cited Findings
- **Jang et al. 2025**, "Building UI/UX Dataset for Dark Pattern Detection and YOLOv12x-based Real-Time Object Recognition Detection System": 4,066 screenshots from 194 websites in six sectors (South Korea and abroad). 5 classes: Button, Checkbox, Input Field, Pop-up, QR Code. YOLOv12x reaches 92.8% mAP@50 at 40.5 FPS — [arXiv 2512.18269](https://arxiv.org/abs/2512.18269)
- The GitHub release "B4E2 DarkLens YOLO DataSet" has 1,960 labelled samples for "Korean online environments", with YOLO annotation files in `B4E2_DarkPatterns_Dataset.v2i.yolov12.zip` (Roboflow-style export name). Classes: Button, Checkbox, QR Code, Popup, Input Bar. Labelled manually "according to the UI elements where dark patterns most frequently occur". No splits documented and no license stated — [GitHub B4E2](https://github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet)
- Conflict: the paper says 4,066 images but the repo says 1,960 labelled samples. The repo may be a subset or a different version (v2) — [arXiv](https://arxiv.org/abs/2512.18269) vs. [GitHub](https://github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet)
- **SusBench** (Guo et al., arXiv 2510.11035, IUI 2026): 313 tasks and 123 unique dark-pattern injections across 55 live purchase-related websites. Agents and humans were most susceptible to preselection, trick wording and hidden information — [arXiv 2510.11035](https://arxiv.org/html/2510.11035v2)
- **DECEPTICON** (arXiv 2512.22894): 700 web-navigation tasks (600 generated, 100 real-world) testing dark-pattern effectiveness on agents — [Emergent Mind summary](https://www.emergentmind.com/papers/2512.22894) (secondary source)
- **AppRay** has 149 dynamic, multi-UI pattern instances linked by actions, screenshots and view hierarchies (mobile) — [arXiv 2411.18084](https://arxiv.org/html/2411.18084v1)
- **Mathur's checkout crawler** (OpenWPM) and its separate checkout-crawl data download — [GitHub](https://github.com/aruneshmathur/dark-patterns)

### Inferences
- The B4E2 classes are "where" labels (element types), not "what" labels (dark-pattern category). A model trained on them finds checkboxes and popups, not deception. DPH would need a second stage (VLM or text) to assign categories, or would need to relabel.
- No released dataset gives per-viewport web screenshots, bboxes and DPH-style category labels, and none gives labelled multi-page checkout or cancellation journeys on web. That is a clear gap.

### Gaps
- SusBench and DECEPTICON data release formats and licenses were not checked.
- I found no public web cancellation-flow (roach-motel) dataset.

## Q6. South Asian languages / Indian and Pakistani sites

### Takeaway
I found no public dark-pattern dataset in Urdu, Roman Urdu or Hindi, and no Pakistan-specific (e.g., Daraz) dark-pattern audit or dataset. India has a large audit (ASCI/Parallel HQ, 12,000+ screens from 53 apps) with no released data. Bangladesh has a small prevalence study.

### Cited Findings
- ASCI Academy and Parallel HQ "Conscious Patterns" (2024): more than 12,000 screens from 53 apps in nine industries. 52 of the 53 apps used deceptive patterns. Per-app averages: health-tech 8.8, travel 7.2, e-commerce 5.3. No mention of releasing the annotations — [ASCI summary PDF](https://www.ascionline.in/wp-content/uploads/2024/07/Consious-Patterns-Report-Summary.pdf); [MediaNama](https://www.medianama.com/2024/08/223-asci-report-80-percent-indian-apps-trick-users-dark-patterns/); [exchange4media](https://www.exchange4media.com/advertising-news/52-out-of-53-of-top-apps-in-india-use-deceptive-patterns-asci-academy-study-136100.html)
- Purdue thesis (Riya Juneja), "Dark Patterns in Indian Digital Interfaces: Prevalence, Cultural Perception and User Education": no dataset release confirmed — [Purdue](https://hammer.purdue.edu/articles/thesis/_b_DARK_PATTERNS_IN_INDIAN_DIGITAL_INTERFACES_PREVALENCE_CULTURAL_PERCEPTION_AND_USER_EDUCATION_b_/28844222)
- Bangladesh: Sazid and Sakib 2024 found dark patterns on 18.3% of the e-commerce websites they analysed — [SciTePress](https://scitepress.org/PublishedPapers/2024/127349)
- Pakistan: the only related item found was a 2020 COMSATS Lahore thesis on consumer behaviour on Daraz.pk/Jomo.pk. It is not dark-pattern research — [CUI Lahore repository](https://repository.cuilahore.edu.pk/handle/123456789/229)

### Inferences
- A Pakistani e-commerce dataset (Daraz, PriceOye, Telemart, Khaadi, Sapphire, foodpanda PK and others) with Urdu, Roman Urdu and code-mixed English text would be, as far as these searches show, the first of its kind.
- Indian government interest (the 2023 Guidelines for Prevention and Regulation of Dark Patterns and the DoCA hackathon, which drove many student Kaggle/HF projects) is unlikely to have produced Hindi data. The student TSVs found are all English Mathur derivatives. This is an inference; Indian guideline documents were not fetched here.

### Gaps
- Urdu-script searches and HEC/PakDL repositories were not searched.
- Whether the ASCI annotations are available on request is unknown.

## Q7. Gaps DPH could fill, and recommended label schema and format

### Takeaway
Existing data is either text-only (Mathur/Yada), mobile-only with bboxes (UIGuard, AidUI, AppRay), video without localisation (Di Geronimo, Gunawan), consent-only (cookie sets), or web bboxes of element types without DP categories (B4E2). DPH can contribute three things: (1) desktop and mobile-web e-commerce per-viewport screenshots with category-level bboxes, (2) labelled multi-page journeys (cart to checkout, sign-up to cancel), and (3) Urdu, Roman Urdu and code-mixed text from Pakistani sites. Store COCO JSON as the master format, exporting to YOLO, and add a flow/journey JSON linking steps, in the style of AppRay.

### Cited Findings (what prior datasets chose)
- UIGuard: per-image JSON keyed by filename, with `image_size`, then type, then a list of indicators `{label, bbox}`, bbox apparently xyxy pixels — [Zenodo 8126443](https://zenodo.org/records/8126443)
- AppRay: LabelImg bboxes (LabelImg exports Pascal VOC XML or YOLO txt), the action that triggers each UI, view hierarchies, and a "linker digit" for multi-screen patterns. Splits are by app to avoid leakage — [arXiv 2411.18084](https://arxiv.org/html/2411.18084v1)
- B4E2: YOLO txt (Roboflow export, yolov12), with element-type classes — [GitHub](https://github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet)
- Edinburgh cookie set: screenshot, extracted text and CSS selector per dialog, with human-verified small sets and an automatic large set — [DataShare](https://datashare.ed.ac.uk/handle/10283/4453)
- Mathur/Yada: flat CSV/TSV text with category, type, page location and URL. Negatives come from the same sites through DOM segmentation — [Mathur CSV](https://raw.githubusercontent.com/aruneshmathur/dark-patterns/master/data/final-dark-patterns/dark-patterns.csv); [Yada](https://arxiv.org/html/2211.06543v2)
- AidUI keeps explicit non-DP instances (243) alongside DP instances (301) for false-positive evaluation, and AppRay-Light keeps 871 benign UIs for the same purpose — [AidUI GitHub](https://github.com/SageSELab/AidUI); [AppRay](https://arxiv.org/html/2411.18084v1)

### Inferences (recommendations)
- **Master format: COCO JSON.** It supports multiple categories, image metadata, `iscrowd` and extra fields. Add per-annotation custom fields: `dp_category` (DPH's 18), `mathur_category` and `mathur_type` (for cross-dataset mapping), `ui_element_type` (button, checkbox, popup, timer, badge, price, text: B4E2-compatible), `text` (OCR or DOM innerText), `css_selector` or `xpath`, `deceptive` (bool, as in Mathur's "Deceptive?"), `lang` (en / ur / ur-Latn / mixed), and `annotator_ids` with an agreement flag. Export YOLO txt with a script for YOLO training, so the dataset never has to be maintained twice.
- **Images**: one image per viewport (e.g., 1366×768 desktop and 390×844 mobile-web), with full-page captures kept separately. YOLO and VLMs work better on fixed-size viewports. Record `scroll_y`, `device`, `dpr` and the URL with a timestamp.
- **Bbox semantics**: decide and document whether a box covers the whole pattern (e.g., a timer plus its message) or individual "indicators" (UIGuard style). Document the coordinate convention, since UIGuard's is undocumented.
- **Negatives**: include benign viewports and benign elements from the same sites (following Yada, AidUI and AppRay-Light) so precision can be measured.
- **Flows**: a `journey.json` per session, holding an ordered list of steps `{step_id, url, screenshot_ids[], action:{type, selector, text}, dom_snapshot_ref}` plus `cross_step_patterns[]` linking annotation ids across steps (AppRay's linker idea). This covers hidden costs that appear only at checkout, sneak-into-basket, forced continuity and roach-motel cancellation.
- **Splits**: split by site or domain, not by image, following AppRay's by-app CV, to avoid leakage from repeated templates (e.g., multiple Shopify themes or several pages from the same site).
- **Licensing for DPH's own release**: choose CC BY 4.0 (as UIGuard did) for annotations. Screenshots of third-party sites carry copyright and terms-of-service risk, so consider releasing URLs with crawl scripts plus annotations, and screenshots for research use only. Be aware that mixing in Mathur-derived text brings GPL-3.0 obligations.
- **Reuse plan**: Yada TSV for text-classifier pretraining and evaluation (English); UIGuard JSON and ContextDP for mobile and cross-domain bbox evaluation; B4E2 for element-proposal pretraining (license unclear, so research use only); cookie sets for consent-category evaluation; SusBench-style injection for synthetic augmentation.

### Gaps
- No inter-annotator agreement statistics were found for UIGuard or AidUI in this research, only AppRay's two-plus-one process.
- I found no existing mapping table from Mathur's 15 types or UIGuard's 17 types to an 18-category schema. DPH would have to build it.
