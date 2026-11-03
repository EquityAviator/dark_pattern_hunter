# Per-Pattern Detection Signals and Heuristics (18 DPH categories)

Notes for an automated detector with: viewport screenshot, page DOM, timing/MutationObserver data, and reload/interaction ability.

How to read these notes:
- **[Sourced]** means the claim comes from the linked source. Sources I fetched or searched in this session are linked normally.
- **[PK]** means the claim comes from well-established prior knowledge, with a canonical URL, but I did **not** re-fetch that URL in this session. The report writer should treat these as high-confidence but unverified here.
- **[Own synthesis]** means it is my own heuristic or regex. No paper validates it. Treat as a design proposal that needs evaluation on the project's own data.
- Regexes are JavaScript-flavoured and case-insensitive (`/i`). Apply them to normalised `innerText` (whitespace collapsed, lower-cased).

---

## Cross-cutting Q1: Mathur et al. 2019 — exact methods and figures for fake urgency/scarcity

### Takeaway
Mathur et al. crawled 53K product pages on 11K shopping sites. They found 1,818 dark-pattern instances on 1,254 sites, and 234 instances on 183 sites were outright deceptive. Fake countdown timers were the biggest deceptive class: 157 of 393 timers (≈40%). The authors proved them fake by revisiting pages every 4 hours for 5 days. Fake activity and stock messages were caught by manually reading page JavaScript and finding random or hard-coded generators.

### Cited Findings
- Crawl scale: 53,180 product pages from 11,286 shopping sites. 1,818 instances on 1,254 sites (~11.1%), which the authors call a lower bound. 234 instances on 183 sites were deceptive. 22 third-party entities supplied these patterns and were embedded in 1,066 sites. Inter-rater Cohen's kappa was 0.74 on 200 clusters. — [Mathur et al. 2019, ar5iv](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Instance / site counts by type: Countdown Timer 393/361; Limited-time Message 88/84; Low-stock Message 632/581; High-demand Message 47/43; Activity Notification 313/264; Testimonials of Uncertain Origin 12/12; Confirmshaming 169/164; Visual Interference 25/24; Trick Questions 9/9; Pressured Selling 67/62; Sneak into Basket 7/7; Hidden Costs 5/5; Hidden Subscription 14/13; Hard to Cancel 31/31; Forced Enrollment 6/6. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Countdown timers (method):** 157 deceptive instances on 140 sites. The crawler revisited each site every 4 hours for 5 days and stitched the screenshots into videos. A timer was deceptive if (a) it reset while the same offer stayed valid, or (b) the offer stayed valid after the timer expired. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Activity notifications (method):** 29 deceptive instances on 20 sites. Found by manually inspecting page source. Server-side-generated notifications were excluded, and most of the rest were randomly generated or hard-coded in client JS. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Low-stock messages (method):** 17 deceptive instances on 17 sites. Sites whose stock value never changed were dropped. 16 sites decremented stock on a fixed schedule. 1 site (forwardrevive.com) generated a random value on every page load. 8 used third-party scripts (Hurrify, Booster). Another 49 instances said stock was limited without giving a number. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **High-demand messages:** 38 of 47 appeared regardless of the product or cart contents, so they were likely static. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Limited-time messages:** the authors found no deadline disclosed anywhere, including fine print and terms pages. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Vendors openly advertise fakery:** Boost promoted a page titled "Fake it till you make it". The WooCommerce Notification plugin page says it "will create fake orders of the selected products". — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- EU CPC sweep (Jan 2023): of 399 online shops, 148 used at least one of three dark patterns. 42 used **fake countdown timers** and 54 steered consumers toward choices through interface design. The sweep also covered the apps of 102 sites. — [European Commission IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf); [Osborne Clarke summary](https://www.osborneclarke.com/insights/european-consumer-protection-watchdogs-publish-dark-patterns-statistics). (Per secondary summaries the release also counts 70 sites for hidden information; I did not verify that sub-count.)

### Inferences
- [Own synthesis] Mathur's 5-day longitudinal revisit is too slow for an extension, but it reduces to two cheap in-session checks:
  1. **Reload-delta test:** compute `deadline = now + displayedRemaining` before and after a hard reload. If the deadline moves forward by roughly the elapsed time, or snaps back to the same remaining value (e.g., "00:14:59" again), the timer is evergreen or fake.
  2. **Storage-reset test:** clear `localStorage`, `sessionStorage` and cookies for the origin, then reload. Evergreen timer plugins usually keep a per-visitor start time in storage, so a reset after clearing storage, combined with a stable timer after plain reload, also flags a per-visitor (fake) deadline.
- [Own synthesis] Client-side randomness test for "X people viewing" and low-stock numbers: reload N=3–5 times and record the integer. Exact repeats suggest a hard-coded number. Uncorrelated jumps (e.g., 23 → 7 → 41) within seconds suggest `Math.random`. In an isolated world, a seeded `Math.random` override injected at `document_start` gives stronger evidence: if the number becomes deterministic under the override, it is generated client-side.
- [Own synthesis] Mathur's server-side exclusion can be automated. Watch network requests in the 500 ms before a toast or count appears (MutationObserver timestamp vs `PerformanceObserver` resource entries). If no XHR/fetch delivered the data, the content was produced client-side.
- [Own synthesis] Third-party fingerprinting: match script URLs and globals against known urgency vendors named by Mathur (Hurrify, Booster/Boost, WooCommerce Notification, Beeketing, Fomo-style "sales pop" apps). A vendor match plus a positive randomness test is high-confidence.

### Gaps
- The paper does not give deceptive-instance counts for every type, e.g., confirmshaming is not split into "deceptive" vs "asymmetric only".
- I found no published false-positive rate for a reload-based timer test in a live extension.

---

## Cross-cutting Q2: Reported detection accuracy of automated systems

### Takeaway
Screenshot-based detectors reach F1 ≈ 0.65 (AidUI, web+mobile) to F1 ≈ 0.79 micro (UIGuard, mobile). Accuracy varies hugely by pattern. Small close buttons and pay-to-remove-ads are easy (F1 0.97 / 0.88). False Hierarchy and Disguised Ads are hard (F1 0.53 / 0.33). Text-only classifiers on Mathur's strings report ~0.975 accuracy, but that dataset is clean and balanced.

