# LLM/VLM-based dark pattern detection and evaluation (2023 to Nov 2026): methods beyond zero-shot

Context: the project zero-shot prompts a local Qwen ~9B VLM with a 19-category taxonomy. Papers already covered in `detection_tools_models.md` and `multipage_flows_agents.md` (AidUI, AppRay, DPGuard, MAS-DPD, SusBench, DECEPTICON, TrickyArena/Ersoy, Tang/Ye, DUDE, Don't Detect) are listed here briefly, and only for their *method* lessons.

## 1. LLM/VLM detection papers: approaches, prompting, models, data, metrics

### Takeaway
The best-performing systems do not prompt a VLM with a raw screenshot plus a taxonomy. They use a vision front-end (OCR and a UI element detector) that turns the screenshot into a text element map. On top of that they add few-shot and CoT prompts, a second-pass verifier, and distillation into small fine-tuned models. AutoBot reports F1 0.93 this way, while direct screenshot-to-VLM baselines (DPGuard, MAS-DPD) land around 0.35 to 0.61.

### Cited Findings
- **AutoBot** (Nayak, Zhang, Wani, Khandelwal, Fawaz; ACM CCS 2025):
  - Pipeline: Google Vision OCR, colour estimation, and an ensemble of three YOLOv10 detectors (7 element types, including checked/unchecked checkbox, radio and toggle) produce a text "ElementMap". A language module then gives each element a category, subtype and reasoning, using a chain-of-thought plus few-shot system prompt. It does not need the HTML. — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4)
  - Teacher and verifier: Gemini 1.5 Pro is the labeller. Gemini 2.0 Flash-Thinking re-checks the flagged elements, which "substantially reduced false positives". — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4)
  - Distillation: Qwen2.5-1.5B was fully fine-tuned on about 34.7M tokens for 2 epochs, with non-deceptive rows undersampled to about 55%. Flan-T5 was trained multi-task. Splitting category and subtype into separate tasks raised held-out accuracy from about 48% to about 95%. Each element gets 4 neighbouring elements as context. — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4)
  - Data: about 62K synthetic screenshots (from 7.5K v0-generated sites) train the detectors. The distillation set covers 11,118 sites (Tranco and Shopify), over 92% non-deceptive before undersampling. Evaluation sets: 1.5K real-UI screenshots, LangEval (200 sites) and D3 (1,152 sites). Taxonomy: 4 categories and 11 subtypes, static patterns only. — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4)
  - Results: on vision, the YOLO ensemble scores F1 0.91 against 0.57 for zero-shot Molmo. On the language stage, binary F1 is Gemini 0.92, Qwen-1.5B 0.82 and T5 0.77. End-to-end on D3 it is Gemini 0.93, Qwen 0.84 and T5 0.82. The DPGuard (direct VLLM prompting) macro score is 0.345, with subtype F1 near 0 on trick wording and pre-selection. GPT-4.5 and Gemini 2.5 Pro were shown hallucinating patterns qualitatively. — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4); [UW news (93% on 1,100+ sites)](https://engineering.wisc.edu/news/new-tool-illuminates-dark-website-patterns-designed-to-scam-you-and-steal-your-data)
  - Failure modes: low F1 on pre-selection and hidden costs. Benign product placement gets flagged as disguised ads. Nudge and forced action are confused on cookie notices. Cost text on Wikipedia triggered a "trick wording" false positive. Unchecked radio buttons and checkboxes are misdetected. — [arXiv 2411.07441v4](https://arxiv.org/html/2411.07441v4)
- **DeceptiLens** (Kocyigit, Rossi et al.; ACM FAccT 2025): GPT-4o with CoT and RAG over UI screenshots. It detects, categorises and explains each pattern, and experts judged the explanations. The authors released an expert-labelled UI dataset and an AI-explanation dataset. I did not obtain F1 numbers. — [ACM DOI 10.1145/3715275.3732129](https://dl.acm.org/doi/pdf/10.1145/3715275.3732129); [ORBilu PDF](https://orbilu.uni.lu/bitstream/10993/65940/1/ACM%20FAcCT%202025%20-%20Emre%20Kocyigit.pdf); [deceptive.design summary](https://deceptive.design/articles/deceptilens-an-approach-supporting-transparency-in-deceptive-pattern-detection-based-on-a-multimodal-large-language-model)
- **MAS-DPD**: a zero-shot multi-agent LVLM system, evaluated on 162 ContextDP web screenshots. Micro F1 0.61 (precision 0.50, recall 0.78), so it over-flags. It struggles with checkbox and toggle states and fails entirely on auto-play. — [ACM DL 10.1145/3807246.3807265](https://dl.acm.org/doi/10.1145/3807246.3807265)
- **DPDGPT** (Information and Software Technology, 2025): a multimodal LLM pipeline with Initial Inference, then Verification, then a CoT "Advanced Inference" stage that runs only when the first two fail. I could not retrieve the metrics (403). — [ScienceDirect S0950584925002757](https://www.sciencedirect.com/science/article/abs/pii/S0950584925002757)
- **"UX experts vs. AI"** (Nwokeji et al., AI and Ethics, 2026): GPT-4.1 generated 200 paired dark and benign UIs, and 200 human-made screenshots came from ContextDP/AidUI. Each side detected the other's patterns ("cross-origin"), using zero-shot and few-shot CoT prompts. UX experts detecting LLM-made patterns scored significantly higher than the LLM detecting human-made ones. I did not obtain exact numbers. — [Springer s43681-026-01151-x](https://link.springer.com/article/10.1007/s43681-026-01151-x); [deceptive.design summary](https://deceptive.design/articles/ux-experts-vs-ai-exploring-the-performance-of-large-language-models-and-humans-on-detecting-dark-patterns)
- **"On the Suitability of LLM-Driven Agents for Dark Pattern Audits"** (Chen Sun et al., PoPETs 2026): tests a ladder of prompts (zero-shot, few-shot, role, structured CoT). Adding structured CoT gave the best mean performance. Reliability "depends critically" on domain-specific few-shot grounding and reasoning scaffolds. Code is public. — [PoPETs 2026-0152 PDF](https://petsymposium.org/popets/2026/popets-2026-0152.pdf); [GitHub chensun96/agentic-dark-pattern-audits](https://github.com/chensun96/agentic-dark-pattern-audits)
- **"Detecting Dark Patterns Using Generative AI: Some Preliminary Results"** (2023): few-shot prompting with definitions and examples reached a 92.57% identification rate. The model and baseline are unclear, so treat this weakly. — [ResearchGate 375968248](https://www.researchgate.net/publication/375968248_Detecting_Dark_Patterns_Using_Generative_AI_Some_Preliminary_Results)
- **Prior-note systems** (method lessons only):
  - DPGuard: direct VLLM screenshot prompting. — [arXiv 2501.13351](https://arxiv.org/abs/2501.13351)
  - AidUI: CV plus NLP heuristics on 10 patterns. — [arXiv 2303.06782](https://www.arxiv.org/pdf/2303.06782)
  - AppRay: an LLM-guided app explorer plus a contrastive classifier, for dynamic patterns. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084)
  - "Don't Detect, Just Correct": LLMs rewrite the UI instead of classifying it. — [RWTH](https://hci.rwth-aachen.de/dont-detect)
- **DarkSurfer**: I found no source under this name (see Gaps).

### Inferences
- AutoBot's language-stage numbers suggest that a 1.5B text model fed a good element map does better than larger VLMs reading pixels directly. For a local Qwen 9B VLM, the largest single lever is likely to add OCR and element-state extraction (especially checkbox and toggle state) and pass it in as structured text alongside the image.
- Every system that reports high precision has a second pass: a verifier model (AutoBot) or a verification stage (DPDGPT).

### Gaps
- DarkSurfer: no paper or tool was found under that name.
- I could not read the DeceptiLens F1, DPDGPT, the UX-vs-AI numbers, or the per-level PoPETs figures (PDF unreadable or 403).
- No paper reports a GPT-4V-specific (2023 model) dark-pattern evaluation. The VLM evaluations found use GPT-4o, GPT-4.1, Gemini or Molmo.

## 2. Techniques beyond zero-shot: what evidence exists

### Takeaway
Direct dark-pattern evidence supports four things: few-shot plus structured CoT (PoPETs 2026), RAG with exemplars and definitions (DeceptiLens), verifier second passes (AutoBot, DPDGPT), and task decomposition (AutoBot's split heads). Distillation from teacher-LLM labels into small models works (AutoBot). I found no published LoRA/QLoRA fine-tune of Qwen2-VL, Qwen2.5-VL, LLaVA, Florence-2 or PaliGemma for dark patterns specifically. That is an open niche, and evidence for it has to come from adjacent UI-model work.

### Cited Findings
- **Few-shot and CoT ladder:** structured CoT plus few-shot gave the highest mean in agentic audits. — [PoPETs 2026-0152](https://petsymposium.org/popets/2026/popets-2026-0152.pdf)
- **Retrieval augmentation:** GPT-4o with CoT plus RAG (DeceptiLens). — [ACM FAccT 2025](https://dl.acm.org/doi/pdf/10.1145/3715275.3732129)
- **Verifier / second pass:** a reasoning-model re-check of flagged elements substantially cut false positives. — [AutoBot](https://arxiv.org/html/2411.07441v4). DPDGPT verifies, then falls back to CoT. — [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0950584925002757)
- **Decomposition over a joint label:** separate category and subtype tasks raised T5 accuracy from about 48% to about 95%. Undersampling the negative class was also needed (over 92% of rows were benign). — [AutoBot](https://arxiv.org/html/2411.07441v4)
- **Distillation:** Gemini labels on 11K sites trained Qwen2.5-1.5B to end-to-end F1 0.84, against 0.93 for the teacher. — [AutoBot](https://arxiv.org/html/2411.07441v4)
- **Guardrail second LLM (agents):** a secondary-LLM check cut dark-pattern effectiveness on agents by 28.6% on average. — [DECEPTICON](https://arxiv.org/html/2512.22894)
- **Training against deception:** DUDE uses hybrid-reward learning with asymmetric penalties, plus "experience summarisation" that turns failures into reusable guidance (a retrieval-like memory). It cut susceptibility by 53.8% on the RUC benchmark (1,407 scenarios). — [arXiv 2605.09497](https://arxiv.org/abs/2605.09497)
- **General techniques (not dark-pattern-specific), for design reference:**
  - Self-consistency voting. — [arXiv 2203.11171](https://arxiv.org/abs/2203.11171)
  - Chain-of-Verification. — [arXiv 2309.11495](https://arxiv.org/abs/2309.11495)
  - Set-of-Mark visual prompting (numbered element overlays improve VLM grounding). — [arXiv 2310.11441](https://arxiv.org/abs/2310.11441)
  - UI-specialised VLMs fine-tuned on screens: ScreenAI ([arXiv 2402.04615](https://arxiv.org/abs/2402.04615)), Ferret-UI ([arXiv 2404.05719](https://arxiv.org/abs/2404.05719)), SeeClick ([arXiv 2401.10935](https://arxiv.org/abs/2401.10935)), CogAgent ([arXiv 2312.08914](https://arxiv.org/abs/2312.08914)) and ShowUI, built on Qwen2-VL-2B ([arXiv 2411.17465](https://arxiv.org/abs/2411.17465)).
- **LoRA recipes for Qwen2.5-VL** exist: 4-bit QLoRA on a 12GB GPU; structured JSON extraction fine-tunes. — [Datature](https://datature.io/blog/how-to-fine-tune-qwen2-5-vl); [Roboflow](https://blog.roboflow.com/fine-tune-qwen-2-5/); [GitHub Finetune-Qwen2.5-VL](https://github.com/sandy1990418/Finetune-Qwen2.5-VL)

### Inferences
- These steps, ordered by expected gain per effort for this project:
  1. Element/OCR preprocessing plus Set-of-Mark IDs.
  2. Per-category definitions with 1 to 3 retrieved exemplars, instead of all 19 categories at once.
  3. A verifier pass that re-checks only positives, to fight over-flagging.
  4. Constrained JSON with an explicit "none" option.
  5. Later, a QLoRA fine-tune of the Qwen VLM on teacher-labelled (Gemini/GPT) data, following AutoBot's distillation recipe.
- AutoBot's split-head result argues for per-category binary questions, or a hierarchical category-then-subtype scheme, over one 19-way multi-label output for small models. It does cost more inference calls.

### Gaps
- No paper directly measures self-consistency, constrained decoding, or per-category binary vs multi-label on dark-pattern data.
- No dark-pattern fine-tunes were found for Qwen-VL, LLaVA, Florence-2 or PaliGemma.

## 3. Agents, dynamic flows, LLM-output dark-pattern benchmarks, and failure modes

### Takeaway
Agent benchmarks consistently show LLM agents being manipulated by dark patterns more often than humans. DECEPTICON reports over 70% of tasks steered, against 31% for humans, and susceptibility grows with model size and reasoning. LLM-output benchmarks (DarkBench, DarkBench+, DarkPatterns-LLM) are a separate track: they measure dark patterns *produced by* chatbots, not UI detection. The recurring failure modes are hallucinated or over-flagged patterns, misread element states, and blindness to dynamic or temporal patterns.

### Cited Findings
- **DECEPTICON** (ICLR 2026): 700 tasks (600 generated, 100 real). Dark patterns steer agents in over 70% of tasks, against a human average of 31%. Effectiveness rises with model size and test-time reasoning. — [arXiv 2512.22894](https://arxiv.org/html/2512.22894); [ICLR PDF](https://proceedings.iclr.cc/paper_files/paper/2026/file/9afca5107064eb89546fabb4abc379a7-Paper-Conference.pdf); [site](https://agentdarkpatterns.org/)
- **"Investigating the Impact of Dark Patterns on LLM-Based Web Agents"** (TrickyArena, run with LiteAgent; IEEE S&P 2026): 6 generalist agents tested on controlled web apps; dark patterns degrade their performance. — [arXiv 2510.18113](https://arxiv.org/pdf/2510.18113)
- **"Dark Patterns Meet GUI Agents"** (Ye/Tang et al., ACM CHI 2026): 6 agents and 16 pattern types. Agents prioritise task completion. They often avoid a manipulation without recognising it, and only end-to-end agents use task termination as a protection. Human oversight was also studied. — [arXiv 2509.10723](https://arxiv.org/pdf/2509.10723); [ACM 10.1145/3772318.3791568](https://dl.acm.org/doi/10.1145/3772318.3791568)
- **SusBench**: 313 tasks on 55 live websites, covering 9 pattern types, for computer-use agents. — [arXiv 2510.11035](https://arxiv.org/pdf/2510.11035)
- **DarkBench** (ICLR 2025 oral): 660 prompts in 6 categories (brand bias, user retention, sycophancy, anthropomorphism, harmful generation, sneaking) across 14 LLMs. Dark patterns appear in 48% of outputs, and sneaking is the most common at 79%. The two figures measure different things. — [arXiv 2503.10728](https://arxiv.org/abs/2503.10728); [ICLR](https://iclr.cc/virtual/2025/oral/31771)
- **DarkBench+** (AAAI-26, Alignment track): bilingual Chinese/English, 10 categories and 24 subcategories, 2,088 instances, about 40 LLMs, with dimensions specific to reasoning models. — [AAAI OJS 41103](https://ojs.aaai.org/index.php/AAAI/article/view/41103)
- **DarkPatterns-LLM**: 401 expert-annotated instruction-response pairs across 7 harm categories (legal/power, psychological, emotional, physical, autonomy, economic, societal), for manipulative LLM output. — [arXiv 2512.22470](https://arxiv.org/html/2512.22470v1)
- **Failure modes in detectors:**
  - Hallucinated patterns from frontier VLMs (GPT-4.5, Gemini 2.5 Pro). — [AutoBot](https://arxiv.org/html/2411.07441v4)
  - Over-flagging: MAS-DPD precision 0.50 against recall 0.78. — [ACM](https://dl.acm.org/doi/10.1145/3807246.3807265)
  - Checkbox and toggle state errors, plus auto-play misses. — [MAS-DPD](https://dl.acm.org/doi/10.1145/3807246.3807265)
  - Weak results on pre-selection and hidden costs. — [AutoBot](https://arxiv.org/html/2411.07441v4)
  - Localization: zero-shot Molmo detection F1 0.57, against 0.91 for a trained YOLO. — [AutoBot](https://arxiv.org/html/2411.07441v4)
- **Reasoning cost:** more test-time reasoning made agents *more* susceptible in DECEPTICON. — [arXiv 2512.22894](https://arxiv.org/html/2512.22894)

### Inferences
- For multi-step flows such as cancellation and checkout, agent work points to splitting the system in two: an explorer agent that drives the flow, and a separate detector or guard model that judges each step. The project's Journey-mode lure guard already follows this pattern, and DECEPTICON's 28.6% guardrail reduction supports it.
- Do not assume a longer CoT helps on small local models. Measure accuracy against latency, since reasoning raised susceptibility in agents.

### Gaps
- No study quantifies bounding-box accuracy of VLM-native grounding (as opposed to a separate detector) for dark-pattern elements.
- Exact TrickyArena success-rate numbers were not retrieved.
