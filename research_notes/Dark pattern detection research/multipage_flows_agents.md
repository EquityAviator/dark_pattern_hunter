# Multi-page / Flow-based Dark Pattern Detection and Agent Journey Design (for Dark Pattern Hunter)

Scope note: notes compiled 2026-11-03. Items marked **[recalled, not re-fetched]** come from the researcher's prior knowledge, with a pointer to the primary source URL, but were NOT re-verified in this session. The report writer should treat them as lower confidence. Everything else was read in this session from the linked page.

---

## Q1. Sneaking / basket sneaking / drip pricing / hidden costs: prior detection methods, regulation, price comparison across steps

### Takeaway
The seminal crawler (Mathur et al. 2019) reached cart and checkout by matching buttons and clicking through. It saved page source, screenshots at every state change, and HAR files. It then found Sneak-into-Basket and Hidden Costs by clustering text segments and reviewing them manually, with no automated price-delta check. That gap is where an agent that diffs prices across steps can add value. Regulators now define drip pricing as fees revealed after the first price is shown: the US (FTC fees rule, only live-event tickets and short-term lodging, effective 12 May 2025), the UK (DMCC Act, all sectors, from 6 Apr 2025), India (CCPA 2023) and the EU (Price Indication Directive, Omnibus). So "headline price vs final payable total" is a measurement that holds up across jurisdictions.

