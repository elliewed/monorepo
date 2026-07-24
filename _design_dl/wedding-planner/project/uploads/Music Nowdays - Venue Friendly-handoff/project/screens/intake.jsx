// INTAKE SCREEN — structured form + clarifying chat
const { useState: useStateIntake } = React;

function IntakeScreen({ onContinue, instruments, setInstruments }) {
  const [data, setData] = useStateIntake({
    eventType: "Full band show",
    city: "Brooklyn / NYC",
    radius: "50 mi",
    dateMode: "range",
    targetDate: "Sat Jun 14, 2026",
    dateRange: "Jun 13 – Jul 5, 2026",
    audience: "300 – 500",
    budgetMin: 1800,
    budgetMax: 3500,
    needs: ["Sound", "Stage lights", "Green room"],
    extraGear: ["Modular DI box (stereo)"],
    notes: "Looking for a club setting with a late license. Down to share the bill with one openener of the venue's choice.",
  });

  return (
    <div className="min-h-screen pb-32">
      {/* HERO */}
      <header className="px-6 lg:px-12 pt-10 pb-8 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">Step 01 / 02 — Brief</div>
            <h1 className="font-display text-5xl lg:text-7xl leading-[.9] uppercase tracking-tight">Tell us<br/>about the gig</h1>
            <p className="mt-5 max-w-xl text-mute2">Everything below is pre-filled from your profile and last booking. Change what you want. Hit continue and the assistant will negotiate the rest.</p>
          </div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-mute2 text-right">
            <div>Saved as draft</div>
            <div className="text-acid">auto-syncing</div>
          </div>
        </div>
      </header>

      {/* FORM GRID */}
      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-12">
        {/* LEFT: form */}
        <section className="lg:col-span-8 space-y-12">

          {/* Event type */}
          <Field num="01" label="Show type">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line2">
              {["Solo set", "Full band show", "DJ set", "Residency"].map((opt) => (
                <button
                  key={opt}
                  onClick={() => setData({ ...data, eventType: opt })}
                  className={`px-4 py-5 text-left ${data.eventType === opt ? "bg-acid text-ink" : "bg-ink text-white hover:bg-line"}`}>
                  <div className="font-display uppercase tracking-wide text-sm">{opt}</div>
                </button>
              ))}
            </div>
          </Field>

          {/* Lineup / instruments */}
          <Field num="02" label="Lineup" hint="Who's on stage with you. Each one gets its own coordination thread.">
            <InstrumentPicker instruments={instruments} setInstruments={setInstruments} />
          </Field>

          {/* City + radius */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="sm:col-span-2">
              <Field num="03" label="City">
                <FormInput value={data.city} onChange={(v) => setData({ ...data, city: v })} icon="map-pin" />
              </Field>
            </div>
            <Field num="04" label="Travel radius">
              <FormInput value={data.radius} onChange={(v) => setData({ ...data, radius: v })} icon="compass" />
            </Field>
          </div>

          {/* Dates */}
          <Field num="05" label="Gig date">
            <div className="flex gap-px bg-line2 mb-4">
              {[
                { id: "fixed", label: "Single night" },
                { id: "range", label: "Date range" },
                { id: "any", label: "Flexible" },
              ].map((o) => (
                <button key={o.id} onClick={() => setData({ ...data, dateMode: o.id })}
                  className={`px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider ${data.dateMode === o.id ? "bg-acid text-ink" : "bg-ink text-mute2 hover:text-white"}`}>
                  {o.label}
                </button>
              ))}
            </div>
            <FormInput
              icon="calendar"
              value={data.dateMode === "fixed" ? data.targetDate : data.dateMode === "any" ? "Any weekend, next 90 days" : data.dateRange}
              onChange={(v) => setData({ ...data, [data.dateMode === "fixed" ? "targetDate" : "dateRange"]: v })}
            />
          </Field>

          {/* Audience + budget */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Field num="06" label="Expected room size">
              <FormInput value={data.audience} onChange={(v) => setData({ ...data, audience: v })} icon="users" />
            </Field>
            <Field num="07" label="Budget range">
              <div className="flex items-center gap-3 border-2 border-line2 px-4">
                <Icon name="dollar-sign" size={16} className="text-mute2" />
                <input
                  type="number"
                  value={data.budgetMin}
                  onChange={(e) => setData({ ...data, budgetMin: +e.target.value })}
                  className="w-full bg-transparent py-3.5 text-white font-mono text-sm focus:outline-none"
                />
                <span className="text-mute2 font-mono text-xs">to</span>
                <input
                  type="number"
                  value={data.budgetMax}
                  onChange={(e) => setData({ ...data, budgetMax: +e.target.value })}
                  className="w-full bg-transparent py-3.5 text-white font-mono text-sm focus:outline-none"
                />
              </div>
            </Field>
          </div>

          {/* Venue needs — what the room must provide */}
          <Field num="08" label="What the room provides" hint="Sound, lights, amenities included by the venue.">
            <div className="border-2 border-line2 p-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                {data.needs.map((n) => (
                  <span key={n} className="inline-flex items-center gap-2 px-3 py-1.5 bg-acid/15 text-acid font-mono text-[11px] uppercase tracking-wider">
                    <Icon name="check" size={12} />
                    {n}
                    <button onClick={() => setData({ ...data, needs: data.needs.filter((x) => x !== n) })}><Icon name="x" size={12} /></button>
                  </span>
                ))}
                <AddPopover
                  trigger={<><Icon name="plus" size={12} /> Add room requirement</>}
                  options={["Sound", "Stage lights", "Projection", "Green room", "Late license", "Backline", "Smoke / haze", "DJ booth", "House sound engineer", "BYOB"].filter((o) => !data.needs.includes(o))}
                  onPick={(t) => setData({ ...data, needs: [...data.needs, t] })}
                />
              </div>
              <div className="text-xs text-mute2 leading-relaxed flex items-start gap-2">
                <Icon name="info" size={14} className="text-acid mt-0.5" />
                <div>RIDER filters venues that can't cover these in-house. Anything missing from the venue side falls through to <span className="text-white font-mono">external rentals</span> below.</div>
              </div>
            </div>
          </Field>

          {/* External rentals — gear from outside rental houses */}
          <Field num="09" label="External rentals" hint="Gear you don't own + the venue doesn't have — RIDER books from rental houses.">
            <div className="border-2 border-line2 p-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                {data.extraGear.map((g) => (
                  <span key={g} className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber/15 text-amber font-mono text-[11px] uppercase tracking-wider">
                    <Icon name="package" size={12} />
                    {g}
                    <button onClick={() => setData({ ...data, extraGear: data.extraGear.filter((x) => x !== g) })}><Icon name="x" size={12} /></button>
                  </span>
                ))}
                <AddPopover
                  trigger={<><Icon name="plus" size={12} /> Add rental</>}
                  options={["Modular DI box (stereo)", "Subwoofer rig", "Extra SM58 ×2", "K&M boom stand", "Vocal IEM pack", "Stage riser 4×8'", "Lighting rig (par cans)", "Smoke machine"].filter((o) => !data.extraGear.includes(o))}
                  onPick={(t) => setData({ ...data, extraGear: [...data.extraGear, t] })}
                />
              </div>
              <div className="text-xs text-mute2 leading-relaxed flex items-start gap-2">
                <Icon name="info" size={14} className="text-amber mt-0.5" />
                <div>Booked from rental houses (Gotham Backline by default). Items under <span className="text-white font-mono">$50</span> get silently rented. Anything pricier opens a coordination screen so you can swap vendors.</div>
              </div>
            </div>
          </Field>

          {/* Notes */}
          <Field num="10" label="Anything else">
            <textarea
              value={data.notes}
              onChange={(e) => setData({ ...data, notes: e.target.value })}
              rows={4}
              className="w-full bg-transparent border-2 border-line2 px-5 py-4 text-white text-sm focus:border-acid outline-none resize-none"
            />
          </Field>

          <div className="flex items-center justify-between pt-6 border-t border-line">
            <Btn kind="bare" icon="arrow-left">Save & exit</Btn>
            <Btn kind="primary" size="xl" iconRight="arrow-right" onClick={onContinue}>Continue</Btn>
          </div>
        </section>

        {/* RIGHT: live brief preview */}
        <aside className="lg:col-span-4">
          <div className="sticky top-6 space-y-5">
            <SectionLabel num="--">Live brief</SectionLabel>
            <div className="border-2 border-line2 p-6 space-y-1">
              <div className="font-mono text-[10px] text-acid uppercase tracking-wider mb-2">RIDER WILL PITCH:</div>
              <div className="font-display text-2xl uppercase leading-tight text-white">{ARTIST.stageName}</div>
              <div className="text-sm text-mute2 leading-relaxed mt-3">
                <span className="text-white">{data.eventType}</span> in {data.city}, capacity {data.audience}, on {data.dateMode === "fixed" ? data.targetDate : data.dateMode === "any" ? "any open weekend" : data.dateRange}. Asking <span className="text-acid font-mono">${data.budgetMin}–${data.budgetMax}</span>. Needs: {data.needs.join(", ").toLowerCase()}.
              </div>
              {instruments && instruments.length > 0 && (
                <div className="mt-3 pt-3 border-t border-line">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Lineup ({instruments.length})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {instruments.map((i) => (
                      <span key={i.id} className="inline-flex items-center gap-1.5 px-2 py-1 bg-line2 font-mono text-[10px] uppercase tracking-wider text-white">
                        <Icon name={i.icon} size={10} />
                        {i.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="border border-line2 p-5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-3">What the assistant will do next</div>
              <ol className="space-y-2.5 text-sm">
                <BriefStep n="01">Surface 4 venue matches</BriefStep>
                <BriefStep n="02">Coordinate {instruments && instruments.length ? `${instruments.length} instrument slot${instruments.length === 1 ? "" : "s"}` : "the lineup"}</BriefStep>
                <BriefStep n="03">Suggest a marketer</BriefStep>
                <BriefStep n="04">Estimate rentals & total cost</BriefStep>
                <BriefStep n="05">Wait for your confirm — then kick off parallel outreach</BriefStep>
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
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-[11px] text-acid font-bold">[{num}]</span>
        <h3 className="font-display text-sm uppercase tracking-[0.22em] text-white">{label}</h3>
        {hint && <span className="text-xs text-mute ml-2">— {hint}</span>}
      </div>
      {children}
    </div>
  );
}

function FormInput({ icon, value, onChange }) {
  return (
    <div className="flex items-center gap-3 border-2 border-line2 px-4 focus-within:border-acid">
      {icon && <Icon name={icon} size={16} className="text-mute2" />}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-transparent py-3.5 text-white text-sm focus:outline-none"
      />
    </div>
  );
}

// ---- INSTRUMENT PICKER ----
function InstrumentPicker({ instruments, setInstruments }) {
  const catalog = window.INSTRUMENT_CATALOG || [];
  function toggle(c) {
    const present = instruments.find((i) => i.id === c.id);
    if (present) setInstruments(instruments.filter((i) => i.id !== c.id));
    else setInstruments([...instruments, c]);
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-line2 border-2 border-line2">
      {catalog.map((c) => {
        const on = !!instruments.find((i) => i.id === c.id);
        return (
          <button
            key={c.id}
            onClick={() => toggle(c)}
            className={`p-4 text-left transition-colors ${on ? "bg-acid text-ink" : "bg-ink text-white hover:bg-line"}`}>
            <div className="flex items-center gap-2">
              <Icon name={c.icon} size={16} />
              <div className="font-display uppercase tracking-wide text-sm">{c.label}</div>
              {on && <Icon name="check" size={14} className="ml-auto" />}
            </div>
            <div className={`font-mono text-[10px] uppercase tracking-wider mt-2 ${on ? "text-ink/70" : "text-mute2"}`}>{c.sub}</div>
          </button>
        );
      })}
    </div>
  );
}

// ---- ADD POPOVER ----
// Compact "+ Add" chip that pops a small dropdown of options to add.
function AddPopover({ trigger, options, onPick }) {
  const [open, setOpen] = useStateIntake(false);
  const [custom, setCustom] = useStateIntake("");
  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 border font-mono text-[11px] uppercase tracking-wider transition-colors ${open ? "border-white text-white bg-line2" : "border-line2 text-mute2 hover:text-white hover:border-white"}`}>
        {trigger}
      </button>
      {open && (
        <React.Fragment>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)}></div>
          <div className="absolute z-20 top-full left-0 mt-1 min-w-[260px] bg-ink border-2 border-line2 max-h-72 overflow-y-auto shadow-xl">
            {options.length === 0 && (
              <div className="px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-mute">Nothing left to add</div>
            )}
            {options.map((o) => (
              <button
                key={o}
                onClick={() => { onPick(o); setOpen(false); }}
                className="w-full text-left px-4 py-2.5 border-b border-line last:border-b-0 hover:bg-line/50 text-sm text-white">
                {o}
              </button>
            ))}
            <div className="border-t border-line2 px-3 py-2 flex items-center gap-2 bg-line/30">
              <Icon name="plus" size={10} className="text-acid" />
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="Custom — press enter"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && custom.trim()) {
                    onPick(custom.trim());
                    setCustom("");
                    setOpen(false);
                  }
                }}
                className="flex-1 bg-transparent text-white font-mono text-xs focus:outline-none placeholder:text-mute"
              />
            </div>
          </div>
        </React.Fragment>
      )}
    </div>
  );
}

function TagMulti({ all, selected, onToggle }) {
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((t) => {
        const on = selected.includes(t);
        return (
          <button
            key={t}
            onClick={() => onToggle(t)}
            className={`px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider border-2 transition-colors ${
              on ? "border-acid bg-acid text-ink" : "border-line2 text-mute2 hover:text-white hover:border-white"
            }`}>
            {on && <Icon name="check" size={12} className="mr-1.5 inline-block" />}
            {t}
          </button>
        );
      })}
    </div>
  );
}

function BriefStep({ n, children }) {
  return (
    <li className="flex items-baseline gap-3 text-mute2">
      <span className="font-mono text-[10px] text-acid">{n}</span>
      <span className="text-[13px]">{children}</span>
    </li>
  );
}

// ---- CHAT STEP ----
function ChatStep({ data, onBack, onContinue }) {
  const [messages, setMessages] = useStateIntake([
    { from: "assistant", text: "Got it. Pitching a " + data.eventType.toLowerCase() + " in " + data.city + " for " + data.targetDate + ". Two quick clarifications before I start outreach." },
    { from: "assistant", text: "1) For the drummer slot — hybrid kit (Mara's setup) or pure acoustic? Hybrid covers your tempo-map workflow." },
  ]);
  const [input, setInput] = useStateIntake("Hybrid kit. Mara if she's free.");
  const [phase, setPhase] = useStateIntake(0);

  function send() {
    const v = input.trim();
    if (!v) return;
    const next = [...messages, { from: "user", text: v }];
    if (phase === 0) {
      next.push({ from: "assistant", text: "Locked: hybrid drummer, Mara as 1st choice." });
      next.push({ from: "assistant", text: "2) Vibe of the bill — solo headline, or one opener picked by the venue? Most bookers prefer +1 opener." });
      setMessages(next);
      setInput("One opener, venue's pick.");
      setPhase(1);
    } else {
      next.push({ from: "assistant", text: "All set. Pulling up the 4 strongest venue matches now." });
      setMessages(next);
      setInput("");
      setPhase(2);
    }
  }

  return (
    <div className="min-h-screen pb-32">
      <header className="px-6 lg:px-12 pt-10 pb-8 border-b border-line">
        <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">Step 02 / 03 — Clarify</div>
        <h1 className="font-display text-5xl lg:text-6xl leading-[.9] uppercase tracking-tight">A couple of<br/>questions</h1>
      </header>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <section className="lg:col-span-8 space-y-6">
          <div className="space-y-4">
            {messages.map((m, i) => (
              <Bubble key={i} from={m.from}>{m.text}</Bubble>
            ))}
            {phase < 2 && (
              <Bubble from="assistant" typing>thinking<span className="blink">_</span></Bubble>
            )}
          </div>

          {phase < 2 ? (
            <div className="flex items-end gap-2 pt-4 border-t border-line">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your reply..."
                className="flex-1 bg-transparent border-2 border-line2 px-4 py-3 text-white text-sm focus:border-acid outline-none resize-none"
              />
              <Btn kind="primary" size="lg" icon="send" onClick={send}>Send</Btn>
            </div>
          ) : (
            <div className="border-2 border-acid p-6 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <div className="font-mono text-[10px] text-acid uppercase tracking-wider">All clarified</div>
                <div className="font-display text-2xl uppercase mt-1">Ready to surface picks</div>
              </div>
              <Btn kind="primary" size="xl" iconRight="arrow-right" onClick={onContinue}>See coordination →</Btn>
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 space-y-3">
          <SectionLabel num="--">Brief so far</SectionLabel>
          <div className="border border-line2 divide-y divide-line">
            <BriefRow k="Show" v={data.eventType} />
            <BriefRow k="When" v={data.targetDate} />
            <BriefRow k="Where" v={data.city} />
            <BriefRow k="Room" v={data.audience} />
            <BriefRow k="Budget" v={`$${data.budgetMin}–${data.budgetMax}`} />
            <BriefRow k="Drums" v={phase >= 1 ? "Hybrid kit (Mara)" : "—"} />
            <BriefRow k="Bill" v={phase >= 2 ? "Headline + 1 opener" : "—"} />
          </div>
          <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to brief</Btn>
        </aside>
      </main>
    </div>
  );
}

function Bubble({ from, children, typing }) {
  if (from === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] bg-white text-ink px-5 py-3 text-sm leading-relaxed">
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3 items-start max-w-[78%]">
      <div className="w-8 h-8 bg-acid text-ink flex items-center justify-center font-display text-base">R</div>
      <div className={`border-2 ${typing ? "border-dashed border-line2 text-mute2" : "border-line2"} px-5 py-3 text-sm text-white leading-relaxed`}>
        {children}
      </div>
    </div>
  );
}

function BriefRow({ k, v }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</span>
      <span className="text-sm text-white text-right">{v}</span>
    </div>
  );
}

window.IntakeScreen = IntakeScreen;
