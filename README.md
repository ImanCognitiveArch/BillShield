# BillShield

**Know what you owe.** Three browser-local tools for U.S. households, with a fictional medical-bill demo you can try before entering anything.

[Open BillShield](https://imancognitivearch.github.io/BillShield/)

- **Medical bills.** Paste a bill or EOB, or read a PDF or photo locally. Compare balances for the same claim, spot repeated lines and other items to ask about, and edit, copy, print or download a request for review.
- **Unclaimed money.** Select states to get navigation links and a free official search checklist. Search and claim through state programs.
- **Rental deposits.** Prepare a follow-up letter and see a date estimate for covered California and New York tenancies.

Bill text, documents, amounts and letters stay in page memory until you clear the workspace or leave. PDF.js and Tesseract assets are served from the same static site. No model, API key, analytics, or service account is required to use the three tools. Public discussion is optional. Loading or posting discussion uses a separate Supabase project. Posts are anonymous to the UI and private until approved. Platform logs can contain ordinary request metadata.

## Run locally

With Node 24, run `npm ci --ignore-scripts`, `npm test` and `node scripts/vendor.mjs`. Serve `docs` over HTTP, for example `python -m http.server 8000 --directory docs`, then open http://localhost:8000/. OCR supports printed English and processes the first ten PDF pages. Verify quantities, codes and amounts against your originals. The covered procedure-code glossary is intentionally small. A possible code or repeated line does not establish a billing error.

## Sources

- [CMS medical bill guide](https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights/get-help/guides-resources/how-read-your-bill) and [EOB guide](https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights/get-help/guides-resources/read-explanation-benefits).
- [CMS Physician Fee Schedule lookup](https://www.cms.gov/medicare/physician-fee-schedule/search) and [NCCI edits](https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-procedure-procedure-ptp-edits). Review locality, year, setting and modifiers at the official source. BillShield does not infer what a commercial plan owes from Medicare rates.
- [NAUPA search directory](https://unclaimed.org/search/) and [MissingMoney](https://www.missingmoney.com/).
- [California Attorney General security deposit guide](https://oag.ca.gov/system/files/media/Know-Your-Rights-Security-Deposits-English.pdf), [New York GOB § 7-108](https://www.nysenate.gov/legislation/laws/GOB/7-108) and [USA.gov tenant resources](https://www.usa.gov/tenant-rights).

## Discussion

`supabase/discussion.sql` creates an isolated moderation queue and a narrowly scoped no-account submission endpoint. Only approved posts are readable from the site. The owner can approve a queued item by setting `approved=true` in the project dashboard, or delete it to reject it. Approve top-level posts before their replies. Never approve identifying or medical details. The queue checks common contact details, caps pending messages and limits aggregate throughput. To self-host without the original discussion service, remove the discussion section, its module initialization and the Supabase origin in the CSP.

## Release and project map

See [PIPELINE.md](PIPELINE.md). BillShield source is MIT. Browser dependencies retain their own licenses and notices under the deployed `vendor/` directory.
