# SDD Progress — Quote → Deposit Rename

Plan: docs/superpowers/plans/2026-07-15-quote-to-deposit-rename.md
Backend: branch feat/billing-model, BASE 2384108
Web: branch main, BASE 36ab4ac. NOTE: the user committed their WIP as 36ab4ac "more work done" (10 files incl proxy.ts +2, marketing/legal pages) — so BASE is AFTER their WIP, tree is CLEAN, and my task diffs 36ab4ac..HEAD exclude it. Marketing/legal copy (terms/privacy/contact/pricing/page.tsx) is user-owned — do NOT touch in Task 5.
Environment: NO local Postgres — DB-gated tests skip locally, validate in CI on push.
  Migration 0030 written but NOT applied (not locally, not to live Supabase).
Local gates: ruff, mypy, tests/test_billing_policy.py (offline), grep-clean; web = npm run build + lint.

- [x] Task 1: complete (commits 2384108..6ae0dc4, review clean) — deposit_amount_cents() + BILLING_DEPOSIT_CENTS, 8/8 offline tests pass
- [x] Task 2: complete (commits 6ae0dc4..b1850c4, review clean) — confirm-only pin, QuoteDecision drops amount_cents, both callers updated (⚠️ third-caller resolved: only admin.py:248 + quotes.py:451). Minor for final review: test helpers `_bootstrap_couple`/`_request_quote_and_get_review_token` duplicate test_admin.py helpers — fine per brief, revisit if a shared fixture module lands.
- [x] Task 3: complete (commits b1850c4..b8b4023, review clean) — migration 0030, quotes→deposits sweep across routes/tokens/schemas/services/tests, grep-clean, ruff+mypy clean, DB suites skip (29 passed/46 skipped, 0 errors). Necessary scope adds: handoff/{emails,notifications}.py (real import+SQL refs), DEPLOY.md/docs. Extended audit strings quote.request/accept→deposit.*. 
  DEVIATION for final review: JSON response key `quote` (the nested Deposit object in AdminCoupleRow.quote + `/api/deposit/review` response) LEFT as `quote` — outside the user's stated scope (table/column/routes). Task 5 frontend keeps reading that object under key `quote` while reading `deposit_status` for status. Decide at final review whether to also rename the object key → `deposit`.
- [x] Task 4: complete (commits 36ab4ac..8a3f787, review clean after 1 fix) — fail-open default "accepted"→"none" in adapters.ts + ConfirmScreen.tsx; stale comment fixed (now describes fail-closed). Only 2 files committed. lint+build green.
- [ ] Task 5: frontend rename + copy + confirm-only UI (web)
- [x] Task 6: PRICING.md §7 row + §10 updated (deposit pinned via BILLING_DEPOSIT_CENTS, confirm-only review page) + env block adds BILLING_DEPOSIT_CENTS=30000. Root doc (not a repo — saved, not committed). Manual E2E DEFERRED to user (needs running stack+DB; user has localhost up).
- [x] Task 5: complete (commits 8a3f787..3a40465, review clean) — frontend quote→deposit rename, DepositRequest/AcceptScreen, /deposit/* routes, confirm-only review+admin (amount input removed), "Put Ellie to work" copy, retained `quote` object key verified on all read sites, grep-clean, lint+build green. Minor for final: pre-existing "(concierge fee)" source comments in ConfirmScreen.tsx:40 / PlannerApp.tsx (not introduced here, non-user-facing).
- [x] Final: whole-branch review (opus, both repos) — READY TO MERGE. Contract agrees, confirm-only symmetric, retained `quote` key coherent, migration numbering clean. All Minors deferred/acceptable.
  DEPLOY CONSTRAINT: migration 0030 must be applied WITH (or just before) the backend deploy — the live DB is still on quotes/quote_status, and the renamed backend errors against the un-migrated schema.

STATUS: COMPLETE. Backend feat/billing-model 2384108..b8b4023 (3 commits). Web main 36ab4ac..3a40465 (2 commits: 8a3f787 fail-closed, 3a40465 rename+copy). PRICING.md updated (root, uncommitted). Manual E2E deferred to user (localhost).
