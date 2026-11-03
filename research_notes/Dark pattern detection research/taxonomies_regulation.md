# Dark Pattern Taxonomies and Regulation: Mapping onto the Dark Pattern Hunter 18-Category Taxonomy

Scope note: research run 2026-11-03. Items marked **[fetched]** were confirmed against a page retrieved in this session. Items marked **[not re-fetched]** come from the cited primary source but the exact wording was not re-checked in this session, so check them before quoting in the thesis.

Project's 18 categories (DPH): Nagging, Scarcity & Popularity, FOMO / Urgency, Reference Pricing, Disguised Ads, False Hierarchy, Interface Interference, Misdirection, Hard To Close, Obstruction, Bundling, Sneaking, Hidden Information, Subscription Trap, Roach Motel, Confirmshaming, Forced Registration, Gamification Pressure.

---

## Q1. What are the categories in each major academic and regulatory taxonomy?

### Takeaway
There are about a dozen major taxonomies, and most of them come from Brignull's original list and the Gray et al. 2018 five-strategy model (Nagging, Obstruction, Sneaking, Interface Interference, Forced Action). The current reference point is the Gray et al. CHI 2024 ontology, which merges 10 taxonomies into 64 types at three levels. For South Asian e-commerce the most relevant legal list is India's CCPA Guidelines (2023), with 13 specified patterns. The US "Click-to-Cancel" rule was vacated by the 8th Circuit on 8 July 2025.

### Cited Findings

