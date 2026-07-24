// Resource resolver — standalone bundles populate window.__resources with blob URLs.
// In the dev/online build this returns the original URL.
function R(id, fallback) { return (window.__resources && window.__resources[id]) || fallback; }

const ARTIST = {
  stageName: "KAIRO NULL",
  realName: "Kai Romero",
  genre: "House / Breaks / UK Bass",
  city: "Brooklyn, NY",
  instruments: ["CDJs", "Modular Synth", "MPC", "Vocals"],
  followers: "18.4K",
  shows: 47,
  avatar: "K",
};

const OWNED_GEAR = [
  { name: "Pioneer CDJ-3000", qty: 2, type: "DJ" },
  { name: "Pioneer DJM-A9", qty: 1, type: "DJ" },
  { name: "Shure SM58", qty: 2, type: "Mic" },
  { name: "Ableton Push 3", qty: 1, type: "Controller" },
  { name: "Moog Subharmonicon", qty: 1, type: "Synth" },
  { name: "Make Noise 0-Coast", qty: 1, type: "Synth" },
  { name: "Sennheiser HD-25", qty: 1, type: "Headphones" },
  { name: "RME Babyface Pro", qty: 1, type: "Interface" },
];

const TECH_RIDER = `STAGE PLOT:
2x CDJ-3000 + DJM-A9 (centered, ~1m from front of stage)
Modular table stage-left (90cm tall, power within 1m)
Vocal mic on K&M boom, stage-center

INPUT LIST:
Ch 1-2  XLR L/R from DJM-A9 booth out
Ch 3    XLR vocal (SM58, own)
Ch 4-5  Modular L/R (DI box, venue-provided)

NON-NEGOTIABLES:
- Functional booth monitor at FOH-independent volume
- Hard floor / riser must be stable, no wobble on CDJs
- 1x bottle of mezcal, 1x sparkling water, no still water
- No "DJ booth" lighting overhead — I run my own visuals`;

const PREFERENCES = {
  feeRange: "$1,800 – $3,500",
  preferredCapacity: "300 – 800",
  blackoutDates: ["Dec 24–26", "Feb 14", "Jul 4"],
  travelRadius: "250 mi from Brooklyn",
};

