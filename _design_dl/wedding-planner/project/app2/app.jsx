// planner-app.jsx — orchestrator: step rail, tabbed coordination, profile slide-over.
const { useState: useStateApp, useEffect: useEffectApp, useMemo: useMemoApp } = React;

const STEPS = [
  { id: "brief",   label: "Brief" },
  { id: "venue",   label: "Venue" },
  { id: "vendors", label: "Vendors" },
  { id: "styling", label: "Styling" },
  { id: "confirm", label: "Confirm" },
  { id: "review",  label: "Review" },
  { id: "live",    label: "Live" },
];

function App() {
  const [step, setStep] = useStateApp("brief");
  const [profileOpen, setProfileOpen] = useStateApp(false);
  const [previewVenue, setPreviewVenue] = useStateApp(null);
  const [negotiationMode, setNegotiationMode] = useStateApp("human");
  const cat = window.VENDOR_CATALOG || [];
  const [vendors, setVendors] = useStateApp(() => cat.filter((c) => ["catering", "photo", "florals", "music", "officiant"].includes(c.id)));

  useEffectApp(() => { const t = setTimeout(() => window.lucide && window.lucide.createIcons(), 30); return () => clearTimeout(t); }, [step, profileOpen, previewVenue, vendors]);
  useEffectApp(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [step]);
  useEffectApp(() => { document.body.style.overflow = profileOpen ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [profileOpen]);

  const idx = STEPS.findIndex((s) => s.id === step);
  const next = STEPS[idx + 1], prev = STEPS[idx - 1];
  const goNext = () => next && setStep(next.id);
  const goPrev = () => prev && setStep(prev.id);

  // tracks for tabbed coordination
  const vendorKinds = vendors.filter((v) => window.isPersonKind(v.id)).map((v) => v.id);
  const stylingKinds = ["rental", "stationery"].concat(vendors.filter((v) => ["cake", "beauty"].includes(v.id)).map((v) => v.id));

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav step={step} setStep={setStep} idx={idx} onProfile={() => setProfileOpen(true)} />

      <div className="relative">
        {previewVenue ? (
          <VenuePreview venue={previewVenue} onBack={() => setPreviewVenue(null)} />
        ) : (
          <>
            {step === "brief"   && <IntakeScreen onContinue={goNext} vendors={vendors} setVendors={setVendors} />}
            {step === "venue"   && <CoordinationScreen kind="venue" stepLabel="The Venue" onBack={goPrev} onContinue={goNext} onPreviewVenue={setPreviewVenue} />}
            {step === "vendors" && <TabbedCoordination title="Vendors" kinds={vendorKinds} onBack={goPrev} onContinue={goNext} />}
            {step === "styling" && <TabbedCoordination title="Styling & rentals" kinds={stylingKinds} onBack={goPrev} onContinue={goNext} />}
            {step === "confirm" && <ConfirmScreen onBack={goPrev} onKickoff={goNext} vendors={vendors} />}
            {step === "review"  && <GatekeeperScreen onBack={goPrev} onApprove={goNext} negotiationMode={negotiationMode} vendors={vendors} />}
            {step === "live"    && <DashboardScreen onBack={goPrev} negotiationMode={negotiationMode} setNegotiationMode={setNegotiationMode} vendors={vendors} />}
          </>
        )}
      </div>

      <Footer step={step} setStep={setStep} onProfile={() => setProfileOpen(true)} />
      <ProfilePanel open={profileOpen} onClose={() => setProfileOpen(false)} onBook={() => { setProfileOpen(false); setStep("brief"); }} negotiationMode={negotiationMode} setNegotiationMode={setNegotiationMode} />
    </div>
  );
}

