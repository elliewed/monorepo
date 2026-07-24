# Day-of Orchestration — SDD Progress

Plan: docs/superpowers/plans/2026-07-05-dayof-orchestration.md
Branches: backend feat/dayof-orchestration, web feat/dayof-orchestration
DB: skipped (DATABASE_URL forced empty); migration 0023 NOT applied to prod.

Task 1: complete (commits d3418c4..8d78139, review clean) — migration 0023 written, DB tests skip, not applied to prod.
Task 2: complete (commits 8d78139..bd9e2aa, review clean) — schedule.py, 5 passed; added tzdata dep (correct for slim images).
  MINOR (for final review): DST test test_fire_times_cross_dst_boundary is near-tautological (offsets fall before transition, asserts local hour not UTC instant). Logic correct; consider strengthening.
Task 3: complete (commits bd9e2aa..dde645a, review clean) — dispatch.py, 2 passed; __init__ exports preserved.
  MINOR (final review): EmailDispatcher.send is async but calls sync EmailClient.send inline (same pattern as engine dispatch_draft; fine).
Task 4: complete (commits dde645a..e90fb67, review clean) — 5 Pydantic models, 1 passed.
  NOTE: models intentionally omit created_at/outbound_message_id; vendor_name needs a join (handled in Task 9 snapshot).
Task 5: complete (commits e90fb67..aa0ad01, review clean after 1 fix) — confirmation lifecycle. FIXED CRITICAL: brand-voice guard was asserting over interpolated body (would crash on vendor names like "Dream Day Events" + stripped under -O) → now import-time raise over authored template; added pure regression test test_dayof_render.py. 10 passed / 3 skipped.
  NOTE for Task 7: due_confirmations SKIP LOCKED only guards double-send if the worker wraps due+send in ONE transaction — enforce it.
  NOTE for Task 10: new SSE types dayof_confirmation_sent/dayof_escalation/dayof_confirmation_reply must be handled by the frontend.
Task 6: complete (commits aa0ad01..9a40147, review clean) — timeline CRUD + seed. 10 passed / 5 skipped.
  MINOR (final review): seed_timeline docstring says no-op when no plan timezone, but code falls back to America/Vancouver. Correct docstring or make it no-op.
Task 7: complete (commits 9a40147..18f6886, review clean) — tick_dayof_confirmations 5th loop, DAYOF_ENABLED gated, single-txn send. 10 passed / 6 skipped.
Task 8: complete (commits 18f6886..3ec4262, review clean) — services/dayof/inbound.py + webhook branch; dedicated classify_dayof_reply (did NOT touch classify_reply.md); did NOT touch handler.py. classify 7 passed; negotiation inbound regression 18 passed/0 fail.
Task 9: complete (commits 3ec4262..51a154a, review clean) — routes/dayof.py 8 endpoints + mounted; owner-scoped + sub-resource ownership verified; snapshot join no fan-out; asyncpg Record.get confirmed. 18 passed / 8 skipped. architecture/14 doc edited on disk (outside git).
Task 10: complete (commits e1e9ecf..5a03156, review clean) [WEB repo] — DayOfScreen + 8th step; build+lint clean. Deviation praised: honest-empty snapshot (not fabricated mock) per current hooks.ts convention. Also extended Status/StatusPill (conflict/no_response/escalated) + sse.ts dayof_* events (additive).
Task 11: complete (commit 51a154a..2ca0053, self-reviewed config-only) — .env.example DAYOF_ENABLED + DAYOF_REPLY_DOMAIN; CLAUDE.md note on disk.

ALL 11 TASKS COMPLETE. Proceeding to final whole-branch review.

=== FINAL WHOLE-BRANCH REVIEW (opus, per repo) ===
WEB: MERGE-READY. 1 Low nit fixed → web commit 19486da (vendor_name string|null + guards; build+lint clean).
BACKEND: NOT-READY → 2 IMPORTANT + 2 MINOR fixed → backend commit c113b58, re-review RESOLVED:
  #1 reconcile_supersessions: added `older.replied_at is null` guard (question-replies no longer relabeled no_response).
  #2 tick_dayof_confirmations: per-row transactions (was one batch tx) — kills duplicate-email-on-partial-failure risk.
  #3 seed_timeline docstring corrected (Vancouver fallback).
  #4 DST test replaced with real spring-forward straddle (exact UTC instants 16:00 vs 17:00).
  Re-review: RESOLVED, no new issues. Schedule 5/5 pass; dayof 18 passed/8 skipped/0 fail.
TRAILING MINOR (not fixed, harmless): due_confirmations docstring mentions SKIP LOCKED double-send protection; real guard is single-leader. One-line follow-up tidy.

STATUS: BOTH REPOS MERGE-READY on feat/dayof-orchestration. DB migration 0023 NOT applied to prod (deferred, user-gated). DAYOF_ENABLED=false (ships dark).

FOLLOW-UP ROUND (user-requested):
- [x] Thread gating: inbound message body/payload withheld until package fee paid (fd5b64f + fix d78f85a, re-review APPROVED)
- [x] Deposit credit consumed once per couple; migration 0027 deposit_credit_cents column (fd5b64f)
Feature range now: f53ac7d..d78f85a (10 commits). Migrations 0026 + 0027 pending on live DB.
Remaining minors: dead core/billing.package_fee_after_credit (still tested, unused by fees.py)
STILL DEFERRED: CI first-run of DB suites (user must push: git push -u origin feat/billing-model)
