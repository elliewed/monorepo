// planner-intake.jsx — Brief: structured picks + vendor roster + live brief
const { useState: useStateIntake } = React;

function IntakeScreen({ onContinue, vendors, setVendors }) {
  const [data, setData] = useStateIntake({
    eventType: "Wedding — ceremony & reception",
    region: "Whistler, BC",
    setting: "Outdoor · waterfront",
    dateMode: "fixed",
    targetDate: "Sat Sep 19, 2026",
    dateRange: "Mid-Sep 2026, any Saturday",
    guests: "80 (75–90)",
    budgetMin: 40000,
    budgetMax: 48000,
    vibe: ["Relaxed", "Alpine", "Golden-hour"],
    mustHaves: ["Riverside ceremony", "No hotel ballrooms"],
    notes: "Both of us grew up skiing Whistler. Want to be near water, west-facing for the light, and a covered plan B if the valley turns.",
  });

  const set = (patch) => setData({ ...data, ...patch });

  return (
    <div className="min-h-screen pb-32">
      <header className="px-6 lg:px-12 pt-10 pb-8 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <BigTitle kicker="Step 01 / 06 — The brief" className="max-w-[11ch]">Tell Ellie about your day</BigTitle>
          <div className="font-mono text-[11px] uppercase tracking-wide text-mute text-right">
            <div>Saved as draft</div>
            <div className="text-clay">auto-syncing</div>
          </div>
        </div>
        <p className="mt-5 max-w-xl text-mute leading-relaxed">Pre-filled from your first chat with Ellie. Change anything. Hit continue and she sources, pitches and negotiates every vendor for you.</p>
      </header>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-12">
        <section className="lg:col-span-8 space-y-12">

          <Field num="01" label="What are we planning">
            <SegGrid options={["Wedding — ceremony & reception", "Welcome party", "Rehearsal dinner", "Full weekend"]}
              value={data.eventType} onChange={(v) => set({ eventType: v })} cols="sm:grid-cols-2" />
          </Field>

          <Field num="02" label="Vendor roster" hint="Each one becomes its own coordination thread with Ellie.">
            <VendorPicker vendors={vendors} setVendors={setVendors} />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="sm:col-span-2">
              <Field num="03" label="Destination"><FormInput value={data.region} onChange={(v) => set({ region: v })} icon="map-pin" /></Field>
            </div>
            <Field num="04" label="Setting"><FormInput value={data.setting} onChange={(v) => set({ setting: v })} icon="trees" /></Field>
          </div>

          <Field num="05" label="Wedding date">
            <div className="flex gap-px bg-line2 mb-4 w-fit rounded-lg overflow-hidden">
              {[{ id: "fixed", label: "Single day" }, { id: "range", label: "Date range" }, { id: "any", label: "Flexible" }].map((o) => (
                <button key={o.id} onClick={() => set({ dateMode: o.id })}
                  className={`px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide whitespace-nowrap ${data.dateMode === o.id ? "bg-pine text-paper2" : "bg-paper text-mute hover:text-ink"}`}>{o.label}</button>
              ))}
            </div>
            <FormInput icon="calendar"
              value={data.dateMode === "fixed" ? data.targetDate : data.dateMode === "any" ? "Any Saturday, Sep 2026" : data.dateRange}
              onChange={(v) => set({ [data.dateMode === "fixed" ? "targetDate" : "dateRange"]: v })} />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Field num="06" label="Guest count"><FormInput value={data.guests} onChange={(v) => set({ guests: v })} icon="users" /></Field>
            <Field num="07" label="All-in budget (CAD)">
              <div className="flex items-center gap-3 border border-line2 px-4 rounded-xl bg-paper focus-within:border-pine">
                <Icon name="banknote" size={16} className="text-mute" />
                <input type="number" value={data.budgetMin} onChange={(e) => set({ budgetMin: +e.target.value })} className="w-full bg-transparent py-3.5 text-ink font-mono text-sm focus:outline-none" />
                <span className="text-mute font-mono text-xs">to</span>
                <input type="number" value={data.budgetMax} onChange={(e) => set({ budgetMax: +e.target.value })} className="w-full bg-transparent py-3.5 text-ink font-mono text-sm focus:outline-none" />
              </div>
            </Field>
          </div>

          <Field num="08" label="The feeling" hint="Three words. First instinct.">
            <TagRow all={["Relaxed", "Alpine", "Golden-hour", "Black-tie", "Bohemian", "Classic", "Moody", "Minimal"]}
              selected={data.vibe} onToggle={(t) => set({ vibe: data.vibe.includes(t) ? data.vibe.filter((x) => x !== t) : [...data.vibe, t] })} />
          </Field>

          <Field num="09" label="Must-haves & hard-nos">
            <div className="border border-line2 rounded-xl p-5 space-y-3 bg-paper">
              <div className="flex flex-wrap gap-2">
                {data.mustHaves.map((m) => (
                  <span key={m} className="inline-flex items-center gap-2 px-3 py-1.5 bg-pine/10 text-pine text-[12px] font-semibold rounded-full">
                    <Icon name="check" size={12} />{m}
                    <button onClick={() => set({ mustHaves: data.mustHaves.filter((x) => x !== m) })}><Icon name="x" size={12} /></button>
                  </span>
                ))}
                <AddPopover trigger={<><Icon name="plus" size={12} /> Add</>}
                  options={["Riverside ceremony", "Sunset timing", "No hotel ballrooms", "Near water", "Dog in the ceremony", "Live music", "Late-night dancing", "Family-style dinner"].filter((o) => !data.mustHaves.includes(o))}
                  onPick={(t) => set({ mustHaves: [...data.mustHaves, t] })} />
              </div>
              <div className="text-xs text-mute leading-relaxed flex items-start gap-2">
                <Icon name="info" size={14} className="text-clay mt-0.5" />
                <div>Ellie filters out venues and vendors that can't honor these before she ever reaches out.</div>
              </div>
            </div>
          </Field>

          <Field num="10" label="Anything else">
            <textarea value={data.notes} onChange={(e) => set({ notes: e.target.value })} rows={4}
              className="w-full bg-paper border border-line2 rounded-xl px-5 py-4 text-ink text-sm focus:border-pine outline-none resize-none leading-relaxed" />
          </Field>

          <div className="flex items-center justify-between pt-6 border-t border-line">
            <Btn kind="bare" icon="arrow-left">Save &amp; exit</Btn>
            <Btn kind="primary" size="xl" iconRight="arrow-right" onClick={onContinue}>Continue</Btn>
          </div>
        </section>

        {/* RIGHT — live brief */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-5">
            <SectionLabel num="--">Live brief</SectionLabel>
            <div className="border border-line2 rounded-2xl p-6 bg-paper">
              <Kicker className="mb-2">Ellie will pitch</Kicker>
              <div className="font-display text-3xl text-ink leading-tight">{COUPLE.names}</div>
              <p className="text-sm text-mute leading-relaxed mt-3">
                <span className="text-ink font-semibold">{data.eventType.split(" — ")[0]}</span> in {data.region}, {data.guests} guests, on {data.dateMode === "fixed" ? data.targetDate : data.dateMode === "any" ? "any open Saturday" : data.dateRange}. Budget <span className="text-pine font-semibold font-mono">${(data.budgetMin/1000)}–{(data.budgetMax/1000)}K</span>. Feel: {data.vibe.join(", ").toLowerCase()}.
              </p>
              {vendors.length > 0 && (
                <div className="mt-4 pt-4 border-t border-line">
                  <Kicker className="mb-2">Roster ({vendors.length})</Kicker>
                  <div className="flex flex-wrap gap-1.5">
                    {vendors.map((v) => (
                      <span key={v.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-canvas border border-line2 text-[11px] font-medium rounded-full text-ink">
                        <Icon name={v.icon} size={11} className="text-pine" />{v.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="border border-line2 rounded-2xl p-5 bg-paper2">
              <Kicker className="mb-3">What Ellie does next</Kicker>
              <ol className="space-y-2.5">
                <BriefStep n="01">Surface 4 venue matches for {COUPLE.dateShort}</BriefStep>
                <BriefStep n="02">Open {vendors.length} vendor coordination thread{vendors.length === 1 ? "" : "s"}</BriefStep>
                <BriefStep n="03">Estimate rentals &amp; total cost</BriefStep>
                <BriefStep n="04">Draft every outreach email for your review</BriefStep>
                <BriefStep n="05">Wait for your go — then negotiate in parallel</BriefStep>
              </ol>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

function Field({ num, label, hint, children }) {
  return (
    <div>
      <div className="flex items-baseline gap-3 mb-4 flex-wrap">
        <span className="font-mono text-[11px] text-clay font-semibold">[{num}]</span>
        <h3 className="text-sm uppercase tracking-[0.18em] text-ink font-semibold">{label}</h3>
        {hint && <span className="text-xs text-mute">— {hint}</span>}
      </div>
      {children}
    </div>
  );
}

function SegGrid({ options, value, onChange, cols = "sm:grid-cols-4" }) {
  return (
    <div className={`grid grid-cols-1 ${cols} gap-px bg-line2 rounded-xl overflow-hidden border border-line2`}>
      {options.map((opt) => (
        <button key={opt} onClick={() => onChange(opt)}
          className={`px-4 py-4 text-left ${value === opt ? "bg-pine text-paper2" : "bg-paper text-ink hover:bg-paper2"}`}>
          <div className="font-medium text-sm">{opt}</div>
        </button>
      ))}
    </div>
  );
}

function FormInput({ icon, value, onChange }) {
  return (
    <div className="flex items-center gap-3 border border-line2 px-4 rounded-xl bg-paper focus-within:border-pine">
      {icon && <Icon name={icon} size={16} className="text-mute" />}
      <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent py-3.5 text-ink text-sm focus:outline-none" />
    </div>
  );
}

function VendorPicker({ vendors, setVendors }) {
  const catalog = window.VENDOR_CATALOG || [];
  const toggle = (c) => {
    const present = vendors.find((v) => v.id === c.id);
    if (present) setVendors(vendors.filter((v) => v.id !== c.id));
    else setVendors([...vendors, c]);
  };
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line2 rounded-xl overflow-hidden border border-line2">
      {catalog.map((c) => {
        const on = !!vendors.find((v) => v.id === c.id);
        return (
          <button key={c.id} onClick={() => toggle(c)}
            className={`p-4 text-left transition-colors ${on ? "bg-pine text-paper2" : "bg-paper text-ink hover:bg-paper2"}`}>
            <div className="flex items-center gap-2">
              <Icon name={c.icon} size={17} className={on ? "text-paper2" : "text-pine"} />
              {on && <Icon name="check" size={14} className="ml-auto" />}
            </div>
            <div className="font-display text-xl mt-2 leading-none">{c.label}</div>
            <div className={`text-[11px] mt-1.5 ${on ? "text-paper2/70" : "text-mute"}`}>{c.sub}</div>
          </button>
        );
      })}
    </div>
  );
}

function AddPopover({ trigger, options, onPick }) {
  const [open, setOpen] = useStateIntake(false);
  const [custom, setCustom] = useStateIntake("");
  return (
    <div className="relative inline-block">
      <button onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[12px] font-semibold rounded-full transition-colors ${open ? "border-pine text-pine bg-pine/5" : "border-line2 text-mute hover:text-ink hover:border-pine"}`}>{trigger}</button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)}></div>
          <div className="absolute z-20 top-full left-0 mt-2 min-w-[240px] bg-paper border border-line2 rounded-xl shadow-xl max-h-72 overflow-y-auto p-1.5">
            {options.length === 0 && <div className="px-3 py-2.5 text-[12px] text-mute">Nothing left to add</div>}
            {options.map((o) => (
              <button key={o} onClick={() => { onPick(o); setOpen(false); }}
                className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-paper2 text-sm text-ink">{o}</button>
            ))}
            <div className="border-t border-line mt-1 pt-1 px-2 flex items-center gap-2">
              <Icon name="plus" size={11} className="text-clay" />
              <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Custom — press enter"
                onKeyDown={(e) => { if (e.key === "Enter" && custom.trim()) { onPick(custom.trim()); setCustom(""); setOpen(false); } }}
                className="flex-1 bg-transparent py-2 text-sm text-ink focus:outline-none placeholder:text-faint" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function TagRow({ all, selected, onToggle }) {
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((t) => {
        const on = selected.includes(t);
        return (
          <button key={t} onClick={() => onToggle(t)}
            className={`px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide border rounded-full transition-colors ${on ? "border-pine bg-pine text-paper2" : "border-line2 text-mute hover:text-ink hover:border-pine"}`}>
            {on && <Icon name="check" size={12} className="mr-1.5 inline-block" />}{t}
          </button>
        );
      })}
    </div>
  );
}

function BriefStep({ n, children }) {
  return (
    <li className="flex items-baseline gap-3 text-mute">
      <span className="font-mono text-[10px] text-clay">{n}</span>
      <span className="text-[13px] leading-snug">{children}</span>
    </li>
  );
}

window.IntakeScreen = IntakeScreen;
