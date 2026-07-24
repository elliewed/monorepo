// planner-dashboard.jsx — live negotiation engine.
const { useState: useStateDash, useEffect: useEffectDash, useRef: useRefDash } = React;

function fmtTime(s) { const m = Math.floor(s / 60); return `${m}:${(s % 60).toString().padStart(2, "0")}`; }
function fmtHMS(ms) { if (ms <= 0) return "00:00:00"; const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":"); }
function useTick() { const [, f] = useStateDash(0); useEffectDash(() => { const t = setInterval(() => f((n) => n + 1), 1000); return () => clearInterval(t); }, []); }
function CountdownHMS({ until, className = "" }) { useTick(); return <span className={`font-mono ${className}`}>{fmtHMS(Math.max(0, until - Date.now()))}</span>; }

function buildTracks(vendors) {
  const tracks = [{ id: "venue", title: "Venue", picks: window.VENUES.slice(0, 4), icon: "building-2", mode: "sequential" }];
  vendors.filter((v) => window.isPersonKind(v.id) && window.COLLABORATORS[v.id]).forEach((v) => {
    tracks.push({ id: v.id, title: v.label, picks: window.COLLABORATORS[v.id], icon: v.icon, mode: "sequential" });
  });
  tracks.push({ id: "rental", title: "Rentals", picks: window.RENTALS, icon: "package", mode: "parallel" });
  tracks.push({ id: "stationery", title: "Stationery", picks: window.STATIONERS, icon: "mail", mode: "parallel" });
  return tracks;
}

