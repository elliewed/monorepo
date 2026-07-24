// planner-coordination.jsx — per-track sourcing: 1st choice + backups, counters.
const { useState: useStateCoord, useEffect: useEffectCoord } = React;

const PERSON_KINDS = ["catering", "photo", "florals", "music", "officiant", "cake", "beauty"];
function isPersonKind(k) { return PERSON_KINDS.includes(k); }
function defaultMode(kind) { return (kind === "rental" || kind === "stationery" || kind === "cake" || kind === "beauty") ? "parallel" : "sequential"; }

function getPicks(kind) {
  if (window.COLLABORATORS[kind]) return window.COLLABORATORS[kind];
  if (kind === "venue") return window.VENUES.slice(0, 4);
  if (kind === "rental") return window.RENTALS;
  if (kind === "stationery") return window.STATIONERS;
  return [];
}

function kindMeta(kind) {
  const v = (window.VENDOR_CATALOG || []).find((i) => i.id === kind);
  if (v) return { title: v.label, sub: v.sub, icon: v.icon };
  return { venue: { title: "The Venue", sub: "Where you say I do", icon: "building-2" },
    rental: { title: "Rentals", sub: "Tents · tables · linens", icon: "package" },
    stationery: { title: "Stationery", sub: "Invites + signage", icon: "mail" } }[kind] || {};
}

function CoordinationScreen({ kind, onContinue, onBack, stepLabel, onPreviewVenue }) {
  const meta = kindMeta(kind);
  const seq = defaultMode(kind) === "sequential";
  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <Kicker className="mb-3">Coordination · {stepLabel || meta.title}</Kicker>
            <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink">
              {meta.title}. <span className="text-clay italic">Shortlisted.</span>
            </h1>
            <p className="mt-4 max-w-xl text-mute leading-relaxed">Ellie pre-picked your first choice and three backups. {seq ? "Pitched one at a time — your top pick gets an exclusive window before the next fires." : "Pitched in parallel — the first yes locks it in."}</p>
          </div>
          <div className="flex items-center gap-3">
            {onBack && <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>}
            {onContinue && <Btn kind="primary" size="lg" iconRight="arrow-right" onClick={onContinue}>Looks good</Btn>}
          </div>
        </div>
      </header>
      <CoordinationBody kind={kind} onPreviewVenue={onPreviewVenue} />
    </div>
  );
}

function CoordinationBody({ kind, onPreviewVenue }) {
  const allPicks = getPicks(kind);
  const [picks, setPicks] = useStateCoord(allPicks);
  const [statuses, setStatuses] = useStateCoord(() => Object.fromEntries(allPicks.map((p) => [p.id, "drafted"])));
  const [swapKey, setSwapKey] = useStateCoord(0);
  const [mode, setMode] = useStateCoord(defaultMode(kind));
  const [waitHours, setWaitHours] = useStateCoord(() => Object.fromEntries(allPicks.map((p) => [p.id, 48])));

  function handleSwap(idx) { const next = [...picks]; [next[0], next[idx]] = [next[idx], next[0]]; setPicks(next); setSwapKey((k) => k + 1); }
  function setWait(id, h) { setWaitHours((w) => ({ ...w, [id]: Math.max(6, Math.min(168, h)) })); }
  function setStatus(id, s) { setStatuses((m) => ({ ...m, [id]: s })); }

  const primary = picks[0];
  const backups = picks.slice(1, 4);
  const primaryConfirmed = statuses[primary.id] === "confirmed";

  return (
    <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-7" key={swapKey}>
        <div className="swap-in">
          <PrimaryCard kind={kind} pick={primary} status={statuses[primary.id]} setStatus={(s) => setStatus(primary.id, s)}
            waitHours={waitHours[primary.id] || 48} setWaitHours={(h) => setWait(primary.id, h)} mode={mode} onPreviewVenue={onPreviewVenue} />
          <ModeToggle mode={mode} setMode={setMode} recommended={defaultMode(kind)} />
        </div>
      </section>

      <section className="lg:col-span-5">
        <div className="flex items-center justify-between mb-4">
          <div className="font-mono text-[11px] uppercase tracking-wide text-mute">{mode === "sequential" ? "Waterfall · fires on miss" : "Backups · parallel"}</div>
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute">{primaryConfirmed ? "Dropped" : "Queued"}</div>
        </div>
        <div className={`flex flex-col gap-3 transition-opacity duration-500 ${primaryConfirmed ? "opacity-40" : "opacity-100"}`}>
          {backups.map((p, i) => (
            <BackupCard key={p.id} kind={kind} pick={p} idx={i + 2} status={statuses[p.id]} mode={mode}
              fireAfterHours={waitHours[primary.id]} backupIndex={i} onSwap={() => !primaryConfirmed && handleSwap(i + 1)} disabled={primaryConfirmed} />
          ))}
        </div>
      </section>
    </main>
  );
}