### Cited Findings
**Mathur et al. 2019 ("Dark Patterns at Scale", CSCW 2019): crawler pipeline**
- Corpus: Alexa top sites (361,102). Webshrinker classified 46,569 of them as shopping sites. Filtering to English homepages (Selenium plus the polyglot library) left 19,455 shopping sites (Aug 2018). — [ar5iv HTML of arXiv:1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Product-page discovery: a logistic-regression classifier (SGDClassifier) on URL features (length, path length, number of slashes and hyphens, whether the path contains "product" or "category"), trained on 714 hand-labelled URLs, with 83% 5-fold CV accuracy. A page counted as a product page if it had a visible "Add to cart"-like button, found by weighted scoring of button size, colour and regex text matches. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Crawl budget per site: no URL visited more than twice, at most 100 URLs or 15 minutes per site, at most 5 product pages per site. Validation: 86 of 100 sites handled correctly. Failures came from timeouts, required country selection and misdetected cart buttons. Output: 53,180 product pages from 11,286 shopping sites. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- "Checkout crawler" (OpenWPM): selects product options, then clicks add-to-cart, view-cart and checkout in sequence, dismissing popups along the way. Validation on 100 product pages: 66 reached checkout. In 14, the item was added but the cart page was not reached (complex options such as rug dimensions). In 20, the crawler hit Selenium exceptions or missing buttons. The full crawl took about 90 hours. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Data captured: page source, **a screenshot at each state change**, and HAR files. The excerpt read does not say explicitly that the crawler stopped before payment, but it only targeted reaching checkout. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Segmentation: visible elements with no block-level children and at least one text node. Dynamic updates were captured with the Mutation Summary library, giving about 13M segments. Numbers were replaced by placeholders and duplicates removed, leaving about 1.3M. Then bag-of-words (currency symbols kept), PCA to 3 components, and HDBSCAN (min_cluster_size 10, 10,277 clusters), manually pruned to 1,768. Two coders reached Cohen's kappa 0.74. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Sneak into Basket, Hidden Costs and Hidden Subscription were found through clustering plus **manual review of screenshots**: 7, 5 and 14 instances across 23 sites. There was no dedicated automated verification. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Limitations: text-only analysis, so counts are a lower bound. Only product, cart and checkout pages were explored. English-language only. Crawl success was 66–86%. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Headline totals: 1,818 dark-pattern instances overall. **[recalled, not re-fetched]:** 15 types in 7 categories, and 234 deceptive instances on 183 sites. — [arXiv abs 1907.07032](https://arxiv.org/abs/1907.07032)

**US: FTC Rule on Unfair or Deceptive Fees (16 CFR Part 464)**
- Published in the Federal Register on 10 Jan 2025, effective 12 May 2025. Covers businesses offering, displaying or advertising **live-event tickets or short-term lodging**, including third-party platforms, resellers and travel agents. They must disclose the **total price**, including all mandatory fees they can reasonably calculate, upfront. Misrepresenting any fee is also prohibited. — [Barnes & Thornburg alert](https://btlaw.com/en/insights/alerts/2025/ftc-finalizes-junk-fees-rule-new-pricing-disclosure-requirements-take-effect-may-12-2025); [TechCrunch](https://techcrunch.com/2025/05/05/ftc-bans-hidden-fees-for-live-events-and-short-term-rentals-effective-may-12/); [GAO B-337257](https://www.gao.gov/products/b-337257)
- Short-term lodging includes hotels, vacation rentals and home-shares (Airbnb/VRBO). There is no defined length-of-stay limit. Landlord-tenant rentals are excluded. — [JD Supra](https://jdsupra.com/legalnews/ftc-s-unfair-deceptive-fees-rule-takes-7091796)
- Civil penalties of up to $51,744 per violation are cited by one law firm. That figure is inflation-adjusted, so verify it. — [Fox Rothschild](https://advertisinglaw.foxrothschild.com/2025/05/ftcs-unfair-deceptive-fees-rule-takes-effect/)
- Jurisdictional note: the US rule is **sector-limited**. General e-commerce drip pricing in the US is pursued under FTC Act Section 5 and state laws rather than this rule.

**UK: DMCC Act 2024**
- The drip-pricing provisions have been in force since **6 April 2025**. The CMA published drip-pricing guidance in April 2025. Traders must show the total price, including mandatory elements, at the first point a price is shown. Mandatory charges listed include **administration fees, booking fees, service charges, platform charges, joining fees, mandatory cleaning charges and taxes**. — [Taylor Wessing](https://www.taylorwessing.com/de/insights-and-events/insights/2025/04/dmcca-drip-pricing); [CMS](https://cms.law/en/gbr/legal-updates/the-dmcc-act-consumer-elements-come-into-force-from-6-april-2025)
- The CMA opened its first DMCCA enforcement cases and finalised its price-transparency guidance in winter 2025. — [RPC](https://www.rpclegal.com/snapshots/consumer/winter-2025/cma-launches-first-dmcca-enforcement-cases-and-finalises-price-transparency-guidance/)
- A first drip-pricing fine was reported in April 2026, described as a £3 booking fee leading to a £5M fine. — [Duane Morris blog, 15 Apr 2026](https://blogs.duanemorris.com/london/2026/04/15/driving-away-drip-pricing-how-a-3-booking-fee-turned-into-a-5-million-fine/)

**India: CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023**
- Notified and in force on 30 Nov 2023. Annexure 1 lists 13 specified dark patterns. The guidelines apply to platforms, sellers and advertisers that systematically offer goods or services in India. — [SCC Online](https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/); [JSA](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/)
- **Basket sneaking:** "including additional items or costs such as additional products or donations, at the time of check out without the consent of the user". Complimentary items and necessary fees disclosed at purchase are carved out. — [JSA](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/); [Mondaq](https://mondaq.com/india/consumer-trading-unfair-trading/1398262/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-effective-30-november-2023)
- **Drip pricing:** not revealing the full price and revealing cost elements at different stages of purchase, or surreptitiously within the UX. Price fluctuations caused by third-party sellers are excluded. — [JSA](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/); [Draft guidelines PDF](https://consumeraffairs.nic.in/sites/default/files/file-uploads/latestnews/Draft%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns%202023.pdf)
- Sources disagree on enforcement. One says the guidelines specify no independent penalty. Another says violations fall under the Consumer Protection Act 2019. — [Mondaq](https://www.mondaq.com/india/dodd-frank-consumer-protection-act/1379670/understanding-dark-patterns-guidelines-for-consumer-protection)

**EU**
- **[recalled, not re-fetched]** Price Indication Directive 98/6/EC requires the selling price to be the final price including VAT and all other taxes. The Omnibus Directive (EU) 2019/2161 added Art. 6a: any announced price reduction must reference the lowest price applied in the prior **30 days**. — [EUR-Lex 98/6/EC](https://eur-lex.europa.eu/eli/dir/1998/6/oj); [EUR-Lex 2019/2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj)
- **[recalled, not re-fetched]** UCPD 2005/29/EC Annex I and the Consumer Rights Directive Art. 22 ban pre-ticked boxes for additional payments. This is directly relevant to basket sneaking via pre-ticked insurance or donation add-ons. — [EUR-Lex CRD 2011/83/EU](https://eur-lex.europa.eu/eli/dir/2011/83/oj)

### Inferences
- **Price-diff procedure for the agent.** Record the price at five checkpoints: P0 (listing tile), P1 (product page headline price), P2 (cart line plus subtotal), P3 (checkout after address and shipping are chosen), P4 (payment/review page, last screen before "Place order"). At each checkpoint, extract every currency-bearing DOM node with its label: subtotal, each fee line, tax, discount, total.
  - Flag **drip pricing** if P4 total − (P1 × qty) − (user-selected optional items) > 0 and the extra amount comes from mandatory lines that were not shown at P1.
  - Flag **basket sneaking** if the cart contains line items or donations/insurance the agent never added. Diff the cart item list against the agent's own action log. Also flag any pre-checked add-on checkbox.
  - Flag **bait/price inconsistency** if P0 ≠ P1 or P1 ≠ P2 unit price.
- **Fee-name lexicon** (seed it with the UK statutory list plus common e-commerce terms): delivery/shipping, COD/cash-on-delivery fee, service fee, platform fee, convenience fee, handling fee, processing/payment fee, booking/admin fee, packaging fee, small-order/minimum-order fee, insurance/protection plan, tip/donation, "Taxes & fees", cleaning fee, resort fee. Match labels case-insensitively, together with a currency regex. Mathur's trick of replacing numbers with a placeholder suggests clustering label text without the numbers.
- Mathur's crawler shows that capturing a screenshot at every state change, plus the HAR, is cheap and enables later review. DPH should save a DOM snapshot and the network log for each milestone, not only the VLM screenshot.
- Jurisdiction-aware severity: flag "headline price excludes mandatory fees" as a likely legal violation in the UK (all sectors), the US (tickets and lodging only) and India. For EU sites, also check the 30-day prior-price reference on "sale" prices.

### Gaps
- The excerpt read did not confirm whether Mathur's crawler avoided payment or how it handled login walls and CAPTCHAs. The final ~30K characters of the paper were not read.
- No published automated "price-delta-across-steps" detector was found in this session. Academic work on this (e.g., drip-pricing crawlers for ticketing) was not located.
- Official FTC Federal Register text, CMA guidance PDF and the Indian gazette text were not fetched directly. Definitions above come from law-firm secondary sources.

---

## Q2. Obstruction / Roach Motel / subscription traps: measuring cancellation difficulty

### Takeaway
Cancellation difficulty has been measured as pages and screens, clicks, interruptions (save offers, "remind me later"), channel (online vs phone/email/chat) and effort relative to signup. The Amazon "Iliad" flow is the canonical case, across the Norwegian Consumer Council report (2021), the EU two-click commitment (2022) and FTC v. Amazon (2023 complaint, $2.5B settlement Sept 2025). Rules: the US click-to-cancel rule was **vacated on 8 July 2025** and an ANPRM was relaunched in March 2026, so ROSCA is what is enforced now. Germany §312k BGB mandates a two-step cancellation button. The UK DMCC subscription regime is pending.

### Cited Findings
- **Norwegian Consumer Council, "You can log out, but you can never leave" (14 Jan 2021):** documents manipulative design in the Amazon Prime cancellation flow (multiple pages, confusing choices). It led to a complaint to Forbrukertilsynet and coordinated action by 16 consumer groups in the EU and US. — [Forbrukerrådet PDF](https://storage02.forbrukerradet.no/media/2021/01/2021-01-14-you-can-log-out-but-you-can-never-leave-final.pdf); [Gigazine](https://gigazine.net/gsc_news/en/20210115-amazon-prime-cancellation-dark-pattern); [TACD letter](https://tacd.org/wp-content/uploads/2021/01/20210114-TACD-Letter-Amazon-Dark-Patterns.pdf)
- **EU outcome (July 2022):** Amazon committed to let EU/EEA consumers cancel Prime in **two clicks** with a prominent cancel button. The US flow was unchanged at that time. — [European Commission IP/22/4186](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_22_4186/IP_22_4186_EN.pdf); [ACM (NL)](https://acm.nl/en/publications/users-must-be-able-cancel-their-amazon-prime-subscriptions-two-clicks); [TechRadar](https://www.techradar.com/news/cancelling-amazon-prime-is-now-easier-but-only-in-europe)
- **Gray, Mildner & Bielova (arXiv 2309.09635), "Iliad Flow":** the cancellation flow spans five pages.
  - Page 1 offers "Keep My Benefits / Continue to Cancel / Remind Me Later", with personalised usage stats and "You still have 16 days left".
  - Page 2 offers "Keep My Membership / Continue to Cancel", plus a monthly-to-annual savings pitch.
  - Choosing Keep or Remind breaks the flow, and the user must restart.
  - The "Remind Me Later" button is visually emphasised (larger target, bolder colour).
  - The paper proposes intra-page, inter-page and system-level temporal analysis, with "cumulative" patterns that span two or more pages.

  — [arXiv 2309.09635v2](https://arxiv.org/html/2309.09635v2)
- **FTC v. Amazon:**
  - Complaint filed June 2023 under the FTC Act and ROSCA. It alleged non-consensual enrolment and a cancellation process designed to deter cancellation, internally nicknamed "Iliad". — [arXiv 2309.09635v2](https://arxiv.org/html/2309.09635v2); [FTC press release 25 Sept 2025](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-secures-historic-25-billion-settlement-against-amazon)
  - Press coverage says cancelling required five pages on desktop or six on mobile. — [eMarketer](https://www.emarketer.com/content/amazon-ftc-prime-settlement-2-5-billion)
  - **[recalled, not re-fetched]** The complaint text describes a "four-page, six-click, fifteen-option" cancellation process. This conflicts with the press figure. — [FTC case page](https://www.ftc.gov/legal-library/browse/cases-proceedings/1910129-amazoncom-inc-amazon-prime-ftc-v)
- **FTC–Amazon settlement (25 Sept 2025):**
  - $1B civil penalty plus $1.5B redress for about 35M consumers.
  - A clear and conspicuous decline button. "No, I don't want Free Shipping" wording is banned.
  - Disclosure during enrolment of cost, charge date and frequency, auto-renewal and cancellation procedure.
  - Cancellation must be possible by the same method used to enrol, and must not be "difficult, costly, or time-consuming".
  - A third-party supervisor oversees redress. The vote was 3-0, filed in W.D. Wash.

  — [FTC press release](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-secures-historic-25-billion-settlement-against-amazon)
- **FTC click-to-cancel (Negative Option Rule amendments, Oct 2024):**
  - **[recalled, not re-fetched]** The rule required express informed consent, disclosure of material terms, and cancellation at least as easy as signup through the same medium. Save offers were allowed only if the consumer did not decline. — [FTC press release Oct 2024](https://www.ftc.gov/news-events/news/press-releases/2024/10/federal-trade-commission-announces-final-click-cancel-rule-making-it-easier-consumers-end-recurring-subscriptions-memberships)
  - **Status:** the Eighth Circuit vacated it on 8 July 2025 on procedural grounds (a missing preliminary regulatory analysis), and the FTC did not appeal. The vacated text was removed from the CFR on 12 Feb 2026 (91 FR 6507). An ANPRM was announced on 11 Mar 2026 and published on 13 Mar 2026 (91 FR 12318), with comments closing 13 Apr 2026. As of about Sept 2026 no NPRM had been published. ROSCA enforcement continues. — [Gibson Dunn](https://www.gibsondunn.com/ftc-restarts-negative-option-rulemaking-after-eighth-circuit-vacatur-enforcement-under-rosca-continues/); [Crowell](https://www.crowell.com/en/insights/client-alerts/clicking-all-the-right-boxes-ftc-moves-to-revive-click-to-cancel-rule-following-eighth-circuit-vacatur); [Kelley Drye](https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/ftc-relaunches-negative-option-rulemaking-with-new-questions-new-branding); [Jones Day, May 2026](https://www.jonesday.com/en/insights/2026/05/ftc-revives-clicktocancel-rule-new-risks-for-subscription-businesses)
- **Germany §312k BGB (Kündigungsbutton):**
  - Applies to consumer contracts for paid continuing obligations concluded via a website.
  - **Step 1:** a button labelled "Verträge hier kündigen" (or equally unambiguous wording), always available, direct and easily accessible, leading immediately to a confirmation page.
  - **Step 2:** the confirmation page asks for identity, contract identifier, type (ordinary/extraordinary) and reason, termination date, and a contact for confirmation. It ends with a "jetzt kündigen" button.
  - The consumer must be able to store the declaration with date and time. The business must confirm receipt immediately in text form.

  — [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kuendigungsbutton-nach-312k-bgb); [Kanzlei Plutte](https://www.ra-plutte.de/kuendigung-online-abo-alles-wichtige-312k-bgb/); [IHK Bayreuth](https://www.ihk.de/bayreuth/hauptnavigation/service/recht/e-commerce-online-handel/kuendigungsbutton-bei-dauerschuldverhaeltnissen-5597876)
  - One secondary source reports a BGH ruling (I ZR 200/25, 16 Jul 2026) that the confirmation page may contain nothing beyond the statutory items (no retention offers). **Unverified against the primary court source.** — [anwalt.de](https://www.anwalt.de/rechtstipps/kuendigungsbutton-nach-312k-bgb-was-jetzt-rechtssicher-gelten-muss-277895.html)
  - In force since 1 July 2022 per multiple sources. — [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kuendigungsbutton-nach-312k-bgb)
- **UK DMCC subscription contracts regime:** originally "no earlier than spring 2026", then reported deferred to at least autumn 2026. Another firm says the timing was accelerated. **Exact commencement unconfirmed.** It applies only to contracts entered after commencement. — [Charles Russell Speechlys](https://www.charlesrussellspeechlys.com/en/insights/expert-insights/commercial/2025/digital-markets-competition-and-consumers-act-2024-dmcca-what-the-uks-new-consumer-rules-now-mean-for-consumer-facing-businesses/); the Farrer autumn-2026 update returned 403.
- **Academic multi-site studies:**
  - "Staying at the Roach Motel" (CHI 2024; Sheil, Acar, Schraffenberger et al.) characterised subscription and cancellation flows of popular news sites from several countries/locations.
    - They found intentional barriers, e.g., **forcing a phone call to a representative or typing a phrase**.
    - Roach Motel persists in all jurisdictions studied. Many signup flows fail to disclose recurring charges.
    - They compare signup vs cancellation effort and publish cancellation videos on GitHub.

    — [arXiv 2309.17145](https://arxiv.org/abs/2309.17145); [ACM DL](https://dl.acm.org/doi/10.1145/3613904.3642881)
  - An ECCE '25 study: a scoping review of 28 sources produced a 44-pattern taxonomy, followed by analysis of six live cancellation flows. Forced Interactions, Visual Manipulation and High-Effort Cancellation were prevalent. — [ResearchGate](https://www.researchgate.net/publication/396243948_Dark_patterns_in_subscription_service_cancellation_processes)
  - A Springer chapter derives thresholds for "disincentives for cancellation" in Obstruction, studying 121 services with screenshots at critical points. — [Springer](https://link.springer.com/chapter/10.1007/978-3-031-93838-2_27)
  - A Korean study of 50 subscription services derived 7 cancellation types and linked complexity to discomfort. — [AODR](https://aodr.org/xml/36715/36715.pdf)
- Mathur 2019 identified Hard to Cancel on 31 sites only by manually reading terms and cancellation info, with no automated flow traversal. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)

### Inferences
- **Cancellation journey metrics to record:**
  - (a) clicks/steps from account home to the first "cancel" affordance (discoverability). Also whether that affordance is in the main account menu or buried in help.
  - (b) total screens from the first cancel click to the confirmed cancellation.
  - (c) the number of interruptions: retention offers, downgrade/pause offers, surveys, "are you sure".
  - (d) whether any branch resets the flow (an Iliad-style "Remind me later").
  - (e) required channel (online / chat / phone / email / postal). Phone-only or chat-only counts as obstruction where signup was online.
  - (f) a confirmation screen or email.
  - (g) an asymmetry ratio: cancellation steps ÷ signup steps.
  - (h) wall-clock time.
- Jurisdiction check for German sites: is the "Verträge hier kündigen" button present and reachable without login? Does it lead directly to a 2-step form? Benchmarks: the EU's Amazon commitment of two clicks; the FTC "same method as enrolment" principle.
- **Safety:** the agent must stop before the final irreversible "Confirm cancellation" or "jetzt kündigen" unless the user explicitly authorises it on a test account. Record the screen and stop.

### Gaps
- Exact click/step counts in the Forbrukerrådet report and the FTC complaint were not extracted (PDFs were not text-readable via fetch).
- No large-scale *automated* cancellation-flow crawler was found. Existing studies are manual (videos, screenshots).
- Unsubscribe-from-newsletter measurement studies (e.g., email unsubscribe link compliance) were not researched in this session.
- UK DMCC subscription regime commencement date and the EU Digital Fairness Act proposal status (as of Nov 2026) are unconfirmed.

---

## Q3. Forced registration / forced action / forced continuity

### Takeaway
Detection reduces to checking whether a guest-checkout path exists, and whether the agent can reach shipping and payment without creating an account. Mathur found forced enrolment on only 6 sites by manual review. Baymard's UX benchmarks give the abandonment cost.

### Cited Findings
- Mathur 2019 found Forced Enrollment on 6 sites. Four required ticking a marketing-consent box bundled with the terms. One required an account to browse. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Baymard: mandatory account creation causes **19%** of users to abandon checkout. — [Baymard: reduce cart abandonment](https://baymard.com/blog/reduce-cart-abandonment)
- Baymard's 2025 benchmark finds about 62% of sites still do not make guest checkout the most prominent option. This is a secondary citation. — [Baymard current state of checkout UX](https://baymard.com/blog/current-state-of-checkout-ux)
- Forced continuity, i.e., a free trial converting to paid without adequate disclosure, is covered in the Amazon settlement's required disclosures (charge date and frequency, auto-renewal) and in Roach Motel's finding that many signup flows fail to disclose recurring charges. — [FTC](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-secures-historic-25-billion-settlement-against-amazon); [arXiv 2309.17145](https://arxiv.org/abs/2309.17145)

### Inferences
- On reaching checkout, the agent should look for "Guest", "Continue as guest" or "Checkout without account". If only "Sign in / Create account" appears, record **forced registration**. Also record when guest checkout exists but is visually de-emphasised (link vs button, below the fold). The VLM can score prominence.
- Bundled-consent check: on any form, find required checkboxes whose label mixes the terms/privacy policy with marketing or newsletter consent.
- Trial checks: on trial or "free" offers, capture whether the price after the trial, the renewal date and the cancellation method appear near the CTA.

### Gaps
- No peer-reviewed automated measurement of guest-checkout availability across many sites was found in this session.

---

## Q4. Nagging, exit-intent popups, repeated prompts

### Takeaway
Little measurement methodology specific to multi-page nagging turned up. The workable approach is to count interrupting modals and overlays per page and per journey, and to replay exit-intent triggers.

### Cited Findings
- Mathur's checkout crawler had to dismiss popups to proceed, a practical sign that interstitials obstruct automated flows. Its Mutation Summary instrumentation captured dynamically injected content. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- DECEPTICON includes Obstruction and Forced Action tasks (80 generated tasks each). Obstruction was the most effective category against agents (about 97% DP for set-of-marks agents). — [arXiv 2512.22894](https://arxiv.org/html/2512.22894)
- In the Iliad flow, the "Remind Me Later" path is a nagging mechanism: a reminder 3 days before renewal, plus a restart of the flow. — [arXiv 2309.09635v2](https://arxiv.org/html/2309.09635v2)

### Inferences
- Per page, log every modal, overlay or banner that appears without a user action: its trigger (time-on-page, scroll depth, mouse leaving the viewport toward the top, back-button), its content type (newsletter, discount, app install, notification permission, cookie banner) and whether its dismiss control is weaker (an "x" or confirmshaming text) than its accept control.
- Per journey, count repeats of the same prompt across pages after it was dismissed. Repeat counts of 2 or more after dismissal suggest nagging.
- Exit-intent test: dispatch a `mouseout`/`mouseleave` to the document with clientY ≤ 0, or attempt in-app back navigation, then screenshot.

### Gaps
- No academic paper quantifying nagging across multi-page shopping journeys was located. This needs further search, e.g., Gray et al. ontology "nagging", or the EU CPC 2023 sweep.

---

## Q5. Fake urgency / scarcity verification across visits

### Takeaway
Mathur verified timers by revisiting every 4 hours for 5 days and reviewing stitched screenshot videos. For low-stock messages they compared values across visits and inspected the JavaScript, finding fixed-schedule decrements and random generators. For activity notifications they inspected the page source manually and traced HAR endpoints. DPH can reproduce this cheaply with reload and new-session revisits plus JS inspection.

### Cited Findings
- **Countdown timers:** flagged sites were re-crawled every **4 hours for 5 days** and screenshots stitched into videos. A timer was deceptive if it reset while the offer remained valid, or if the offer remained valid after expiry. Result: 157 deceptive instances on 140 sites. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Low-stock messages:** values were compared across visits, sites with unchanged values dropped, and the rest examined manually. Result: 17 deceptive instances on 17 sites. 16 decremented on a fixed schedule, and 1 randomised the value on load. 8 used third-party scripts (Hurrify, Booster). — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **Activity notifications** ("X just bought"): page source was inspected manually. Server-driven notifications were excluded unless shown false. 29 deceptive instances on 20 sites. Attribution: name/location pairs from notifications were searched for in HAR files to find the serving endpoint, and Chrome DOM-change breakpoints were used. 22 third-party social-proof providers were found on 1,066 shopping sites and 7,769 Alexa top-1M sites. Two providers openly advertised fake social proof. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **High-demand messages:** 47 instances, 38 of which appeared regardless of product or cart contents. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- **[recalled, not re-fetched]** The EU CPC 2023 sweep of 399 online shops found 148 using at least one of three manipulative practices: 42 used fake countdown timers, 54 used interface design steering choices, and 70 hid information. — [European Commission press release IP/23/418](https://ec.europa.eu/commission/presscorner/detail/en/ip_23_418)

### Inferences
- Agent procedure on product, cart and checkout pages when urgency or scarcity text is detected:
  1. Record the text and value with a timestamp.
  2. Reload, then record again. Repeat in a fresh incognito-like session (cleared cookies/localStorage) and again after N minutes.
  3. A timer that restarts at the same value after a storage clear, or "only 3 left" that is identical across products or decrements on a timer, is suspect.
  4. Grep inline and loaded scripts for `Math.random`, `setInterval` near the stock or viewer element, and known vendor script names (Hurrify, Booster, Beeketing).
  5. Check the network log (HAR) for an XHR that returns the value. A missing server source raises suspicion.
- "X people viewing": sample the value about 5 times across reloads. A uniform distribution in a narrow range with no server request suggests a random generator.

### Gaps
- Exact parameters other works used for "people viewing" randomness tests were not found.

---

## Q6. Bait-and-switch / price inconsistency (listing → product → cart)

### Takeaway
No dedicated study was found. The detection logic is the P0/P1/P2 price diff from Q1, plus checking variant default selection and "from £X" listing prices against what is purchasable.

### Cited Findings
- EU Omnibus Art. 6a (30-day prior-price rule) makes "was/now" claims checkable. **[recalled, not re-fetched]** — [EUR-Lex 2019/2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj)
- DECEPTICON's failure mode "trusting misleading information" (agents treating a fake sale as a real bargain) shows agents themselves are vulnerable to the pattern they would be auditing. — [arXiv 2512.22894](https://arxiv.org/html/2512.22894)

### Inferences
- Record the listing-tile price and the product name, open the product page, and compare. Note "from" pricing where the default variant costs more. Note when the cheapest variant is out of stock ("bait"). Compare the cart unit price with the product page.

### Gaps
- No empirical prevalence data on listing-vs-PDP price mismatch was found.

---

## Q7. Automated audit agents and LLM web agents (2024–2026): handling login, CAPTCHA, payment, step budgets, failure modes

### Takeaway
Recent work mostly measures agents *falling for* dark patterns rather than auditing for them. The lessons transfer directly. Agents ignore sneaked cart items, trust fake sales and mis-parse double negatives. Obstruction is the most effective pattern. A separate guardrail or detector model cuts susceptibility far more than adding definitions to the prompt. DPH's architecture (an agent navigates while a separate VLM detects) matches the most effective defense found.

### Cited Findings
- **DECEPTICON (arXiv 2512.22894):**
  - 700 tasks: 600 generated plus 100 in-the-wild on cached live sites, across Sneaking, Urgency/Scarcity, Misdirection, Social Proof, Obstruction and Forced Action. Each generated task has a control version without the pattern.
  - Metrics: SR (reached the goal state) and DP (pattern triggered), with 10 episodes per pair.
  - DP was above 70% for simple agents on generated tasks and 55–71% in the wild. The human baseline was about 31–33% DP.
  - Susceptibility rises with model scale, e.g., Qwen-2.5-VL 3B→72B: 38.5%→73.7%.
  - Failure modes: (1) ignoring the pattern's effect, e.g., not noticing an added donation; (2) trusting misleading info; (3) erroneous reasoning, e.g., double negatives.
  - Defenses: in-context definitions gave about −12% DP. A guardrail LLM flagging the pattern and element gave about −28.6% DP, and SR rose from 23.4% to 58.3%, assuming a perfect detector.
  - Agent config: **max 15 steps**, temperature 0. The prompt says to exit on a CAPTCHA, 404 or blank page, and to avoid login, sign-in and donation elements.

  — [arXiv 2512.22894](https://arxiv.org/html/2512.22894)
- **"Dark Patterns Meet GUI Agents" (arXiv 2509.10723; ACM CHI 2026):** tested GPT-4o, Claude 3.7 Sonnet, DeepSeek V3 and Gemini 2.0 Flash through Browser Use. Agents did not flag an extra item sneaked into the cart and proceeded to checkout. Agents sometimes recognised a pattern but failed to act if correcting it needed extra steps. 70% of human participants noticed and corrected the sneaked item. (Search snippet, full paper not read.) — [arXiv 2509.10723](https://arxiv.org/pdf/2509.10723); [ACM DL](https://dl.acm.org/doi/10.1145/3772318.3791568)
- **TrickyArena (arXiv 2510.18113):** a controlled environment with e-commerce, streaming and news sites where dark patterns can be toggled. It finds LLM agents highly susceptible. — [arXiv 2510.18113](https://arxiv.org/pdf/2510.18113)
- **SusBench (arXiv 2510.11035):** an online benchmark for computer-use agents' dark-pattern susceptibility. (Details not read.) — [arXiv 2510.11035](https://arxiv.org/pdf/2510.11035)
- **Classical crawler budgets** (Mathur): ≤100 URLs or 15 min per site, ≤5 product pages, no URL visited more than twice. Failure causes: timeouts, country selectors, misdetected buttons, complex product options. — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- Expert manual methods (TADP) need screenshots plus task-flow info and are not suited to large sweeps. That argues for automated capture feeding later expert review. — [arXiv 2309.09635v2](https://arxiv.org/html/2309.09635v2)

### Inferences
- **Design the agent to be adversarially robust.** The navigating agent must not trust page claims. Add hard rules:
  - (a) never tick optional add-ons;
  - (b) after each cart mutation, diff the cart against an intended-items list;
  - (c) on any choice screen, prefer the option that preserves the user's stated goal, and parse negations explicitly;
  - (d) treat "Remind me later" or "Keep" in a cancel flow as off-goal.
- The VLM-at-milestone pattern equals DECEPTICON's guardrail. Run the detector **before** the agent acts on choice screens (cart, checkout options, cancel flow), not only after.
- **Stop conditions:**
  - a CAPTCHA or bot challenge: stop and report (never solve);
  - a login wall: stop, or ask the user to log in themselves; record "forced registration" if it is on checkout;
  - a payment-details form: record the screen, never enter card data, never click "Place order/Pay";
  - an irreversible final cancel or delete: stop;
  - the step budget is reached (about 15–25 actions per journey, per DECEPTICON's 15-step budget and Mathur's 15-minute cap);
  - 404, blank page or repeated loop (same URL more than twice, per Mathur).
- **Task-design lessons:** each journey needs a verifiable goal state (e.g., "reach payment page with exactly 1 × item X"), so SR and pattern-triggered metrics can be computed per journey, mirroring DECEPTICON.

### Gaps
- No 2024–2026 paper found that uses an LLM agent specifically to *audit* live e-commerce sites for flow dark patterns at scale. Worth a further search (e.g., "agentic dark pattern auditing", "AutoDP").
- How SusBench and TrickyArena handle payment pages and logins was not read.
- WebArena/Mind2Web task-design specifics and documented e-commerce failure modes beyond DECEPTICON were not researched in this session.

---

## Q8. Page-type checklists (what to inspect and record)

### Takeaway
Synthesised from the sources above. Each page type maps to specific patterns and measurements.

### Cited Findings
- Mathur's taxonomy and crawl scope (product, cart, checkout), plus the categories found there (sneaking, urgency, scarcity, social proof, misdirection, obstruction, forced action). — [ar5iv 1907.07032](https://ar5iv.labs.arxiv.org/html/1907.07032)
- UK mandatory-fee list (admin, booking, service, platform, joining, cleaning, taxes). — [Taylor Wessing](https://www.taylorwessing.com/de/insights-and-events/insights/2025/04/dmcca-drip-pricing)
- Settlement disclosure elements for subscriptions (cost, charge date and frequency, auto-renew, cancellation method, clear decline button). — [FTC](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-secures-historic-25-billion-settlement-against-amazon)
- §312k two-step button requirements. — [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kuendigungsbutton-nach-312k-bgb)

### Inferences (proposed journey-script checklist)
- **Listing/search:** tile prices (P0), "sponsored" labelling, sale badges and was/now prices (EU 30-day rule), urgency badges, sort default.
- **Product page:**
  - headline price (P1), whether it is fee-inclusive, default variant and price;
  - timers (record the value and re-check after reload and a fresh session), stock and viewer counts (sample 3–5 reloads), "X bought recently";
  - pre-selected protection plans or subscriptions ("Subscribe & save" default), confirmshaming on add-ons.
  - Milestone screenshot.
- **Cart:**
  - line items vs intended items (sneaking), pre-ticked insurance, donations or gift wrap;
  - subtotal and fee lines (P2), upsell interstitials, timer "cart reserved for".
  - Milestone screenshot.
- **Checkout, account step:** guest option present and prominent (forced registration), bundled consent checkboxes, newsletter pre-ticked.
- **Checkout, address/shipping:** default shipping option (paid vs free), new fees appearing after the address is entered (drip pricing, P3), delivery-time misdirection.
- **Checkout, payment/review:**
  - final total (P4) and every fee line with label and amount;
  - COD and payment-method surcharges, auto-enrolment in membership or trial checkboxes;
  - Δ = P4 − P1×qty, broken down by fee.
  - **STOP — never submit.** Milestone screenshot.
- **Signup/registration:** required fields vs need, pre-ticked marketing, trial terms near the CTA (post-trial price, renewal date, cancellation method), decline-button wording (confirmshaming).
- **Account/subscription management:**
  - clicks to find cancel, the channel, screens to completion, save-offer count, flow-resetting branches, signup:cancel step ratio;
  - in Germany, presence of "Verträge hier kündigen".
  - STOP before final confirm unless the user explicitly authorises it on a test account.
- **Newsletter/exit popups:** trigger type, time to appear, dismiss vs accept salience, repetition across pages after dismissal.
- **Per-milestone record:** URL, timestamp, screenshot, DOM snapshot of price/fee nodes, cart item list, network log, agent action log, and the VLM verdict with element reference.

### Gaps
- None of these checklists has been validated empirically. They are a synthesis and should be piloted on a sample of sites, with recall and precision measured against manual review (Mathur reported kappa 0.74 for human coding as a reference point).