function DashboardScreen({ onBack, negotiationMode = "human", setNegotiationMode, vendors }) {
  const tracks = useRefDash(buildTracks(vendors)).current;
  const [statuses, setStatuses] = useStateDash(() => { const s = {}; tracks.forEach((t) => t.picks.forEach((p) => (s[`${t.id}:${p.id}`] = "drafted"))); return s; });
  const [picks, setPicks] = useStateDash(() => Object.fromEntries(tracks.map((t) => [t.id, [...t.picks]])));
  const [counterInfo, setCounterInfo] = useStateDash({});
  const [holdUntil, setHoldUntil] = useStateDash(null);
  const [elapsed, setElapsed] = useStateDash(0);
  const [bookerOpen, setBookerOpen] = useStateDash(false);
  const [autoLog, setAutoLog] = useStateDash([]);
  const pushLog = (line) => setAutoLog((l) => [{ id: Date.now() + Math.random(), t: new Date().toLocaleTimeString([], { hour12: false }), line }, ...l].slice(0, 6));

  const setStatus = (tid, pid, s) => setStatuses((m) => ({ ...m, [`${tid}:${pid}`]: s }));
  const venuePrimary = picks.venue[0];
  const venueStatus = statuses[`venue:${venuePrimary.id}`];
  const venueLocked = venueStatus === "hold" || venueStatus === "confirmed";
  const seqTracks = tracks.filter((t) => t.mode === "sequential");

  // initial sim
  useEffectDash(() => {
    const h = []; const tick = setInterval(() => setElapsed((e) => e + 1), 1000); h.push(() => clearInterval(tick));
    h.push(setTimeout(() => setStatuses((s) => { const n = { ...s }; seqTracks.forEach((t) => n[`${t.id}:${t.picks[0].id}`] = "sent"); return n; }), 700));
    h.push(setTimeout(() => { setHoldUntil(Date.now() + 30000); setStatus("venue", venuePrimary.id, "hold"); }, 5500));
    if (seqTracks[1]) h.push(setTimeout(() => setStatus(seqTracks[1].id, seqTracks[1].picks[0].id, "confirmed"), 8200));
    if (seqTracks[2]) h.push(setTimeout(() => { setStatus(seqTracks[2].id, seqTracks[2].picks[0].id, "counter"); setCounterInfo((c) => ({ ...c, [`${seqTracks[2].id}:${seqTracks[2].picks[0].id}`]: { theirRate: seqTracks[2].picks[0].rate, theirDate: COUPLE.date } })); }, 10500));
    return () => h.forEach((fn) => typeof fn === "function" ? fn() : clearTimeout(fn));
  }, []);

  // venue lock → unlock parallel
  const lockedRef = useRefDash(false);
  useEffectDash(() => {
    if (venueLocked && !lockedRef.current) {
      lockedRef.current = true;
      setStatuses((s) => { const n = { ...s }; ["rental", "stationery"].forEach((id) => { const t = tracks.find((x) => x.id === id); t && t.picks.forEach((p) => n[`${id}:${p.id}`] = "sent"); }); return n; });
      setTimeout(() => setStatuses((s) => ({ ...s, [`rental:${window.RENTALS[0].id}`]: "confirmed", [`stationery:${window.STATIONERS[0].id}`]: "confirmed" })), 2400);
      if (negotiationMode === "auto") pushLog("Venue locked — fired rentals + stationery in parallel");
    }
  }, [venueLocked]);

  // hold expiry → pass + advance
  useEffectDash(() => {
    if (!holdUntil) return;
    const c = setInterval(() => { if (Date.now() < holdUntil) return; clearInterval(c);
      setStatuses((s) => { if (s[`venue:${venuePrimary.id}`] !== "hold") return s; setTimeout(() => advance("venue"), 800); return { ...s, [`venue:${venuePrimary.id}`]: "pass" }; });
    }, 500);
    return () => clearInterval(c);
  }, [holdUntil]);

  function advance(tid) {
    setPicks((pk) => { const arr = [...pk[tid]]; arr.push(arr.shift()); return { ...pk, [tid]: arr }; });
    setHoldUntil(null);
    if (negotiationMode === "auto") pushLog(`Waterfall advanced — new first choice pitched for ${tid}`);
  }
  function acceptCounter(tid, pid) { setStatus(tid, pid, "confirmed"); }
  function walkCounter(tid, pid) { setStatus(tid, pid, "pass"); setTimeout(() => advance(tid), 700); }

  // booker writebacks
  const bookerHold = (h = 12) => { setHoldUntil(Date.now() + Math.max(8, h) * 1000); setStatus("venue", picks.venue[0].id, "hold"); };
  const bookerCounter = ({ rate }) => { setStatus("venue", picks.venue[0].id, "counter"); setCounterInfo((c) => ({ ...c, [`venue:${picks.venue[0].id}`]: { theirRate: rate, theirDate: COUPLE.date } })); setHoldUntil(null); };
  const bookerConfirm = () => { setStatus("venue", picks.venue[0].id, "confirmed"); setHoldUntil(null); };

  function parseInbound(presetId) {
    const pid = picks.venue[0].id;
    if (presetId === "hold") { setHoldUntil(Date.now() + 22000); setStatus("venue", pid, "hold"); if (negotiationMode === "auto") pushLog("Soft hold acknowledged → Cheakamus Grove"); }
    else if (presetId === "counter") { setStatus("venue", pid, "counter"); setCounterInfo((c) => ({ ...c, [`venue:${pid}`]: { theirRate: "$35,400 · 30% deposit", theirDate: COUPLE.date } })); setHoldUntil(null); }
    else if (presetId === "pass") { setStatus("venue", pid, "pass"); setHoldUntil(null); if (negotiationMode === "auto") pushLog("Venue passed — auto-advancing"); setTimeout(() => advance("venue"), 800); }
  }

  const all = Object.values(statuses);
  const counts = { inflight: all.filter((s) => ["sent", "hold", "counter", "talk"].includes(s)).length, confirmed: all.filter((s) => s === "confirmed").length, pass: all.filter((s) => s === "pass").length, total: all.length };

  return (
    <div className="min-h-screen pb-24">
      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <Kicker className="mb-3 flex items-center gap-2"><span className="w-2 h-2 bg-pine rounded-full pulse-dot"></span> Live — Ellie is working · {COUPLE.date}</Kicker>
            <h1 className="font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink max-w-[11ch]">Outreach is <span className="text-clay italic">in motion.</span></h1>
            <ModeIndicator mode={negotiationMode} setMode={setNegotiationMode} />
          </div>
          <div className="grid grid-cols-3 gap-px bg-line2 rounded-xl overflow-hidden">
            <Counter k="In flight" v={counts.inflight} tone="text-clay" />
            <Counter k="Confirmed" v={counts.confirmed} tone="text-pine" />
            <Counter k="Passed" v={counts.pass} tone="text-mute" />
          </div>
        </div>
      </header>

      <Ticker items={[`${counts.confirmed}/${counts.total} confirmed`, `Elapsed ${fmtTime(elapsed)}`, venueStatus === "hold" ? "Cheakamus Grove · soft hold (live countdown)" : `Cheakamus Grove · ${venueStatus}`, `Target · ${COUPLE.date}`, "Rentals + stationery gated on venue lock"]} />

      <main className="px-6 lg:px-12 pt-6">
        <div className={`grid gap-5 ${bookerOpen ? "lg:grid-cols-12" : "grid-cols-1"}`}>
          <div className={`space-y-5 ${bookerOpen ? "lg:col-span-7" : ""}`}>
            {tracks.map((t) => (
              <TrackRow key={t.id} track={t} picks={picks[t.id]} statuses={statuses} counterInfo={counterInfo} venueLocked={venueLocked}
                holdUntil={t.id === "venue" ? holdUntil : null} onAccept={(pid) => acceptCounter(t.id, pid)} onWalk={(pid) => walkCounter(t.id, pid)}
                onOpenBooker={t.id === "venue" ? () => setBookerOpen(true) : null} bookerOpen={bookerOpen} />
            ))}
          </div>
          {bookerOpen && <div className="lg:col-span-5"><BookerDock venue={picks.venue[0]} onClose={() => setBookerOpen(false)} onHold={bookerHold} onCounter={bookerCounter} onConfirm={bookerConfirm} /></div>}
        </div>

        <InboundParser onApply={parseInbound} mode={negotiationMode} />
        {negotiationMode === "auto" && autoLog.length > 0 && <AutoLog entries={autoLog} />}
      </main>

      <div className="mt-10 px-6 lg:px-12 flex items-center justify-between gap-4 flex-wrap">
        <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to confirm</Btn>
        <div className="font-mono text-[11px] uppercase tracking-wide text-mute">Leave any time — Ellie texts you on every yes.</div>
      </div>
    </div>
  );
}

