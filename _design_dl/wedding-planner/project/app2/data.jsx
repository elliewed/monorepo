// planner-data.jsx — mock data for Ellie, the wedding planning assistant.
// Scenario: Maya & Daniel · 80 guests · Whistler, BC · Sat Sep 19, 2026 · ~$45K CAD.
// Vendor tracks map to the music app's "lineup": each is its own coordination thread.

const COUPLE = {
  names: "Maya & Daniel",
  short: "Maya",
  initials: "M&D",
  fromCity: "Seattle",
  region: "Whistler, BC",
  date: "Sat Sep 19, 2026",
  dateShort: "Sep 19",
  guests: 80,
  budget: 45000,
  weddingsPlanned: 1,
  vibe: ["Relaxed", "Alpine", "Golden-hour"],
};

// ---- VENUES (the anchor track) ----
const VENUES = [
  {
    id: "cheakamus",
    name: "Cheakamus Grove",
    neighborhood: "Cheakamus Valley · 25 min S",
    image: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200&auto=format&fit=crop&q=80",
    capacity: 90,
    fee: "$36,800",
    feeNum: 36800,
    negotiated: "$35,400",
    payout: "25% deposit",
    available: true,
    evidence: ["Riverside ceremony — matches golden-hour", "In-house kitchen, $4K under others", "Held Sep 19 for 5 days"],
    tags: ["Riverside ceremony", "In-house catering", "Covered rain plan"],
    why: "Tarryn held Sep 19 for five days while we talked, and the in-house kitchen came in $4K under the others. The gravel-bar ceremony faces due west — almost exactly the golden-hour light you asked for.",
    relationship: { bookerName: "Tarryn Vance", title: "Events lead" },
  },
  {
    id: "altalake",
    name: "Alta Lake Boathouse",
    neighborhood: "Alta Lake · 8 min W of Village",
    image: "https://images.unsplash.com/photo-1493676304819-0d7a8d026dcf?w=900&auto=format&fit=crop&q=80",
    capacity: 80,
    fee: "$42,100",
    feeNum: 42100,
    negotiated: null,
    payout: "30% deposit",
    available: true,
    evidence: ["West-facing dock — 6:40pm sunset", "Boat exit for the couple", "Caps at exactly 80"],
    tags: ["Lakeside", "Sunset ceremony", "Boat exit"],
    why: "The literal golden-hour shot — west-facing dock, sun on the water at 6:40. The catch: it caps at exactly 80, so zero headroom if the list grows.",
    relationship: { bookerName: "Devon Park", title: "Venue manager" },
  },
  {
    id: "stonebridge",
    name: "The Stonebridge",
    neighborhood: "Function Junction · 12 min S",
    image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=900&auto=format&fit=crop&q=80",
    capacity: 120,
    fee: "$39,500",
    feeNum: 39500,
    negotiated: null,
    payout: "25% deposit",
    available: true,
    evidence: ["Full indoor fallback for 120", "Room to grow past 80", "Bridal suite on-site"],
    tags: ["Indoor + outdoor", "Up to 120", "Bridal suite"],
    why: "The weatherproof choice — full barn indoors if the valley turns, and room to grow. Trade-off: reads more 'barn' than the open-air water feel you asked for.",
    relationship: { bookerName: "Greer Holt", title: "Owner" },
  },
  {
    id: "spearhead",
    name: "Spearhead Alpine House",
    neighborhood: "Blackcomb Bench · 20 min N",
    image: "https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?w=900&auto=format&fit=crop&q=80",
    capacity: 70,
    fee: "$48,900",
    feeNum: 48900,
    negotiated: null,
    payout: "40% deposit",
    available: false,
    evidence: ["Stunning, but over budget", "Already booked Sep 19", "Held as backup only"],
    tags: ["Mountain view", "Over budget", "Booked Sep 19"],
    why: "Beautiful, but $48,900 (over budget) and already booked Sep 19. Ellie is holding it as a backup only.",
    relationship: { bookerName: "Nina Brandt", title: "Estate manager" },
  },
];