// =================================================================
// VENUE OPTIONS (with full equipment breakdown)
// =================================================================
const VENUES = [
  {
    id: "v1",
    name: "BASEMENT 51",
    neighborhood: "Bushwick, Brooklyn",
    capacity: 420,
    fee: "$2,800",
    payout: "$2,400 guarantee + 70/30 door",
    image: R("venue1", "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200&auto=format&fit=crop&q=80"),
    tags: ["Underground", "Industrial", "Late license 4am"],
    match: 96,
    why: "Late license matches your typical 1–3am set. Funktion-One rig, no curfew issues. Bookers Aja & Min replied within 4 hours to your last 3 outreaches.",
    evidence: [
      "3 PRIOR SHOWS · MAR / AUG / DEC 2025",
      "DREW 380 IN MARCH · 90% CAP",
      "AJA REPLIES IN 4HRS AVG",
      "LATE LICENSE MATCHES YOUR SET TIME",
    ],
    relationship: {
      priorShows: 3,
      datesHeldHonored: 2,
      datesHeldCancelled: 0,
      bookerResponseHrs: 4,
      bookerName: "Aja Mehra",
      owedToArtist: [
        "Venue comped 6 of your list, MAR 2025",
        "Aja waived overage on bar minimum, AUG 2025",
      ],
      owedToVenue: [
        "You pushed soundcheck 30m to fit their other booking, DEC 2025",
      ],
    },
    inHouse: [
      "Funktion-One Resolution 5 PA",
      "Allen & Heath Xone:96",
      "4x QSC K12 stage monitors",
      "Smoke + 2x moving heads",
      "FOH engineer included",
    ],
    needsRented: [
      { item: "Modular DI box (stereo)", cost: "$45" },
    ],
    ownedCovers: ["CDJ-3000 ×2", "DJM-A9", "Push 3", "Modular rig"],
    rentalCost: 45,
    status: "queued",
  },
  {
    id: "v2",
    name: "GROUND ZERO",
    neighborhood: "Ridgewood, Queens",
    capacity: 350,
    fee: "$2,400",
    payout: "$2,000 + 60/40 door",
    image: R("venue2", "https://images.unsplash.com/photo-1493676304819-0d7a8d026dcf?w=900&auto=format&fit=crop&q=80"),
    tags: ["DIY", "BYOB"],
    match: 88,
    why: "Strong DIY crowd, 2am close. House DJM-V10 in booth. Slightly under your usual fee but you've drawn here twice.",
    evidence: [
      "2 PRIOR SHOWS · FEB / SEP 2025",
      "DREW 290 IN SEPT · 83% CAP",
      "MIN REPLIES IN 11HRS AVG",
      "DIY ETHOS MATCHES YOUR LAST 3 EPS",
    ],
    relationship: {
      priorShows: 2,
      datesHeldHonored: 1,
      datesHeldCancelled: 0,
      bookerResponseHrs: 11,
      bookerName: "Min Park",
      owedToArtist: ["Min booked a make-good slot after gear failure, SEP 2025"],
      owedToVenue: [],
    },
    rentalCost: 220,
    status: "queued",
  },
  {
    id: "v3",
    name: "NIGHTCALL",
    neighborhood: "LES, Manhattan",
    capacity: 600,
    fee: "$3,200",
    payout: "$2,800 + percentage",
    image: R("venue3", "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=900&auto=format&fit=crop&q=80"),
    tags: ["Mid-week slot only"],
    match: 81,
    why: "Bigger room, bigger fee — but only Tues/Wed open for next 90 days.",
    evidence: [
      "1 PRIOR SHOW · OPENING SLOT, JUL 2024",
      "DREW 410 IN A 600-CAP ROOM",
      "DALE REPLIES IN 26HRS AVG",
      "ROOM IS BIGGER THAN YOUR USUAL TARGET",
    ],
    relationship: {
      priorShows: 1,
      datesHeldHonored: 1,
      datesHeldCancelled: 0,
      bookerResponseHrs: 26,
      bookerName: "Dale Reyes",
      owedToArtist: [],
      owedToVenue: [
        "Settlement disputed once — resolved in your favor, JUL 2024",
      ],
    },
    rentalCost: 0,
    status: "queued",
  },
  {
    id: "v4",
    name: "THE PIT",
    neighborhood: "Gowanus, Brooklyn",
    capacity: 280,
    fee: "$2,100",
    payout: "$1,800 + 80/20 door",
    image: R("venue4", "https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?w=900&auto=format&fit=crop&q=80"),
    tags: ["New room", "Cash bar"],
    match: 74,
    why: "Newer room, owner is a fan. Smaller PA — would need rented subs.",
    evidence: [
      "HOSTED 14 ELECTRONIC SETS THIS MONTH",
      "1.8 MILES FROM YOUR CORE INSTAGRAM DRAW",
      "CAPACITY MATCHES TARGET DRAW (280)",
      "IN-HOUSE D&B AUDIOTECHNIK SOUNDSYSTEM",
    ],
    evidenceSource: "market", // tell the UI this is market data, not relationship
    relationship: {
      priorShows: 0,
      datesHeldHonored: 0,
      datesHeldCancelled: 0,
      bookerResponseHrs: null,
      bookerName: "Jules Ortega (owner)",
      owedToArtist: [],
      owedToVenue: [],
    },
    rentalCost: 480,
    status: "queued",
  },
];

