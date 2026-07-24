// planner-confirm.jsx — Confirm (summary + cost + drafts), Gatekeeper (edit pitches), VenuePreview.
const { useState: useStateConfirm } = React;

function ConfirmScreen({ onKickoff, onBack, vendors }) {
  const [logTab, setLogTab] = useStateConfirm("drafts");
  const [drafts, setDrafts] = useStateConfirm(window.OUTBOUND_DRAFTS);
  const [editingId, setEditingId] = useStateConfirm(null);
  const [editingBody, setEditingBody] = useStateConfirm("");

  const costs = [
    { k: "Venue — Cheakamus Grove", v: "$35,400", note: "Riverside · pavilion comped · 25% deposit" },
    { k: "Catering — Bearfoot (in venue)", v: "incl.", note: "Plated 3-course, 80 guests" },
    { k: "Photography — Coast Mountain", v: "$5,200", note: "2 shooters · 9 hrs · golden hour" },
    { k: "Florals — Lillooet", v: "$6,800", note: "Arch + 9 tables + bouquets" },
    { k: "Music — Sea-to-Sky Sound", v: "$3,400", note: "DJ + live sax · own PA" },
    { k: "Rentals — Sea-to-Sky", v: "$4,900", note: "Pavilion · tables · linens · lights" },
    { k: "Officiant + extras", v: "$1,250", note: "Rev. Dale Quinn + contingency" },
  ];
  const total = 57000; // headline-ish; venue already includes catering

  return (
    <div className="min-h-screen pb-32">
      <header className="px-6 lg:px-12 pt-10 pb-8 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <Kicker className="mb-3">Final review · Step 05 / 07</Kicker>
            <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink max-w-[13ch]">Confirm the plan. <span className="text-clay italic">Kick off outreach.</span></h1>
            <p className="mt-5 max-w-2xl text-mute leading-relaxed">Everything below is pre-filled. Press the button — Ellie reaches out to every vendor in parallel. First yes locks each piece. Watch it land on the live board.</p>
          </div>
          <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back</Btn>
        </div>
      </header>

      <section className="px-6 lg:px-12 py-8 border-b border-line2">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-6">
          <SumItem k="Couple" v={COUPLE.names} sub="80 guests" />
          <SumItem k="Venue" v="Cheakamus Grove" sub="Cheakamus Valley" />
          <SumItem k="Date" v={COUPLE.dateShort} sub="2026 · golden hour" />
          <SumItem k="Ceremony" v="6:30 PM" sub="Riverside · west-facing" />
          <SumItem k="Est. total" v={`$${total.toLocaleString()}`} accent sub="All-in, pre-tax" />
        </div>
      </section>

      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-10">
        <section className="lg:col-span-8 space-y-10">
          <Block num="01" title="The venue" status="Negotiated">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line border border-line2 rounded-xl overflow-hidden">
              <div className="bg-paper p-5 sm:col-span-2">
                <div className="aspect-[16/9] -mx-5 -mt-5 mb-4"><VenueImage src={VENUES[0].image} name={VENUES[0].name} className="w-full h-full" textSize="text-4xl" /></div>
                <div className="font-mono text-[10px] text-clay uppercase tracking-wide">{VENUES[0].neighborhood}</div>
                <div className="font-display text-3xl text-ink tracking-tight mt-1">{VENUES[0].name}</div>
                <p className="mt-3 text-sm text-mute leading-relaxed">Riverside ceremony into a covered-pavilion reception. In-house kitchen, $4K under the field. Negotiated $35,400 all-in with the pavilion comped after one counter.</p>
              </div>
              <div className="bg-paper p-5 space-y-3"><CKV k="All-in (final)" v="$35,400" accent /><CKV k="Deposit" v="25%" /><CKV k="Capacity" v="90" /><CKV k="Rain plan" v="Comped" /><CKV k="Catering" v="In-house" /></div>
            </div>
          </Block>

          <Block num="02" title="What's included" status="Auto-matched">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-line border border-line2 rounded-xl overflow-hidden">
              <IncCol title="You have" icon="check" tone="text-pine" items={window.INCLUSIONS_MATCHER.filter((g) => g.source === "owned").map((g) => g.item)} />
              <IncCol title="Venue covers" icon="building-2" tone="text-ink" items={window.INCLUSIONS_MATCHER.filter((g) => g.source === "venue").map((g) => g.item)} />
              <IncCol title="Auto-rented" icon="package" tone="text-clay" items={window.INCLUSIONS_MATCHER.filter((g) => g.source === "rented").map((g) => `${g.item}  +$${g.cost}`)} />
            </div>
          </Block>

          <Block num="03" title="Confirmed roster" status="Holds out">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <RosterCard role="Venue" name="Cheakamus Grove" sub="Riverside · pavilion" fee="$35,400" status="hold" anchor />
              <RosterCard role="Catering" name="Bearfoot" sub="Plated · in-house" fee="incl." status="hold" />
              <RosterCard role="Photography" name="Coast Mountain" sub="2 shooters · golden hr" fee="$5,200" status="confirmed" />
              <RosterCard role="Florals" name="Lillooet Florals" sub="Arch + 9 tables" fee="$6,800" status="drafted" />
              <RosterCard role="Music" name="Sea-to-Sky Sound" sub="DJ + live sax" fee="$3,400" status="drafted" />
              <RosterCard role="Officiant" name="Rev. Dale Quinn" sub="Custom ceremony" fee="$650" status="drafted" />
            </div>
          </Block>

          <Block num="04" title="Day-of timeline" status="Locked">
            <div className="border border-line2 rounded-xl divide-y divide-line overflow-hidden bg-paper">
              {[
                { t: "11:00", e: "Venue gates open · setup", who: "Cheakamus Grove" },
                { t: "12:00", e: "Floral install — arch + tables", who: "Lillooet Florals" },
                { t: "13:30", e: "Catering arrives", who: "Bearfoot" },
                { t: "16:00", e: "First look", who: "Coast Mountain Photo" },
                { t: "18:30", e: "Riverside ceremony — golden hour", who: COUPLE.names },
                { t: "19:15", e: "Cocktails · live sax", who: "Sea-to-Sky Sound" },
                { t: "20:00", e: "Plated dinner", who: "Bearfoot" },
              ].map((r) => (
                <div key={r.t} className="grid grid-cols-12 items-center px-5 py-3 hover:bg-paper2"><div className="col-span-2 font-mono text-base text-clay">{r.t}</div><div className="col-span-6 text-ink">{r.e}</div><div className="col-span-4 text-right font-mono text-[11px] uppercase tracking-wide text-mute">{r.who}</div></div>
              ))}
            </div>
          </Block>

          <Block num="05" title="Outbound drafts" status="Pre-flight">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-line2 border border-line2 rounded-xl overflow-hidden mb-4">
              <div className="bg-paper p-4"><div className="font-mono text-[10px] uppercase tracking-wide text-pine mb-2 flex items-center gap-2"><Icon name="workflow" size={12} /> Sequential</div><div className="text-sm text-ink">Venue · Catering · Photo · Florals · Music</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-1">48h exclusive window each · first yes locks it</div></div>
              <div className="bg-paper p-4"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2 flex items-center gap-2"><Icon name="git-branch" size={12} /> Parallel · gated on venue</div><div className="text-sm text-ink">Rentals · Stationery</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-1">Fire the moment the venue hits hold or confirmed</div></div>
            </div>
            <div className="flex items-stretch gap-px bg-line2 rounded-lg overflow-hidden w-fit mb-4">
              <button onClick={() => setLogTab("drafts")} className={`px-4 py-2 text-[12px] uppercase tracking-wide font-semibold ${logTab === "drafts" ? "bg-pine text-paper2" : "bg-paper text-mute hover:text-ink"}`}>Drafts ({drafts.length})</button>
              <button onClick={() => setLogTab("replies")} className={`px-4 py-2 text-[12px] uppercase tracking-wide font-semibold ${logTab === "replies" ? "bg-pine text-paper2" : "bg-paper text-mute hover:text-ink"}`}>Replies ({window.INBOUND_REPLIES.length})</button>
            </div>
            {logTab === "drafts" ? (
              <div className="border border-line2 rounded-xl divide-y divide-line overflow-hidden bg-paper">
                {drafts.map((d) => (
                  <DraftRow key={d.id} d={d} editing={editingId === d.id} editBody={editingBody}
                    onEdit={() => { setEditingId(d.id); setEditingBody(d.body); }} onCancel={() => setEditingId(null)}
                    onSave={() => { setDrafts(drafts.map((x) => x.id === d.id ? { ...x, body: editingBody } : x)); setEditingId(null); }}
                    onSend={() => setDrafts(drafts.map((x) => x.id === d.id ? { ...x, sent: true, sentAt: "Just now" } : x))} setBody={setEditingBody} />
                ))}
              </div>
            ) : (
              <div className="border border-line2 rounded-xl divide-y divide-line overflow-hidden bg-paper">{window.INBOUND_REPLIES.map((r, i) => <ReplyRow key={i} r={r} />)}</div>
            )}
          </Block>
        </section>

        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-24 space-y-6">
            <div className="border-2 border-pine rounded-2xl overflow-hidden">
              <div className="px-5 py-4 bg-pine text-paper2"><div className="font-mono text-[10px] uppercase tracking-wide opacity-80">Estimated total</div><div className="font-display text-5xl tracking-tight leading-none mt-1">${total.toLocaleString()}</div><div className="font-mono text-[10px] uppercase tracking-wide opacity-80 mt-2">of your ${(COUPLE.budget/1000)}K target · {Math.round(total/COUPLE.budget*100)}% allocated</div></div>
              <div className="divide-y divide-line bg-paper">{costs.map((c) => (<div key={c.k} className="px-5 py-3"><div className="flex items-baseline justify-between gap-3"><div className="text-sm text-ink">{c.k}</div><div className="font-mono text-base text-pine">{c.v}</div></div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-1">{c.note}</div></div>))}</div>
            </div>
            <div className="border border-line2 rounded-2xl p-5 bg-paper">
              <div className="flex items-center gap-2 mb-3"><Icon name="sparkles" size={14} className="text-clay" /><div className="font-mono text-[10px] uppercase tracking-wide text-clay">Ellie's coaching</div></div>
              <ul className="space-y-3">{window.COACHING.map((c, i) => <li key={i} className="text-sm text-mute leading-relaxed pl-3 border-l-2 border-pine/40">{c}</li>)}</ul>
            </div>
            <button onClick={onKickoff} className="w-full bg-pine text-paper2 hover:bg-pineDk py-7 rounded-2xl transition-colors">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] opacity-70">Press to start outreach</div>
              <div className="font-display text-3xl tracking-tight mt-1 flex items-center justify-center gap-3">Send Ellie to work <Icon name="zap" size={26} /></div>
              <div className="font-mono text-[10px] uppercase tracking-wide opacity-70 mt-1">5 sequential threads · 2 parallel, gated on venue lock</div>
            </button>
            <div className="text-center text-xs text-mute leading-relaxed"><Icon name="shield-check" size={12} className="inline-block mr-1 text-pine" /> You can pull any thread before a yes lands.</div>
          </div>
        </aside>
      </main>
    </div>
  );
}

function SumItem({ k, v, sub, accent }) { return (<div><div className="font-mono text-[10px] text-mute uppercase tracking-wide mb-2">{k}</div><div className={`font-display text-2xl lg:text-3xl tracking-tight leading-none ${accent ? "text-clay" : "text-ink"}`}>{v}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-2">{sub}</div></div>); }
function Block({ num, title, status, children }) { return (<section><div className="flex items-baseline justify-between mb-4 gap-3"><div className="flex items-baseline gap-3"><span className="font-mono text-[11px] text-clay font-semibold">[{num}]</span><h2 className="font-display text-2xl lg:text-3xl text-ink tracking-tight">{title}</h2></div><span className="font-mono text-[10px] uppercase tracking-wide text-mute px-2 py-1 border border-line2 rounded-full">{status}</span></div>{children}</section>); }
function CKV({ k, v, accent }) { return (<div className="flex items-baseline justify-between border-b border-line pb-2 last:border-b-0 last:pb-0"><span className="font-mono text-[10px] uppercase tracking-wide text-mute">{k}</span><span className={`text-sm ${accent ? "font-display text-pine text-lg" : "text-ink"}`}>{v}</span></div>); }
function IncCol({ title, items, icon, tone }) { return (<div className="bg-paper p-5"><div className="flex items-center gap-2 mb-4"><Icon name={icon} size={14} className={tone} /><h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink">{title}</h3><span className="text-mute font-mono text-[10px]">{items.length}</span></div><ul className="space-y-2">{items.map((it) => <li key={it} className="text-sm text-mute leading-snug pl-3 border-l-2 border-line2">{it}</li>)}</ul></div>); }
function RosterCard({ role, name, sub, fee, status, anchor }) { return (<div className={`border rounded-xl p-4 bg-paper ${anchor ? "border-pine" : "border-line2"}`}><div className="flex items-center justify-between gap-3"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{role}</div><StatusPill status={status} /></div><div className={`font-display text-xl tracking-tight mt-2 ${anchor ? "text-pine" : "text-ink"}`}>{name}</div><div className="text-xs text-mute mt-1">{sub}</div><div className="mt-3 flex items-center justify-between font-mono text-[11px] uppercase tracking-wide"><span className="text-mute">Quote</span><span className={anchor ? "text-pine" : "text-ink"}>{fee}</span></div></div>); }

function DraftRow({ d, editing, editBody, onEdit, onCancel, onSave, onSend, setBody }) {
  const [expanded, setExpanded] = useStateConfirm(false);
  const showBody = editing || expanded;
  return (
    <div className={`px-4 py-3 ${d.sent ? "" : "bg-gold/[0.05]"}`}>
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="min-w-0"><div className="flex items-center gap-2 flex-wrap"><StatusPill status={d.sent ? "sent" : "drafted"} /><span className="font-mono text-[10px] uppercase tracking-wide text-mute">→ {d.to}</span>{d.sent && <span className="font-mono text-[10px] uppercase tracking-wide text-pine">{d.sentAt}</span>}</div><div className="text-sm text-ink mt-1 truncate">{d.subject}</div></div>
        <button onClick={() => setExpanded((v) => !v)} className="text-mute hover:text-ink shrink-0"><Icon name={showBody ? "chevron-up" : "chevron-down"} size={14} /></button>
      </div>
      {showBody && (
        <div className="mt-3 pl-1">
          {editing ? (
            <textarea value={editBody} onChange={(e) => setBody(e.target.value)} rows={8} className="w-full bg-paper2 border-2 border-pine rounded-lg px-4 py-3 text-[13px] text-ink leading-relaxed outline-none resize-none" />
          ) : (
            <pre className="font-sans text-[13px] text-ink leading-relaxed whitespace-pre-wrap bg-paper2 border border-line2 rounded-lg p-4">{d.body}</pre>
          )}
          {!d.sent && (<div className="mt-3 flex items-center justify-end gap-2">{editing ? (<><Btn kind="bare" onClick={onCancel}>Cancel</Btn><Btn kind="ghost" size="sm" icon="check" onClick={onSave}>Save</Btn><Btn kind="primary" size="sm" icon="send" onClick={() => { onSave(); onSend(); }}>Save &amp; send</Btn></>) : (<><Btn kind="ghost" size="sm" icon="pencil" onClick={onEdit}>Edit</Btn><Btn kind="primary" size="sm" icon="send" onClick={onSend}>Send as-is</Btn></>)}</div>)}
        </div>
      )}
    </div>
  );
}
function ReplyRow({ r }) { return (<div className="px-4 py-3"><div className="flex items-center justify-between gap-3 mb-1 flex-wrap"><div className="flex items-center gap-2"><StatusPill status={r.status} /><span className="font-mono text-[10px] uppercase tracking-wide text-ink">← {r.from}</span></div><span className="font-mono text-[10px] uppercase tracking-wide text-mute">{r.t}</span></div><div className="text-sm text-ink italic leading-snug">"{r.line}"</div></div>); }

// =================================================================
// GATEKEEPER — review/edit every outbound pitch before transmit
// =================================================================
function GatekeeperScreen({ onBack, onApprove, negotiationMode = "human", vendors }) {
  const initial = React.useMemo(() => buildPitches(), []);
  const [pitches, setPitches] = useStateConfirm(initial);
  const [activeId, setActiveId] = useStateConfirm(initial[0]?.id);
  const update = (id, body) => setPitches((p) => p.map((x) => x.id === id ? { ...x, body, dirty: true } : x));
  const sequential = pitches.filter((p) => p.kind === "sequential");
  const parallel = pitches.filter((p) => p.kind === "parallel");

  return (
    <div className="min-h-screen pb-32">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <Kicker className="mb-3 flex items-center gap-2"><Icon name="shield-check" size={14} /> Pre-flight · Step 06 — Review every word</Kicker>
            <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink max-w-[12ch]">Read it before <span className="text-clay italic">Ellie sends it.</span></h1>
            <p className="mt-4 max-w-2xl text-mute leading-relaxed">Every email Ellie drafted is here. Click into any one and rewrite it. Nothing sends until you hit the button. Backups stay parked until the waterfall fires.</p>
          </div>
          <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to confirm</Btn>
        </div>
      </header>

      <section className="px-6 lg:px-12 py-5 border-b border-line">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-x-6 gap-y-4">
          <GStat k="Drafts queued" v={pitches.length} />
          <GStat k="Sequential" v={sequential.length} sub="venue · vendors" tone="text-pine" />
          <GStat k="Parallel" v={parallel.length} sub="rentals · invites" />
          <GStat k="Edits made" v={pitches.filter((p) => p.dirty).length} tone="text-clay" />
          <GStat k="Mode" v={negotiationMode === "auto" ? "Full auto" : "Human confirm"} sub={negotiationMode === "auto" ? "bot routing" : "awaiting you"} tone={negotiationMode === "auto" ? "text-plum" : "text-ink"} small />
        </div>
      </section>

      <main className="px-6 lg:px-12 pt-8 space-y-10">
        <GBlock icon="workflow" title="Sequential waterfall" tone="text-pine" sub="One pitch fires now per track. Backups reserved with a 48h delay between rungs.">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{sequential.map((p) => <PitchEditor key={p.id} pitch={p} active={activeId === p.id} onFocus={() => setActiveId(p.id)} onChange={(b) => update(p.id, b)} />)}</div>
        </GBlock>
        <GBlock icon="git-branch" title="Parallel — gated on venue lock" tone="text-mute" sub="Fires the second the venue hits hold or confirmed.">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{parallel.map((p) => <PitchEditor key={p.id} pitch={p} active={activeId === p.id} onFocus={() => setActiveId(p.id)} onChange={(b) => update(p.id, b)} />)}</div>
        </GBlock>
      </main>

      <div className="fixed bottom-0 left-0 right-0 z-30 bg-canvas/95 backdrop-blur border-t border-line2 px-6 lg:px-12 py-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute"><span className="text-ink">{pitches.length}</span> drafts ready · <span className={negotiationMode === "auto" ? "text-plum" : "text-ink"}>{negotiationMode === "auto" ? "Full auto" : "Human confirm"}</span> mode</div>
          <button onClick={onApprove} className="bg-pine text-paper2 hover:bg-pineDk py-4 px-8 rounded-xl flex items-center gap-3 transition-colors flash-confirm"><Icon name="zap" size={20} /><span className="font-display text-xl lg:text-2xl tracking-tight">Approve all &amp; send the first wave</span><Icon name="arrow-right" size={20} /></button>
        </div>
      </div>
    </div>
  );
}

function PitchEditor({ pitch, active, onFocus, onChange }) {
  return (
    <div onClick={onFocus} className={`border-2 rounded-xl overflow-hidden transition-colors bg-paper ${active ? "border-pine" : "border-line2"}`}>
      <div className={`flex items-center justify-between px-3 py-2 border-b ${active ? "border-pine/30 bg-pine/5" : "border-line bg-paper2"}`}>
        <div className="flex items-center gap-2 min-w-0"><Icon name="mail" size={13} className="text-clay" /><div className="font-mono text-[10px] uppercase tracking-wide text-mute truncate">{pitch.filename}</div></div>
        <div className="flex items-center gap-2">{pitch.kind === "sequential" && <span className="font-mono text-[9px] uppercase tracking-wide text-pine border border-pine/30 rounded px-1.5 py-0.5">backups reserved</span>}{pitch.dirty && <span className="font-mono text-[9px] uppercase tracking-wide text-clay border border-clay/40 rounded px-1.5 py-0.5">edited</span>}<StatusPill status="drafted" /></div>
      </div>
      <div className="px-4 py-2 border-b border-line flex items-center justify-between gap-3 bg-paper2"><div className="min-w-0"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">to</div><div className="text-sm text-ink truncate">{pitch.to}</div></div><div className="text-right min-w-0"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">re</div><div className="text-sm text-ink truncate">{pitch.subject}</div></div></div>
      <textarea value={pitch.body} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} rows={Math.max(8, pitch.body.split("\n").length + 1)} className="w-full bg-paper px-4 py-3 text-[13px] text-ink leading-relaxed focus:outline-none resize-none" spellCheck={false} />
      <div className="px-4 py-2 border-t border-line flex items-center justify-between gap-3 bg-paper2"><div className="font-mono text-[10px] uppercase tracking-wide text-mute"><span className="text-pine">{pitch.body.split(/\s+/).filter(Boolean).length}</span> words</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute">Click to edit</div></div>
    </div>
  );
}
function GBlock({ icon, title, sub, tone, children }) { return (<section><div className="flex items-baseline gap-3 mb-2 flex-wrap"><Icon name={icon} size={14} className={tone} /><h2 className={`font-display text-2xl lg:text-3xl tracking-tight ${tone}`}>{title}</h2></div>{sub && <p className="text-sm text-mute mb-4 max-w-3xl">{sub}</p>}{children}</section>); }
function GStat({ k, v, sub, tone, small }) { return (<div><div className="font-mono text-[10px] text-mute uppercase tracking-wide">{k}</div><div className={`font-display ${small ? "text-xl" : "text-2xl lg:text-3xl"} tracking-tight ${tone || "text-ink"} leading-none mt-1.5`}>{v}</div>{sub && <div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-1.5">{sub}</div>}</div>); }

function buildPitches() {
  return window.OUTBOUND_DRAFTS.map((d, i) => ({
    id: d.id, kind: (d.id === "d-rentals" || d.id === "d-stationery") ? "parallel" : "sequential",
    filename: d.id.replace("d-", "") + ".eml", to: d.to, subject: d.subject, body: d.body, dirty: false,
  }));
}

// =================================================================
// VENUE PREVIEW — the booker's-eye view of an incoming request
// =================================================================
function VenuePreview({ venue, onBack }) {
  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to shortlist</Btn>
        <div className="mt-4 flex items-end justify-between gap-6 flex-wrap">
          <div><Kicker className="mb-3">Booker's view · {venue.relationship?.bookerName}</Kicker><h1 className="font-display font-medium text-5xl lg:text-6xl tracking-tight leading-[1.08] pb-2 text-ink">{venue.name}</h1><div className="mt-2 text-mute">{venue.neighborhood}</div></div>
        </div>
      </header>
      <main className="px-6 lg:px-12 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 space-y-6">
          <div className="aspect-[16/9] rounded-2xl overflow-hidden"><VenueImage src={venue.image} name={venue.name} className="w-full h-full" textSize="text-5xl" /></div>
          <div className="border border-line2 rounded-2xl p-6 bg-paper">
            <Kicker className="mb-2">Incoming request via Ellie</Kicker>
            <p className="text-ink leading-relaxed mt-2">{COUPLE.names} — {COUPLE.guests} guests, {COUPLE.date}. Riverside ceremony into a covered-pavilion reception. Asking {venue.negotiated || venue.fee} all-in with the rain plan included.</p>
            <div className="mt-5 grid grid-cols-3 gap-px bg-line border-y border-line rounded-lg overflow-hidden"><Stat3b k="Date" v={COUPLE.dateShort} /><Stat3b k="Guests" v={COUPLE.guests} /><Stat3b k="Ask" v={venue.negotiated || venue.fee} accent /></div>
          </div>
        </section>
        <aside className="lg:col-span-5 space-y-4">
          <div className="border-2 border-plum/50 rounded-2xl overflow-hidden">
            <div className="bg-plum text-paper2 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] flex items-center gap-2"><Icon name="key" size={12} /> Respond as the venue</div>
            <div className="grid grid-cols-2 gap-px bg-line2">
              <PreviewBtn icon="calendar-plus" label="Hold the date" tone="text-clay" />
              <PreviewBtn icon="check-check" label="Confirm as-is" tone="text-pine" />
              <PreviewBtn icon="git-merge" label="Counter" tone="text-plum" />
              <PreviewBtn icon="phone" label="Let's talk" tone="text-sky" />
            </div>
            <div className="px-4 py-3 bg-paper2 font-mono text-[10px] uppercase tracking-wide text-mute">Demo — the full booker engine lives on the live board.</div>
          </div>
          <div className="border border-line2 rounded-2xl p-5 bg-paper"><Kicker className="mb-2">Why Ellie picked you</Kicker><EvidenceStack items={venue.evidence} size="md" /></div>
        </aside>
      </main>
    </div>
  );
}
function Stat3b({ k, v, accent }) { return (<div className="bg-paper px-4 py-3"><div className="font-mono text-[10px] text-mute uppercase tracking-wide">{k}</div><div className={`mt-1 font-display text-2xl ${accent ? "text-pine" : "text-ink"}`}>{v}</div></div>); }
function PreviewBtn({ icon, label, tone }) { return (<button className="p-4 bg-paper hover:bg-paper2 flex flex-col items-start gap-2 transition-colors"><Icon name={icon} size={18} className={tone} /><div className="font-display text-base text-ink tracking-tight">{label}</div></button>); }

Object.assign(window, { ConfirmScreen, GatekeeperScreen, VenuePreview });
