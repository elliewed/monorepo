// CONFIRM EVENT DETAILS — 1-to-1 structural nod to nowadays.ai/131/confirm-event-details
// Dice.fm visual treatment. Everything pre-filled, single CTA to kick off all outreach.

const { useState: useStateConfirm } = React;

function ConfirmScreen({ onKickoff, onBack }) {
  const [logTab, setLogTab] = useStateConfirm("drafts"); // drafts | replies
  const [drafts, setDrafts] = useStateConfirm(OUTBOUND_DRAFTS);
  const [editingId, setEditingId] = useStateConfirm(null);
  const [editingBody, setEditingBody] = useStateConfirm("");

  // Cost breakdown derived from data
  const costs = [
    { k: "Venue guarantee", v: "$2,600", note: "BASEMENT 51 — 70/30 door upside on top" },
    { k: "Drummer (Mara Banks)", v: "$650", note: "Hybrid kit, 30m line check" },
    { k: "Bassist (Eli Ramos)", v: "$550", note: "Upright + Moog Sub37" },
    { k: "Marketer (Afterhours Collective)", v: "$800", note: "Risograph + newsletter + IG" },
    { k: "Backline rental (Gotham)", v: "$91", note: "Modular DI + SM58 + boom stand" },
    { k: "Travel & contingency", v: "$200", note: "Estimated" },
  ];
  const total = costs.reduce((s, c) => s + parseInt(c.v.replace(/[^0-9]/g, ""), 10), 0);

  return (
    <div className="min-h-screen pb-32">
      {/* HEADER */}
      <header className="px-6 lg:px-12 pt-10 pb-8 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">Final review · Step 08 / 09</div>
            <h1 className="font-display text-5xl lg:text-7xl xl:text-8xl leading-[.88] uppercase tracking-tight">
              Confirm the show.<br/>
              <span className="text-acid">Kick off outreach.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-mute2 text-base">Everything below is pre-filled. Press the big button — RIDER pings all 4 venues, both band slots, the marketer and Gotham in parallel. First yes locks each piece. You'll watch it land on the dashboard.</p>
          </div>
          <div className="flex items-center gap-3">
            <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>
          </div>
        </div>
      </header>

      {/* SUMMARY STRIP — Dice-style giant info row */}
      <section className="px-6 lg:px-12 py-8 border-b-2 border-line2">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-6">
          <SumItem k="ARTIST" v={ARTIST.stageName} sub="Headline · 60 min set" />
          <SumItem k="ROOM" v="BASEMENT 51" sub="Bushwick · Cap 420" />
          <SumItem k="DATE" v="Sat Jun 14" sub="2026 · 1am slot · 4am close" />
          <SumItem k="DOORS" v="10:00 PM" sub="Load-in 3pm" />
          <SumItem k="TOTAL COST" v={`$${total.toLocaleString()}`} accent sub="Pre-tax / pre-door upside" />
        </div>
      </section>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-10">

        {/* LEFT COLUMN */}
        <section className="lg:col-span-8 space-y-10">

          {/* SECTION: VENUE & ROOM */}
          <Block num="01" title="The Room" status="Negotiated">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line border border-line2">
              <div className="bg-ink p-5 sm:col-span-2 relative">
                <div className="aspect-[16/9] -mx-5 -mt-5 mb-4 relative">
                  <VenueImage src={VENUES[0].image} name={VENUES[0].name} className="absolute inset-0 w-full h-full" textSize="text-4xl" />
                </div>
                <div className="font-mono text-[10px] text-acid uppercase tracking-wider">{VENUES[0].neighborhood}</div>
                <div className="font-display text-3xl uppercase tracking-tight mt-1">{VENUES[0].name}</div>
                <p className="mt-3 text-sm text-mute2 leading-relaxed">Late license to 4am. Funktion-One Resolution 5. House FOH engineer. Negotiated $2,600 guarantee + 70/30 door split after one counter.</p>
              </div>
              <div className="bg-ink p-5 space-y-4">
                <ConfirmKV k="Fee (final)" v="$2,600" accent />
                <ConfirmKV k="Door split" v="70 / 30" />
                <ConfirmKV k="Capacity" v="420" />
                <ConfirmKV k="License" v="4am" />
                <ConfirmKV k="In-house FOH" v="Yes" />
              </div>
            </div>
          </Block>

          {/* SECTION: GEAR — split by source */}
          <Block num="02" title="Gear breakdown" status="Auto-matched">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-line border border-line2">
              <GearColumn title="Owned (you)" icon="check" tone="acid"
                items={EQUIPMENT_MATCHER.filter(g => g.source === "owned").map(g => g.item)} />
              <GearColumn title="In-house (room)" icon="building" tone="white"
                items={EQUIPMENT_MATCHER.filter(g => g.source === "venue").map(g => g.item)} />
              <GearColumn title="Auto-rented" icon="alert-triangle" tone="amber"
                items={EQUIPMENT_MATCHER.filter(g => g.source === "rented").map(g => `${g.item}  +$${g.cost}`)} />
            </div>
          </Block>

          {/* SECTION: LINEUP */}
          <Block num="03" title="Confirmed lineup" status="Holds out">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LineupCard role="HEADLINE" name={ARTIST.stageName} sub="60-min hybrid set · 1am slot" fee="—" status="confirmed" you />
              <LineupCard role="OPENER" name="TBD · venue pick" sub="30-min set · 11:30pm slot" fee="venue-paid" status="drafted" />
              <LineupCard role="DRUMS" name="Mara Banks" sub="Hybrid kit · 30m line check" fee="$650" status="drafted" />
              <LineupCard role="BASS" name="Eli Ramos" sub="Upright + Moog Sub37" fee="$550" status="drafted" />
            </div>
          </Block>

          {/* SECTION: PROMO */}
          <Block num="04" title="Promo plan" status="Ready">
            <div className="border-2 border-line2 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-mono text-[10px] text-acid uppercase tracking-wider">Marketer</div>
                  <div className="font-display text-2xl uppercase tracking-tight mt-1">AFTERHOURS COLLECTIVE</div>
                  <div className="text-sm text-mute2 mt-1">42K combined IG / mailing list · $800 flat</div>
                </div>
                <StatusPill status="drafted" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line mt-5 border-t border-line">
                <PromoCol k="T-21" v="Risograph flyer prints" />
                <PromoCol k="T-10" v="Newsletter blast (12K)" />
                <PromoCol k="T-3" v="3 IG carousels + paid push" />
              </div>
            </div>
          </Block>

          {/* SECTION: LOAD-IN & SET TIMES */}
          <Block num="05" title="Load-in & set times" status="Locked">
            <div className="border border-line2 divide-y divide-line">
              {[
                { t: "15:00", e: "Backline delivery — Gotham", who: "Gotham Backline" },
                { t: "15:30", e: "Load-in begins", who: "Artist + crew" },
                { t: "17:00", e: "Soundcheck (KAIRO NULL)", who: "FOH + Mara + Eli" },
                { t: "22:00", e: "Doors", who: "Venue" },
                { t: "23:30", e: "Opener set", who: "venue's pick" },
                { t: "01:00", e: "Headline set — 60 min", who: "KAIRO NULL" },
                { t: "04:00", e: "Hard close", who: "Venue" },
              ].map((r) => (
                <div key={r.t} className="grid grid-cols-12 items-center px-5 py-3 hover:bg-line/50">
                  <div className="col-span-2 font-mono text-base text-acid">{r.t}</div>
                  <div className="col-span-6 text-white">{r.e}</div>
                  <div className="col-span-4 text-right font-mono text-[11px] uppercase tracking-wider text-mute2">{r.who}</div>
                </div>
              ))}
            </div>
          </Block>

          {/* SECTION: OUTBOUND DRAFTS / REPLIES */}
          <Block num="06" title="Outbound drafts" status="Pre-flight">
            {/* Engine rules summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-line2 border border-line2 mb-4">
              <div className="bg-ink p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-acid mb-2 flex items-center gap-2">
                  <Icon name="workflow" size={12} /> Sequential waterfall activated
                </div>
                <div className="text-sm text-white">Venue · Drums · Bass</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-1">24h exclusive window each · first yes locks the slot</div>
              </div>
              <div className="bg-ink p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2 flex items-center gap-2">
                  <Icon name="git-branch" size={12} /> Parallel queued · awaiting venue date lock
                </div>
                <div className="text-sm text-white">Marketer · Backline rental</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-1">Both fire the second the venue hits HOLD or CONFIRMED</div>
              </div>
            </div>

            <div className="flex items-stretch gap-px bg-line2 mb-4 w-fit">
              <button onClick={() => setLogTab("drafts")}
                className={`px-4 py-2 font-mono text-[11px] uppercase tracking-wider ${logTab === "drafts" ? "bg-acid text-ink" : "bg-ink text-mute2 hover:text-white"}`}>
                Drafts <span className="opacity-60">({drafts.length})</span>
              </button>
              <button onClick={() => setLogTab("replies")}
                className={`px-4 py-2 font-mono text-[11px] uppercase tracking-wider ${logTab === "replies" ? "bg-acid text-ink" : "bg-ink text-mute2 hover:text-white"}`}>
                Replies <span className="opacity-60">({INBOUND_REPLIES.length})</span>
              </button>
            </div>

            {logTab === "drafts" && (
              <div className="border border-line2 divide-y divide-line">
                {drafts.map((d) => (
                  <DraftRow key={d.id} d={d}
                    editing={editingId === d.id}
                    editBody={editingBody}
                    onEdit={() => { setEditingId(d.id); setEditingBody(d.body); }}
                    onCancel={() => setEditingId(null)}
                    onSave={() => {
                      setDrafts(drafts.map((x) => x.id === d.id ? { ...x, body: editingBody } : x));
                      setEditingId(null);
                    }}
                    onSend={() => setDrafts(drafts.map((x) => x.id === d.id ? { ...x, sent: true, sentAt: "Just now" } : x))}
                    setBody={setEditingBody}
                  />
                ))}
              </div>
            )}
            {logTab === "replies" && (
              <div className="border border-line2 divide-y divide-line">
                {INBOUND_REPLIES.map((r, i) => (
                  <ReplyRow key={i} r={r} />
                ))}
              </div>
            )}
          </Block>

        </section>

        {/* RIGHT COLUMN — sticky cost breakdown + CTA */}
        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-6 space-y-6">

            {/* Cost breakdown */}
            <div className="border-2 border-white">
              <div className="px-5 py-4 border-b-2 border-white bg-white text-ink">
                <div className="font-mono text-[10px] uppercase tracking-wider">Total cost</div>
                <div className="font-display text-5xl uppercase tracking-tight leading-none mt-1">${total.toLocaleString()}</div>
              </div>
              <div className="divide-y divide-line">
                {costs.map((c) => (
                  <div key={c.k} className="px-5 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="text-sm text-white">{c.k}</div>
                      <div className="font-mono text-base text-acid">{c.v}</div>
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-1">{c.note}</div>
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 border-t-2 border-line2 bg-line/30">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-sm uppercase tracking-wider text-mute2">Projected door upside</span>
                  <span className="font-mono text-acid">+$1,260</span>
                </div>
              </div>
            </div>

            {/* COACHING */}
            <div className="border-2 border-line2 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Icon name="sparkles" size={14} className="text-acid" />
                <div className="font-mono text-[10px] uppercase tracking-wider text-acid">Coaching</div>
              </div>
              <ul className="space-y-3">
                {COACHING.map((c, i) => (
                  <li key={i} className="text-sm text-mute2 leading-relaxed pl-3 border-l-2 border-acid/40">{c}</li>
                ))}
              </ul>
            </div>

            {/* CTA — new copy */}
            <button
              onClick={onKickoff}
              className="w-full bg-acid text-ink hover:bg-white py-7 group transition-colors">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] opacity-70">Press to start outreach</div>
              <div className="font-display text-3xl lg:text-4xl uppercase tracking-tight mt-1 flex items-center justify-center gap-3">
                Initialize automated engine
                <Icon name="zap" size={28} />
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider opacity-70 mt-1">3 sequential threads (venue · drums · bass) · 2 parallel gated on venue lock. Venue pitch sends first.</div>
            </button>

            <div className="text-center text-xs text-mute2 leading-relaxed">
              <Icon name="shield-check" size={12} className="inline-block mr-1 text-acid" />
              You can cancel any outreach thread before a "yes" lands.
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

// ---- helpers ----
function SumItem({ k, v, sub, accent }) {
  return (
    <div>
      <div className="font-mono text-[10px] text-mute2 uppercase tracking-wider mb-2">{k}</div>
      <div className={`font-display text-2xl lg:text-3xl uppercase tracking-tight leading-none ${accent ? "text-acid" : "text-white"}`}>{v}</div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-2">{sub}</div>
    </div>
  );
}

function Block({ num, title, status, children }) {
  return (
    <section>
      <div className="flex items-baseline justify-between mb-4 gap-3">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[11px] text-acid font-bold">[{num}]</span>
          <h2 className="font-display text-xl lg:text-2xl uppercase tracking-[0.05em]">{title}</h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-mute2 px-2 py-1 border border-line2">{status}</span>
      </div>
      {children}
    </section>
  );
}

function ConfirmKV({ k, v, accent }) {
  return (
    <div className="flex items-baseline justify-between border-b border-line pb-2 last:border-b-0 last:pb-0">
      <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</span>
      <span className={`text-sm ${accent ? "font-display text-acid text-lg" : "text-white"}`}>{v}</span>
    </div>
  );
}

function GearColumn({ title, items, icon, tone }) {
  const toneMap = { acid: "text-acid", white: "text-white", amber: "text-amber" };
  return (
    <div className="bg-ink p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon name={icon} size={14} className={toneMap[tone]} />
        <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-white">{title}</h3>
        <span className="text-mute2 font-mono text-[10px]">{items.length}</span>
      </div>
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it} className="text-sm text-mute2 leading-snug pl-3 border-l-2 border-line2">{it}</li>
        ))}
      </ul>
    </div>
  );
}

