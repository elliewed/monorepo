// COORDINATION SCREEN — sequential outreach by default for venues + instruments,
// parallel for marketer + rental. Cards now show evidence stacks instead of
// numeric match scores. Counter status expands a side-by-side bargaining view.

const { useState: useStateCoord, useEffect: useEffectCoord } = React;

const INSTRUMENT_KINDS = ["drums", "bass", "keys", "guitar", "vocals", "sax"];
function isInstrumentKind(k) { return INSTRUMENT_KINDS.includes(k); }
function defaultMode(kind) {
  // Spec: sequential default for venue + instruments; parallel for rentals + marketer.
  if (kind === "rental" || kind === "marketer") return "parallel";
  return "sequential";
}

function getPicks(kind) {
  if (COLLABORATORS[kind]) return COLLABORATORS[kind];
  switch (kind) {
    case "venue":    return VENUES.slice(0, 4);
    case "marketer": return MARKETERS;
    case "rental":   return RENTALS;
    default:         return [];
  }
}

function kindMeta(kind) {
  const inst = (window.INSTRUMENT_CATALOG || []).find((i) => i.id === kind);
  if (inst) return { title: inst.label, sub: inst.sub, step: "—", icon: inst.icon, priceLabel: "Rate / show" };
  return {
    venue:    { title: "The Room",        sub: "Where the show happens",       step: "02", icon: "building", priceLabel: "Fee + door" },
    marketer: { title: "Marketer",        sub: "Promo + press push",           step: "04", icon: "megaphone",priceLabel: "Flat rate" },
    rental:   { title: "Backline Rental", sub: "Modular DI + extras",          step: "05", icon: "package",  priceLabel: "Total" },
  }[kind] || {};
}

function CoordinationScreen({ kind, onContinue, onBack, liveMode = false, stepLabel, onPreviewVenue }) {
  const meta = kindMeta(kind);
  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">Coordination · {stepLabel || meta.title}</div>
            <h1 className="font-display text-5xl lg:text-7xl leading-[.9] uppercase tracking-tight flex items-baseline gap-5 flex-wrap">
              <span>{meta.title}.</span>
              <span className="text-acid">Picked.</span>
            </h1>
            <p className="mt-4 max-w-xl text-mute2">RIDER pre-selected your 1st choice and 3 backups. {kind === "venue" || isInstrumentKind(kind) ? "Pitched sequentially — first choice gets an exclusive window before the next backup fires." : "Pitched in parallel — first yes locks the slot."}</p>
          </div>
          <div className="flex items-center gap-3">
            {onBack && <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>}
            {onContinue && <Btn kind="primary" size="lg" iconRight="arrow-right" onClick={onContinue}>Looks good →</Btn>}
          </div>
        </div>
      </header>

      <CoordinationBody kind={kind} liveMode={liveMode} onPreviewVenue={onPreviewVenue} />
    </div>
  );
}

