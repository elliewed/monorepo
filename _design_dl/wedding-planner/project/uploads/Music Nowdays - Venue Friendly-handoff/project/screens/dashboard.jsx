// LIVE STATUS DASHBOARD — full automated negotiation engine.
// Central state machine drives:
//   • Sequential waterfall (24h exclusive windows) + auto-advance on PASS / expiry
//   • Pending-lock gating for rentals + marketer (gated on venue lock)
//   • Hold-expiry countdown that pauses backups
//   • Inbound email parser sandbox at the bottom of the screen
//   • Intercept banner with 5-min auto-dispatch countdown after waterfall advances
//   • Booker-view dock that lets the user act as the venue and instantly mutate
//     the artist-side dashboard state.

const { useState: useStateDash, useEffect: useEffectDash, useRef: useRefDash, useMemo: useMemoDash } = React;

// =================================================================
// helpers
// =================================================================
function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = (s % 60).toString().padStart(2, "0");
  return `${m}:${r}`;
}
function fmtHMS(ms) {
  if (ms <= 0) return "00:00:00";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":");
}
function fmtMS(ms) {
  if (ms <= 0) return "0:00";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
function useTickEverySecond() {
  const [, force] = useStateDash(0);
  useEffectDash(() => {
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
}
function CountdownHMS({ until, className = "" }) {
  useTickEverySecond();
  const ms = Math.max(0, until - Date.now());
  return <span className={`font-mono ${className}`}>{fmtHMS(ms)}</span>;
}
function CountdownMS({ until, className = "" }) {
  useTickEverySecond();
  const ms = Math.max(0, until - Date.now());
  return <span className={`font-mono ${className}`}>{fmtMS(ms)}</span>;
}

// =================================================================
// DASHBOARD ROOT
// =================================================================
function DashboardScreen({ onBack, negotiationMode = "human", setNegotiationMode }) {
  const tracks = useRefDash([
    { id: "venue",    title: "The Room",        picks: VENUES.slice(0, 4),  icon: "building",  mode: "sequential" },
    { id: "drums",    title: "Drums",           picks: COLLABORATORS.drums, icon: "drum",      mode: "sequential" },
    { id: "bass",     title: "Bass",            picks: COLLABORATORS.bass,  icon: "music-2",   mode: "sequential" },
    { id: "marketer", title: "Marketer",        picks: MARKETERS,           icon: "megaphone", mode: "parallel"   },
    { id: "rental",   title: "Backline rental", picks: RENTALS,             icon: "package",   mode: "parallel"   },
  ]).current;

  const [picks, setPicks] = useStateDash(() => Object.fromEntries(tracks.map((t) => [t.id, [...t.picks]])));
  const [statuses, setStatuses] = useStateDash(() => {
    const s = {};
    tracks.forEach((t) => t.picks.forEach((p) => (s[`${t.id}:${p.id}`] = "drafted")));
    return s;
  });
  const [counterInfo, setCounterInfo] = useStateDash({});
  const [holdUntil, setHoldUntil] = useStateDash(null);
  const [venueSwapTick, setVenueSwapTick] = useStateDash(0);
  const [targetDate, setTargetDate] = useStateDash("Sat Jun 14, 2026");
  const [resyncedAt, setResyncedAt] = useStateDash(0);
  const [elapsed, setElapsed] = useStateDash(0);

  // Intercept hook state
  const [pendingDraft, setPendingDraft] = useStateDash(null); // { trackId, pickId, to, subject, body, deadline, kind }
  const [editingDraft, setEditingDraft] = useStateDash(null);
  // Activity log — reads out auto actions when in FULL AUTO
  const [autoLog, setAutoLog] = useStateDash([]);
  function pushAutoLog(line) {
    setAutoLog((l) => [{ id: Date.now() + Math.random(), t: new Date().toLocaleTimeString([], { hour12: false }), line }, ...l].slice(0, 6));
  }

  // Booker-view dock
  const [bookerOpen, setBookerOpen] = useStateDash(false);

  // helpers
  function setStatus(trackId, pickId, s) {
    setStatuses((m) => ({ ...m, [`${trackId}:${pickId}`]: s }));
  }
  const venuePrimary = picks.venue[0];
  const venueStatus = statuses[`venue:${venuePrimary.id}`];
  const venueLocked = venueStatus === "hold" || venueStatus === "confirmed";

  // =================================================================
  // INITIAL SIM TIMELINE
  // =================================================================
  useEffectDash(() => {
    const handles = [];
    const tick = setInterval(() => setElapsed((e) => e + 1), 1000);
    handles.push(() => clearInterval(tick));
    const t1 = setTimeout(() => {
      setStatuses((s) => {
        const n = { ...s };
        ["venue", "drums", "bass"].forEach((id) => {
          const trk = tracks.find((t) => t.id === id);
          n[`${id}:${trk.picks[0].id}`] = "sent";
        });
        return n;
      });
    }, 600);
    handles.push(() => clearTimeout(t1));
    const t2 = setTimeout(() => {
      setHoldUntil(Date.now() + 28 * 1000); // 28s demo hold
      setStatus("venue", venuePrimary.id, "hold");
    }, 5500);
    handles.push(() => clearTimeout(t2));
    const t3 = setTimeout(() => setStatus("bass", COLLABORATORS.bass[0].id, "confirmed"), 8000);
    handles.push(() => clearTimeout(t3));
    const t4 = setTimeout(() => {
      setStatus("drums", COLLABORATORS.drums[0].id, "counter");
      setCounterInfo((c) => ({
        ...c,
        [`drums:${COLLABORATORS.drums[0].id}`]: { dateShift: false, theirFee: "$750", theirDate: "Sat Jun 14, 2026" },
      }));
    }, 10000);
    handles.push(() => clearTimeout(t4));
    return () => handles.forEach((fn) => fn());
    // eslint-disable-next-line
  }, []);

  // =================================================================
  // VENUE LOCK → unlock rentals + marketer
  // =================================================================
  const venueLockedRef = useRefDash(false);
  useEffectDash(() => {
    if (venueLocked && !venueLockedRef.current) {
      venueLockedRef.current = true;
      setStatuses((s) => {
        const n = { ...s };
        ["marketer", "rental"].forEach((id) => {
          const trk = tracks.find((t) => t.id === id);
          trk.picks.forEach((p) => (n[`${id}:${p.id}`] = "sent"));
        });
        return n;
      });
      setTimeout(() => {
        setStatuses((s) => ({
          ...s,
          [`marketer:${MARKETERS[0].id}`]: "confirmed",
          [`rental:${RENTALS[0].id}`]: "confirmed",
        }));
      }, 2200);
    }
  }, [venueLocked, tracks]);

  // =================================================================
  // HOLD EXPIRY → PASS + waterfall advance + intercept draft
  // =================================================================
  useEffectDash(() => {
    if (!holdUntil) return;
    const check = setInterval(() => {
      if (Date.now() < holdUntil) return;
      clearInterval(check);
      setStatuses((s) => {
        if (s[`venue:${venuePrimary.id}`] !== "hold") return s; // user already confirmed
        const passed = { ...s, [`venue:${venuePrimary.id}`]: "pass" };
        setTimeout(() => waterfallAdvance("venue", "Hold expired"), 900);
        return passed;
      });
    }, 500);
    return () => clearInterval(check);
    // eslint-disable-next-line
  }, [holdUntil]);

  // =================================================================
  // WATERFALL ADVANCE — drop primary, slide backup #2 in, create draft
  // =================================================================
  function waterfallAdvance(trackId, reason) {
    setPicks((pk) => {
      const arr = [...pk[trackId]];
      const dropped = arr.shift();
      arr.push(dropped); // dropped goes to bottom
      return { ...pk, [trackId]: arr };
    });
    if (trackId === "venue") setVenueSwapTick((k) => k + 1);
    setHoldUntil(null);
    // Generate an outbound draft for the new primary — needs human-in-loop intercept
    setTimeout(() => {
      const newPrimary = (trackId === "venue" ? picks.venue[1] : picks[trackId][1]);
      if (!newPrimary) return;
      setPendingDraft({
        trackId,
        pickId: newPrimary.id,
        to: newPrimary.name + (newPrimary.relationship?.bookerName ? ` · ${newPrimary.relationship.bookerName}` : ""),
        subject: `Sat ${targetDate.split(",")[0].replace("Sat ", "")} — KAIRO NULL headline?`,
        body: `Yo ${(newPrimary.relationship?.bookerName || "team").split(" ")[0]},\n\n${reason}. Looking to route through ${targetDate} if you've got a late slot open. Drew 380 in March at BASEMENT 51 (90% cap), expecting similar.\n\nAsking $2,800 guar + 70/30. Bringing live drums + bass.\n\nLet me know what terms look like.\n\nKai`,
        deadline: Date.now() + 15 * 1000, // 15s sim of 5min intercept window
        kind: "auto-advance",
        reason,
      });
    }, 200);
  }

  // =================================================================
  // INTERCEPT BANNER — auto-dispatch on timer
  // Behavior depends on negotiationMode:
  //   FULL AUTO: dispatch almost immediately + log it (banner flashes briefly)
  //   HUMAN CONFIRM: 15-sec demo intercept window with EDIT/SEND
  // =================================================================
  useEffectDash(() => {
    if (!pendingDraft) return;
    if (negotiationMode === "auto") {
      // Auto-dispatch after a brief 1.5s "bot routing" pulse so the user sees it animate
      const t = setTimeout(() => {
        dispatchDraft(pendingDraft);
        pushAutoLog(`Auto-dispatched draft → ${pendingDraft.to}`);
      }, 1500);
      return () => clearTimeout(t);
    }
    const t = setInterval(() => {
      if (Date.now() >= pendingDraft.deadline) {
        clearInterval(t);
        dispatchDraft(pendingDraft);
      }
    }, 500);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [pendingDraft, negotiationMode]);

  function dispatchDraft(d) {
    setStatus(d.trackId, d.pickId, "sent");
    setPendingDraft(null);
  }

  // =================================================================
  // COUNTER ACCEPTANCE
  // =================================================================
  function acceptCounter(trackId, pickId) {
    const info = counterInfo[`${trackId}:${pickId}`];
    if (!info) return;
    if (info.dateShift) {
      setTargetDate(info.theirDate);
      setStatuses((s) => {
        const n = { ...s };
        Object.keys(n).forEach((key) => {
          if (key === `${trackId}:${pickId}`) n[key] = "confirmed";
          else n[key] = "drafted";
        });
        return n;
      });
      setHoldUntil(null);
      setResyncedAt(Date.now());
      setTimeout(() => {
        setStatuses((s) => {
          const n = { ...s };
          ["venue", "drums", "bass"].forEach((id) => {
            if (id === trackId) return;
            const trk = tracks.find((t) => t.id === id);
            n[`${id}:${trk.picks[0].id}`] = "sent";
          });
          return n;
        });
      }, 2400);
    } else {
      setStatus(trackId, pickId, "confirmed");
    }
  }
  function walkAwayCounter(trackId, pickId) { setStatus(trackId, pickId, "pass"); }

  // =================================================================
  // BOOKER-VIEW WRITE-BACKS — these act AS the venue, mutating dashboard state
  // =================================================================
  function bookerPlaceHold(durationHours = 12) {
    setHoldUntil(Date.now() + Math.max(5, durationHours * 3600) * 1000); // min 5s for demo
    setStatus("venue", picks.venue[0].id, "hold");
  }
  function bookerCounter({ fee, split, date }) {
    const dateShift = date !== targetDate;
    setStatus("venue", picks.venue[0].id, "counter");
    setCounterInfo((c) => ({
      ...c,
      [`venue:${picks.venue[0].id}`]: { dateShift, theirFee: fee, theirDate: date, theirSplit: split },
    }));
    setHoldUntil(null);
  }
  function bookerConfirm() {
    setStatus("venue", picks.venue[0].id, "confirmed");
    setHoldUntil(null);
  }

  // =================================================================
  // INBOUND PARSER WRITE-BACKS
  // =================================================================
  function parseInbound(presetId, text) {
    const pid = picks.venue[0].id;
    if (presetId === "shift") {
      setStatus("venue", pid, "counter");
      setCounterInfo((c) => ({
        ...c,
        [`venue:${pid}`]: { dateShift: true, theirFee: "$2,800", theirDate: "Wed Jun 10, 2026", theirSplit: "70/30" },
      }));
      setHoldUntil(null);
      // In FULL AUTO, date shifts are *not* auto-accepted (out of tier-2 prefs).
      // The system halts and surfaces the resync CTA for the human.
      if (negotiationMode === "auto") pushAutoLog(`Held — date-shift counter outside tier-2 prefs. Operator required.`);
    } else if (presetId === "hold") {
      setHoldUntil(Date.now() + 20 * 1000);
      setStatus("venue", pid, "hold");
      if (negotiationMode === "auto") pushAutoLog(`Soft hold acknowledged → ${picks.venue[0].name}`);
    } else if (presetId === "pass") {
      setStatus("venue", pid, "pass");
      setHoldUntil(null);
      if (negotiationMode === "auto") pushAutoLog(`Venue passed — auto-advancing waterfall`);
      setTimeout(() => waterfallAdvance("venue", "Venue passed"), 900);
    }
  }

  // Aggregates
  const all = Object.values(statuses);
  const counts = {
    inflight:  all.filter((s) => s === "sent" || s === "hold" || s === "counter" || s === "talk").length,
    confirmed: all.filter((s) => s === "confirmed").length,
    pass:      all.filter((s) => s === "pass").length,
    total:     all.length,
  };

  return (
    <div className="min-h-screen pb-24">
      {/* INTERCEPT BANNER (only when HUMAN CONFIRM — in FULL AUTO it dispatches automatically) */}
      {pendingDraft && negotiationMode !== "auto" && (
        <InterceptBanner draft={pendingDraft}
          onEdit={() => setEditingDraft({ ...pendingDraft })}
          onSend={() => dispatchDraft(pendingDraft)}
        />
      )}
      {pendingDraft && negotiationMode === "auto" && (
        <AutoDispatchBanner draft={pendingDraft} />
      )}

      <header className="px-6 lg:px-12 pt-10 pb-6 border-b border-line">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3 flex items-center gap-2">
              <span className="w-2 h-2 bg-acid pulse-dot rounded-full"></span>
              LIVE — Automated engine · target {targetDate}
            </div>
            <h1 className="font-display text-5xl lg:text-7xl leading-[.9] uppercase tracking-tight">
              The assistant<br/>
              <span className="text-acid">is working</span>.
            </h1>

            {/* MODE INDICATOR */}
            <ModeIndicator mode={negotiationMode} setMode={setNegotiationMode} />

            {resyncedAt > 0 && (Date.now() - resyncedAt < 5000) && (
              <div className="mt-3 inline-flex items-center gap-2 bg-fuchsia-500 text-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider flash-magenta">
                <Icon name="git-merge" size={14} /> All steps resynced to new date · {targetDate}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-px bg-line2">
            <Counter k="In flight" v={counts.inflight} tone="amber" />
            <Counter k="Confirmed" v={counts.confirmed} tone="acid" />
            <Counter k="Pass" v={counts.pass} tone="mute" />
          </div>
        </div>
      </header>

      <Ticker items={[
        `+ ${counts.confirmed}/${counts.total} confirmed`,
        `Elapsed ${fmtTime(elapsed)}`,
        venueStatus === "hold" ? `${picks.venue[0].name} ↗ soft hold (countdown live)` : `${picks.venue[0].name} ↗ ${venueStatus}`,
        `Target · ${targetDate}`,
        `Rentals + marketer · gated on venue lock`,
      ]} />

      <main className="px-6 lg:px-12 pt-6">
        {/* Track section + booker-view dock */}
        <div className={`grid gap-5 ${bookerOpen ? "md:grid-cols-12" : "grid-cols-1"}`}>
          <div className={`space-y-5 ${bookerOpen ? "md:col-span-7" : ""}`} key={venueSwapTick}>
            {tracks.map((t) => (
              <TrackRow
                key={t.id}
                track={t}
                picks={picks[t.id]}
                statuses={statuses}
                counterInfo={counterInfo}
                venueLocked={venueLocked}
                holdUntil={t.id === "venue" ? holdUntil : null}
                onAccept={(pickId) => acceptCounter(t.id, pickId)}
                onWalk={(pickId) => walkAwayCounter(t.id, pickId)}
                onOpenBooker={t.id === "venue" ? () => setBookerOpen(true) : null}
                bookerOpen={bookerOpen}
              />
            ))}
          </div>

          {bookerOpen && (
            <div className="md:col-span-5">
              <BookerViewDock
                venue={picks.venue[0]}
                targetDate={targetDate}
                onClose={() => setBookerOpen(false)}
                onPlaceHold={bookerPlaceHold}
                onCounter={bookerCounter}
                onConfirm={bookerConfirm}
                venueStatus={venueStatus}
              />
            </div>
          )}
        </div>

        {/* INBOUND EMAIL PARSER */}
        <InboundParser onApply={parseInbound} venueName={picks.venue[0].name} mode={negotiationMode} />

        {/* AUTO LOG — only relevant in FULL AUTO mode */}
        {negotiationMode === "auto" && autoLog.length > 0 && (
          <AutoLog entries={autoLog} />
        )}
      </main>

      <div className="mt-10 px-6 lg:px-12 flex items-center justify-between gap-4 flex-wrap">
        <Btn kind="bare" icon="arrow-left" onClick={onBack}>Back to confirm</Btn>
        <div className="font-mono text-[11px] uppercase tracking-wider text-mute2">
          You can leave this page — RIDER will text you on every yes.
        </div>
      </div>

      {/* EDIT DRAFT MODAL */}
      {editingDraft && (
        <EditDraftModal
          draft={editingDraft}
          onChange={(body) => setEditingDraft({ ...editingDraft, body })}
          onCancel={() => setEditingDraft(null)}
          onSend={() => {
            const sent = { ...pendingDraft, body: editingDraft.body };
            setEditingDraft(null);
            dispatchDraft(sent);
          }}
        />
      )}
    </div>
  );
}

function Counter({ k, v, tone }) {
  const t = { acid: "text-acid", pink: "text-pink", amber: "text-amber", mute: "text-mute2" }[tone] || "text-white";
  return (
    <div className="bg-ink px-5 py-3 min-w-[110px]">
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">{k}</div>
      <div className={`font-display text-3xl uppercase ${t} leading-none mt-1`}>{v}</div>
    </div>
  );
}

// =================================================================
// MODE INDICATOR — pulsing red dot for FULL AUTO; solid white for HUMAN CONFIRM
// =================================================================
function ModeIndicator({ mode, setMode }) {
  const isAuto = mode === "auto";
  return (
    <div className="mt-3 inline-flex items-center gap-3 border-2 border-line2 pl-3 pr-1 py-1">
      <div className="flex items-center gap-2">
        {isAuto ? (
          <>
            <span className="w-2 h-2 rounded-full bg-pink pulse-dot"></span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-pink font-bold">Bot routing active</span>
          </>
        ) : (
          <>
            <span className="w-2 h-2 rounded-full bg-white"></span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white font-bold">Awaiting operator</span>
          </>
        )}
      </div>
      {setMode && (
        <div className="flex items-stretch gap-px bg-line2">
          <button
            onClick={() => setMode("auto")}
            className={`px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider ${isAuto ? "bg-pink text-white" : "bg-ink text-mute2 hover:text-white"}`}>
            Full auto
          </button>
          <button
            onClick={() => setMode("human")}
            className={`px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider ${!isAuto ? "bg-acid text-ink" : "bg-ink text-mute2 hover:text-white"}`}>
            Human confirm
          </button>
        </div>
      )}
    </div>
  );
}

// =================================================================
// AUTO DISPATCH BANNER — flashes briefly under FULL AUTO before send
// =================================================================
function AutoDispatchBanner({ draft }) {
  return (
    <div className="bg-pink text-white border-b-2 border-ink">
      <div className="px-6 lg:px-12 py-2 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-white rounded-full pulse-dot"></div>
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold">
            BOT ROUTING — auto-dispatching draft to {draft.to}...
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider opacity-80">
          Full auto · no operator review required
        </span>
      </div>
    </div>
  );
}

// =================================================================
// AUTO LOG — recent automated decisions
// =================================================================
function AutoLog({ entries }) {
  return (
    <section className="mt-6 border-2 border-pink/40">
      <div className="px-5 py-2 border-b-2 border-pink/40 bg-pink/10 flex items-center gap-2">
        <span className="w-2 h-2 bg-pink rounded-full pulse-dot"></span>
        <h3 className="font-display text-base uppercase tracking-[0.22em] text-pink">Bot routing log</h3>
      </div>
      <div className="divide-y divide-line2">
        {entries.map((e) => (
          <div key={e.id} className="px-5 py-2 flex items-center gap-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-pink">{e.t}</span>
            <span className="text-sm text-white">{e.line}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

// =================================================================
// INTERCEPT BANNER — marquee with 5-min auto-dispatch countdown
// =================================================================
function InterceptBanner({ draft, onEdit, onSend }) {
  return (
    <div className="bg-fuchsia-500 text-white border-b-2 border-ink">
      <div className="px-6 lg:px-12 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-2 h-2 bg-white rounded-full pulse-dot"></div>
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold">
            Action required: outbound draft for {draft.to} generated.
          </span>
          <span className="font-mono text-[11px] uppercase tracking-wider opacity-80">
            Automatic dispatch in <CountdownMS until={draft.deadline} className="font-bold" />
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onEdit} className="bg-ink text-white hover:bg-white hover:text-ink px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5">
            <Icon name="pencil" size={12} /> Edit now
          </button>
          <button onClick={onSend} className="bg-white text-ink hover:bg-acid px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5">
            <Icon name="send" size={12} /> Send now
          </button>
        </div>
      </div>
    </div>
  );
}

// =================================================================
// EDIT DRAFT MODAL
// =================================================================
function EditDraftModal({ draft, onChange, onCancel, onSend }) {
  return (
    <div className="fixed inset-0 z-50 bg-ink/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-ink border-2 border-fuchsia-500 w-full max-w-2xl">
        <div className="flex items-center justify-between px-5 py-3 border-b-2 border-fuchsia-500 bg-fuchsia-500/15">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-fuchsia-400">Edit outbound draft</div>
            <div className="font-display text-xl uppercase tracking-tight">→ {draft.to}</div>
          </div>
          <button onClick={onCancel} className="text-mute2 hover:text-white"><Icon name="x" size={16} /></button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1">Subject</div>
            <div className="text-white text-sm">{draft.subject}</div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1">Body</div>
            <textarea
              value={draft.body}
              onChange={(e) => onChange(e.target.value)}
              rows={10}
              className="w-full bg-transparent border-2 border-line2 px-4 py-3 font-mono text-[13px] text-white leading-relaxed focus:border-fuchsia-400 outline-none resize-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Btn kind="bare" onClick={onCancel}>Cancel</Btn>
            <Btn kind="primary" size="md" icon="send" onClick={onSend}>Send edited draft</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

// =================================================================
// BOOKER-VIEW DOCK — what the venue sees, mutating dashboard live
// =================================================================
function BookerViewDock({ venue, targetDate, onClose, onPlaceHold, onCounter, onConfirm, venueStatus }) {
  const [mode, setMode] = useStateDash(null); // null | hold | counter | confirmed
  const [holdHrs, setHoldHrs] = useStateDash(12);
  const [counterFee, setCounterFee] = useStateDash("$2,400");
  const [counterSplit, setCounterSplit] = useStateDash("70/30");
  const [counterDate, setCounterDate] = useStateDash(targetDate);

  return (
    <aside className="lg:sticky lg:top-6 border-2 border-fuchsia-500/60">
      {/* Header */}
      <div className="bg-fuchsia-500 text-white px-4 py-2 flex items-center justify-between gap-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] flex items-center gap-2">
          <Icon name="key" size={12} /> Booker's view · token link
        </div>
        <button onClick={onClose} className="text-white/80 hover:text-white"><Icon name="x" size={14} /></button>
      </div>
      <div className="px-5 py-4 border-b border-line2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">Offer via RIDER · KAIRO NULL →</div>
        <div className="font-display text-2xl uppercase tracking-tight mt-1">{venue.name}</div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-2">{targetDate} · 60-min headline · $2,800 + 70/30</div>
      </div>

      {/* Action panel */}
      {!mode && (
        <div className="grid grid-cols-2 gap-px bg-line2">
          <BookerBtn label="Hold the date" icon="calendar-plus" onClick={() => setMode("hold")} tone="amber" />
          <BookerBtn label="Confirm as-is" icon="check-check" onClick={() => { onConfirm(); setMode("confirmed"); }} tone="acid" />
          <BookerBtn label="Counter" icon="git-merge" onClick={() => setMode("counter")} tone="fuchsia" />
          <BookerBtn label="Let's talk" icon="phone" onClick={() => alert("Slot picker — out of scope for live demo")} tone="sky" />
        </div>
      )}

      {mode === "hold" && (
        <div className="p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber">Soft hold duration</div>
          <div className="flex items-center gap-2">
            {[6, 12, 24, 48].map((h) => (
              <button key={h} onClick={() => setHoldHrs(h)}
                className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wider border-2 ${holdHrs === h ? "border-amber bg-amber/20 text-amber" : "border-line2 text-mute2 hover:text-white"}`}>
                {h}h
              </button>
            ))}
          </div>
          <p className="text-xs text-mute2">Demo: real hours are simulated as seconds so you can watch the countdown.</p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Btn kind="bare" onClick={() => setMode(null)}>Cancel</Btn>
            <Btn kind="primary" size="md" icon="calendar-plus"
              onClick={() => { onPlaceHold(holdHrs); setMode("placed"); }}>Place hold</Btn>
          </div>
        </div>
      )}

      {mode === "counter" && (
        <div className="p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-fuchsia-400 mb-1">Counter the offer</div>
          <Field2 label="Counter fee">
            <input value={counterFee} onChange={(e) => setCounterFee(e.target.value)}
              className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
          </Field2>
          <Field2 label="Door split">
            <input value={counterSplit} onChange={(e) => setCounterSplit(e.target.value)}
              className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
          </Field2>
          <Field2 label="Counter date">
            <input value={counterDate} onChange={(e) => setCounterDate(e.target.value)}
              placeholder={targetDate}
              className="w-full bg-transparent border-2 border-line2 px-3 py-2 font-mono text-sm text-white focus:border-fuchsia-400 outline-none" />
            {counterDate !== targetDate && (
              <div className="font-mono text-[10px] uppercase tracking-wider text-fuchsia-400 mt-1">
                ↑ different from artist's target — triggers RESYNC
              </div>
            )}
          </Field2>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Btn kind="bare" onClick={() => setMode(null)}>Cancel</Btn>
            <Btn kind="primary" size="md" icon="send"
              onClick={() => { onCounter({ fee: counterFee, split: counterSplit, date: counterDate }); setMode("countered"); }}>Send counter</Btn>
          </div>
        </div>
      )}

      {(mode === "placed" || mode === "confirmed" || mode === "countered") && (
        <div className="p-5 text-center space-y-2">
          <Icon name="check-check" size={28} className="text-acid mx-auto" />
          <div className="font-display text-xl uppercase tracking-tight">Sent to artist</div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">Watch the venue track on the left update live.</div>
          <button onClick={() => setMode(null)} className="font-mono text-[10px] uppercase tracking-wider text-mute2 hover:text-white pt-2">Take another action →</button>
        </div>
      )}
    </aside>
  );
}

function BookerBtn({ label, icon, onClick, tone }) {
  const map = {
    acid: "bg-ink text-acid hover:bg-acid hover:text-ink",
    amber: "bg-ink text-amber hover:bg-amber hover:text-ink",
    fuchsia: "bg-ink text-fuchsia-400 hover:bg-fuchsia-400 hover:text-ink",
    sky: "bg-ink text-sky-400 hover:bg-sky-400 hover:text-ink",
  };
  return (
    <button onClick={onClick} className={`p-4 ${map[tone]} flex flex-col items-start gap-2 transition-colors`}>
      <Icon name={icon} size={18} />
      <div className="font-display text-base uppercase tracking-tight leading-tight text-left">{label}</div>
    </button>
  );
}

function Field2({ label, children }) {
  return (
    <div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1 mt-1">{label}</div>
      {children}
    </div>
  );
}

// =================================================================
// INBOUND EMAIL PARSER — at the bottom of the dashboard
// =================================================================
function InboundParser({ onApply, venueName, mode }) {
  const presets = [
    { id: "shift", label: "Date shift", text: `Hey, can't do the 12th, but we can host you on Wednesday the 10th instead.`, intent: "COUNTER · date shift" },
    { id: "hold",  label: "Soft hold",  text: `Yeah, this sounds sick. Put you down for a soft hold for now.`,            intent: "HOLD" },
    { id: "pass",  label: "Pass",       text: `Pass. Too busy that month.`,                                                intent: "PASS · auto-advance" },
  ];
  const [selected, setSelected] = useStateDash(presets[0].id);
  const current = presets.find((p) => p.id === selected);
  const [text, setText] = useStateDash(current.text);
  const [classified, setClassified] = useStateDash(null);

  const isAuto = mode === "auto";

  function pick(p) {
    setSelected(p.id);
    setText(p.text);
    setClassified(null);
  }

  function classify() {
    setClassified(current.intent);
    setTimeout(() => onApply(current.id, text), 600);
  }

  return (
    <section className="mt-10 border-2 border-line2">
      <div className="px-5 py-3 border-b-2 border-line2 bg-line/30 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Icon name="mail" size={14} className="text-acid" />
          <h3 className="font-display text-base uppercase tracking-[0.22em]">Inbound email parser · simulator</h3>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`font-mono text-[10px] uppercase tracking-wider ${isAuto ? "text-pink" : "text-white"}`}>
            {isAuto ? "FULL AUTO — bot will route the reply itself" : "HUMAN CONFIRM — reply lands as a reviewable draft"}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">Replies → {venueName}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-line2">
        <div className="lg:col-span-8 bg-ink p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">Preset reply</div>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p.id} onClick={() => pick(p)}
                className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wider border-2 ${selected === p.id ? "border-acid bg-acid text-ink" : "border-line2 text-mute2 hover:text-white hover:border-white"}`}>
                {p.label}
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value); setClassified(null); }}
            rows={4}
            className="w-full bg-transparent border-2 border-line2 px-4 py-3 font-mono text-sm text-white focus:border-acid outline-none resize-none"
          />
          <div className="flex items-center justify-end">
            <Btn kind="primary" size="md" icon="zap" onClick={classify} className="whitespace-nowrap">Simulate inbound</Btn>
          </div>
        </div>

        <div className="lg:col-span-4 bg-ink p-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-2">Classified intent</div>
          {!classified ? (
            <div className="text-sm text-mute leading-relaxed">No reply parsed yet. Pick a preset or type your own, then "Simulate inbound" to fire the intent classifier.</div>
          ) : (
            <>
              <div className="font-display text-2xl uppercase tracking-tight text-acid">{classified}</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-2">Applying to venue track →</div>
              <ul className="mt-3 space-y-1 text-xs text-mute2">
                {isAuto ? (
                  <>
                    <li>· bot accepts within tier-2 prefs</li>
                    <li>· bot escalates date shifts to you</li>
                    <li>· auto-log entry appended</li>
                  </>
                ) : (
                  <>
                    <li>· suggested reply queued as DRAFT</li>
                    <li>· marquee banner above</li>
                    <li>· nothing sends until you confirm</li>
                  </>
                )}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

// =================================================================
// TRACK ROW
// =================================================================
function TrackRow({ track, picks, statuses, counterInfo, venueLocked, holdUntil, onAccept, onWalk, onOpenBooker, bookerOpen }) {
  const primary = picks[0];
  const backups = picks.slice(1, 4);
  const primaryStatus = statuses[`${track.id}:${primary.id}`];
  const primaryConfirmed = primaryStatus === "confirmed";

  // PENDING LOCK: only gate while the track hasn't been pitched yet
  const gated = (track.id === "rental" || track.id === "marketer") && !venueLocked && primaryStatus === "drafted";

  return (
    <article className={`border-2 transition-colors duration-300 ${primaryConfirmed ? "border-acid" : "border-line2"}`}>
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-line2 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className={`w-8 h-8 flex items-center justify-center border ${primaryConfirmed ? "border-acid text-acid" : "border-line2 text-white"}`}>
            <Icon name={track.icon} size={14} />
          </div>
          <h2 className="font-display text-base lg:text-lg uppercase tracking-[0.05em] text-white">{track.title}</h2>
          <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border ${track.mode === "sequential" ? "border-acid/40 text-acid" : "border-line2 text-mute2"}`}>
            {track.mode}
          </span>
          {primaryConfirmed && <span className="font-mono text-[10px] uppercase tracking-wider text-acid">— LOCKED IN</span>}
          {gated && <GatedBadge />}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {onOpenBooker && !bookerOpen && (
            <button onClick={onOpenBooker} className="font-mono text-[10px] uppercase tracking-wider text-fuchsia-400 hover:text-white border border-fuchsia-500/40 hover:border-white px-2 py-1 inline-flex items-center gap-1.5">
              <Icon name="key" size={11} /> Open booker's view
            </button>
          )}
          <div className="font-mono text-[10px] uppercase tracking-wider text-mute2">
            {gated ? "Waiting on venue lock" : (primaryConfirmed ? "Backups dropped" : (track.mode === "sequential" ? "Backups in waterfall" : "Backups in parallel"))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
        <div className={`lg:col-span-7 p-5 border-b lg:border-b-0 lg:border-r border-line2 ${primaryConfirmed ? "bg-acid/[.04]" : ""} swap-in`}>
          <CompactPrimary
            track={track}
            pick={primary}
            status={primaryStatus}
            gated={gated}
            holdUntil={holdUntil}
            counterInfo={counterInfo[`${track.id}:${primary.id}`]}
            onAccept={() => onAccept(primary.id)}
            onWalk={() => onWalk(primary.id)}
          />
        </div>

        <div className="lg:col-span-5 p-3">
          <div className="hidden lg:flex items-center justify-between mb-2 px-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute2">
              {track.mode === "sequential" ? "Waterfall" : "Backups"}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">
              {gated ? "queued · gated" : primaryConfirmed ? "dropped" : (track.mode === "sequential" ? (holdUntil ? "paused · hold active" : "queued · 24h windows") : "parallel")}
            </span>
          </div>

          <div className={`hidden lg:flex flex-col gap-2 transition-opacity duration-700 ${primaryConfirmed ? "opacity-40" : "opacity-100"}`}>
            {backups.map((p, i) => (
              <CompactBackup key={p.id} track={track} pick={p} status={statuses[`${track.id}:${p.id}`]}
                dropped={primaryConfirmed} gated={gated} mode={track.mode} backupIndex={i} holdActive={!!holdUntil} />
            ))}
          </div>

          <div className="lg:hidden -mx-3">
            <div className="px-3 mb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-mute2">{track.mode === "sequential" ? "Waterfall" : "Backups"}</div>
            <div className={`overflow-x-auto no-scrollbar transition-opacity duration-700 ${primaryConfirmed ? "opacity-40" : "opacity-100"}`}>
              <div className="flex gap-2 px-3 pb-2">
                {backups.map((p, i) => (
                  <div key={p.id} className="min-w-[80%]">
                    <CompactBackup track={track} pick={p} status={statuses[`${track.id}:${p.id}`]} dropped={primaryConfirmed} gated={gated} mode={track.mode} backupIndex={i} holdActive={!!holdUntil} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function GatedBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-mute2/40 text-mute2 font-mono text-[10px] uppercase tracking-wider">
      <span className="w-1.5 h-1.5 rounded-full bg-mute2 pulse-dot"></span>
      Queueing · pending venue lock
    </span>
  );
}

// =================================================================
// COMPACT PRIMARY
// =================================================================
function CompactPrimary({ track, pick, status, gated, holdUntil, counterInfo, onAccept, onWalk }) {
  const confirmed = status === "confirmed";
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        {track.id === "venue" ? (
          <VenueImage src={pick.image} name={pick.name} className="w-20 h-20 lg:w-24 lg:h-24 shrink-0 border border-line2" textSize="text-[11px]" />
        ) : (
          <div className={`w-20 h-20 lg:w-24 lg:h-24 shrink-0 flex items-center justify-center font-display text-4xl border-2 ${confirmed ? "border-acid bg-acid text-ink" : "border-line2 text-white"}`}>
            {pick.avatar || pick.name[0]}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="bg-acid text-ink font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5">1st</span>
            {track.id === "venue" && (<span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{pick.neighborhood}</span>)}
            {(track.id === "drums" || track.id === "bass") && (<span className="font-mono text-[10px] uppercase tracking-wider text-mute2">{pick.basedIn}</span>)}
          </div>
          <div className="font-display text-2xl lg:text-3xl uppercase tracking-tight leading-none mt-1 truncate">{pick.name}</div>

          {pick.evidence && pick.evidence[0] && (
            <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-mute2 flex items-center gap-1.5">
              <span className="text-acid">·</span>{pick.evidence[0]}
            </div>
          )}

          <div className="mt-3 flex items-center gap-3 flex-wrap">
            {gated ? (
              <span className="inline-flex items-center gap-1.5 font-mono font-bold tracking-wider uppercase rounded-full text-[10px] px-2.5 py-1 bg-line2 text-mute2">
                <span className="w-1.5 h-1.5 rounded-full bg-mute2 pulse-dot"></span>
                QUEUEING · PENDING VENUE LOCK
              </span>
            ) : (
              <StatusPill status={status} size="lg" flashing={confirmed} />
            )}
            <LiveActivity track={track.id} status={status} pick={pick} gated={gated} />
          </div>
        </div>
      </div>

      {/* HOLD COUNTDOWN */}
      {status === "hold" && holdUntil && (
        <div className="border-2 border-orange-500/50 bg-orange-500/[0.05] px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Icon name="alarm-clock" size={18} className="text-orange-400" />
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-orange-400">Hold expires in</div>
              <CountdownHMS until={holdUntil} className="font-display text-3xl lg:text-4xl text-white tabular-nums tracking-tight leading-none mt-1 block" />
            </div>
          </div>
          <div className="text-right max-w-[200px]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 leading-snug">If you don't confirm before 0, the slot drops to PASS and backup #2 takes over.</div>
          </div>
        </div>
      )}

      {/* COUNTER */}
      {status === "counter" && counterInfo && (
        <div className="border-2 border-fuchsia-500/60 bg-fuchsia-500/[0.05]">
          <div className="px-4 py-2 border-b border-fuchsia-500/40 flex items-center gap-2 flex-wrap">
            <Icon name="git-merge" size={14} className="text-fuchsia-400" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-fuchsia-400">
              {counterInfo.dateShift ? "Counter changes the date" : "Counter received"}
            </span>
            {counterInfo.dateShift && (<span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-fuchsia-400">Cascade risk</span>)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-fuchsia-500/40">
            <div className="bg-ink p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1">Their fee</div>
              <div className="font-display text-xl text-white">{counterInfo.theirFee}</div>
            </div>
            <div className={`bg-ink p-3 ${counterInfo.dateShift ? "ring-2 ring-fuchsia-500 ring-inset" : ""}`}>
              <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mb-1">Their date</div>
              <div className={`font-display text-xl ${counterInfo.dateShift ? "text-fuchsia-400" : "text-white"}`}>{counterInfo.theirDate}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px bg-fuchsia-500/40">
            {counterInfo.dateShift ? (
              <button onClick={onAccept}
                className="bg-fuchsia-500 text-white hover:bg-fuchsia-400 py-3 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2 flash-magenta">
                <Icon name="zap" size={14} /> Accept & resync all steps
              </button>
            ) : (
              <button onClick={onAccept}
                className="bg-acid text-ink hover:bg-white py-3 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2">
                <Icon name="check" size={14} /> Accept
              </button>
            )}
            <button onClick={onWalk}
              className="bg-ink text-mute2 hover:text-pink py-3 font-display uppercase tracking-wider text-sm flex items-center justify-center gap-2">
              <Icon name="x" size={14} /> Walk
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// =================================================================
// LIVE ACTIVITY
// =================================================================
function LiveActivity({ track, status, pick, gated }) {
  if (gated) return <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">won't fire until venue locks</span>;
  if (status === "drafted") return <span className="font-mono text-[10px] uppercase tracking-wider text-mute2">drafted · not sent</span>;
  if (status === "sent") return <span className="font-mono text-[11px] text-mute2 inline-flex items-center gap-1"><span>Awaiting reply</span><span className="blink">_</span></span>;
  if (status === "hold") return <span className="text-sm text-orange-400 font-mono truncate">Soft hold placed</span>;
  if (status === "counter") return <span className="text-sm text-fuchsia-400 font-mono truncate">Review the counter →</span>;
  if (status === "pass") return <span className="text-sm text-mute2 font-mono truncate">Passed / dropped</span>;
  if (status === "confirmed") {
    const quotes = {
      venue:    "\"Locked. $2,600 + 70/30. See you the 14th.\"",
      drums:    "\"In. $650, will need 30m line check.\"",
      bass:     "\"Confirmed. $550. Bringing upright + Moog.\"",
      marketer: "\"Locked. $800. Riso flyer Thu.\"",
      rental:   "\"Delivery 3pm load-in. Confirmed.\"",
    };
    return <span className="text-sm text-acid italic max-w-md truncate">{quotes[track]}</span>;
  }
  return null;
}

// =================================================================
// COMPACT BACKUP
// =================================================================
function CompactBackup({ track, pick, status, dropped, gated, mode, backupIndex, holdActive }) {
  const fireAtHrs = mode === "sequential" ? 24 * (backupIndex + 1) : null;
  const fireAt = fireAtHrs ? Date.now() + fireAtHrs * 3600 * 1000 : null;
  const isExpiredPrimary = status === "pass" && backupIndex === picksLastIdx(track); // not used; just defensive
  return (
    <div className={`border border-line2 p-3 flex items-center gap-3 hover:border-white transition-colors ${gated ? "opacity-60" : ""}`}>
      {track.id === "venue" ? (
        <VenueImage src={pick.image} name={pick.name} className="w-12 h-12 shrink-0" textSize="text-[9px]" />
      ) : (
        <div className="w-10 h-10 border border-line2 flex items-center justify-center font-display text-base text-white shrink-0">{pick.avatar || pick.name[0]}</div>
      )}
      <div className="flex-1 min-w-0">
        <div className="font-display uppercase tracking-tight text-white text-sm truncate">{pick.name}</div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-mute2 mt-0.5 truncate">{track.id === "venue" ? pick.fee : pick.rate}</div>
        {mode === "sequential" && !dropped && status === "drafted" && fireAt && (
          <div className={`mt-1 font-mono text-[9px] uppercase tracking-wider inline-flex items-center gap-1 ${holdActive ? "text-mute2" : "text-amber"}`}>
            <Icon name={holdActive ? "pause" : "clock"} size={10} />
            {holdActive ? "Paused · hold active" : <>Fires in <Countdown until={fireAt} /></>}
          </div>
        )}
        {status === "pass" && (
          <div className="mt-1 font-mono text-[9px] uppercase tracking-wider text-mute2 inline-flex items-center gap-1">
            <Icon name="x" size={10} /> Pass · expired
          </div>
        )}
      </div>
      <StatusPill status={gated ? "drafted" : dropped ? "pass" : status} />
    </div>
  );
}

function picksLastIdx() { return -1; }

window.DashboardScreen = DashboardScreen;
