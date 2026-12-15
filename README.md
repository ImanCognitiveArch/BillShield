# BillClarityKit

<img src="docs/logo.png" alt="BillClarityKit logo" width="100" height="100">

[![Verify and publish](https://github.com/ImanCognitiveArch/BillShield/actions/workflows/pages.yml/badge.svg)](https://github.com/ImanCognitiveArch/BillShield/actions/workflows/pages.yml)
[![Official data refresh](https://github.com/ImanCognitiveArch/BillShield/actions/workflows/update-prices.yml/badge.svg)](https://github.com/ImanCognitiveArch/BillShield/actions/workflows/update-prices.yml)
[![Latest release](https://img.shields.io/github/v/release/ImanCognitiveArch/BillShield)](https://github.com/ImanCognitiveArch/BillShield/releases)
[![MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Know what you owe.** Four browser-local tools for U.S. households, with a fictional medical-bill demo you can try before entering anything.

[Open BillShield](https://imancognitivearch.github.io/BillShield/)

- **Medical bills.** Paste a bill or EOB, or read a PDF or photo locally. Compare balances for the same claim, spot repeated lines and other items to ask about, and edit, copy, print or download a request for review.
- **Unclaimed money.** Select states to get navigation links and a free official search checklist. Search and claim through state programs.
- **Rental deposits.** Prepare a follow-up letter and see a date estimate for covered states.

- **Drug Price Truth.** Look up a generic or brand alias, select the matching formulation and amount dispensed, and compare a CMS acquisition cost reference with your receipt.

| Tool | You enter | You get |
| --- | --- | --- |
| Bill Decoder | Bill lines, optional EOB amounts or scanned document | Itemized review, flags, questions and an editable letter |
| Lost Money Finder | States where you lived or worked | Official programs and a search checklist |
| Deposit Defender | State, date and optional deposit details | A sourced date estimate where available, checklist and letter |
| Drug Price Truth | Drug, strength, quantity and optional paid amount | CMS unit reference, acquisition cost estimate and pharmacy questions |

```mermaid
flowchart TD
    visit["Open BillClarityKit"] --> tool["Choose a tool"]
    tool --> browser["Enter details in the browser"]
    browser -->|Bill or deposit| letter["Check findings and edit a letter"]
    browser -->|Unclaimed money| checklist["Open official search routes"]
    browser -->|Drug price| compare["Compare with the local CMS snapshot"]
```

Bill text, documents, amounts and letters stay in page memory until you clear the workspace or leave. PDF.js and Tesseract assets are served from the same static site. No model, API key, analytics, or service account is required to use the four tools. Public discussion is optional. Loading or posting discussion uses a separate Supabase project. Current guest posts appear immediately. Earlier posts submitted for approval remain governed by their original approval status. Platform logs can contain ordinary request metadata.

## Run locally

With Node 24, run `npm ci --ignore-scripts`, `npm test` and `node scripts/vendor.mjs`. Serve `docs` over HTTP, for example `python -m http.server 8000 --directory docs`, then open http://localhost:8000/. OCR supports printed English and processes the first ten PDF pages. Verify quantities, codes and amounts against your originals. The covered procedure-code glossary is intentionally small. A possible code or repeated line does not establish a billing error.

## Sources

- [CMS medical bill guide](https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights/get-help/guides-resources/how-read-your-bill) and [EOB guide](https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights/get-help/guides-resources/read-explanation-benefits).
- [CMS Physician Fee Schedule lookup](https://www.cms.gov/medicare/physician-fee-schedule/search) and [NCCI edits](https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-procedure-procedure-ptp-edits). Review locality, year, setting and modifiers at the official source. BillShield does not infer what a commercial plan owes from Medicare rates.
- [NAUPA search directory](https://unclaimed.org/search/) and [MissingMoney](https://www.missingmoney.com/).
- [California Attorney General security deposit guide](https://oag.ca.gov/system/files/media/Know-Your-Rights-Security-Deposits-English.pdf), [New York GOB § 7-108](https://www.nysenate.gov/legislation/laws/GOB/7-108) and [USA.gov tenant resources](https://www.usa.gov/tenant-rights).

## Original v0.1.0 discussion migration

`supabase/discussion.sql` created the original isolated moderation queue and a narrowly scoped no-account submission endpoint. Only approved posts are readable from the site. The owner can approve a queued item by setting `approved=true` in the project dashboard, or delete it to reject it. Approve top-level posts before their replies. Never approve identifying or medical details. The queue checks common contact details, caps pending messages and limits aggregate throughput. To self-host without the original discussion service, remove the discussion section, its module initialization and the Supabase origin in the CSP.

## Release and project map

See [PIPELINE.md](PIPELINE.md). BillShield source is MIT. Browser dependencies retain their own licenses and notices under the deployed `vendor/` directory.

## v0.2.0 · BillClarityKit

The public product name changed after finding an unrelated medical-bill and EOB app using the previous name. The GitHub repository and Pages path retain their historical slug so existing links keep working.

- **Bill Decoder** displays itemized charges, repeated codes, relevant questions and an editable review letter. The reference table is derived from the CMS [October 2026 RVU26D](https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files/rvu26d) non-QP CSV (archive SHA-256 `521ff0f4ecbf13b5d99dc1dc04d9f82e5361e55c6b4b6b3033043598bf8406e6`). For active rows with no modifier, multiply available total facility and non-facility RVUs (columns 13 and 12) by the row conversion factor (column 26); round to cents and use the available low and high. This assumes geographic indices of 1. The table contains newly written labels and derived amounts. It excludes lab codes and other codes priced outside this snapshot. The applicable allowed amount and a patient’s responsibility depend on the actual claim.
- **Lost Money Finder** builds separate plans for selected states or DC, with direct state-program links and NAUPA, MissingMoney and federal search routes.
- **Deposit Defender** lists the source and trigger for each covered estimate. The letter and checklist also work without a local estimate.
- **Community Lounge** publishes guest posts and one-level replies immediately. Database functions limit rates and control updates. A browser-local random guest ID is used for votes and submission limits. The public feed never exposes that ID. Built-in GIFs are original and same-origin. External GIF links take readers off-site only on click. Owner controls can hide abusive posts in Supabase. `supabase/community_v2.sql` is additive and retains the original comment table and pending entries.
- **Send to Creator** writes to the private `feature_requests` table. Only the project owner and authorized project operators can read it. Do not enter documents or identifying details in public posts or suggestions.

To build the single-file offline edition, run the local setup above, then `python scripts/standalone.py standalone/index.html`. The output embeds the PDF, OCR and language assets with attribution. Open `index.html` directly in a browser. Its discussion link leads to the online edition.


## v0.3.0 · reference data and automation

| File or job | Provenance and cadence | Failure behavior |
| --- | --- | --- |
| [NADAC snapshot](docs/data/nadac.json) | Current eligible weekly snapshot from the official CMS CSV catalog. Covers the curated generic entries and brand search aliases. | Keep the last valid snapshot on network, schema, or coverage failure. |
| [Safety alerts](docs/data/alerts.json) | [FDA MedWatch](https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program/subscribe-medwatch-safety-alerts) and [FTC Consumer Alerts](https://consumer.ftc.gov/consumer-alerts) RSS. Lists up to 10 headlines. | Keep the last valid file if either feed fails. |
| [Data refresh workflow](.github/workflows/update-prices.yml) | Mondays at 16:00 UTC (08:00 PST / 09:00 PDT) and on manual dispatch. Checks both sources independently and calls the Pages workflow when a data commit is created. | Unchanged files produce no commit. A failed push cannot trigger a publication. |

The CMS file has no prescription-volume ranking. The published catalog covers the requested medicines without inventing a top-200 order. Brand names are search aliases for generic references. If the same product description has multiple CMS rates, match the NDC on the package. For an inhaler use the package weight in grams as dispensed. The source snapshot date and the rate's effective date are separate.

The published site requests static snapshots from its own origin. The offline HTML embeds those files and stays at the downloaded version's snapshot. User inputs remain in memory in both editions. RSS updates apply to public reference data and headlines.

The refresh also tries the official FDA Recalls and Press Releases feeds and the FTC consumer protection press-release feed when a primary URL is unavailable. A fallback headline is labeled with its actual source.


## Author

Created by Iman Khorami (ImanCognitiveArch) — BillClarityKit

Original project: https://github.com/ImanCognitiveArch/BillShield

Copyright © 2026 Iman Khorami

License: MIT — see [LICENSE](LICENSE). If you reuse this code, keep this attribution.

Community database setup applies [community_gif_urls.sql](supabase/community_gif_urls.sql) after the existing community migrations. Presets render in comments, and external GIFs can be loaded in the card by the reader.