#### A. Brignull / deceptive.design (current "types" list, 2026) [fetched]
The current list has 18 types, verbatim names with short definitions — [deceptive.design/types](https://www.deceptive.design/types):
1. "Sneaking": users go into a transaction on false assumptions because key information is hidden or shown late.
2. "Forced action": getting what they want requires users to accept an unwanted extra step.
3. "Hard to cancel": signing up is easy, but leaving a subscription is made hard.
4. "Preselection": a default option is chosen in advance to steer the decision.
5. "Obstruction": barriers make it harder to complete a task or reach information.
6. "Hidden subscription": users are enrolled in recurring charges without clear disclosure or consent.
7. "Hidden costs": a low headline price hides extra fees that only appear at checkout.
8. "Trick wording": confusing or misleading language pushes users into an action.
9. "Visual interference": information is hidden, obscured or disguised where users expect it to be clear.
10. "Fake social proof": made-up reviews, testimonials or activity make a product look more popular or credible.
11. "Fake urgency": a false time limit pressures users to act now.
12. "Nagging": repeated interruptions push users toward actions that may not serve them.
13. "Fake scarcity": false signals of limited supply or high demand pressure users to buy.
14. "Disguised ads": ads made to look like ordinary interface elements or content.
15. "Confirmshaming": guilt or shame used to push a choice.
16. "Comparison prevention": complex bundling of features and prices, or hard-to-find essentials, makes options hard to compare.
17. "Addictive Design": design that exploits psychological weaknesses to encourage compulsive use.
18. "Currency Confusion": real money turned into a virtual currency, hiding what users actually spend.
- The current page lists no legacy type names. It only says the site used to be called "Dark Patterns" (darkpatterns.org) — [deceptive.design/types](https://www.deceptive.design/types).
- Older Brignull names such as "Roach Motel", "Forced Continuity", "Misdirection", "Privacy Zuckering", "Bait and Switch", "Friend Spam", "Price Comparison Prevention" and "Sneak into Basket" are kept as low/meso-level entries in the Gray et al. 2024 ontology, attributed to Brignull — [Gray et al. 2024, arXiv HTML](https://arxiv.org/html/2309.09640) [fetched].

#### B. Gray, Kou, Battles, Hoggatt & Toombs, CHI 2018, "The Dark (Patterns) Side of UX Design"
- Five strategies, kept as high-level patterns in the 2024 ontology: "Nagging", "Obstruction", "Sneaking", "Interface Interference", "Forced Action" — [ACM DL 10.1145/3173574.3174108](https://dl.acm.org/doi/10.1145/3173574.3174108); confirmed as the ontology's high-level layer in [arXiv 2309.09640](https://arxiv.org/html/2309.09640) [fetched].
- Subtypes [not re-fetched; consistent with the ontology's attribution]:
  - Obstruction: Roach Motel, Price Comparison Prevention, Intermediate Currency.
  - Sneaking: Forced Continuity, Hidden Costs, Sneak into Basket, Bait and Switch.
  - Interface Interference: Hidden Information, Preselection, Aesthetic Manipulation, which contains Toying with Emotion, False Hierarchy, Disguised Ad and Trick Questions.
  - Forced Action: Social Pyramid, Privacy Zuckering, Gamification.
  - Source: [ACM DL](https://dl.acm.org/doi/10.1145/3173574.3174108).
- Gray 2018 is the original academic source for the "False Hierarchy" and "Gamification" labels that DPH uses — [ACM DL](https://dl.acm.org/doi/10.1145/3173574.3174108) [not re-fetched].

#### C. Mathur et al., CSCW 2019, "Dark Patterns at Scale: Findings from a Crawl of 11K Shopping Websites" [fetched]
- 7 categories and 15 types — [Princeton WebTAP project page](https://webtransparency.cs.princeton.edu/dark-patterns/):
  - **Sneaking**: Sneak into Basket; Hidden Costs; Hidden Subscription
  - **Urgency**: Countdown Timer; Limited-time Message
  - **Misdirection**: Confirmshaming; Visual Interference; Trick Questions; Pressured Selling
  - **Social Proof**: Activity Messages; Testimonials of Uncertain Origin
  - **Scarcity**: Low-stock Message; High-demand Message
  - **Obstruction**: Hard to Cancel
  - **Forced Action**: Forced Enrollment
- Scale: about 53K product pages from about 11K shopping sites. They found 1,818 instances on 1,254 sites (about 11.1%). 234 instances on 183 sites were outright deceptive, and 22 third-party vendors offered dark patterns as a service — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/); paper at [arXiv 1907.07032](https://arxiv.org/abs/1907.07032).
- The paper also coded each pattern along cognitive-bias attributes: asymmetric, covert, deceptive, hides information, restrictive. These attributes were then developed further in Mathur et al. 2021 — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032) [not re-fetched].

#### D. Mathur, Mayer & Kshirsagar, CHI 2021, "What Makes a Dark Pattern... Dark?" [not re-fetched]
- Six attributes in two themes — [arXiv 2101.04843](https://arxiv.org/abs/2101.04843); [ACM DL 10.1145/3411764.3445610](https://dl.acm.org/doi/10.1145/3411764.3445610):
  - "modify the decision space": **asymmetric**, **restrictive**, **disparate treatment**, **covert**
  - "manipulate the information flow": **deceptive**, **information hiding**
- Four normative lenses for judging why a pattern is a problem: individual welfare, collective welfare, regulatory objectives, autonomy — [arXiv 2101.04843](https://arxiv.org/abs/2101.04843).
- The paper argues that definitions in the literature are inconsistent and that attributes describe patterns better than fixed category lists. This is useful as a second labelling axis alongside DPH's category labels — [arXiv 2101.04843](https://arxiv.org/abs/2101.04843).

#### E. Gray, Santos, Bielova & Mildner, CHI 2024, "An Ontology of Dark Patterns Knowledge" [fetched]
- Merges 10 taxonomies into 64 synthesized types at high, meso and low levels — [arXiv 2309.09640](https://arxiv.org/abs/2309.09640); [dblp/CHI'24 DOI 10.1145/3613904.3642436](https://dblp.org/rec/conf/chi/GraySBM24).
- The 10 sources: Brignull, Bösch et al. 2016, Gray et al. 2018, Luguri & Strahilevitz 2021, Mathur et al. 2019, EDPB 3/2022, European Commission 2022, UK CMA 2022, US FTC 2022, OECD 2022 — [arXiv HTML](https://arxiv.org/html/2309.09640).
- High-level patterns: the abstract and introduction say five. The appendix table, however, groups patterns under **Sneaking, Obstruction, Interface Interference, Forced Action, Social Engineering**, and places **Nagging** as a meso-level pattern under Forced Action. The fetched text is internally inconsistent here, so check the final CHI version before citing — [arXiv HTML](https://arxiv.org/html/2309.09640).
- Appendix hierarchy as retrieved — [arXiv HTML, appendix](https://arxiv.org/html/2309.09640):
  - **Sneaking** → Bait and Switch; Disguised Ads; Hiding Information (→ Sneak into Basket; Drip Pricing, Hidden Costs, or Partitioned Pricing; Reference Pricing); (De)contextualizing Cues (→ Conflicting Information; Information without context)
  - **Obstruction** → Roach Motel (→ Immortal Accounts; Dead Ends); Creating Barriers (→ Price Comparison Prevention; Intermediate Currencies); Adding Steps (→ Privacy Mazes)
  - **Interface Interference** → Manipulating Visual Choice Architecture (→ False Hierarchy; Visual Prominence; Bundling; Pressured Selling); Bad Defaults; Emotional or Sensory Manipulation (→ Cuteness; Positive or Negative Framing); Trick Questions; Choice Overload; Hidden Information; Language Inaccessibility (→ Wrong Language; Complex Language); Feedforward Ambiguity
  - **Forced Action** → Nagging; Forced Continuity; Forced Registration; Forced Communication or Disclosure (→ Privacy Zuckering; Friend Spam; Address Book Leeching; Social Pyramid); Gamification (→ Pay-to-Play; Grinding); Attention Capture (→ Auto-Play)
  - **Social Engineering** → Scarcity or Popularity Claims (→ High Demand); Social Proof (→ Low Stock; Endorsements and Testimonials; Parasocial Pressure); Urgency (→ Activity Messages; Countdown Timers; Limited Time Messages); Personalization (→ Confirmshaming)
  - Note: the extraction places "Low Stock" under Social Proof and "Activity Messages" under Urgency. Mathur 2019 classifies these the other way round (Low-stock = Scarcity; Activity Messages = Social Proof). Treat this as a possible extraction artefact and verify against the CHI PDF.
- DPH labels that appear almost verbatim in the ontology: Nagging, Disguised Ads, False Hierarchy, Interface Interference, Obstruction, Bundling, Sneaking, Hidden Information, Roach Motel, Confirmshaming, Forced Registration, Reference Pricing, "Scarcity or Popularity Claims" (DPH "Scarcity & Popularity"), Gamification — [arXiv HTML](https://arxiv.org/html/2309.09640).

#### F. Luguri & Strahilevitz, "Shining a Light on Dark Patterns", Journal of Legal Analysis 13(1), 2021
- The study is an experiment: a nationally representative US sample was steered toward a "data protection" subscription. Acceptance was about 11% in the control group, 26% with mild dark patterns and 42% with aggressive ones. Counting drop-outs as declines, the figures are 11%, 25% and 37% — [Strahilevitz CPPA presentation, 2022](https://cppa.ca.gov/meetings/materials/20220329_30_day_1_item_2c_strahilevitz.pdf); paper at [SSRN 3431205](https://papers.ssrn.com/abstract=3431205) and [OUP JLA](https://academic.oup.com/jla/article/13/1/43/6180579). The exact decimals were not verified.
- Aggressive dark patterns caused consumer backlash, measured as anger and drop-out. Mild ones did not, which makes mild patterns the more insidious kind — [OUP JLA](https://academic.oup.com/jla/article/13/1/43/6180579), as summarised by [UChicago Law](https://www.law.uchicago.edu/news/shining-light-data).
- Less-educated participants were more susceptible to mild dark patterns. Trick questions and obstruction-style "hard to decline" flows were among the most effective tactics [not re-fetched; check the paper's tables] — [SSRN](https://papers.ssrn.com/abstract=3431205).
- The paper's own taxonomy table compiles categories including Nagging, Social proof, Obstruction, Sneaking, Interface interference, Forced action and Urgency, drawing on Gray 2018 and Mathur 2019. It is counted as one of the ontology's 10 sources — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).

#### G. US FTC staff report "Bringing Dark Patterns to Light" (September 2022)
- Published September 2022 — [FTC report page](https://www.ftc.gov/reports/bringing-dark-patterns-light) [fetched].
- The report groups patterns into four categories, per law-firm summaries; the FTC PDF itself was not fetched — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/); [Hunton](https://hunton.com/privacy-and-information-security-law/ftc-releases-report-on-dark-patterns):
  1. Design elements that **induce false beliefs** (false scarcity, fake countdown timers, fake "neutral" comparison sites, disguised ads)
  2. Design elements that **hide or delay disclosure of material information** (drip pricing, hidden fees)
  3. Design elements that **lead to unauthorized charges** (hard to cancel, free-trial-to-paid without consent)
  4. Design elements that **obscure or subvert privacy choices** (data-maximizing defaults, double-negative toggles)
- The FTC judges the overall "net impression" created by the combined design elements — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/).

#### H. FTC "Click-to-Cancel" / amended Negative Option Rule (2024) and its 2025 vacatur [fetched via secondary sources]
- In *Custom Communications, Inc. v. FTC*, the 8th Circuit vacated the rule on **8 July 2025**, six days before most provisions were due to take effect on 14 July 2025 — [Orrick InfoBytes](https://infobytes.orrick.com/2025-07-11/eighth-circuit-vacates-ftcs-click-to-cancel-rule-ahead-of-compliance/); [Arnall Golden Gregory](https://www.agg.com/news-insights/publications/eighth-circuit-strikes-down-ftcs-click-to-cancel-rule/).
- The grounds were procedural, under the APA and FTC Act s.22. The FTC did not issue a preliminary regulatory analysis even though the ALJ found the rule would exceed $100M in annual impact. The court did not rule on whether click-to-cancel is good policy — [AGG](https://www.agg.com/news-insights/publications/eighth-circuit-strikes-down-ftcs-click-to-cancel-rule/); [Gunderson](https://www.gunder.com/en/news-insights/insights/client-insight-eighth-circuit-vacates-ftcs-click-to-cancel-rule).
- Commentators expected the FTC not to appeal. Cancellation obligations continue through ROSCA, the original Negative Option Rule, FTC Act s.5 and state auto-renewal laws — [Mondaq](https://www.mondaq.com/unitedstates/consumer-trading-unfair-trading/1652134/eighth-circuit-cancels-ftcs-click-to-cancel-rule); [JD Supra](https://production.jdsupra.com/legalnews/eighth-circuit-vacates-ftc-s-click-to-8458274).

#### I. EU Digital Services Act (Reg. 2022/2065), Article 25 "Online interface design and organisation" [not re-fetched]
- Art. 25(1): providers of online platforms "shall not design, organise or operate their online interfaces in a way that deceives or manipulates the recipients of their service or in a way that otherwise materially distorts or impairs the ability of the recipients of their service to make free and informed decisions" — [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).
- Art. 25(2): the ban does not apply to practices already covered by the UCPD or GDPR. In practice this makes Art. 25 a residual rule for e-commerce, because most commercial dark patterns fall under the UCPD — [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).
- Art. 25(3): the Commission may issue guidelines on (a) giving more prominence to certain choices, (b) repeatedly asking for a choice already made, especially via pop-ups, and (c) making termination harder than subscribing. These line up with DPH's False Hierarchy, Nagging and Roach Motel / Subscription Trap. Recital 67 gives further examples — [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).

#### J. EU Unfair Commercial Practices Directive (2005/29/EC) and Commission Guidance 2021/C 526/01 [not re-fetched]
- The 2021 Guidance, section 4.2.7 "Data-driven practices and dark patterns", says dark patterns are covered by the UCPD's general clause (Art. 5), the misleading actions and omissions articles (Arts. 6–7), the aggressive practices articles (Arts. 8–9) and Annex I — [EUR-Lex 52021XC1229(05)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52021XC1229(05)).
- Annex I blacklist items relevant to DPH:
  - No. 7: falsely stating that a product is available only for a very limited time (fake urgency).
  - No. 20: describing a product as "free" when it is not.
  - No. 11a: hidden paid ranking (disguised ads).
  - Nos. 23b–23c: fake reviews and endorsements (fake social proof), added by Omnibus Directive 2019/2161.
  - Source: [EUR-Lex UCPD consolidated](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02005L0029-20220528).
- Separately, the Price Indication Directive (Art. 6a, inserted by the Omnibus Directive) requires a price reduction to state the lowest price of the previous 30 days. That is the EU's specific reference-pricing rule — [EUR-Lex Omnibus Directive 2019/2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj) [not re-fetched].

#### K. EDPB Guidelines 03/2022 on deceptive design patterns in social media platform interfaces
- Version 1.0 was adopted for consultation on 14 March 2022. Version 2.0 was adopted on 14 February 2023 — [vLex copy of the Guidelines](https://eu.vlex.com/vid/guidelines-03-2022-on-1034346387); [EDPB page](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en).
- Six categories — [activemind.legal](https://activemind.legal/guides/dark-patterns); [streamlex](https://streamlex.eu/law-resources/edpb-guidelines-on-dark-patterns/):
  - **"Overloading"**: too many requests, information or options.
  - **"Skipping"**: the design makes users forget or overlook data-protection aspects.
  - **"Stirring"**: emotional appeals or visual nudges.
  - **"Obstructing"**: hindering or blocking users from getting informed or managing their data.
  - **"Fickle"**: unclear or inconsistent interface design.
  - **"Left in the dark"**: information or controls are hidden.
  - Some secondary sites say "Hindering" instead of "Obstructing". Most sources found use "Obstructing", so check the EDPB v2.0 PDF.
- Subtypes [not re-fetched; check against v2.0]:
  - Overloading: Continuous prompting, Privacy Maze, Too many options.
  - Skipping: Deceptive snugness, Look over there.
  - Stirring: Emotional steering, Hidden in plain sight.
  - Obstructing: Dead end, Longer than necessary, Misleading action.
  - Fickle: Lacking hierarchy, Decontextualising (v2 adds Inconsistent interface and Language discontinuity).
  - Left in the dark: Conflicting information, Ambiguous wording or information.
  - Source: [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en).
- Scope: the guidelines cover social-media platforms and GDPR data-protection choices, not commercial checkouts. Their categories describe effects more than visual forms — [activemind.legal](https://activemind.legal/guides/dark-patterns).

#### L. EU Consumer Protection Cooperation (CPC) network sweep (results published 30 January 2023) [fetched via secondary]
- The sweep covered 399 online retail shops. **148 (37%)** used at least one of three targeted dark patterns — [European Commission press release IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf).
- Breakdown by pattern:
  - **Fake countdown timers**: 42 sites.
  - **Interface design or language steering** consumers toward purchases, subscriptions or other choices: 54 sites per [Osborne Clarke](https://www.osborneclarke.com/insights/european-consumer-protection-watchdogs-publish-dark-patterns-statistics), but 52 per [Loyens & Loeff](https://www.loyensloeff.com/insights/news--events/news/the-cpc-network-sweep-screening-shows-concerning-results/). The two sources conflict.
  - **Hidden or less visible important information**: 70 sites.
  - Apps of 102 of the screened sites were also checked, and 27 of them used at least one of the patterns.
  - Source: [Osborne Clarke](https://www.osborneclarke.com/insights/european-consumer-protection-watchdogs-publish-dark-patterns-statistics).

#### M. India: CCPA "Guidelines for Prevention and Regulation of Dark Patterns, 2023"
- Notified by the Central Consumer Protection Authority under s.18 of the Consumer Protection Act, 2019, on **30 November 2023**. They apply to "all online platforms offering goods or services, advertisers and sellers in India" — [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/); [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns) [fetched].
- Annexure 1 has 13 "specified dark patterns". The list is non-exhaustive and the illustrations are guidance only — [JSA Law](https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/). Names and summaries below are from [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns) [fetched]. The definitions are the article's summaries, not the Gazette's verbatim text. The JSA PDF returned 403. The draft text is at [consumeraffairs.nic.in draft PDF](https://consumeraffairs.nic.in/sites/default/files/file-uploads/latestnews/Draft%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns%202023.pdf).
  1. **"False Urgency"**: falsely stating or implying urgency or scarcity to mislead users into buying or acting immediately, including showing false popularity. Illustrations: claiming an item is the last one in stock; overstating limited stock.
  2. **"Basket Sneaking"**: adding items or services at checkout without the user's consent. Free samples, complimentary services and necessary fees disclosed at purchase (delivery, gift wrap, taxes) are excluded. Illustration: travel insurance added automatically to a flight booking.
  3. **"Confirm Shaming"**: using a phrase, video or audio to create fear, shame, ridicule or guilt so that users act. Illustration: "I will stay unsecured" when declining flight insurance.
  4. **"Forced Action"**: forcing users to buy an extra product, sign up for an unrelated service, or share personal information in order to get what they wanted.
  5. **"Subscription Trap"**: making cancellation impossible or complex, hiding the cancel option, forcing payment details or auto-debit for a free trial, or giving unclear cancellation instructions.
  6. **"Interface Interference"**: design that highlights some information and hides or obscures other relevant information to misdirect users. Illustrations: a light-coloured "no" button; symbols whose meaning is reversed.
  7. **"Bait and Switch"**: advertising one outcome or product and then delivering an alternative, often a dearer one. Illustration: an item shown as available, then "out of stock" with a pricier substitute offered.
  8. **"Drip Pricing"**: not revealing price elements upfront or revealing them surreptitiously. Illustrations: the real price only appears at checkout; a product sold as "free" that needs in-app purchases; a paid service blocked until an extra purchase is made. Price changes caused by third-party sellers are excluded for marketplaces.
  9. **"Disguised Advertisement"**: ads presented as user-generated content, news articles or false ads. The duty to disclose falls on the seller or advertiser.
  10. **"Nagging"**: repeated requests, options or interruptions unrelated to the intended purchase, unless the user has permitted them. Illustrations: repeated prompts to download an app or allow notifications, location or cookies.
  11. **"Trick Question"**: deliberately confusing or vague wording that misguides users. Illustration: "opt out forever?" with the options "Yes. I would like to receive updates." / "No. Not now."
  12. **"Saas Billing"**: recurring payments in software-as-a-service models collected without the user's knowledge or consent. Illustrations: not telling users when a free trial converts to paid; silent auto-renewal; positive-option billing.
  13. **"Rogue Malwares"**: ransomware or scareware that misleads users, for example a false claim that the device is infected followed by a fake "antivirus", or malware-embedded links.
- The definition of "Dark patterns" covers practices or deceptive design patterns in UI/UX that mislead or trick users by undermining their autonomy, decision-making or choice, amounting to misleading advertisement, unfair trade practice or violation of consumer rights — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); [Exchange4media](https://www.exchange4media.com/marketing-news/ccpa-new-guidelines-to-target-dark-patterns-like-subscription-trapping-nagging-131246.html).

#### N. India: CCPA self-audit advisory (5 June 2025) [fetched via secondary]
- On 5 June 2025 the CCPA issued an "Advisory ... on Self-Audit by E-Commerce Platforms". It asks platforms to self-audit for the 13 dark patterns **within three months** and encourages them to file self-declarations that they use none — [Tribune India](https://www.tribuneindia.com/news/business/ccpa-issues-advisory-to-e-commerce-platforms-for-self-audit-within-3-months-to-detect-dark-patterns); [Mondaq](https://www.mondaq.com/india/dodd-frank-consumer-protection-act/1635896/ccpas-crackdown-on-dark-patterns-mandates-self-audit-to-eliminate-dark-patterns-in-3-months).
- It was sent to more than 50 platforms, including Amazon, Flipkart, Zomato and Paytm — [Business Standard](https://www.business-standard.com/amp/industry/news/ccpa-dark-patterns-advisory-online-platforms-125060800474_1.html).
- It does not say whether audits must be done by independent or technical experts — [Mondaq](https://www.mondaq.com/india/dodd-frank-consumer-protection-act/1635896/ccpas-crackdown-on-dark-patterns-mandates-self-audit-to-eliminate-dark-patterns-in-3-months).
- A later CCPA step on pre-ticked boxes is discussed by [Mondaq, "The End of the Pre-Ticked Box"](https://www.mondaq.com/india/dodd-frank-consumer-protection-act/1650976/the-end-of-the-pre-ticked-box-ccpas-latest-step-towards-protecting-consumers). Not read in detail.

#### O. OECD (2022) "Dark Commercial Patterns", Digital Economy Papers No. 336 (26 October 2022)
- Working definition: "business practices employing elements of digital choice architecture, in particular in online user interfaces, that subvert or impair consumer autonomy, decision-making or choice" — [OECD publication page](https://www.oecd.org/en/publications/2022/10/dark-commercial-patterns_9f6169cd.html); [doi 10.1787/44f5e846-en](https://doi.org/10.1787/44f5e846-en); quoted via [Securiti](https://securiti.ai/blog/oecd-report-highlighting-concerns-over-dark-patterns/).
- The report has a consolidated taxonomy table, "Example of consolidated taxonomy of dark patterns", around p.53, with these categories: **Forced action, Interface interference, Nagging, Obstruction, Sneaking, Social proof, Urgency** [not re-fetched; category labels not confirmed in this session] — [OECD PDF DSTI/CP(2021)12/FINAL](https://one.oecd.org/document/DSTI/CP(2021)12/FINAL/en/pdf).

#### P. UK CMA "Online Choice Architecture: How digital design can harm competition and consumers" (CMA155, April 2022) and Evidence Review
- 21 OCA practices in three groups: **Choice structure** (how choices are presented), **Choice information** (the information given with them) and **Choice pressure** (how choices are indirectly influenced). The taxonomy is not a binding enforcement tool — [CMA discussion paper PDF](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf); [CMA Evidence Review](https://gov.uk/government/publications/online-choice-architecture-how-digital-design-can-harm-competition-and-consumers/evidence-review-of-online-choice-architecture-and-consumer-and-competition-harm).
- The 21 practices [not re-fetched; check against the PDF table] — [CMA discussion paper](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf):
  - Choice structure: defaults, ranking, partitioned pricing, bundling, choice overload & decoys, sensory manipulation, sludge, dark nudge, virtual currencies in gaming, forced outcomes.
  - Choice information: drip pricing, reference pricing, framing, complex language, information overload.
  - Choice pressure: scarcity and popularity claims, prompts and reminders, messengers, commitment, feedback, personalisation.
- The CMA is the clearest regulator source for DPH's **Reference Pricing**, **Bundling** and **Scarcity & Popularity** labels. Its "scarcity and popularity claims" treats scarcity and social proof as one practice, as DPH does.

#### Q. Cookie-consent and GDPR dark patterns
- **Nouwens, Liccardi, Veale, Karger & Kagal, CHI 2020** studied the top 5 CMPs on the top 10K UK sites (n=680 CMP sites). Only **11.8%** met minimal EU-law requirements. Removing "reject" from the first layer raised consent by 22–23 percentage points; granular first-layer controls lowered it by 8–20 points; banner versus barrier made no difference — [arXiv 2001.02479](https://arxiv.org/abs/2001.02479v1); [MIT DSpace](https://dspace.mit.edu/handle/1721.1/129999).
- **Soe, Nordberg, Guribye & Slavkovik, NordiCHI 2020, "Circumvention by design – dark patterns in cookie consent for online news outlets"**: manual analysis of 300 news-outlet consent banners found dark patterns in almost all of them [not re-fetched; exact counts unverified] — [ACM DL 10.1145/3419249.3420132](https://dl.acm.org/doi/10.1145/3419249.3420132).
- **Gray, Santos, Bielova, Toth & Clifford, CHI 2021, "Dark Patterns and the Legal Requirements of Consent Banners: An Interaction Criticism Perspective"** maps consent-banner design choices onto GDPR/ePrivacy requirements (freely given, informed, specific, unambiguous, readable and accessible), arguing that legal and design analysis must be combined [not re-fetched] — [ACM DL 10.1145/3411764.3445779](https://dl.acm.org/doi/10.1145/3411764.3445779).

### Inferences
- Three lineages cover nearly every source:
  1. Brignull/Gray 2018, built on UI forms (Nagging, Obstruction, Sneaking, Interface Interference, Forced Action).
  2. Mathur 2019, built on e-commerce observation (adds Urgency, Social Proof, Scarcity, Misdirection).
  3. Regulators, built on harm and effect (FTC four buckets; CMA structure/information/pressure; EDPB six effects; UCPD misleading versus aggressive).
- India's 13 patterns are mostly Brignull/Mathur names given legal force. Bar & Bench lists them in the order shown above.
- DPH's 18 categories are a hybrid of Gray 2018 (False Hierarchy, Interface Interference, Gamification), Mathur 2019 (Misdirection, Scarcity, Urgency), the CMA (Reference Pricing, Bundling, Scarcity & Popularity) and Brignull (Roach Motel, Disguised Ads, Confirmshaming).
- For a South Asian e-commerce detector, the strongest legal anchor is the India CCPA list. Pakistan's consumer law has no comparable dark-pattern list (this was not researched here). Mapping every DPH label to a CCPA pattern where possible gives the thesis a regulatory hook.

### Gaps
- The verbatim Gazette text of India's Annexure 1 was not retrieved (the JSA PDF returned 403). The definitions above are paraphrases from Bar & Bench.
- The exact OECD taxonomy table labels, the CMA's exact list of 21 practices, and the EDPB v2.0 subtype names were not re-fetched.
- There is a high-level count conflict in the Gray 2024 ontology (five high-level patterns versus Social Engineering appearing as a sixth group), plus a possible extraction artefact (Low Stock / Activity Messages placement).
- The CPC sweep breakdown conflicts: 54 versus 52 sites for interface steering.
- FTC actions after the vacatur in 2025–2026 (re-proposal, ROSCA cases such as Amazon Prime) were not verified in this session.
- No source was found on whether India's 2025 self-audit led to published declarations or enforcement outcomes.

---

## Q2. Which categories are disputed or overlapping, and how should overlaps be resolved for a labelling taxonomy?

### Takeaway
The major sources disagree on three things: the level a pattern sits at (for example, Nagging is high-level in Gray 2018 but meso-level under Forced Action in the 2024 ontology); where scarcity and social proof belong; and how hidden costs, drip pricing and sneaking relate. For DPH, decide by **mechanism plus where the evidence appears**:
- Sneaking = something added or changed without consent.
- Hidden Information = material information that exists but is visually or textually de-emphasised.
- Subscription Trap = a recurring-charge enrolment.
- Roach Motel = an exit made asymmetrically harder than the entry.
- Obstruction = any other added friction.
- Scarcity & Popularity: one label with sub-labels.
- FOMO / Urgency: kept strictly time-based.

### Cited Findings
- **Sneaking vs Hidden Information vs drip pricing:**
  - The 2024 ontology puts "Hiding Information" (with Sneak into Basket, Drip Pricing/Hidden Costs/Partitioned Pricing, and Reference Pricing) **under Sneaking**. It also lists a separate meso-level "Hidden Information" **under Interface Interference** — [arXiv 2309.09640](https://arxiv.org/html/2309.09640). So the ontology itself carries two near-identical labels at different places.
  - Mathur 2019 groups Sneak into Basket, Hidden Costs and Hidden Subscription under Sneaking — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/).
  - India separates "Basket Sneaking" (items added) from "Drip Pricing" (price elements revealed late) — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns).
  - The FTC places drip pricing in "hide or delay disclosure of material information" — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/).
  - The CMA separates "partitioned pricing" (choice structure) from "drip pricing" (choice information) — [CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf).
  - The CPC sweep counts "hiding or making less visible important information" as its own category, the most common at 70/399 sites — [Osborne Clarke](https://www.osborneclarke.com/insights/european-consumer-protection-watchdogs-publish-dark-patterns-statistics).
- **Roach Motel vs Obstruction vs Subscription Trap:**
  - The ontology makes Roach Motel a meso-level child of Obstruction, with Immortal Accounts and Dead Ends below it — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
  - Brignull now uses "Hard to cancel" (for leaving) and "Hidden subscription" (for enrolling) as separate types — [deceptive.design/types](https://www.deceptive.design/types).
  - India's "Subscription Trap" combines both: hard cancellation **and** forced auto-debit details for free trials. "Saas Billing" is a separate pattern for silent trial-to-paid conversion and auto-renewal — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns).
  - The ontology puts Forced Continuity under Forced Action, not Sneaking as in Gray 2018 — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
  - DSA Art. 25(3)(c) singles out "making the procedure for terminating a service more difficult than subscribing to it" — [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).
- **Scarcity vs social proof vs urgency:**
  - Mathur 2019 has three separate categories: Scarcity (low-stock, high-demand), Social Proof (activity messages, testimonials) and Urgency (countdown, limited-time) — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/).
  - The CMA merges scarcity and popularity into one practice — [CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf).
  - India's "False Urgency" covers urgency, scarcity **and** false popularity in one definition — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns).
  - Brignull keeps "Fake scarcity", "Fake urgency" and "Fake social proof" separate — [deceptive.design/types](https://www.deceptive.design/types).
  - In the ontology's Social Engineering group, "High Demand" sits under Scarcity or Popularity Claims, and the extraction shows Low Stock under Social Proof — inconsistent with Mathur — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
- **Misdirection vs Interface Interference vs False Hierarchy:**
  - Mathur 2019's Misdirection includes Confirmshaming, Visual Interference, Trick Questions and Pressured Selling — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/).
  - Gray 2018 and the ontology put False Hierarchy, Trick Questions and Bad Defaults under Interface Interference, and Confirmshaming under Social Engineering → Personalization — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
  - Brignull no longer lists "Misdirection" as a current type — [deceptive.design/types](https://www.deceptive.design/types).
  - So DPH's "Misdirection" and "Interface Interference" are each parents in different lineages, and both contain False Hierarchy and Confirmshaming, which DPH also lists separately.
- **Nagging level:** Nagging is high-level in Gray 2018 but meso-level under Forced Action in the 2024 ontology — [arXiv 2309.09640](https://arxiv.org/html/2309.09640). In law it is a standalone pattern in India's CCPA list — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns) — and in DSA Art. 25(3)(b) — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).
- **Attribute approach as tie-breaker:** Mathur et al. 2021 propose describing patterns by attributes (asymmetric, restrictive, disparate treatment, covert, deceptive, information hiding) instead of forcing them into exclusive categories — [arXiv 2101.04843](https://arxiv.org/abs/2101.04843).

### Inferences (recommended resolution rules for DPH labelling)
1. **Use a two-level scheme.** Keep the 18 categories as "meso" labels for the VLM output and add optional sub-labels from the ontology's low-level names. This matches how the 2024 ontology merges sources without forcing a choice between them.
2. **Sneaking vs Hidden Information (decide by what changed):**
   - **Sneaking** = the basket, price or enrolment *changes* without an explicit user action: pre-added items, a surprise fee line that appears at checkout, a pre-ticked add-on that gets charged. Sub-labels: `sneak_into_basket`, `drip_pricing`, `hidden_costs`, `bait_and_switch`.
   - **Hidden Information** = the information is *present on the current screen* but de-emphasised: tiny grey fee text, return/COD terms behind a collapsed accordion, delivery charges only in the T&Cs.
   - **Drip pricing goes under Sneaking** when the price rises between steps, which needs the multi-page agent. It goes under Hidden Information when a single page buries the fee. This follows India's split of Basket Sneaking versus Drip Pricing and the FTC/CMA framing of drip pricing as an information or disclosure problem.
3. **Roach Motel vs Obstruction vs Subscription Trap:**
   - **Subscription Trap** = harm at *enrolment* into a recurring charge: free trial needing card or auto-debit, silent renewal, India's "Saas Billing".
   - **Roach Motel** = *asymmetric exit*: account deletion or cancellation far harder than signup (ontology: Immortal Accounts, Dead Ends).
   - **Obstruction** = any other added friction in a non-exit task: price comparison prevention, forced app download to see a price, privacy mazes.
   - If a flow is both, label by the primary harm and attach attributes. Subscription Trap and Roach Motel can co-occur on one flow. Allow multi-label output.
4. **Scarcity & Popularity vs FOMO / Urgency:**
   - Keep **FOMO / Urgency** strictly *time-bound*: countdown timers, "sale ends tonight", flash-sale clocks.
   - Put **quantity- and people-based** claims in **Scarcity & Popularity**: "Only 2 left", "15 people viewing", "500 sold today", "bestseller", testimonials.
   - This follows Mathur 2019 and the CMA, and maps cleanly onto India's single "False Urgency" for legal reporting.
5. **Misdirection vs Interface Interference vs False Hierarchy vs Confirmshaming:**
   - Make **Misdirection** the *language/attention* channel: trick wording, double negatives, pressured upsell copy, "look over there".
   - Make **Interface Interference** the *visual* channel that is not specifically about choice ranking: low contrast, hidden close buttons, disguised elements, reversed-meaning icons.
   - Keep **False Hierarchy** only for unequal visual prominence between competing options. This is the most detectable visual signal and matches DSA Art. 25(3)(a).
   - Keep **Confirmshaming** as its own text-detectable label (decline-option copy).
6. **Hard To Close:** this does not appear as a category in any major taxonomy. It is closest to Brignull's "Visual interference" and "Obstruction", and to the EDPB "Obstructing"/"Dead end". Define it narrowly as *dismissal friction on overlays*: tiny or delayed X button, no close control, close that triggers another popup. Document it as a DPH-specific operationalisation, not a literature category.

### Gaps
- No source gives an official inter-annotator protocol for resolving these overlaps. The rules above are design recommendations, not findings.
- Whether DPH's VLM can reliably tell Hidden Information from Interface Interference was not tested.

---

## Q3. What does each taxonomy say about single-screen versus multi-step observability?

### Takeaway
None of the regulatory taxonomies classify patterns by observability. The temporal dimension appears only implicitly: in the ontology's levels and examples (Privacy Maze, Roach Motel), in Mathur 2019's crawler design (which simulated adding to cart and reaching checkout to find Sneaking), and in legal definitions that refer to "checkout" or "subscription" stages. For DPH, about half the categories are single-screen and the rest need the browser agent.

### Cited Findings
- In the 2024 ontology, some meso-level patterns describe a single moment or UI element (Manipulating Visual Choice Architecture; Scarcity or Popularity Claims). Others build up over several interactions (Roach Motel; Hiding Information). Low-level "Privacy Maze" needs a coordinated sequence across pages — [arXiv 2309.09640](https://arxiv.org/html/2309.09640) [fetched; model summary of the paper text].
- Mathur 2019's crawler went beyond product pages. It simulated user actions (add to cart, go to cart/checkout) to find Sneaking types such as Sneak into Basket and Hidden Costs. Some types (Hard to Cancel, Hidden Subscription) were found far less often, partly because they need account creation or longer flows — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032) [not re-fetched; check counts and method details].
- Several of India's definitions are stage-based by wording:
  - "Basket Sneaking": "at the time of checkout".
  - "Drip Pricing": price elements "not revealed upfront" or "revealed surreptitiously within the user experience".
  - "Bait and Switch": the alternative only appears after the user acts.
  - "Subscription Trap" and "Saas Billing": cancellation, trial conversion and renewal events.
  - Source: [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns).
- The FTC's "hide or delay disclosure" category is explicitly about *timing* of disclosure (fees at checkout) — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/).
- DSA Art. 25(3)(b) "repeatedly requesting a choice already made" and (c) "termination more difficult than subscribing" can only be shown by comparing several screens or sessions — [EUR-Lex DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj).
- The EDPB "Longer than necessary", "Privacy Maze" and "Continuous prompting" subtypes are multi-step by definition — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en) [not re-fetched].
- The CPC sweep's three targeted categories (fake timers, steering design, hidden information) were mostly checkable on individual pages. Fake-timer checks need revisits to see whether a timer resets — [EC IP/23/418](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_23_418/IP_23_418_EN.pdf).

### Inferences (observability classification for DPH's 18 categories)
| DPH category | Single screen? | Needs multi-step / temporal evidence |
|---|---|---|
| False Hierarchy | Yes | — |
| Confirmshaming | Yes (decline copy) | — |
| Disguised Ads | Yes | — |
| Interface Interference | Yes | — |
| Reference Pricing | Yes, to detect a strike-through price | Proving it is *false* needs price history (EU 30-day lowest-price rule) |
| Scarcity & Popularity | Yes, to detect | Proving it is *fake* needs a reload or revisit (counter randomness) |
| FOMO / Urgency | Yes, to detect | Proving it is fake needs a reload after time passes (timer reset), as targeted by the CPC sweep |
| Hidden Information | Mostly yes | Sometimes needs expanding accordions or T&C links |
| Misdirection | Mostly yes (wording) | Trick questions can span a form |
| Hard To Close | Partly (missing or tiny X) | Needs an interaction to check the close works or re-spawns |
| Bundling | Partly | Often needs a variant/option interaction |
| Gamification Pressure | Partly (coins, spin-wheel UI) | Streaks, grinding and pay-to-play are temporal |
| Nagging | No | Needs repeated prompts across pages or sessions (DSA 25(3)(b)) |
| Sneaking | No | Cart → checkout comparison |
| Forced Registration | Partly (login wall) | Confirmed when checkout is blocked without an account |
| Obstruction | No | Task flow (comparison prevention, forced app download) |
| Subscription Trap | No | Signup and trial flow |
| Roach Motel | No | Signup-versus-cancel path asymmetry |

- This gives a principled split: run the VLM on single screenshots for the "Yes" rows and give the browser agent the "No" rows. The "detect vs prove fake" distinction, especially for urgency, scarcity and reference price, is where an agent adds evidential value.

### Gaps
- No taxonomy source formally codes patterns by "observable on one screen". The table is an inference from the definitions.
- Mathur 2019's exact crawl depth for checkout simulation was not re-verified.

---

## Q4. Which literature categories do the 18 DPH categories miss, and should they be added, merged or treated as sub-labels?

### Takeaway
DPH's 18 categories cover most commercial dark patterns. The clear gaps are: **Preselection / Bad Defaults**; **Trick Wording/Questions**; **Bait and Switch**; **Drip Pricing / Hidden Costs** as named labels; **Fake social proof** (testimonials, activity messages); **Pressured Selling**; **Hidden Subscription / SaaS Billing**; **Forced Action** beyond registration; **Price Comparison Prevention**; **Intermediate/Virtual Currency**; and **privacy/consent patterns**. Recommendation:
- Add **Preselection** as a 19th top-level category, because it is frequent, single-screen and separately named by Brignull, Gray, the ontology and the CMA.
- Optionally rename **Forced Registration → Forced Action**, keeping `forced_registration` as a sub-label, so it aligns with India.
- Treat the rest as sub-labels.
- Treat **Rogue Malware** as out of scope, with a flag-only label.

### Cited Findings (sources naming each candidate)
- **Preselection / Bad Defaults**: Brignull "Preselection" — [deceptive.design](https://www.deceptive.design/types); ontology "Bad Defaults" under Interface Interference — [arXiv 2309.09640](https://arxiv.org/html/2309.09640); CMA "defaults" — [CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf); FTC "default settings that maximize data collection" — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/); India's basket-sneaking illustration (auto-added insurance) and later pre-ticked-box focus — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns), [Mondaq](https://www.mondaq.com/india/dodd-frank-consumer-protection-act/1650976/the-end-of-the-pre-ticked-box-ccpas-latest-step-towards-protecting-consumers).
- **Trick Questions / Trick wording**: Mathur 2019 "Trick Questions" under Misdirection — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/); Brignull "Trick wording" — [deceptive.design](https://www.deceptive.design/types); India "Trick Question" — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); FTC double-negative toggles — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/).
- **Bait and Switch**: India — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); ontology under Sneaking — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
- **Drip pricing / Hidden costs / Partitioned pricing**: India "Drip Pricing"; Brignull "Hidden costs"; Mathur "Hidden Costs"; ontology "Drip Pricing, Hidden Costs, or Partitioned Pricing"; CMA "drip pricing" and "partitioned pricing" — sources as cited above.
- **Fake social proof, activity notifications, testimonials of uncertain origin**: Mathur 2019 "Activity Messages" and "Testimonials of Uncertain Origin" — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/); Brignull "Fake social proof" — [deceptive.design](https://www.deceptive.design/types); UCPD Annex I fake-review items — [EUR-Lex UCPD](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02005L0029-20220528) [not re-fetched].
- **Pressured Selling** (upsells, pre-selected pricier variants): Mathur 2019 under Misdirection — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/); ontology under Manipulating Visual Choice Architecture — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
- **Hidden Subscription / SaaS Billing / Forced Continuity**: Mathur "Hidden Subscription"; Brignull "Hidden subscription"; India "Saas Billing"; ontology "Forced Continuity" — sources as above.
- **Forced Action** (forced purchase or disclosure, not just registration): India "Forced Action" — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns); Brignull "Forced action" — [deceptive.design](https://www.deceptive.design/types); Mathur "Forced Enrollment" — [WebTAP](https://webtransparency.cs.princeton.edu/dark-patterns/).
- **Price Comparison Prevention / Comparison prevention**: Brignull — [deceptive.design](https://www.deceptive.design/types); ontology under Obstruction → Creating Barriers — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
- **Intermediate currency / Currency Confusion / Virtual currencies**: Brignull "Currency Confusion" — [deceptive.design](https://www.deceptive.design/types); ontology "Intermediate Currencies" — [arXiv 2309.09640](https://arxiv.org/html/2309.09640); CMA "virtual currencies in gaming" — [CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf).
- **Privacy Zuckering / consent dark patterns**: ontology "Privacy Zuckering", "Privacy Mazes" — [arXiv 2309.09640](https://arxiv.org/html/2309.09640); EDPB six categories — [activemind](https://activemind.legal/guides/dark-patterns); cookie-banner evidence that only 11.8% are compliant — [arXiv 2001.02479](https://arxiv.org/abs/2001.02479v1); FTC "obscure or subvert privacy choices" — [ZwillGen](https://www.zwillgen.com/ftc-state-ag/ftc-report-signals-doubling-down-on-enforcement-against-dark-patterns/).
- **Rogue Malware**: India only — [Bar & Bench](https://www.barandbench.com/view-point/ccpa-steps-in-to-curb-dark-patterns).
- **Addictive design / Attention capture / Auto-play**: Brignull "Addictive Design" — [deceptive.design](https://www.deceptive.design/types); ontology "Attention Capture" → "Auto-Play" — [arXiv 2309.09640](https://arxiv.org/html/2309.09640).
- **Language inaccessibility (Wrong Language, Complex Language)**: ontology — [arXiv 2309.09640](https://arxiv.org/html/2309.09640); EDPB "Language discontinuity" [not re-fetched]; CMA "complex language" — [CMA](https://assets.publishing.service.gov.uk/media/624c27c68fa8f527710aaf58/Online_choice_architecture_discussion_paper.pdf).

### Crosswalk: DPH 18 categories (+ recommended additions) → literature and regulation
Legend: "—" means no direct equivalent. Names are verbatim where sourced (see Q1). Brignull = current deceptive.design list; Ont. = Gray et al. 2024 (High → Meso → Low); India = CCPA 2023 Annexure 1.

| DPH category | Brignull (2026) | Gray 2018 | Mathur 2019 (cat: type) | Ontology 2024 | India CCPA 2023 | FTC 2022 | EU (DSA 25 / UCPD / CPC) | EDPB 03/2022 | CMA 2022 | OECD 2022* |
|---|---|---|---|---|---|---|---|---|---|---|
| Nagging | Nagging | Nagging | — | Forced Action → Nagging | Nagging | — | DSA 25(3)(b) repeated requests | Overloading (Continuous prompting) | Prompts and reminders | Nagging |
| Scarcity & Popularity | Fake scarcity; Fake social proof | — | Scarcity: Low-stock, High-demand; Social Proof: Activity Messages, Testimonials of Uncertain Origin | Social Engineering → Scarcity or Popularity Claims; Social Proof | False Urgency (scarcity/popularity limb) | Induce false beliefs (false scarcity) | UCPD Annex I fake reviews | — | Scarcity and popularity claims; Messengers | Social proof |
| FOMO / Urgency | Fake urgency | — | Urgency: Countdown Timer, Limited-time Message | Social Engineering → Urgency (Countdown Timers, Limited Time Messages) | False Urgency | Induce false beliefs (countdown timers) | UCPD Annex I No.7; CPC fake timers (42/399) | — | Scarcity/urgency (pressure) | Urgency |
| Reference Pricing | — | — | — | Sneaking → Hiding Information → Reference Pricing | — (closest: Drip Pricing / misleading ad) | Induce false beliefs | Omnibus 30-day prior price rule; UCPD Art. 6 | — | Reference pricing | — |
| Disguised Ads | Disguised ads | Interface Interference → Disguised Ad | — | Sneaking → Disguised Ads | Disguised Advertisement | Induce false beliefs | UCPD Annex I No.11a (paid ranking) | — | — | (Sneaking/Interface interference) |
| False Hierarchy | Visual interference | Interface Interference → Aesthetic Manipulation → False Hierarchy | Misdirection: Visual Interference | Interface Interference → Manipulating Visual Choice Architecture → False Hierarchy / Visual Prominence | Interface Interference | Obscure/subvert privacy choices (where privacy) | DSA 25(3)(a) more prominence; CPC steering design (54 or 52/399) | Fickle (Lacking hierarchy); Stirring (Hidden in plain sight) | Sensory manipulation / ranking | Interface interference |
| Interface Interference | Visual interference | Interface Interference | Misdirection: Visual Interference | Interface Interference | Interface Interference | — | DSA 25(1) | Stirring; Fickle | Sensory manipulation | Interface interference |
| Misdirection | Trick wording | Interface Interference → Trick Questions | Misdirection (all 4 types) | Interface Interference → Trick Questions; Feedforward Ambiguity | Trick Question | Obscure privacy choices (double negatives) | UCPD Art. 6–7 | Left in the dark (Ambiguous wording); Skipping (Look over there) | Framing; Complex language | Interface interference |
| Hard To Close (DPH-specific) | Obstruction / Visual interference | Obstruction | — | Obstruction → Creating Barriers (closest); Forced Action → Attention Capture | Nagging / Interface Interference (closest) | — | DSA 25(3)(b) (pop-ups) | Obstructing (Dead end) | Sludge | Obstruction |
| Obstruction | Obstruction; Comparison prevention | Obstruction | Obstruction | Obstruction → Creating Barriers; Adding Steps | — (Forced Action partly) | — | DSA 25(1) | Obstructing (Longer than necessary) | Sludge | Obstruction |
| Bundling | Comparison prevention | — | — | Interface Interference → Manipulating Visual Choice Architecture → Bundling | — (Basket Sneaking if added) | — | UCPD Art. 6–7 | — | Bundling | — |
| Sneaking | Sneaking; Hidden costs | Sneaking → Sneak into Basket, Hidden Costs, Bait and Switch | Sneaking: Sneak into Basket, Hidden Costs | Sneaking → Hiding Information → Sneak into Basket; Drip Pricing...; Bait and Switch | Basket Sneaking; Drip Pricing; Bait and Switch | Hide or delay disclosure | UCPD Art. 6–7; Consumer Rights Dir. Art. 22 (pre-ticked additional payments) [not re-fetched] | — | Drip pricing; Partitioned pricing | Sneaking |
| Hidden Information | Sneaking; Visual interference | Interface Interference → Hidden Information | — | Interface Interference → Hidden Information; Sneaking → Hiding Information; (De)contextualizing Cues | Interface Interference (hides relevant info) | Hide or delay disclosure of material info | CPC hidden info (70/399); UCPD Art. 7 omissions | Left in the dark; Skipping | Information overload; Drip pricing | Sneaking |
| Subscription Trap | Hidden subscription | Sneaking → Forced Continuity | Sneaking: Hidden Subscription | Forced Action → Forced Continuity | Subscription Trap; Saas Billing | Lead to unauthorized charges | UCPD Annex I No.20 ("free"); CPC "subscriptions" steering | — | Commitment; Defaults | Sneaking / Forced action |
| Roach Motel | Hard to cancel | Obstruction → Roach Motel | Obstruction: Hard to Cancel | Obstruction → Roach Motel (Immortal Accounts, Dead Ends) | Subscription Trap (cancellation limb) | Lead to unauthorized charges; former Click-to-Cancel (vacated 8 Jul 2025) | DSA 25(3)(c) | Obstructing (Dead end) | Sludge | Obstruction |
| Confirmshaming | Confirmshaming | Interface Interference → Toying with Emotion | Misdirection: Confirmshaming | Social Engineering → Personalization → Confirmshaming; Emotional or Sensory Manipulation | Confirm Shaming | — | UCPD Art. 8–9 (aggressive) | Stirring (Emotional steering) | Framing | Interface interference |
| Forced Registration | Forced action | Forced Action | Forced Action: Forced Enrollment | Forced Action → Forced Registration | Forced Action | — | — | — | Forced outcomes | Forced action |
| Gamification Pressure | Addictive Design; Currency Confusion | Forced Action → Gamification; Obstruction → Intermediate Currency | — | Forced Action → Gamification (Pay-to-Play, Grinding); Obstruction → Intermediate Currencies | — | — | — | — | Virtual currencies in gaming; Feedback | — |
| **+ Preselection (recommended add)** | Preselection | Interface Interference → Preselection | (Misdirection: Pressured Selling, partly) | Interface Interference → Bad Defaults | Basket Sneaking (pre-added) | Privacy defaults | UCPD; CRD Art. 22 [not re-fetched] | — | Defaults | Interface interference |
| **Out of scope: Rogue Malware** | — | — | — | — | Rogue Malwares | — | — | — | — | — |

*OECD column labels are not confirmed in this session (see Q1 Gaps).

### Inferences (add / merge / sub-label recommendations)
- **Add (top-level): Preselection.** It is separately named by Brignull, Gray 2018, the ontology ("Bad Defaults") and the CMA ("defaults"). It shows on a single screen as a pre-ticked checkbox or pre-selected pricier option, which suits a VLM, and it is common at checkout (insurance, gift-wrap, donations, newsletters). Folding it into Sneaking loses the distinction between "already checked but visible" and "added silently".
- **Rename or broaden Forced Registration to Forced Action**, with sub-labels `forced_registration`, `forced_app_download`, `forced_disclosure` and `forced_purchase`. This aligns 1:1 with India's "Forced Action" and Brignull's current "Forced action".
- **Sub-labels under existing categories (no new top-level):**
  - Sneaking: `sneak_into_basket`, `drip_pricing`, `hidden_costs`, `bait_and_switch`. India lists Basket Sneaking, Drip Pricing and Bait and Switch separately, so keep the sub-labels so that CCPA-specific counts can be reported.
  - Scarcity & Popularity: `low_stock`, `high_demand`, `activity_message`, `testimonial_uncertain_origin`, `fake_review`.
  - FOMO / Urgency: `countdown_timer`, `limited_time_message`, with an attribute `resets_on_reload` set by the agent.
  - Misdirection: `trick_question` / `trick_wording`, `pressured_selling`, `double_negative`. Alternatively, promote Trick Question to top level if DPH wants a 1:1 India mapping, since India lists it separately.
  - Subscription Trap: `hidden_subscription`, `saas_billing` / `trial_auto_convert`, `forced_continuity`.
  - Roach Motel: `immortal_account`, `dead_end`, `cancel_asymmetry`.
  - Obstruction: `price_comparison_prevention`, `privacy_maze`, `sludge`.
  - Gamification Pressure: `intermediate_currency` (for example platform coins), `pay_to_play`, `grinding`, `spin_wheel`.
  - Interface Interference / Hidden Information: `language_inaccessibility` (English-only terms on an Urdu/Hindi-facing UI; ontology "Wrong Language"). This is especially relevant for South Asian sites.
- **Merge candidates:**
  - DPH's Interface Interference and False Hierarchy overlap heavily (False Hierarchy is a child of Interface Interference in Gray 2018 and the ontology). Keep both only with the rule from Q2: False Hierarchy = unequal emphasis between competing options; Interface Interference = other visual concealment.
  - Misdirection and Interface Interference are parent categories from different lineages (Mathur versus Gray). Keeping both is acceptable only with the channel rule from Q2: language versus visual.
- **Out of scope:**
  - Rogue Malware is not a UI-design pattern a screenshot VLM can verify. Record it as a flag only if the agent hits a scareware page.
  - Privacy/consent patterns (EDPB, Nouwens) can be an optional `consent_banner` sub-label under Interface Interference / False Hierarchy, since cookie banners appear on many sites. They fall under GDPR, not consumer law, and are likely less common on Pakistani sites (not verified).
- **Second axis:** add the Mathur et al. 2021 attributes (asymmetric, restrictive, disparate treatment, covert, deceptive, information hiding) as optional per-detection tags. This lets the thesis report results in the vocabulary of a leading CHI paper and handle borderline multi-category cases without inflating the category list.

### Gaps
- No study was found that measures dark-pattern prevalence on Pakistani or South Asian e-commerce sites specifically. India's CCPA notices and advisory imply prevalence but give no figures in the sources reviewed.
- Pakistani consumer-protection law (Federal or provincial Consumer Protection Acts) was not researched for dark-pattern provisions.
- India's verbatim definitions and the Consumer Rights Directive Art. 22 pre-ticked-box rule should be confirmed against primary text before being used in the thesis.