// =================================================================
// Tabbed coordination — one tab per vendor track, parallel/sequential per kind
// =================================================================
function TabbedCoordination({ title, kinds, onBack, onContinue }) {
  const [active, setActive] = useStateApp(kinds[0]);
  useEffectApp(() => { if (!kinds.includes(active)) setActive(kinds[0]); }, [kinds]);
  if (!kinds.length) {
    return (
      <div className="px-6 lg:px-12 py-20 text-center">
        <p className="text-mute">No tracks selected for this step. Add vendors in the Brief.</p>
        <div className="mt-6 flex items-center justify-center gap-3"><Btn kind="ghost" icon="arrow-left" onClick={onBack}>Back</Btn><Btn kind="primary" iconRight="arrow-right" onClick={onContinue}>Skip ahead</Btn></div>
      </div>
    );
  }
  const meta = window.kindMeta(active);
  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-5 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <Kicker className="mb-3">Coordination · {title}</Kicker>
            <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink">{meta.title}. <span className="text-clay italic">Shortlisted.</span></h1>
          </div>
          <div className="flex items-center gap-3">{onBack && <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>}{onContinue && <Btn kind="primary" size="lg" iconRight="arrow-right" onClick={onContinue}>Looks good</Btn>}</div>
        </div>
        <div className="mt-6 flex gap-2 overflow-x-auto no-scrollbar -mb-px">
          {kinds.map((k) => { const m = window.kindMeta(k); const on = k === active; return (
            <button key={k} onClick={() => setActive(k)} className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl border-b-2 whitespace-nowrap transition-colors ${on ? "border-pine text-pine bg-paper" : "border-transparent text-mute hover:text-ink"}`}>
              <Icon name={m.icon} size={15} /><span className="font-semibold text-sm">{m.title}</span>
            </button>
          ); })}
        </div>
      </header>
      <CoordinationBodyWrap key={active} kind={active} />
    </div>
  );
}
function CoordinationBodyWrap({ kind }) { const C = window.__CoordBody; return <C kind={kind} />; }

// =================================================================
// TOP NAV — brand + step count + step rail
// =================================================================
function TopNav({ step, setStep, idx, onProfile }) {
  return (
    <header className="sticky top-0 z-30 bg-canvas/92 backdrop-blur border-b border-line">
      <div className="flex items-center justify-between px-6 lg:px-12 py-3 border-b border-line">
        <div className="flex items-center gap-4">
          <button onClick={() => setStep("brief")} className="flex items-center gap-2 group">
            <span className="font-display text-2xl font-semibold text-ink leading-none">Ellie<span className="text-clay">.</span></span>
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-mute border border-line2 rounded px-1.5 py-0.5 hidden sm:inline">planner</span>
          </button>
          <span className="text-line2 hidden sm:inline">/</span>
          <span className="font-mono text-[11px] uppercase tracking-wide text-mute hidden sm:inline">{COUPLE.names} · {COUPLE.region}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="font-mono text-[11px] uppercase tracking-wide text-mute hidden md:block">
            <span className="text-ink">{(idx + 1).toString().padStart(2, "0")}</span><span className="text-line2"> / </span><span>{STEPS.length.toString().padStart(2, "0")}</span><span className="hidden lg:inline text-mute"> — {STEPS[idx]?.label}</span>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <button onClick={() => idx > 0 && setStep(STEPS[idx - 1].id)} disabled={idx === 0} className="w-8 h-8 border border-line2 rounded-lg hover:border-pine disabled:opacity-30 flex items-center justify-center"><Icon name="chevron-left" size={14} /></button>
            <button onClick={() => idx < STEPS.length - 1 && setStep(STEPS[idx + 1].id)} disabled={idx === STEPS.length - 1} className="w-8 h-8 border border-line2 rounded-lg hover:border-pine disabled:opacity-30 flex items-center justify-center"><Icon name="chevron-right" size={14} /></button>
          </div>
          <button onClick={onProfile} title="Account" className="flex items-center gap-2.5 pl-3 border-l border-line2 ml-1 group">
            <div className="hidden sm:block text-right"><div className="font-mono text-[9px] uppercase tracking-wide text-mute leading-none">Couple</div><div className="font-display text-sm text-ink leading-none mt-1">{COUPLE.names}</div></div>
            <div className="w-9 h-9 bg-pine text-paper2 flex items-center justify-center font-display text-base rounded-full group-hover:bg-clay transition-colors">M</div>
          </button>
        </div>
      </div>
      <nav className="px-6 lg:px-12 overflow-x-auto no-scrollbar">
        <div className="flex items-stretch min-w-max">
          {STEPS.map((s, i) => { const active = s.id === step, passed = i < idx; return (
            <button key={s.id} onClick={() => setStep(s.id)} className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${active ? "border-pine text-pine" : passed ? "border-transparent text-clay hover:text-ink" : "border-transparent text-mute hover:text-ink"}`}>
              <span className="font-mono text-[10px] font-semibold opacity-70">{(i + 1).toString().padStart(2, "0")}</span>
              <span className="text-[12px] uppercase tracking-[0.14em] font-semibold">{s.label}</span>
              {passed && !active && <Icon name="check" size={11} />}
            </button>
          ); })}
        </div>
      </nav>
    </header>
  );
}

function Footer({ step, setStep, onProfile }) {
  return (
    <footer className="mt-10 border-t border-line2 px-6 lg:px-12 py-10 bg-paper2">
      <div className="flex items-end justify-between flex-wrap gap-6">
        <div>
          <div className="font-display text-4xl text-ink leading-none">Ellie<span className="text-clay">.</span></div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-mute mt-2">A wedding planner you text</div>
        </div>
        <div className="font-mono text-[10px] uppercase tracking-wide text-mute max-w-md leading-relaxed">She sources, pitches and negotiates every vendor — in parallel — and only comes back when there's something worth your time.</div>
        <div className="flex flex-wrap gap-3">{STEPS.slice(0, 5).map((s) => <button key={s.id} onClick={() => setStep(s.id)} className="font-mono text-[10px] uppercase tracking-wide text-mute hover:text-clay">{s.label}</button>)}<button onClick={onProfile} className="font-mono text-[10px] uppercase tracking-wide text-mute hover:text-clay">Account</button></div>
      </div>
    </footer>
  );
}

function ProfilePanel({ open, onClose, onBook, negotiationMode, setNegotiationMode }) {
  return (
    <>
      <div className={`fixed inset-0 z-40 bg-ink/40 backdrop-blur-sm transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`} onClick={onClose} />
      <aside className={`fixed inset-y-0 right-0 z-50 w-full lg:w-[1040px] max-w-full bg-canvas border-l border-line2 transition-transform duration-300 ease-out ${open ? "translate-x-0" : "translate-x-full"} overflow-y-auto`}>
        <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur border-b border-line2 flex items-center justify-between px-6 lg:px-12 py-3">
          <div className="flex items-center gap-3"><div className="font-mono text-[10px] text-clay uppercase tracking-[0.2em]">Couple account</div><span className="text-line2">/</span><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{COUPLE.names}</div></div>
          <button onClick={onClose} className="flex items-center gap-2 px-3 py-2 border border-line2 rounded-lg hover:border-pine text-mute hover:text-ink font-mono text-[10px] uppercase tracking-wide">Close <Icon name="x" size={14} /></button>
        </div>
        <div className="pb-12">{open && <ProfileScreen onBook={onBook} negotiationMode={negotiationMode} setNegotiationMode={setNegotiationMode} />}</div>
      </aside>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