// ---- VENDOR CATALOG (the roster the couple picks in the Brief) ----
const VENDOR_CATALOG = [
  { id: "catering",   label: "Catering",      sub: "Dinner + bar",        icon: "utensils-crossed", track: "sequential" },
  { id: "photo",      label: "Photography",   sub: "Photo + video",       icon: "camera",           track: "sequential" },
  { id: "florals",    label: "Florals",       sub: "Arch + tables",       icon: "flower-2",         track: "sequential" },
  { id: "music",      label: "Music",         sub: "Band or DJ",          icon: "music",            track: "sequential" },
  { id: "officiant",  label: "Officiant",     sub: "Ceremony",            icon: "scroll-text",      track: "sequential" },
  { id: "cake",       label: "Cake",          sub: "Dessert",             icon: "cake",             track: "parallel" },
  { id: "beauty",     label: "Hair & makeup", sub: "Getting-ready",       icon: "sparkles",         track: "parallel" },
  { id: "stationery", label: "Stationery",    sub: "Invites + signage",   icon: "mail",             track: "parallel" },
];

// ---- COLLABORATORS — picks per vendor track (1st choice + backups) ----
const COLLABORATORS = {
  catering: [
    { id: "bearfoot", name: "Bearfoot Catering", basedIn: "Whistler", role: "Plated · farm-to-table", rate: "$16,400", available: true,
      evidence: ["Quoted $4K under the field", "Sea-to-Sky sourcing", "Did 6 weddings at Cheakamus"],
      credits: ["Araxi alum", "Farm-to-table", "Dietary-fluent"],
      why: "Tarryn's in-house team. Came in lowest and knows the Cheakamus kitchen cold — zero ramp-up." },
    { id: "araxi", name: "Araxi Events", basedIn: "Whistler Village", role: "Fine dining", rate: "$19,200", available: true,
      evidence: ["Top Whistler name", "Wine program included", "Books out 10 months"],
      credits: ["1m+ covers", "Wine program"], why: "The prestige pick. Stunning food, but $2,800 over Bearfoot and tight on Sep 19." },
    { id: "saltbox", name: "Saltbox Supper Co.", basedIn: "Squamish", role: "Family-style", rate: "$14,900", available: true,
      evidence: ["Cheapest of the four", "Family-style specialists", "Travels from Squamish"],
      credits: ["Family-style", "Budget-friendly"], why: "Best value, family-style only. Adds a $600 travel line from Squamish." },
    { id: "harvest", name: "Harvest Collective", basedIn: "Pemberton", role: "Seasonal tasting", rate: "$17,800", available: false,
      evidence: ["Pemberton farm partners", "Tasting-menu format", "Touring Sep — check"],
      credits: ["Seasonal", "Tasting menu"], why: "Gorgeous seasonal menus, but their lead chef is away most of September." },
  ],
  photo: [
    { id: "coastmtn", name: "Coast Mountain Photo", basedIn: "Whistler", role: "Editorial · 2 shooters", rate: "$5,200", available: true,
      evidence: ["Golden-hour portfolio", "Two shooters included", "Shot 40+ Whistler weddings"],
      credits: ["Editorial", "2 shooters", "Drone add-on"], why: "Their whole book is alpine golden-hour — exactly your light. Two shooters standard." },
    { id: "fielding", name: "Fielding & Co.", basedIn: "Vancouver", role: "Documentary", rate: "$4,800", available: true,
      evidence: ["Documentary style", "Travels from Vancouver", "Quick 3-week turnaround"],
      credits: ["Documentary", "Fast delivery"], why: "Candid, unposed. Slightly cheaper but adds travel + lodging for a Whistler date." },
    { id: "lumen", name: "Lumen Studio", basedIn: "Whistler", role: "Film + digital", rate: "$6,400", available: true,
      evidence: ["35mm film option", "Same-day teaser reel", "Premium price"],
      credits: ["Film", "Video team"], why: "Film look + a same-day reel. Priciest, but the only one bundling video in-house." },
    { id: "northlight", name: "Northlight", basedIn: "Squamish", role: "Bright & airy", rate: "$4,200", available: true,
      evidence: ["Lowest quote", "Bright-and-airy edit", "Solo shooter only"],
      credits: ["Bright + airy", "Solo"], why: "Budget option, lighter editing style. Solo shooter — no second angle." },
  ],
  florals: [
    { id: "lillooet", name: "Lillooet Florals", basedIn: "Whistler", role: "Wild + foraged", rate: "$6,800", available: true,
      evidence: ["Foraged alpine stems", "Arch + 9 tables quote", "Works Cheakamus often"],
      credits: ["Foraged", "Seasonal", "Arch specialist"], why: "Wild, foraged look that fits the valley. Already quoted your arch + 9 tables." },
    { id: "wildwood", name: "Wildwood Studio", basedIn: "Pemberton", role: "Garden-style", rate: "$7,400", available: true,
      evidence: ["Lush garden style", "Grows own dahlias", "Pemberton travel"],
      credits: ["Garden-style", "Grower-florist"], why: "Grows their own dahlias — peak in September. Slightly higher with travel." },
    { id: "ferngully", name: "Ferngully", basedIn: "Squamish", role: "Minimal + modern", rate: "$5,600", available: true,
      evidence: ["Modern minimal", "Lowest floral quote", "Greenery-forward"],
      credits: ["Minimal", "Greenery"], why: "Pared-back, greenery-forward. Cheapest, but less of the wild look you described." },
    { id: "bloomroom", name: "The Bloom Room", basedIn: "Vancouver", role: "Luxe + lush", rate: "$9,100", available: false,
      evidence: ["Luxe editorial", "Imported blooms", "Booked your weekend"],
      credits: ["Luxe", "Editorial"], why: "Magazine-level, imported blooms. Over budget and already booked Sep 19." },
  ],
  music: [
    { id: "seatosky", name: "Sea-to-Sky Sound", basedIn: "Whistler", role: "DJ + live sax", rate: "$3,400", available: true,
      evidence: ["DJ + live sax option", "Owns the PA", "Plays Cheakamus monthly"],
      credits: ["DJ", "Live sax", "Own PA"], why: "DJ with a live-sax add-on for the golden-hour set. Owns the sound system — no rental." },
    { id: "alpenglow", name: "Alpenglow Trio", basedIn: "Whistler", role: "Acoustic band", rate: "$4,600", available: true,
      evidence: ["Live 3-piece", "Ceremony + cocktail sets", "Needs PA rental"],
      credits: ["Live band", "Acoustic"], why: "Warm live trio for ceremony + cocktails. Needs a PA rental, which Ellie routes to the rentals track." },
    { id: "vinylcountess", name: "Vinyl Countess", basedIn: "Vancouver", role: "Vinyl DJ", rate: "$3,900", available: true,
      evidence: ["All-vinyl sets", "Strong dance floor", "Travels from Vancouver"],
      credits: ["Vinyl", "Dance floor"], why: "All-vinyl DJ, deep dance-floor reputation. Adds travel + a night's lodging." },
    { id: "lastcall", name: "Last Call Band", basedIn: "Squamish", role: "6-piece party band", rate: "$6,200", available: true,
      evidence: ["Full party band", "Horn section", "Highest quote"],
      credits: ["Party band", "Horns"], why: "Full 6-piece with horns — huge energy. Priciest, and needs a bigger stage footprint." },
  ],
  officiant: [
    { id: "dale", name: "Rev. Dale Quinn", basedIn: "Whistler", role: "Personalized ceremony", rate: "$650", available: true,
      evidence: ["Writes custom ceremony", "Did 30+ Sea-to-Sky weddings", "Two pre-calls included"],
      credits: ["Custom", "Non-denominational"], why: "Writes a bespoke ceremony with two planning calls. Local, knows the valley timing." },
    { id: "marisol", name: "Marisol Vega", basedIn: "Vancouver", role: "Bilingual officiant", rate: "$750", available: true,
      evidence: ["Bilingual EN/ES", "Warm, modern style", "Vancouver travel"],
      credits: ["Bilingual", "Modern"], why: "Bilingual ceremonies, lovely modern style. Adds travel from Vancouver." },
    { id: "pastorjoy", name: "Joy Almeida", basedIn: "Squamish", role: "Spiritual, non-religious", rate: "$600", available: true,
      evidence: ["Lowest rate", "Spiritual but secular", "Flexible script"],
      credits: ["Spiritual", "Secular"], why: "Affordable, spiritual-but-secular tone. Most flexible on script." },
    { id: "registry", name: "BC Marriage Commissioner", basedIn: "Whistler", role: "Civil ceremony", rate: "$400", available: true,
      evidence: ["Cheapest, civil only", "Fixed legal script", "Books via province"],
      credits: ["Civil", "Legal-only"], why: "The bare-bones legal option — fixed script, no personalization. Cheapest by far." },
  ],
};

