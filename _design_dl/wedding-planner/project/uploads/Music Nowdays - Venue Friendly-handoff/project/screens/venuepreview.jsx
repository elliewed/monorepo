// VENUE PREVIEW — what bookers see when RIDER pitches them.
// Token-linked, no login. Same brutalist treatment as the artist side.

const { useState: useStateVP } = React;

function VenuePreviewScreen({ venue, onBack }) {
  if (!venue) {
    return (
      <div className="min-h-screen flex items-center justify-center text-mute2 font-mono text-sm uppercase tracking-wider">
        No venue selected. <button onClick={onBack} className="ml-2 underline text-acid">Back</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24">
      {/* TOKEN-LINK HEADER STRIP */}
      <div className="bg-acid text-ink border-b-2 border-ink">
        <div className="px-6 lg:px-12 py-2 flex items-center justify-between gap-3 flex-wrap">
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] flex items-center gap-2">
            <Icon name="key" size={12} />
            <span>Offer via RIDER · KAIRO NULL → {venue.name}</span>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-wider opacity-70">Token-linked · no login · expires in 72h</div>
        </div>
      </div>

      {/* BACK ACTION (artist side) */}
      <div className="px-6 lg:px-12 py-3 border-b border-line flex items-center justify-between">
        <button onClick={onBack} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-white flex items-center gap-2">
          <Icon name="arrow-left" size={12} /> Back to coordination
        </button>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">YOU'RE PREVIEWING THE BOOKER'S VIEW</div>
      </div>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-10">

        {/* LEFT — Artist card + draw history + history at this venue */}
        <section className="lg:col-span-7 space-y-10">

          {/* Artist card */}
          <Block num="01" title="The artist">
            <div className="border-2 border-line2 grid grid-cols-1 sm:grid-cols-12 gap-px bg-line2">
              {/* Photo block */}
              <div className="sm:col-span-4 bg-ink relative aspect-square sm:aspect-auto flex items-center justify-center" style={{ backgroundImage: "repeating-linear-gradient(45deg, #1a1a1a 0, #1a1a1a 14px, #0e0e0e 14px, #0e0e0e 28px)" }}>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-32 h-32 bg-acid text-ink flex items-center justify-center font-display text-7xl">{ARTIST.avatar}</div>
                </div>
                <div className="absolute bottom-2 left-2 font-mono text-[9px] uppercase tracking-wider text-mute2">Press shot — replace</div>
              </div>
              <div className="sm:col-span-8 bg-ink p-5 space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-acid">Stage name</div>
                <h2 className="font-display text-4xl lg:text-5xl uppercase tracking-tight leading-none">{ARTIST.stageName}</h2>
                <div className="text-sm text-mute2">{ARTIST.genre} · {ARTIST.city} · plays {ARTIST.instruments.join(" / ")}</div>
                <p className="text-sm text-white leading-relaxed pt-2 border-t border-line">
                  House / breaks producer & live performer from Brooklyn. Hybrid sets blending modular hardware, CDJs, and live drum + bass. EPs on Sounds of Salt and AceMo's Hibiscus archive. 47 shows in NYC, LA, Berlin, CDMX over the last 24 months.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {[
                    { p: "spotify", l: "open.spotify.com/artist/kaironull" },
                    { p: "soundcloud", l: "soundcloud.com/kaironull" },
                    { p: "instagram", l: "instagram.com/kaironull" },
                  ].map((s) => (
                    <a key={s.p} href="#" onClick={(e) => e.preventDefault()} className="inline-flex items-center gap-2 px-3 py-2 border border-line2 hover:border-acid font-mono text-[10px] uppercase tracking-wider text-white">
                      <Icon name={s.p === "spotify" ? "music" : s.p === "soundcloud" ? "cloud" : "instagram"} size={12} />
                      {s.p}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </Block>

          {/* Draw history at comparable rooms */}
          <Block num="02" title="Recent draw · comparable rooms">
            <div className="border-2 border-line2 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b-2 border-line2 bg-line/40">
                    <Th>Date</Th>
                    <Th>Room</Th>
                    <Th right>Cap</Th>
                    <Th right>Sold</Th>
                    <Th right>% cap</Th>
                  </tr>
                </thead>
                <tbody className="font-mono text-sm">
                  {DRAW_HISTORY.map((r, i) => (
                    <tr key={i} className="border-b border-line last:border-b-0 hover:bg-line/30">
                      <Td>{r.date}</Td>
                      <Td>{r.venue}</Td>
                      <Td right>{r.cap}</Td>
                      <Td right>{r.sold}</Td>
                      <Td right accent={r.pct >= 85}>{r.pct}%</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Block>

          {/* Prior history at THIS venue */}
          <Block num="03" title={`What we owe each other · ${venue.name}`}>
            {venue.relationship && venue.relationship.priorShows > 0 ? (
              <>
                <div className="grid grid-cols-3 gap-px bg-line2 border border-line2 mb-4">
                  <RelStat k="Prior shows" v={venue.relationship.priorShows} />
                  <RelStat k="Holds honored" v={`${venue.relationship.datesHeldHonored} / ${venue.relationship.datesHeldHonored + venue.relationship.datesHeldCancelled}`} />
                  <RelStat k="Avg reply" v={venue.relationship.bookerResponseHrs ? `${venue.relationship.bookerResponseHrs}hrs` : "—"} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-line2 border border-line2">
                  <OwedColumn title={`${venue.name} → KAIRO NULL`} items={venue.relationship.owedToArtist} empty="Nothing pending from your side." />
                  <OwedColumn title={`KAIRO NULL → ${venue.name}`} items={venue.relationship.owedToVenue} empty="Nothing pending from our side." />
                </div>
              </>
            ) : (
              <div className="border-2 border-dashed border-line2 px-6 py-10 text-center">
                <Icon name="circle-help" size={28} className="text-mute2 mb-3" />
                <div className="font-display text-2xl uppercase tracking-tight text-white">First show together</div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-mute2 mt-2 max-w-md mx-auto">No prior history at {venue.name}. RIDER attaches comparable-room draw above as the working baseline.</div>
              </div>
            )}
          </Block>
        </section>

        {/* RIGHT — The ask + actions */}
        <aside className="lg:col-span-5">
          <div className="lg:sticky lg:top-6 space-y-4">
            <Block num="04" title="The ask">
              <div className="border-2 border-acid">
                <div className="px-5 py-4 border-b-2 border-acid bg-acid text-ink">
                  <div className="font-mono text-[10px] uppercase tracking-wider opacity-70">Headline · 60-min set</div>
                  <div className="font-display text-3xl lg:text-4xl uppercase tracking-tight leading-none mt-1">Sat Jun 14, 2026</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider opacity-70 mt-2">Doors 10pm · headline 1am · 4am close</div>
                </div>
                <div className="divide-y divide-line">
                  <AskRow k="Requested fee" v="$2,800 guarantee" accent />
                  <AskRow k="Door split" v="70 / 30" />
                  <AskRow k="Set length" v="60 minutes" />
                  <AskRow k="Opener" v="Venue's pick — comp slot" />
                  <AskRow k="Tech needs" v="Funktion rig, in-house FOH, late license" />
                  <AskRow k="Hospitality" v="Mezcal + sparkling, green room from 6pm" />
                </div>
              </div>
            </Block>

            <BookerActions venue={venue} />

            <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 text-center">
              <Icon name="shield-check" size={12} className="inline-block mr-1 text-acid" />
              All actions auto-update RIDER. No reply email needed.
            </div>
          </div>
        </aside>

      </main>
    </div>
  );
}

// =================================================================
// FOUR ACTIONS — Hold / Confirm / Counter / Talk
// =================================================================
function BookerActions({ venue }) {
  const [mode, setMode] = useStateVP(null); // null | 'hold' | 'counter' | 'talk' | 'confirmed'

  if (mode === "confirmed") {
    return (
      <div className="border-2 border-acid bg-acid/[0.07] p-6 text-center space-y-2">
        <Icon name="check-check" size={36} className="text-acid mx-auto" />
        <div className="font-display text-2xl uppercase tracking-tight">Confirmed.</div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">RIDER notified the artist + dropped all backups.</div>
        <button onClick={() => setMode(null)} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-white mt-2">Reset preview</button>
      </div>
    );
  }

  if (mode === "hold") return <HoldForm onCancel={() => setMode(null)} onConfirm={() => setMode("confirmed")} />;
  if (mode === "counter") return <CounterForm venue={venue} onCancel={() => setMode(null)} onConfirm={() => setMode("confirmed")} />;
  if (mode === "talk") return <TalkForm onCancel={() => setMode(null)} onConfirm={() => setMode("confirmed")} />;

  return (
    <div className="grid grid-cols-2 gap-px bg-line2 border-2 border-line2">
      <ActionBtn label="Hold the date"   icon="calendar-plus"   onClick={() => setMode("hold")}     tone="amber" />
      <ActionBtn label="Confirm as-is"   icon="check-check"     onClick={() => setMode("confirmed")} tone="acid"  primary />
      <ActionBtn label="Counter"          icon="git-merge"      onClick={() => setMode("counter")}   tone="fuchsia" />
      <ActionBtn label="Let's talk"       icon="phone"          onClick={() => setMode("talk")}      tone="sky" />
    </div>
  );
}

function ActionBtn({ label, icon, onClick, tone, primary }) {
  const map = {
    acid: "bg-acid text-ink hover:bg-white",
    amber: "bg-ink text-amber hover:bg-amber hover:text-ink",
    fuchsia: "bg-ink text-fuchsia-400 hover:bg-fuchsia-400 hover:text-ink",
    sky: "bg-ink text-sky-400 hover:bg-sky-400 hover:text-ink",
  };
  return (
    <button onClick={onClick} className={`p-5 ${map[tone]} flex flex-col items-start gap-2 transition-colors`}>
      <Icon name={icon} size={20} />
      <div className="font-display text-lg uppercase tracking-tight leading-tight text-left">{label}</div>
    </button>
  );
}

function HoldForm({ onCancel, onConfirm }) {
  const [until, setUntil] = useStateVP("2026-05-25");
  return (
    <FormCard title="Soft hold until" accent="amber" onCancel={onCancel}>
      <input type="date" value={until} onChange={(e) => setUntil(e.target.value)}
        className="w-full bg-transparent border-2 border-line2 px-4 py-3 font-mono text-sm text-white focus:border-amber outline-none" />
      <p className="text-xs text-mute2 mt-2">RIDER pauses outreach to other rooms until {until}. Artist confirms 48h before expiry.</p>
      <div className="flex items-center justify-end gap-2 mt-4">
        <Btn kind="bare" onClick={onCancel}>Cancel</Btn>
        <Btn kind="primary" size="md" icon="calendar-plus" onClick={onConfirm}>Place hold</Btn>
      </div>
    </FormCard>
  );
}

function CounterForm({ venue, onCancel, onConfirm }) {
  const [fee, setFee] = useStateVP("2400");
  const [split, setSplit] = useStateVP("70/30");
  const [date, setDate] = useStateVP("2026-06-14");
  const [notes, setNotes] = useStateVP("Can do $2,400 + 70/30. Late slot is yours. Booth monitor is independent.");
  return (
    <FormCard title="Counter the offer" accent="fuchsia" onCancel={onCancel}>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Field2 label="Counter fee $">
          <input type="number" value={fee} onChange={(e) => setFee(e.target.value)}
            className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
        </Field2>
        <Field2 label="Door split">
          <input value={split} onChange={(e) => setSplit(e.target.value)}
            className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
        </Field2>
      </div>
      <Field2 label="Counter date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
      </Field2>
      <Field2 label="Notes for artist">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
          className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none resize-none" />
      </Field2>
      <div className="flex items-center justify-end gap-2 mt-4">
        <Btn kind="bare" onClick={onCancel}>Cancel</Btn>
        <Btn kind="primary" size="md" icon="send" onClick={onConfirm}>Send counter</Btn>
      </div>
    </FormCard>
  );
}

function TalkForm({ onCancel, onConfirm }) {
  const slots = ["Tue May 19 · 3:00pm", "Tue May 19 · 5:00pm", "Wed May 20 · 11:00am", "Wed May 20 · 2:00pm", "Thu May 21 · 4:00pm"];
  const [pick, setPick] = useStateVP(slots[0]);
  return (
    <FormCard title="Schedule a call" accent="sky" onCancel={onCancel}>
      <div className="text-xs text-mute2 mb-3">Pick a 15-min slot in the artist's calendar.</div>
      <div className="space-y-1">
        {slots.map((s) => (
          <button key={s} onClick={() => setPick(s)} className={`w-full text-left px-3 py-2 border ${pick === s ? "border-sky-400 bg-sky-400/10 text-white" : "border-line2 text-mute2 hover:text-white hover:border-white"} font-mono text-sm`}>
            {s}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 mt-4">
        <Btn kind="bare" onClick={onCancel}>Cancel</Btn>
        <Btn kind="primary" size="md" icon="phone" onClick={onConfirm}>Book slot</Btn>
      </div>
    </FormCard>
  );
}

function FormCard({ title, accent, children, onCancel }) {
  const map = { amber: "border-amber/60", fuchsia: "border-fuchsia-500/60", sky: "border-sky-400/60" };
  return (
    <div className={`border-2 ${map[accent]} p-5`}>
      <div className="flex items-center justify-between mb-3">
        <div className="font-display text-lg uppercase tracking-tight">{title}</div>
        <button onClick={onCancel} className="text-mute2 hover:text-white"><Icon name="x" size={14} /></button>
      </div>
      {children}
    </div>
  );
}

function Field2({ label, children }) {
  return (
    <div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1 mt-2">{label}</div>
      {children}
    </div>
  );
}

// =================================================================
// SHARED bits
// =================================================================
function Block({ num, title, children }) {
  return (
    <section>
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-[11px] text-acid font-bold">[{num}]</span>
        <h2 className="font-display text-xl lg:text-2xl uppercase tracking-[0.05em]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Th({ children, right }) {
  return <th className={`px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-mute2 ${right ? "text-right" : ""}`}>{children}</th>;
}
function Td({ children, right, accent }) {
  return <td className={`px-4 py-2.5 ${right ? "text-right" : ""} ${accent ? "text-acid" : "text-white"}`}>{children}</td>;
}

function AskRow({ k, v, accent }) {
  return (
    <div className="flex items-baseline justify-between px-5 py-3 gap-3">
      <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</span>
      <span className={`text-sm text-right ${accent ? "font-display text-acid text-lg" : "text-white"}`}>{v}</span>
    </div>
  );
}

function RelStat({ k, v }) {
  return (
    <div className="bg-ink p-4">
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</div>
      <div className="font-display text-2xl uppercase tracking-tight mt-1">{v}</div>
    </div>
  );
}

function OwedColumn({ title, items, empty }) {
  return (
    <div className="bg-ink p-5">
      <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-3">{title}</div>
      {items && items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((it, i) => (
            <li key={i} className="text-sm text-white leading-snug pl-3 border-l-2 border-acid/50">{it}</li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-mute2">{empty}</div>
      )}
    </div>
  );
}

// Mock draw history at comparable rooms
const DRAW_HISTORY = [
  { date: "Mar 22, 2026", venue: "BASEMENT 51 (Brooklyn)", cap: 420, sold: 380, pct: 90 },
  { date: "Jan 11, 2026", venue: "Trans-Pecos (Queens)",   cap: 380, sold: 305, pct: 80 },
  { date: "Nov 14, 2025", venue: "Public Records",          cap: 350, sold: 350, pct: 100 },
  { date: "Sep 06, 2025", venue: "Ground Zero (Queens)",    cap: 350, sold: 290, pct: 83 },
  { date: "Aug 23, 2025", venue: "BASEMENT 51 (Brooklyn)",  cap: 420, sold: 410, pct: 98 },
  { date: "Jun 02, 2025", venue: "Elsewhere · Hall",        cap: 600, sold: 480, pct: 80 },
];

window.VenuePreviewScreen = VenuePreviewScreen;
