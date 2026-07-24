// STEP 6A — OUTBOUND GATEKEEPER
// Final human-in-the-loop review of every initial pitch the assistant drafted.
// Each pitch renders in a brutalist "IDE window" — JetBrains Mono body on a
// near-ink background with an acid-green frame when focused. Inline editable.

const { useState: useStateGate, useEffect: useEffectGate, useRef: useRefGate } = React;

function GatekeeperScreen({ onBack, onApprove, negotiationMode = "human" }) {
  // Build the full pitch slate. Venue + instruments are sequential; marketer + rental are parallel.
  const initialPitches = React.useMemo(() => buildPitches(), []);
  const [pitches, setPitches] = useStateGate(initialPitches);
  const [activeId, setActiveId] = useStateGate(initialPitches[0]?.id);

  function updateBody(id, body) {
    setPitches((p) => p.map((x) => (x.id === id ? { ...x, body, dirty: x.body !== body || x.dirty } : x)));
  }

  const sequential = pitches.filter((p) => p.kind === "sequential");
  const parallel = pitches.filter((p) => p.kind === "parallel");

  return (
    <div className="min-h-screen pb-32">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3 flex items-center gap-2">
              <Icon name="shield-alert" size={14} /> Pre-flight · Step 06A — Outbound gatekeeper
            </div>
            <h1 className="font-display text-5xl lg:text-7xl leading-[.9] uppercase tracking-tight">
              Final review<br/>
              <span className="text-acid">before transmit</span>.
            </h1>
            <p className="mt-4 max-w-2xl text-mute2">
              Every pitch RIDER drafted is below. Click into any one and rewrite. Nothing sends until you hit the green button. Backups are reserved but stay parked until the sequential waterfall fires.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to confirm</Btn>
          </div>
        </div>
      </header>

      {/* SUMMARY STRIP */}
      <section className="px-6 lg:px-12 py-5 border-b border-line">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-x-6 gap-y-4">
          <Stat k="DRAFTS QUEUED" v={pitches.length} />
          <Stat k="SEQUENTIAL" v={sequential.length} sub="venue · instruments" tone="acid" />
          <Stat k="PARALLEL" v={parallel.length} sub="marketer · rental" />
          <Stat k="EDITS MADE" v={pitches.filter((p) => p.dirty).length} tone="amber" />
          <Stat k="MODE" v={negotiationMode === "auto" ? "FULL AUTO" : "HUMAN CONFIRM"} sub={negotiationMode === "auto" ? "bot routing active" : "awaiting operator"} tone={negotiationMode === "auto" ? "pink" : "white"} small />
        </div>
      </section>

      <main className="px-6 lg:px-12 pt-8 space-y-10">

        {/* SEQUENTIAL block */}
        <Block icon="workflow" title="Sequential waterfall" tone="acid"
          sub="One pitch fires now per track. Backups reserved with 24h launch delay between rungs.">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {sequential.map((p) => (
              <PitchEditor key={p.id} pitch={p} active={activeId === p.id} onFocus={() => setActiveId(p.id)} onChange={(b) => updateBody(p.id, b)} />
            ))}
          </div>
        </Block>

        {/* PARALLEL block */}
        <Block icon="git-branch" title="Parallel queue — gated on venue lock" tone="mute"
          sub="Fires the second the venue hits HOLD or CONFIRMED. Edit copy here either way.">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {parallel.map((p) => (
              <PitchEditor key={p.id} pitch={p} active={activeId === p.id} onFocus={() => setActiveId(p.id)} onChange={(b) => updateBody(p.id, b)} />
            ))}
          </div>
        </Block>

      </main>

      {/* BOTTOM-ANCHORED CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-ink/95 backdrop-blur border-t-2 border-line2 px-6 lg:px-12 py-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">
            <span className="text-white">{pitches.length}</span> drafts ready ·
            <span className={negotiationMode === "auto" ? "text-pink ml-1" : "text-white ml-1"}>{negotiationMode === "auto" ? "FULL AUTO" : "HUMAN CONFIRM"}</span> negotiation mode
          </div>
          <button
            onClick={onApprove}
            className="bg-acid text-ink hover:bg-white py-4 px-8 flex items-center gap-3 transition-colors flash-confirm">
            <Icon name="zap" size={20} />
            <span className="font-display text-xl lg:text-2xl uppercase tracking-tight">Approve all & transmit initial wave</span>
            <Icon name="arrow-right" size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

// =================================================================
// PITCH EDITOR — IDE-styled message editor
// =================================================================
function PitchEditor({ pitch, active, onFocus, onChange }) {
  const taRef = useRefGate(null);
  return (
    <div
      onClick={onFocus}
      className={`border ${active ? "border-acid" : "border-line2"} transition-colors`}
      style={{ background: "#1a1a1a" }}>
      {/* IDE chrome */}
      <div className={`flex items-center justify-between px-3 py-2 border-b ${active ? "border-acid" : "border-line2"}`} style={{ background: "#0E0E0E" }}>
        <div className="flex items-center gap-2 min-w-0">
          {/* Mac-style traffic lights, but rectangular for brutalism */}
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 bg-pink"></div>
            <div className="w-2 h-2 bg-amber"></div>
            <div className="w-2 h-2 bg-acid"></div>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 truncate ml-2">
            <span className="text-acid">~/outbound</span>
            <span className="text-mute">/</span>
            <span className="text-white">{pitch.filename}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {pitch.kind === "sequential" && (
            <span className="font-mono text-[9px] uppercase tracking-wider text-acid border border-acid/40 px-1.5 py-0.5">
              Backups reserved · launch delayed 24h
            </span>
          )}
          {pitch.dirty && (
            <span className="font-mono text-[9px] uppercase tracking-wider text-amber border border-amber/40 px-1.5 py-0.5">EDITED</span>
          )}
          <StatusPill status="drafted" />
        </div>
      </div>

      {/* Subject header */}
      <div className="px-4 py-2 border-b border-line2 flex items-center justify-between gap-3" style={{ background: "#141414" }}>
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">to</div>
          <div className="text-sm text-white truncate">{pitch.to}</div>
        </div>
        <div className="text-right min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">re</div>
          <div className="text-sm text-white truncate">{pitch.subject}</div>
        </div>
      </div>

      {/* Editable body */}
      <div className="relative">
        {/* Line gutter */}
        <div className="absolute left-0 top-0 bottom-0 w-9 border-r border-line2 pt-3 select-none pointer-events-none">
          {pitch.body.split("\n").map((_, i) => (
            <div key={i} className="font-mono text-[10px] text-mute leading-relaxed text-right pr-2">{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={taRef}
          value={pitch.body}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          rows={Math.max(8, pitch.body.split("\n").length + 1)}
          className="w-full bg-transparent pl-12 pr-4 py-3 font-mono text-[12px] text-white leading-relaxed focus:outline-none resize-none"
          spellCheck={false}
        />
      </div>

      {/* Footer */}
      <div className="px-4 py-2 border-t border-line2 flex items-center justify-between gap-3" style={{ background: "#0E0E0E" }}>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">
          <span className="text-acid">{pitch.body.split(/\s+/).filter(Boolean).length}</span> words · <span className="text-acid">{pitch.body.length}</span> chars
        </div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">
          Click anywhere to edit
        </div>
      </div>
    </div>
  );
}

function Block({ icon, title, sub, tone, children }) {
  const toneMap = { acid: "text-acid", amber: "text-amber", mute: "text-mute2", white: "text-white" };
  return (
    <section>
      <div className="flex items-baseline gap-3 mb-2 flex-wrap">
        <Icon name={icon} size={14} className={toneMap[tone] || "text-white"} />
        <h2 className={`font-display text-xl lg:text-2xl uppercase tracking-[0.05em] ${toneMap[tone] || ""}`}>{title}</h2>
      </div>
      {sub && <p className="text-sm text-mute2 mb-4 max-w-3xl">{sub}</p>}
      {children}
    </section>
  );
}

function Stat({ k, v, sub, tone, small }) {
  const t = { acid: "text-acid", pink: "text-pink", amber: "text-amber", white: "text-white" }[tone] || "text-white";
  return (
    <div>
      <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider">{k}</div>
      <div className={`font-display ${small ? "text-base" : "text-2xl lg:text-3xl"} uppercase tracking-tight ${t} leading-none mt-1.5`}>{v}</div>
      {sub && <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-1.5">{sub}</div>}
    </div>
  );
}

// =================================================================
// Build the full pitch slate
// =================================================================
function buildPitches() {
  return [
    // SEQUENTIAL — fire first
    {
      id: "p-venue",
      kind: "sequential",
      filename: "venue.basement-51.eml",
      to: "BASEMENT 51 · Aja Mehra",
      subject: "Sat Jun 14 — KAIRO NULL headline?",
      body: `Yo Aja,\n\nLooking to route through Sat Jun 14 if you've got the late slot open. Drew 380 in March (90% cap), expecting similar.\n\nAsking $2,800 guar + 70/30. Bringing live drums + bass + an opener of your pick.\n\nLet me know what terms look like.\n\nKai`,
      dirty: false,
    },
    {
      id: "p-drums",
      kind: "sequential",
      filename: "drums.mara-banks.eml",
      to: "MARA BANKS",
      subject: "Jun 14 / BASEMENT 51 / hybrid kit",
      body: `Mara — BASEMENT 51, Jun 14, 1am late slot. Same tempo map as March.\n\n$650 + 30m line check. You good?\n\nKai`,
      dirty: false,
    },
    {
      id: "p-bass",
      kind: "sequential",
      filename: "bass.eli-ramos.eml",
      to: "ELI RAMOS",
      subject: "Jun 14 bass / BASEMENT 51",
      body: `Eli — Jun 14 BASEMENT 51, 1am. Same set length as the EP show. $550, upright + Moog.\n\nIn?\n\nKai`,
      dirty: false,
    },

    // PARALLEL — gated, fire on venue lock
    {
      id: "p-marketer",
      kind: "parallel",
      filename: "marketer.afterhours.eml",
      to: "AFTERHOURS COLLECTIVE",
      subject: "Promo — KAIRO NULL / BASEMENT 51 / Jun 14",
      body: `Hey y'all,\n\nFull push for Jun 14. $800 flat. Riso to print Thu, newsletter T-10, paid IG T-3.\n\nGo?\n\nKai`,
      dirty: false,
    },
    {
      id: "p-rental",
      kind: "parallel",
      filename: "rental.gotham.eml",
      to: "GOTHAM BACKLINE",
      subject: "Backline — Jun 14 load-in",
      body: `Stereo DI, 2x SM58, K&M boom. 3pm load-in at BASEMENT 51. Same crew as March.\n\nConfirm.\n\nKai`,
      dirty: false,
    },
  ];
}

window.GatekeeperScreen = GatekeeperScreen;
