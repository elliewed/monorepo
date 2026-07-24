// APP — top-level orchestrator + step nav + profile slide-over
const { useState: useStateApp, useEffect: useEffectApp } = React;

const STEPS = [
  { id: "intake",      label: "Brief" },
  { id: "venue",       label: "The Room" },
  { id: "instruments", label: "Instruments" },
  { id: "marketer",    label: "Marketer" },
  { id: "rental",      label: "Backline" },
  { id: "confirm",     label: "Confirm" },
  { id: "gatekeeper",  label: "Gatekeeper" },
  { id: "live",        label: "Live" },
];

function App() {
  const [step, setStep] = useStateApp("intake");
  const [profileOpen, setProfileOpen] = useStateApp(false);
  const [previewVenue, setPreviewVenue] = useStateApp(null);

  // Global automation mode — 'auto' (Full Auto) or 'human' (Human Confirm)
  const [negotiationMode, setNegotiationMode] = useStateApp("human");

  // Instruments selected for the gig — seeded from brief, editable in instruments step.
  const catalog = window.INSTRUMENT_CATALOG || [];
  const [instruments, setInstruments] = useStateApp(() =>
    [catalog.find((c) => c.id === "drums"), catalog.find((c) => c.id === "bass")].filter(Boolean)
  );

  // re-trigger lucide icon scan when step or panel changes
  useEffectApp(() => {
    const t = setTimeout(() => window.lucide && window.lucide.createIcons(), 30);
    return () => clearTimeout(t);
  }, [step, profileOpen, instruments, previewVenue]);

  // scroll to top on step change
  useEffectApp(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [step]);

  // Lock body scroll when profile panel is open
  useEffectApp(() => {
    document.body.style.overflow = profileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [profileOpen]);

  const idx = STEPS.findIndex((s) => s.id === step);
  const prev = STEPS[idx - 1];
  const next = STEPS[idx + 1];

  function goNext() { if (next) setStep(next.id); }
  function goPrev() { if (prev) setStep(prev.id); }

  return (
    <div className="min-h-screen bg-ink text-white">
      <TopNav step={step} setStep={setStep} idx={idx} onProfile={() => setProfileOpen(true)} />

      {/* Screen body */}
      <div className="relative">
        {previewVenue ? (
          <VenuePreviewScreen venue={previewVenue} onBack={() => setPreviewVenue(null)} />
        ) : (
          <>
            {step === "intake"      && <IntakeScreen onContinue={goNext} instruments={instruments} setInstruments={setInstruments} />}
            {step === "venue"       && <CoordinationScreen kind="venue"    onBack={goPrev} onContinue={goNext} stepLabel="The Room" onPreviewVenue={setPreviewVenue} />}
            {step === "instruments" && <InstrumentsScreen instruments={instruments} setInstruments={setInstruments} onBack={goPrev} onContinue={goNext} />}
            {step === "marketer"    && <CoordinationScreen kind="marketer" onBack={goPrev} onContinue={goNext} stepLabel="Marketer" />}
            {step === "rental"      && <CoordinationScreen kind="rental"   onBack={goPrev} onContinue={goNext} stepLabel="Backline" />}
            {step === "confirm"     && <ConfirmScreen onBack={goPrev} onKickoff={goNext} />}
            {step === "gatekeeper"  && <GatekeeperScreen onBack={goPrev} onApprove={goNext} negotiationMode={negotiationMode} />}
            {step === "live"        && <DashboardScreen onBack={goPrev} negotiationMode={negotiationMode} setNegotiationMode={setNegotiationMode} />}
          </>
        )}
      </div>

      <Footer step={step} setStep={setStep} onProfile={() => setProfileOpen(true)} />

      {/* PROFILE SLIDE-OVER */}
      <ProfilePanel
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onBookShow={() => { setProfileOpen(false); setStep("intake"); }}
        negotiationMode={negotiationMode}
        setNegotiationMode={setNegotiationMode}
      />
    </div>
  );
}

function TopNav({ step, setStep, idx, onProfile }) {
  return (
    <header className="sticky top-0 z-30 bg-ink/95 backdrop-blur border-b border-line2">
      {/* TOP STRIP — brand + step count + profile button */}
      <div className="flex items-center justify-between px-6 lg:px-12 py-3 border-b border-line">
        <div className="flex items-center gap-4">
          {/* Brand */}
          <button onClick={() => setStep("intake")} className="flex items-center gap-2 group">
            <div className="w-7 h-7 bg-acid text-ink flex items-center justify-center font-display text-base">R</div>
            <div className="font-display uppercase tracking-tight text-xl group-hover:text-acid transition-colors">RIDER</div>
            <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute2 border border-line2 px-1.5 py-0.5 hidden sm:inline">v0.4 / beta</span>
          </button>
          <span className="text-line2 hidden sm:inline">/</span>
          <span className="font-mono text-[11px] uppercase tracking-wider text-mute2 hidden sm:inline">{ARTIST.stageName} · {ARTIST.city}</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-mute2 hidden md:block">
            <span className="text-white">{(idx + 1).toString().padStart(2, "0")}</span>
            <span className="text-line2"> / </span>
            <span>{STEPS.length.toString().padStart(2, "0")}</span>
            <span className="hidden lg:inline"> — {STEPS[idx]?.label}</span>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <button onClick={() => idx > 0 && setStep(STEPS[idx-1].id)} disabled={idx === 0}
              className="w-8 h-8 border border-line2 hover:border-white disabled:opacity-30 flex items-center justify-center">
              <Icon name="chevron-left" size={14} />
            </button>
            <button onClick={() => idx < STEPS.length - 1 && setStep(STEPS[idx+1].id)} disabled={idx === STEPS.length - 1}
              className="w-8 h-8 border border-line2 hover:border-white disabled:opacity-30 flex items-center justify-center">
              <Icon name="chevron-right" size={14} />
            </button>
          </div>
          {/* PROFILE BUTTON — top-right */}
          <button onClick={onProfile} title="Artist profile" className="flex items-center gap-2 pl-2 border-l border-line2 ml-1 group">
            <div className="hidden sm:block text-right">
              <div className="font-mono text-[9px] uppercase tracking-wider text-mute2 leading-none">Artist</div>
              <div className="font-display text-xs uppercase tracking-wide text-white leading-none mt-1">{ARTIST.stageName.split(" ")[0]}</div>
            </div>
            <div className="w-9 h-9 bg-acid text-ink flex items-center justify-center font-display text-lg group-hover:bg-white transition-colors">{ARTIST.avatar}</div>
          </button>
        </div>
      </div>

      {/* STEP RAIL */}
      <nav className="px-6 lg:px-12 overflow-x-auto no-scrollbar">
        <div className="flex items-stretch gap-0 min-w-max">
          {STEPS.map((s, i) => {
            const active = s.id === step;
            const passed = i < idx;
            return (
              <button
                key={s.id}
                onClick={() => setStep(s.id)}
                className={`flex items-center gap-2 px-4 py-3 border-r border-line transition-colors ${active ? "bg-acid text-ink" : passed ? "text-acid hover:text-white" : "text-mute2 hover:text-white"}`}>
                <span className="font-mono text-[10px] font-bold opacity-70">{(i + 1).toString().padStart(2, "0")}</span>
                <span className="font-display text-[11px] uppercase tracking-[0.18em]">{s.label}</span>
                {passed && !active && <Icon name="check" size={10} />}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}

function Footer({ step, setStep, onProfile }) {
  return (
    <footer className="mt-10 border-t border-line2 px-6 lg:px-12 py-8">
      <div className="flex items-end justify-between flex-wrap gap-6">
        <div>
          <div className="font-display text-3xl lg:text-4xl uppercase tracking-tight leading-none">RIDER</div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute2 mt-2">Booking assistant for working musicians</div>
        </div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 max-w-md leading-relaxed">
          Built for the load-in, not the boardroom. Zero-friction defaults. Parallel outreach. Lock the show, get back to making it.
        </div>
        <div className="flex flex-wrap gap-2">
          {STEPS.slice(0, 5).map((s) => (
            <button key={s.id} onClick={() => setStep(s.id)} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-acid">
              {s.label}
            </button>
          ))}
          <button onClick={onProfile} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-acid">Profile</button>
        </div>
      </div>
    </footer>
  );
}

// =================================================================
// PROFILE PANEL — slide-over from the right (no longer in the step rail)
// =================================================================
function ProfilePanel({ open, onClose, onBookShow, negotiationMode, setNegotiationMode }) {
  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-ink/80 backdrop-blur-sm transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />
      {/* Panel */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 w-full lg:w-[1080px] max-w-full bg-ink border-l-2 border-line2 transition-transform duration-300 ease-out ${open ? "translate-x-0" : "translate-x-full"} overflow-y-auto`}>
        {/* Sticky close header */}
        <div className="sticky top-0 z-10 bg-ink/95 backdrop-blur border-b border-line2 flex items-center justify-between px-6 lg:px-12 py-3">
          <div className="flex items-center gap-3">
            <div className="font-mono text-[10px] text-acid uppercase tracking-[0.22em]">Artist account</div>
            <span className="text-line2">/</span>
            <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{ARTIST.stageName}</div>
          </div>
          <button onClick={onClose} className="flex items-center gap-2 px-3 py-2 border border-line2 hover:border-white text-mute2 hover:text-white font-mono text-[10px] uppercase tracking-wider">
            Close <Icon name="x" size={14} />
          </button>
        </div>
        {/* Body — reuse ProfileScreen */}
        <div className="pb-12">
          <ProfileScreen onContinue={onBookShow} negotiationMode={negotiationMode} setNegotiationMode={setNegotiationMode} />
        </div>
      </aside>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