// ---- PARALLEL TRACKS (rentals + stationery + cake + beauty) ----
const RENTALS = [
  { id: "seatosky-rentals", name: "Sea-to-Sky Event Rentals", basedIn: "Whistler", role: "Tents · tables · chairs", rate: "$4,900", delivery: "Sep 18, 9am", available: true,
    evidence: ["Covered pavilion in stock", "Delivers to Cheakamus", "Bundles linens + glassware"],
    items: ["Covered pavilion (rain plan)", "8× farm tables", "80 cross-back chairs", "Linens + glassware", "String-light canopy"],
    why: "One-stop rental for the rain plan and the full table setup. Already delivers to Cheakamus weekly." },
  { id: "mountainco", name: "Mountain Co. Rentals", basedIn: "Squamish", role: "Premium furniture", rate: "$5,800", delivery: "Sep 18, noon", available: true,
    evidence: ["Designer furniture", "Lounge vignettes", "Higher price"],
    items: ["Designer lounge sets", "Marble-top tables", "Velvet seating", "Premium bar"], why: "Elevated, design-forward furniture. Pricier and travels from Squamish." },
  { id: "basecamp", name: "Basecamp Party Co.", basedIn: "Pemberton", role: "Budget essentials", rate: "$3,600", delivery: "Sep 18, 8am", available: true,
    evidence: ["Cheapest bundle", "Basic tables + chairs", "No pavilion in stock"],
    items: ["Standard tables", "Folding chairs", "Basic linens"], why: "Lowest cost, essentials only — no covered pavilion, so weaker rain plan." },
];