function Counter({ k, v, tone }) { return (<div className="bg-paper px-5 py-3 min-w-[108px]"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">{k}</div><div className={`font-display text-3xl ${tone} leading-none mt-1`}>{v}</div></div>); }

function ModeIndicator({ mode, setMode }) {
  const isAuto = mode === "auto";
  return (
    <div className="mt-4 inline-flex items-center gap-3 border border-line2 rounded-xl bg-paper pl-3 pr-1 py-1">
      <div className="flex items-center gap-2">{isAuto ? <><span className="w-2 h-2 rounded-full bg-plum pulse-dot"></span><span className="font-mono text-[10px] uppercase tracking-[0.18em] text-plum font-semibold">Bot routing active</span></> : <><span className="w-2 h-2 rounded-full bg-pine"></span><span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink font-semibold">Awaiting you</span></>}</div>
      {setMode && (
        <div className="flex items-stretch gap-px bg-line2 rounded-lg overflow-hidden">
          <button onClick={() => setMode("auto")} className={`px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wide ${isAuto ? "bg-plum text-paper2" : "bg-paper text-mute hover:text-ink"}`}>Full auto</button>
          <button onClick={() => setMode("human")} className={`px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wide ${!isAuto ? "bg-pine text-paper2" : "bg-paper text-mute hover:text-ink"}`}>Human confirm</button>
        </div>
      )}
    </div>
  );
}

function TrackRow({ track, picks, statuses, counterInfo, venueLocked, holdUntil, onAccept, onWalk, onOpenBooker, bookerOpen }) {
  const primary = picks[0];
  const backups = picks.slice(1, 4);
  const pStatus = statuses[`${track.id}:${primary.id}`];
  const confirmed = pStatus === "confirmed";
  const gated = (track.id === "rental" || track.id === "stationery") && !venueLocked && pStatus === "drafted";
  return (
    <article className={`border-2 rounded-2xl overflow-hidden transition-colors duration-300 bg-paper ${confirmed ? "border-pine" : "border-line2"}`}>
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-line flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${confirmed ? "border-pine text-pine" : "border-line2 text-ink"}`}><Icon name={track.icon} size={14} /></div>
          <h2 className="font-display text-xl text-ink tracking-tight">{track.title}</h2>
          <span className={`font-mono text-[10px] uppercase tracking-wide px-2 py-0.5 border rounded-full ${track.mode === "sequential" ? "border-pine/40 text-pine" : "border-line2 text-mute"}`}>{track.mode}</span>
          {confirmed && <span className="font-mono text-[10px] uppercase tracking-wide text-pine">— locked in</span>}
          {gated && <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-line2 rounded-full text-mute font-mono text-[10px] uppercase tracking-wide"><span className="w-1.5 h-1.5 rounded-full bg-mute2 pulse-dot"></span> pending venue lock</span>}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {onOpenBooker && !bookerOpen && <button onClick={onOpenBooker} className="font-mono text-[10px] uppercase tracking-wide text-plum hover:text-ink border border-plum/40 hover:border-pine rounded-lg px-2 py-1 inline-flex items-center gap-1.5"><Icon name="key" size={11} /> Booker's view</button>}
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute">{gated ? "waiting on venue" : confirmed ? "backups dropped" : track.mode === "sequential" ? "waterfall" : "parallel"}</div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className={`lg:col-span-7 p-5 border-b lg:border-b-0 lg:border-r border-line ${confirmed ? "bg-pine/[.03]" : ""} swap-in`}>
          <CompactPrimary track={track} pick={primary} status={pStatus} gated={gated} holdUntil={holdUntil} counterInfo={counterInfo[`${track.id}:${primary.id}`]} onAccept={() => onAccept(primary.id)} onWalk={() => onWalk(primary.id)} />
        </div>
        <div className="lg:col-span-5 p-3">
          <div className="flex items-center justify-between mb-2 px-2"><span className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">{track.mode === "sequential" ? "Waterfall" : "Backups"}</span><span className="font-mono text-[10px] uppercase tracking-wide text-mute">{gated ? "gated" : confirmed ? "dropped" : track.mode === "sequential" ? (holdUntil && track.id === "venue" ? "paused" : "queued") : "parallel"}</span></div>
          <div className={`flex flex-col gap-2 transition-opacity duration-700 ${confirmed ? "opacity-40" : "opacity-100"}`}>{backups.map((p) => <CompactBackup key={p.id} track={track} pick={p} status={statuses[`${track.id}:${p.id}`]} />)}</div>
        </div>
      </div>
    </article>
  );
}

function CompactPrimary({ track, pick, status, gated, holdUntil, counterInfo, onAccept, onWalk }) {
  const confirmed = status === "confirmed";
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        {track.id === "venue" ? <VenueImage src={pick.image} name={pick.name} className="w-20 h-20 lg:w-24 lg:h-24 shrink-0 rounded-xl border border-line2" textSize="text-[10px]" />
          : <div className={`w-20 h-20 lg:w-24 lg:h-24 shrink-0 flex items-center justify-center font-display text-4xl rounded-xl border-2 ${confirmed ? "border-pine bg-pine text-paper2" : "border-line2 text-ink"}`}>{pick.name[0]}</div>}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap"><span className="bg-pine text-paper2 font-mono text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded">1st</span><span className="font-mono text-[10px] uppercase tracking-wide text-mute">{track.id === "venue" ? pick.neighborhood : pick.basedIn}</span></div>
          <div className="font-display text-2xl lg:text-3xl tracking-tight leading-none mt-1 text-ink truncate">{pick.name}</div>
          {pick.evidence && pick.evidence[0] && <div className="mt-2 font-mono text-[10px] uppercase tracking-wide text-mute flex items-center gap-1.5"><span className="text-clay">·</span>{pick.evidence[0]}</div>}
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            {gated ? <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wide rounded-full text-[10px] px-2.5 py-1 bg-line text-mute"><span className="w-1.5 h-1.5 rounded-full bg-mute2 pulse-dot"></span> queueing</span> : <StatusPill status={status} size="lg" flashing={confirmed} />}
            <LiveActivity track={track.id} status={status} gated={gated} />
          </div>
        </div>
      </div>

      {status === "hold" && holdUntil && (
        <div className="border-2 border-clay/50 bg-clay/[0.05] rounded-xl px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3"><Icon name="alarm-clock" size={18} className="text-clay" /><div><div className="font-mono text-[10px] uppercase tracking-wide text-clay">Hold expires in</div><CountdownHMS until={holdUntil} className="font-display text-3xl lg:text-4xl text-ink tracking-tight leading-none mt-1 block" /></div></div>
          <div className="text-right max-w-[200px]"><div className="font-mono text-[10px] uppercase tracking-wide text-mute leading-snug">If you don't confirm before 0, it drops to pass and backup #2 takes over.</div></div>
        </div>
      )}

      {status === "counter" && counterInfo && (
        <div className="border-2 border-plum/50 bg-plum/[0.05] rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-plum/30 flex items-center gap-2"><Icon name="git-merge" size={14} className="text-plum" /><span className="font-mono text-[11px] uppercase tracking-wide text-plum">Counter received</span></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-plum/25">
            <div className="bg-paper p-3"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-1">Their terms</div><div className="font-display text-lg text-ink">{counterInfo.theirRate}</div></div>
            <div className="bg-paper p-3"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-1">Date</div><div className="font-display text-lg text-ink">{counterInfo.theirDate}</div></div>
          </div>
          <div className="grid grid-cols-2 gap-px bg-plum/25">
            <button onClick={onAccept} className="bg-pine text-paper2 hover:bg-pineDk py-3 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="check" size={14} /> Accept</button>
            <button onClick={onWalk} className="bg-paper text-mute hover:text-clay py-3 text-sm font-semibold flex items-center justify-center gap-2"><Icon name="x" size={14} /> Walk</button>
          </div>
        </div>
      )}
    </div>
  );
}

function LiveActivity({ track, status, gated }) {
  if (gated) return <span className="font-mono text-[10px] uppercase tracking-wide text-mute">won't fire until venue locks</span>;
  if (status === "drafted") return <span className="font-mono text-[10px] uppercase tracking-wide text-mute">drafted · not sent</span>;
  if (status === "sent") return <span className="font-mono text-[11px] text-mute inline-flex items-center gap-1">Awaiting reply<span className="blink">_</span></span>;
  if (status === "hold") return <span className="text-sm text-clay">Soft hold placed</span>;
  if (status === "counter") return <span className="text-sm text-plum">Review the counter →</span>;
  if (status === "pass") return <span className="text-sm text-mute">Passed — advancing</span>;
  if (status === "confirmed") { const q = { venue: '"Locked. $35,400, pavilion comped. See you the 19th."', catering: '"In — tasting in August. Can\'t wait."', photo: '"Confirmed, both shooters. Golden hour is our favorite."', florals: '"Yes! Mood-board call next week."', music: '"Locked. DJ + sax for golden hour."', rental: '"Pavilion + tables confirmed, delivering the 18th."', stationery: '"Proofs to you in 5 days."', officiant: '"Honored — let\'s write something beautiful."' }; return <span className="text-sm text-pine italic max-w-md truncate">{q[track] || '"Confirmed."'}</span>; }
  return null;
}

function CompactBackup({ track, pick, status }) {
  return (
    <div className="border border-line2 rounded-lg p-3 bg-paper">
      <div className="flex items-start gap-3">
        {track.id === "venue" ? <VenueImage src={pick.image} name={pick.name} className="w-11 h-11 shrink-0 rounded-md" textSize="text-[8px]" /> : <div className="w-10 h-10 border border-line2 rounded-md flex items-center justify-center font-display text-lg text-ink shrink-0">{pick.name[0]}</div>}
        <div className="flex-1 min-w-0"><div className="font-display text-base text-ink leading-tight truncate">{pick.name}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute truncate mt-0.5">{track.id === "venue" ? pick.fee : pick.rate}</div></div>
      </div>
      <div className="mt-2"><StatusPill status={status} /></div>
    </div>
  );
}

function BookerDock({ venue, onClose, onHold, onCounter, onConfirm }) {
  const [mode, setMode] = useStateDash(null);
  const [hrs, setHrs] = useStateDash(12);
  const [rate, setRate] = useStateDash("$35,400 · 30% deposit");
  return (
    <aside className="lg:sticky lg:top-24 border-2 border-plum/50 rounded-2xl overflow-hidden">
      <div className="bg-plum text-paper2 px-4 py-2 flex items-center justify-between gap-3"><div className="font-mono text-[10px] uppercase tracking-[0.18em] flex items-center gap-2"><Icon name="key" size={12} /> Booker's view · token link</div><button onClick={onClose} className="text-paper2/80 hover:text-paper2"><Icon name="x" size={14} /></button></div>
      <div className="px-5 py-4 border-b border-line bg-paper"><div className="font-mono text-[10px] uppercase tracking-wide text-mute">Request via Ellie · {COUPLE.names} →</div><div className="font-display text-2xl text-ink tracking-tight mt-1">{venue.name}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-2">{COUPLE.date} · 80 guests · {venue.negotiated || venue.fee}</div></div>
      {!mode && (
        <div className="grid grid-cols-2 gap-px bg-line2">
          <DockBtn icon="calendar-plus" label="Hold the date" tone="text-clay" onClick={() => setMode("hold")} />
          <DockBtn icon="check-check" label="Confirm as-is" tone="text-pine" onClick={() => { onConfirm(); setMode("done"); }} />
          <DockBtn icon="git-merge" label="Counter" tone="text-plum" onClick={() => setMode("counter")} />
          <DockBtn icon="phone" label="Let's talk" tone="text-sky" onClick={() => setMode("done")} />
        </div>
      )}
      {mode === "hold" && (
        <div className="p-5 space-y-3 bg-paper"><div className="font-mono text-[10px] uppercase tracking-wide text-clay">Soft hold duration</div><div className="flex items-center gap-2">{[6, 12, 24, 48].map((h) => <button key={h} onClick={() => setHrs(h)} className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wide border rounded-lg ${hrs === h ? "border-clay bg-clay/15 text-clay" : "border-line2 text-mute hover:text-ink"}`}>{h}h</button>)}</div><p className="text-xs text-mute">Demo: hours simulate as seconds so you can watch it count down.</p><div className="flex items-center justify-end gap-2 pt-1"><Btn kind="bare" onClick={() => setMode(null)}>Cancel</Btn><Btn kind="primary" size="md" icon="calendar-plus" onClick={() => { onHold(hrs); setMode("done"); }}>Place hold</Btn></div></div>
      )}
      {mode === "counter" && (
        <div className="p-5 space-y-3 bg-paper"><div className="font-mono text-[10px] uppercase tracking-wide text-plum">Counter the offer</div><input value={rate} onChange={(e) => setRate(e.target.value)} className="w-full bg-paper2 border border-line2 rounded-lg px-3 py-2.5 text-sm text-ink focus:border-plum outline-none" /><div className="flex items-center justify-end gap-2 pt-1"><Btn kind="bare" onClick={() => setMode(null)}>Cancel</Btn><Btn kind="primary" size="md" icon="send" onClick={() => { onCounter({ rate }); setMode("done"); }}>Send counter</Btn></div></div>
      )}
      {mode === "done" && (
        <div className="p-5 text-center space-y-2 bg-paper"><Icon name="check-check" size={28} className="text-pine mx-auto" /><div className="font-display text-xl text-ink tracking-tight">Sent to the couple</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute">Watch the venue track update live on the left.</div><button onClick={() => setMode(null)} className="font-mono text-[10px] uppercase tracking-wide text-mute hover:text-ink pt-2">Take another action →</button></div>
      )}
    </aside>
  );
}
function DockBtn({ icon, label, tone, onClick }) { return (<button onClick={onClick} className="p-4 bg-paper hover:bg-paper2 flex flex-col items-start gap-2 transition-colors"><Icon name={icon} size={18} className={tone} /><div className="font-display text-base text-ink tracking-tight text-left leading-tight">{label}</div></button>); }

