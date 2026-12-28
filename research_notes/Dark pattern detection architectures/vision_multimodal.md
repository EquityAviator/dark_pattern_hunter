# Vision-based and Multimodal Dark Pattern Detection, plus UI Element Detection / Screen Parsing (2021 to Nov 2026)

Legend: **[V]** = confirmed this session from the primary page or a search result quoting the primary page. **[S]** = secondary summary only. **[U]** = background knowledge, not re-checked this session; verify before citing. AidUI, UIGuard, AppRay and DPGuard are covered in depth in `../Dark pattern detection research/detection_tools_models.md` (Q2/Q3), so this file only adds vision-architecture detail for them.

---

## Q1. Object detection for dark patterns (YOLO, Roboflow, UIGuard, AidUI, IJCISIM, Chen et al., Yada et al.)

### Takeaway
There are only a few published dark-pattern object detectors. The strongest dedicated one is a YOLOv12x model (Dec 2025, arXiv). It reports 92.8% mAP@50 at 40.5 FPS, but it detects *UI component types* (button, checkbox, input, pop-up, QR), not dark-pattern categories. Systems that do assign DP categories (AidUI, UIGuard, AppRay) use a cascade: a UI element detector (UIED/OCR) feeds rules or classifiers. Roboflow models are small, undocumented hobby projects. arXiv 2401.04119 is **text-only**, not vision.