const STATIONERS = [
  { id: "paperpine", name: "Paper & Pine", basedIn: "Vancouver", role: "Letterpress suite", rate: "$1,800", delivery: "Proofs in 5 days", available: true,
    evidence: ["Letterpress + foil", "Day-of signage included", "Matches alpine palette"],
    items: ["Invitation suite (80)", "Day-of signage", "Menus + place cards", "Welcome-bag tags"],
    why: "Cohesive letterpress suite plus all the day-of signage, in your golden-hour palette." },
  { id: "wildink", name: "Wild Ink Studio", basedIn: "Whistler", role: "Hand-calligraphy", rate: "$2,200", delivery: "Proofs in 7 days", available: true,
    evidence: ["Hand-calligraphy", "Local Whistler studio", "Premium paper stock"],
    items: ["Calligraphy invites", "Hand-painted signage", "Vow books"], why: "Beautiful hand-lettering, local. A little higher and slower on proofs." },
  { id: "printpress", name: "The Print Press", basedIn: "Online", role: "Digital + fast", rate: "$900", delivery: "Proofs in 2 days", available: true,
    evidence: ["Cheapest + fastest", "Digital printing", "Templated designs"],
    items: ["Digital invite suite", "Printable signage"], why: "Fast and cheap, but templated — less of the custom feel." },
];

// ---- INCLUSIONS MATCHER (venue provides / you have / auto-rent) ----
const INCLUSIONS_MATCHER = [
  { item: "Tables & chairs (80)", note: "Cross-back + farm tables", source: "rented", cost: 1600 },
  { item: "In-house catering kitchen", note: "Full prep + service", source: "venue" },
  { item: "Sound system (ceremony)", note: "DJ brings own PA", source: "owned" },
  { item: "Covered rain pavilion", note: "Comped by Tarryn", source: "venue" },
  { item: "Linens & glassware", note: "Bundled with rentals", source: "rented", cost: 700 },
  { item: "String-light canopy", note: "Reception lighting", source: "rented", cost: 850 },
];

