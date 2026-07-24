# Start Here — 30-Minute Orientation

## The thesis in one paragraph

Every wedding planning tool in market today (The Knot, Zola, Joy, Pearl Planner, Nupt.AI, TheWeddingPlanner.ai, planning.wedding) sells couples *information*: vendor directories, recommendations, checklists, budget dashboards. None of them act on the couple's behalf. The closest thing to an actual agent is Nowadays (YC S23, $2M seed) — but Nowadays serves corporate event planners, not couples. We are building the Nowadays-equivalent for weddings, starting with destination weddings (where couples physically can't visit vendors and the value of an agent is most obvious). The Knot and Pearl Planner cannot copy us without destroying their vendor-ad revenue model, which gives us a structural moat.

## Why this works as a business

- **Market size:** US destination weddings = $4.3B in 2025, growing to $6.8B by 2035. Canadian + cross-border represents another ~30% on top.
- **Unit economics:** $35K average destination wedding × 5–10% commission = $1,750–$3,500 per booked wedding. At 20 weddings/month and 7.5% take, that's ~$50K MRR with very low variable cost.
- **Industry-native pricing:** Wedding planner referral commissions are 5–20% (sometimes 30–40% for preferred-vendor positions). Couples and vendors already accept this. We're slotting into existing commercial rails, not inventing new ones.
- **Two-sided wedge:** Whistler has 180+ venues within a drivable radius of Vancouver. We can dominate one cluster before expanding (DoorDash / Toast playbook).

## Why Bradley specifically can do this

- Based in Vancouver — sits at the source of Canada's biggest destination-wedding artery (Whistler, Tofino, Okanagan are all drivable). A Toronto founder would have to fly to every supply graph.
- Not from the wedding industry — using customer interviews and founder-led vendor outreach to learn (this is treated as a feature, not a bug)
- Has 16-week + $20K CAD personal runway before needing to raise

## Why this isn't dumb (when you'll have skepticism)

Three skepticism points an engineer will have, and the honest answer to each:

**"81% of couples in a 2025 survey said AI wedding planning isn't for them. Why is this going to work?"**

They were responding to the AI products that exist today: planning dashboards + chatbots that pretend to help but make couples do all the work. Couples are not saying no to "AI books your venue while you sleep." They're saying no to "AI generates a checklist." We're solving a different category.

**"Hasn't this been tried already?"**

Yes, badly. Nupt.AI raised $150K (friends-and-family round) and built a dashboard. TheWeddingPlanner.ai has 2,000 paying couples at $40/mo on a similar dashboard. planning.wedding's landing page says they're "building" an agent. Nobody has shipped autonomous outbound calling + negotiation + booking for the couple side of the marketplace. We confirmed this by scanning every YC batch through W26, ProductHunt, Crunchbase, and the GitHub topic graph.

**"What about The Knot? They have 73% of wedding-AI citation share. They'll just build this."**

They can't, because their cash cow is selling vendor ads. An agent that books for couples cannibalizes that. They literally cannot ship without lighting their P&L on fire. Pearl Planner's "agentic AI" launch in May 2026 confirms this — they branded budget-rebalancing as "agentic" while explicitly not doing outbound action. They know the right product. They can't ship it. That's the structural moat.

## What we are NOT building (intentional cuts)

These are tempting but not us:

- Wedding website builder (Zola already does this; integrate)
- Registry (Zola owns it; small revenue; not our wedge)
- Save-the-date / invitation templates (Minted/Paperless Post)
- Pinterest-style inspiration feed (Pinterest exists)
- Bridesmaid coordination apps (low engagement, distraction)
- Activities / games (Nowadays-style — useless for weddings)
- Photographer / florist / DJ category coverage (v2 — aesthetic match is hard and we'll do it badly in v0)

## Where the agent's voice lives

The agent has a working persona name: **Ellie**. Tone: warm but efficient. Like a friend who happens to be a brilliant planner. The thread reads like talking to a human, not like talking to "AI." Forbidden words: "magical," "dream day," "blissful." Words we like: "I'll handle it," "back to you by [time]," "let's lock this in."

Pronouns: she/her. (Could change. Easy single-rename if so.)

## The product, in one sentence

A phone number you text that handles your destination wedding end-to-end — calls the venues, runs the RFPs, negotiates, sends you proposals, signs contracts on your behalf when you approve, manages the calendar, and confirms every vendor on the morning of your wedding.

## Where we are right now

Pre-build. Zero code shipped. CLAUDE.md, ROADMAP.md, QUICKSTART.md drafted (in this handoff). You are taking it from zero to a deployed app with a working SMS spine in week one.

## What success looks like

- **Week 1:** Deployed landing page; couples can enter a phone number and receive a text from the agent.
- **Week 4:** Full intake-to-vendor-RFP-to-proposal-board pipeline working end-to-end. First test couple has run through.
- **Week 8:** First real couple has booked a real venue through the platform. Commission flows.
- **Week 16:** 20 weddings booked. ~$50K commission revenue. Ready for seed conversations.
- **Month 12:** $1M+ ARR run rate, multi-city expansion, Series A conversation.

## How you (the CTO) work with Bradley

He does product / commercial / customer / vendor / strategy. He'll come to you with feature ideas; you'll push back when something's bad. He's not technical — translate freely.

Cadence to set up week one:
- **Monday standup** (30 min): what's shipping this week
- **Friday demo** (30 min): show what shipped, decide next week's scope
- **Daily Loom or async** (5 min): unblockers + WIP

Don't run two-week sprints in this phase. We need bias for shipping every week.

## What to read next

If you want the strategic / competitive depth: `01_BUSINESS_CONTEXT.md`

If you want to start building immediately: jump to `06_CTO_FIRST_WEEK.md`

If you want the technical architecture: `03_TECHNICAL_ARCHITECTURE.md`
