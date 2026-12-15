# BillClarityKit

**Know what you owe.** Three browser-local tools for U.S. households, with a fictional medical-bill demo you can try before entering anything.

[Open BillShield](https://imancognitivearch.github.io/BillShield/)

- **Medical bills.** Paste a bill or EOB, or read a PDF or photo locally. Compare balances for the same claim, spot repeated lines and other items to ask about, and edit, copy, print or download a request for review.
- **Unclaimed money.** Select states to get navigation links and a free official search checklist. Search and claim through state programs.
- **Rental deposits.** Prepare a follow-up letter and see a date estimate for covered states.

Bill text, documents, amounts and letters stay in page memory until you clear the workspace or leave. PDF.js and Tesseract assets are served from the same static site. No model, API key, analytics, or service account is required to use the three tools. Public discussion is optional. Loading or posting discussion uses a separate Supabase project. Current guest posts appear immediately. Earlier posts submitted for approval remain governed by their original approval status. Platform logs can contain ordinary request metadata.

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