function LineupCard({ role, name, sub, fee, status, you }) {
  return (
    <div className={`border-2 ${you ? "border-acid" : "border-line2"} p-4`}>
      <div className="flex items-center justify-between gap-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{role}</div>
        <StatusPill status={status} />
      </div>
      <div className={`font-display text-xl uppercase tracking-tight mt-2 ${you ? "text-acid" : "text-white"}`}>{name}</div>
      <div className="text-xs text-mute2 mt-1">{sub}</div>
      <div className="mt-3 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
        <span className="text-mute2">Fee</span>
        <span className={you ? "text-acid" : "text-white"}>{fee}</span>
      </div>
    </div>
  );
}

function PromoCol({ k, v }) {
  return (
    <div className="bg-ink px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-acid">{k}</div>
      <div className="text-sm text-white mt-1">{v}</div>
    </div>
  );
}

function LogRow({ e }) {
  const isAssistantOut = /ASSISTANT →/.test(e.actor);
  return (
    <div className={`px-4 py-3 border-b border-line last:border-b-0 ${isAssistantOut ? "" : "bg-line/30"}`}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{e.t}</span>
        <span className={`font-mono text-[10px] uppercase tracking-wider ${isAssistantOut ? "text-acid" : "text-white"}`}>{e.actor}</span>
      </div>
      <div className="text-sm text-white leading-snug">{e.line}</div>
    </div>
  );
}

