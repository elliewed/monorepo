// planner-profile.jsx — couple account: identity, who's handling what, preferences, automation.
const { useState: useStateProfile } = React;

function ProfileScreen({ onBook, negotiationMode, setNegotiationMode }) {
  const [tab, setTab] = useStateProfile("info");
  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-10 border-b border-line">
        <div className="flex items-end justify-between gap-8 flex-wrap">
          <div className="flex items-center gap-6">
            <div className="w-24 h-24 lg:w-28 lg:h-28 bg-pine text-paper2 flex items-center justify-center font-display text-5xl lg:text-6xl rounded-2xl">M</div>
            <div>
              <Kicker className="mb-2">Couple account</Kicker>
              <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink">{COUPLE.names}</h1>
              <div className="mt-3 flex items-center gap-3 flex-wrap text-sm text-mute"><span>{COUPLE.fromCity}</span><span className="text-line2">•</span><span>{COUPLE.region}</span><span className="text-line2">•</span><span>{COUPLE.date}</span></div>
            </div>
          </div>
          <div className="flex items-center gap-8">
            <PStat k="Guests" v={COUPLE.guests} />
            <PStat k="Budget" v={`$${COUPLE.budget/1000}K`} />
            <Btn kind="primary" size="lg" icon="sparkles" iconRight="arrow-right" onClick={onBook}>Back to planning</Btn>
          </div>
        </div>
      </header>

      <nav className="px-6 lg:px-12 border-b border-line sticky top-0 bg-canvas z-10">
        <div className="flex gap-0 overflow-x-auto no-scrollbar">
          {[{ id: "info", label: "Basic info" }, { id: "handling", label: "Who's handling what" }, { id: "prefs", label: "Preferences" }, { id: "automation", label: "Automation" }].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-5 py-4 text-[11px] uppercase tracking-[0.18em] font-semibold border-b-2 -mb-px transition-colors ${tab === t.id ? "border-pine text-ink" : "border-transparent text-mute hover:text-ink"}`}>{t.label}</button>
          ))}
        </div>
      </nav>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {tab === "info" && <BasicInfo />}
        {tab === "handling" && <Handling />}
        {tab === "prefs" && <Prefs />}
        {tab === "automation" && <Automation mode={negotiationMode} setMode={setNegotiationMode} />}
      </main>
    </div>
  );
}

function PStat({ k, v }) { return (<div className="text-right"><div className="font-mono text-[10px] text-mute uppercase tracking-wide">{k}</div><div className="font-display text-3xl text-ink leading-none mt-1">{v}</div></div>); }

function BasicInfo() {
  const fields = [
    { k: "Couple", v: COUPLE.names }, { k: "From", v: COUPLE.fromCity }, { k: "Destination", v: COUPLE.region },
    { k: "Date", v: COUPLE.date }, { k: "Guest count", v: String(COUPLE.guests) }, { k: "The feeling", v: COUPLE.vibe.join(" / ") },
  ];
  return (
    <>
      <section className="lg:col-span-7 space-y-10">
        <div>
          <SectionLabel num="01">Your wedding</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line border border-line rounded-xl overflow-hidden mt-6">
            {fields.map((f) => <div key={f.k} className="bg-paper p-5"><div className="font-mono text-[10px] text-mute uppercase tracking-wide mb-2">{f.k}</div><div className="text-lg text-ink">{f.v}</div></div>)}
          </div>
        </div>
        <div>
          <SectionLabel num="02">How Ellie reaches you</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
            {[{ i: "message-circle", k: "Text", v: "+1 (206) ···· — primary" }, { i: "mail", k: "Email", v: "maya@···" }, { i: "bell", k: "Digest", v: "One a day, never more" }].map((c) => (
              <div key={c.k} className="border border-line2 rounded-xl p-5 bg-paper"><Icon name={c.i} size={18} className="text-pine" /><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-3">{c.k}</div><div className="text-sm text-ink mt-1">{c.v}</div></div>
            ))}
          </div>
        </div>
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="03">Verified by Ellie</SectionLabel>
        <div className="border border-line2 rounded-2xl p-6 bg-paper">
          <div className="flex items-center gap-2 text-pine"><Icon name="badge-check" size={18} /><span className="font-display text-lg tracking-tight">Budget &amp; date confirmed</span></div>
          <p className="mt-3 text-sm text-mute leading-relaxed">${COUPLE.budget.toLocaleString()} CAD all-in for {COUPLE.guests} guests on {COUPLE.date}. Ellie has sourced 7 venues and is negotiating in the Sea-to-Sky corridor.</p>
        </div>
        <div className="bg-pine text-paper2 rounded-2xl p-6"><div className="font-mono text-[10px] uppercase tracking-wide opacity-80 mb-1">Saved so far</div><div className="font-display text-4xl">$1,400</div><div className="text-xs opacity-80 mt-1">negotiated off the Cheakamus catering line</div></div>
      </aside>
    </>
  );
}

function Handling() {
  const [items, setItems] = useStateProfile([
    { id: "h1", k: "Vows & ceremony script", who: "We've got this", self: true },
    { id: "h2", k: "Welcome-bag contents", who: "We've got this", self: true },
    { id: "h3", k: "Wedding playlist requests", who: "We've got this", self: true },
  ]);
  const [adding, setAdding] = useStateProfile(false);
  const [draft, setDraft] = useStateProfile("");
  const add = () => { const n = draft.trim(); if (!n) return; setItems([...items, { id: "h" + Date.now(), k: n, who: "We've got this", self: true }]); setDraft(""); setAdding(false); };
  return (
    <>
      <section className="lg:col-span-8 space-y-5">
        <div><SectionLabel num="01">What you're handling yourselves</SectionLabel><p className="text-sm text-mute mt-3 max-w-md">Anything here is skipped from Ellie's vendor outreach — she won't source or negotiate it.</p></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {items.map((m) => (
            <div key={m.id} className="border border-pine/40 rounded-xl p-4 flex items-center gap-4 group bg-paper">
              <div className="w-11 h-11 rounded-lg bg-pine/10 text-pine flex items-center justify-center shrink-0"><Icon name="check" size={18} /></div>
              <div className="flex-1 min-w-0"><div className="font-display text-lg text-ink truncate">{m.k}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-0.5">{m.who}</div></div>
              <button onClick={() => setItems(items.filter((x) => x.id !== m.id))} className="text-mute hover:text-clay opacity-0 group-hover:opacity-100 transition-opacity"><Icon name="x" size={16} /></button>
            </div>
          ))}
          {adding ? (
            <div className="border border-pine rounded-xl p-4 space-y-3 bg-paper">
              <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="e.g. 'Table-plan design'" className="w-full bg-paper2 border border-line2 rounded-lg px-3 py-2 text-sm text-ink focus:border-pine outline-none" />
              <div className="flex items-center justify-end gap-2"><button onClick={() => { setAdding(false); setDraft(""); }} className="font-mono text-[10px] uppercase tracking-wide text-mute hover:text-ink px-3 py-2">Cancel</button><Btn kind="primary" size="sm" icon="check" onClick={add}>Save</Btn></div>
            </div>
          ) : (
            <button onClick={() => setAdding(true)} className="border-2 border-dashed border-line2 rounded-xl hover:border-pine hover:text-pine text-mute p-4 flex items-center justify-center gap-2 transition-colors min-h-[80px]"><Icon name="plus" size={16} /><span className="font-mono text-[11px] uppercase tracking-wide">Add a DIY item</span></button>
          )}
        </div>
      </section>
      <aside className="lg:col-span-4 space-y-4">
        <SectionLabel num="02">How this is used</SectionLabel>
        <div className="border border-line2 rounded-2xl p-5 space-y-4 text-sm bg-paper">
          <PStep n="01" title="Trim the roster">Anything you're handling is removed from Ellie's outreach list.</PStep>
          <PStep n="02" title="Sharper budget">Self-handled items don't get a vendor quote, so the estimate stays honest.</PStep>
          <PStep n="03" title="Add back any time">Change your mind and Ellie opens a coordination thread on the spot.</PStep>
        </div>
      </aside>
    </>
  );
}
function PStep({ n, title, children }) { return (<div><div className="flex items-baseline gap-2"><span className="font-mono text-[10px] text-clay">[{n}]</span><span className="font-display text-lg text-ink tracking-tight">{title}</span></div><p className="text-mute mt-1 leading-relaxed text-[13px]">{children}</p></div>); }

function Prefs() {
  return (
    <>
      <section className="lg:col-span-7 space-y-6">
        <SectionLabel num="01">Defaults Ellie uses</SectionLabel>
        <div className="border border-line2 rounded-2xl divide-y divide-line overflow-hidden bg-paper">
          <PrefRow k="Budget range" v={window.PREFERENCES.budgetRange} />
          <PrefRow k="Guest count" v={window.PREFERENCES.guestCount} />
          <PrefRow k="Search radius" v={window.PREFERENCES.travelRadius} />
          <PrefRow k="Blackout dates" v={window.PREFERENCES.blackoutDates.join(" · ")} />
        </div>
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="02">Auto-decisions</SectionLabel>
        <div className="space-y-2">
          {[["Accept quotes within ±10% of budget line", true], ["Auto-decline anything over total budget", true], ["Silently book rentals under $200", true], ["Auto-confirm if 1st choice says yes", true], ["Open a thread for any vendor over $5K", true]].map(([label, on]) => (
            <div key={label} className="flex items-center justify-between border border-line2 rounded-xl px-4 py-3 bg-paper"><span className="text-sm text-ink">{label}</span><div className={`w-10 h-5 rounded-full ${on ? "bg-pine" : "bg-line2"} relative`}><div className={`absolute top-0.5 ${on ? "right-0.5" : "left-0.5"} w-4 h-4 rounded-full bg-paper2`}></div></div></div>
          ))}
        </div>
      </aside>
    </>
  );
}
function PrefRow({ k, v }) { return (<div className="flex items-center justify-between px-5 py-4"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{k}</div><div className="text-ink font-display text-lg tracking-tight">{v}</div></div>); }

function Automation({ mode = "human", setMode }) {
  const isAuto = mode === "auto";
  return (
    <>
      <section className="lg:col-span-7 space-y-6">
        <SectionLabel num="01">Negotiation mode</SectionLabel>
        <p className="text-sm text-mute max-w-2xl">Controls how Ellie behaves when a vendor replies, a hold timer expires, or a backup needs to fire. Switch any time — it takes effect on the live board immediately.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line2 border border-line2 rounded-2xl overflow-hidden">
          <ModeCard active={isAuto} onClick={() => setMode && setMode("auto")} title="Full auto" tag="AI pilot" tone="text-plum"
            description="Ellie auto-responds to counters within your budget prefs and advances the waterfall the moment a timer expires."
            bullets={["Auto-accept within budget", "Auto-advance on timeout", "Dispatches on a short countdown"]} />
          <ModeCard active={!isAuto} onClick={() => setMode && setMode("human")} title="Human confirm" tag="Copilot" tone="text-pine"
            description="Ellie pauses on every reply or trigger, drafts a suggested response, and waits for your yes."
            bullets={["Halt on every reply", "Halt on every timer", "Drafts wait until you send"]} />
        </div>
        <div className="border border-line2 rounded-2xl p-5 space-y-3 bg-paper">
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute">Budget guardrails <span className="text-faint">· used in Full auto</span></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3"><Tier k="Total ceiling" v="$48K" /><Tier k="Per-vendor max" v="+10%" /><Tier k="Deposit tolerance" v="≤ 30%" /></div>
        </div>
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="02">Live indicator</SectionLabel>
        <div className="border border-line2 rounded-2xl p-6 space-y-4 bg-paper">
          <div className="flex items-center gap-3">{isAuto ? <><span className="w-2.5 h-2.5 rounded-full bg-plum pulse-dot"></span><span className="font-mono text-[11px] uppercase tracking-[0.18em] text-plum">Bot routing active</span></> : <><span className="w-2.5 h-2.5 rounded-full bg-pine"></span><span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink">Awaiting you</span></>}</div>
          <p className="text-sm text-mute leading-relaxed">This pins to the top of your live board so you always know who's driving — Ellie, or you.</p>
        </div>
        <div className="bg-paper2 border border-line2 rounded-2xl p-5"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2">When in doubt</div><p className="text-sm text-mute leading-relaxed">Human confirm is the safer default for your first conversation with a vendor, or any decision you'd want eyes on before Ellie hits send.</p></div>
      </aside>
    </>
  );
}
function ModeCard({ active, onClick, title, tag, tone, description, bullets }) {
  return (
    <button onClick={onClick} className={`text-left p-6 transition-colors bg-paper ${active ? "ring-2 ring-inset ring-pine" : "hover:bg-paper2"}`}>
      <div className="flex items-baseline justify-between gap-3 mb-1"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{tag}</div>{active && <span className="font-mono text-[10px] uppercase tracking-wide text-pine">★ Active</span>}</div>
      <div className={`font-display text-3xl tracking-tight ${tone}`}>{title}</div>
      <p className="text-sm text-mute leading-relaxed mt-3">{description}</p>
      <ul className="mt-4 space-y-1.5">{bullets.map((b) => <li key={b} className="text-[12px] uppercase tracking-wide text-ink flex items-center gap-2"><Icon name={active ? "check" : "minus"} size={11} className={active ? "text-pine" : "text-faint"} />{b}</li>)}</ul>
    </button>
  );
}
function Tier({ k, v }) { return (<div className="border border-line2 rounded-lg p-3"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{k}</div><div className="font-display text-lg text-ink tracking-tight mt-1">{v}</div></div>); }

window.ProfileScreen = ProfileScreen;