function InboundParser({ onApply, mode }) {
  const presets = [
    { id: "counter", label: "Counter", text: "Love it. Can do $35,400 if we keep the deposit at 30% — pavilion comped, you have my word.", intent: "Counter · deposit terms" },
    { id: "hold", label: "Soft hold", text: "This sounds wonderful. Let me put a soft hold on Sep 19 for you.", intent: "Hold" },
    { id: "pass", label: "Pass", text: "So sorry — we're already booked that weekend.", intent: "Pass · auto-advance" },
  ];
  const [sel, setSel] = useStateDash(presets[0].id);
  const cur = presets.find((p) => p.id === sel);
  const [text, setText] = useStateDash(cur.text);
  const [classified, setClassified] = useStateDash(null);
  const isAuto = mode === "auto";
  const pick = (p) => { setSel(p.id); setText(p.text); setClassified(null); };
  const classify = () => { setClassified(cur.intent); setTimeout(() => onApply(cur.id), 600); };
  return (
    <section className="mt-10 border border-line2 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-line bg-paper2 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2"><Icon name="mail" size={14} className="text-clay" /><h3 className="font-display text-xl text-ink tracking-tight">Inbound reply · simulator</h3></div>
        <span className={`font-mono text-[10px] uppercase tracking-wide ${isAuto ? "text-plum" : "text-ink"}`}>{isAuto ? "Full auto — Ellie routes the reply" : "Human confirm — reply lands as a draft"}</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-line">
        <div className="lg:col-span-8 bg-paper p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wide text-mute">Preset reply from Cheakamus</div>
          <div className="flex flex-wrap gap-2">{presets.map((p) => <button key={p.id} onClick={() => pick(p)} className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wide border rounded-lg ${sel === p.id ? "border-pine bg-pine text-paper2" : "border-line2 text-mute hover:text-ink"}`}>{p.label}</button>)}</div>
          <textarea value={text} onChange={(e) => { setText(e.target.value); setClassified(null); }} rows={3} className="w-full bg-paper2 border border-line2 rounded-lg px-4 py-3 text-sm text-ink focus:border-pine outline-none resize-none leading-relaxed" />
          <div className="flex items-center justify-end"><Btn kind="primary" size="md" icon="zap" onClick={classify}>Simulate inbound</Btn></div>
        </div>
        <div className="lg:col-span-4 bg-paper p-5"><div className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2">Classified intent</div>
          {!classified ? <div className="text-sm text-mute leading-relaxed">No reply parsed yet. Pick a preset, then simulate to fire the classifier.</div>
            : <><div className="font-display text-2xl text-pine tracking-tight">{classified}</div><div className="font-mono text-[10px] uppercase tracking-wide text-mute mt-2">Applying to venue track →</div><ul className="mt-3 space-y-1 text-xs text-mute">{isAuto ? <><li>· Ellie accepts within your prefs</li><li>· escalates anything off-brief</li><li>· logs the decision</li></> : <><li>· suggested reply queued as draft</li><li>· nothing sends until you confirm</li></>}</ul></>}
        </div>
      </div>
    </section>
  );
}

function AutoLog({ entries }) {
  return (
    <section className="mt-6 border border-plum/40 rounded-2xl overflow-hidden">
      <div className="px-5 py-2 border-b border-plum/30 bg-plum/8 flex items-center gap-2"><span className="w-2 h-2 bg-plum rounded-full pulse-dot"></span><h3 className="font-display text-lg text-plum tracking-tight">Ellie's routing log</h3></div>
      <div className="divide-y divide-line bg-paper">{entries.map((e) => <div key={e.id} className="px-5 py-2 flex items-center gap-3"><span className="font-mono text-[10px] uppercase tracking-wide text-plum">{e.t}</span><span className="text-sm text-ink">{e.line}</span></div>)}</div>
    </section>
  );
}

window.DashboardScreen = DashboardScreen;