### Cited Findings
- **Jang et al., "Building UI/UX Dataset for Dark Pattern Detection and YOLOv12x-based Real-Time Object Recognition Detection System" (arXiv 2512.18269, Dec 2025, preprint)** [V]. 4,066 screenshots from 194 websites in six sectors (Korea and abroad). Classes: Button, Checkbox, Input Field, Pop-up, QR Code. YOLOv12x with transfer learning reaches **92.8% mAP@50 at 40.5 FPS**. Dataset at github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet. — [arXiv 2512.18269](https://arxiv.org/abs/2512.18269); [GitHub](https://github.com/B4E2/B4E2-DarkPattern-YOLO-DataSet)
  - Class split is about 34% button, 21% checkbox, 31% input, 4% pop-up and 9% QR, with 4,913 instances [S]. A summary also says the detector "lacks fine-grained semantic understanding" of intent [S]. — [Emergent Mind topic](https://www.emergentmind.com/topics/visual-dark-pattern-detection-framework)
- **Bajaj et al. (2025), "A Comprehensive Analysis for Dark Pattern Detection Using Structural, Visual and Textual Information", IJCISIM** [V-abstract]. Uses three separate pipelines: a DOM inspector (structural), **YOLOv5** (visual), and **EasyOCR + DistilBERT** (textual). Applied to e-commerce, news, sports and business sites to measure prevalence. Metrics not found (full text not retrieved). — [deceptive.design listing](https://deceptive.design/articles/a-comprehensive-analysis-for-dark-pattern-detection-using-structural-visual-and-textual-information)
- **UIGuard (Chen et al., UIST 2023, arXiv 2308.05898)** [V]. Uses the screenshot only. Combines CV-based UI element detection and property extraction (UIED lineage, icon/status classification, OCR) with NL pattern matching and a knowledge-driven rule set. Reported micro P 0.82 / R 0.77 / F1 0.79 (see the earlier notes file). — [arXiv 2308.05898](https://arxiv.org/html/2308.05898v2)
- **AidUI (Mansur et al., ICSE 2023, arXiv 2303.06782)** [V]. Combines visual and textual cues to detect, classify and **localize** 10 DP types. The ContextDP dataset has 301 localized instances across mobile and web screenshots. F1 above 0.82 on a subset of patterns. — [arXiv 2303.06782](https://arxiv.org/abs/2303.06782v1); [ICSE page](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces)
- **AppRay / AppRay-Dark** [S]. A secondary overview reports AppRay micro/macro F1 of 0.76/0.62, against 0.12 for AidUI and 0.30 for UIGuard on its 18-type bbox dataset. — [Emergent Mind](https://www.emergentmind.com/topics/visual-dark-pattern-detection-framework)
- **Yada et al., "Why is the User Interface a Dark Pattern? Explainable Auto-Detection and its Analysis" (arXiv 2401.04119; IEEE BigData)** [V]. Uses **BERT/RoBERTa on text** from the e-commerce DP dataset, with LIME and SHAP applied to RoBERTa-large to find which terms drive predictions. No vision component. — [arXiv 2401.04119](https://arxiv.org/abs/2401.04119v1)
- **Roboflow Universe** [V-listing]. There are several CC BY 4.0 "dark pattern" projects. The most complete is ayshwarya/dark-pattern-detection-pk9m7: Roboflow 3.0 Object Detection (Fast), **147 images**, with a hosted API. Others (dark-patterns/dark-patterns, syd-help/object-detection-dark-patterns from 2022, darkpatternwork21, dark-mytwl) are single-class or have no description. None publishes a taxonomy or metrics. — [ayshwarya](https://universe.roboflow.com/ayshwarya/dark-pattern-detection-pk9m7/model/1); [dark-patterns](https://universe.roboflow.com/dark-patterns/dark-patterns); [syd-help](https://universe.roboflow.com/syd-help/object-detection-dark-patterns); [darkpatternwork21](https://universe.roboflow.com/darkpatternwork21-rfsnw/dark_pattern-hgc5e)
- **UIED / Chen et al., "Object Detection for GUI: Old Fashioned or Deep Learning or a Combination?" (FSE 2020, arXiv 2008.05132)** [V]. Compared 7 methods on more than 50k GUI images. Faster R-CNN scored best among the deep models (F1 0.438 at IoU>0.9). Old CV methods were weak on non-text (REMAUI 0.201). The hybrid (CV for non-text regions, DL for text) is what UIGuard builds on. Pre-2021, included as a foundation. — [arXiv 2008.05132](https://arxiv.org/pdf/2008.05132); [code](https://github.com/chenjshnn/Object-Detection-for-Graphical-User-Interface)

### Inferences
- A YOLO model gives fast, local *element* boxes. Deciding the dark-pattern *category* still needs text and context (price text, pre-ticked state, countdown semantics). Every high-performing DP system is therefore a detector-plus-reasoning cascade, not a pure detector.
- Roboflow models are too small (about 150 images) and undocumented to use as a replacement. At best they are a seed for annotation.
- The Jang dataset (4k screenshots, permissive release) is the most reusable public bbox training resource for web element proposals. Its labels would need remapping to the 18 DPH categories.

### Gaps
- Bajaj et al. (IJCISIM) metrics, dataset size and YOLOv5 classes: full text not retrieved.
- No peer-reviewed YOLOv8/v11 dark-pattern-category detector was found. The Jang paper is a preprint.

---

## Q2. Multimodal fusion (ViT+RoBERTa, CLIP, LayoutLMv3, Pix2Struct, ScreenAI, Donut; ContextDP; Saleem 2026 thesis)

### Takeaway
I found **no published ViT+RoBERTa cross-modal dark pattern paper**, and no trace of the Kashaf Saleem COMSATS thesis or its 98.56% accuracy claim. Treat that figure as unverified, likely from an in-distribution classification setting rather than localization. Published "multimodal" DP work is either handcrafted-plus-learned feature fusion (Kodandaram 2023) or MLLM prompting (DPGuard, DeceptiLens). General document/screen encoders (LayoutLMv3, Pix2Struct, ScreenAI, Donut) are plausible backbones, but none has been benchmarked on dark patterns.

### Cited Findings
- **Kodandaram, Sunkara, Jayarathna, Ashok, "Detecting Deceptive Dark-Pattern Web Advertisements for Blind Screen-Reader Users", J. Imaging 9(11):239, 2023** [V]. Multimodal combination of handcrafted and automatically extracted features to judge whether an ad is contextually deceptive. **F1 0.86 on the test set, 0.88 in the wild**. Code and data via Google Drive. — [DOI 10.3390/jimaging9110239 via NSF PAR](https://par.nsf.gov/biblio/10497797); [deceptive.design](https://deceptive.design/articles/detecting-deceptive-dark-pattern-web-advertisements-for-blind-screen-reader-users)
- **DeceptiLens (Kocyigit et al., FAccT 2025)** [V-snippet]. Uses MLLMs rather than trained fusion, and argues that single-model and rule-based methods lack multimodality. — [FAccT PDF](https://orbilu.uni.lu/bitstream/10993/65940/1/ACM%20FAcCT%202025%20-%20Emre%20Kocyigit.pdf); [Kocyigit PhD thesis 2025](https://orbilu.uni.lu/handle/10993/67869)
- **Kashaf Saleem thesis**: three targeted searches returned nothing. The only text-transformer results were Yada (RoBERTa 0.975 acc, text only) and arXiv 2406.01608 (BERT, 96% acc, text only). — [arXiv 2211.06543](https://arxiv.org/pdf/2211.06543); [arXiv 2406.01608](https://arxiv.org/html/2406.01608v1)
- **ScreenAI (Google, arXiv 2402.04615)** [V]. 5B VLM: the PaLI architecture plus Pix2Struct flexible patching. Pretraining includes a *screen annotation* task (UI element type and location). Reports SOTA on Multipage DocVQA, WebSRC and MoTIF. Weights not released [U]. — [arXiv 2402.04615](https://arxiv.org/pdf/2402.04615)
- **Pix2Struct (Lee et al., ICML 2023, arXiv 2210.03347)** [U]. Screenshot-parsing pretraining (masked HTML-to-image), variable-resolution patching. Base/large checkpoints exist on HF, including widget-captioning and screen2words fine-tunes. — [arXiv 2210.03347](https://arxiv.org/abs/2210.03347)
- **LayoutLMv3 (Huang et al., ACM MM 2022, arXiv 2204.08387)** [U]. Unified text+layout+image-patch transformer that needs OCR tokens and boxes. Strong on forms and documents. Licence is CC BY-NC-SA (non-commercial). — [arXiv 2204.08387](https://arxiv.org/abs/2204.08387)
- **Donut (Kim et al., ECCV 2022, arXiv 2111.15664)** [U]. OCR-free Swin encoder plus BART decoder for documents. No box output by default. — [arXiv 2111.15664](https://arxiv.org/abs/2111.15664)
- **CLIP (Radford et al., 2021, arXiv 2103.00020)** [U]. Contrastive image-text model. Usable for zero-shot crop classification ("a pre-checked checkbox", "a countdown timer"), but weak on fine text in screenshots. — [arXiv 2103.00020](https://arxiv.org/abs/2103.00020)
- **Spotlight (Li & Li, ICLR 2023, arXiv 2209.14927)** [U] and **Screen2Words (Wang et al., UIST 2021, arXiv 2108.03353)** [U]. Region-focused UI VLM and screen summarisation, both from Google, on Rico. — [Spotlight](https://arxiv.org/abs/2209.14927); [Screen2Words](https://arxiv.org/abs/2108.03353)

### Inferences
- A 98.56%-accuracy ViT+RoBERTa claim is plausible only for screenshot-level or crop-level classification on a curated split. It would not transfer to open-web localization (compare AidUI at 0.12 F1 under AppRay's cross-dataset test [S]).
- For DPH, the cheapest "fusion" is crop + OCR text + a small classifier (DistilBERT or CLIP head), which matches the Bajaj design. LayoutLMv3's NC licence and OCR dependency make it a poor fit.

### Gaps
- Saleem thesis: not indexed. Ask the user for the PDF.
- No head-to-head of LayoutLMv3/Pix2Struct/CLIP on ContextDP was found.

---

## Q3. Generic UI understanding / screen parsers as a first stage (OmniParser, Ferret-UI, ScreenSpot, Rico/WebUI, UIED, set-of-marks)

### Takeaway
OmniParser V2 (fine-tuned YOLOv8 + Florence-2 captioner) is the most practical drop-in first stage. It runs at 0.6–0.8 s/frame on an A100/4090 and greatly improves GPT-4V grounding. Its detector weights are AGPL. Ferret-UI and grounding VLMs (Ferret-UI Lite 3B: 91.6% ScreenSpot-V2) show that small models can now ground elements well. Set-of-Mark prompting is the standard way to feed detector boxes to a VLM.

### Cited Findings
- **OmniParser (Lu, Yang, Shen, Awadallah, Microsoft, arXiv 2408.00203)** [V]. Icon/interactable detector plus functional-description captioner. Works from the screenshot only, with no DOM. Greatly improves GPT-4V on ScreenSpot. On Mind2Web/AITW it beats GPT-4V baselines that use extra inputs. A third-party summary says adding local semantics raised GPT-4V accuracy from 0.705 to 0.938 on SeeAssign [S]. — [arXiv 2408.00203](https://arxiv.org/abs/2408.00203); [review](https://www.themoonlight.io/review/omniparser-for-pure-vision-based-gui-agent)
- **OmniParser V2** [V-model card]. Fine-tuned YOLOv8 plus Florence-2 base. **0.6 s/frame on A100, 0.8 s on a 4090**, 60% faster than V1. **39.6 avg on ScreenSpot-Pro** (with GPT-4o). icon_detect is **AGPL**, icon_caption is MIT. Replicate's T4 host takes up to about 12 s per prediction. — [HF mirror](https://huggingface.co/yuxin111222/OmniParser-v2.0); [Azure Labs](https://labs.ai.azure.com/innovations/omniparserv2/); [Replicate](https://replicate.com/microsoft/omniparser-v2)
- **Ferret-UI (Apple, ECCV 2024, arXiv 2404.05719)** [V]. "Any-resolution" handling of elongated screens, a 14-task referring/grounding benchmark, and parity with GPT-4V on basic tasks. **Ferret-UI 2** extends to iPhone, Android, iPad, web and AppleTV [U: arXiv 2410.18967]. **Ferret-UI Lite** (3B, arXiv 2509.26539): **91.6% ScreenSpot-V2, 53.3% ScreenSpot-Pro, 61.2% OSWorld-G** [V]. — [arXiv 2404.05719](https://arxiv.org/pdf/2404.05719); [arXiv 2509.26539](https://arxiv.org/html/2509.26539v1)
- **ScreenSpot-Pro (arXiv 2504.07981)** [V]. 1,581 instructions on full-screen high-resolution screenshots from 23 professional apps. Original ScreenSpot used cropped local areas. — [arXiv 2504.07981](https://arxiv.org/pdf/2504.07981v1.pdf)
- **ScreenSpot / SeeClick (Cheng et al., ACL 2024, arXiv 2401.10935)** [U]. Original GUI grounding benchmark covering mobile, desktop and web. — [arXiv 2401.10935](https://arxiv.org/abs/2401.10935)
- Other grounding VLMs [U]: **OS-Atlas** ([2410.23218](https://arxiv.org/abs/2410.23218)), **ShowUI** 2B ([2411.17465](https://arxiv.org/abs/2411.17465)), **UI-TARS** ([2501.12326](https://arxiv.org/abs/2501.12326)). All are open-weight Qwen2-VL derivatives that output click coordinates or boxes.
- **WebUI (Wu et al., CHI 2023, arXiv 2301.13280)** [V]. About 400k rendered web pages with auto-extracted DOM metadata, crawled for about $500. Web pretraining helps element detection, screen classification and similarity. One summary reports detection mAP rising from 0.77 to 0.81 [S]. — [arXiv 2301.13280](https://arxiv.org/abs/2301.13280); [project](https://uimodeling.github.io)
- **Rico (Deka et al., UIST 2017)** [U]. 66k+ Android screens with view hierarchies, pre-2021. It underlies UIED, Screen2Words and Spotlight.
- **Set-of-Mark prompting (Yang et al., arXiv 2310.11441)** [V]. Overlays numbered marks on SAM/SEEM regions. GPT-4V RefCOCOg grounding rose from 25.7% to 86.4% [S figure], beating fine-tuned SOTA zero-shot. Limitation: marks that overlap become ambiguous. — [arXiv 2310.11441](https://arxiv.org/pdf/2310.11441)
- **SusBench (arXiv 2510.11035)** [V-snippet]. An agent's bbox omitted a small "Advertisement" label, which may have led it to treat a fake ad as a checkout button. This shows that element cropping can drop the context that matters. — [arXiv 2510.11035](https://arxiv.org/pdf/2510.11035)

### Inferences
- DPH already has the DOM, which gives exact boxes for free. A vision parser like OmniParser matters mainly for canvas/image content and for cross-checking. A DOM-derived Set-of-Mark overlay (numbered boxes on the screenshot) is the cheapest first stage. The VLM then returns mark IDs instead of raw coordinates, which removes most box-regression error from local VLMs.

### Gaps
- No public latency figures were found for OmniParser on consumer CPUs or laptop GPUs.

---

## Q4. Detection + crop + classify cascades vs whole-screenshot VLM prompting

### Takeaway
No study compares the two head-to-head on dark patterns. Indirect evidence favours a cascade (or marks plus a VLM) for *localization*. Giving GPT-4V parsed elements and local semantics substantially improves grounding (OmniParser, SoM). Cascades also run far faster: YOLO at 40 FPS versus seconds per VLM call. Whole-screenshot VLMs keep the context advantage (relational patterns such as visual interference and comparison prevention), and cropping can lose decisive cues.

### Cited Findings
- Detector-only speed: 40.5 FPS (YOLOv12x). — [arXiv 2512.18269](https://arxiv.org/abs/2512.18269)
- Parser-plus-VLM: 0.6–0.8 s parse time, then the VLM call. Accuracy gains over raw GPT-4V on ScreenSpot and Mind2Web. — [OmniParser](https://arxiv.org/abs/2408.00203); [V2 card](https://huggingface.co/yuxin111222/OmniParser-v2.0)
- Marks improve grounding far more than raw coordinates (25.7% to 86.4%) [S]. — [SoM](https://arxiv.org/pdf/2310.11441)
- Cascade DP systems trail on cross-dataset generalization (AidUI 0.12, UIGuard 0.30 F1 versus AppRay 0.76 micro) [S]. — [Emergent Mind](https://www.emergentmind.com/topics/visual-dark-pattern-detection-framework)
- Cropping risk: lost labels led to agent deception. — [SusBench](https://arxiv.org/pdf/2510.11035)
- Purpose-built YOLO lacks intent and context understanding [S]. — [Emergent Mind](https://www.emergentmind.com/topics/visual-dark-pattern-detection-framework)

### Inferences (for DPH)
- Recommended hybrid:
  1. DOM boxes (plus optionally OmniParser or a Jang-dataset YOLO for image-only regions) produce numbered candidates.
  2. A Set-of-Mark screenshot is sent to the local VLM, which returns `{mark_id, category, evidence}`.
  3. For low-confidence marks, a second pass sends the crop with padding so surrounding labels are kept.
- This keeps the whole-page context while removing box regression.
- Keep whole-screenshot prompting for relational categories, and use crop classification for element-local ones (pre-checked boxes, countdowns, confirmshaming text).

### Gaps
- No dark-pattern benchmark measures cascade versus end-to-end VLM accuracy and latency on the same data. DPH's own eval-lab could produce this comparison as a novel contribution.