// =================================================================
// DRAFT ROW — outbound message ready for artist review
// =================================================================
function DraftRow({ d, editing, editBody, onEdit, onCancel, onSave, onSend, setBody }) {
  const [expanded, setExpanded] = useStateConfirm(false);
  const showBody = editing || expanded;
  return (
    <div className={`px-4 py-3 ${d.sent ? "" : "bg-amber/[0.04]"}`}>
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusPill status={d.sent ? "sent" : "drafted"} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">→ {d.to}</span>
            {d.sent && <span className="font-mono text-[10px] uppercase tracking-wider text-acid">{d.sentAt}</span>}
          </div>
          <div className="text-sm text-white mt-1 truncate">{d.subject}</div>
        </div>
        <button onClick={() => setExpanded((v) => !v)} className="text-mute2 hover:text-white shrink-0">
          <Icon name={showBody ? "chevron-up" : "chevron-down"} size={14} />
        </button>
      </div>

      {showBody && (
        <div className="mt-3 pl-1">
          {editing ? (
            <textarea
              value={editBody}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              className="w-full bg-transparent border-2 border-acid px-4 py-3 font-mono text-[13px] text-white leading-relaxed focus:border-acid outline-none resize-none"
            />
          ) : (
            <pre className="font-mono text-[12px] text-white leading-relaxed whitespace-pre-wrap bg-line/40 border border-line2 p-4">{d.body}</pre>
          )}

          {!d.sent && (
            <div className="mt-3 flex items-center justify-end gap-2">
              {editing ? (
                <>
                  <Btn kind="bare" onClick={onCancel}>Cancel</Btn>
                  <Btn kind="ghost" size="sm" icon="check" onClick={onSave}>Save edits</Btn>
                  <Btn kind="primary" size="sm" icon="send" onClick={() => { onSave(); onSend(); }}>Save & send</Btn>
                </>
              ) : (
                <>
                  <Btn kind="ghost" size="sm" icon="pencil" onClick={onEdit}>Edit before sending</Btn>
                  <Btn kind="primary" size="sm" icon="send" onClick={onSend}>Send as-is</Btn>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// =================================================================
// REPLY ROW — incoming response from venue/collab
// =================================================================
function ReplyRow({ r }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-3 mb-1 flex-wrap">
        <div className="flex items-center gap-2">
          <StatusPill status={r.status} />
          <span className="font-mono text-[10px] uppercase tracking-wider text-white">← {r.from}</span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{r.t}</span>
      </div>
      <div className="text-sm text-white italic leading-snug">"{r.line}"</div>
    </div>
  );
}

function RiskRow({ label }) { // legacy, kept for safety
  return (
    <div className="flex items-center gap-2">
      <Icon name="circle-alert" size={12} className="text-amber shrink-0" />
      <span className="text-xs text-mute2">{label}</span>
    </div>
  );
}

window.ConfirmScreen = ConfirmScreen;