// =================================================================
// BAND / COLLABORATOR SLOTS
// =================================================================
const COLLABORATORS = {
  drums: [
    { id: "d1", name: "MARA BANKS", role: "Live drummer / hybrid", rate: "$650 / show", basedIn: "Bushwick", credits: ["Sudan Archives", "Yves Tumor (live)"], match: 94, why: "Plays hybrid kit (acoustic + SPD-SX), already programmed your tempo map from last set.", avatar: "M", available: true, evidence: ["4 SHOWS TOGETHER · LAST: MAR 2025", "HAS YOUR TEMPO MAP PROGRAMMED", "REPLIES IN 42M AVG", "OWNS HYBRID KIT YOU SPEC\u2019D"] },
    { id: "d2", name: "JONA WEISS", role: "Electronic percussion", rate: "$500 / show", basedIn: "Crown Heights", credits: ["Galcher Lustwerk", "DJ Python"], match: 87, why: "More texture-focused. Slightly under-rate. Has own pads.", avatar: "J", available: true, evidence: ["1 SHOW TOGETHER · JAN 2024", "TEXTURE-FORWARD, OWNS SPD\u2011SX", "$150 UNDER YOUR USUAL DRUM SPEND"] },
    { id: "d3", name: "TEX OWUSU", role: "Drummer", rate: "$700 / show", basedIn: "Greenpoint", credits: ["Standing on the Corner"], match: 79, why: "Improv-heavy. May need a quick rehearsal.", avatar: "T", available: true, evidence: ["NO PRIOR HISTORY WITH YOU", "IMPROV-LEANING · SOTC RHYTHM SECTION", "$50 OVER YOUR USUAL RATE"] },
    { id: "d4", name: "RIO NAKATA", role: "Drums + electronics", rate: "$600 / show", basedIn: "Ridgewood", credits: ["Special Interest", "Yaeji (sit-in)"], match: 71, why: "Touring through dates — confirm conflict first.", avatar: "R", available: false, evidence: ["POSSIBLY TOURING · CHECK DATES", "COVERED FOR YOU LAST MIN, OCT 2024", "DOUBLES ON ELECTRONICS"] },
  ],
  bass: [
    { id: "b1", name: "ELI RAMOS", role: "Bass + synth bass", rate: "$550 / show", basedIn: "Sunset Park", credits: ["Nation of Language", "DJ Sabrina"], match: 92, why: "Plays both upright and Moog Sub37. Reads your sketches well.", avatar: "E", available: true, evidence: ["6 SHOWS TOGETHER · LAST: APR 2026", "OWNS UPRIGHT + MOOG SUB37", "READS YOUR ABLETON SKETCHES"] },
    { id: "b2", name: "POLINA VEER", role: "Synth bass / FX", rate: "$475 / show", basedIn: "Bed-Stuy", credits: ["Eartheater"], match: 84, why: "Pure synth, no acoustic. Strong sound design.", avatar: "P", available: true, evidence: ["NEW — OPENED FOR YOU AT GROUND ZERO", "SYNTH-ONLY · STRONG SOUND DESIGN", "$75 UNDER YOUR USUAL BASS RATE"] },
    { id: "b3", name: "OMAR DJEDI", role: "Electric bass", rate: "$600 / show", basedIn: "Harlem", credits: ["Standing on the Corner", "MIKE"], match: 76, why: "Higher rate, but legendary tone.", avatar: "O", available: true, evidence: ["NO PRIOR HISTORY WITH YOU", "SOTC + MIKE RHYTHM CRED", "$50 OVER YOUR USUAL BASS RATE"] },
    { id: "b4", name: "VENA KIRSCH", role: "Bass + vox", rate: "$525 / show", basedIn: "Astoria", credits: ["Water From Your Eyes"], match: 70, why: "Doubles on harmonies — bonus if you want layered vox.", avatar: "V", available: true, evidence: ["NEW — RECOMMENDED BY ELI", "DOUBLES ON BACKING VOCALS", "PLAYS UPRIGHT + ELECTRIC"] },
  ],
  keys: [
    { id: "k1", name: "NIA THERON", role: "Keys / Rhodes / synths", rate: "$575 / show", basedIn: "Bed-Stuy", credits: ["Yves Tumor", "Helado Negro"], match: 93, why: "Owns Rhodes Mark V + Juno-60. Plays your harmonic language fluently.", avatar: "N", available: true, evidence: ["2 SHOWS TOGETHER · LAST: NOV 2025", "OWNS RHODES MK V + JUNO-60", "PLAYS YOUR HARMONIC LANGUAGE"] },
    { id: "k2", name: "FELIX HOA", role: "Synth specialist", rate: "$525 / show", basedIn: "Ridgewood", credits: ["Eartheater", "Galcher Lustwerk"], match: 86, why: "Pure synth, modular-friendly. Brings own OB-6.", avatar: "F", available: true, evidence: ["1 SHOW TOGETHER · JUL 2024", "BRINGS OWN OB-6", "MODULAR-FRIENDLY"] },
    { id: "k3", name: "SAM ABE", role: "Piano + Wurlitzer", rate: "$625 / show", basedIn: "Greenpoint", credits: ["Adrianne Lenker (live)"], match: 78, why: "More acoustic-focused — great for ballad sections.", avatar: "S", available: true, evidence: ["NO PRIOR HISTORY", "OWNS WURLITZER 200A", "ACOUSTIC-LEANING"] },
    { id: "k4", name: "DYLAN PARK", role: "Keys + electronics", rate: "$550 / show", basedIn: "Bushwick", credits: ["DJ Python", "Loraine James (NYC)"], match: 73, why: "Doubles as MD if you want a band leader.", avatar: "D", available: true, evidence: ["NEW \u2014 RECOMMENDED BY NIA", "DOUBLES AS MD", "OWNS KEYS + ELECTRONICS"] },
  ],
  guitar: [
    { id: "g1", name: "ROMI CASAL", role: "Guitar + textures", rate: "$575 / show", basedIn: "Bushwick", credits: ["Standing on the Corner", "MIKE"], match: 90, why: "Ambient-leaning, pedalboard wizard. Knows your reverb-heavy vibe.", avatar: "R", available: true, evidence: ["2 SHOWS TOGETHER · LAST: JAN 2026", "AMBIENT-LEANING PEDALBOARD", "KNOWS YOUR REVERB STACK"] },
    { id: "g2", name: "AMARI LEE", role: "Lead / rhythm", rate: "$525 / show", basedIn: "Crown Heights", credits: ["L'Rain"], match: 84, why: "Versatile, can hold down rhythm or take leads.", avatar: "A", available: true, evidence: ["NEW \u2014 RECOMMENDED BY ROMI", "VERSATILE LEAD + RHYTHM", "$50 UNDER USUAL GUITAR RATE"] },
    { id: "g3", name: "TOMA VANCE", role: "Baritone + slide", rate: "$600 / show", basedIn: "Bed-Stuy", credits: ["Tomberlin"], match: 77, why: "Distinctive baritone tone. Slightly outside your usual palette.", avatar: "T", available: true, evidence: ["NO PRIOR HISTORY", "BARITONE — OUTSIDE YOUR PALETTE", "SLIDE PLAYER"] },
    { id: "g4", name: "KEN ISHIBASHI", role: "Electric / nylon", rate: "$500 / show", basedIn: "Astoria", credits: ["Yaeji (sit-in)"], match: 70, why: "Lower rate, more rhythm than lead.", avatar: "K", available: true, evidence: ["1 SIT-IN · DEC 2024", "ELECTRIC + NYLON", "RHYTHM-FORWARD"] },
  ],
  vocals: [
    { id: "vx1", name: "ZOE OKOJIE", role: "Lead vocals / featured", rate: "$700 / show", basedIn: "Bed-Stuy", credits: ["Sudan Archives (BV)", "L'Rain"], match: 91, why: "Bright tone cuts through bass-heavy mix. Wrote topline for your last EP.", avatar: "Z", available: true, evidence: ["WROTE TOPLINE FOR YOUR EP", "1 FEATURED VERSE, OCT 2025", "CUTS THROUGH BASS-HEAVY MIX"] },
    { id: "vx2", name: "MOIRA YAN", role: "Vocals + FX", rate: "$575 / show", basedIn: "Ridgewood", credits: ["Eartheater", "AceMo"], match: 83, why: "Heavy processing, great for ambient passages.", avatar: "M", available: true, evidence: ["NO PRIOR HISTORY", "HEAVY FX PROCESSING", "OPENED FOR ACEMO"] },
    { id: "vx3", name: "CALLA WREN", role: "Vocals / spoken word", rate: "$525 / show", basedIn: "Crown Heights", credits: ["Moor Mother (NYC)"], match: 76, why: "Spoken-word leaning. Different vibe — could re-frame a set.", avatar: "C", available: true, evidence: ["NO PRIOR HISTORY", "SPOKEN-WORD-LEANING", "WOULD RE-FRAME THE SET"] },
    { id: "vx4", name: "TYLO BRENT", role: "Vocals / harmonies", rate: "$500 / show", basedIn: "Bushwick", credits: ["Water From Your Eyes"], match: 71, why: "Best as harmony stack, not lead. Lower rate.", avatar: "T", available: true, evidence: ["NEW — STRONG HARMONY STACK", "BEST AS BV NOT LEAD", "LOWER VOCAL RATE"] },
  ],
  sax: [
    { id: "sx1", name: "ISAIAH RYE", role: "Tenor / soprano sax", rate: "$625 / show", basedIn: "Harlem", credits: ["Irreversible Entanglements (NYC)", "Standing on the Corner"], match: 89, why: "Spiritual-jazz tone, knows when to lay back. Two shows w/ you.", avatar: "I", available: true, evidence: ["2 SHOWS TOGETHER · LAST: FEB 2026", "SPIRITUAL-JAZZ TONE", "KNOWS WHEN TO LAY BACK"] },
    { id: "sx2", name: "JADE OYELOLA", role: "Alto sax + flute", rate: "$550 / show", basedIn: "Bed-Stuy", credits: ["Sudan Archives (live)"], match: 82, why: "Doubles on flute — option for textural passages.", avatar: "J", available: true, evidence: ["NO PRIOR HISTORY", "DOUBLES ON FLUTE", "ALTO + FLUTE"] },
    { id: "sx3", name: "OREN MAKO", role: "Baritone sax", rate: "$675 / show", basedIn: "Bushwick", credits: ["Onyx Collective"], match: 74, why: "Heavy low-end horn. Big rate.", avatar: "O", available: true, evidence: ["NO PRIOR HISTORY", "HEAVY LOW-END HORN", "BIG RATE — $675"] },
    { id: "sx4", name: "REMY PRADO", role: "Tenor / clarinet", rate: "$525 / show", basedIn: "Sunset Park", credits: ["Onyx Collective (sit-in)"], match: 68, why: "Lower match but very affordable & punctual.", avatar: "R", available: true, evidence: ["NO PRIOR HISTORY", "TENOR + CLARINET", "VERY PUNCTUAL"] },
  ],
};

