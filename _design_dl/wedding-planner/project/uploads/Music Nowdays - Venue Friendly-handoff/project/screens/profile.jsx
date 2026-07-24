// PROFILE / ACCOUNT SCREEN — Artist + owned gear + tech rider + preferences
const { useState: useStateProfile } = React;

function ProfileScreen({ onContinue, negotiationMode, setNegotiationMode }) {
  const [gear, setGear] = useStateProfile(OWNED_GEAR);
  const [newGear, setNewGear] = useStateProfile("");
  const [rider, setRider] = useStateProfile(TECH_RIDER);
  const [riderFile, setRiderFile] = useStateProfile(null); // {name, type, url, size}
  const [bandMembers, setBandMembers] = useStateProfile([
    { id: "self", name: ARTIST.stageName, role: "Headline · " + ARTIST.instruments.join(" / "), self: true },
  ]);
  const [tab, setTab] = useStateProfile("info");

  function addGear() {
    const trimmed = newGear.trim();
    if (!trimmed) return;
    setGear([...gear, { name: trimmed, qty: 1, type: "Custom" }]);
    setNewGear("");
  }

  return (
    <div className="min-h-screen pb-24">
      {/* PAGE HEADER — big editorial split */}
      <header className="px-6 lg:px-12 pt-10 pb-10 border-b border-line">
        <div className="flex items-end justify-between gap-8 flex-wrap">
          <div className="flex items-center gap-6">
            <div className="w-24 h-24 lg:w-28 lg:h-28 bg-acid text-ink flex items-center justify-center font-display text-5xl lg:text-6xl">
              {ARTIST.avatar}
            </div>
            <div>
              <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-2">Artist Profile</div>
              <h1 className="font-display text-5xl lg:text-7xl leading-[.9] tracking-tight uppercase">{ARTIST.stageName}</h1>
              <div className="mt-3 flex items-center gap-3 flex-wrap text-sm text-mute2">
                <span>{ARTIST.realName}</span>
                <span className="text-line2">•</span>
                <span>{ARTIST.genre}</span>
                <span className="text-line2">•</span>
                <span>{ARTIST.city}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-8">
            <Stat k="SHOWS BOOKED" v={ARTIST.shows} />
            <Stat k="FOLLOWERS" v={ARTIST.followers} />
            <Btn kind="primary" size="lg" icon="zap" iconRight="arrow-right" onClick={onContinue}>Book a show</Btn>
          </div>
        </div>
      </header>

      {/* SUB-NAV TABS */}
      <nav className="px-6 lg:px-12 border-b border-line sticky top-0 bg-ink z-10">
        <div className="flex gap-0 overflow-x-auto no-scrollbar">
          {[
            { id: "info", label: "Basic info" },
            { id: "gear", label: "Owned gear" },
            { id: "rider", label: "Tech rider" },
            { id: "prefs", label: "Preferences" },
            { id: "automation", label: "Automation" },
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-4 font-mono text-[11px] uppercase tracking-[0.22em] border-b-2 -mb-px transition-colors ${tab === t.id ? "border-acid text-white" : "border-transparent text-mute2 hover:text-white"}`}>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {tab === "info" && <BasicInfo bandMembers={bandMembers} setBandMembers={setBandMembers} />}
        {tab === "gear" && <GearList gear={gear} newGear={newGear} setNewGear={setNewGear} addGear={addGear} onRemove={(i)=>setGear(gear.filter((_,j)=>j!==i))} />}
        {tab === "rider" && <Rider rider={rider} setRider={setRider} riderFile={riderFile} setRiderFile={setRiderFile} />}
        {tab === "prefs" && <Prefs />}
        {tab === "automation" && <Automation mode={negotiationMode} setMode={setNegotiationMode} />}
      </main>
    </div>
  );
}

function Stat({ k, v }) {
  return (
    <div className="text-right">
      <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider">{k}</div>
      <div className="font-display text-3xl text-white leading-none mt-1">{v}</div>
    </div>
  );
}

// ---- BASIC INFO ----
function BasicInfo({ bandMembers, setBandMembers }) {
  const fields = [
    { k: "STAGE NAME", v: ARTIST.stageName },
    { k: "LEGAL NAME", v: ARTIST.realName },
    { k: "GENRE TAGS", v: ARTIST.genre },
    { k: "HOME CITY", v: ARTIST.city },
    { k: "INSTRUMENTS", v: ARTIST.instruments.join(" / ") },
  ];
  return (
    <>
      <section className="lg:col-span-7 space-y-10">
        <div>
          <SectionLabel num="01">Identity</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line border border-line mt-6">
            {fields.map((f) => (
              <div key={f.k} className="bg-ink p-5">
                <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider mb-2">{f.k}</div>
                <div className="text-lg text-white">{f.v}</div>
              </div>
            ))}
            <div className="bg-ink p-5 sm:col-span-2">
              <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider mb-2">SOCIAL & LINKS</div>
              <div className="flex flex-wrap gap-2">
                {["instagram.com/kaironull", "soundcloud/kaironull", "kairo.fm"].map((l) => (
                  <span key={l} className="font-mono text-xs border border-line2 px-3 py-1.5 text-white">{l}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <BandMembers members={bandMembers} setMembers={setBandMembers} />
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="03">Avatar</SectionLabel>
        <div className="border-2 border-line2 p-8 flex flex-col items-center gap-4">
          <div className="w-44 h-44 bg-acid text-ink flex items-center justify-center font-display text-9xl">{ARTIST.avatar}</div>
          <Btn kind="ghost" size="sm" icon="upload">Upload photo</Btn>
        </div>
        <div className="bg-line p-6">
          <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider mb-2">Verified by RIDER</div>
          <div className="flex items-center gap-2 text-acid">
            <Icon name="badge-check" size={18} />
            <span className="font-display uppercase text-sm tracking-wider">Booking history confirmed</span>
          </div>
          <p className="mt-3 text-sm text-mute2">47 shows in NYC, LA, Berlin, CDMX over the last 24 months. 92% on-time, 0 no-shows.</p>
        </div>
      </aside>
    </>
  );
}

// ---- BAND MEMBERS ----
function BandMembers({ members, setMembers }) {
  const [adding, setAdding] = useStateProfile(false);
  const [draftName, setDraftName] = useStateProfile("");
  const [draftRole, setDraftRole] = useStateProfile("");

  function add() {
    const n = draftName.trim();
    if (!n) return;
    setMembers([...members, { id: "m" + Date.now(), name: n, role: draftRole.trim() || "Member", self: false }]);
    setDraftName("");
    setDraftRole("");
    setAdding(false);
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-4 mb-2">
        <SectionLabel num="02">Band members</SectionLabel>
      </div>
      <p className="text-sm text-mute2 mb-5 max-w-md">Defaults to just you. Add fixed members of your band — RIDER will pin them in the lineup instead of opening a coordination thread.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {members.map((m) => (
          <div key={m.id} className={`border-2 ${m.self ? "border-acid" : "border-line2"} p-4 flex items-center gap-4 group`}>
            <div className={`w-12 h-12 flex items-center justify-center font-display text-2xl shrink-0 ${m.self ? "bg-acid text-ink" : "border border-line2 text-white"}`}>
              {m.name[0]}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <div className="font-display uppercase tracking-tight text-white truncate">{m.name}</div>
                {m.self && <span className="font-mono text-[9px] uppercase tracking-wider bg-acid text-ink px-1.5 py-0.5">You</span>}
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-1 truncate">{m.role}</div>
            </div>
            {!m.self && (
              <button
                onClick={() => setMembers(members.filter((x) => x.id !== m.id))}
                className="text-mute2 hover:text-pink opacity-0 group-hover:opacity-100 transition-opacity">
                <Icon name="x" size={16} />
              </button>
            )}
          </div>
        ))}

        {/* Add slot */}
        {adding ? (
          <div className="border-2 border-acid p-4 space-y-3">
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="Member name"
              className="w-full bg-transparent border border-line2 px-3 py-2 text-sm text-white focus:border-acid outline-none"
            />
            <input
              value={draftRole}
              onChange={(e) => setDraftRole(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="Role — e.g. 'Drums', 'Synths', 'MD'"
              className="w-full bg-transparent border border-line2 px-3 py-2 text-sm text-white focus:border-acid outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => { setAdding(false); setDraftName(""); setDraftRole(""); }}
                className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-white px-3 py-2">Cancel</button>
              <Btn kind="primary" size="sm" icon="check" onClick={add}>Save</Btn>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="border-2 border-dashed border-line2 hover:border-acid hover:text-acid text-mute2 p-4 flex items-center justify-center gap-2 transition-colors min-h-[80px]">
            <Icon name="plus" size={16} />
            <span className="font-mono text-[11px] uppercase tracking-wider">Add band member</span>
          </button>
        )}
      </div>

      <div className="mt-3 flex items-start gap-2 text-xs text-mute2 leading-relaxed">
        <Icon name="info" size={14} className="text-acid mt-0.5 shrink-0" />
        <div>Members listed here are skipped from the Instruments coordination step. Add freelancers/session players through the Brief instead.</div>
      </div>
    </div>
  );
}

// ---- GEAR LIST ----
function GearList({ gear, newGear, setNewGear, addGear, onRemove }) {
  return (
    <>
      <section className="lg:col-span-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <SectionLabel num="01">Your Backline</SectionLabel>
            <p className="text-sm text-mute2 mt-2 max-w-md">RIDER reads this to figure out what's missing for each gig and silently auto-rents it from your preferred vendor.</p>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{gear.length} items</div>
        </div>

        <div className="border-2 border-line2">
          {gear.map((g, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-4 border-b border-line last:border-b-0 group hover:bg-line/50">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 border border-line2 flex items-center justify-center font-mono text-[10px] text-mute2 uppercase">{g.type.slice(0,3)}</div>
                <div>
                  <div className="font-display uppercase tracking-wide text-white">{g.name}</div>
                  <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider mt-0.5">{g.type} · QTY {g.qty}</div>
                </div>
              </div>
              <button onClick={() => onRemove(i)} className="text-mute2 hover:text-pink opacity-0 group-hover:opacity-100 transition-opacity">
                <Icon name="x" size={18} />
              </button>
            </div>
          ))}
        </div>

        {/* Add new */}
        <div className="flex items-center gap-2">
          <input
            value={newGear}
            onChange={(e) => setNewGear(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addGear()}
            placeholder="Add gear — e.g. 'Korg Volca Drum'"
            className="flex-1 bg-transparent border-2 border-line2 px-5 py-3.5 font-mono text-sm text-white placeholder:text-mute focus:border-acid outline-none"
          />
          <Btn kind="primary" size="lg" icon="plus" onClick={addGear}>Add</Btn>
        </div>
      </section>

      <aside className="lg:col-span-4 space-y-4">
        <SectionLabel num="02">How this is used</SectionLabel>
        <div className="border border-line2 p-5 space-y-4 text-sm">
          <Step n="01" title="Match against venue tech specs">When a venue lists what they have in-house, we cross-reference your kit.</Step>
          <Step n="02" title="Identify gaps">Anything missing gets a rental cost estimate.</Step>
          <Step n="03" title="Auto-rent silently">Small items (cables, mics) auto-pick a vendor. Big-ticket (full backline, lights) opens a coordination screen.</Step>
        </div>
        <div className="bg-acid text-ink p-5">
          <div className="font-mono text-[10px] uppercase tracking-wider mb-1">Last show savings</div>
          <div className="font-display text-3xl uppercase">$1,240</div>
          <div className="text-xs mt-1">avoided in rentals by using gear you already own</div>
        </div>
      </aside>
    </>
  );
}

function Step({ n, title, children }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[10px] text-acid">[{n}]</span>
        <span className="font-display uppercase tracking-wide text-white text-sm">{title}</span>
      </div>
      <p className="text-mute2 mt-1.5 leading-relaxed text-[13px]">{children}</p>
    </div>
  );
}

// ---- TECH RIDER ----
function Rider({ rider, setRider, riderFile, setRiderFile }) {
  const fileInputRef = React.useRef(null);

  function handleFile(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    // Revoke previous URL to avoid leaks
    if (riderFile && riderFile.url) URL.revokeObjectURL(riderFile.url);
    setRiderFile({
      name: f.name,
      type: f.type,
      size: f.size,
      url: URL.createObjectURL(f),
    });
    e.target.value = ""; // allow re-upload of same file
  }

  function clearFile() {
    if (riderFile && riderFile.url) URL.revokeObjectURL(riderFile.url);
    setRiderFile(null);
  }

  const isImage = riderFile && riderFile.type && riderFile.type.startsWith("image/");
  const isPdf = riderFile && riderFile.type === "application/pdf";

  return (
    <>
      <section className="lg:col-span-8 space-y-6">
        {/* UPLOAD */}
        <div>
          <SectionLabel num="01">Upload rider</SectionLabel>
          <p className="text-sm text-mute2 mt-2 mb-4 max-w-2xl">Drop in a PDF or image of your existing tech rider — RIDER attaches it verbatim to every outreach email and renders a preview below.</p>

          {!riderFile ? (
            <label
              htmlFor="rider-upload"
              className="border-2 border-dashed border-line2 hover:border-acid hover:bg-line/40 transition-colors flex flex-col items-center justify-center gap-3 p-10 cursor-pointer">
              <div className="w-12 h-12 bg-acid text-ink flex items-center justify-center">
                <Icon name="upload" size={22} />
              </div>
              <div className="font-display text-xl uppercase tracking-tight text-white">Drop your tech rider</div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-mute2">PDF · JPG · PNG · up to 10MB</div>
              <input
                ref={fileInputRef}
                id="rider-upload"
                type="file"
                accept=".pdf,image/*"
                onChange={handleFile}
                className="hidden"
              />
            </label>
          ) : (
            <div className="border-2 border-acid">
              {/* file header */}
              <div className="flex items-center justify-between gap-3 px-5 py-3 border-b-2 border-acid bg-acid/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 bg-acid text-ink flex items-center justify-center shrink-0">
                    <Icon name={isPdf ? "file-text" : "image"} size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display uppercase tracking-tight text-white truncate">{riderFile.name}</div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-0.5">
                      {(riderFile.size / 1024).toFixed(1)} KB · {riderFile.type || "unknown"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="rider-replace" className="cursor-pointer font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-white border border-line2 hover:border-white px-3 py-2 inline-flex items-center gap-1.5">
                    <Icon name="refresh-cw" size={12} /> Replace
                  </label>
                  <input id="rider-replace" type="file" accept=".pdf,image/*" onChange={handleFile} className="hidden" />
                  <button onClick={clearFile} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-pink border border-line2 hover:border-pink px-3 py-2 inline-flex items-center gap-1.5">
                    <Icon name="x" size={12} /> Remove
                  </button>
                </div>
              </div>

              {/* preview */}
              <div className="bg-ink">
                {isImage && (
                  <img src={riderFile.url} alt="Rider" className="w-full h-auto max-h-[640px] object-contain bg-line2" />
                )}
                {isPdf && (
                  <iframe src={riderFile.url} title="Rider PDF" className="w-full h-[640px] bg-line2 border-0" />
                )}
                {!isImage && !isPdf && (
                  <div className="p-8 text-center">
                    <div className="font-mono text-xs uppercase tracking-wider text-mute2">No inline preview for this file type.</div>
                    <a href={riderFile.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-acid font-mono text-xs uppercase tracking-wider hover:underline">
                      <Icon name="external-link" size={12} /> Open file
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TEXT RIDER */}
        <div>
          <SectionLabel num="02">Or type it out</SectionLabel>
          <p className="text-sm text-mute2 mt-2 mb-4 max-w-2xl">Sent verbatim to every venue and FOH engineer the assistant reaches out to. Use the upload above to attach a designed PDF — bookers respect specificity in both formats.</p>
          <textarea
            value={rider}
            onChange={(e) => setRider(e.target.value)}
            rows={18}
            className="w-full bg-transparent border-2 border-line2 p-5 font-mono text-[13px] text-white leading-relaxed focus:border-acid outline-none resize-none"
          />
        </div>
      </section>
      <aside className="lg:col-span-4 space-y-4">
        <SectionLabel num="03">Tips from RIDER</SectionLabel>
        <Tip>Specify <b className="text-white">booth monitor independence</b> — most bookers won't push back if you put it in writing.</Tip>
        <Tip>Always include <b className="text-white">power requirements</b> for modular / synth setups, with distance from the wall.</Tip>
        <Tip>Hospitality lives in the rider too. Mezcal &gt; vague "drinks."</Tip>
        <div className="bg-line p-5 mt-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">What gets attached</div>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2"><Icon name="check" size={12} className="text-acid" /><span className="text-white">Text rider</span><span className="text-mute2 text-xs ml-auto">always</span></li>
            <li className="flex items-center gap-2"><Icon name={riderFile ? "check" : "minus"} size={12} className={riderFile ? "text-acid" : "text-mute2"} /><span className="text-white">PDF / image attachment</span><span className={`text-xs ml-auto ${riderFile ? "text-acid" : "text-mute2"}`}>{riderFile ? "ready" : "none"}</span></li>
            <li className="flex items-center gap-2"><Icon name="check" size={12} className="text-acid" /><span className="text-white">Owned-gear inventory</span><span className="text-mute2 text-xs ml-auto">always</span></li>
          </ul>
        </div>
      </aside>
    </>
  );
}

function Tip({ children }) {
  return (
    <div className="border-l-2 border-acid pl-4 py-1 text-sm text-mute2 leading-relaxed">{children}</div>
  );
}

// ---- PREFERENCES ----
function Prefs() {
  return (
    <>
      <section className="lg:col-span-7 space-y-6">
        <SectionLabel num="01">Defaults the assistant uses</SectionLabel>
        <div className="border-2 border-line2 divide-y divide-line">
          <PrefRow k="Typical fee range" v={PREFERENCES.feeRange} />
          <PrefRow k="Preferred capacity" v={PREFERENCES.preferredCapacity} />
          <PrefRow k="Travel radius" v={PREFERENCES.travelRadius} />
          <PrefRow k="Blackout dates" v={PREFERENCES.blackoutDates.join(" · ")} />
        </div>
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="02">Auto-decisions</SectionLabel>
        <div className="space-y-2">
          {[
            ["Accept fees within ±15% of typical", true],
            ["Auto-reject Mon/Tues unless residency", true],
            ["Silent-rent items under $50", true],
            ["Auto-confirm if 1st choice replies yes", true],
            ["Open coordination screen for any rental >$200", true],
          ].map(([label, on]) => (
            <div key={label} className="flex items-center justify-between border border-line2 px-4 py-3">
              <span className="text-sm text-white">{label}</span>
              <div className={`w-10 h-5 rounded-full ${on ? "bg-acid" : "bg-line2"} relative`}>
                <div className={`absolute top-0.5 ${on ? "right-0.5" : "left-0.5"} w-4 h-4 rounded-full bg-ink`}></div>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

function PrefRow({ k, v }) {
  return (
    <div className="flex items-center justify-between px-5 py-4">
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</div>
      <div className="text-white font-display uppercase tracking-wide text-sm">{v}</div>
    </div>
  );
}

// ---- AUTOMATION (Negotiation Mode) ----
function Automation({ mode = "human", setMode }) {
  const isAuto = mode === "auto";
  return (
    <>
      <section className="lg:col-span-7 space-y-6">
        <SectionLabel num="01">Negotiation mode</SectionLabel>
        <p className="text-sm text-mute2 max-w-2xl">Controls how the engine behaves when a venue replies, when a timer expires, or when a backup needs to fire. You can switch any time — the change takes effect on the live dashboard immediately.</p>

        {/* Segmented control */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line2 border-2 border-line2">
          <ModeCard
            id="auto"
            active={isAuto}
            onClick={() => setMode && setMode("auto")}
            title="Full auto"
            tag="AI pilot"
            tone="pink"
            description="The system auto-responds to counters within your tier-2 financial preferences and auto-advances the waterfall the instant a timer expires."
            bullets={[
              "Auto-accept counters within preferences",
              "Auto-advance waterfall on timeout",
              "Dispatches drafts on a 5-min countdown",
            ]}
          />
          <ModeCard
            id="human"
            active={!isAuto}
            onClick={() => setMode && setMode("human")}
            title="Human confirm"
            tag="Copilot"
            tone="acid"
            description="The system pauses on every inbound venue response or waterfall trigger, generates a suggested draft, and waits for you."
            bullets={[
              "Halt on every inbound reply",
              "Halt on every timer expiry",
              "Drafts stay queued until you send",
            ]}
          />
        </div>

        {/* Tier-2 fee preferences (informational) */}
        <div className="border-2 border-line2 p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">Tier-2 financial preferences <span className="text-mute"> · used in Full auto</span></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Tier k="Acceptable fee floor" v="$2,200" />
            <Tier k="Acceptable door split floor" v="60 / 40" />
            <Tier k="Slot tolerance" v="±1 hr" />
          </div>
        </div>
      </section>

      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="02">Live indicator</SectionLabel>
        <div className="border-2 border-line2 p-6 space-y-4">
          <div className="flex items-center gap-3">
            {isAuto ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-pink pulse-dot"></span>
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-pink">Bot routing active</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-white"></span>
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white">Awaiting operator</span>
              </>
            )}
          </div>
          <p className="text-sm text-mute2 leading-relaxed">This indicator pins to the top of your live dashboard so you always know who's driving — RIDER, or you.</p>
        </div>

        <div className="bg-line p-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">When in doubt</div>
          <p className="text-sm text-mute2 leading-relaxed">Human confirm is the safer default for new venue relationships, your first booking with someone, or any night where you'd want eyes on every word the bot sends.</p>
        </div>
      </aside>
    </>
  );
}

function ModeCard({ active, onClick, title, tag, tone, description, bullets }) {
  const toneMap = { acid: "text-acid", pink: "text-pink", amber: "text-amber" };
  return (
    <button onClick={onClick} className={`text-left p-6 transition-colors ${active ? "bg-ink ring-2 ring-inset ring-acid" : "bg-ink hover:bg-line/40"}`}>
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{tag}</div>
        {active && <span className="font-mono text-[10px] uppercase tracking-wider text-acid">★ Active</span>}
      </div>
      <div className={`font-display text-3xl uppercase tracking-tight ${toneMap[tone] || "text-white"}`}>{title}</div>
      <p className="text-sm text-mute2 leading-relaxed mt-3">{description}</p>
      <ul className="mt-4 space-y-1.5">
        {bullets.map((b) => (
          <li key={b} className="font-mono text-[11px] uppercase tracking-wider text-white flex items-center gap-2">
            <Icon name={active ? "check" : "minus"} size={11} className={active ? "text-acid" : "text-mute"} />
            {b}
          </li>
        ))}
      </ul>
    </button>
  );
}

function Tier({ k, v }) {
  return (
    <div className="border border-line2 p-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</div>
      <div className="font-display text-base uppercase tracking-tight mt-1">{v}</div>
    </div>
  );
}

window.ProfileScreen = ProfileScreen;