function ModeToggle({ mode, setMode, recommended }) {
  return (
    <div className="mt-3 border border-line2 rounded-xl bg-paper p-3 flex items-center justify-between gap-3 flex-wrap">
      <span className="font-mono text-[10px] uppercase tracking-wide text-mute">Outreach order</span>
      <div className="flex items-stretch gap-px bg-line2 rounded-lg overflow-hidden">
        {[{ id: "sequential", label: "Sequential", hint: "venue · vendors" }, { id: "parallel", label: "Parallel", hint: "rentals · invites" }].map((o) => {
          const active = mode === o.id, rec = recommended === o.id;
          return (
            <button key={o.id} onClick={() => setMode(o.id)} className={`px-3 py-1.5 text-left ${active ? "bg-pine text-paper2" : "bg-paper text-mute hover:text-ink"}`}>
              <div className="text-[11px] uppercase tracking-wide font-semibold">{o.label}{rec && <span className={`ml-1 ${active ? "opacity-70" : "text-clay"}`}>★</span>}</div>
              <div className={`text-[9px] uppercase tracking-wide ${active ? "text-paper2/60" : "text-faint"}`}>{o.hint}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PrimaryCard({ kind, pick, status, setStatus, waitHours, setWaitHours, mode, onPreviewVenue }) {
  return (
    <article className="border-2 border-pine rounded-2xl overflow-hidden relative bg-paper">
      <div className="absolute top-0 left-0 bg-pine text-paper2 uppercase tracking-[0.18em] text-[11px] font-semibold px-3 py-1.5 rounded-br-xl z-10">1st choice</div>
      <div className="absolute top-3 right-3 z-10"><StatusPill status={status} /></div>

      {kind === "venue" && <VenuePrimary pick={pick} onPreview={onPreviewVenue} />}
      {isPersonKind(kind) && <PersonPrimary pick={pick} role={kindMeta(kind).title} />}
      {(kind === "rental" || kind === "stationery") && <ListPrimary pick={pick} role={kindMeta(kind).title} />}

      {status === "counter" && <CounterPanel kind={kind} pick={pick} onAccept={() => setStatus("confirmed")} onWalk={() => setStatus("pass")} />}

      {mode === "sequential" && status !== "confirmed" && status !== "pass" && (
        <div className="border-t border-line px-5 py-4 flex items-center justify-between gap-4 flex-wrap bg-paper2">
          <div className="flex items-center gap-3">
            <Icon name="hourglass" size={14} className="text-clay" />
            <span className="font-mono text-[10px] uppercase tracking-wide text-mute">Exclusive window — escalate after</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setWaitHours(waitHours - 12)} className="w-7 h-7 border border-line2 rounded-md hover:border-pine flex items-center justify-center text-ink"><Icon name="minus" size={12} /></button>
            <input type="number" value={waitHours} onChange={(e) => setWaitHours(parseInt(e.target.value || "0", 10))} className="w-14 bg-paper border border-line2 rounded-md text-center font-mono text-sm py-1 text-ink focus:border-pine outline-none" />
            <span className="font-mono text-[11px] uppercase tracking-wide text-mute">hrs</span>
            <button onClick={() => setWaitHours(waitHours + 12)} className="w-7 h-7 border border-line2 rounded-md hover:border-pine flex items-center justify-center text-ink"><Icon name="plus" size={12} /></button>
          </div>
        </div>
      )}

      {(status !== "confirmed" && status !== "pass" && status !== "counter") && (
        <div className="border-t border-line grid grid-cols-3 gap-px bg-line2">
          <button onClick={() => setStatus("counter")} className="bg-paper text-ink hover:bg-paper2 py-3.5 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="git-pull-request-arrow" size={14} className="text-plum" /> Simulate counter</button>
          <button onClick={() => setStatus("hold")} className="bg-paper text-ink hover:bg-paper2 py-3.5 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="pause" size={14} className="text-clay" /> Mark hold</button>
          <button onClick={() => setStatus("confirmed")} className="bg-pine text-paper2 hover:bg-pineDk py-3.5 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="check" size={14} /> Confirm</button>
        </div>
      )}
      {status === "confirmed" && (
        <div className="border-t border-line bg-pine/8 px-5 py-3 flex items-center gap-2"><Icon name="check-check" size={15} className="text-pine" /><span className="text-sm text-pine font-semibold">Locked in — backups dropped.</span></div>
      )}
    </article>
  );
}

function VenuePrimary({ pick, onPreview }) {
  return (
    <>
      <div className="aspect-[16/9] relative">
        <VenueImage src={pick.image} name={pick.name} className="absolute inset-0 w-full h-full" textSize="text-5xl" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent"></div>
        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] text-paper2/80 uppercase tracking-wide">{pick.neighborhood}</div>
            <h2 className="font-display text-4xl lg:text-5xl text-paper2 tracking-tight leading-none mt-1">{pick.name}</h2>
          </div>
          {onPreview && (
            <button onClick={() => onPreview(pick)} className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-paper2 bg-ink/60 hover:bg-pine px-3 py-2 rounded-lg border border-paper2/25"><Icon name="external-link" size={12} /> Venue's view</button>
          )}
        </div>
      </div>
      <div className="p-6 space-y-6">
        <div><Kicker className="mb-2">Why this fits</Kicker><EvidenceStack items={pick.evidence} size="lg" /></div>
        <div className="grid grid-cols-3 gap-px bg-line border-y border-line rounded-lg overflow-hidden">
          <Stat3 k="Capacity" v={pick.capacity} suffix="cap" />
          <Stat3 k="All-in" v={pick.negotiated || pick.fee} accent />
          <Stat3 k="Deposit" v={pick.payout} small />
        </div>
        <div className="flex flex-wrap gap-2">{pick.tags.map((t) => <span key={t} className="px-2.5 py-1 border border-line2 rounded-full text-[11px] uppercase tracking-wide text-mute">{t}</span>)}</div>
        <div>
          <div className="flex items-center justify-between mb-3"><h3 className="text-sm uppercase tracking-[0.18em] text-ink font-semibold">What's included</h3><span className="font-mono text-[10px] uppercase tracking-wide text-mute">vs. your plan</span></div>
          <div className="border border-line2 rounded-xl divide-y divide-line overflow-hidden">{window.INCLUSIONS_MATCHER.map((g, i) => <IncRow key={i} g={g} />)}</div>
          <div className="mt-3 flex items-center justify-between bg-clay/8 border border-clay/25 rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 text-clay"><Icon name="package" size={14} /><span className="font-mono text-[11px] uppercase tracking-wide">Auto-rental subtotal</span></div>
            <div className="font-display text-clay text-xl">$3,150</div>
          </div>
        </div>
        <div className="border-t border-line pt-4"><Kicker className="mb-2">Ellie's note</Kicker><p className="text-sm text-mute leading-relaxed">{pick.why}</p></div>
      </div>
    </>
  );
}

function IncRow({ g }) {
  const meta = { owned: { label: "You have", icon: "check", color: "text-pine" }, venue: { label: "Venue covers", icon: "building-2", color: "text-ink" }, rented: { label: "Auto-rent", icon: "package", color: "text-clay" } }[g.source];
  return (
    <div className="flex items-center gap-4 px-4 py-3 bg-paper">
      <div className={`w-7 h-7 rounded-md flex items-center justify-center border ${g.source === "owned" ? "border-pine" : g.source === "venue" ? "border-line2" : "border-clay/50"}`}><Icon name={meta.icon} size={14} className={meta.color} /></div>
      <div className="flex-1 min-w-0"><div className="text-sm text-ink truncate">{g.item}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute truncate">{g.note}</div></div>
      {g.source === "rented" ? <span className="px-2.5 py-1 bg-clay/12 text-clay font-mono text-[10px] font-semibold rounded-full">+${g.cost}</span> : <span className={`font-mono text-[10px] uppercase tracking-wide ${meta.color}`}>{meta.label}</span>}
    </div>
  );
}

function Stat3({ k, v, suffix, accent, small }) {
  return (
    <div className="bg-paper px-4 py-3"><div className="font-mono text-[10px] text-mute uppercase tracking-wide">{k}</div>
      <div className={`mt-1 ${accent ? "font-display text-pine text-2xl" : small ? "text-ink text-sm font-medium" : "font-display text-ink text-2xl"}`}>{v}{suffix && <span className="text-mute font-mono text-xs ml-1">{suffix}</span>}</div>
    </div>
  );
}

function PersonPrimary({ pick, role }) {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-start gap-5">
        <div className="w-20 h-20 lg:w-24 lg:h-24 bg-pine text-paper2 flex items-center justify-center font-display text-4xl shrink-0 rounded-2xl">{pick.name[0]}</div>
        <div className="flex-1 min-w-0">
          <div className="font-mono text-[11px] text-clay uppercase tracking-wide">{role} · {pick.basedIn}</div>
          <h2 className="font-display text-4xl lg:text-5xl tracking-tight leading-none mt-1 text-ink break-words">{pick.name}</h2>
          <div className="mt-2 text-sm text-mute">{pick.role}</div>
        </div>
      </div>
      <div><Kicker className="mb-2">Why this fits</Kicker><EvidenceStack items={pick.evidence} size="md" /></div>
      <div className="grid grid-cols-2 gap-px bg-line border-y border-line rounded-lg overflow-hidden">
        <Stat3 k="Quote" v={pick.rate} accent />
        <Stat3 k="Availability" v={pick.available ? `Open for ${COUPLE.dateShort}` : "Touring — check"} small />
      </div>
      <div><Kicker className="mb-2">Known for</Kicker><div className="flex flex-wrap gap-2">{pick.credits.map((c) => <span key={c} className="px-3 py-1.5 border border-line2 rounded-full text-[11px] uppercase tracking-wide text-ink">{c}</span>)}</div></div>
      <div className="border-t border-line pt-4"><Kicker className="mb-2">Ellie's note</Kicker><p className="text-sm text-mute leading-relaxed">{pick.why}</p></div>
    </div>
  );
}

function ListPrimary({ pick, role }) {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div><div className="font-mono text-[11px] text-clay uppercase tracking-wide">{role} · {pick.basedIn}</div>
        <h2 className="font-display text-4xl lg:text-5xl tracking-tight leading-none mt-1 text-ink">{pick.name}</h2></div>
      <div><Kicker className="mb-2">Why this fits</Kicker><EvidenceStack items={pick.evidence} size="md" /></div>
      <div className="grid grid-cols-2 gap-px bg-line border-y border-line rounded-lg overflow-hidden"><Stat3 k="Total" v={pick.rate} accent /><Stat3 k="Delivery" v={pick.delivery} small /></div>
      <div><Kicker className="mb-3">In the package</Kicker><ul className="space-y-2">{pick.items.map((it) => <li key={it} className="flex items-center justify-between px-4 py-3 border border-line2 rounded-lg bg-paper"><span className="text-sm text-ink">{it}</span><Icon name="check" size={14} className="text-pine" /></li>)}</ul></div>
      <div className="border-t border-line pt-4"><Kicker className="mb-2">Ellie's note</Kicker><p className="text-sm text-mute leading-relaxed">{pick.why}</p></div>
    </div>
  );
}

function CounterPanel({ kind, pick, onAccept, onWalk }) {
  const [composing, setComposing] = useStateCoord(false);
  const [draft, setDraft] = useStateCoord(`Hi — thanks for the counter. Can we meet at $35,400 all-in if we move the deposit to 30%? Everything else stays. Happy to sign this week.\n\n— Ellie, for ${COUPLE.names}`);
  const ours = kind === "venue" ? { a: "$35,400 all-in", b: "25% deposit", c: "Pavilion comped" } : { a: pick.rate, b: "Standard terms", c: COUPLE.dateShort };
  const theirs = kind === "venue" ? { a: "$35,400 all-in", b: "30% deposit", c: "Pavilion comped" } : { a: pick.rate, b: "50% deposit", c: COUPLE.dateShort };
  return (
    <div className="border-t-2 border-plum/40 bg-plum/[0.04]">
      <div className="px-5 py-3 border-b border-plum/25 flex items-center gap-2"><Icon name="git-merge" size={14} className="text-plum" /><span className="font-mono text-[11px] uppercase tracking-wide text-plum">Counter received — review terms</span></div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-plum/20">
        <div className="bg-paper p-5"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-3">Our ask</div><CRow k="Price" v={ours.a} /><CRow k="Deposit" v={ours.b} /><CRow k="Extras" v={ours.c} /></div>
        <div className="bg-paper p-5"><div className="font-mono text-[10px] uppercase tracking-wide text-plum mb-3">Their counter</div><CRow k="Price" v={theirs.a} /><CRow k="Deposit" v={theirs.b} flagged /><CRow k="Extras" v={theirs.c} /></div>
      </div>
      {composing && (
        <div className="border-t border-plum/25 p-5 bg-paper">
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2">Draft — edit before sending</div>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} className="w-full bg-paper2 border border-line2 rounded-lg px-4 py-3 text-sm text-ink focus:border-plum outline-none resize-none leading-relaxed" />
          <div className="mt-3 flex items-center justify-end gap-2"><Btn kind="bare" onClick={() => setComposing(false)}>Cancel</Btn><Btn kind="primary" size="md" icon="send" onClick={() => setComposing(false)}>Send counter</Btn></div>
        </div>
      )}
      {!composing && (
        <div className="grid grid-cols-3 gap-px bg-plum/20">
          <button onClick={onAccept} className="bg-pine text-paper2 hover:bg-pineDk py-4 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="check" size={14} /> Accept</button>
          <button onClick={() => setComposing(true)} className="bg-paper text-ink hover:bg-paper2 py-4 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="reply" size={14} /> Counter back</button>
          <button onClick={onWalk} className="bg-paper text-mute hover:text-clay py-4 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="x" size={14} /> Walk away</button>
        </div>
      )}
    </div>
  );
}

function CRow({ k, v, flagged }) {
  return <div className="flex items-center justify-between py-2 border-b border-line last:border-b-0"><span className="font-mono text-[10px] uppercase tracking-wide text-mute">{k}</span><span className={`text-sm ${flagged ? "text-plum font-display text-base" : "text-ink"}`}>{v}</span></div>;
}

function BackupCard({ kind, pick, idx, status, mode, fireAfterHours, backupIndex, onSwap, disabled }) {
  const firesInHrs = mode === "sequential" ? (fireAfterHours || 48) * (backupIndex + 1) : null;
  return (
    <article className="border border-line2 rounded-xl hover:border-pine p-4 group relative transition-colors bg-paper">
      <div className="absolute top-0 left-0 bg-line2 text-mute font-mono uppercase tracking-wide text-[10px] px-2 py-0.5 rounded-br-lg rounded-tl-xl">{idx}{ord(idx)}</div>
      <div className="flex items-start gap-3 mt-2">
        {kind === "venue" ? <VenueImage src={pick.image} name={pick.name} className="w-16 h-16 shrink-0 rounded-lg" textSize="text-[9px]" />
          : <div className="w-12 h-12 border border-line2 rounded-lg flex items-center justify-center font-display text-xl text-ink shrink-0">{pick.name[0]}</div>}
        <div className="flex-1 min-w-0">
          <div className="font-display text-lg text-ink leading-tight truncate">{pick.name}</div>
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-0.5 truncate">{kind === "venue" ? `${pick.neighborhood} · ${pick.fee}` : pick.role}</div>
          <div className="mt-1 text-[12px] text-mute truncate">{kind === "venue" ? `Cap ${pick.capacity}` : pick.rate}{kind !== "venue" && (pick.basedIn ? ` · ${pick.basedIn}` : "")}</div>
        </div>
      </div>
      {pick.evidence && pick.evidence[0] && <div className="mt-2 font-mono text-[10px] uppercase tracking-wide text-mute truncate flex items-center gap-1.5"><span className="text-clay">·</span>{pick.evidence[0]}</div>}
      <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
        <StatusPill status={status} />
        {mode === "sequential" && status !== "confirmed" && status !== "pass" && <span className="font-mono text-[10px] uppercase tracking-wide text-mute inline-flex items-center gap-1"><Icon name="clock" size={10} className="text-clay" /> Fires in {Math.round(firesInHrs)}h</span>}
        <button onClick={(e) => { e.stopPropagation(); onSwap(); }} disabled={disabled} className="font-mono text-[10px] uppercase tracking-wide text-mute hover:text-clay flex items-center gap-1.5 disabled:opacity-40"><Icon name="repeat-2" size={12} /> Make 1st</button>
      </div>
    </article>
  );
}

function ord(n) { return ["st", "nd", "rd", "th"][n - 1] || "th"; }

Object.assign(window, { CoordinationScreen, kindMeta, isPersonKind, __CoordBody: CoordinationBody });