// Instrument catalog — order, label, icon
const INSTRUMENT_CATALOG = [
  { id: "drums",  label: "Drums",   icon: "drum",        sub: "Live / hybrid percussion" },
  { id: "bass",   label: "Bass",    icon: "music-2",     sub: "Upright / electric / synth bass" },
  { id: "keys",   label: "Keys",    icon: "piano",       sub: "Rhodes / synth / piano" },
  { id: "guitar", label: "Guitar",  icon: "guitar",      sub: "Lead / rhythm / textures" },
  { id: "vocals", label: "Vocals",  icon: "mic",         sub: "Features / backing / spoken" },
  { id: "sax",    label: "Sax",     icon: "wind",        sub: "Tenor / alto / baritone" },
];

// =================================================================
// MARKETERS
// =================================================================
const MARKETERS = [
  { id: "m1", name: "AFTERHOURS COLLECTIVE", role: "Indie / underground promo", rate: "$800 flat", reach: "42K combined IG / mailing list", match: 95, why: "Booked & promoted your Berghain B-stage night in March. Highest CTR on past flyers.", deliverables: ["3 IG carousels", "Newsletter blast (12K)", "Print run: 250 risograph flyers"], evidence: ["BOOKED YOUR BERGHAIN B-NIGHT, MAR 2025", "HIGHEST CTR ON PAST FLYERS (4.2%)", "REPLIES IN 6HRS AVG"] },
  { id: "m2", name: "DJANGO PR", role: "Boutique music PR", rate: "$1,200 flat", reach: "Tastemaker DMs + press", match: 86, why: "Lower volume, higher prestige. Got you Resident Advisor coverage.", deliverables: ["RA listing", "2 substack mentions", "press tipsheet"], evidence: ["GOT YOU RA COVERAGE, AUG 2024", "TASTEMAKER DM NETWORK", "LOW-VOLUME / HIGH-PRESTIGE"] },
  { id: "m3", name: "NOISEFLOOR", role: "Paid social specialist", rate: "$900 + ad spend", reach: "Targeted IG/TT ads", match: 78, why: "Best for late-stage push (T-7 days). Strong on ad targeting.", deliverables: ["IG/TT paid", "Geo-targeted Brooklyn", "report"], evidence: ["NEW — PAID-SOCIAL SPECIALIST", "STRONG ON GEO-TARGETED ADS", "BEST AT T-7 DAYS"] },
  { id: "m4", name: "FUTURE/PAST", role: "Visual + promo", rate: "$1,000 flat", reach: "20K aesthetic-led audience", match: 73, why: "More visual, less audience-size. Beautiful flyers.", deliverables: ["Custom poster", "IG content pack", "1x reel"], evidence: ["NO PRIOR HISTORY", "VISUAL-LED, SMALLER AUDIENCE", "BEAUTIFUL FLYERS"] },
];

