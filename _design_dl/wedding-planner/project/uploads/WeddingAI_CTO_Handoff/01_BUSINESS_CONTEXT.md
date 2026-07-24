# Business Context — Market, Competition, Why We Win

> This is the strategic depth. If you just want to ship code, skip to `05_QUICKSTART.md`. If you want to make good engineering decisions about which features matter and which to skip, read this.

## The market

### Wedding industry, broadly
- US wedding services industry: **$70.3B (2026)**
- US weddings per year: **~2.4M**
- Average wedding cost (mean): **$35K**; median: **$10–18K**
- Vendors per wedding: **10.5**
- Planning timeline: **12–18 months**
- Couples currently using AI for planning: **36%** (up from 20% in 2025)
- Standard wedding-planner referral commission: **5–20%** (preferred-vendor positions: 30–40%)

### Destination weddings specifically (our wedge)
- US destination wedding market: **$4.3B (2025) → $6.8B (2035)**, 4.7% CAGR
- Destination share of US weddings: **~25%**
- Average destination wedding total: **$35K** (20% above non-destination)
- Top US destinations: Mexico (35% of US destination couples), Hawaii, Caribbean
- Canadian outbound: very high due to weather — Mexico, Caribbean, Hawaii dominate
- Canadian inbound: Whistler, Tofino, Banff are major receivers

### Vancouver / Whistler specifically
- BC weddings cost **~25% above national average** (~$45–55K AOV)
- Whistler: **180+ venues** within a drivable radius of Vancouver; ~1,000+ weddings/year
- Whistler destination share: **35–45% of weddings come from outside BC** (mostly Vancouver, Calgary, Seattle, Portland, US west coast)

## Why this market is ready now

Three structural changes converging in 2025–2026:

1. **Voice + agent AI got good.** Bland.ai and Retell hit ~600ms latency at $0.07/min. Tool-using LLMs (Claude, GPT) became reliable for multi-step workflows. The technical floor for "AI that calls vendors and negotiates" finally exists.
2. **Couples want delegation.** AI adoption among engaged couples nearly doubled year-over-year (20% → 36%). The taboo on "AI helps me plan" is gone.
3. **Vendor-side AI is making outbound easier.** AlphaVenue.AI (Ella) and iVvy/hivr.ai now sit on the vendor side, auto-responding to inquiries. As venue inboxes become AI-handled, our outbound AI talks to their inbound AI — cold-call friction goes down.

## Competitive landscape — who actually exists

### Direct competitors (and why none of them block us)

| Player | What they do | Why they're not us |
|---|---|---|
| **The Knot Worldwide** (Knot + WeddingWire + Hitched) | Vendor directory, websites, registry, checklists. 73% of wedding-AI citation share. Launched a ChatGPT app Feb 2026. | Marketplace ads = cash cow. Can't ship a booking agent that bypasses vendor ads. |
| **Pearl Planner / David's Bridal** | "Agentic AI" budget rebalancing, smart receipts, 60K+ vendor marketplace, 75-year brand. Launched "agentic" branding May 14, 2026. | Same conflict. Their "agentic" features explicitly don't book anything. |
| **Zola** | Registry + website + seating chart. "Fairness algorithm." | Light AI. Not agent-shaped. |
| **Joy** | YC alum. Wedding website + Smart RSVP + AI website builder. | Dashboard. Not agent. |
| **Bridebook (UK)** | ML budget tracker on 500K weddings. | UK-focused. Dashboard. |
| **Nupt.AI** | $150K seed (May 2025). Pinterest moodboard + budget + vendor research. | Friends-and-family round. Bubble.io MVP. Their own marketing: "an algorithm can't negotiate rates." |
| **TheWeddingPlanner.ai** | $40/mo, ~2,000 paying couples. Checklist + budget + vendor CRM (couple emails vendors manually). | Dashboard. Vendor CRM ≠ vendor outreach. |
| **planning.wedding** | Landing page says they're "building" an agent. | Future-tense. "Does not act without your approval" per their own copy. |
| **BollyWeds, Wedd.ai, WedMeGood (Wedika)** | Cultural depth for S.Asian weddings. WedMeGood raised $3.07M. | Recommendation/Q&A. Not autonomous. |

### Indirect competitors (B2B venue side — they're our future negotiating counterparty)

| Player | What they do | Implication for us |
|---|---|---|
| **AlphaVenue.AI (Ella)** | "World's first fully autonomous wedding venue manager." AI auto-responds to couple inquiries, books tours, signs contracts on the venue's behalf. | They're on the *opposite* side. As vendor-side AI proliferates, our agent will talk to theirs — agent-to-agent. |
| **iVvy / hivr.ai** | AI RFP responder for venues (B2B). | Same. |
| **Voice.ai / Trillet / Voiceflow** | Voice answering services for venues. | Same. |

### Adjacent / pivot risk (could theoretically enter weddings)