// =================================================================
// COORDINATION BODY — picks grid (1st choice + backups waterfall)
// =================================================================
function CoordinationBody({ kind, liveMode = false, onPreviewVenue }) {
  const allPicks = getPicks(kind);
  const [picks, setPicks] = useStateCoord(allPicks);
  const [statuses, setStatuses] = useStateCoord(() => Object.fromEntries(allPicks.map((p) => [p.id, "drafted"])));
  const [swapKey, setSwapKey] = useStateCoord(0);
  const [mode, setMode] = useStateCoord(defaultMode(kind));
  // Hours to wait per backup before escalating (per-pick state)
  const [waitHours, setWaitHours] = useStateCoord(() => Object.fromEntries(allPicks.map((p, i) => [p.id, i === 0 ? 24 : 24])));

  function handleSwap(idx) {
    const next = [...picks];
    [next[0], next[idx]] = [next[idx], next[0]];
    setPicks(next);
    setSwapKey((k) => k + 1);
  }

  function setWait(id, h) {
    setWaitHours((w) => ({ ...w, [id]: Math.max(1, Math.min(168, h)) }));
  }

  function setStatus(id, s) {
    setStatuses((m) => ({ ...m, [id]: s }));
  }

  // LIVE simulation
  useEffectCoord(() => {
    if (!liveMode) return;
    const timers = [];
    timers.push(setTimeout(() => setStatus(picks[0].id, "sent"), 400));
    if (mode === "parallel") {
      picks.slice(1).forEach((p, i) => {
        timers.push(setTimeout(() => setStatus(p.id, "sent"), 700 + i * 300));
      });
    }
    timers.push(setTimeout(() => setStatus(picks[0].id, "hold"), 2500));
    timers.push(setTimeout(() => setStatus(picks[0].id, "confirmed"), 4800));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line
  }, [liveMode, mode]);

  const primary = picks[0];
  const backups = picks.slice(1, 4);
  const primaryConfirmed = statuses[primary.id] === "confirmed";

  return (
    <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* LEFT — 1st CHOICE */}
      <section className="lg:col-span-7" key={swapKey}>
        <div className="swap-in">
          <PrimaryCard
            kind={kind}
            pick={primary}
            status={statuses[primary.id]}
            setStatus={(s) => setStatus(primary.id, s)}
            waitHours={waitHours[primary.id] || 24}
            setWaitHours={(h) => setWait(primary.id, h)}
            mode={mode}
            liveMode={liveMode}
            onPreviewVenue={onPreviewVenue}
          />
          {/* MODE TOGGLE — sits under primary card */}
          <ModeToggle kind={kind} mode={mode} setMode={setMode} />
        </div>
      </section>

      {/* RIGHT — backups waterfall */}
      <section className="lg:col-span-5">
        <div className="hidden lg:flex items-center justify-between mb-4">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-mute2">
            {mode === "sequential" ? "Waterfall · fires on miss" : "Backups · parallel"}
          </div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{primaryConfirmed ? "DROPPED" : "QUEUED"}</div>
        </div>
        <div className={`hidden lg:flex flex-col gap-3 transition-opacity duration-500 ${primaryConfirmed ? "opacity-40" : "opacity-100"}`}>
          {backups.map((p, i) => (
            <BackupCard
              key={p.id}
              kind={kind}
              pick={p}
              idx={i + 2}
              status={statuses[p.id]}
              mode={mode}
              fireAfterHours={waitHours[primary.id]}
              backupIndex={i}
              onSwap={() => !primaryConfirmed && handleSwap(i + 1)}
              disabled={primaryConfirmed}
            />
          ))}
        </div>

        {/* Mobile carousel */}
        <div className="lg:hidden -mx-6">
          <div className="px-6 mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-mute2">{mode === "sequential" ? "Waterfall" : "Backups"}</div>
          <div className={`overflow-x-auto no-scrollbar transition-opacity duration-500 ${primaryConfirmed ? "opacity-40" : "opacity-100"}`}>
            <div className="flex gap-3 px-6 pb-3">
              {backups.map((p, i) => (
                <div key={p.id} className="min-w-[78%] snap-start">
                  <BackupCard
                    kind={kind}
                    pick={p}
                    idx={i + 2}
                    status={statuses[p.id]}
                    mode={mode}
                    fireAfterHours={waitHours[primary.id]}
                    backupIndex={i}
                    onSwap={() => !primaryConfirmed && handleSwap(i + 1)}
                    disabled={primaryConfirmed}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

// =================================================================
// MODE TOGGLE
// =================================================================
function ModeToggle({ kind, mode, setMode }) {
  const recommended = defaultMode(kind);
  const isInstr = isInstrumentKind(kind) || kind === "venue";
  return (
    <div className="mt-3 border-2 border-line2 p-3 flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">Outreach order</span>
      </div>
      <div className="flex items-stretch gap-px bg-line2">
        {[
          { id: "sequential", label: "Sequential", hint: "venues, bands" },
          { id: "parallel",   label: "Parallel",   hint: "rentals, marketer" },
        ].map((o) => {
          const active = mode === o.id;
          const rec = recommended === o.id;
          return (
            <button
              key={o.id}
              onClick={() => setMode(o.id)}
              className={`px-3 py-1.5 text-left ${active ? "bg-acid text-ink" : "bg-ink text-mute2 hover:text-white"}`}>
              <div className="font-mono text-[10px] uppercase tracking-wider font-bold">
                {o.label}
                {rec && <span className={`ml-1 ${active ? "opacity-70" : "text-acid"}`}>★</span>}
              </div>
              <div className={`font-mono text-[9px] uppercase tracking-wider ${active ? "text-ink/60" : "text-mute"}`}>{o.hint}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// =================================================================
// PRIMARY CARD
// =================================================================
function PrimaryCard({ kind, pick, status, setStatus, waitHours, setWaitHours, mode, liveMode, onPreviewVenue }) {
  return (
    <article className="border-2 border-acid relative">
      <div className="absolute -top-px left-0 bg-acid text-ink font-display uppercase tracking-[0.22em] text-[11px] px-3 py-1.5">1st Choice</div>
      <div className="absolute top-3 right-3 z-10">
        <StatusPill status={status} flashing={status === "confirmed" && liveMode} />
      </div>

      {kind === "venue" && <VenuePrimary pick={pick} onPreview={onPreviewVenue} />}
      {(isInstrumentKind(kind)) && <PersonPrimary pick={pick} role={kindMeta(kind).title} />}
      {kind === "marketer" && <MarketerPrimary pick={pick} />}
      {kind === "rental" && <RentalPrimary pick={pick} />}

      {/* COUNTER PANEL — expands when status = counter */}
      {status === "counter" && <CounterPanel kind={kind} pick={pick} onAccept={() => setStatus("confirmed")} onWalk={() => setStatus("pass")} />}

      {/* SEQUENTIAL CONTROLS */}
      {mode === "sequential" && status !== "confirmed" && status !== "pass" && (
        <div className="border-t-2 border-line2 px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Icon name="hourglass" size={14} className="text-acid" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">Exclusive window — escalate after</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setWaitHours(waitHours - 6)} className="w-7 h-7 border border-line2 hover:border-white flex items-center justify-center text-white">
              <Icon name="minus" size={12} />
            </button>
            <input
              type="number"
              value={waitHours}
              onChange={(e) => setWaitHours(parseInt(e.target.value || "0", 10))}
              className="w-14 bg-transparent border border-line2 text-center font-mono text-sm py-1 text-white focus:border-acid outline-none"
            />
            <span className="font-mono text-[11px] uppercase tracking-wider text-mute2">hours</span>
            <button onClick={() => setWaitHours(waitHours + 6)} className="w-7 h-7 border border-line2 hover:border-white flex items-center justify-center text-white">
              <Icon name="plus" size={12} />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

// ---- VENUE primary ----
function VenuePrimary({ pick, onPreview }) {
  return (
    <>
      <div className="aspect-[16/9] relative">
        <VenueImage src={pick.image} name={pick.name} className="absolute inset-0 w-full h-full" textSize="text-5xl" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent"></div>
        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-wider">{pick.neighborhood}</div>
            <h2 className="font-display text-4xl lg:text-5xl uppercase tracking-tight leading-none mt-1">{pick.name}</h2>
          </div>
          {onPreview && (
            <button onClick={() => onPreview(pick)}
              className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-white bg-ink/70 hover:bg-acid hover:text-ink px-3 py-2 border border-white/30">
              <Icon name="external-link" size={12} /> Preview venue's view
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* EVIDENCE STACK — replaces match score */}
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-2">Why this fits</div>
          <EvidenceStack items={pick.evidence} size="lg" />
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-px bg-line border-t border-b border-line">
          <Stat3 k="Capacity" v={pick.capacity} suffix="cap" />
          <Stat3 k="Headline fee" v={pick.fee} accent />
          <Stat3 k="Payout split" v={pick.payout} small />
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          {pick.tags.map((t) => (
            <span key={t} className="px-2.5 py-1 border border-line2 font-mono text-[10px] uppercase tracking-wider text-mute2">{t}</span>
          ))}
        </div>

        {/* EQUIPMENT MATCHER */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm uppercase tracking-[0.22em] text-white">Gear matcher</h3>
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">vs. your kit</span>
          </div>
          <div className="border border-line2 divide-y divide-line">
            {EQUIPMENT_MATCHER.map((g, i) => (
              <EqRow key={i} g={g} />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between bg-amber/10 border border-amber/30 px-4 py-3">
            <div className="flex items-center gap-2 text-amber">
              <Icon name="alert-triangle" size={14} />
              <span className="font-mono text-[11px] uppercase tracking-wider">Auto-rentals subtotal</span>
            </div>
            <div className="font-display text-amber text-xl">$91</div>
          </div>
        </div>

        {/* Booker context — was the why paragraph */}
        <div className="border-t border-line pt-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Booker context</div>
          <p className="text-sm text-mute2 leading-relaxed">{pick.why}</p>
        </div>
      </div>
    </>
  );
}

function EqRow({ g }) {
  const meta = {
    owned:  { label: "OWNED",     icon: "check",          color: "text-acid" },
    venue:  { label: "IN-HOUSE",  icon: "building",       color: "text-white" },
    rented: { label: "AUTO-RENT", icon: "alert-triangle", color: "text-amber" },
  }[g.source];
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className={`w-7 h-7 flex items-center justify-center border ${g.source === "owned" ? "border-acid" : g.source === "venue" ? "border-line2" : "border-amber/50"}`}>
        <Icon name={meta.icon} size={14} className={meta.color} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm text-white truncate">{g.item}</div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 truncate">{g.note}</div>
      </div>
      <div className="text-right">
        {g.source === "rented" ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber/15 text-amber font-mono text-[10px] font-bold uppercase tracking-wider">+${g.cost}</span>
        ) : (
          <span className={`font-mono text-[10px] uppercase tracking-wider ${meta.color}`}>{meta.label}</span>
        )}
      </div>
    </div>
  );
}

function Stat3({ k, v, suffix, accent, small }) {
  return (
    <div className="bg-ink px-4 py-3">
      <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider">{k}</div>
      <div className={`mt-1 ${accent ? "font-display text-acid text-2xl" : small ? "text-white text-sm" : "font-display text-white text-2xl"} uppercase`}>
        {v}{suffix && <span className="text-mute2 font-mono text-xs ml-1">{suffix}</span>}
      </div>
    </div>
  );
}

// ---- PERSON primary ----
function PersonPrimary({ pick, role }) {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-start gap-5">
        <div className="w-24 h-24 lg:w-28 lg:h-28 bg-acid text-ink flex items-center justify-center font-display text-5xl shrink-0">{pick.avatar}</div>
        <div className="flex-1 min-w-0">
          <div className="font-mono text-[11px] text-acid uppercase tracking-wider">{role} · {pick.basedIn}</div>
          <h2 className="font-display text-4xl lg:text-5xl uppercase tracking-tight leading-none mt-1 break-words">{pick.name}</h2>
          <div className="mt-3 text-sm text-mute2">{pick.role}</div>
        </div>
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-2">Why this fits</div>
        <EvidenceStack items={pick.evidence} size="md" />
      </div>

      <div className="grid grid-cols-2 gap-px bg-line border-t border-b border-line">
        <Stat3 k="Rate" v={pick.rate} accent />
        <Stat3 k="Availability" v={pick.available ? "Confirmed for Jun 14" : "Touring – check"} small />
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Recent credits</div>
        <div className="flex flex-wrap gap-2">
          {pick.credits.map((c) => (
            <span key={c} className="px-3 py-1.5 border border-line2 font-mono text-[11px] uppercase tracking-wider text-white">{c}</span>
          ))}
        </div>
      </div>

      <div className="border-t border-line pt-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Notes</div>
        <p className="text-sm text-mute2 leading-relaxed">{pick.why}</p>
      </div>
    </div>
  );
}

// ---- MARKETER primary ----
function MarketerPrimary({ pick }) {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <div className="font-mono text-[11px] text-acid uppercase tracking-wider">Marketer · {pick.role}</div>
        <h2 className="font-display text-4xl lg:text-5xl uppercase tracking-tight leading-none mt-1">{pick.name}</h2>
        <div className="mt-3 text-sm text-mute2">{pick.reach}</div>
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-2">Why this fits</div>
        <EvidenceStack items={pick.evidence} size="md" />
      </div>

      <div className="grid grid-cols-2 gap-px bg-line border-y border-line">
        <Stat3 k="Cost" v={pick.rate} accent />
        <Stat3 k="Reach" v={pick.reach.split(" ").slice(0,2).join(" ")} small />
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-3">What's in the package</div>
        <ul className="space-y-2">
          {pick.deliverables.map((d) => (
            <li key={d} className="flex items-center gap-3 px-4 py-3 border border-line2">
              <Icon name="check" size={14} className="text-acid shrink-0" />
              <span className="text-sm text-white">{d}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-line pt-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Notes</div>
        <p className="text-sm text-mute2 leading-relaxed">{pick.why}</p>
      </div>
    </div>
  );
}

// ---- RENTAL primary ----
function RentalPrimary({ pick }) {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <div className="font-mono text-[11px] text-acid uppercase tracking-wider">Rental house · {pick.role}</div>
        <h2 className="font-display text-4xl lg:text-5xl uppercase tracking-tight leading-none mt-1">{pick.name}</h2>
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-2">Why this fits</div>
        <EvidenceStack items={pick.evidence} size="md" />
      </div>

      <div className="grid grid-cols-2 gap-px bg-line border-y border-line">
        <Stat3 k="Total" v={pick.rate} accent />
        <Stat3 k="Delivery" v={pick.delivery} small />
      </div>

      <div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-3">Items in the rental</div>
        <ul className="space-y-2">
          {pick.items.map((it) => (
            <li key={it} className="flex items-center justify-between px-4 py-3 border border-line2">
              <span className="text-sm text-white">{it}</span>
              <Icon name="package" size={14} className="text-mute2" />
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-line pt-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Notes</div>
        <p className="text-sm text-mute2 leading-relaxed">{pick.why}</p>
      </div>
    </div>
  );
}

// =================================================================
// COUNTER PANEL — side-by-side original vs counter + 3 actions
// =================================================================
function CounterPanel({ kind, pick, onAccept, onWalk }) {
  const [draft, setDraft] = useStateCoord(`Hi — appreciate the counter. Can we land at $2,700 guarantee + 70/30? Drew 380 in March, same set length. Confirming the late slot either way.\n\n— RIDER for KAIRO NULL`);
  const [composing, setComposing] = useStateCoord(false);

  // Demo "original ask" vs "their counter"
  const ours = { fee: "$2,800", split: "70/30", slot: "1am late" };
  const theirs = kind === "venue"
    ? { fee: "$2,400", split: "70/30", slot: "1am late" }
    : { fee: pick.rate, split: "—", slot: "TBD" };

  return (
    <div className="border-t-2 border-fuchsia-500/40 bg-fuchsia-500/[0.04]">
      <div className="px-5 py-3 border-b border-fuchsia-500/30 flex items-center gap-2">
        <Icon name="git-merge" size={14} className="text-fuchsia-400" />
        <span className="font-mono text-[11px] uppercase tracking-wider text-fuchsia-400">Counter received — review terms</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-fuchsia-500/30">
        <div className="bg-ink p-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-3">Our ask</div>
          <CounterRow k="Fee" v={ours.fee} />
          <CounterRow k="Door split" v={ours.split} />
          <CounterRow k="Slot" v={ours.slot} />
        </div>
        <div className="bg-ink p-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-fuchsia-400 mb-3">Their counter</div>
          <CounterRow k="Fee" v={theirs.fee} flagged />
          <CounterRow k="Door split" v={theirs.split} />
          <CounterRow k="Slot" v={theirs.slot} />
        </div>
      </div>

      {/* Counter compose */}
      {composing && (
        <div className="border-t border-fuchsia-500/30 p-5 bg-ink">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Draft — edit before sending</div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            className="w-full bg-transparent border-2 border-line2 px-4 py-3 font-mono text-sm text-white focus:border-fuchsia-400 outline-none resize-none"
          />
          <div className="mt-3 flex items-center justify-end gap-2">
            <Btn kind="bare" onClick={() => setComposing(false)}>Cancel</Btn>
            <Btn kind="primary" size="md" icon="send" onClick={() => setComposing(false)}>Send counter</Btn>
          </div>
        </div>
      )}

      {!composing && (
        <div className="grid grid-cols-3 gap-px bg-fuchsia-500/30">
          <button onClick={onAccept} className="bg-acid text-ink hover:bg-white py-4 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2">
            <Icon name="check" size={14} /> Accept
          </button>
          <button onClick={() => setComposing(true)} className="bg-ink text-white hover:bg-line2 py-4 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2">
            <Icon name="reply" size={14} /> Counter back
          </button>
          <button onClick={onWalk} className="bg-ink text-mute2 hover:bg-line2 hover:text-pink py-4 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2">
            <Icon name="x" size={14} /> Walk away
          </button>
        </div>
      )}
    </div>
  );
}

function CounterRow({ k, v, flagged }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-line last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</span>
      <span className={`text-sm ${flagged ? "text-fuchsia-400 font-display uppercase" : "text-white"}`}>{v}</span>
    </div>
  );
}

// =================================================================
// BACKUP CARD — waterfall variant when sequential
// =================================================================
function BackupCard({ kind, pick, idx, status, mode, fireAfterHours, backupIndex, onSwap, disabled }) {
  // Compute fire time for sequential waterfall
  const firesInHrs = mode === "sequential" ? (fireAfterHours || 24) * (backupIndex + 1) : null;
  const fireAt = firesInHrs ? Date.now() + firesInHrs * 3600 * 1000 : null;

  return (
    <article className={`border-2 border-line2 hover:border-white p-4 group relative transition-colors`}>
      <div className="absolute -top-px left-0 bg-line2 text-mute2 font-mono uppercase tracking-wider text-[10px] px-2 py-0.5">{idx}{ord(idx)}</div>
      <div className="flex items-start gap-3 mt-2">
        {/* avatar / thumb */}
        {kind === "venue" ? (
          <VenueImage src={pick.image} name={pick.name} className="w-16 h-16 shrink-0" textSize="text-[10px]" />
        ) : (
          <div className="w-12 h-12 border border-line2 flex items-center justify-center font-display text-xl text-white shrink-0">
            {pick.avatar || pick.name[0]}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="font-display uppercase tracking-tight text-white leading-tight truncate text-base">{pick.name}</div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-0.5 truncate">
            {kind === "venue" ? `${pick.neighborhood} · ${pick.fee}` : kind === "marketer" ? pick.role : pick.role || pick.basedIn}
          </div>
          <div className="mt-1 text-[12px] text-mute2 truncate">
            {kind === "venue" ? `Cap ${pick.capacity} · +$${pick.rentalCost} rentals` :
              kind === "marketer" ? pick.rate :
              kind === "rental" ? `${pick.rate} · ${pick.items.length} items` :
              pick.rate}
          </div>
        </div>
      </div>

      {/* Mini evidence strip (1 line) */}
      {pick.evidence && pick.evidence[0] && (
        <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-mute2 truncate flex items-center gap-1.5">
          <span className="text-acid">·</span>
          {pick.evidence[0]}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
        <StatusPill status={status} />
        {mode === "sequential" && status !== "confirmed" && status !== "pass" && fireAt && (
          <span className="font-mono text-[10px] uppercase tracking-wider text-mute2 inline-flex items-center gap-1">
            <Icon name="clock" size={10} className="text-amber" />
            Fires in <Countdown until={fireAt} />
          </span>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onSwap(); }}
          disabled={disabled}
          className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-acid flex items-center gap-1.5 disabled:opacity-40 disabled:hover:text-mute2">
          <Icon name="repeat-2" size={12} /> Swap to 1st
        </button>
      </div>
    </article>
  );
}

function ord(n) {
  return ["st","nd","rd","th"][n-1] || "th";
}

window.CoordinationScreen = CoordinationScreen;
window.CoordinationBody = CoordinationBody;
window.kindMeta = kindMeta;
window.isInstrumentKind = isInstrumentKind;