// =================================================================
// BACKLINE / RENTAL OPTIONS
// =================================================================
const RENTALS = [
  { id: "r1", name: "GOTHAM BACKLINE", role: "Full-service rental house", rate: "$680 total", items: ["Modular DI", "extra SM58 ×2", "K&M boom stand"], delivery: "Door-to-door, soundcheck", match: 93, why: "Used them for your last 4 NYC shows. They know your I/O list.", evidence: ["4 RENTALS TOGETHER · LAST: APR 2026", "KNOWS YOUR I/O LIST BY HEART", "DELIVERS TO SOUNDCHECK"] },
  { id: "r2", name: "MAINSTAGE RENTALS", role: "Backline + lights", rate: "$540 total", items: ["DI box", "mics", "stands"], delivery: "Drop-off only, 3pm", match: 81, why: "Cheaper but no engineer hand-off.", evidence: ["1 RENTAL · NOV 2024", "$140 UNDER GOTHAM", "DROP-OFF ONLY, NO ENGINEER"] },
  { id: "r3", name: "ROCKIT GEAR CO", role: "Boutique vintage", rate: "$820 total", items: ["Boutique DI", "vintage SM58 (silver)", "vintage stands"], delivery: "Door-to-door", match: 72, why: "Pricier — vintage gear, unnecessary for this gig.", evidence: ["NO PRIOR HISTORY", "VINTAGE STOCK — PRICEY", "DOOR-TO-DOOR"] },
  { id: "r4", name: "BPM AUDIO", role: "Budget rental", rate: "$420 total", items: ["Generic DI", "SM58 ×2"], delivery: "Pickup only", match: 64, why: "Cheapest, you'd handle pickup yourself.", evidence: ["NO PRIOR HISTORY", "CHEAPEST — PICKUP ONLY", "GENERIC GEAR"] },
];

