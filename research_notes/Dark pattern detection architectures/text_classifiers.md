# Supervised ML and Transformer Text Classifiers for Dark Pattern Detection (2021 to Nov 2026)

Scope note: this complements `Dark pattern detection research/datasets.md` and `detection_tools_models.md`. Coverage was limited to about 15 tool calls, so it catalogues roughly 15 papers and repos, short of the 20+ target. Several items (MDPI Arabic paper, DPDGPT, DeceptiLens, Sazid GPT-3) were seen only as abstracts or snippets.

## Q1. Yada et al. 2022 (ec-darkpattern) and works that use it

### Takeaway
ec-darkpattern is a balanced binary English set of 2,356 texts: 1,178 dark-pattern texts from Mathur et al. 2019 plus the same number of negatives scraped from the same sites. The task is close to saturated. RoBERTa-large reaches 0.975 accuracy/F1, and bag-of-words logistic regression already gets 0.960 F1. Gains from bigger models are small. The real open problems are multi-class labels, domain shift and other languages.

### Cited Findings
- Dataset: 1,818 Mathur et al. dark-pattern texts as the source, with negatives scraped from the same websites. The repo is Apache-2.0 and ships as `dataset.tsv`. — [GitHub yamanalab/ec-darkpattern](https://github.com/yamanalab/ec-darkpattern); [arXiv 2211.06543](https://arxiv.org/abs/2211.06543v2)
- Balanced size of 2,356 (1,178 per class) is confirmed by a later paper using it. — [arXiv 2412.05251](https://arxiv.org/html/2412.05251v1)
- Baseline table, 5-fold CV (Acc / P / R / F1). — [GitHub](https://github.com/yamanalab/ec-darkpattern)
  - Logistic regression on bag of words: 0.961 / 0.981 / 0.940 / 0.960
  - SVM: 0.954 / 0.986 / 0.922 / 0.952
  - Random forest: 0.958 / 0.984 / 0.932 / 0.957
  - Gradient boosting: 0.962 / 0.976 / 0.947 / 0.961
  - BERT-base: 0.972 / 0.982 / 0.961 / 0.971
  - BERT-large: 0.965 F1
  - RoBERTa-base: 0.966 F1
  - **RoBERTa-large: 0.975 / 0.984 / 0.967 / 0.975 (best)**
  - ALBERT-base: 0.959 F1
  - ALBERT-large: 0.965 F1
  - XLNet-base: 0.966 F1
  - XLNet-large: 0.940 F1
- Yada, Matsumoto, Kido and Yamana, "Why is the User Interface a Dark Pattern? Explainable Auto-Detection" (arXiv 2401.04119). It trains BERT/RoBERTa on the same data and applies post-hoc LIME and SHAP to extract the terms that drive predictions. — [arXiv 2401.04119](https://arxiv.org/abs/2401.04119)
- Uncertainty quantification paper (arXiv 2412.05251). It fine-tunes five backbones with DNN, BNN and SNGP heads on ec-darkpattern. — [arXiv 2412.05251 HTML](https://arxiv.org/html/2412.05251v1)
  - BERT-large: DNN 0.955 F1 at 27 ms; BNN 0.967 F1 but 280 ms.
  - nomic-embed-text-v1: DNN 0.955 F1 at 17 ms; BNN 0.963 F1. This is the fastest and greenest backbone (0.014 g CO2 per test run).
  - Mamba-370m: 0.92 F1.
  - Llama2-7B and Mistral-7B (AWQ): 0.88 to 0.94 F1. Mistral with an SNGP head collapsed to 0.63 F1, and inference was 125 to 1,700 ms.
  - Takeaway from this paper: 7B decoders are slower and no better than BERT.
- Xu, Chen and Med 2025, JTIE 4(3). They train small encoders from scratch, without pretraining, on a single 80/10/10 split. — [JTIE](https://jtie.stekom.ac.id/index.php/jtie/article/view/491)
  - Hashing plus linear SVM: F1 0.944, AUC 0.981.
  - BERT-style encoder: F1 0.904.
  - RoBERTa-style char-level encoder: F1 0.891.
  - LLM-style causal decoder: F1 0.788.
  - The authors caution against reading this as a general ranking.
- Roy et al. (Otto-von-Guericke Univ. Magdeburg and Univ. Bari), "Explainable Retrieval-Augmented Generation for Multilingual Dark-Pattern Auditing", CEUR Vol-4308 (2025/26). It uses an "EC-DarkPattern v2" 8-class taxonomy, augmented with synthetic examples for rare classes. — [CEUR paper](https://ceur-ws.org/Vol-4308/paper1.pdf)
  - SBERT-KNN retrieval (k=5) feeding a local instruction LLM reaches macro-F1 0.875 (κ 0.905, accuracy 0.931) on a 376-example test set. This beats zero-shot prompting and a fine-tuned BERT baseline.
  - Transfer to the Mathur corpus without retraining: macro-F1 0.922 on the shared categories.
  - Output is structured JSON: label, evidence span, mechanism, harm, rationale and a rewrite.
- Community or student DistilBERT repos (not peer reviewed). — [GitHub search results](https://github.com/Bets1998/Dark-Pattern-Detector-for-E-Commerce-Websites); [goyashek](https://github.com/goyashek/dark-pattern-detector/blob/main/README.md); [AmDgoat](https://github.com/AmDgoat/dark-pattern-text-detector)
  - Bets1998: DistilBERT gets 88.1% accuracy but only 0.729 F1 on the dark-pattern class (294 test examples).
  - goyashek: DistilBERT gets 0.883 macro-F1 and 0.911 accuracy, falling to 0.857 accuracy on 28 out-of-distribution Indian UI strings across 9 classes.
  - AmDgoat: a TF-IDF plus logistic regression extension reports 0.962 binary accuracy and 0.950 on 5 classes.

### Inferences
- On ec-darkpattern, bag-of-words to RoBERTa-large covers only 1.5 F1 points. A TF-IDF/LR or DistilBERT-size model is therefore a cost-effective first-stage filter. The headline 97% figures are in-distribution and inflated by the negative-sampling design: negatives are generic site text, so they are easy to separate.
- Retrieval (kNN over sentence embeddings) is competitive with fine-tuning and degrades gracefully across languages. This suits a local extension: a small multilingual embedder plus a labelled exemplar index.

### Gaps
- I did not verify per-class numbers for the multi-class variants of ec-darkpattern.
- I did not fetch the original BigData paper's own text, so its numbers come from the README.
- I found no peer-reviewed ensemble paper on ec-darkpattern within budget.

## Q2. Other text datasets

### Takeaway
Beyond Mathur and ec-darkpattern, text-labelled dark-pattern data is scarce. New sets are small: 223 Arabic snippets, 401 DarkPatterns-LLM items, and 71 German plus 77 Italian test items. The Indian quick-commerce paper is qualitative and has no dataset.

### Cited Findings
- Alabduljabbar (King Saud Univ.), MDPI *Electronics* 15(17):3955 (2026). Details come from the abstract and a promotional post, not the paper itself. — [MDPI](https://www.mdpi.com/2079-9292/15/17/3955); [LinkedIn post](https://sa.linkedin.com/in/rehamalabduljabbar)
  - 223 Arabic UI text snippets from 9 Saudi e-commerce apps, with 5 dark-pattern categories plus a "not dark pattern" class. Agreement κ = 0.89.
  - Models: MARBERT, AraBERTv2, mBERT, BERT-base and RoBERTa-base.
  - Finding: dialect-aware pretraining (MARBERT) matters more than generic Arabic pretraining.
  - The full text was blocked (HTTP 403), so the best scores are unverified.
- DarkPatterns-LLM (arXiv 2512.22470; RPI and NUST). — [arXiv](https://arxiv.org/html/2512.22470)
  - 401 validated instruction-response pairs across 7 harm categories, testing GPT-4, Claude 3.5, Gemini 2.0, LLaMA-3-70B, Mistral-Large-2 and Qwen-2.5-72B.
  - It targets chatbot manipulation, not UI microcopy. The Autonomy category (where UI dark patterns sit) has the lowest agreement, κ = 0.58.
  - Of limited use for training a UI classifier.
- Taneja, Tripathy and Rangaswamy (IIIT Hyderabad), arXiv 2604.02257, "Dark Patterns in Indian Quick Commerce Apps: A Student Perspective" (Apr 2026). It is a qualitative interview study with no classifier and no released text corpus. — [arXiv](https://arxiv.org/abs/2604.02257)
- DarkBench (ICLR 2025 oral): 660 prompts in 6 categories for dark patterns in LLM outputs, not UI text. — [arXiv 2503.10728](https://arxiv.org/abs/2503.10728)
- Roy et al.: manually annotated German (n=71) and Italian (n=77) dark-pattern test sets. — [CEUR](https://ceur-ws.org/Vol-4308/paper1.pdf)

### Inferences
- No Urdu or Roman Urdu dark-pattern dataset was found. A small, hand-labelled Pakistani set of about 200 to 500 strings would be a novel contribution and is comparable in scale to the Arabic and German/Italian sets.

### Gaps
- Kaggle "dark patterns" TSVs and Dapde were not re-checked here; see `datasets.md`.
- No app-review mining or social-media text classifier was found within budget.

## Q3. Small/fast, multilingual, zero-shot and few-shot approaches

### Takeaway
Fast backbones (nomic-embed at about 17 ms, BERT at about 27 ms on GPU) match 7B LLMs on this task. For other languages, the best evidence is multilingual-embedding retrieval with no target-language fine-tuning, which reaches macro-F1 0.83 to 0.85 in German and Italian. On Roman Urdu tasks generally, XLM-R beats mBERT. Zero-shot handles surface-signal classes (scarcity, urgency, social proof) well but fails on rhetorical ones (misdirection, sneaking).

### Cited Findings
- Cross-lingual results (Roy et al.). — [CEUR](https://ceur-ws.org/Vol-4308/paper1.pdf)
  - German: zero-shot 0.668 macro-F1, multilingual RAG-KNN 0.845.
  - Italian: zero-shot 0.771, multilingual RAG-KNN 0.827.
  - In German zero-shot, Scarcity and Social Proof reached F1 1.0 and Urgency 0.957, while Misdirection scored 0.0 and Sneaking 0.4.
- Latency and footprint table (BERT, nomic and Mamba against 7B LLMs). — [arXiv 2412.05251](https://arxiv.org/html/2412.05251v1)
- Roman Urdu hope-speech study (arXiv 2506.21583). — [arXiv 2506.21583](https://arxiv.org/pdf/2506.21583)
  - XLM-R: F1 0.77.
  - mBERT: F1 0.67.
  - DistilBERT was also tested.
- Urdu/Roman Urdu few-shot work (MaskedVerbalizer): mBERT 90.43% and XLM-R 92.72% accuracy. Seen in a search snippet only. — [ACL Anthology author page](https://aclanthology.org/people/asim-karim)
- Off-the-shelf Roman Urdu XLM-R classifiers exist on Hugging Face (sentiment and emotion). Their scores are self-reported. — [HF Khubaib01/roman-urdu-sentiment-xlm-r](https://huggingface.co/Khubaib01/roman-urdu-sentiment-xlm-r); [HF Inferencelab emotion](https://huggingface.co/Inferencelab/roman-urdu-emotion-xlmr-v2)
- GPT-3 in-context learning with synthesized category definitions beat baselines (Sazid et al. 2023). — [deceptive.design summary](https://deceptive.design/articles/automated-detection-of-dark-patterns-using-in-context-learning-capabilities-of-gpt-3)

### Inferences
- Recommended stage-1 design for a Pakistani local Chrome extension:
  1. Regex and lexicon rules for English, Urdu and Roman Urdu urgency, scarcity and social-proof cues. These are the surface classes that transfer well.
  2. A small multilingual encoder running in transformers.js/ONNX: a quantized multilingual-MiniLM or multilingual-e5-small style embedder, with a kNN exemplar index or a linear head.
  3. Escalation of uncertain or rhetorical cases to the LLM/vision stage.
  - Uncertainty heads (SNGP-like calibration) could gate that escalation.
- The model choices above are my inference. I did not verify browser latency benchmarks for multilingual MiniLM in transformers.js.

### Gaps
- I did not verify any peer-reviewed SetFit or NLI zero-shot evaluation on dark-pattern text.
- I found no MuRIL or Urdu-specific BERT (e.g. UrduBERT) results on dark-pattern data.
- I found no published in-browser (ONNX/WebGPU) dark-pattern classifier benchmark.

## Q4. Weaknesses

### Takeaway
Text-only classifiers miss visual and interaction patterns, overfit to the Mathur shopping-site distribution, and have noisy or low-agreement labels for the subtler categories.

### Cited Findings
- Accuracy dropped from 0.911 in-distribution to 0.857 on Indian UI strings. The out-of-distribution set was small (28 strings). — [goyashek README](https://github.com/goyashek/dark-pattern-detector/blob/main/README.md)
- A high-accuracy model can still have a weak minority class: 88% accuracy alongside 0.729 dark-class F1. — [Bets1998](https://github.com/Bets1998/Dark-Pattern-Detector-for-E-Commerce-Websites)
- Label ambiguity: κ = 0.58 on Autonomy harm. — [DarkPatterns-LLM](https://arxiv.org/html/2512.22470)
- Rhetorical categories collapse cross-lingually. — [CEUR](https://ceur-ws.org/Vol-4308/paper1.pdf)
- Classifiers trained from scratch underperform hashed n-gram SVMs, so pretraining matters. — [JTIE](https://jtie.stekom.ac.id/index.php/jtie/article/view/491)
- Multimodal alternatives exist: DPDGPT (Information and Software Technology, 2025) and DeceptiLens (GPT-4o with retrieval-augmented generation, FAccT 2025). Both were seen at abstract level only. — [DPDGPT](https://www.researchgate.net/publication/397281608_DPDGPT_Using_multimodal_large_language_models_for_automated_detection_of_dark_patterns); [DeceptiLens](https://orbilu.uni.lu/bitstream/10993/65940/1/ACM%20FAcCT%202025%20-%20Emre%20Kocyigit.pdf)

### Inferences
- The FYP should report out-of-distribution results on Pakistani sites (Daraz and others) separately from ec-darkpattern cross-validation. It should also treat the text filter as recall-oriented, with LLM or vision verification after it.

### Gaps
- I found no systematic label-noise audit of the Mathur or ec-darkpattern labels.
