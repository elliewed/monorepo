# Wedding AI Agent — CTO Handoff Package

> Welcome. This package contains everything you need to understand this project and start shipping in week one. Estimated read time for the full package: **90 minutes**.

## What this is

An autonomous AI agent that books destination weddings end-to-end on behalf of couples. Lives in iMessage / SMS as the primary surface. Inspired by Nowadays.com (AI for corporate events), applied to weddings.

**Founder:** Bradley, Vancouver, BC. **Stage:** Pre-build, pre-revenue. **Target market:** US/Canadian destination weddings, starting with the Whistler corridor.

## How to read this package — in order

| File | What it is | Read time |
|---|---|---|
| `README.md` | This file — start here | 5 min |
| `00_START_HERE.md` | 30-min orientation. The exec summary + thesis | 30 min |
| `01_BUSINESS_CONTEXT.md` | Market, competitive landscape, why we win | 15 min |
| `02_PRODUCT_VISION.md` | The product itself — feature flow, design principles, mockup descriptions | 15 min |
| `03_TECHNICAL_ARCHITECTURE.md` | Stack, data model, agent loop designs, system architecture | 25 min |
| `04_BUILD_ROADMAP.md` | The 16-week build plan with three concurrent tracks | 15 min |
| `05_QUICKSTART.md` | Literal step-by-step to deploy a working spine in 1 week | 10 min |
| `06_CTO_FIRST_WEEK.md` | What to do in your first 5 days | 10 min |
| `CLAUDE.md` | Drop this in the repo root — Claude Code reads it as project memory | reference |
| `reference/Wedding_AI_Competitive_Analysis.xlsx` | 8-sheet competitive matrix | reference |
| `reference/Wedding_AI_Competitive_Brief.docx` | Written thesis brief | reference |
| `reference/Wedding_AI_Beating_Incumbents_Playbook.docx` | The 12-pattern playbook for beating incumbents | reference |

If you only have 30 minutes, read `00_START_HERE.md` and `03_TECHNICAL_ARCHITECTURE.md`.

If you have 90 minutes, read them in numerical order.

## The four critical things to internalize

Before you write any code, make sure you understand these:

1. **The action layer is the product.** Every existing wedding tech company sells couples *information* — directories, recommendations, checklists. We sell *outcomes*: the AI calls, negotiates, books, signs. Build accordingly.

2. **The Knot and Pearl Planner can't copy us.** Their business model is selling vendor ads to vendors. An agent that books for couples kills that revenue. This is our structural moat. Don't lose it by accidentally building a directory.

3. **IATA is the unsexy critical path.** No IATA accreditation = no commission rails = no business model. Bradley has already filed (or is filing in week 1). Treat it as a hard dependency for the v0 launch.

4. **iMessage is the front door, web is the visual layer.** Don't build an app-first product where couples have to remember to open it. The relationship lives in the SMS thread. The web app exists for visual moments (proposal board, contract signing).

## How decisions get made

- **Strategic / product / brand** — Bradley + Cowork (the Anthropic chat tool Bradley uses for strategy)
- **Technical / architecture / stack** — You. Bradley defers to you on engineering, but expect to walk him through the why on big decisions.
- **Customer / vendor / commercial** — Bradley owns this. Founder-led customer interviews and vendor outreach.

## Status snapshot (as of handoff)

- ✅ Strategic thesis locked
- ✅ Competitive analysis complete
- ✅ Stack chosen
- ✅ V0 / V1 / V2 scope locked
- ✅ Brand name working: "Ellie" (final TBD)
- ⏳ IATA TIDS application filed or pending (check with Bradley)
- ⏳ First Whistler venue conversations in flight (week 1–2)
- ❌ No code shipped yet
- ❌ No customers yet
- ❌ No bank account / Stripe / Twilio numbers provisioned yet

Your job in week one: take the no-code zero to a deployed Next.js app with a working SMS spine. Detailed plan in `06_CTO_FIRST_WEEK.md`.