// =================================================================
// EQUIPMENT MATCHER (for venue card)
// what the room needs vs. what's covered
// =================================================================
const EQUIPMENT_MATCHER = [
  { item: "CDJ-3000 ×2",           source: "owned",  note: "From your inventory" },
  { item: "DJ Mixer (DJM-A9)",     source: "owned",  note: "From your inventory" },
  { item: "Ableton Push 3",        source: "owned",  note: "From your inventory" },
  { item: "Modular synth rig",     source: "owned",  note: "From your inventory" },
  { item: "Funktion-One Res 5 PA", source: "venue",  note: "In-house @ BASEMENT 51" },
  { item: "Booth monitors ×4",     source: "venue",  note: "In-house @ BASEMENT 51" },
  { item: "FOH engineer",          source: "venue",  note: "In-house @ BASEMENT 51" },
  { item: "Smoke + moving heads",  source: "venue",  note: "In-house @ BASEMENT 51" },
  { item: "Modular DI box (stereo)", source: "rented", cost: 45, vendor: "Gotham Backline", note: "Auto-rented — not in your kit" },
  { item: "Extra SM58 (backup)",   source: "rented", cost: 28, vendor: "Gotham Backline", note: "Auto-rented — backup for vocal" },
  { item: "K&M boom stand",        source: "rented", cost: 18, vendor: "Gotham Backline", note: "Auto-rented — silent pick" },
];