| Player | Direct threat? |
|---|---|
| **Nowadays (YC S23)** | THE playbook source. $2M seed. They could pivot to weddings in theory — no public signal they will. Corporate AOV is higher per event for them. Watch closely. |
| **Planned** | Same — corporate-event focused. |
| **Mindtrip / Layla.ai** | AI travel agents. Could extend to destination weddings via flight + hotel logic. Travel-only today. |
| **Hint (Martha Stewart)** | $10M seed (May 2026) for home management AI. Validates the "AI concierge for life events" thesis. Different vertical. |

## The 12 patterns we're using to beat incumbents

These come from observing how vertical AI companies (Harvey, EvenUp, Sierra, Decagon, Cursor, Glean, Abridge, Toast, ServiceTitan) beat incumbents with more data, history, and resources. Eleven of twelve apply cleanly to us.

1. **Action layer, not system of record.** We do the verb (booking). The Knot owns the data.
2. **Pick a business model the incumbent can't ship.** 5–10% vendor commission cannibalizes vendor ads.
3. **AI-native, not AI bolt-on.** Removal test: remove the AI, the product collapses. Build for this from day one.
4. **Cold-start data via partnerships + forward-deployed ops.** Founder-led venue agreements in Whistler. Don't try to scrape a 1M-vendor directory.
5. **Wedge a niche; expand.** Whistler only in v0. Tofino + Okanagan in v1. International destinations in v2.
6. **Bottoms-up B2C distribution.** Couples are the buyer. No procurement. SMS + Reddit + TikTok beat enterprise sales.
7. **Workflow depth + multimodality is the moat.** 8 vendor categories × voice + email + contract + calendar + payment.
8. **Quality data > quantity.** Outcome data (price, terms, response time) per booking beats The Knot's static directory.
9. **Speed.** $0 → meaningful traction in <12 months is table stakes for vertical AI now.
10. **Distribution: partnership eventually.** Plan for a vendor-directory partnership in year 2 when we have leverage.
11. **Forward-deployed implementation as moat.** Metro-by-metro vendor graph. Pearl Planner can't match because their model is "vendors pay us."
12. **Trojan-horse adjacent budgets.** Compete against the $5–15K human planner budget, not the $40/mo SaaS budget.

The one pattern that doesn't cleanly map: distribution. The Knot owns the AI-citation duopoly. We'll need paid acquisition (TikTok demos + Reddit + influencer planners) instead of organic SEO.

## Where money is going to come from

### V0 (months 0–4): proof of concept, ~$0 revenue
Goal: 5 booked weddings end of month 4. Commission collected on each. ~$10–15K total.

### V1 (months 4–8): real revenue, prove unit economics
Goal: 20 booked weddings cumulative. ~$50K commission revenue. Vendor preferred-vendor agreements: 50+.

### V2 (months 8–14): scale within Whistler + add categories
Goal: 100 booked weddings cumulative. ~$250K commission revenue. Add catering, room blocks, then photographer/florist as separate vendor categories.

### Beyond: expansion + categories
Tofino + Okanagan in month 14. Mexico destination outbound in month 18. Photographer + florist + music as full vendor categories by month 24.

## What we're betting on (and what we're betting against)

Bets we're making:
1. Couples will trust an autonomous AI agent for high-stakes booking decisions if the UX makes them feel in control. **High confidence.**
2. Wedding vendors (specifically Whistler) will sign 8% commission preferred-vendor agreements once we bring real leads. **Medium-high confidence.**
3. Twilio + Resend + Bland + Claude is a stack you can actually build an agent on in 16 weeks. **High confidence.**
4. The 5–10% commission model is enough to fund growth without raising before traction. **Medium confidence.**

Bets we're NOT making:
1. We are NOT betting that we beat The Knot at directory / SEO. We won't.
2. We are NOT betting that consumers will pay $40/mo for SaaS-style access. The pricing wedge is "free to couples, paid by vendors."
3. We are NOT betting that AI alone replaces planners. Human is in the loop for high-emotion decisions (photographer, florist).

## What would change our strategy

If any of the following happen, come back and re-evaluate the whole plan:
- Pearl Planner ships an actual booking agent (not just budgeting "agentic" branding). Probability: low. Watch monthly.
- Nowadays announces a wedding pivot. Probability: low-medium. Watch monthly.
- Anthropic / OpenAI ships a consumer-grade wedding-life-event agent. Probability: low. Watch quarterly.
- Whistler venue resistance is universal (won't sign preferred-vendor at 8%). Triggers vertical re-wedge.
- Customer interviews reveal couples genuinely don't want AI doing this. Triggers product re-think.

## Reference materials

Deep dive in `reference/`:
- `Wedding_AI_Competitive_Analysis.xlsx` — 8-sheet competitive matrix with every player, funding, capability, threat tier
- `Wedding_AI_Competitive_Brief.docx` — full written briefing on the thesis
- `Wedding_AI_Beating_Incumbents_Playbook.docx` — the 12-pattern playbook expanded with case studies (Harvey, EvenUp, Sierra, Cursor, Toast, ServiceTitan)
