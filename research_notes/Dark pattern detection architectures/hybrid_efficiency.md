# Hybrid (Neuro-Symbolic / Cascade) Detection Pipelines and Small Local VLM Efficiency for Dark Patterns and GUI Understanding (2021–Nov 2026)

Verification note: all items below come from web-search result snippets and abstracts gathered this session (about 15 searches). No full PDFs were opened. Treat exact numbers as [S] (snippet-level), and check them against the paper before quoting them in the thesis. The earlier file `detection_tools_models.md` already covers Mathur 2019, Yada 2022, AidUI, UIGuard, AppRay, DPGuard, DECEPTICON and the extension landscape. Those are mentioned here only where their *architecture* matters.

## Q1. Hybrid dark-pattern pipelines (rules + ML, detector + LLM verifier, exemplar retrieval, multi-stage)

### Takeaway
Few dark-pattern papers are explicitly hybrid. The clearest published example is AppRay: an LLM explorer, then a contrastive multi-label classifier, then a rule-based cross-screen refiner that removes false positives. AidUI and UIGuard combine CV object detection, OCR/NLP and hand-written rules. Retrieval-augmented exemplar prompting exists only for *text* dark patterns (a CEUR 2025 paper). I found no peer-reviewed paper that does detector → VLM verifier on screenshots, which leaves a clear gap that the FYP can claim.