// =================================================================
// OUTBOUND DRAFTS — casual, musician-native tone. No CRM language.
// =================================================================
const OUTBOUND_DRAFTS = [
  {
    id: "od1",
    to: "BASEMENT 51 · Aja Mehra",
    subject: "Sat Jun 14 — KAIRO NULL headline?",
    body: `Yo Aja,\n\nLooking to route through Sat Jun 14 if you've got the late slot open. Drew 380 in March (90% cap), expecting similar.\n\nAsking $2,800 guar + 70/30. Bringing live drums + bass + an opener of your pick.\n\nLet me know what terms look like.\n\nKai`,
    sent: true,
    sentAt: "Today 14:02",
  },
  {
    id: "od2",
    to: "MARA BANKS",
    subject: "Jun 14 / BASEMENT 51 / hybrid kit",
    body: `Mara — BASEMENT 51, Jun 14, 1am late slot. Same tempo map as March.\n\n$650 + 30m line check. You good?\n\nKai`,
    sent: true,
    sentAt: "Today 18:22",
  },
  {
    id: "od3",
    to: "ELI RAMOS",
    subject: "Jun 14 bass / BASEMENT 51",
    body: `Eli — Jun 14 BASEMENT 51, 1am. Same set length as the EP show. $550, upright + Moog.\n\nIn?\n\nKai`,
    sent: true,
    sentAt: "Today 19:14",
  },
  {
    id: "od4",
    to: "AFTERHOURS COLLECTIVE",
    subject: "Promo — KAIRO NULL / BASEMENT 51 / Jun 14",
    body: `Hey y'all,\n\nFull push for Jun 14. $800 flat. Riso to print Thu, newsletter T-10, paid IG T-3.\n\nGo?\n\nKai`,
    sent: false,
    sentAt: null,
  },
  {
    id: "od5",
    to: "GOTHAM BACKLINE",
    subject: "Backline — Jun 14 load-in",
    body: `Stereo DI, 2x SM58, K&M boom. 3pm load-in at BASEMENT 51. Same crew as March.\n\nConfirm.\n\nKai`,
    sent: false,
    sentAt: null,
  },
];

