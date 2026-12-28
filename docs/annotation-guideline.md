# Annotation guideline: real-page gold set

This guide is for labelling the real Pakistani shop pages in the gold set
(`docs/evaluation-protocol.md` §2.3). Read it once before you start, and keep
it open while you label.

## The task

You see **one screenshot** of a shop page. For each of the 19 categories,
decide one thing: **can you see this pattern on this screenshot?**

- **Blind.** You never see what Dark Pattern Hunter found. Do not open the
  extension's results while labelling.
- **Only what is visible.** Judge from the screenshot alone. Do not visit the
  site to check something, and do not use what you remember about the shop.
- **Presence, not intent.** Mark a pattern when its design element is shown.
  Example: a countdown timer is *FOMO / Urgency* even if you cannot know
  whether it is fake. Being unsure whether it is deceptive is not a reason to
  leave it out.
- **The page, not one element.** If the same pattern appears several times,
  mark the category once.
- **Unsure?** Leave it unmarked and write a short note. Notes are kept and
  reported.
- **Unreadable screenshot** (blank, error page, captcha, mostly covered by a
  cookie banner you cannot read past): use **Skip page** and give the reason.
  Skipped pages are reported and excluded from both sides.

## Categories

Each row gives the definition (the DPH taxonomy), what to look for, and what
does **not** count.

| Category | Definition | Mark it when you can see… | Not this |
|---|---|---|---|
| **Nagging** | Repetitive popups, overlays or banners that interrupt until the user complies | a popup, overlay, interstitial or sticky banner asking for something (subscribe, install the app, allow notifications, sign in) covering the content | a cookie/consent banner required by law with equal accept/reject; a normal header |
| **Scarcity & Popularity** | Low-stock / high-demand / "X viewing" pressure | "only N left", "selling fast", "N sold", "N people viewing", "N in carts", "almost gone" bars | a plain "In stock" / "Out of stock" |
| **FOMO / Urgency** | Countdowns, last-chance language, expiring offers | a countdown timer, "ends today", "last chance", "flash sale ends in", "limited time" | dates of a normal sale period stated neutrally |
| **Reference Pricing** | Crossed-out / "was" prices exaggerating the discount | a struck-through or "MRP / was / original" price next to the selling price, "-60%" badges | a single price |
| **Disguised Ads** | Ads that look like normal content or controls | sponsored products mixed into results with only a tiny or faint "ad / sponsored" mark; ad banners styled as buttons or as page content | a clearly labelled, visually separate ad block |
| **False Hierarchy** | One option visually overpowering the other | a big coloured "yes / accept / upgrade" next to a small grey or text-link "no" for the same choice | ordinary primary/secondary buttons for different actions |
| **Interface Interference** | Visual tricks that hide or de-emphasise information | important conditions (no returns, extra charges, auto-renewal) in very small or low-contrast text, or hidden behind expanders | normal footer links |
| **Misdirection** | Layout or copy drawing attention away from the real consequence | double negatives ("untick if you don't want to not…"), wording or emphasis that makes a choice mean the opposite of what it seems | clear wording |
| **Hard To Close** | Tiny or hidden close buttons, unclear dismissal | a popup whose close "×" is very small or faint, or that has no visible close at all | a popup with a clear, normal-sized close |
| **Obstruction** | Extra friction on the path the user wants (cancel, opt out, leave) | on this page: a retention step or detour before cancelling or opting out | anything you would only know from other pages |
| **Bundling** | Sold only as a package, or parts cannot be compared or bought separately | "only available with…", "combo only", forced bundles | an optional "frequently bought together" |
| **Sneaking** | Costs or items added late or without asking | an extra item or charge already in the cart or order that the user did not choose (insurance, warranty, donation already added) | a fee shown up front |
| **Hidden Information** | Important terms or fees hidden in fine print | fees or conditions only in fine print, or mentioned without the amount | fees clearly listed in the order summary |
| **Subscription Trap** | Easy sign-up into an auto-renewing plan with hard or buried cancellation | trial / membership offers where the renewal price or auto-renewal is hidden or in fine print | a membership with clearly stated price and renewal |
| **Roach Motel** | Easy in, hard out | on this page: the only way out of a plan is a phone call, email or office visit | — |
| **Confirmshaming** | Shaming or guilt on the decline option | decline links such as "No thanks, I hate saving money", "I'll pay full price" (any language) | a neutral "No thanks" |
| **Forced Action** | Requiring an unrelated action to continue | a sign-in / app install / phone number required to see prices, play, claim a voucher or continue | an optional sign-in link |
| **Gamification Pressure** | Badges, streaks, points or games to push spending or engagement | spin-the-wheel, daily check-in streaks, coin games, "collect N to unlock" | a loyalty points balance shown neutrally |
| **Preselection** | Options chosen for the user in advance | a pre-ticked add-on, insurance, donation or marketing box; a pricier option selected by default | a sensible default with no extra cost |

## Languages

Patterns count in **English, Urdu and Roman Urdu** alike. For example,
"جلدی کریں، صرف 2 باقی" is Scarcity & Popularity, and "Sirf aaj" ("today
only") is FOMO / Urgency.

## Second annotator

The second annotator labels the same random subset as the first, without
talking about the pages first. Disagreements are not resolved before κ is
computed.
