// INSTRUMENTS SCREEN — single coordination step covering every instrument the user
// said they need (in the brief). Tabbed sub-nav, with an "+ Add" affordance to pull
// in more instruments from the catalog.

const { useState: useStateInstr, useMemo: useMemoInstr } = React;

function InstrumentsScreen({ instruments, setInstruments, onContinue, onBack }) {
  // Active tab — id of the active instrument
  const [active, setActive] = useStateInstr(instruments[0]?.id || "drums");
  const [adding, setAdding] = useStateInstr(false);

  // Keep `active` valid as instruments change
  useMemoInstr(() => {
    if (!instruments.find((i) => i.id === active) && instruments[0]) setActive(instruments[0].id);
  }, [instruments, active]);

  const catalog = window.INSTRUMENT_CATALOG || [];
  const addable = catalog.filter((c) => !instruments.find((i) => i.id === c.id));

  function addInstrument(id) {
    const def = catalog.find((c) => c.id === id);
    if (!def) return;
    setInstruments([...instruments, def]);
    setActive(id);
    setAdding(false);
  }

  function removeInstrument(id) {
    const next = instruments.filter((i) => i.id !== id);
    setInstruments(next);
    if (id === active && next[0]) setActive(next[0].id);
  }

  const activeMeta = catalog.find((c) => c.id === active);

  return (
    <div className="min-h-screen pb-24">
      {/* HEADER */}
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">Coordination · Instruments</div>
            <h1 className="font-display text-5xl lg:text-7xl leading-[.9] uppercase tracking-tight flex items-baseline gap-5 flex-wrap">
              <span>The Lineup.</span>
              <span className="text-acid">Picked.</span>
            </h1>
            <p className="mt-4 max-w-xl text-mute2">One coordination thread per instrument from your brief. RIDER pre-selected the 1st choice and 3 backups for each — swap or remove freely.</p>
          </div>
          <div className="flex items-center gap-3">
            {onBack && <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>}
            {onContinue && <Btn kind="primary" size="lg" iconRight="arrow-right" onClick={onContinue}>Looks good →</Btn>}
          </div>
        </div>
      </header>

      {/* INSTRUMENT TAB STRIP */}
      <nav className="px-6 lg:px-12 border-b-2 border-line2 bg-ink overflow-x-auto no-scrollbar">
        <div className="flex items-stretch min-w-max">
          {instruments.map((inst) => {
            const isActive = inst.id === active;
            return (
              <div key={inst.id} className={`flex items-stretch ${isActive ? "bg-acid text-ink" : "text-mute2 hover:text-white"} border-r border-line2`}>
                <button onClick={() => setActive(inst.id)} className="flex items-center gap-3 px-5 py-4">
                  <Icon name={inst.icon} size={16} />
                  <div className="text-left">
                    <div className="font-display text-sm uppercase tracking-[0.05em] leading-none">{inst.label}</div>
                    <div className={`font-mono text-[10px] uppercase tracking-wider mt-1 leading-none ${isActive ? "text-ink/70" : "text-mute"}`}>1st + 3 backups</div>
                  </div>
                </button>
                {instruments.length > 1 && (
                  <button
                    onClick={() => removeInstrument(inst.id)}
                    title={`Remove ${inst.label}`}
                    className={`px-2 ${isActive ? "text-ink/60 hover:text-pink" : "text-mute hover:text-pink"}`}>
                    <Icon name="x" size={12} />
                  </button>
                )}
              </div>
            );
          })}

          {/* ADD button */}
          {addable.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setAdding((v) => !v)}
                className={`flex items-center gap-2 px-5 py-4 border-r border-line2 ${adding ? "bg-line2 text-white" : "text-mute2 hover:text-acid"}`}>
                <Icon name="plus" size={14} />
                <span className="font-display text-sm uppercase tracking-[0.05em]">Add instrument</span>
              </button>
              {adding && (
                <div className="absolute top-full left-0 mt-px z-20 bg-ink border-2 border-line2 min-w-[280px] shadow-xl">
                  <div className="px-4 py-2 border-b border-line font-mono text-[10px] uppercase tracking-wider text-mute2">Add to the lineup</div>
                  {addable.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => addInstrument(c.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 border-b border-line last:border-b-0 hover:bg-line/50 text-left">
                      <div className="w-8 h-8 border border-line2 flex items-center justify-center text-white">
                        <Icon name={c.icon} size={14} />
                      </div>
                      <div className="flex-1">
                        <div className="font-display text-sm uppercase tracking-wide text-white">{c.label}</div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-0.5">{c.sub}</div>
                      </div>
                      <Icon name="plus" size={14} className="text-acid" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </nav>

      {/* Active instrument summary strip */}
      {activeMeta && (
        <div className="px-6 lg:px-12 py-4 border-b border-line flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">Now coordinating</span>
            <span className="font-display text-2xl uppercase tracking-tight">{activeMeta.label}</span>
            <span className="font-mono text-[11px] text-mute2">— {activeMeta.sub}</span>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">
            {instruments.length} instrument{instruments.length === 1 ? "" : "s"} in lineup
          </div>
        </div>
      )}

      {/* Picks grid — reuses CoordinationBody. Force-remount when switching instruments. */}
      <CoordinationBody key={active} kind={active} />
    </div>
  );
}

window.InstrumentsScreen = InstrumentsScreen;