// =================================================================
// INBOUND REPLIES — what the venues / collaborators said back
// =================================================================
const INBOUND_REPLIES = [
  { t: "Today 16:41", from: "BASEMENT 51 · Aja Mehra", status: "counter", line: "Down for the 14th. Can do $2,400 guar + 70/30, you go on at 1am." },
  { t: "Today 18:11", from: "BASEMENT 51 · Aja Mehra", status: "counter", line: "Meet in middle — $2,600 guar + 70/30. Final." },
  { t: "Today 18:14", from: "BASEMENT 51 · Aja Mehra", status: "confirmed", line: "Locked. See you the 14th." },
  { t: "Today 19:08", from: "MARA BANKS", status: "confirmed", line: "In. $650, will need 30m line check." },
  { t: "Today 19:55", from: "ELI RAMOS", status: "confirmed", line: "Confirmed. $550. Bringing upright and Moog." },
];

// =================================================================
// COACHING — tactical guardrails surfaced on the confirm screen
// =================================================================
const COACHING = [
  "Aja filters out agency email templates instantly. Keep copy short and direct.",
  "Never use corporate sign-offs like 'Best regards' or 'Sincerely' when messaging independent spaces.",
  "Highlighting your hard data (past ticket sales) yields a 65% faster reply rate here.",
];

// =================================================================
// NEGOTIATION LOG — kept for legacy use; new screens use the above two arrays.
// =================================================================
const NEGOTIATION_LOG = [
  { t: "Today 14:02", actor: "ASSISTANT → BASEMENT 51", line: "Pitched KAIRO NULL for Sat Jun 14, asked for $2,800 + 70/30 door, late slot." },
  { t: "Today 16:41", actor: "BASEMENT 51 → ASSISTANT", line: "\"Down for the 14th. Can do $2,400 guarantee + 70/30, you go on at 1am. Funktion is in.\"" },
  { t: "Today 17:02", actor: "ASSISTANT → BASEMENT 51", line: "Countered to $2,800 guarantee citing March draw of 380. Confirmed late slot." },
  { t: "Today 18:11", actor: "BASEMENT 51 → ASSISTANT", line: "\"Meet in middle — $2,600 guar + 70/30. Final.\"" },
  { t: "Today 18:15", actor: "ASSISTANT → BASEMENT 51", line: "Accepted $2,600 + 70/30. Locked the date. Pulled backups." },
  { t: "Today 18:22", actor: "ASSISTANT → MARA BANKS", line: "Asked if she's free Jun 14 for live drum support at BASEMENT 51." },
  { t: "Today 19:08", actor: "MARA BANKS → ASSISTANT", line: "\"In. $650, will need 30min line check.\"" },
  { t: "Today 19:14", actor: "ASSISTANT → ELI RAMOS", line: "Asked if available Jun 14 for bass support." },
  { t: "Today 19:55", actor: "ELI RAMOS → ASSISTANT", line: "\"Confirmed. $550. Bringing upright and Moog.\"" },
  { t: "Today 20:30", actor: "ASSISTANT → AFTERHOURS COLLECTIVE", line: "Briefed on show. Asked for full promo pack." },
  { t: "Today 21:14", actor: "AFTERHOURS COLLECTIVE → ASSISTANT", line: "\"Locked. $800. Risograph flyer goes to print Thu. Newsletter blast on T-10.\"" },
  { t: "Today 21:30", actor: "ASSISTANT → GOTHAM BACKLINE", line: "Ordered: stereo DI, extra SM58, K&M boom stand. Delivery 3pm load-in." },
];

// =================================================================
// EXPORT to window
// =================================================================
Object.assign(window, {
  ARTIST, OWNED_GEAR, TECH_RIDER, PREFERENCES,
  VENUES, COLLABORATORS, MARKETERS, RENTALS,
  EQUIPMENT_MATCHER, NEGOTIATION_LOG, OUTBOUND_DRAFTS, INBOUND_REPLIES, COACHING, INSTRUMENT_CATALOG,
});
