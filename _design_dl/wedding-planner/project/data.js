// data.js — scenario content for the Ellie wedding-AI prototype.
// Plain JS, attached to window. No JSX.
// Scenario: Maya & Daniel, Seattle couple, ~80 guests, ~$45K CAD,
// destination wedding in Whistler, Saturday Sep 19 2026. Vibe: relaxed, alpine, golden-hour.

(function () {
  const COUPLE = {
    partnerA: 'Maya',
    partnerB: 'Daniel',
    fromCity: 'Seattle',
    guests: 80,
    budget: 45000,
    date: 'Sat, Sep 19 2026',
    destination: 'Whistler, BC',
    vibe: ['relaxed', 'alpine', 'golden-hour'],
  };

  // ── The iMessage thread (the spine) ─────────────────────────────
  // Each message: { from: 'ellie'|'me', text, kind?, card?, tapback?, chapter }
  // kind 'link' renders a tappable rich link card that opens a surface sheet.
  const THREAD = [
    // CHAPTER 1 — Intake
    { from: 'ellie', text: "Hi Maya — it's Ellie 👋 I'm the planner Daniel set up your wedding with. I'll be doing the heavy lifting: calling venues, running the quotes, the lot." },
    { from: 'ellie', text: "Quick 10 questions and then I'll get to work. You can answer whenever — no rush." },
    { from: 'me', text: "ok hi!! yes let's do it 😄" },
    { from: 'ellie', text: "Amazing. First — roughly when are you two thinking? A date, or even just a season is fine." },
    { from: 'me', text: "mid-September next year if we can. ideally a Saturday" },
    { from: 'ellie', text: "Sep 2026, Saturdays. Got it. How many guests are you picturing — ballpark?" },
    { from: 'me', text: "around 80. could be 75, could creep to 90" },
    { from: 'ellie', text: "Perfect, I'll source for 80 with a little headroom. Where's your head at for location?" },
    { from: 'me', text: "we want Whistler! both of us grew up skiing there" },
    { from: 'ellie', text: "Oh that's a great one to plan — I know the valley well. What's the all-in budget you're comfortable with? Doesn't have to be exact." },
    { from: 'me', text: "we landed on about $45k CAD all in 😬 is that crazy" },
    { from: 'ellie', text: "Not at all — that's a real budget for 80 in Whistler. I'll show you exactly what it buys in a sec." },
    { from: 'ellie', text: "Give me three words for the feeling you want. First instinct." },
    { from: 'me', text: "relaxed, alpine, and golden-hour if that counts as a word lol" },
    { from: 'ellie', text: "It absolutely counts, and it tells me a lot. West-facing ceremony, late afternoon light. Noted." },
    { from: 'ellie', text: "Last big one for now — anything that's a hard no? Indoor-only, ballrooms, that kind of thing?" },
    { from: 'me', text: "no hotel ballrooms please. and we want to be near water if possible" },
    { from: 'ellie', text: "Outdoor, water-adjacent, no ballrooms. That's plenty to start." },
    { from: 'ellie', text: "One thing before I run — I pulled together what $45K gets you in Whistler vs a couple of alternatives. Worth a 30-second look 👇", kind: 'link', card: { surface: 'budget', title: 'What your budget buys', sub: 'Whistler · Tofino · Cabo — side by side', tag: 'ellie.com/maya-daniel/budget' } },
    { from: 'me', text: "ok this is so helpful. Whistler it is 🙌" },
    { from: 'ellie', text: "Locked. I'm emailing 7 venues this afternoon with your dates and headcount. I'll only come back when I've got something worth your time." },

    // CHAPTER 3 — Sourcing → Proposals
    { from: 'ellie', text: "Morning! Update for you: 7 venues contacted, 5 replied, 3 came back with real proposals for Sep 19. Two were over budget or booked — I ruled those out." },
    { from: 'ellie', text: "I laid them out side by side with my honest take on each. Have a look and tap the one you like — I'll push on price from there 👇", kind: 'link', card: { surface: 'proposals', title: 'Your proposal board', sub: '3 Whistler venues · sorted by fit', tag: 'ellie.com/maya-daniel/proposals' } },

    // CHAPTER 4 — Approval
    { from: 'me', text: "we love Cheakamus Grove. that riverside ceremony 🥹", tapback: '❤️' },
    { from: 'ellie', text: "Great pick — it was my top one too. Want me to lock Sep 19 and push Tarryn on price? She's got a little room." },
    { from: 'me', text: "yes please!! 👍", tapback: '👍' },
    { from: 'ellie', text: "On it. I mentioned the Alta Lake quote was $1,400 under on catering — Tarryn matched it and threw in the covered pavilion at no charge for the rain plan." },
    { from: 'ellie', text: "New all-in: $35,400, down from $36,800. Contract's drafted with your names, date and the matched price. Sending it for e-sign now." },
    { from: 'ellie', text: "Signed ✅ and the 25% deposit ($8,850) went through on the card ending 4412. Cheakamus Grove is officially yours for Sep 19. 🎉" },
    { from: 'me', text: "AHHH thank you Ellie!! 😭❤️" },
    { from: 'ellie', text: "This is the fun part. I'll handle catering, florals, the room block and the rest from here — one short digest a day, never more. Back to you tomorrow." },

    // CHAPTER 5 — Day-of
    { from: 'ellie', text: "Good morning Maya — it's the big day. 6:42am. I'm already up texting your vendors to confirm setup times. Watch them roll in 👇", kind: 'link', card: { surface: 'dayof', title: 'Day-of board', sub: 'Sat, Sep 19 · confirming 8 vendors', tag: 'ellie.com/maya-daniel/day-of' } },
    { from: 'ellie', text: "All 8 vendors confirmed and on schedule. Gates open at 11. Go get married — I've got the rest. 💍" },
  ];

  // group thread indices into chapters for the journey nav
  const CHAPTERS = [
    { id: 'intake', label: 'The intake', sub: '10 questions, 15 minutes', startIndex: 0 },
    { id: 'budget', label: 'Your budget', sub: 'What $45K buys', startIndex: 18, surface: 'budget' },
    { id: 'proposals', label: 'The proposals', sub: '3 venues, side by side', startIndex: 21, surface: 'proposals' },
    { id: 'lockin', label: 'Locking it in', sub: 'Negotiate · sign · deposit', startIndex: 23 },
    { id: 'dayof', label: 'The big day', sub: '8 of 8 confirmed', startIndex: 31, surface: 'dayof' },
  ];

  // ── Proposal board ──────────────────────────────────────────────
  const PROPOSALS = [
    {
      id: 'cheakamus',
      name: 'Cheakamus Grove',
      area: 'Cheakamus Valley · 25 min S of Whistler',
      blurb: 'Old-growth cedar clearing on a bend in the river. Ceremony on the gravel bar, dinner under the canopy.',
      total: 36800,
      negotiated: 35400,
      capacity: 90,
      available: true,
      fit: 94,
      ellieTake: "My top pick. Tarryn held Sep 19 for five days while we talked, and the in-house kitchen came in $4K under the others. Riverside ceremony matches your golden-hour ask almost exactly.",
      tags: ['Riverside ceremony', 'In-house catering', 'Covered rain plan'],
      lineItems: [
        { label: 'Venue & grounds (full day)', amount: 14200 },
        { label: 'Catering — 80 plated, 3 course', amount: 16400 },
        { label: 'Ceremony setup & teardown', amount: 2400 },
        { label: 'Service staff & gratuity', amount: 3800 },
      ],
      heroCaption: 'Riverside ceremony bar',
    },
    {
      id: 'altalake',
      name: 'Alta Lake Boathouse',
      area: 'Alta Lake · 8 min W of Whistler Village',
      blurb: 'West-facing cedar dock over the lake. Ceremony timed to a 6:40pm sunset, exit by boat.',
      total: 42100,
      capacity: 80,
      available: true,
      fit: 91,
      ellieTake: "This is the golden-hour shot you described — west-facing dock, sun on the water at 6:40. The catch: it caps at exactly 80, so zero headroom if your list grows.",
      tags: ['Lakeside', 'Sunset ceremony', 'Boat exit'],
      lineItems: [
        { label: 'Boathouse & dock (full day)', amount: 18500 },
        { label: 'Catering — 80 plated, 3 course', amount: 17200 },
        { label: 'Dock ceremony rig & seating', amount: 3200 },
        { label: 'Service staff & gratuity', amount: 3200 },
      ],
      heroCaption: 'West-facing ceremony dock',
    },
    {
      id: 'stonebridge',
      name: 'The Stonebridge',
      area: 'Function Junction · 12 min S of Village',
      blurb: 'Restored timber barn with a string-lit courtyard. Full indoor fallback for 120.',
      total: 39500,
      capacity: 120,
      available: true,
      fit: 87,
      ellieTake: "The weatherproof choice — full barn indoors if the valley turns, and room to grow past 80. Trade-off: it reads more 'barn' than the open-air, water feel you asked for.",
      tags: ['Indoor + outdoor', 'Up to 120', 'Bridal suite on-site'],
      lineItems: [
        { label: 'Barn & courtyard (full day)', amount: 15800 },
        { label: 'Catering — 80 plated, 3 course', amount: 18000 },
        { label: 'Courtyard lighting package', amount: 2100 },
        { label: 'Service staff & gratuity', amount: 3600 },
      ],
      heroCaption: 'String-lit courtyard',
    },
  ];

  const RULED_OUT = {
    name: 'Spearhead Alpine House',
    reason: 'Beautiful, but $48,900 (over budget) and already booked Sep 19. Held it as a backup only.',
    total: 48900,
  };

  // ── Budget & destination estimator ──────────────────────────────
  const DESTINATIONS = [
    {
      id: 'whistler',
      name: 'Whistler',
      region: 'British Columbia · 2 hr drive from Vancouver',
      perGuest: 510,
      travelPP: 280,
      travelNote: 'A 2-hour drive from YVR — no flights for your west-coast guests.',
      venueTier: 'Riverside & lakeside venues, full catering',
      pros: ['No flights for most guests', 'Strong Sep weather', '180+ venues to source'],
      read: "Your list is mostly Seattle and Vancouver — Whistler keeps everyone's travel under $300pp and puts the most money into the day itself. Best ratio for you.",
      recommended: true,
    },
    {
      id: 'tofino',
      name: 'Tofino',
      region: 'Vancouver Island · float plane or 6 hr + ferry',
      perGuest: 590,
      travelPP: 540,
      travelNote: 'Float plane or a 6-hour drive plus ferry; lodging is tight.',
      venueTier: 'Oceanfront lodges, limited above 60 guests',
      pros: ['Dramatic coastline', 'Intimate lodges'],
      read: "Stunning, but logistically spicy for 80 — few venues clear 60 guests and lodging books a year out. You'd spend more to host fewer people.",
      recommended: false,
    },
    {
      id: 'cabo',
      name: 'Cabo San Lucas',
      region: 'Mexico · 4–5 hr flight from Seattle',
      perGuest: 470,
      travelPP: 650,
      travelNote: '~$650pp airfare from Seattle, plus 3 nights of resort lodging.',
      venueTier: 'Resort takeovers, lower venue cost',
      pros: ['Lower venue cost', 'Built-in honeymoon'],
      read: "The venue is cheaper, but you'd hand the savings straight to the airline — 80 flights at ~$650 each. Only worth it if you want a 3-day resort takeover.",
      recommended: false,
    },
  ];

  // ── Day-of orchestration ────────────────────────────────────────
  const DAYOF_VENDORS = [
    { name: 'Cheakamus Grove', role: 'Venue · gates 11:00', reply: 'Gates open at 11, ceremony bar raked and ready.' },
    { name: 'Bearfoot Catering', role: 'Catering · arrive 1:30', reply: 'Truck loaded, see you at 1:30 👍' },
    { name: 'Lillooet Florals', role: 'Florals · install 12:00', reply: 'Arch + 9 tables, installing from noon.' },
    { name: 'Sea-to-Sky Sound', role: 'DJ · soundcheck 3:00', reply: 'Decks in the van, soundcheck at 3.' },
    { name: 'Coast Mountain Photo', role: 'Photo · first look 4:00', reply: 'Both shooters confirmed, first look 4pm.' },
    { name: 'Whistler Cake Co.', role: 'Cake · delivery 2:00', reply: '3 tiers, delivering by 2 — handle with care!' },
    { name: 'Fairmont Room Block', role: 'Shuttle · pickup 4:30', reply: 'Two shuttles, first pickup 4:30 at the hotel.' },
    { name: 'Rev. Dale Quinn', role: 'Officiant · arrive 4:45', reply: 'Vows printed, arriving 4:45. Big day!' },
  ];

  window.ELLIE_DATA = {
    COUPLE, THREAD, CHAPTERS, PROPOSALS, RULED_OUT, DESTINATIONS, DAYOF_VENDORS,
  };
})();