// ---- OUTBOUND DRAFTS (confirm screen) ----
const OUTBOUND_DRAFTS = [
  { id: "d-venue", to: "Cheakamus Grove · Tarryn Vance", subject: "Sat Sep 19, 2026 — Maya & Daniel, 80 guests", sent: false,
    body: `Hi Tarryn,\n\nConfirming Sat Sep 19 for Maya & Daniel — 80 guests, riverside ceremony into a covered-pavilion reception.\n\nWe'd love to land at $35,400 all-in with the pavilion comped for the rain plan, matching Bearfoot's catering line. 25% deposit ready on confirmation.\n\nCan you send the contract for e-sign?\n\n— Ellie, for Maya & Daniel` },
  { id: "d-catering", to: "Bearfoot Catering", subject: "Sep 19 — plated dinner, 80", sent: false,
    body: `Hi team,\n\nMaya & Daniel, Sep 19 at Cheakamus Grove. Plated 3-course for 80, one veg + one GF entrée. Bar: beer, wine & two signature cocktails.\n\nHolding your $16,400 quote. Tasting in August?\n\n— Ellie` },
  { id: "d-photo", to: "Coast Mountain Photo", subject: "Sep 19 — 2 shooters, golden hour", sent: false,
    body: `Hi,\n\nMaya & Daniel, Sep 19 at Cheakamus Grove. West-facing ceremony ~6:30pm — we want the golden-hour portraits you're known for. Two shooters, 9-hour coverage.\n\n$5,200 works. Shall I send the contract?\n\n— Ellie` },
  { id: "d-florals", to: "Lillooet Florals", subject: "Sep 19 — arch + 9 tables", sent: false,
    body: `Hi,\n\nMaya & Daniel, Sep 19 at Cheakamus Grove. Foraged-alpine look — ceremony arch + 9 tablescapes + bouquets. Golden/clay palette.\n\nHolding $6,800. Mock-up call next week?\n\n— Ellie` },
  { id: "d-music", to: "Sea-to-Sky Sound", subject: "Sep 19 — DJ + sax", sent: false,
    body: `Hi,\n\nMaya & Daniel, Sep 19 at Cheakamus Grove. DJ for reception + the live-sax add-on for the golden-hour cocktail set. You own the PA — perfect.\n\n$3,400 confirmed?\n\n— Ellie` },
  { id: "d-rentals", to: "Sea-to-Sky Event Rentals", subject: "Sep 18 delivery — Cheakamus", sent: false,
    body: `Hi,\n\nMaya & Daniel, Sep 19 at Cheakamus Grove. Covered pavilion, 8 farm tables, 80 cross-back chairs, linens, glassware, string-light canopy. Delivery Sep 18 AM.\n\n$4,900 — confirm and I'll send the deposit.\n\n— Ellie` },
];

const INBOUND_REPLIES = [
  { from: "Cheakamus Grove · Tarryn", status: "counter", t: "12m ago", line: "Love it. Can do $35,400 if we keep the deposit at 30% — pavilion comped, you have my word." },
  { from: "Bearfoot Catering", status: "hold", t: "1h ago", line: "Holding Sep 19. Let's lock the tasting and I'll firm the menu." },
  { from: "Coast Mountain Photo", status: "confirmed", t: "2h ago", line: "We're in — both shooters confirmed for the 19th. Golden hour is our favorite." },
];

const COACHING = [
  "Cheakamus is your only sub-$37K option that still clears 80 guests — push on deposit terms, not the headline price.",
  "Book photography before florals: Coast Mountain only holds dates 7 days, and Sep is their busiest month.",
  "Keep Alta Lake as a warm backup until the Cheakamus contract is signed — same date, similar light.",
];

const PREFERENCES = {
  budgetRange: "$42K – $48K",
  guestCount: "75 – 90",
  travelRadius: "Sea-to-Sky corridor",
  blackoutDates: ["Long weekends", "Sep 5 (family event)"],
};

Object.assign(window, {
  COUPLE, VENUES, VENDOR_CATALOG, COLLABORATORS, RENTALS, STATIONERS,
  INCLUSIONS_MATCHER, OUTBOUND_DRAFTS, INBOUND_REPLIES, COACHING, PREFERENCES,
});