### Cited Findings
- AppRay (arXiv 2411.18084) has three stages. An LLM-guided app navigator explores the app. A contrastive-learning multi-label classifier scans each UI page. A **rule-based refiner** then checks the screens before and after, modelling the relationship between UIs, to remove false positives and raise precision. — [arXiv 2411.18084](https://arxiv.org/abs/2411.18084)
- An aggregator reports AppRay at micro/macro F1 0.76/0.62 over 18 classes, with AidUI at micro-F1 0.12 and UIGuard at 0.30 under AppRay's protocol. This conflicts with AidUI's self-reported F1 of 0.65, most likely because the protocols differ. Unverified. — [EmergentMind topic page](https://www.emergentmind.com/topics/visual-dark-pattern-detection-framework); [AidUI arXiv 2303.06782](https://arxiv.org/abs/2303.06782)
- AidUI (ICSE 2023) combines CV and NLP cues to detect, classify and localise 10 dark-pattern types. It reports P 0.66, R 0.67, F1 0.65 on ContextDP (175 mobile + 83 web screenshots, 301 instances). — [arXiv 2303.06782](https://arxiv.org/abs/2303.06782)
- A YOLOv12x detector was trained on 4,066 UI/UX screenshots from 194 websites, with classes Button, Checkbox, Input Field, Pop-up and QR Code. These are UI *components* rather than DP types, so it is a natural candidate generator for a later classifier. — [arXiv 2512.18269](https://arxiv.org/abs/2512.18269)
- Explainable RAG for multilingual dark-pattern auditing (CEUR Vol-4308, 2025) uses dense retrieval of labelled examples plus a locally hosted instruction LLM. It compares zero-shot, random few-shot and retrieval configurations, and deploys an SBERT-KNN setup on an augmented EC-DarkPattern test set. It is text only. — [CEUR-WS Vol-4308 paper1](https://ceur-ws.org/Vol-4308/paper1.pdf)
- DeceptiLens (ACM FAcCT 2025, Kocyigit et al.) uses a multimodal LLM that detects deceptive patterns and gives reasoning. It is a single-model approach, not a hybrid. Kocyigit's thesis argues that rule-based and single-model AI methods both struggle with the evolving, multimodal nature of DPs, and it uses LLM-based data augmentation to train detectors. — [FAcCT 2025 PDF](https://orbilu.uni.lu/bitstream/10993/65940/1/ACM%20FAcCT%202025%20-%20Emre%20Kocyigit.pdf); [Thesis](https://orbilu.uni.lu/handle/10993/67869)
- DECEPTICON finds that guardrail-LLM detection of dark patterns aimed at web agents ranged from 32% to 71% accuracy depending on the model. Environment-embedded DPs were hardest. — [arXiv 2512.22894](https://arxiv.org/abs/2512.22894)
- Sun, Vekaria and Nithyanand (Mar 2026) evaluate LLM browser agents for DP audits of CCPA access portals. Their failure analysis spans the observation, reasoning and action stages. — [arXiv 2603.03881](https://arxiv.org/abs/2603.03881)
- PatternShield (GitHub, not peer reviewed) runs rules first, then LLM semantic enrichment, then a merge step. The LLM label overrides when its confidence is 0.70 or higher, and the two confidences are averaged when the labels agree. — [GitHub PatternShield](https://github.com/hiteshjakhar29/PatternShield)

### Inferences
- A defensible FYP architecture: (1) deterministic DOM/text rules and cheap detectors propose candidates such as countdown timers, pre-ticked boxes and price deltas. (2) A small VLM classifies each cropped candidate. (3) Optional cross-step/rule refinement, as in AppRay, removes false positives. Each stage has precedent, but no one paper combines them for web screenshots with a local VLM.
- Rule-based refiners mainly buy precision, so recall must come from the candidate generator.

### Gaps
- No paper found that uses retrieval of labelled *screenshot* exemplars for DP VLM prompting.
- No dark-pattern knowledge-graph detection paper surfaced.
- AppRay's per-stage ablation (with and without the refiner) was not verified.

## Q2. Transferable GUI/web techniques (SoM, OmniParser, candidate extraction, cascades, token reduction, caching, structured decoding, thinking budgets)

### Takeaway
GUI-agent work strongly supports "candidate extraction, then choose among marked candidates". This holds for Set-of-Mark, OmniParser + GPT-4V and MindAct's DeBERTa ranker + LLM multiple choice. GUI-specific visual-token pruning gives roughly 30% token cuts at about 99% accuracy retention. Several 2025–26 papers show that long "thinking" can *hurt* perception-heavy tasks. Free-reasoning-then-format usually beats strict format constraints for reasoning tasks, but short classification outputs are less affected.

### Cited Findings
- **Set-of-Mark (SoM)** splits an image into regions and overlays speakable marks (numbers, boxes, masks). Zero-shot GPT-4V with SoM beats the SOTA fully fine-tuned referring-expression model on RefCOCOg. — [arXiv 2310.11441](https://arxiv.org/abs/2310.11441); [GitHub microsoft/SoM](https://github.com/microsoft/SoM)
- **OmniParser** is a fine-tuned interactable-icon detector plus an icon-caption model. GPT-4V picks a box ID instead of coordinates, which "significantly improves" ScreenSpot. With local semantics it beats GPT-4V+SoM that uses ground-truth HTML boxes. A third-party review reports SeeAssign accuracy rising from 0.705 to 0.938 (unverified). — [arXiv 2408.00203](https://arxiv.org/abs/2408.00203); [project page](https://microsoft.github.io/OmniParser)
- **MindAct (Mind2Web, NeurIPS 2023)** has a fine-tuned small cross-encoder LM (DeBERTa) that scores each DOM element against the task and keeps the top-k. An LLM then solves element choice as multiple-choice QA, with 5 candidates per round in AgentBench. The motivation is that real pages hold thousands of elements, too costly for an LLM context. It beats both pure-classification and direct-generation baselines. — [arXiv 2306.06070](https://arxiv.org/abs/2306.06070); [AgentBench 2308.03688](https://arxiv.org/abs/2308.03688)
- Dual-VCR (CVPR 2024) adds visual and neighbour-element context to the MindAct ranker and consistently improves it across cross-task, website and domain splits. — [arXiv 2402.04476](https://arxiv.org/abs/2402.04476)
- **ShowUI** uses UI-guided visual token selection: a connected graph over same-colour patches removes about 33% of redundant visual tokens in training and gives a 1.4x speed-up. — [ShowUI arXiv 2411.17465](https://arxiv.org/abs/2411.17465)
- **AQuaUI** (training-free adaptive quadtree) reports on GUI-Owl-1.5-32B up to 13.22% speed-up and 29.52% fewer visual tokens while keeping 99.06% of full-token performance. It notes that generic FastV can degrade severely on GUI benchmarks. — [arXiv 2605.19260](https://arxiv.org/abs/2605.19260)
- **GUIPruner** (training-free, high-res GUI) warns that pruning can break the grid integrity needed for coordinate grounding and cause spatial hallucinations. — [arXiv 2602.23235](https://arxiv.org/abs/2602.23235)
- A study on historical screenshots finds random pruning preserves spatial structure well. Giving more tokens to recent screenshots and compressing older ones leaves performance nearly unchanged. — [arXiv 2603.26041](https://arxiv.org/abs/2603.26041)
- **Cascades:** FrugalGPT-style cascades learn a deferral scorer from the prompt and output. Token-level-uncertainty deferral is studied in "Language Model Cascades: Token-level uncertainty and beyond". The claim that cascades cut cost by up to 98% at best-model quality is second-hand. — [arXiv 2404.10136](https://arxiv.org/abs/2404.10136); [FrugalGPT arXiv 2305.05176](https://arxiv.org/abs/2305.05176)
- Cascades with abstention add an abstain threshold below each deferral threshold. — [arXiv 2502.09054](https://arxiv.org/abs/2502.09054)
- **Thinking vs perception:**
  - DatBench names an "overthinking penalty": test-time compute helps reasoning tasks but hurts perception tasks, and incorrect thinking responses use about 14x more tokens. — [arXiv 2601.02316](https://arxiv.org/abs/2601.02316)
  - "More Thought, Less Accuracy?" (ICLR 2026) describes "visual forgetting" as reasoning grows longer. Perception errors dominate on fine-grained benchmarks (MMStar, HallusionBench) and are often fixed by truncating reasoning. The proposed VAPO gains 2–4%. — [arXiv 2509.25848](https://arxiv.org/abs/2509.25848)
  - A controlled instruct-vs-thinking study argues for routing deliberation only to instances where it helps. — [arXiv 2511.15613](https://arxiv.org/abs/2511.15613)
  - Wang et al. (ACL 2026) find about 80% of ARC-style failures are perception errors. — [ACL 2026](https://preview.aclanthology.org/ingest-acl/2026.acl-long.826/)
- **Structured decoding:** "Let Me Speak Freely?" (EMNLP 2024 Industry) finds reasoning declines under format restrictions, with stricter constraints causing more degradation. Free answer followed by a conversion step stays close to free-form, and looser JSON schemas reduce prompt sensitivity. — [arXiv 2408.02442](https://arxiv.org/abs/2408.02442)
- **Prefix caching for images:** vLLM automatic prefix caching puts an image hash into the block key, so a repeated system prompt, few-shot block or identical screenshot can reuse KV cache. — [vLLM docs](https://docs.vllm.ai/en/v0.8.5/design/v1/prefix_caching.html)

### Inferences
- For DPH: render DOM candidates as SoM marks or crops, then ask the VLM for a short label per mark. This matches MindAct/OmniParser evidence and limits output tokens, which is what matters at about 33 tok/s.
- Turn thinking off, or cap it, for per-element perception classification. Reserve reasoning for ambiguous cases flagged by low confidence (a cascade).
- Keep system prompt and exemplars as a fixed prefix to exploit prefix caching. Put the variable screenshot last.
- Use JSON-schema constraints only for the final short label. The per-label reason can be a short free-text field.

### Gaps
- No measured speed-up numbers for multimodal prefix caching were found.
- No paper found evaluating early exit specifically for GUI classification.
- No measured accuracy for SoM vs raw screenshot on small (7–8B) open VLMs.

## Q3. Efficiency of small VLMs (Qwen2.5/3-VL, Florence-2, SmolVLM, MiniCPM-V, PaliGemma), quantization, fine-tuning vs prompting, distillation

### Takeaway
Specialised fine-tuned GUI models at 3–8B regularly beat larger general models on grounding (Ferret-UI Lite 3B at 53.3% on ScreenSpot-Pro, ahead of UI-TARS-1.5-7B; OS-Atlas-7B; UGround-7B). This supports fine-tuning or distilling a small model over prompting a larger one for narrow UI classification. Quantization evidence for VLMs specifically is thin. The best proxy, Qwen2 7B text, shows about a 2.8-point average drop at Int4 (GPTQ/AWQ).

### Cited Findings
- **Ferret-UI Lite (3B)** reaches 53.3% on ScreenSpot-Pro, more than 15 points above UI-TARS-1.5-7B. On OSWorld navigation it only matches UI-TARS-1.5-7B, so grounding wins don't fully transfer to agent tasks. — [arXiv 2509.26539](https://arxiv.org/abs/2509.26539)
- **UGround-V1-7B** (Qwen2-VL base) averages 84.0 on ScreenSpot with GPT-4o as planner, vs OS-Atlas-Base-7B at 83.7. — [HF model card](https://huggingface.co/osunlp/UGround-V1-7B)
- **OS-Atlas-Base-7B** scores 82.47% average in the standard setting vs UGround-7B 73.30% (as reported by OS-Atlas). GPT-4o + OS-Atlas-7B reaches a 14.63% OSWorld success rate. — [OS-Atlas arXiv 2410.23218](https://arxiv.org/abs/2410.23218)
- **GoClick** is a lightweight element-grounding model trained on 3.8M samples, and it re-trains UGround-7B and others on the same data for a fair comparison. — [arXiv 2604.23941](https://arxiv.org/abs/2604.23941)
- **GUI-Owl-1.5** (Qwen3-VL based) scores 52.3 on OSWorld-Verified for 8B-Instruct and 52.9 for 8B-Thinking. Thinking adds only about 0.6 points at much higher token cost. — [arXiv 2602.16855](https://arxiv.org/abs/2602.16855)
- **Qwen3-VL Technical Report** covers dense 2B/4B/8B/32B models in Instruct and Thinking variants with GUI/agent benchmarks (ScreenSpot-Pro, OSWorld-G, AndroidWorld). The 8B numbers could not be read reliably from the snippet. — [arXiv 2511.21631](https://arxiv.org/abs/2511.21631)
- **SmolVLM** uses 81 visual tokens per 384×384 patch, with larger images split into patches. Launch coverage contrasts this with about 16k tokens for Qwen2-VL on a comparable image. — [HF SmolVLM-Base](https://huggingface.co/HuggingFaceTB/SmolVLM-Base); [Notebookcheck](https://www.notebookcheck.net/Hugging-Face-announces-new-open-source-vision-language-model-SmolVLM.927144.0.html)
- **Florence-2** comes in base (~230M) and large (~770M) sizes, and has been fully fine-tuned on a single RTX 4090 for engineering-drawing extraction. This makes it a cheap candidate-generator or OCR stage. — [arXiv 2411.03707](https://arxiv.org/abs/2411.03707)
- **Quantization:**
  - Qwen official benchmark: Qwen2-7B-Instruct averages 66.9 at BF16 vs 64.1 at GPTQ-Int4 and AWQ-Int4 (text benchmarks). — [Qwen docs](https://qwen.readthedocs.io/en/latest/getting_started/quantization_benchmark.html)
  - SalQ-VLM evaluates INT3 on Qwen2.5-VL-7B (68.55 average with its method). For the 32B model, FP 75.51 vs INT3 74.31. — [arXiv 2508.03351](https://arxiv.org/abs/2508.03351)

### Inferences
- With 8K context and about 33 tok/s, the main cost is visual prefill plus generated tokens. Cropping to candidates, capping image resolution (min/max pixels) and short constrained outputs give larger wins than model choice.
- Distillation path: label crops with a stronger model or human gold, then fine-tune Qwen2.5/3-VL-3B/7B with LoRA, or train a SmolVLM/Florence-2 classifier. GUI-grounding results above suggest a small specialised model can match or beat a prompted larger one on narrow tasks.
- Q4 (Q4_K_M/AWQ) is likely acceptable (about 2–4 points in proxies), but should be validated on the project's own gold set, especially for small text in screenshots.

### Gaps
- No direct AWQ/GPTQ multimodal benchmark for Qwen2.5-VL-7B or Qwen3-VL-8B was found.
- No paper found on distilling large-VLM dark-pattern labels into small models (an open gap).
- MiniCPM-V and PaliGemma UI-classification numbers were not retrieved this session.
- No tokens/sec figures on consumer GPUs from primary sources.