### Cited Findings
- UIGuard (Chen et al., UIST 2023): Faster R-CNN element detection (IoU 0.5 for NMS, confidence threshold 0.65), PaddleOCR, a ResNet-18 icon classifier (81 classes), template matching for ad icons, a 3-class checkbox/toggle status classifier, colour extraction (most frequent = background; farthest palette colour = foreground), and DBSCAN grouping of sibling elements. The grouping thresholds appear in the paper only as symbols (α, β). — [UIGuard, arXiv 2308.05898v2](https://arxiv.org/html/2308.05898v2)
- UIGuard per-type P/R/F1: Pop-up ad (Nagging) 0.82/0.72/0.77; Preselection (checked) 0.86/0.75/0.80; Preselection (no checkbox) 0.78/0.66/0.72; **False Hierarchy 0.65/0.45/0.53**; **Disguised Ad 0.24/0.50/0.33**; **Small close buttons 0.99/0.94/0.97**; Privacy Zuckering 0.80/0.67/0.73; Countdown ads 0.75/0.75/0.75 (n=4); Pay to avoid ads 0.87/0.90/0.88; Pop-up to rate 0.10/1.00/0.18 (n=1); Pop-up to upgrade 0.21/0.89/0.34. — [UIGuard](https://arxiv.org/html/2308.05898v2)
- UIGuard aggregates: macro P 0.83 / R 0.82 / F1 0.82. Micro P 0.82 / R 0.77 / F1 0.79. UI-level accuracy 0.93. 3.8% of 4,999 benign UIs were wrongly flagged, and 82.2% of 1,353 malicious UIs were detected. The dataset covers 1,023 apps. — [UIGuard](https://arxiv.org/html/2308.05898v2); [arXiv abstract](https://arxiv.org/abs/2308.05898)
- UIGuard does not evaluate Confirmshaming or Hidden Information, although both are in its taxonomy. — [UIGuard](https://arxiv.org/html/2308.05898v2)
- AidUI (Mansur et al., ICSE 2023): CV+NLP on screenshots covering 10 UI dark patterns. Overall P 0.66, R 0.67, F1 0.65. Localisation IoU ≈ 0.84. A subset of patterns reaches F1 > 0.82. Evaluated on ContextDP: 501 screenshots, 301 DP and 243 non-DP instances. — [AidUI, arXiv 2303.06782](https://arxiv.org/abs/2303.06782v1); [ICSE 2023 page](https://conf.researchr.org/details/icse-2023/icse-2023-technical-track/192/AidUI-Toward-Automated-Recognition-of-Dark-Patterns-in-User-Interfaces)
- Yada et al. 2022 built a text dataset from Mathur's 1,818 dark-pattern strings plus non-DP strings. RoBERTa reached 0.975 accuracy under 5-fold CV. — [Yada et al., arXiv 2211.06543](https://arxiv.org/pdf/2211.06543)
- Other detectors located but not read in depth: AutoBot (screenshot localisation) [arXiv 2411.07441](https://arxiv.org/html/2411.07441v4); a 2024 e-commerce detector reporting improvements over AidUI [arXiv 2406.01608](https://arxiv.org/pdf/2406.01608); a YOLOv12x UI study [arXiv 2512.18269](https://arxiv.org/abs/2512.18269v1); AppRay mobile exploration [arXiv 2411.18084](https://arxiv.org/html/2411.18084v1).
- Di Geronimo et al. (CHI 2020): 95% of 240 popular apps contained at least one dark pattern, with an average of 7.4 per app. — [PK] [ACM DL](https://dl.acm.org/doi/10.1145/3313831.3376600)

### Inferences
- [Own synthesis] Per-category confidence calibration in DPH should follow these published difficulty rankings. Small-close-button, preselection, and pay/watch-ad text checks can ship at high confidence. False Hierarchy and Disguised Ads should be "suspected" unless DOM evidence corroborates the visual one.
- [Own synthesis] Yada's 0.975 comes from Mathur's clean segments. On noisy live DOM text (navigation, footers, reviews) expect much lower precision, so pair text classifiers with structural and temporal checks.

### Gaps
- None of these papers report per-category accuracy for Reference Pricing, Bundling, Subscription Trap, Roach Motel, Forced Registration or Gamification.

---

## 1. Nagging

### Takeaway
Nagging means repeated interruptions of a task (pop-ups, permission prompts, upsell modals). It is best detected temporally: count how often a modal re-appears after dismissal, and on which triggers (timer, scroll, exit-intent).

### Cited Findings
- Definition: Gray et al. (CHI 2018) define nagging as a "redirection of expected functionality that persists beyond one or more interactions". — [PK] [Gray et al. 2018, ACM DL](https://dl.acm.org/doi/10.1145/3173574.3174108)
- India's CCPA Guidelines (Nov 2023) list "nagging" among 13 specified dark patterns in Annexure 1. — [JSA Law summary](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/); [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/)
- UIGuard detects pop-up ads from ad text, ad icons and coordinates (P 0.82, R 0.72). Rating pop-ups use rating text ("if you enjoy… rate") plus star icons, but precision is only 0.10. The authors note a pop-up check is needed but they did not implement one. — [UIGuard](https://arxiv.org/html/2308.05898v2)

### Inferences
- [Own synthesis] Text cues: `/\b(rate us|enjoying (the )?app|turn on notifications|allow notifications|subscribe to our newsletter|get \d+% off your first|don'?t miss out|before you go|wait!|leaving so soon)\b/`
- [Own synthesis] DOM cues: an element with `position: fixed` and high `z-index` covering ≥30% of the viewport, `role="dialog"` or `aria-modal="true"`, and `body{overflow:hidden}` set when it opens. Also hook `Notification.requestPermission` and `PushManager.subscribe` calls made before any user gesture.
- [Own synthesis] Temporal cues (core signal): keep a per-origin dismissal log keyed by modal signature (text hash + size). Flag nagging when the same signature reappears in the same session after a dismissal, or on ≥2 of 3 page views. Also flag when the trigger is a `mouseleave`/`visibilitychange` listener (exit-intent) or a `setTimeout` firing 5–30 s after load.
- False positives: a single first-visit cookie or consent banner (legally required in the EU), age gates, and one-off newsletter offers that respect dismissal. Rule them out by requiring re-appearance after an explicit dismissal.
- Severity: low for one interruption, medium when it reappears after dismissal, high when it blocks the task and returns repeatedly.

### Gaps
- I found no published threshold for how many re-appearances count as "nagging".

---

## 2. Scarcity & Popularity (low-stock, high-demand, activity notifications, social proof)

### Takeaway
Most low-stock and "N viewing" messages are real or at least server-driven. Only 17 of 632 low-stock and 29 of 313 activity messages were proven fake in Mathur's crawl. The detector should therefore flag such messages as "pressure" by default and escalate to "deceptive" only when randomness or a fixed decrement is demonstrated.

### Cited Findings
- Mathur figures and methods are in Cross-cutting Q1 above. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- CCPA illustration of false urgency/scarcity: a hotel platform showing "Only 2 rooms left! 30 others are looking at this right now" based on false data. — [SCC Online / CCPA Guidelines summary](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/)
- Testimonials of uncertain origin: 12 instances. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)

### Inferences
- [Own synthesis] Text regexes:
  - Low stock: `/\b(only|just)\s+\d{1,3}\s+(left|remaining|in stock|available)\b|\b(low|limited) stock\b|\balmost (gone|sold out)\b|\bselling fast\b/`
  - Viewers/demand: `/\b\d{1,4}\s+(people|others|shoppers|customers)\s+(are\s+)?(viewing|looking at|watching|have this in (their )?cart)\b|\bin high demand\b|\bbooked \d+ times (today|in the last)\b/`
  - Activity toast: `/\b[A-Z][a-z]+ (from|in) [A-Z][a-zA-Z ]+ (just )?(purchased|bought|ordered)\b|\b\d+ (minutes?|hours?) ago\b/` (the "name from city purchased X minutes ago" template)
- [Own synthesis] DOM and temporal cues: toasts injected by MutationObserver at regular intervals (e.g., every 8–15 s) with rotating names or cities. The same toast sequence reappearing after reload suggests a hard-coded array. Counts that change on every reload with no network fetch suggest `Math.random` (see Q1).
- [Own synthesis] Visual cues: red or orange text, flame or eye icons, badge placement next to the price or the Add-to-Cart button.
- [Own synthesis] False positives: genuine inventory such as airline seat maps or Shopify `inventory_quantity` exposed in product JSON. Rule out when the number is stable across reloads, matches a server JSON field, and decreases only after real purchases. Recent-review counts are also legitimate.
- Severity: low/"info" for unverified scarcity claims; high when randomness, a fixed decrement, or product-independence is proven (deceptive, and banned under CCPA "false urgency").

### Gaps
- No public study gives the base rate of real vs fake "N people viewing" counters on travel sites specifically.

---

## 3. FOMO / Urgency (countdown timers, limited-time messages)

### Takeaway
Countdown timers are the most reliably provable fake pattern. Mathur found ~40% of timers deceptive (157/393), and the EU sweep found fake timers on 42 of 399 shops. Under EU UCPD Annex I, falsely claiming very limited availability or terms is blacklisted, so these are always unfair once proven false.

### Cited Findings
- Mathur's timer method and the 157/393 deceptive figure are in Q1. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- EU CPC sweep: fake countdown timers on 42 of 399 sites. — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf)
- Coverage of an EU/Portuguese Black Friday review reports resetting countdown timers and "limited-time" discounts repeated weekly. This is a secondary source; I did not see the regulator's report. — [The Portugal Post](https://theportugalpost.com/posts/eu-and-portugal-find-30-of-black-friday-retailers-use-fake-discounts)
- UCPD 2005/29/EC Annex I, point 7 blacklists "falsely stating that a product will only be available for a very limited time … in order to elicit an immediate decision". — [PK] [EUR-Lex 2005/29/EC](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005L0029)
- CCPA defines "false urgency" as falsely stating or implying urgency or scarcity to push an immediate purchase. — [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/)

### Inferences
- [Own synthesis] Text regexes:
  - Timer: `/\b\d{1,2}\s*[:hH]\s*\d{2}\s*[:mM]\s*\d{2}\s*s?\b/` near `/\b(ends?|expires?|left|remaining|hurry|offer|sale|deal)\b/`
  - Limited time: `/\b(limited[- ]time|today only|ends (tonight|today|soon|in)|last chance|hurry|flash sale|while (stocks?|supplies) last|deal of the day|don'?t miss)\b/`
- [Own synthesis] DOM cues: an element whose text changes once per second (MutationObserver `characterData` at a 1000 ms cadence); class names matching `/countdown|timer|clock|hurry|urgency/`; third-party timer scripts.
- [Own synthesis] Temporal tests: the reload-delta and storage-reset tests from Q1, plus an **expiry test** (fast-forward is impossible, but if remaining < 2 min, wait for expiry and check whether the price or offer persists, which is Mathur's criterion b). A timer that loops back to the start on expiry is deceptive.
- [Own synthesis] Visual cues: red digits, flashing via CSS animation (`animation-name` with opacity or colour keyframes), sticky banner at the top or bottom.
- False positives: real sale deadlines (Black Friday end at a fixed wall-clock time), delivery cut-offs ("Order within 2h 13m for next-day delivery"), and auction end times. To rule out, check that the deadline is a fixed absolute timestamp stable across reloads and storage clears, and that it matches a date in the terms. Delivery cut-offs usually reference a courier time: `/\border within\b.*\b(deliver|dispatch|ship)/`.
- Severity: medium for an unverified timer or limited-time claim; **critical/high** when a reset or post-expiry persistence is proven.

### Gaps
- No published study quantifies how often delivery cut-off timers are fake.

---

## 4. Reference Pricing (fake "was" / strikethrough / MRP prices)

### Takeaway
In the EU, any announced price reduction must state the "prior price" as the lowest price the trader applied during at least the 30 days before the reduction (Price Indication Directive 98/6/EC, Art. 6a, inserted by Omnibus Directive 2019/2161). The CJEU confirmed in 2024 that the percentage must be calculated from that 30-day low. Detection needs a price history (own observations or third-party trackers). A single page view can only flag an *unverifiable* reference price.

### Cited Findings
- Art. 6a rule: the prior price is the lowest price applied in a period of not less than 30 days before the reduction. If a reduction runs continuously for more than 30 days, the original prior price remains the reference. Worked example: "20% off" must be calculated from a €40 30-day low even if the recent price was higher. — [RPC Legal on EC guidance](https://rpclegal.com/snapshots/consumer/spring-2022/european-commission-publishes-guidance-on-price-promotions-under-the-omnibus-directive); [Sellforte explainer](https://sellforte.com/blog/eu-law-change-on-promotions)
- The CJEU confirmed that the reduction must be calculated on the lowest price in the last 30 days (Aldi Süd case). — [Baker McKenzie InsightPlus](https://insightplus.bakermckenzie.com/bm/international-commercial-trade/european-union-the-cjeu-confirms-that-a-price-reduction-must-be-calculated-based-on-the-lowest-price-in-the-last-30-days); case reference [PK] C-330/23, judgment 26 Sept 2024.
- The rule has applied since 28 May 2022. — [PK] [EUR-Lex Directive 2019/2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj)
- Enforcement examples: a Black Friday review reportedly found ~30% of retailers using fake discounts (secondary, unverified against the Commission report). Poland's UOKiK reportedly found Zalando's reference price unreliable and Temu often omitting it. France reportedly fined Showroomprivé €600k for fake discounts (unverified). — [Portugal Post](https://theportugalpost.com/posts/eu-and-portugal-find-30-of-black-friday-retailers-use-fake-discounts); [Omnia Retail blog](https://www.omniaretail.com/blog/zalando-temu-fine-discount-strategy); [UOKiK guidance PDF](https://uokik.gov.pl/en/Download/149)
- Practical approach: build a 30-day lowest-price history and compare it with the shown "was" price. — [PageCrawl blog (vendor)](https://pagecrawl.io/blog/eu-omnibus-30-day-lowest-price-monitoring)

### Inferences
- [Own synthesis] Text regexes:
  - `/\b(was|previously|regular(ly)?|reg\.?|orig(inal)?(ly)?|list price|compare at|rrp|m\.?r\.?p\.?|before|valued at)\s*[:\-]?\s*(rs\.?|pkr|inr|₹|\$|£|€)?\s*[\d,.]+/`
  - `/\b(save|you save|off)\s*(rs\.?|₹|\$|£|€)?\s*[\d,.]+%?|\b\d{1,2}%\s*off\b|-\d{1,2}%/`
- [Own synthesis] DOM cues: `<del>`, `<s>`, `<strike>`, or computed `text-decoration-line: line-through` on a price-like node next to a second price. Shopify stores expose `compare_at_price` in `/products/<handle>.json`. JSON-LD `Offer.price` that disagrees with the visible "sale" price is a strong inconsistency signal. Check the arithmetic: does the shown % equal `(was − now)/was` ±1%?
- [Own synthesis] Temporal / history cues: store `(url, sku, price, wasPrice, timestamp)` in IndexedDB on every visit. Flag when the displayed `was` exceeds the min observed price over 30 days, when the "sale" price equals the price seen ≥30 days ago, or when the discount is permanent (seen on every visit for >30 days). Optionally cross-check public price-history services (Keepa/CamelCamelCamel for Amazon) — **[PK]**, no API terms verified.
- [Own synthesis] Visual cues: the strikethrough price is often larger than the sale price or in red, and the % badge is large. The arithmetic check plus prominence of the % badge vs the price can be computed from bounding boxes.
- False positives: genuine time-limited sales whose was-price really was the 30-day low; India/Pakistan MRP labels (legally mandated maximum retail price, so a discount "off MRP" can be legitimate if MRP is real); member pricing. Rule out with history: if we observed the was-price as the actual selling price within the prior 30 days, the discount is genuine. Without history, emit "unverified reference price", not "fake".
- Severity: info/low with no history; high when history proves the "was" price was never charged in the prior 30 days (EU jurisdictions), or when the % arithmetic is wrong.

### Gaps
- I found no peer-reviewed measurement study quantifying fake "was" prices at web scale. Evidence is regulator sweeps reported via secondary sources.
- UK CMA / DMCC Act 2024 pricing guidance was not reviewed in this session.

---

## 5. Disguised Ads

### Takeaway
Most people do not recognise labelled native ads. Experimental recognition rates are mostly 7–18%. The label wording "Advertisement" or "Sponsored" and visual prominence or position measurably improve recognition. The detector should both find ads and measure label prominence (label font size, contrast, distance from the item, wording).

### Cited Findings
- Wojdynski & Evans ("Going Native"): in study 1 only 7% (17/242) identified native articles as advertising, and in an eye-tracking study ~17% did (a secondary summary says 18.3%; exact figure unclear). Labels saying "advertising" or "sponsored content" were ~7× more likely to produce recognition than "brand voice" or "presented by". Middle or bottom label position also increased recognition. — [UGA News 2015](https://news.uga.edu/native-advertising-research-2015/); [ScienceDaily](https://www.sciencedaily.com/releases/2015/12/151218095441.htm)
- A 2016 study (American Behavioral Scientist): 67.9% failed to identify native ads despite a label. Sponsor logo and **strong visual prominence of the disclosure label** significantly helped. — [Search summary; see EJO](https://en.ejo.ch/?p=16967) (secondary; verify against original)
- Amazeen & Wojdynski 2018 (N=738): fewer than 10% recognised a labelled native article as commercial. — [Mass Communication & Society abstract](https://informahealthcare.com/doi/abs/10.1080/15205436.2018.1530792)
- UIGuard detects disguised ads via the AdChoices icon (template matching) plus visual similarity to surrounding content. P 0.24 / R 0.50, the weakest category. — [UIGuard](https://arxiv.org/html/2308.05898v2)
- MadDroid documents devious ads, including a cross icon that *opens* the ad instead of closing it. — [MadDroid, arXiv 2002.01656](https://arxiv.org/pdf/2002.01656)
- FTC Enforcement Policy Statement on Deceptively Formatted Advertisements (Dec 2015) and the "Native Advertising: A Guide for Businesses" ask for disclosures that are clear and prominent, near the ad, and use terms like "Ad", "Advertisement", "Sponsored Advertising Content", avoiding ambiguous terms such as "Promoted" or "Presented by". — [PK] [FTC policy statement](https://www.ftc.gov/legal-library/browse/enforcement-policy-statement-deceptively-formatted-advertisements); [FTC business guide](https://www.ftc.gov/business-guidance/resources/native-advertising-guide-businesses)
- EU DSA Art. 26 requires online platforms to make ads identifiable as ads "in a clear, concise and unambiguous manner and in real time", and Art. 25 prohibits deceptive interface design on online platforms. CCPA India lists "disguised advertisement". — [PK] [EUR-Lex Reg. 2022/2065](https://eur-lex.europa.eu/eli/reg/2022/2065/oj); [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)

### Inferences
- [Own synthesis] DOM cues: iframes or scripts from `doubleclick.net`, `googlesyndication.com`, `adnxs.com`, `taboola.com`, `outbrain.com`, `criteo`; attributes or classes `/\b(ad|ads|advert|sponsor(ed)?|promoted|native-ad|dfp|gpt-ad|adslot)\b/`; `data-ad-*`; the AdChoices icon (`aboutads.info` link or ⓘ/▷ icon). Text labels: `/^(ad|ads|sponsored|promoted|advertisement|paid (post|partnership)|partner content|presented by|recommended for you)$/`.
- [Own synthesis] **Label-prominence score** for each detected ad unit:
  - label font-size / item headline font-size (flag < 0.6)
  - WCAG contrast of label text vs its background (flag < 4.5:1)
  - label distance from the item's bounding box (flag > 40 px or outside the card)
  - wording class: strong ("Advertisement", "Sponsored") vs weak ("Promoted", "Presented by", "Recommended") based on the FTC and Wojdynski findings
- [Own synthesis] Disguise cue: the ad card shares the same CSS class pattern, width and typography as organic results (compute style-vector cosine similarity ≥ 0.9 with siblings). Also: ads styled as "Download" or "Continue" buttons (fake CTAs) on download pages.
- False positives: clearly labelled sponsored listings with a prominent label (compliant); a site's own first-party product recommendations (not ads). Rule out with label-prominence thresholds and first-party domain checks.
- Severity: medium for weak or low-contrast labelling; high for unlabelled ads mimicking content or fake download/close buttons.

### Gaps
- I found no published numeric threshold (pt size or contrast) for an "adequate" sponsored label. FTC guidance is qualitative.

---

## 6. False Hierarchy (visual prominence asymmetry between options)

### Takeaway
False Hierarchy is the hardest visual pattern (UIGuard F1 0.53). Published approaches compare paired options (accept vs decline) on colour, size, contrast or saliency. No standard ratio threshold exists, though some studies give concrete cut-offs (JND ~1.6% contrast and ~6.8% size; a grayscale contrast-difference threshold of ~170; a dialog covering >60% of the viewport).

### Cited Findings
- UIGuard method: one option's text contains a dismissal phrase ("no thanks", "later", "not now", "skip", "cancel"). It is compared with its neighbour through colour and DBSCAN grouping. No numeric size or contrast threshold is given. P 0.65 / R 0.45 / F1 0.53. — [UIGuard](https://arxiv.org/html/2308.05898v2)
- Salient-object-detection approach for cookie banners: scores each button's saliency. Link-style buttons, placement and size correlate with saliency. The authors only label a dark pattern when the gap is clearly beyond noise, citing just-noticeable-difference thresholds of ~1.6% (contrast) and ~6.8% (angular size). — [arXiv 2510.26967](https://arxiv.org/html/2510.26967v1)
- A 2026 cookie-banner study flags opt-in visual dominance with a grayscale contrast-difference threshold of ~170 (0–255 scale) and flags dialogs covering >60% of the viewport. — [arXiv 2603.21515](https://arxiv.org/pdf/2603.21515)
- A Berkeley MIDS 2026 capstone extension uses CSS features: per-option font size and weight, low-contrast counts, and an accept-vs-reject sizing differential. — [Berkeley iSchool](https://www.ischool.berkeley.edu/projects/2026/deceptive-pattern-detector)
- Mathur: visual interference, 25 instances. Example: the opt-out option greyed out but still clickable. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- EU CPC sweep: 54 sites steered consumers through interface design. — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf)
- WCAG 2.x contrast: SC 1.4.3 requires 4.5:1 for normal text and 3:1 for large text (≥18pt or ≥14pt bold). SC 1.4.11 requires 3:1 for UI component boundaries and states. Contrast ratio = (L1+0.05)/(L2+0.05) using relative luminance. — [PK] [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum); [Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

### Inferences
- [Own synthesis] Pairing: find sibling actionable elements (`button`, `a`, `[role=button]`, `input[type=submit]`) within the same dialog or form whose texts split into affirmative `/\b(accept|agree|yes|continue|subscribe|upgrade|buy|claim|get|allow|ok)\b/` vs negative `/\b(no|decline|reject|skip|later|not now|maybe later|cancel|refuse|continue without|manage|settings)\b/`.
- [Own synthesis] Prominence metrics per pair (affirmative A, negative N):
  - Area ratio `area(A)/area(N)`: flag ≥ 2.0 (strong) or ≥ 1.4 (weak).
  - Contrast ratio vs background, WCAG formula: flag if A ≥ 4.5 and N < 3.0, or `C(A)/C(N)` ≥ 2.
  - Fill: A has a filled background (non-transparent `background-color`) while N is text-link style (transparent background, maybe underline). Matches the 2510.26967 finding about link-style buttons.
  - Font weight difference ≥ 200, or font-size ratio ≥ 1.25.
  - N rendered with `opacity` < 0.6 or a grey colour (`saturation` < 10%, luminance near the background), the "greyed out but clickable" case. Verify it is clickable: not `disabled`, `pointer-events` not `none`.
  - Optional saliency: run a lightweight saliency map on the screenshot crop and compare mean saliency inside each box.
  - Combine: flag when ≥2 metrics exceed thresholds, to stay conservative given UIGuard's low precision.
- False positives: a legitimate primary/secondary button design for non-consequential choices (e.g., "Next" vs "Back"), and a destructive-action warning that intentionally de-emphasises "Delete". Rule out by requiring a consequential choice (consent, purchase, subscription, upsell, data sharing) and a dismissal-phrase option.
- Severity: medium normally; high on consent or cookie dialogs in EU jurisdictions (GDPR/EDPB expect equal ease of refusal) — [PK] EDPB Guidelines 03/2022 on deceptive design patterns.

### Gaps
- No paper found that validates a specific area-ratio threshold. The 2.0/1.4 values above are my own and should be tuned on project data.

---

## 7. Interface Interference (preselection, aesthetic manipulation, toying with emotion)

### Takeaway
Preselected options are the most mechanically detectable form of interface interference. UIGuard reaches P 0.86 / R 0.75 from screenshots, and in the DOM it is nearly deterministic (`checked` attribute or `aria-checked="true"` on load).

### Cited Findings
- Gray et al. 2018 define interface interference as manipulation of the UI that privileges certain actions over others, with subtypes hidden information, preselection, and aesthetic manipulation. — [PK] [Gray et al. 2018](https://dl.acm.org/doi/10.1145/3173574.3174108)
- UIGuard preselection: consent-related text (terms, privacy policy, agreement) plus a checked checkbox via a 3-class status classifier. P 0.86 / R 0.75 (checked). — [UIGuard](https://arxiv.org/html/2308.05898v2)
- CCPA lists "interface interference". — [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)
- Mathur's forced-enrollment cases: 4 of 6 bundled ToS acceptance with marketing emails in one checkbox. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)

### Inferences
- [Own synthesis] DOM cues: on `DOMContentLoaded`, before any user interaction, collect `input[type=checkbox][checked]`, `input[type=radio][checked]`, `[role=switch][aria-checked=true]`, and `select` whose default option is a paid add-on. Associate each with its label (`label[for]`, `aria-labelledby`, nearest text). Flag when the label matches `/\b(newsletter|marketing|offers|promotions|partners|third[- ]part(y|ies)|share|insurance|protection|warranty|donat|tip|subscribe|auto[- ]?renew)\b/`.
- [Own synthesis] Bundled consent: one checkbox label matching both `/terms|conditions|privacy/` and `/marketing|newsletter|offers|partners/`.
- [Own synthesis] Interaction check: distinguish a server-rendered `checked` from a user choice remembered by the site (e.g., autofill) by recording state at first paint in a fresh profile or with cleared storage.
- False positives: "Remember me" pre-checked (low harm); required ToS checkbox on its own (not preselection); shipping-address-same-as-billing. Rule out with the label keyword list and by excluding purely functional choices.
- Severity: high for preselected paid add-ons or data sharing; medium for marketing opt-ins; low for functional defaults.

### Gaps
- "Aesthetic manipulation" beyond prominence (e.g., emotional imagery) lacks validated automated signals.

---

## 8. Misdirection (trick questions, double negatives, attention diversion)

### Takeaway
Trick questions are rare (Mathur: 9 instances) but linguistically detectable: double negatives, opt-out phrased as opt-in, and checkbox semantics that flip between adjacent options. Mathur also counted 23 opt-out choices that did not start with an affirmative statement.

### Cited Findings
- Mathur: 9 trick-question instances, plus 23 opt-out choices not beginning with an affirmative statement. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Brignull defines misdirection as design that "purposefully focuses your attention on one thing in order to distract your attention from another", and the trick question as wording that tricks users into an answer they did not intend. — [PK] [deceptive.design types](https://www.deceptive.design/types)
- CCPA lists "trick question" (deliberately confusing or vague language such as double negatives). — [PK] [JSA Law summary](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)

### Inferences
- [Own synthesis] Double negative / opt-out-as-opt-in regexes on checkbox labels:
  - `/\b(un-?check|untick|deselect)\b.*\b(not|no|don'?t|opt[- ]?out)\b/`
  - `/\b(do not|don'?t)\b.*\b(not|un\w+|no)\b/` (e.g., "Don't not send me offers")
  - `/\b(check|tick) (this|the) box if you (do not|don'?t) (want|wish)/` (inverted polarity)
  - `/\bi (do not|don'?t) want to (not )?(miss|receive|stop)/`
- [Own synthesis] **Polarity flip:** in a group of consent checkboxes, compute each label's polarity (opt-in when checking means "yes, send"; opt-out when checking means "no"). Flag when polarity differs between adjacent boxes, a known trick-question construction.
- [Own synthesis] Attention diversion: an animated or high-saliency element (CSS animation, GIF) in the viewport while a consent or price disclosure sits below the fold or in low contrast.
- False positives: legitimate opt-out checkboxes phrased clearly ("Check to unsubscribe"). Require negation density ≥2 negation tokens in one clause, or a polarity flip.
- Severity: high for trick questions on consent or paid add-ons.

### Gaps
- I found no corpus-level linguistic study of trick-question wording beyond Mathur's counts.

---

## 9. Hard To Close (tiny, hidden, delayed or fake close buttons)

### Takeaway
Small close buttons are the easiest pattern to detect automatically (UIGuard P 0.99 / R 0.94). The natural threshold is WCAG 2.2 SC 2.5.8 Target Size (Minimum) of 24×24 CSS px (AA), and 44×44 for AAA (SC 2.5.5). Also check for delayed appearance, low contrast and fake "X" buttons that open the ad.

### Cited Findings
- UIGuard small-close-button detection uses icon semantics plus element size (threshold not published). P 0.99 / R 0.94 / F1 0.97, with 684 ground-truth instances. — [UIGuard](https://arxiv.org/html/2308.05898v2)
- WCAG 2.2 SC 2.5.8 Target Size (Minimum, AA): pointer targets at least 24×24 CSS px, except where spacing creates a 24 px diameter circle without overlapping other targets, or for inline or user-agent controls. SC 2.5.5 (AAA): 44×44 CSS px. — [PK] [W3C Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html); [WCAG 2.2](https://www.w3.org/TR/WCAG22/#target-size-minimum)
- Catalogued cases: a Sports Direct app pop-up with a tiny "x" that makes accidental ad taps more likely; an AccuWeather "X" that triggers the Play Store download. — [deceptive.design Sports Direct](https://deceptive.design/articles/sports-direct-app-tiny-x); [deceptive.design AccuWeather](https://deceptive.design/articles/accuweather-app-trick-x)
- MadDroid: a cross icon designed to open the ad rather than close it. — [MadDroid](https://arxiv.org/pdf/2002.01656)
- Industry figures on accidental ad clicks (dated, vendor-sourced): 40% of mobile ad clicks accidental or fraudulent (Trademob 2012); 47% accidental (Pontiflex survey). — [MarTech](https://martech.org/report-40-of-clicks-on-mobile-ads-are-fraudulent-or-accidental); [PocketGamer.biz](https://www.pocketgamer.biz/news/27018/almost-half-of-all-clicks-on-mobile-ads-are-accidental/)
- A 2026 study flags dialogs covering >60% of the viewport. — [arXiv 2603.21515](https://arxiv.org/pdf/2603.21515)

### Inferences
- [Own synthesis] Find close controls: `[aria-label~=close i]`, `[class*=close]`, text in `{×, ✕, ✖, x, X, close, dismiss}`, an SVG with two crossing lines, typically in the top-right corner of a `position:fixed` modal.
- [Own synthesis] Metrics:
  - Hit area (`getBoundingClientRect`, including padding): flag < 24×24 CSS px (WCAG AA fail); severe < 16×16.
  - Contrast of the glyph vs the modal background: flag < 3:1 (SC 1.4.11).
  - Relative size: close area / modal area < 0.2%.
  - Position: partly off-screen, or overlapped by another element (`elementFromPoint(center)` ≠ close button).
  - Delayed appearance: the close control is inserted or made visible (opacity/visibility/display change) ≥ 3 s after the modal (MutationObserver timestamps).
  - No close at all: modal has no close control, no Escape-key handler, and backdrop clicks do nothing (test with a synthetic `keydown Escape` and a backdrop click).
  - Fake X: after a click on the X, the URL changes, a new tab opens, or a navigation starts. Test in a sandboxed tab or intercept with `beforeunload`/`window.open` hooks.
- False positives: small close icons with large padding (measure the hit area, not the glyph); inline dismiss icons on non-blocking toasts. Weight by modal coverage.
- Severity: medium for a tiny or low-contrast X; high for a fake X, no close path, or a delayed close on a full-screen overlay.

### Gaps
- I found no controlled HCI study linking close-button size to accidental ad clicks. Industry stats mix fraud with accidental clicks.

---

## 10. Obstruction

### Takeaway
Obstruction makes a task harder than necessary, e.g., hard to cancel (Mathur: 31 sites). It is measured by asymmetry: steps, clicks or channels needed to undo vs to do. Detection requires interaction (flow traversal), not just a single page.

### Cited Findings
- Gray et al. 2018: obstruction is "making a process more difficult than it needs to be, with the intent of dissuading certain action(s)". — [PK] [Gray et al. 2018](https://dl.acm.org/doi/10.1145/3173574.3174108)
- Mathur: Hard to Cancel, 31 instances on 31 sites (e.g., cancellation only by phone). — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- FTC staff report "Bringing Dark Patterns to Light" (Sept 2022) discusses obstruction and cancellation barriers. — [PK] [FTC report](https://www.ftc.gov/reports/bringing-dark-patterns-light)

### Inferences
- [Own synthesis] Text cues on account and subscription pages: `/\b(to cancel,? (please )?(call|contact|email|chat)|cancel(lation)? (by|via) (phone|mail)|speak (to|with) (an )?agent|retention|are you sure you want to (leave|cancel))\b/`.
- [Own synthesis] Flow metrics: number of page transitions or modals between "Cancel" and the final confirmation (flag > 3) vs the number of steps to subscribe; presence of retention offers interleaved; whether the cancel link is in a footer or low-contrast (reuse the contrast and size metrics).
- [Own synthesis] DOM cues: cancel links with `display:none` until hover; cancel options only in FAQ text without a link.
- False positives: a single confirmation step ("Are you sure?") is reasonable, as is identity verification for financial accounts.
- Severity: medium to high depending on step asymmetry and channel restrictions.

### Gaps
- No published automated tool measures cancellation step asymmetry at scale.

---

## 11. Bundling (pressured selling, add-ons, drip pricing)

### Takeaway
Mathur's "pressured selling" (67 instances) and "sneak into basket" (7) map here. Signals are preselected upsells, expensive default variants, and "frequently bought together" bundles that pre-add items. CCPA's "drip pricing" and "basket sneaking" are close regulatory analogues.

### Cited Findings
- Mathur: pressured selling, 67 instances. The most expensive option was often the default (e.g., 1800flowers.com). — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- CCPA's 13 patterns include basket sneaking, drip pricing, and bait and switch. — [PK] [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)

### Inferences
- [Own synthesis] Text cues: `/\b(frequently bought together|customers also (bought|added)|complete the (look|set)|add (all|both|\d) to cart|bundle (and|&) save|protection plan|extended warranty|gift wrap)\b/`.
- [Own synthesis] DOM cues: bundle checkboxes `checked` by default; the default `select`/radio is the highest-priced variant (compare each option's `data-price` and default it to the max); "Add to cart" adds multiple SKUs (inspect the cart XHR payload or the cart count delta > 1).
- [Own synthesis] Interaction check: add a single product and diff the cart line items. Any extra SKU or fee not explicitly chosen counts as Sneaking (see 12).
- False positives: optional unchecked bundles (fine); a default variant that is simply the most popular, not the most expensive.
- Severity: medium for pre-checked bundles; high when extra cost reaches checkout unnoticed.

### Gaps
- No detection-accuracy figures specific to bundling.

---

## 12. Sneaking (sneak into basket, hidden costs, drip pricing)

### Takeaway
Sneaking is rare but high-harm (Mathur: 7 sneak-into-basket, 5 hidden costs). It is detectable by comparing price states across the funnel: product page price vs cart vs checkout total, and the cart item list vs user-added items.

### Cited Findings
- Mathur: sneak into basket, 7 instances (greeting cards or insurance added by default). Hidden costs, 5 (e.g., a $2.99 "Care & Handling" fee on proflowers.com right before confirmation). — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Gray et al. 2018: sneaking is "attempting to hide, disguise, or delay the divulging of information that is relevant to the user". — [PK] [Gray et al. 2018](https://dl.acm.org/doi/10.1145/3173574.3174108)
- The CCPA illustration of automatically adding travel insurance to a flight booking appears in summaries (listed there under basket sneaking/false urgency). — [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/)

### Inferences
- [Own synthesis] Funnel price diff: record `productPrice × qty` at add-to-cart, then parse each subsequent page's total (`/\b(total|grand total|order total|amount payable)\b.*?[\d,.]+/`). Flag new line items matching `/\b(service|handling|convenience|processing|platform|booking|care|small order|packaging) (fee|charge)\b/` that first appear at the last step.
- [Own synthesis] Cart diff: items in the cart that the user never clicked to add (track click events on add-to-cart vs cart contents).
- False positives: taxes and shipping disclosed early ("+ shipping calculated at checkout" on the product page). Rule out if the fee was mentioned on the product or cart page.
- Severity: high (real money; EU UCPD and CCPA drip pricing).

### Gaps
- No automated sneaking detector with published accuracy found.

---

## 13. Hidden Information (fine print, low contrast, collapsed disclosures)

### Takeaway
No regulator I found sets a numeric font-size minimum for online fine print. The FTC standard is qualitative ("clear and conspicuous": prominence, placement, proximity). The defensible numeric proxies come from WCAG: contrast < 4.5:1 for body text and text that cannot reach 200% resize. My own size proxies are < 12 px and size relative to the main CTA.

### Cited Findings
- FTC ".com Disclosures" (2013): disclosures must be clear and conspicuous, considering proximity and placement, prominence, and whether other parts of the page distract. Avoid hiding them behind hyperlinks for cost or material terms. — [PK] [FTC .com Disclosures](https://www.ftc.gov/business-guidance/resources/com-disclosures-how-make-effective-disclosures-digital-advertising)
- WCAG 2.2 SC 1.4.3 contrast: 4.5:1 for normal text, 3:1 for large text. SC 1.4.4: text resizable to 200% without loss of content. — [PK] [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- EU CPC sweep identified hidden or less visible information as one of three focus patterns. — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf)
- Mathur's hidden-subscription example: wsjwine.com's "Advantage" looked like a one-time $89 payment but renewed annually. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- UIGuard lists Hidden Information but does not evaluate it. — [UIGuard](https://arxiv.org/html/2308.05898v2)

### Inferences
- [Own synthesis] Find material-term text nodes: `/\b(auto(matically)?[- ]?renew|recurring|billed (monthly|annually)|per (month|year)|after (the )?(free )?trial|cancel(lation)? fee|non-?refundable|restocking fee|terms apply|\*|†|subject to)\b/`.
- [Own synthesis] For each match compute:
  - computed `font-size` < 12 px, or < 0.6 × the font-size of the primary price or CTA
  - WCAG contrast < 4.5:1
  - distance from the CTA > 1 viewport height, or below the fold while the CTA is above
  - hidden state: `display:none`, `visibility:hidden`, `opacity` < 0.3, `<details>` collapsed, `max-height:0; overflow:hidden`, or `aria-hidden="true"` on visible material terms
  - asterisk orphan: a `*` next to the price whose footnote is > 1500 px away in document flow
- [Own synthesis] Screenshot cross-check: material text present in the DOM but not legible in the screenshot (OCR confidence < 0.5) means it is hidden in practice.
- False positives: standard legal footers (copyright, address); accordion FAQs. Require a material-term keyword and proximity to a purchase or subscription CTA.
- Severity: high when renewal, price or fee terms are hidden near a purchase CTA; low for generic legal text.

### Gaps
- No regulation found with a numeric online font-size threshold. The 12 px value is my own heuristic.

---

## 14. Subscription Trap (hidden subscription, forced continuity, free-trial auto-conversion)

### Takeaway
The detectable core is a "free trial" or one-off-looking payment that silently converts to recurring billing. Signals are the recurring-billing wording, its prominence relative to the "free" claim, and the absence of a reminder or cancellation disclosure. Mathur found 14 hidden-subscription instances, and UIGuard text-detects forced continuity ("7 days free, then…").

### Cited Findings
- Mathur: Hidden Subscription, 14 instances on 13 sites (wsjwine example above). — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- UIGuard forced continuity: text-based, example "7 days free, then…" (n=1, P/R 1.0). — [UIGuard](https://arxiv.org/html/2308.05898v2)
- CCPA lists "subscription trap" and "SaaS billing". — [PK] [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)
- EU CPC sweep counted sites hiding subscription information (sub-count not verified in this session). — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf)
- US context: the FTC "Click-to-Cancel" amendments to the Negative Option Rule (Oct 2024) were vacated by the 8th Circuit in July 2025. ROSCA still applies. — [PK; verify] [FTC Negative Option Rule page](https://www.ftc.gov/legal-library/browse/federal-register-notices/negative-option-rule)

### Inferences
- [Own synthesis] Regexes:
  - `/\b(free|\$0|rs\.?\s?0)\b.{0,40}\b(trial|for \d+ (days?|weeks?|months?))\b.{0,80}\b(then|after which|thereafter)\b.{0,30}[\d,.]+\s*(\/|per)\s*(mo(nth)?|yr|year|week)/`
  - `/\b(auto(matic(ally)?)?[- ]?renew(s|al)?|renews automatically|until (you )?cancel(led)?|recurring (charge|payment|billing))\b/`
- [Own synthesis] Prominence asymmetry: font-size or contrast of "FREE" vs the post-trial price (reuse the Hidden Information metrics). Flag ratio ≥ 2 or a recurring price with contrast < 4.5:1.
- [Own synthesis] Card-before-trial: a payment form (`autocomplete="cc-number"`) on a page whose CTA says "Start free trial" is a risk signal, not proof.
- False positives: clearly disclosed subscriptions with equal-prominence price and an easy cancel link.
- Severity: high when the recurring term is hidden or small; medium when it is disclosed but the trial needs a card.

### Gaps
- No published accuracy beyond UIGuard's n=1 result.

---

## 15. Roach Motel (easy in, hard out)

### Takeaway
Roach Motel is the asymmetry between easy sign-up or subscribe and difficult cancel or delete. Automated detection measures flow-length and channel asymmetry and the presence of an online cancel path. It overlaps Obstruction and Subscription Trap.

### Cited Findings
- Brignull: the "roach motel" makes it easy to get into a situation but hard to get out (now often termed "hard to cancel"). — [PK] [deceptive.design types](https://www.deceptive.design/types)
- Mathur: Hard to Cancel, 31 instances. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)

### Inferences
- [Own synthesis] Signals: a sign-up path of ≤2 steps vs a cancel path requiring phone, chat or email; no "cancel" or "delete account" link findable within 3 clicks of account settings (crawl the settings DOM for `/\b(cancel|delete|close) (my )?(account|subscription|membership|plan)\b/`); a cancel button leading to repeated retention modals (count them).
- [Own synthesis] Severity: high when no online cancellation exists for an online-purchased subscription.
- False positives: a legitimate data-retention notice; a one-step retention offer.

### Gaps
- No automated roach-motel detector accuracy found.

---

## 16. Confirmshaming

### Takeaway
Confirmshaming is very common (Mathur: 169 instances on 164 sites) and textually distinctive. The decline option is written in the first person as a self-deprecating statement ("No thanks, I hate saving money"). Experimental evidence suggests it raises acceptance modestly (≈20% vs <15% control in one study, via a secondary source). No corpus linguistics study of guilt or shame wording was found.

### Cited Findings
- Mathur: 169 instances on 164 sites, classified as asymmetric and not covert. Examples: "No thanks, I hate saving money"; "No thanks, I hate fun & games". — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- CCPA definition: using phrasing, video, audio or other means to create fear, shame, ridicule or guilt so the user buys or continues a subscription. Illustration: a flight platform using "I will stay unsecured" when a user declines insurance. — [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/)
- Effectiveness: coverage of a study led by Lior Strahilevitz reports confirmshaming raised opt-in to nearly 20% vs below 15% in the control. Secondary source; verify against Luguri & Strahilevitz, "Shining a Light on Dark Patterns", J. Legal Analysis 2021. — [Builtin article](https://builtin.com/articles/confirmshaming); [PK] [J. Legal Analysis](https://academic.oup.com/jla/article/13/1/43/6180579)
- Qualitative work: a 2024 Relevance Theory thesis found users perceive guilt wording in "No" options as disrespectful (full text embargoed until 2027). — [Unhas repository](https://repository.unhas.ac.id/id/eprint/44795/index.html)
- Brignull's confirmshaming write-up. — [deceptive.design article](https://www.deceptive.design/articles/websites-that-insult-you---the-ux-dark-pattern-of-confirmshaming)
- UIGuard has confirmshaming in its taxonomy but does not evaluate it. — [UIGuard](https://arxiv.org/html/2308.05898v2)

### Inferences
- [Own synthesis] Structural signature: a decline button or link whose text (a) begins with a dismissal token and (b) continues with a first-person clause expressing a negative self-attribute or forfeited benefit:
  - `/^\s*(no|nope|nah)\b[,.!]?\s*(thanks?|thank you)?[,.!]?\s*i('?m| am| do not| don'?t| prefer| would rather|'d rather| hate| like| want| will| enjoy| love| already)\b/`
  - Benefit-forfeit: `/\bi('?ll| will)? (pay|keep paying) full price\b|\bi (don'?t|do not) (want|like|need) (to save|savings|discounts?|free|deals|money|security|protection)\b|\bi('?d| would) rather (miss out|pay more|stay)\b|\bi('?ll| will) (stay|remain) (unsecured|unprotected|uninformed|broke|poor)\b|\bi (hate|don'?t care about) (fun|saving|money|my (health|skin|family))\b/`
  - Lexicon cues: hate, don't care, rather, miss out, full price, unprotected, unsecured, boring, poor, ugly, lazy, risk.
- [Own synthesis] Context requirement: the element is the negative member of an accept/decline pair (see False Hierarchy pairing) inside a modal, upsell or opt-in. A plain "No thanks" alone is *not* confirmshaming.
- [Own synthesis] Severity: medium (manipulative, visible, not covert per Mathur); high when combined with false hierarchy or an insurance or financial upsell.
- False positives: humorous but neutral declines ("Maybe later"), and decline text describing a consequence factually ("Continue without insurance"). Require first-person negative self-attribution or emotional words.

### Gaps
- I found no study that quantifies guilt or shame lexical features across a corpus of confirmshaming strings. Mathur's 169 strings (via the Yada dataset) could serve as a corpus.

---

## 17. Forced Registration (forced enrollment, account wall)

### Takeaway
Forced registration requires creating an account or giving an email to view content, check out, or play a "game". Mathur found 6 forced-enrollment cases, 4 bundling ToS acceptance with marketing consent. Detection: blocking login or sign-up overlays, no guest checkout, and email gates on discounts or spin wheels.

### Cited Findings
- Mathur: Forced Enrollment, 6 instances. 4 used a checkbox bundling ToS with marketing emails. — [Mathur et al. 2019](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Gray et al. 2018 "forced action": requiring the user to perform a certain action to access (or continue to access) certain functionality. — [PK] [Gray et al. 2018](https://dl.acm.org/doi/10.1145/3173574.3174108)
- CCPA lists "forced action" (e.g., forcing sign-up or app download to access a service). — [PK] [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)
- UIGuard Privacy Zuckering (forced data sharing) P 0.80 / R 0.67. — [UIGuard](https://arxiv.org/html/2308.05898v2)

### Inferences
- [Own synthesis] DOM cues: a modal containing `input[type=email]` or `input[type=password]` that covers ≥60% of the viewport (threshold borrowed from arXiv 2603.21515), with no close control, `body{overflow:hidden}`, and content blurred behind it (`filter: blur`); checkout pages with no `/\bguest\b|continue without (an )?account|checkout as guest/` option.
- [Own synthesis] Text: `/\b(sign (up|in)|log ?in|create (an )?account|register) to (continue|view|see|unlock|read|checkout|get)\b|\benter your (email|phone) to (unlock|reveal|spin|get)\b/`.
- False positives: paid content paywalls (legitimate business model, but report as low); account-required services by nature (banking).
- Severity: medium for checkout without a guest option; high when bundled consent is required.

### Gaps
- No accuracy figures specific to forced registration on the web.

---

## 18. Gamification Pressure (spin-to-win, streaks, coins, loot-style rewards)

### Takeaway
I found no peer-reviewed study of e-commerce spin-to-win wheels as dark patterns. The academic anchor is game dark patterns (Zagal et al. 2013: temporal, monetary, social), and UIGuard detects one game-derived pattern, the Social Pyramid (P 0.50 / R 0.88). Spin-to-win detection should rely on structural signals: an email gate, prize probabilities in client JS, a predetermined "win", and a timer on the won coupon.

### Cited Findings
- Zagal, Björk & Lewis (FDG 2013) "Dark Patterns in the Design of Games": temporal (grinding, playing by appointment), monetary (pay to skip, pre-delivered content, monetized rivalries) and social (social pyramid schemes, impersonation) patterns. — [PK] [FDG 2013 paper](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)
- UIGuard: Social Pyramid P 0.50 / R 0.88 (n=16); Watch-ad-to-unlock P 0.67 / R 1.00 (n=2); Pay-to-avoid-ads P 0.87 / R 0.90 (keyword patterns "remove/disable/block… ad(s)", "watch… ad(s)"). — [UIGuard](https://arxiv.org/html/2308.05898v2)
- A 2024 Lisbon master's thesis studies "spin the wheel" and raffles in e-commerce (GA4 data and ML). — [ULisboa repository](https://repositorio.ulisboa.pt/entities/publication/2a79e2a9-6ac2-40d2-aea0-2d1cb2c27bb8)
- A 2015 Porto dissertation covers dark patterns in gamified systems. — [U. Porto repository](https://repositorio-aberto.up.pt/handle/10216/79494)
- Vendor claim (unverified): spin-to-win pop-ups convert at 13.2% vs 3.1% for standard pop-ups (OptinMonster via blogs). — [LaunchMyStore blog](https://launchmystore.io/blog/gamification-ecommerce-boost-engagement-sales)
- Karagoel & Nathan-Roberts 2021 survey dark patterns across social media, gaming and e-commerce. — [deceptive.design summary](https://deceptive.design/articles/dark-patterns-social-media-gaming-and-e-commerce)

### Inferences
- [Own synthesis] Text cues: `/\b(spin (the|to) (wheel|win)|scratch (card|to win)|try your luck|you('?ve)? won|claim your (prize|reward)|daily (streak|reward|check[- ]?in)|don'?t (lose|break) your streak|coins?|gems?|points? expire|level up|mystery (box|gift))\b/`.
- [Own synthesis] DOM cues: `<canvas>` or SVG wheel with rotating CSS `transform: rotate()` animation; a config object in page JS with segment labels and `probability`/`chance`/`weight` fields (inspect inline scripts and known apps' globals). If all "winning" segments have probability 1 or the losing segments ("No luck") have 0, the game is rigged, i.e., deceptive framing of a fixed coupon.
- [Own synthesis] Interaction tests: spin N times across reloads or cleared storage. An identical "win" every time means a predetermined outcome. A won coupon followed immediately by a countdown ("Your 15% code expires in 10:00") is a FOMO compound; reuse the timer reset tests.
- [Own synthesis] Forced-registration overlap: the spin needs an email or phone first, so cross-flag Forced Registration.
- [Own synthesis] Streak and points pressure: loss-framed text (`/\b(lose|expire|forfeit|reset)\b.*\b(streak|points|coins|rewards)\b/`), with expiry timers on points.
- False positives: genuine loyalty programmes with transparent terms; actual random raffles with published odds.
- Severity: low for a transparent game; medium with an email gate or expiring reward; high with a rigged outcome presented as chance.

### Gaps
- No peer-reviewed measurement of spin-to-win prevalence or rigging on shopping sites was found.

---

## Cross-cutting Q3: Multilingual cues (Urdu, Hindi, Roman Urdu/Hindi)

### Takeaway
I found **no published dark-pattern dataset or detection study in Urdu, Hindi or Roman Urdu/Hindi**. Existing detection datasets are almost all English, and one Arabic dataset (Saudi e-commerce apps, 223 snippets) is the only non-English example surfaced. India's CCPA 13-category taxonomy is the most relevant label scheme for South Asian sites. Any multilingual lexicon must therefore be the project's own and needs validation.

### Cited Findings
- No Hindi or Indic annotated dark-pattern corpus was surfaced. An Arabic e-commerce-app dataset of 223 annotated UI snippets across 5 DP categories plus non-DP has authors noting that nearly all existing detection datasets are English-only (seen via a LinkedIn summary, not the paper). — [search: LinkedIn summary](https://sa.linkedin.com/in/rehamalabduljabbar)
- English baseline dataset (Yada et al., Mathur-derived) is English only. — [arXiv 2211.06543](https://arxiv.org/pdf/2211.06543)
- India context: CCPA Guidelines notified 30 Nov 2023 with 13 patterns in Annexure 1. Non-binding interpretive language says the determination depends on facts. — [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/); [JSA Prism PDF](https://jsalaw.com/wp-content/uploads/2023/12/JSA-Prism-Consumer-Protection-Guidelines-for-Prevention-and-Regulation-of-Dark-Patterns-20233-Final.pdf); [Draft Guidelines PDF, consumeraffairs.nic.in](https://consumeraffairs.nic.in/sites/default/files/file-uploads/latestnews/Draft%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns%202023.pdf)
- A June 2026 Datum Intelligence consumer survey estimates Indian shoppers lose ₹25,000–28,000 crore a year to dark patterns and says 88% of online buyers are affected (survey, not a dataset). — [Business Today](https://www.businesstoday.in/india/story/dark-patterns-cost-indians-up-to-rs28000-cr-a-year-88-of-online-buyers-affected-report-535812-2026-06-09); [Angel One](https://www.angelone.in/news/Economy/dark-patterns-cost-indian-online-consumers-25-000-28-000-crore-annually-datum-intelligence-report)
- No Pakistan-specific dark-pattern research or regulation was found. — [search result summary; no source located]

### Inferences
- [Own synthesis, unvalidated] Seed lexicon (normalise Roman spelling variants: `hai|he|hy`, `kerain|karein|karen|krein`, `abhi|abi`, `sirf|srf`):
  - **Urgency (Hindi Devanagari):** जल्दी करें, आज ही, सीमित समय, ऑफ़र खत्म होने वाला है, आखिरी मौका, सिर्फ आज
  - **Urgency (Urdu):** جلدی کریں، آج ہی، محدود وقت، آفر ختم ہونے والی ہے، آخری موقع، صرف آج
  - **Urgency (Roman Urdu/Hindi):** `/\b(jaldi\s*(karein|karen|kro|karo)|aaj\s*hi|sirf\s*aaj|aakhri\s*mauq[ae]|offer\s*khatam|waqt\s*kam\s*hai|limited\s*time)\b/`
  - **Scarcity:** केवल \d+ बचे / صرف \d+ باقی / `/\b(sirf|srf|bas)\s*\d+\s*(baqi|bache|bachay|reh\s*gaye|left)\b|\bstock\s*khatam\b/`
  - **Popularity:** \d+ लोग अभी देख रहे हैं / \d+ لوگ ابھی دیکھ رہے ہیں / `/\b\d+\s*(log|afraad)\s*(abhi\s*)?(dekh\s*rahe|khareed\s*(chuke|rahe))\b/`
  - **Confirmshaming (Roman):** `/\bnahi[n]?,?\s*(mujhe|main)\b.*\b(bachat|discount|faida|sasta)\b.*\b(nahi|pasand\s*nahi|nahi\s*chahiye)\b/` ("Nahi, mujhe bachat nahi chahiye")
  - **Reference pricing:** MRP, `/\b(pehle|asal\s*qeemat|qeemat)\b/`, पहले, اصل قیمت, "Rs." / "PKR" / "₹" prefixes
- [Own synthesis] South Asian sites often mix English UI terms ("Flash Sale", "Limited Stock") with local-language banners, so run the English regexes on all pages and the local lexicon additionally. OCR the screenshot because banners are often images. Tesseract has `urd` and `hin` models — [PK].
- [Own synthesis] Consider an LLM-based classifier with few-shot Urdu/Hindi examples as a fallback, given no labelled data.

### Gaps
- No Urdu, Hindi or Roman Urdu research, datasets or validated phrase lists exist in the sources I could find. The lexicon above is entirely my own and untested.
- I could not access the full Arabic dataset paper; its details come from a LinkedIn summary.

---

## Cross-cutting Q4: Severity scheme and regulatory mapping (synthesis)

### Takeaway
Severity should combine (1) proof of falsity (proven fake > unverified claim), (2) monetary or consent harm, and (3) regulatory blacklisting (UCPD Annex I, CCPA Annexure 1, DSA Art. 25/26, Omnibus Art. 6a).

### Cited Findings
- CCPA's 13 specified patterns: false urgency, basket sneaking, confirm shaming, forced action, subscription trap, interface interference, bait and switch, drip pricing, disguised advertisement, nagging, trick question, SaaS billing, rogue malwares. — [PK; partially confirmed by search snippets] [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)
- EU Reynders quote: nearly 40% of online shopping websites rely on manipulative practices. — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf)

### Inferences
- [Own synthesis] Proposed severity tiers:
  - **Critical:** proven-fake timer, random viewers or stock, sneaked paid item or fee, rigged game, fake close button.
  - **High:** hidden recurring billing, no online cancel, preselected paid add-on, unlabelled native ad, reference price disproven by 30-day history (EU).
  - **Medium:** confirmshaming, false hierarchy on a consequential choice, nagging after dismissal, tiny or low-contrast close, weakly labelled ads, forced registration.
  - **Low / info:** unverified scarcity or urgency claims, unverifiable reference price, single pop-ups.
- [Own synthesis] Escalation rule: unverified → proven requires a temporal or interaction test (reload, storage clear, cart diff, history). This mirrors Mathur's split between "dark pattern" and "deceptive".

### Gaps
- No standard published severity scale for dark patterns was found. This tiering is my proposal.
